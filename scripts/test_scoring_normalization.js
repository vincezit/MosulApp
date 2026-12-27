import { calculateSetPowerScore, calculateExercisePowerScore } from '../src/utils/gamification.js';
import { deriveMuscleVectorScalar, SCALAR_MATRIX } from '../src/utils/mhe/scalars.js';
import { getLiftKey } from '../src/utils/helpers.js';

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`✅ PASS: ${message}`);
        passCount++;
    } else {
        console.error(`❌ FAIL: ${message}`);
        failCount++;
    }
}

console.log('=== TEST SUITE: SCORING, ANTI-ABUSE & DERIVATION ===\n');

// 1. Bench Press vs Lateral Raise Calibration
const bench1RM = calculateSetPowerScore('Bench Press', { reps: 1, weight: 130 });
const benchWorkSet = calculateSetPowerScore('Bench Press', { reps: 8, weight: 100 });
const latRaiseWorkSet = calculateSetPowerScore('Lateral Raise', { reps: 8, weight: 26 });
const dbLatRaiseWorkSet = calculateSetPowerScore('Dumbbell Lateral Raise', { reps: 8, weight: 26 });
const cableLatRaiseWorkSet = calculateSetPowerScore('Cable Lateral Raise', { reps: 8, weight: 26 });

assert(Math.round(bench1RM) === 132, `Bench 130kg 1RM yields ~132 pts (actual: ${Math.round(bench1RM)})`);
assert(Math.round(benchWorkSet) === 128, `Bench 100kg x 8 yields ~128 pts (actual: ${Math.round(benchWorkSet)})`);
assert(Math.round(latRaiseWorkSet) === 173, `Lateral Raise 26kg x 8 yields ~173 pts (actual: ${Math.round(latRaiseWorkSet)})`);
assert(Math.round(dbLatRaiseWorkSet) === 173, `Dumbbell Lateral Raise 26kg x 8 yields ~173 pts (actual: ${Math.round(dbLatRaiseWorkSet)})`);
assert(Math.round(cableLatRaiseWorkSet) === 173, `Cable Lateral Raise 26kg x 8 yields ~173 pts (actual: ${Math.round(cableLatRaiseWorkSet)})`);

// 2. Volume Linearity: 8 sets = exactly 2x 4 sets
const sets4 = calculateExercisePowerScore('Bench Press', [
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 }
]);
const sets8 = calculateExercisePowerScore('Bench Press', [
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 },
    { reps: 8, weight: 100 }
]);
assert(sets8 === sets4 * 2, `8 sets (${sets8} pts) is exactly 2x 4 sets (${sets4} pts)`);

// 3. Custom Exercise Muscle-Vector Derivation
const latScalar = deriveMuscleVectorScalar({ side_delt: 100 }, 0.2);
const curlScalar = deriveMuscleVectorScalar({ biceps: 100 }, 0.2);
const flyScalar = deriveMuscleVectorScalar({ chest: 100 }, 0.2);
const compoundSquatScalar = deriveMuscleVectorScalar({ quads: 70, glutes: 30 }, 1.0);

assert(latScalar === 0.192, `Derived scalar for side delts is 0.192 (actual: ${latScalar})`);
assert(curlScalar === 0.25, `Derived scalar for biceps is 0.25 (actual: ${curlScalar})`);
assert(flyScalar === 0.32, `Derived scalar for isolation chest fly is 0.32 (actual: ${flyScalar})`);
assert(compoundSquatScalar === 1.65, `Derived scalar for compound squat/leg press is 1.65 (actual: ${compoundSquatScalar})`);

// 4. Anti-Abuse Physiological Ceiling Clamping
const cheatSetScore = calculateSetPowerScore('Custom Exploit', { reps: 10, weight: 1000 });
const cheatHugeScore = calculateSetPowerScore('My Infinite Points', { reps: 30, weight: 999999 });

assert(cheatSetScore <= 220, `Cheat 1,000kg set clamped at max 220 pts (actual: ${cheatSetScore})`);
assert(cheatHugeScore <= 220, `Cheat 1,000,000kg set clamped at max 220 pts (actual: ${cheatHugeScore})`);

// 5. Key Canonical Resolution
assert(getLiftKey('Dumbbell Lateral Raise') === 'lateral_raise', 'Dumbbell Lateral Raise resolves to lateral_raise');
assert(getLiftKey('Incline Dumbbell Press') === 'incline_db_bench', 'Incline Dumbbell Press resolves to incline_db_bench');
assert(getLiftKey('Close Grip Barbell Bench Press') === 'close_grip_bench', 'Close Grip Barbell Bench Press resolves to close_grip_bench');
assert(getLiftKey('Deadlift (Sumo)') === 'sumo_deadlift', 'Deadlift (Sumo) resolves to sumo_deadlift');
assert(getLiftKey('Bicep Curls') === 'bicep_curl', 'Bicep Curls resolves to bicep_curl');

console.log(`\n=== SUMMARY: ${passCount} PASSED, ${failCount} FAILED ===`);
if (failCount > 0) process.exit(1);
