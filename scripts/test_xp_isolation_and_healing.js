import assert from 'assert';
import { compileStats, calculateTotalXP } from '../src/utils/gamification.js';
import { calculateLevel } from '../src/utils/XPUtils.js';
import { executeAutoAdvance } from '../src/utils/sessionAutoAdvance.js';

console.log("=== RUNNING XP ISOLATION & ZOMBIE CARRYOVER HEALING TEST SUITE ===");

const sample1RM = { squat: 100, bench: 80, deadlift: 120 };

// Helper to create a realistic workout session log
function createWorkoutLog(id, day, timestamp, exercises = []) {
    return {
        id,
        programDay: day,
        sessionId: `session_${day}_${timestamp}`,
        timestamp,
        status: 'committed',
        type: 'lift',
        exercise: exercises[0]?.name || 'Bench Press',
        sets: exercises[0]?.sets || [
            { weight: 80, reps: 5, rpe: 8 },
            { weight: 80, reps: 5, rpe: 8 },
            { weight: 80, reps: 5, rpe: 8.5 }
        ]
    };
}

// -------------------------------------------------------------------------
// TEST 1: Fresh Account with 0 Logs (PeakXP = 86,000 carried over)
// -------------------------------------------------------------------------
{
    console.log("\n--- Test 1: Fresh Account (0 logs) with 86,000 ghost PeakXP ---");
    const ghostPeakXP = 86000;
    const stats = compileStats([], sample1RM, 75, "FreshLifter", null, null, null, ghostPeakXP);

    assert.strictEqual(stats.xp, 0, "XP must be strictly 0 for an account with 0 logs");
    assert.strictEqual(stats.peakXP, 0, "peakXP must be reset to 0 for an account with 0 logs");
    assert.strictEqual(stats.level, 1, "Level must be 1 (Novice/Virus), not Level 85 Lynx");
    assert.strictEqual(stats.prestigeTier, 1, "Prestige tier must be 1 (Bronze), not Tier 3 (Gold)");
    assert.strictEqual(stats.species, 'Virus', "Species must be Virus, not Lynx");
    console.log("✓ Test 1 Passed: 0 logs completely zeroes out ghost peakXP and awards Level 1 Bronze Virus");
}

// -------------------------------------------------------------------------
// TEST 2: New Account Logs 1 Workout (The Exact User Bug Scenario)
// -------------------------------------------------------------------------
{
    console.log("\n--- Test 2: New Account Logs 1 Workout with 86,000 ghost PeakXP ---");
    const ghostPeakXP = 86000;
    const workout1 = createWorkoutLog('log_1', 1, Date.now());
    const singleLog = [workout1];

    const groundTruthXP = calculateTotalXP(singleLog, sample1RM);
    console.log(`Ground truth XP for 1 workout: ${groundTruthXP} XP`);
    assert(groundTruthXP >= 100 && groundTruthXP <= 2000, "1 workout should yield ~100-1500 XP");

    const stats = compileStats(singleLog, sample1RM, 75, "FreshLifter", null, null, null, ghostPeakXP);

    console.log(`Compiled Stats -> XP: ${stats.xp}, Level: ${stats.level}, Rank: ${stats.rankName}, Species: ${stats.species}, Prestige: ${stats.prestigeName}`);

    assert.strictEqual(stats.xp, groundTruthXP, `XP must match ground-truth (${groundTruthXP}), NOT ghost 86,000`);
    assert.strictEqual(stats.peakXP, groundTruthXP, `peakXP must be healed to ground-truth (${groundTruthXP})`);
    assert(stats.level <= 3, `Lifter level (${stats.level}) must be early beginner (Level 1-3), not Level 85`);
    assert.strictEqual(stats.prestigeTier, 1, "Prestige tier must be Bronze (Tier 1)");
    assert.notStrictEqual(stats.species, 'Lynx', "Lifter MUST NOT be Lynx!");
    console.log("✓ Test 2 Passed: 1 workout strictly clamps to ground truth (~350 XP) and prevents Gold 3 Lynx");
}

// -------------------------------------------------------------------------
// TEST 3: Legitimate High-Water Mark for Active Lifter (100+ Workouts)
// -------------------------------------------------------------------------
{
    console.log("\n--- Test 3: Legitimate High-Water Mark for Active Lifter ---");
    // Simulate 120 legitimate workouts
    const now = Date.now();
    const hundredLogs = [];
    for (let i = 0; i < 120; i++) {
        hundredLogs.push(createWorkoutLog(`log_${i}`, (i % 7) + 1, now - (120 - i) * 86400000));
    }

    const calculatedXP = calculateTotalXP(hundredLogs, sample1RM);
    console.log(`Calculated XP for 120 workouts: ${calculatedXP} XP`);
    assert(calculatedXP > 10000, "120 workouts must yield substantial XP");

    // Suppose user edited a log and calculatedXP dropped slightly below their peak
    const legitimatePeakXP = calculatedXP + 500;
    const stats = compileStats(hundredLogs, sample1RM, 75, "VeteranLifter", null, null, null, legitimatePeakXP);

    assert.strictEqual(stats.xp, legitimatePeakXP, "Legitimate high-water mark must be preserved for veteran lifters");
    assert.strictEqual(stats.peakXP, legitimatePeakXP, "peakXP must remain at high-water mark");
    console.log(`✓ Test 3 Passed: Legitimate high-water mark (${legitimatePeakXP} XP) fully preserved for active lifter`);
}

// -------------------------------------------------------------------------
// TEST 4: sessionAutoAdvance Protection on Day 1
// -------------------------------------------------------------------------
{
    console.log("\n--- Test 4: sessionAutoAdvance with ghost PeakXP on Day 1 ---");
    const sampleProgram = {
        "1": { name: "Push Day", exercises: [{ name: "Bench Press" }] },
        "2": { name: "Rest & Recovery", exercises: [] }
    };

    const ghostPeakXP = 86000;
    const setTime = Date.now() - 3600000 * 8; // 8 hours ago
    const newLogs = [createWorkoutLog('log_adv_1', 1, setTime)];

    const res = executeAutoAdvance({
        currentDay: 1,
        trueDay: 1,
        logs: newLogs,
        drafts: {},
        program: sampleProgram,
        lastAdvanceDate: null,
        sessionId: 'session_1',
        peakXP: ghostPeakXP,
        userStats: { xp: ghostPeakXP, user1RM: sample1RM },
        now: Date.now()
    });

    assert.strictEqual(res.advanced, true, "Session should auto-advance");
    console.log(`autoAdvance result -> nextPeakXP: ${res.nextPeakXP}, earnedXP: ${res.earnedXP}`);
    assert(res.nextPeakXP < 5000, `nextPeakXP (${res.nextPeakXP}) must be grounded to session XP, not ~86,000`);
    console.log("✓ Test 4 Passed: sessionAutoAdvance sanitized ghost peakXP during day advance");
}

console.log("\n=======================================================");
console.log("ALL 4 XP ISOLATION & AUDIT TESTS PASSED SUCCESSFULLY! ✓");
console.log("=======================================================\n");
