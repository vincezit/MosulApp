/**
 * Fatigue System Simulation Test
 * 
 * Run with: node scripts/fatigue_simulation_test.js
 */

// 1. Data Definitions
const exerciseDB = {
    bench_press: {
        id: "bench_press",
        name: "Bench Press",
        muscles: { chest: 70, triceps: 20, front_delt: 10 },
        cns: 0.6,
        axial: 0.0
    },
    squat: {
        id: "squat",
        name: "Squat",
        muscles: { quads: 60, glutes: 20, hamstrings: 10, calves: 10 },
        cns: 1.2,
        axial: 1.5
    },
    bicep_curl: {
        id: "bicep_curl",
        name: "Bicep Curl",
        muscles: { biceps: 100 },
        cns: 0.1,
        axial: 0.0
    },
    deadlift: {
        id: "deadlift",
        name: "Deadlift",
        muscles: { hamstrings: 40, glutes: 30, erectors: 20, lats: 10 },
        cns: 1.5,
        axial: 2.0
    }
};

// Auto-Normalize Muscles Function
const normalizeMuscles = (musclesObj) => {
    let sum = 0;
    for (let m in musclesObj) sum += musclesObj[m];
    const normalized = {};
    for (let m in musclesObj) {
        normalized[m] = musclesObj[m] / sum;
    }
    return normalized;
};

// 2. Base Math Config
const RPE_K = 0.3; // Scaling constant for RPE exponential curve
const V_K = 1.0;   // Scaling constant for Volume log curve

// Calculate Expected 1RM
const calculateEpley1RM = (weight, reps, rpe) => {
    const rir = 10 - rpe;
    const effectiveReps = reps + rir;
    return weight * (1 + effectiveReps / 30);
};

// Calculate Base Stress for a Set
const calculateBaseStress = (weight, reps, rpe, e1RM) => {
    const volumeFactor = Math.log(reps + 1) * V_K;
    const intensityFactor = weight / e1RM;
    const rpeMultiplier = Math.exp(rpe * RPE_K);

    return volumeFactor * intensityFactor * rpeMultiplier;
};

// 3. Simulation Tracker
let fatigueState = {
    peripheral: {},
    cns: 0,
    axial: 0
};

const performSet = (exerciseId, weight, reps, rpe) => {
    const ex = exerciseDB[exerciseId];
    if (!ex) throw new Error("Exercise not found");

    const e1RM = calculateEpley1RM(weight, reps, rpe);
    const baseStress = calculateBaseStress(weight, reps, rpe, e1RM);

    console.log(`\n--- Performing Set: ${ex.name} | ${weight}kg x ${reps} @ RPE ${rpe} ---`);
    console.log(`  Expected 1RM: ${e1RM.toFixed(1)}kg`);
    console.log(`  Base Stress Unit: ${baseStress.toFixed(2)}`);

    // Distribute
    const normalizedMuscles = normalizeMuscles(ex.muscles);
    for (const [muscle, percentage] of Object.entries(normalizedMuscles)) {
        const localStress = baseStress * percentage;
        fatigueState.peripheral[muscle] = (fatigueState.peripheral[muscle] || 0) + localStress;
        console.log(`    -> ${muscle} took +${localStress.toFixed(2)} fatigue`);
    }

    const cnsStress = baseStress * ex.cns;
    fatigueState.cns += cnsStress;
    console.log(`    -> CNS took (x${ex.cns}) +${cnsStress.toFixed(2)} fatigue`);

    const axialStress = baseStress * ex.axial;
    fatigueState.axial += axialStress;
    if (ex.axial > 0) {
        console.log(`    -> Axial took (x${ex.axial}) +${axialStress.toFixed(2)} fatigue`);
    }
};

// 4. Run Scenarios
console.log("=== SCENARIO 1: Heavy Squat vs Light Curl Verification ===");

// Heavy Squat Set (The example from the report)
performSet("squat", 140, 5, 8.5); // 140x5 @ 8.5 -> e1RM ~170kg. Note: intensity might vary slightly from report depending on formula details

// Light Bicep Curl Set
performSet("bicep_curl", 15, 12, 6.0);

console.log("\n=== POST-WORKOUT FATIGUE STATE ===");
console.log(JSON.stringify(fatigueState, null, 2));

console.log("\n==================================");
console.log("=== SCENARIO 2: TIME DECAY OVER 24 HOURS ===");

// 24 Hour Decay Simulation
const HOURS = 24;

// Base rates roughly corresponding to half-lives
const DECAY_RATES = {
    peripheral: 0.029, // ~24h half-life
    cns: 0.019,        // ~36h half-life
    axial: 0.014       // ~48h half-life
};

// User personalized factors
const userRecoveryFactors = {
    peripheral: 1.0,
    cns: 1.0,
    axial: 1.2    // Excellent spinal recovery
};

const decayState = (state, hours) => {
    let nextState = { peripheral: {}, cns: 0, axial: 0 };

    // Decay Peripheral
    for (let m in state.peripheral) {
        let k = DECAY_RATES.peripheral * userRecoveryFactors.peripheral;
        nextState.peripheral[m] = state.peripheral[m] * Math.exp(-k * hours);
    }

    // Decay CNS
    let kCns = DECAY_RATES.cns * userRecoveryFactors.cns;
    nextState.cns = state.cns * Math.exp(-kCns * hours);

    // Decay Axial
    let kAxial = DECAY_RATES.axial * userRecoveryFactors.axial;
    nextState.axial = state.axial * Math.exp(-kAxial * hours);

    return nextState;
};

const stateAfter24Hr = decayState(fatigueState, HOURS);

console.log(`Applying 24-hr Exponential Decay...`);
console.log(JSON.stringify(stateAfter24Hr, null, 2));

// Percentage Recovered
console.log("\n=== RECOVERY ANALYSIS ===");
console.log(`Quads Recovered: ${((1 - (stateAfter24Hr.peripheral.quads / fatigueState.peripheral.quads)) * 100).toFixed(1)}%`);
console.log(`CNS Recovered: ${((1 - (stateAfter24Hr.cns / fatigueState.cns)) * 100).toFixed(1)}%`);
console.log(`Axial Recovered: ${((1 - (stateAfter24Hr.axial / fatigueState.axial)) * 100).toFixed(1)}%`);

console.log("\nDONE.");
