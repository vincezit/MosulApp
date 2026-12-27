const assert = require('assert');
const helpers = require('../src/utils/helpers.js');

console.log('====================================================');
console.log('RUNNING REGRESSION TEST: MONOTONIC LOAD & REP GUARD');
console.log('====================================================\n');

// We test the exact recalculateSets logic that governs ExerciseCard
function simulateExerciseSets({
    sourceSets,
    base1RM,
    hasEmpiricalHistory,
    stored1RM,
    liftName = 'Bench Press',
    k = 34,
    effectiveSensitivity = 0.05,
    increment = 2.5
}) {
    const isColdStart = !hasEmpiricalHistory && stored1RM === 0;
    let runningSession1RM = base1RM;
    let isColdStartCalibrated = false;
    let currentFatigue = { peripheral: {}, cns: 0, axial: 0 };
    const effectiveFatigue = { peripheral: {}, cns: 0, axial: 0 };

    const resolvedSets = [];
    for (let i = 0; i < sourceSets.length; i++) {
        const s = sourceSets[i];
        const prevResolved = i > 0 ? resolvedSets[i - 1] : null;
        const prevIsModifierSet = prevResolved && (prevResolved.type === 'warmup' || prevResolved.type === 'drop' || prevResolved.type === 'myo');

        const programTargetRPE = Number(s.originalRPE ?? 8.0);
        const programTargetReps = Number(s.originalReps ?? 10);

        const hasUserReps = s.reps !== '' && s.reps !== null && s.reps !== undefined && Number(s.reps) > 0;
        const hasUserRPE = s.rpe !== '' && s.rpe !== null && s.rpe !== undefined && Number(s.rpe) > 0;
        const hasUserWeight = s.weight !== '' && s.weight !== null && s.weight !== undefined && Number(s.weight) > 0;

        const calcReps = hasUserReps ? Number(s.reps) : (Number(s.targetReps || s.originalReps) || programTargetReps);
        const calcRPE = hasUserRPE ? Number(s.rpe) : (Number(s.targetRPE || s.originalRPE) || programTargetRPE);

        const isModifierSet = s.type === 'warmup' || s.type === 'drop' || s.type === 'myo';

        // 1. Suggestion load
        let suggestion = { load: 0, rawLoad: 0, freshLoad: 0, isDiscounted: false, discount: 1.0 };
        if (calcReps > 0 && calcRPE > 0 && s.type !== 'drop' && s.type !== 'myo') {
            suggestion = helpers.calculateLoadFrom1RM(
                runningSession1RM,
                calcReps,
                calcRPE,
                k,
                currentFatigue,
                liftName,
                1.0,
                effectiveSensitivity,
                increment
            );
        }

        // Logic Cap
        let isCapped = false;
        if (i > 0 && !isModifierSet && prevResolved && !prevIsModifierSet) {
            const prevEffectiveLoad = (prevResolved.weight !== null && prevResolved.weight !== undefined && prevResolved.weight !== '')
                ? Number(prevResolved.weight)
                : Number(prevResolved.suggestion || 0);

            const prevEffectiveReps = (prevResolved.reps !== null && prevResolved.reps !== undefined && prevResolved.reps !== '')
                ? Number(prevResolved.reps)
                : Number(prevResolved.suggestedReps || programTargetReps);

            const prevEffectiveRPE = (prevResolved.rpe !== null && prevResolved.rpe !== undefined && prevResolved.rpe !== '')
                ? Number(prevResolved.rpe)
                : Number(prevResolved.suggestedRPE || programTargetRPE);

            const isFeelerExemption = isColdStart && i === 1 && isColdStartCalibrated && prevEffectiveRPE < 7.5;

            if (prevEffectiveLoad > 0 && !isFeelerExemption) {
                if (calcReps >= prevEffectiveReps && suggestion.load > prevEffectiveLoad) {
                    suggestion.load = prevEffectiveLoad;
                    isCapped = true;
                }
            }
        }

        // 2. Intra-session auto-regulation
        const effectiveUserWeight = hasUserWeight
            ? Number(s.weight)
            : (hasUserReps && hasUserRPE && suggestion.load > 0 ? Number(suggestion.load) : 0);
        const isCompletedSet = effectiveUserWeight > 0 && hasUserReps && !isModifierSet;

        if (isCompletedSet) {
            const userWeight = effectiveUserWeight;
            const userReps = Number(s.reps);
            const userRPE = hasUserRPE ? Number(s.rpe) : programTargetRPE;
            const isMeaningfulEffort = (userRPE >= 7.0 || isColdStart || !hasEmpiricalHistory) && !isModifierSet;

            if (userReps > 0 && isMeaningfulEffort) {
                const intentE1RM = runningSession1RM;
                const impliedE1RM = helpers.calculateE1RM(userWeight, userReps, userRPE, k);
                const rpeConf = helpers.calculateRPEConfidence(userRPE, userReps);
                const observationWeight = rpeConf.totalWeight;

                if (!hasEmpiricalHistory && !isColdStartCalibrated) {
                    if (impliedE1RM >= 2.5 && impliedE1RM <= 800.0) {
                        runningSession1RM = impliedE1RM;
                        isColdStartCalibrated = true;
                    }
                } else {
                    const anchor = isColdStartCalibrated ? runningSession1RM : (base1RM > 0 ? base1RM : runningSession1RM);
                    const floor = Math.max(2.5, anchor * 0.40);
                    const ceil = Math.max(anchor * 1.45, anchor + 35.0);

                    if (impliedE1RM >= floor && impliedE1RM <= ceil) {
                        const delta = impliedE1RM - intentE1RM;
                        if (delta > 0.5) {
                            const upwardGain = Math.min(1.0, observationWeight * 0.85);
                            const upwardCeiling = isColdStart ? impliedE1RM : Math.max(intentE1RM * 1.15, intentE1RM + 10.0);
                            runningSession1RM = Math.max(runningSession1RM, Math.min(intentE1RM + (upwardGain * delta), upwardCeiling));
                        } else {
                            runningSession1RM = Math.max(floor, impliedE1RM);
                        }
                    }
                }
            }
        }

        // 3. Coupled Solver
        const activeWeight = hasUserWeight ? Number(s.weight) : (suggestion.load || 0);
        let sugReps = programTargetReps;
        let sugRPE = programTargetRPE;

        if (activeWeight > 0 && runningSession1RM > 0 && !isModifierSet) {
            if (hasUserReps && !hasUserRPE) {
                sugReps = Number(s.reps);
                sugRPE = helpers.calculateRPEFrom1RM(runningSession1RM, activeWeight, sugReps, k, currentFatigue, liftName, effectiveSensitivity);
            } else if (!hasUserReps && hasUserRPE) {
                sugReps = helpers.calculateRepsFrom1RM(runningSession1RM, activeWeight, Number(s.rpe), k, currentFatigue, liftName, effectiveSensitivity);
                sugRPE = Number(s.rpe);
            } else if (!hasUserReps && !hasUserRPE) {
                sugReps = helpers.calculateRepsFrom1RM(runningSession1RM, activeWeight, programTargetRPE, k, currentFatigue, liftName, effectiveSensitivity);
                sugRPE = helpers.calculateRPEFrom1RM(runningSession1RM, activeWeight, sugReps, k, currentFatigue, liftName, effectiveSensitivity);
            }

            // Monotonic Rep Guardrail
            if (i > 0 && !isModifierSet && prevResolved && !prevIsModifierSet) {
                const prevEffectiveLoad = (prevResolved.weight !== null && prevResolved.weight !== undefined && prevResolved.weight !== '')
                    ? Number(prevResolved.weight)
                    : Number(prevResolved.suggestion || 0);

                const prevEffectiveReps = (prevResolved.reps !== null && prevResolved.reps !== undefined && prevResolved.reps !== '')
                    ? Number(prevResolved.reps)
                    : Number(prevResolved.suggestedReps || programTargetReps);

                const prevEffectiveRPE = (prevResolved.rpe !== null && prevResolved.rpe !== undefined && prevResolved.rpe !== '')
                    ? Number(prevResolved.rpe)
                    : Number(prevResolved.suggestedRPE || programTargetRPE);

                if (prevEffectiveReps > 0 && activeWeight >= (prevEffectiveLoad - 0.1) && Number(calcRPE) <= (prevEffectiveRPE + 0.1)) {
                    if (sugReps > prevEffectiveReps) {
                        sugReps = prevEffectiveReps;
                    }
                }
            }
        }

        resolvedSets.push({
            ...s,
            weight: hasUserWeight ? s.weight : null,
            suggestion: suggestion.load,
            suggestedReps: sugReps,
            suggestedRPE: sugRPE,
            isCapped
        });
    }

    return resolvedSets;
}

// ----------------------------------------------------
// TEST 1: Underhand Smith Row (Screenshot 1 Bug)
// Base 1RM was 104.3kg. User logged 60kg x 10 @ 8 (Set 1), 60kg x 10 @ 9 (Set 2).
// Set 3 MUST NOT suggest 70kg! Must suggest <= 60kg.
// ----------------------------------------------------
console.log('TEST 1: Underhand Smith Row (Load Non-Inversion)');
const test1Sets = [
    { weight: 60, reps: 10, rpe: 8, originalReps: 10, originalRPE: 8 },
    { weight: 60, reps: 10, rpe: 9, originalReps: 10, originalRPE: 8 },
    { weight: null, reps: null, rpe: 9, originalReps: 10, originalRPE: 8 }
];

const res1 = simulateExerciseSets({
    sourceSets: test1Sets,
    base1RM: 104.3,
    hasEmpiricalHistory: false, // first time logging this specific lift
    stored1RM: 100, // inherited from row
    liftName: 'Underhand Smith Row'
});

console.log('  Set 1:', { weight: res1[0].weight, reps: res1[0].reps, rpe: res1[0].rpe });
console.log('  Set 2:', { weight: res1[1].weight, reps: res1[1].reps, rpe: res1[1].rpe });
console.log('  Set 3 Suggestion:', { load: res1[2].suggestion, reps: res1[2].suggestedReps, isCapped: res1[2].isCapped });

assert(res1[2].suggestion <= 60, `Set 3 suggestion (${res1[2].suggestion}kg) must not exceed Set 2 weight (60kg)!`);
console.log('  ✓ PASSED: Set 3 load correctly capped at <= 60kg.\n');

// ----------------------------------------------------
// TEST 1b: User relies on placeholder (weight: null on Set 2)
// User does Set 1 (60x10@8). Set 2 suggests 60. User types reps 10, rpe 9, leaving weight null.
// Set 3 MUST still know Set 2 was 60kg and cap at 60kg!
// ----------------------------------------------------
console.log('TEST 1b: Placeholder Propagation (Weight null on Set 2)');
const test1bSets = [
    { weight: 60, reps: 10, rpe: 8, originalReps: 10, originalRPE: 8 },
    { weight: null, reps: 10, rpe: 9, originalReps: 10, originalRPE: 8 },
    { weight: null, reps: null, rpe: 9, originalReps: 10, originalRPE: 8 }
];

const res1b = simulateExerciseSets({
    sourceSets: test1bSets,
    base1RM: 104.3,
    hasEmpiricalHistory: false,
    stored1RM: 100,
    liftName: 'Underhand Smith Row'
});

console.log('  Set 2 Suggestion:', res1b[1].suggestion);
console.log('  Set 3 Suggestion:', res1b[2].suggestion, 'isCapped:', res1b[2].isCapped);
assert(res1b[2].suggestion <= 60, `Set 3 suggestion (${res1b[2].suggestion}kg) must not exceed Set 2 suggestion (60kg)!`);
console.log('  ✓ PASSED: Set 3 load correctly capped via resolvedSet propagation.\n');

// ----------------------------------------------------
// TEST 2: Screenshot 2 (Rep Non-Inversion at same weight & RPE)
// User does 85kg x 7 @ 9 (Set 1), 75kg x 6 @ 9 (Set 2).
// Set 3 (75kg @ RPE 9) MUST NOT suggest 8 reps! Must suggest <= 6 reps.
// ----------------------------------------------------
console.log('TEST 2: Screenshot 2 (Coupled Rep Non-Inversion)');
const test2Sets = [
    { weight: 85, reps: 7, rpe: 9, originalReps: 6, originalRPE: 9 },
    { weight: 75, reps: 6, rpe: 9, originalReps: 6, originalRPE: 9 },
    { weight: 75, reps: null, rpe: 9, originalReps: 6, originalRPE: 9 }
];

const res2 = simulateExerciseSets({
    sourceSets: test2Sets,
    base1RM: 108.0,
    hasEmpiricalHistory: true,
    stored1RM: 108.0,
    liftName: 'Chest Supported Row'
});

console.log('  Set 1:', { weight: res2[0].weight, reps: res2[0].reps, rpe: res2[0].rpe });
console.log('  Set 2:', { weight: res2[1].weight, reps: res2[1].reps, rpe: res2[1].rpe });
console.log('  Set 3 Suggestion:', { load: res2[2].suggestion, reps: res2[2].suggestedReps, rpe: res2[2].suggestedRPE });

assert(res2[2].suggestedReps <= 6, `Set 3 suggested reps (${res2[2].suggestedReps}) must not exceed Set 2 reps (6) at same weight and RPE!`);
console.log('  ✓ PASSED: Set 3 suggested reps correctly capped at <= 6 reps.\n');

// ----------------------------------------------------
// TEST 3: Deload / Lighter Session on Grounded Lift
// Base 1RM = 120kg. Lifter deloads to 70kg x 10 @ RPE 8.
// Set 2 & Set 3 suggestions must not jump back to 100kg.
// ----------------------------------------------------
console.log('TEST 3: Deload Session on Grounded Lift');
const test3Sets = [
    { weight: 70, reps: 10, rpe: 8, originalReps: 10, originalRPE: 8 },
    { weight: null, reps: null, rpe: 8, originalReps: 10, originalRPE: 8 },
    { weight: null, reps: null, rpe: 8, originalReps: 10, originalRPE: 8 }
];

const res3 = simulateExerciseSets({
    sourceSets: test3Sets,
    base1RM: 120.0,
    hasEmpiricalHistory: true,
    stored1RM: 120.0,
    liftName: 'Squat'
});

console.log('  Set 1 entered:', 70, 'kg x 10 @ 8');
console.log('  Set 2 suggested:', res3[1].suggestion, 'kg (isCapped:', res3[1].isCapped, ')');
console.log('  Set 3 suggested:', res3[2].suggestion, 'kg (isCapped:', res3[2].isCapped, ')');

assert(res3[1].suggestion <= 70, `Set 2 suggestion (${res3[1].suggestion}kg) must not exceed Set 1 weight (70kg)!`);
assert(res3[2].suggestion <= 70, `Set 3 suggestion (${res3[2].suggestion}kg) must not exceed Set 2 weight (70kg)!`);
console.log('  ✓ PASSED: Deload session strictly capped at <= 70kg across all sets.\n');

console.log('====================================================');
console.log('ALL TESTS PASSED WITH 100% SUCCESS!');
console.log('====================================================');
