import { normalizeExerciseName, getLiftKey, toLocalDateStr, getLocalToday } from '../src/utils/helpers.js';
import { 
    submitCommunityExercise, 
    getPendingCommunityExercises, 
    getMyCommunityExercises, 
    updateCommunityExercise, 
    deleteCommunityExercise 
} from '../src/utils/supabase.js';
import { calculateSessionXP, XP_SOURCES } from '../src/utils/XPUtils.js';
import { calculateTotalXP } from '../src/utils/gamification.js';

// Setup mock localStorage and window for Node environment
const store = {};
global.window = global;
global.localStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); }
};

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`✅ PASS: ${message}`);
        passed++;
    } else {
        console.error(`❌ FAIL: ${message}`);
        failed++;
    }
}

async function runTests() {
    console.log('\n=== TEST SUITE: COMMUNITY PROPOSALS & REST DAY XP ANTI-EXPLOIT ===\n');

    // -------------------------------------------------------------
    // PART 1: Community Proposals, Author Visibility & Editing
    // -------------------------------------------------------------
    console.log('[PART 1] Community Proposals & Author Management');

    // Test 1: Submit custom exercise
    const newProp = await submitCommunityExercise({
        name: 'Incline DB Flye',
        category: 'strength',
        equipment: 'dumbbell',
        muscles: { chest: 80, front_delt: 20 },
        cns: 0.4,
        axial: 0.0,
        scalar: 0.65
    });

    assert(newProp && newProp.name === 'Incline DB Flye', 'Custom exercise proposal created and preserved without aggressive rewrite');
    assert(newProp.status === 'pending', 'Initial status is pending review');

    // Test 2: Ensure author does NOT see their own submission in peer review queue (cannot vote on own exercise)
    const peerQueue = await getPendingCommunityExercises(10);
    assert(!peerQueue.some(p => p.id === newProp.id), 'Peer review queue excludes author submission');

    // Test 3: Ensure author DOES see their own submission in getMyCommunityExercises()
    const myProposals = await getMyCommunityExercises();
    assert(myProposals.some(p => p.id === newProp.id), 'Author can see their own proposal in My Submissions');
    const authored = myProposals.find(p => p.id === newProp.id);
    assert(authored.approvals === 1, 'Author auto-votes with 1 approval');

    // Test 4: Author edits their proposal (e.g. adjusts muscles, CNS, and name)
    const updated = await updateCommunityExercise(newProp.id, {
        name: 'Incline Dumbbell Chest Fly',
        category: 'strength',
        equipment: 'dumbbell',
        muscles: { chest: 85, front_delt: 15 },
        cns: 0.45,
        axial: 0.0,
        scalar: 0.68
    });

    assert(updated && updated.name === 'Incline Dumbbell Chest Fly', 'Author successfully updated proposal name');
    assert(updated.cns === 0.45, 'Author successfully updated proposal CNS factor');
    assert(updated.muscles.chest === 85, 'Author successfully updated proposal target muscles');

    const refreshedMyProposals = await getMyCommunityExercises();
    const refreshedItem = refreshedMyProposals.find(p => p.id === newProp.id);
    assert(refreshedItem && refreshedItem.name === 'Incline Dumbbell Chest Fly', 'Updated proposal is reflected in My Submissions');

    // Test 5: Author withdraws / deletes their proposal
    const deleted = await deleteCommunityExercise(newProp.id);
    assert(deleted === true, 'deleteCommunityExercise returns true');
    const afterDeleteMyProposals = await getMyCommunityExercises();
    assert(!afterDeleteMyProposals.some(p => p.id === newProp.id), 'Deleted proposal is removed from My Submissions');

    // -------------------------------------------------------------
    // PART 2: Rest Day XP Exploit Prevention
    // -------------------------------------------------------------
    console.log('\n[PART 2] Rest Day XP Exploit Prevention');

    const testDate = '2026-09-20';
    const testTimestamp = new Date(testDate + 'T12:00:00').getTime();

    // Test 6: First completion of Rest Day on date awards On Schedule Bonus
    const firstRestLog = [{ type: 'rest', sessionId: 'sess-1', timestamp: testTimestamp }];
    const firstXpResult = calculateSessionXP(firstRestLog, []);
    assert(firstXpResult.total === XP_SOURCES.WORKOUT_OS, `First rest day completion awards ${XP_SOURCES.WORKOUT_OS} XP`);
    assert(firstXpResult.items.some(i => i.label === 'On Schedule Bonus'), 'Contains On Schedule Bonus item');

    // Test 7: Duplicate rest day on same date in calculateSessionXP awards 0 XP
    const previousLogsWithRestToday = [
        { type: 'rest', sessionId: 'sess-1', timestamp: testTimestamp, day: 1 }
    ];
    const secondRestLog = [{ type: 'rest', sessionId: 'sess-2', timestamp: testTimestamp }];
    const secondXpResult = calculateSessionXP(secondRestLog, previousLogsWithRestToday);
    assert(secondXpResult.total === 0, 'Second rest day on the same date awards 0 XP (anti-exploit guard)');
    assert(secondXpResult.items.length === 0, 'No bonus items awarded for duplicate rest on same day');

    // Test 8: Rest Day on a DIFFERENT date awards standard XP
    const nextDayTimestamp = new Date('2026-09-21T12:00:00').getTime();
    const nextDayRestLog = [{ type: 'rest', sessionId: 'sess-3', timestamp: nextDayTimestamp }];
    const nextDayXpResult = calculateSessionXP(nextDayRestLog, previousLogsWithRestToday);
    assert(nextDayXpResult.total === XP_SOURCES.WORKOUT_OS, `Rest day on a different date awards ${XP_SOURCES.WORKOUT_OS} XP`);

    // Test 9: calculateTotalXP deduplicates multiple rest days on the same calendar date
    const singleRestLog = [{ id: 'rest-1', type: 'rest', sessionId: 'sess-1', day: 1, timestamp: testTimestamp }];
    const spammedRestLogs = [];
    for (let i = 1; i <= 10; i++) {
        spammedRestLogs.push({
            id: `rest-${i}`,
            type: 'rest',
            sessionId: `spam-sess-${i}`,
            day: i,
            timestamp: testTimestamp + (i * 1000) // All on 2026-09-20
        });
    }

    const singleLogXP = calculateTotalXP(singleRestLog);
    const spammedLogsXP = calculateTotalXP(spammedRestLogs);
    assert(singleLogXP === spammedLogsXP, 
        `calculateTotalXP collapses 10 rest logs on the same date to exactly identical XP as 1 log (${spammedLogsXP} XP)`
    );

    // Test 10: calculateTotalXP gives exactly +100 XP for an additional distinct rest day in the same week
    const d1 = new Date('2026-09-18T12:00:00').getTime();
    const d2 = new Date('2026-09-19T12:00:00').getTime();
    const day1Only = [{ id: 'r1', type: 'rest', sessionId: 's1', timestamp: d1 }];
    const day1AndDay2 = [
        { id: 'r1', type: 'rest', sessionId: 's1', timestamp: d1 },
        { id: 'r2', type: 'rest', sessionId: 's2', timestamp: d2 }
    ];

    const xpDay1 = calculateTotalXP(day1Only);
    const xpDay1And2 = calculateTotalXP(day1AndDay2);
    assert(xpDay1And2 - xpDay1 === XP_SOURCES.WORKOUT_OS, 
        `calculateTotalXP awards exactly +${XP_SOURCES.WORKOUT_OS} XP for distinct rest day (${xpDay1} -> ${xpDay1And2} XP)`
    );

    // Summary
    console.log(`\n=== RESULTS: ${passed} PASSED, ${failed} FAILED ===\n`);
    if (failed > 0) {
        process.exit(1);
    }
}

runTests().catch(err => {
    console.error('Test execution error:', err);
    process.exit(1);
});
