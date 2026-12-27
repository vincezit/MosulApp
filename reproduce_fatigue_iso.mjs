import { calculateSetStress, calculateFatigueDiscount, getExerciseMetadata } from './src/utils/helpers.js';

// MOCK DATA
const user1RM = { squat: 180, deadlift: 220, bench: 120, bicep_curl: 50 };
const expLevel = 'int';

console.log("--- BASELINE ---");
const curlMeta = getExerciseMetadata("Bicep Curl");
const dlMeta = getExerciseMetadata("Deadlift");

console.log(`Bicep Curl -> CNS: ${curlMeta.cns}, Axial: ${curlMeta.axial}`);
console.log(`Deadlift   -> CNS: ${dlMeta.cns}, Axial: ${dlMeta.axial}`);

console.log("\n--- SIMULATING HEAVY DEADLIFT SESSION (5 SETS) ---");
let currentFatigue = { cns: 0, axial: 0, peripheral: {} };
const dlSet = { weight: 180, reps: 5, rpe: 9, type: 'work' };

for (let i = 0; i < 5; i++) {
    const stress = calculateSetStress(dlSet, user1RM.deadlift, 'work', 'Deadlift', expLevel);
    
    // Aggregate CNS/Axial
    currentFatigue.cns += (stress.cns || 0);
    currentFatigue.axial += (stress.axial || 0);

    // Aggregate Peripheral Pool
    if (stress.peripheral) {
        for (let muscle in stress.peripheral) {
            currentFatigue.peripheral[muscle] = (currentFatigue.peripheral[muscle] || 0) + stress.peripheral[muscle];
        }
    }
}

console.log("Accumulated Fatigue Vectors:", JSON.stringify(currentFatigue, null, 2));

const curlDiscount = calculateFatigueDiscount("Bicep Curl", currentFatigue, 0.02);
const deadliftDiscount = calculateFatigueDiscount("Deadlift", currentFatigue, 0.02);

console.log(`\nBicep Curl Suggestion: ${(50 * curlDiscount).toFixed(1)}kg (Load Drop: ${((1 - curlDiscount) * 100).toFixed(1)}%)`);
console.log(`Deadlift Suggestion:   ${(220 * deadliftDiscount).toFixed(1)}kg (Load Drop: ${((1 - deadliftDiscount) * 100).toFixed(1)}%)`);

console.log("\n--- SIMULATING FALLBACK FOR UNKNOWN ISOLATION ---");
const flyMeta = getExerciseMetadata("Cable Fly");
const flyDiscount = calculateFatigueDiscount("Cable Fly", currentFatigue, 0.02);
console.log(`'Cable Fly' (CNS: ${flyMeta.cns}) Suggestion: ${((1 - flyDiscount) * 100).toFixed(1)}% drop`);

