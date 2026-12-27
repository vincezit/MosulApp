import { calculateE1RM, calculateOverloadIncrement } from '../src/utils/helpers.js';

// Mock Helpers
const calculateSetStress = (set, oneRM) => {
    // Simplified Stress Calc from helpers.js
    const weight = set.weight;
    const rpe = set.rpe;
    const reps = set.reps;

    // Relative Intensity
    const relInt = weight / oneRM;

    // RPE Factor (Compound)
    const rpeFactor = Math.pow(2, rpe - 8);

    // Volume Factor (TUNED)
    const volFactor = Math.pow(reps, 0.5);

    const raw = relInt * rpeFactor * volFactor;
    return raw;
};

// MOCK: ExerciseCard.jsx Logic (recalculateSets)
const simulateSession = (exerciseName, stored1RM, performedSets) => {
    console.log(`\n=== SIMULATION: ${exerciseName} (Stored 1RM: ${stored1RM}kg) ===`);

    // 1. Initialize Running Session 1RM
    const overload = calculateOverloadIncrement(stored1RM, 'int');
    let runningSession1RM = stored1RM === 0 ? 20 : (stored1RM + overload);
    console.log(`  [Init] Baseline: ${stored1RM}kg -> Running Session 1RM: ${runningSession1RM.toFixed(1)}kg (Overload applied)`);

    let currentFatigue = 0; // Cumulative

    // 2. Iterate Sets (Simulating the map loop)
    performedSets.forEach((s, i) => {
        // 1. Suggestion
        // Load = 1RM / (1 + Reps/30).
        // Discounted by Fatigue: 1 - (Fatigue * 0.02)
        let anchor = runningSession1RM;

        // Fatigue Logic (TUNED)
        const FATIGUE_THRESHOLD = 0.5;
        let discount = 1.0;
        if (currentFatigue > FATIGUE_THRESHOLD) {
            discount = 1 - ((currentFatigue - FATIGUE_THRESHOLD) * 0.02);
        }
        discount = Math.max(0.5, discount); // Cap at 50%

        // Base Load (RPE 10) -> Adjusted for target RPE?
        // Let's assume target RPE 9 (1 RIR). Reps 10.
        // Effective Reps = 11.
        // Load = 1RM / (1 + 11/30) = 1RM / 1.36.
        let rawLoad = anchor / 1.366;
        let suggLoad = rawLoad * discount;

        console.log(`  [Set ${i + 1}] 1RM: ${anchor.toFixed(1)} | Fatigue: ${currentFatigue.toFixed(2)} | Discount: ${discount.toFixed(2)} | Suggestion: ${suggLoad.toFixed(1)}kg`);

        // 2. User Input
        const weight = s.weight || suggLoad;
        const reps = s.reps;
        const rpe = s.rpe;

        if (s.weight) {
            console.log(`      > User Performs: ${weight}kg x ${reps} @ ${rpe}`);
            const implied = calculateE1RM(weight, reps, rpe, 30);
            if (implied > runningSession1RM) {
                console.log(`      *** UPDATE 1RM: ${runningSession1RM.toFixed(1)} -> ${implied.toFixed(1)} ***`);
                runningSession1RM = implied;
            } else {
                console.log(`      (Performance ${implied.toFixed(1)}kg <= Current ${runningSession1RM.toFixed(1)}kg. No Change)`);
            }
        } else {
            console.log(`      > User Performs (Suggested): ${weight.toFixed(1)}kg x ${reps} @ ${rpe}`);
        }

        // 3. Stress
        // CRITICAL: Which 1RM is used? 
        // Code says: updated runningSession1RM.
        const stress = calculateSetStress({ weight, reps, rpe }, runningSession1RM);
        console.log(`      > Lift: ${weight.toFixed(1)}x${reps}@${rpe} | Stress Calc (vs 1RM ${runningSession1RM.toFixed(1)}): ${stress.toFixed(2)}`);

        currentFatigue += stress;
    });
};

// SCENARIO 1: SBD (Squat - 200kg Max)
const squatSets = [
    { weight: 100, reps: 5, rpe: 6 }, // Warmup 1
    { weight: 140, reps: 3, rpe: 6 }, // Warmup 2
    { weight: 180, reps: 5, rpe: 8 }, // Work Set 1 (Target Hit)
    { weight: 180, reps: 5, rpe: 8.5 }, // Work Set 2 (Fatigue creeping)
];
simulateSession("Back Squat", 200, squatSets);

// SCENARIO 3: MASSIVE OVERRIDE (User enters 300kg on 20kg baseline)
// User Report: Set 2 drops to 152.5kg.
const massiveSets = [
    { weight: 300, reps: 10, rpe: 9 }, // Set 1: Massive
    { weight: null, reps: 10, rpe: 9, type: 'normal' }, // Set 2: Suggestion?
    { weight: null, reps: 10, rpe: 9, type: 'normal' }, // Set 3
];
simulateSession("Triceps Pushdown (Massive)", 20, massiveSets);
