import { isCoreExercise, normalizeExerciseName } from '../src/utils/helpers.js';
import { 
    submitCommunityExercise, 
    getPendingCommunityExercises, 
    getMyCommunityExercises, 
    updateCommunityExercise, 
    deleteCommunityExercise,
    getCertifiedCommunityExercises
} from '../src/utils/supabase.js';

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
    console.log('\n=== TEST SUITE: JURY SYSTEM FIXES (A, B, C, D) ===\n');

    // -------------------------------------------------------------
    // PART A: Core Exercise Detection & Rejection
    // -------------------------------------------------------------
    console.log('[PART A] Core Exercise Filter & Rejection');

    // Test 1: Helper identifies core exercises correctly
    assert(isCoreExercise('Squat (High Bar)') === true, 'Squat (High Bar) recognized as core');
    assert(isCoreExercise('squat (low bar)') === true, 'squat (low bar) recognized as core case-insensitively');
    assert(isCoreExercise('Deadlift (Conventional)') === true, 'Deadlift (Conventional) recognized as core');
    assert(isCoreExercise('Bench Press (Competition)') === true, 'Bench Press (Competition) recognized as core');
    assert(isCoreExercise('Pullups') === true, 'Pullups recognized as core');
    assert(isCoreExercise('Outdoor Run') === true, 'Outdoor Run recognized as core cardio');
    assert(isCoreExercise('Treadmill Walk') === true, 'Treadmill Walk recognized as core cardio');

    // Test 2: Custom exercises are NOT flagged as core
    assert(isCoreExercise('Incline Dumbbell Flye') === false, 'Incline Dumbbell Flye recognized as custom');
    assert(isCoreExercise('Bulgarian Deficit Romanian Deadlift') === false, 'Bulgarian Deficit Romanian Deadlift recognized as custom');
    assert(isCoreExercise('Cable Lateral Raise') === false, 'Cable Lateral Raise recognized as custom');
    assert(isCoreExercise('Pendlay Row') === true, 'Pendlay Row recognized as core barbell row');

    // Test 3: submitCommunityExercise rejects core exercises
    const rejectedSquat = await submitCommunityExercise({
        name: 'Squat (High Bar)',
        muscles: { quads: 100 },
        category: 'strength',
        equipment: 'barbell'
    });
    assert(rejectedSquat && rejectedSquat.error === 'core_exercise', 'submitCommunityExercise rejects Squat (High Bar)');

    const rejectedDeadlift = await submitCommunityExercise({
        name: 'Deadlift (Conventional)',
        muscles: { glutes: 100 },
        category: 'strength',
        equipment: 'barbell'
    });
    assert(rejectedDeadlift && rejectedDeadlift.error === 'core_exercise', 'submitCommunityExercise rejects Deadlift (Conventional)');

    // -------------------------------------------------------------
    // PART B: Equipment Selection & Non-Hardcoded Values
    // -------------------------------------------------------------
    console.log('\n[PART B] Equipment Specification');

    // Test 4: Cable exercise retains 'cable' equipment
    const cableProp = await submitCommunityExercise({
        name: 'Dual Cable Overhead Triceps Extension',
        category: 'strength',
        equipment: 'cable',
        muscles: { triceps: 100 },
        cns: 0.2,
        axial: 0.0,
        scalar: 0.7
    });
    assert(cableProp && cableProp.equipment === 'cable', 'Cable exercise retains "cable" equipment');

    // Test 5: Machine exercise retains 'machine' equipment
    const machineProp = await submitCommunityExercise({
        name: 'Seated Iso-Lateral Chest Press',
        category: 'strength',
        equipment: 'machine',
        muscles: { chest: 80, triceps: 20 },
        cns: 0.35,
        axial: 0.0,
        scalar: 0.8
    });
    assert(machineProp && machineProp.equipment === 'machine', 'Machine exercise retains "machine" equipment');

    // Test 6: Default fallback when equipment omitted is barbell, not dumbbell
    const fallbackProp = await submitCommunityExercise({
        name: 'Deficit Romanian Stiff Leg Lift',
        category: 'strength',
        muscles: { hamstrings: 70, glutes: 30 },
        cns: 0.7,
        axial: 0.6,
        scalar: 0.9
    });
    assert(fallbackProp && fallbackProp.equipment === 'barbell', 'Omitted equipment falls back to barbell, not dumbbell');

    // -------------------------------------------------------------
    // PART C: Certified Exercise Immutability (Locking)
    // -------------------------------------------------------------
    console.log('\n[PART C] Certified Exercise Immutability');

    // Test 7: Create a proposal and simulate community consensus (reaching certified status)
    const legitProp = await submitCommunityExercise({
        name: 'Bayesian Cable Curl',
        category: 'strength',
        equipment: 'cable',
        muscles: { biceps: 100 },
        cns: 0.25,
        axial: 0.0,
        scalar: 0.6
    });
    assert(legitProp && legitProp.status === 'pending', 'Bayesian Cable Curl created as pending');

    // While pending, author CAN edit
    const pendingEdit = await updateCommunityExercise(legitProp.id, {
        cns: 0.3
    });
    assert(pendingEdit && pendingEdit.cns === 0.3, 'Pending proposal can be edited by author');

    // Now artificially transition the proposal to certified
    const rawList = JSON.parse(store['pwa_community_exercise_proposals'] || '[]');
    const idx = rawList.findIndex(p => p.id === legitProp.id);
    if (idx !== -1) {
        rawList[idx].status = 'certified';
        rawList[idx].approvals = 3;
        store['pwa_community_exercise_proposals'] = JSON.stringify(rawList);
    }

    // Test 8: Attempting to edit a certified exercise is rejected
    const certifiedEdit = await updateCommunityExercise(legitProp.id, {
        name: 'Hacked Certified Exercise Name',
        cns: 0.99
    });
    assert(certifiedEdit && certifiedEdit.error === 'already_certified', 'updateCommunityExercise rejects editing certified exercises');

    // Test 9: Attempting to delete a certified exercise is rejected
    const deleteAttempt = await deleteCommunityExercise(legitProp.id);
    assert(deleteAttempt === false, 'deleteCommunityExercise returns false and rejects deleting certified exercises');

    // Verify it is still in the storage unchanged
    const afterCheck = JSON.parse(store['pwa_community_exercise_proposals'] || '[]').find(p => p.id === legitProp.id);
    assert(afterCheck && afterCheck.status === 'certified', 'Certified exercise remained intact');
    assert(afterCheck.name !== 'Hacked Certified Exercise Name', 'Certified exercise name was not overwritten');

    // -------------------------------------------------------------
    // PART D: Separate Categorization & Catalog Hygiene
    // -------------------------------------------------------------
    console.log('\n[PART D] Separate Catalog Dropdown & Core Exercise Cleansing');

    // Test 10: Inject legacy core exercise proposal into localStorage to test automatic cleanup
    const pollutedList = JSON.parse(store['pwa_community_exercise_proposals'] || '[]');
    pollutedList.push({
        id: 'legacy-core-err-1',
        name: 'Deadlift (Conventional)',
        status: 'pending',
        category: 'strength',
        equipment: 'dumbbell',
        created_at: new Date().toISOString()
    });
    store['pwa_community_exercise_proposals'] = JSON.stringify(pollutedList);

    // Fetch proposals via getMyCommunityExercises() and getPendingCommunityExercises()
    const myCleaned = await getMyCommunityExercises();
    assert(!myCleaned.some(p => p.name === 'Deadlift (Conventional)'), 'getMyCommunityExercises cleanses legacy core exercises');

    const pendingCleaned = await getPendingCommunityExercises();
    assert(!pendingCleaned.some(p => p.name === 'Deadlift (Conventional)'), 'getPendingCommunityExercises cleanses legacy core exercises');

    // Test 11: Certified exercises are accessible for the dropdown
    const certifiedCatalog = await getCertifiedCommunityExercises();
    assert(certifiedCatalog.some(p => p.name === 'Bayesian Cable Curl'), 'getCertifiedCommunityExercises includes approved exercises');

    // -------------------------------------------------------------
    // PART E: Ratio-to-Highest-Focus Normalization & Noise Rejection
    // -------------------------------------------------------------
    console.log('\n[PART E] Highest Focus Ratio Normalization & Noise Rejection');

    // Import calculateMedianExerciseParams dynamically
    const { calculateMedianExerciseParams } = await import('../src/utils/supabase.js');

    const faultyProposal = {
        name: 'Incline Dumbbell Hex Press',
        cns: 0.5,
        axial: 0.0,
        muscles: { biceps: 90, quads: 10 } // Faulty novice input
    };

    const calibrations = [
        // Novice submitter
        { voter: 'novice', cns: 0.8, axial: 1.0, scalar: 0.5, muscles: { biceps: 90, quads: 10 } },
        // Experienced Reviewer 1
        { voter: 'veteran1', cns: 0.45, axial: 0.0, scalar: 0.7, muscles: { chest: 80, front_delt: 20, triceps: 20, calves: 2 } },
        // Experienced Reviewer 2
        { voter: 'veteran2', cns: 0.45, axial: 0.0, scalar: 0.7, muscles: { chest: 70, front_delt: 21, triceps: 14 } }
    ];

    const consensus = calculateMedianExerciseParams(faultyProposal, calibrations);

    // 1. Prime mover is chest, normalized to 100
    assert(consensus.muscles.chest === 100, `Highest focus muscle (chest) normalized to 100 (got: ${consensus.muscles.chest})`);

    // 2. Synergists normalized on the basis of ratio to chest
    assert(consensus.muscles.front_delt === 25, `Synergist front_delt resolved to 25% of chest (got: ${consensus.muscles.front_delt})`);
    assert(consensus.muscles.triceps === 20, `Synergist triceps resolved to 20% of chest (got: ${consensus.muscles.triceps})`);

    // 3. Noise rejection: novice's biceps and quads, and stray calves (2) are eliminated
    assert(consensus.muscles.biceps === undefined, 'Novice faulty biceps completely rejected to undefined');
    assert(consensus.muscles.quads === undefined, 'Novice faulty quads completely rejected to undefined');
    assert(consensus.muscles.calves === undefined, 'Single-voter stray calves (2) rejected as noise');

    // -------------------------------------------------------------
    // PART F: Unapproved Exercise Power Score Clipping
    // -------------------------------------------------------------
    console.log('\n[PART F] Unapproved Exercise Power Score Clipping');

    const { calculateSetPowerScore } = await import('../src/utils/gamification.js');

    // 1. Unapproved custom exercise with high weight and low scalar attempt
    // If not clipped, a 100kg x 10 rep set would yield 220 points (capped at max).
    // With clipping, scalar is bounded to >= 1.0, and set score ceiling is clipped to 75.
    const unapprovedSetScore = calculateSetPowerScore('Ultra Rogue Hack Lift', { weight: 100, reps: 10 }, 75);
    assert(unapprovedSetScore <= 75, `Unapproved exercise power score clipped towards non-abuseable bound (<= 75, got: ${unapprovedSetScore})`);

    // 2. Approved core exercise is not restricted by the unapproved 75-pt cap and can reach full score
    const approvedCoreSetScore = calculateSetPowerScore('Bench Press', { weight: 160, reps: 3 }, 75);
    assert(approvedCoreSetScore > 75, `Approved core exercise unlocks full points above 75 (got: ${approvedCoreSetScore})`);

    // 3. Community Certified exercise is recognized as approved and unlocks full points
    // 'Bayesian Cable Curl' was certified in PART C
    const certifiedSetScore = calculateSetPowerScore('Bayesian Cable Curl', { weight: 70, reps: 10 }, 75);
    assert(certifiedSetScore > 75, `Certified community exercise recognized as approved and unlocks full score (got: ${certifiedSetScore})`);

    console.log(`\n========================================`);
    console.log(`TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`);
    console.log(`========================================\n`);

    if (failed > 0) {
        process.exit(1);
    }
}

runTests().catch(err => {
    console.error('Unhandled error during tests:', err);
    process.exit(1);
});
