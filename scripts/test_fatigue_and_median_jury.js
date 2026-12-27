import { calculateSetStress } from '../src/utils/helpers.js';
import { 
    calculateMedian, 
    calculateMedianExerciseParams, 
    voteCommunityExercise,
    submitCommunityExercise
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
    console.log('\n=== TEST SUITE: PRIME-NORMALIZED FATIGUE & JURY MEDIAN CONSENSUS ===\n');

    // -------------------------------------------------------------
    // PART 1: Prime-Normalized Peripheral Fatigue (Zero-Sum Dilution Fix)
    // -------------------------------------------------------------
    console.log('[PART 1] Prime-Normalized Peripheral Fatigue Calculation');

    const testSet = { weight: 140, reps: 5, rpe: 8 };

    // Exercise A: Squat defined simply as 100% quads
    const squatCoarse = {
        name: 'Squat Coarse',
        cns: 1.0,
        axial: 1.2,
        muscles: { quads: 100 }
    };

    // Exercise B: Squat defined accurately with synergists (quads: 70, glutes: 35, erectors: 20)
    // Note: peak rating is 70 (quads). Quads should get 100% stimulus, glutes 50%, erectors 28.6%
    const squatDetailed = {
        name: 'Squat Detailed',
        cns: 1.0,
        axial: 1.2,
        muscles: { quads: 70, glutes: 35, erectors: 20 }
    };

    const stressCoarse = calculateSetStress(testSet, 175, 'strength', squatCoarse);
    const stressDetailed = calculateSetStress(testSet, 175, 'strength', squatDetailed);

    // Test 1: Quads fatigue must be virtually identical between coarse and detailed models
    // (Under the old zero-sum pie, quads would have plummeted by 44% from 70/(70+35+20) = 56%)
    const quadDiff = Math.abs(stressCoarse.peripheral.quads - stressDetailed.peripheral.quads);
    assert(quadDiff < 0.001, `Prime mover quads fatigue preserved without dilution penalty (Coarse: ${stressCoarse.peripheral.quads.toFixed(3)}, Detailed: ${stressDetailed.peripheral.quads.toFixed(3)})`);

    // Test 2: Synergists scale relative to the peak muscle rating
    // Glutes rating is 35 / 70 = 0.50x of quads
    const gluteRatio = stressDetailed.peripheral.glutes / stressDetailed.peripheral.quads;
    assert(Math.abs(gluteRatio - 0.5) < 0.01, `Synergist glutes scale precisely relative to peak mover (glutes: ${stressDetailed.peripheral.glutes.toFixed(3)} = ${(gluteRatio * 100).toFixed(1)}% of quads)`);

    // Test 3: Systemic CNS and Axial stress remain completely invariant
    assert(Math.abs(stressCoarse.cns - stressDetailed.cns) < 0.001, `Systemic CNS stress invariant across muscle definitions (${stressCoarse.cns.toFixed(3)})`);
    assert(Math.abs(stressCoarse.axial - stressDetailed.axial) < 0.001, `Spinal Axial load invariant across muscle definitions (${stressCoarse.axial.toFixed(3)})`);

    // Test 4: Overhead Press vs Lateral Raise EMG physiological fidelity
    // OHP: front_delt: 100, triceps: 70, side_delt: 30
    // Lateral Raise: side_delt: 100
    const ohpExercise = {
        name: 'Overhead Press',
        cns: 0.6,
        axial: 0.8,
        muscles: { front_delt: 100, triceps: 70, side_delt: 30 }
    };
    const latRaiseExercise = {
        name: 'Lateral Raise',
        cns: 0.2,
        axial: 0.0,
        muscles: { side_delt: 100 }
    };

    const ohpStress = calculateSetStress({ reps: 8, rpe: 8 }, 80, 'strength', ohpExercise);
    const latRaiseStress = calculateSetStress({ reps: 12, rpe: 8 }, 20, 'strength', latRaiseExercise);

    assert(ohpStress.peripheral.front_delt > 0, 'OHP stimulates front delts at full prime mover rate');
    assert(ohpStress.peripheral.side_delt / ohpStress.peripheral.front_delt === 0.3, 'OHP recruits side delts at 30% of prime mover, matching EMG literature');
    assert(latRaiseStress.peripheral.side_delt > 0 && !latRaiseStress.peripheral.front_delt, 'Lateral raise isolate side delts without anterior delt bleed');

    // Test 5: Bodyweight, Isometric, and Endurance modalities prime-normalization
    const pushupEx = { name: 'Pushup', category: 'bodyweight', cns: 0.3, axial: 0.0, muscles: { chest: 60, triceps: 30 } };
    const plankEx = { name: 'Plank', category: 'isometric', cns: 0.1, axial: 0.0, muscles: { core: 100, obliques: 40 } };
    const runEx = { name: 'Run', category: 'Endurance', cns: 0.4, axial: 0.2, muscles: { quads: 50, calves: 25 } };

    const bwStress = calculateSetStress({ reps: 15, rpe: 8, weight: 0 }, 0, 'bodyweight', pushupEx);
    const isoStress = calculateSetStress({ reps: 60, rpe: 7, weight: 0 }, 0, 'isometric', plankEx);
    const endStress = calculateSetStress({ reps: 30, weight: 5, rpe: 3 }, 0, 'run', runEx);

    assert(Math.abs((bwStress.peripheral.triceps / bwStress.peripheral.chest) - 0.5) < 0.01, 'Bodyweight modality prime-normalization accurate (triceps = 50% chest)');
    assert(Math.abs((isoStress.peripheral.obliques / isoStress.peripheral.core) - 0.4) < 0.01, 'Isometric modality prime-normalization accurate (obliques = 40% core)');
    assert(Math.abs((endStress.peripheral.calves / endStress.peripheral.quads) - 0.5) < 0.01, 'Endurance modality prime-normalization accurate (calves = 50% quads)');


    // -------------------------------------------------------------
    // PART 2: Median Consensus Engine
    // -------------------------------------------------------------
    console.log('\n[PART 2] Median Consensus Math & Outlier Neutralization');

    // Test 6: Median calculation function on odd and even arrays
    assert(calculateMedian([0.2, 0.4, 0.8]) === 0.4, 'calculateMedian on odd set picks exact middle element');
    assert(calculateMedian([1.0, 2.0, 3.0, 4.0]) === 2.5, 'calculateMedian on even set averages two middle elements');
    assert(calculateMedian([2.0, 0.0, 0.0]) === 0.0, 'calculateMedian neutralizes extreme high outlier to 0.0');
    assert(calculateMedian([]) === 0, 'calculateMedian handles empty array gracefully');

    // Test 7: The "Machine Lateral Raise with 2.0x Axial Load" User Catch
    // Submitter authored a machine lateral raise with 2.0x axial load by accident.
    // Two peer reviewers approve and calibrate axial load down to 0.0x (seated machine).
    const machineLatRaiseProposal = {
        name: 'Machine Lateral Raise',
        category: 'strength',
        equipment: 'machine',
        muscles: { side_delt: 100 },
        cns: 0.2,
        axial: 2.0, // Flawed submission
        scalar: 0.35,
        submitted_by: 'novice_author'
    };

    const peerCalibrations = [
        // Submitter baseline
        { voter: 'novice_author', cns: 0.2, axial: 2.0, scalar: 0.35, muscles: { side_delt: 100 } },
        // Peer reviewer 1 tunes axial to 0.0
        { voter: 'veteran_lifter_1', cns: 0.2, axial: 0.0, scalar: 0.35, muscles: { side_delt: 100 } },
        // Peer reviewer 2 tunes axial to 0.0
        { voter: 'veteran_lifter_2', cns: 0.2, axial: 0.0, scalar: 0.35, muscles: { side_delt: 100 } }
    ];

    const resolvedParams = calculateMedianExerciseParams(machineLatRaiseProposal, peerCalibrations);
    assert(resolvedParams.axial === 0.0, `Machine Lateral Raise 2.0x axial outlier completely neutralized to 0.0x (got: ${resolvedParams.axial})`);
    assert(resolvedParams.cns === 0.2, `CNS factor preserved at 0.2x (got: ${resolvedParams.cns})`);
    assert(resolvedParams.muscles.side_delt === 100, `Muscle side_delt preserved at 100%`);

    // Test 8: Multi-reviewer muscle split consensus
    // Reviewers calibrate different muscle breakdowns for a complex compound
    const compoundProposal = {
        name: 'Hybrid Row',
        category: 'strength',
        cns: 0.7,
        axial: 0.8,
        scalar: 0.70,
        muscles: { lats: 70, upper_back: 60 }
    };
    const multiVoterCalibrations = [
        { voter: 'author', cns: 0.7, axial: 0.8, scalar: 0.70, muscles: { lats: 70, upper_back: 60 } },
        { voter: 'peer1', cns: 0.6, axial: 0.6, scalar: 0.70, muscles: { lats: 80, upper_back: 40, biceps: 30 } },
        { voter: 'peer2', cns: 0.6, axial: 0.7, scalar: 0.70, muscles: { lats: 75, upper_back: 50, biceps: 0 } }
    ];

    const compoundConsensus = calculateMedianExerciseParams(compoundProposal, multiVoterCalibrations);
    // lats: [70, 75, 80] -> median 75
    // upper_back: [40, 50, 60] -> median 50
    // biceps: [0, 0, 30] -> median 0 -> omitted
    // cns: [0.6, 0.6, 0.7] -> median 0.6
    // axial: [0.6, 0.7, 0.8] -> median 0.7
    assert(compoundConsensus.muscles.lats === 100, `Consensus highest focus muscle lats resolved to 100 (got: ${compoundConsensus.muscles.lats})`);
    assert(compoundConsensus.muscles.upper_back === 67, `Consensus upper_back ratio to highest focus resolved to 67 (got: ${compoundConsensus.muscles.upper_back})`);
    assert(compoundConsensus.muscles.biceps === undefined, `Minority single-voter synergist with 0 median correctly omitted (got: ${compoundConsensus.muscles.biceps})`);
    assert(compoundConsensus.cns === 0.6, `Consensus CNS resolved to median 0.6 (got: ${compoundConsensus.cns})`);
    assert(compoundConsensus.axial === 0.7, `Consensus Axial resolved to median 0.7 (got: ${compoundConsensus.axial})`);


    // -------------------------------------------------------------
    // PART 3: End-to-End Proposal Voting & Certification Lifecycle
    // -------------------------------------------------------------
    console.log('\n[PART 3] End-to-End Proposal Voting Lifecycle with Calibrations');

    // 1. Author submits exercise proposal with 2.0x axial outlier
    const submitted = await submitCommunityExercise({
        name: 'Plate Loaded Chest Press',
        category: 'strength',
        equipment: 'machine',
        muscles: { chest: 80, triceps: 20 },
        cns: 0.6,
        axial: 1.8, // Erroneous high axial compression on a chest press machine
        scalar: 0.85
    });

    assert(submitted && submitted.status === 'pending', 'Proposal created in pending state');
    assert(submitted.voter_calibrations && submitted.voter_calibrations.length === 1, 'Proposal initialized with submitter calibration');

    // 2. Peer Reviewer 1 votes approve with calibrated axial = 0.0
    const vote1 = await voteCommunityExercise(submitted.id, 'approve', 'peer_reviewer_1', {
        cns: 0.5,
        axial: 0.0,
        scalar: 0.85,
        muscles: { chest: 80, triceps: 30 }
    });
    assert(vote1.approvals === 2, 'First peer vote registered (total approvals: 2)');
    assert(vote1.status === 'pending', 'Proposal still pending (needs 3 approvals)');
    assert(vote1.voter_calibrations.length === 2, 'Peer 1 calibration recorded');

    // 3. Peer Reviewer 2 votes approve with calibrated axial = 0.0
    const vote2 = await voteCommunityExercise(submitted.id, 'approve', 'peer_reviewer_2', {
        cns: 0.5,
        axial: 0.0,
        scalar: 0.85,
        muscles: { chest: 85, triceps: 30 }
    });
    assert(vote2.approvals === 3, 'Second peer vote registered (total approvals: 3)');
    assert(vote2.status === 'certified', 'Proposal officially certified upon reaching 3 approvals');
    assert(vote2.axial === 0.0, `Certified axial load resolved to median 0.0x from [1.8, 0.0, 0.0] (got: ${vote2.axial})`);
    assert(vote2.cns === 0.5, `Certified CNS resolved to median 0.5x from [0.6, 0.5, 0.5] (got: ${vote2.cns})`);
    assert(vote2.muscles.chest === 100, `Certified prime mover chest normalized to 100 (got: ${vote2.muscles.chest})`);
    assert(vote2.muscles.triceps === 35, `Certified synergist triceps resolved to 35% of chest from [25%, 38%, 35%] (got: ${vote2.muscles.triceps})`);

    // 4. Duplicate voting prevention
    const dupVote = await voteCommunityExercise(submitted.id, 'approve', 'peer_reviewer_2');
    assert(dupVote.approvals === 3, 'Duplicate vote by same peer rejected and ignored');

    console.log(`\n=== RESULTS: ${passed} PASSED, ${failed} FAILED ===\n`);
    if (failed > 0) {
        process.exit(1);
    }
}

runTests().catch(err => {
    console.error('Test execution error:', err);
    process.exit(1);
});
