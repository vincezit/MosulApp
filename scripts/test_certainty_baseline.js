import {
    calculatePersonalizedK,
    calculateCurrent1RM,
    calculateOverloadIncrement,
    calculateE1RM,
    calculateLoadFrom1RM,
    calculateRepsFrom1RM,
    calculateRPEFrom1RM,
    updateFatigueSensitivity,
    getLiftKey
} from '../src/utils/helpers.js';

import { SCALAR_MATRIX } from '../src/utils/mhe/scalars.js';

console.log('===============================================================');
console.log('       STRENGTH OPTI: STATISTICAL CERTAINTY BASELINE SUITE     ');
console.log('===============================================================\n');

const results = {};

// ----------------------------------------------------------------------------
// SUITE 1: K-Factor Personalization (Rep-Intensity Endurance Curve)
// ----------------------------------------------------------------------------
console.log('>>> SUITE 1: K-Factor Personalization');

// Baseline Anchor: 100kg 1eRM
const baseAnchorLog = {
    exercise: 'Squat',
    timestamp: Date.now() - 5 * 24 * 60 * 60 * 1000,
    sets: [{ weight: 90, reps: 3, rpe: 9 }] // 1eRM ≈ 100kg
};

// 1A. Consistent lifter (tight K ≈ 30 across 5 sessions)
// 75kg x 9 reps @ 8 RPE (effective reps 11, load ratio 0.75) -> implied K = (11-1)/(1-0.75) = 10 / 0.25 = 40
// 70kg x 10 reps @ 8 RPE (effective reps 12, load ratio 0.70) -> implied K = (12-1)/(1-0.70) = 11 / 0.30 = 36.67
// Let's create logs where implied K is consistently around 30:
// loadRatio = 0.75 (75kg / 100kg). (eff - 1) / 0.25 = 30 -> eff = 8.5 reps -> 6.5 reps @ 8 RPE.
const consistentKLogs = [
    baseAnchorLog,
    { exercise: 'Squat', timestamp: Date.now() - 4 * 86400000, sets: [{ weight: 75, reps: 7, rpe: 8.5 }] },
    { exercise: 'Squat', timestamp: Date.now() - 3 * 86400000, sets: [{ weight: 75, reps: 7, rpe: 8.5 }] },
    { exercise: 'Squat', timestamp: Date.now() - 2 * 86400000, sets: [{ weight: 70, reps: 8, rpe: 8.0 }] },
    { exercise: 'Squat', timestamp: Date.now() - 1 * 86400000, sets: [{ weight: 70, reps: 8, rpe: 8.0 }] }
];
const res1A = calculatePersonalizedK(consistentKLogs, 'Squat', 36);

// 1B. Erratic lifter (wildly fluctuating reps/RPE due to inconsistent technique/fatigue)
const erraticKLogs = [
    baseAnchorLog,
    { exercise: 'Squat', timestamp: Date.now() - 4 * 86400000, sets: [{ weight: 75, reps: 6, rpe: 9.0 }] }, // very low endurance (K ~ 24)
    { exercise: 'Squat', timestamp: Date.now() - 3 * 86400000, sets: [{ weight: 75, reps: 12, rpe: 8.0 }] }, // massive endurance (K ~ 48)
    { exercise: 'Squat', timestamp: Date.now() - 2 * 86400000, sets: [{ weight: 70, reps: 7, rpe: 9.5 }] }, // low endurance
    { exercise: 'Squat', timestamp: Date.now() - 1 * 86400000, sets: [{ weight: 70, reps: 14, rpe: 8.0 }] }  // massive endurance
];
const res1B = calculatePersonalizedK(erraticKLogs, 'Squat', 36);

// 1C. Sparse lifter (only 1 baseline + 1 test set)
const sparseKLogs = [
    baseAnchorLog,
    { exercise: 'Squat', timestamp: Date.now() - 1 * 86400000, sets: [{ weight: 75, reps: 7, rpe: 8.5 }] }
];
const res1C = calculatePersonalizedK(sparseKLogs, 'Squat', 36);

results.suite1 = {
    consistent: { k: res1A.k, confidence: res1A.confidence },
    erratic: { k: res1B.k, confidence: res1B.confidence },
    sparse: { k: res1C.k, confidence: res1C.confidence }
};

console.log('  1A Consistent:', results.suite1.consistent);
console.log('  1B Erratic:   ', results.suite1.erratic);
console.log('  1C Sparse:    ', results.suite1.sparse);


// ----------------------------------------------------------------------------
// SUITE 2: 1RM State Estimation & Downward/Upward Adaptation
// ----------------------------------------------------------------------------
console.log('\n>>> SUITE 2: 1RM State Estimation');

// 2A. Steady Lifter (4 consistent sessions near 100kg)
const steadyLogs = [
    { exercise: 'Bench Press', timestamp: 1000, sets: [{ weight: 85, reps: 5, rpe: 8 }] }, // e1rm ≈ 99.1
    { exercise: 'Bench Press', timestamp: 2000, sets: [{ weight: 85, reps: 5, rpe: 8 }] },
    { exercise: 'Bench Press', timestamp: 3000, sets: [{ weight: 87.5, reps: 5, rpe: 8.5 }] }, // e1rm ≈ 100.4
    { exercise: 'Bench Press', timestamp: 4000, sets: [{ weight: 87.5, reps: 5, rpe: 8 }] }    // e1rm ≈ 102.0
];
const res2A = calculateCurrent1RM(steadyLogs, { bench: 98 });

// 2B. Single Off-Day / Bad Sleep (100kg lifter has 1 bad session at 80kg, then returns to 100kg)
const offDayLogs = [
    { exercise: 'Bench Press', timestamp: 1000, sets: [{ weight: 100, reps: 1, rpe: 10 }] }, // e1rm = 100
    { exercise: 'Bench Press', timestamp: 2000, sets: [{ weight: 80, reps: 3, rpe: 9.5 }] },  // bad day: e1rm ≈ 86.8
    { exercise: 'Bench Press', timestamp: 3000, sets: [{ weight: 100, reps: 1, rpe: 10 }] }   // recovered: e1rm = 100
];
const res2B_duringOffDay = calculateCurrent1RM(offDayLogs.slice(0, 2), { bench: 100 });
const res2B_recovered = calculateCurrent1RM(offDayLogs, { bench: 100 });

// 2C. Deliberate Lighter Sessions (3 consecutive sessions at 70kg)
const deloadLogs = [
    { exercise: 'Bench Press', timestamp: 1000, sets: [{ weight: 100, reps: 1, rpe: 10 }] },
    { exercise: 'Bench Press', timestamp: 2000, sets: [{ weight: 70, reps: 5, rpe: 8 }] }, // e1rm ≈ 81.6
    { exercise: 'Bench Press', timestamp: 3000, sets: [{ weight: 70, reps: 5, rpe: 8 }] },
    { exercise: 'Bench Press', timestamp: 4000, sets: [{ weight: 70, reps: 5, rpe: 8 }] }
];
const res2C = calculateCurrent1RM(deloadLogs, { bench: 100 });

// 2D. Noisy Proxy Set (15 reps @ RPE 7 vs 2 reps @ RPE 9.5)
const noisySetE1RM = calculateE1RM(50, 15, 7, 36);
const cleanSetE1RM = calculateE1RM(95, 2, 9.5, 36);

results.suite2 = {
    steadyFinal1RM: res2A.bench,
    offDayDuring1RM: res2B_duringOffDay.bench,
    offDayRecovered1RM: res2B_recovered.bench,
    deloadFinal1RM: res2C.bench,
    noisySetE1RM: Math.round(noisySetE1RM * 10) / 10,
    cleanSetE1RM: Math.round(cleanSetE1RM * 10) / 10
};

console.log('  2A Steady 1RM:        ', results.suite2.steadyFinal1RM);
console.log('  2B Off-Day (During):  ', results.suite2.offDayDuring1RM);
console.log('  2B Off-Day (Recovered):', results.suite2.offDayRecovered1RM);
console.log('  2C Deload 1RM:        ', results.suite2.deloadFinal1RM);
console.log('  2D Noisy Proxy e1RM:  ', results.suite2.noisySetE1RM);
console.log('  2D Clean Set e1RM:    ', results.suite2.cleanSetE1RM);


// ----------------------------------------------------------------------------
// SUITE 3: Overload Progression Increments
// ----------------------------------------------------------------------------
console.log('\n>>> SUITE 3: Overload Progression Increments');

// 3A. Brand new exercise (only 1 log, minimal history)
const threeDaysAgo = Date.now() - 3 * 86400000;
const res3A = calculateOverloadIncrement(100, 'int', 75, 'bench', [{ timestamp: threeDaysAgo }], {
    observations: [{ t: 0, z: 100 }],
    phase: 'linear'
});

// 3B. Established steady exercise (smooth linear progression)
const res3B = calculateOverloadIncrement(100, 'int', 75, 'bench', [{ timestamp: threeDaysAgo }], {
    observations: [
        { t: 0, z: 96 },
        { t: 1, z: 98 },
        { t: 2, z: 100 }
    ],
    phase: 'linear'
});

// 3C. Highly volatile exercise (rollercoaster history)
const res3C = calculateOverloadIncrement(100, 'int', 75, 'bench', [{ timestamp: threeDaysAgo }], {
    observations: [
        { t: 0, z: 108 },
        { t: 1, z: 88 },
        { t: 2, z: 104 }
    ],
    phase: 'linear'
});

results.suite3 = {
    newExerciseInc: res3A,
    steadyExerciseInc: res3B,
    volatileExerciseInc: res3C
};

console.log('  3A New Exercise Increment:     ', results.suite3.newExerciseInc);
console.log('  3B Steady Exercise Increment:  ', results.suite3.steadyExerciseInc);
console.log('  3C Volatile Exercise Increment:', results.suite3.volatileExerciseInc);


// ----------------------------------------------------------------------------
// SUITE 4: Cross-Exercise Derivation & Calibration
// ----------------------------------------------------------------------------
console.log('\n>>> SUITE 4: Cross-Exercise Derivation');

// Parent lift: Bench Press 100kg
const baseParent1RM = { bench: 100 };

// 4A. Unlogged child lift (Dumbbell Bench derived from Bench via scalar 0.40)
const res4A = calculateCurrent1RM([], baseParent1RM);

// 4B. Lifter logs their first real DB Bench set: 32kg x 8 reps @ 8 RPE (e1rm ≈ 41kg)
const firstChildLogs = [
    { exercise: 'DB Bench Press', timestamp: 1000, sets: [{ weight: 32, reps: 8, rpe: 8 }] }
];
const res4B = calculateCurrent1RM(firstChildLogs, res4A);

// 4C. What if parent bench increases to 110kg later?
const parentUpdatedLogs = [
    { exercise: 'Bench Press', timestamp: 2000, sets: [{ weight: 110, reps: 1, rpe: 10 }] },
    { exercise: 'DB Bench Press', timestamp: 1000, sets: [{ weight: 32, reps: 8, rpe: 8 }] }
];
const res4C = calculateCurrent1RM(parentUpdatedLogs, {});

results.suite4 = {
    initialDerivedDBBench: res4A.db_bench,
    afterFirstRealLogDBBench: res4B.db_bench,
    afterParentGrewDBBench: res4C.db_bench
};

console.log('  4A Initial Derived DB Bench:      ', results.suite4.initialDerivedDBBench);
console.log('  4B After First Real Log DB Bench: ', results.suite4.afterFirstRealLogDBBench);
console.log('  4C After Parent Lift Grew to 110kg:', results.suite4.afterParentGrewDBBench);


// ----------------------------------------------------------------------------
// SUITE 5: In-Session Autoregulation (ExerciseCard Logic)
// ----------------------------------------------------------------------------
console.log('\n>>> SUITE 5: In-Session Autoregulation');

// Simulated Workout State: 100kg 1RM, Target: 80kg x 8 @ 8
const stored1RM = 100;
const targetReps = 8;
const targetRPE = 8;
const targetLoad = calculateLoadFrom1RM(stored1RM, targetReps, targetRPE, 36).load;

// 5A. Perfect compliance: lifter does 80kg x 8 @ 8
const implied5A = calculateE1RM(80, 8, 8, 36);

// 5B. Lifter enters 60kg on Set 1 ahead of time (reps empty)
// In our updated ExerciseCard, implied = calculateE1RM(60, targetReps, targetRPE, 36)
const implied5B = calculateE1RM(60, targetReps, targetRPE, 36);
const set1RepsRec = calculateRepsFrom1RM(implied5B, 60, targetRPE, 36);
const set2LoadRec = calculateLoadFrom1RM(implied5B, targetReps, targetRPE, 36).load;

// 5C. Lifter makes a typo: enters 15kg instead of 75kg
const implied5C = calculateE1RM(15, targetReps, targetRPE, 36);
const anchor = stored1RM;
const floor = Math.max(5.0, anchor * 0.40);
const ceil = Math.max(anchor * 1.25, anchor + 25.0);
const isTypoOutlier = implied5C < floor || implied5C > ceil;
const guardedSession1RM = isTypoOutlier ? stored1RM : Math.min(implied5C, stored1RM);
const guardedSet2Load = calculateLoadFrom1RM(guardedSession1RM, targetReps, targetRPE, 36).load;
const repsAtTypoWeight = calculateRepsFrom1RM(stored1RM, 15, targetRPE, 36);

results.suite5 = {
    targetPrescription: targetLoad,
    perfectMatchImplied1RM: Math.round(implied5A * 10) / 10,
    deliberateLighterImplied1RM: Math.round(implied5B * 10) / 10,
    deliberateLighterSet1Reps: set1RepsRec,
    deliberateLighterSet2Load: set2LoadRec,
    typoImplied1RM: Math.round(implied5C * 10) / 10,
    typoDetectedAsOutlier: isTypoOutlier,
    guardedSession1RM: guardedSession1RM,
    guardedSet2Load: guardedSet2Load,
    repsAtTypoWeight: repsAtTypoWeight
};

console.log('  5A Target Prescription:         ', results.suite5.targetPrescription + 'kg');
console.log('  5A Perfect Match Implied 1RM:   ', results.suite5.perfectMatchImplied1RM + 'kg');
console.log('  5B Lighter Intent Implied 1RM:  ', results.suite5.deliberateLighterImplied1RM + 'kg');
console.log('  5B Lighter Intent Set 1 Reps:   ', results.suite5.deliberateLighterSet1Reps);
console.log('  5B Lighter Intent Set 2 Load:   ', results.suite5.deliberateLighterSet2Load + 'kg');
console.log('  5C Typo (15kg) Implied 1RM:     ', results.suite5.typoImplied1RM + 'kg');
console.log('  5C Typo Detected As Outlier:    ', results.suite5.typoDetectedAsOutlier);
console.log('  5C Guarded Session 1RM:         ', results.suite5.guardedSession1RM + 'kg');
console.log('  5C Guarded Set 2 Load:          ', results.suite5.guardedSet2Load + 'kg');
console.log('  5C Reps at Typo Load (Capped):  ', results.suite5.repsAtTypoWeight);


// ----------------------------------------------------------------------------
// SUITE 6: Fatigue Sensitivity Learning
// ----------------------------------------------------------------------------
console.log('\n>>> SUITE 6: Fatigue Sensitivity Learning');

// Initial state
let currentParams6A = { sensitivity: 0.02, errorAcc: 0, updateCount: 0 };
// 6A. Consistent Under-Prediction: user lifts 5kg more than predicted 7 times (cumulative +35kg)
for (let i = 0; i < 7; i++) {
    currentParams6A = updateFatigueSensitivity(currentParams6A, 80, 85);
}

// 6B. Single Random Fluke: 1 set with 15kg error, then 5 sets with 0kg error
let currentParams6B = { sensitivity: 0.02, errorAcc: 0, updateCount: 0 };
currentParams6B = updateFatigueSensitivity(currentParams6B, 80, 95); // +15kg error
for (let i = 0; i < 5; i++) {
    currentParams6B = updateFatigueSensitivity(currentParams6B, 80, 80); // 0 error
}

results.suite6 = {
    consistentShiftParams: currentParams6A,
    flukeParams: currentParams6B
};

console.log('  6A Consistent Shift Result:', results.suite6.consistentShiftParams);
console.log('  6B Single Fluke Result:    ', results.suite6.flukeParams);

console.log('\n===============================================================');
console.log('                   BASELINE RECORDING COMPLETE                 ');
console.log('===============================================================');
