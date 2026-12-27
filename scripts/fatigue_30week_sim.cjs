/**
 * 30-Week Fatigue Simulation
 * 
 * Simulates a standard 3-day full body program over 30 weeks to verify 
 * fatigue stabilization and decay logic.
 */

const fs = require('fs');

// 1. Setup
const DECAY_RATES = {
    peripheral: 0.029, // ~24h half-life
    cns: 0.019,        // ~36h half-life
    axial: 0.014       // ~48h half-life
};

const exerciseDB = {
    squat: { muscles: { quads: 60, glutes: 20, hamstrings: 10, calves: 10 }, cns: 1.2, axial: 1.5 },
    bench: { muscles: { chest: 70, triceps: 20, front_delt: 10 }, cns: 0.6, axial: 0.0 },
    row: { muscles: { lats: 50, rhomboids: 20, biceps: 10, erectors: 20 }, cns: 0.8, axial: 0.8 },
    deadlift: { muscles: { hamstrings: 40, glutes: 30, erectors: 20, lats: 10 }, cns: 1.5, axial: 2.0 },
    ohp: { muscles: { front_delt: 60, side_delt: 20, triceps: 20 }, cns: 0.7, axial: 0.5 }
};

const normalize = (m) => {
    let s = 0; for (let k in m) s += m[k];
    let r = {}; for (let k in m) r[k] = m[k] / s;
    return r;
};

// Math constants
const RPE_K = 0.3;
const V_EXP = 0.55;

function calcSetStress(reps, intensity, rpe, cnsFactor, axialFactor, muscles) {
    const v = Math.pow(reps, V_EXP);
    const i = intensity; // 0.0 - 1.0
    const r = Math.exp(rpe * RPE_K);
    const base = v * i * r;

    let dist = { muscles: {}, cns: base * cnsFactor, axial: base * axialFactor };
    let norm = normalize(muscles);
    for (let k in norm) dist.muscles[k] = base * norm[k];
    return dist;
}

// 2. Simulation State
let state = { peripheral: {}, cns: 0, axial: 0 };
let history = [];

const WEEKS = 30;
const DAYS_PER_WEEK = 7;
const TOTAL_DAYS = WEEKS * DAYS_PER_WEEK;

// Program: Mon/Wed/Fri Full Body
// 3 sets per exercise, 8 reps @ 75% intensity, RPE 8
const workout = [
    { id: 'squat', sets: 3, reps: 8, intensity: 0.75, rpe: 8 },
    { id: 'bench', sets: 3, reps: 8, intensity: 0.75, rpe: 8 },
    { id: 'row', sets: 3, reps: 8, intensity: 0.75, rpe: 8 }
];

for (let day = 0; day < TOTAL_DAYS; day++) {
    // 1. Check if workout day (0=Mon, 2=Wed, 4=Fri)
    const dayOfWeek = day % 7;
    const isWorkoutDay = [0, 2, 4].includes(dayOfWeek);

    if (isWorkoutDay) {
        workout.forEach(exSpec => {
            const ex = exerciseDB[exSpec.id];
            for (let s = 0; s < exSpec.sets; s++) {
                const stress = calcSetStress(exSpec.reps, exSpec.intensity, exSpec.rpe, ex.cns, ex.axial, ex.muscles);
                // Apply stress
                state.cns += stress.cns;
                state.axial += stress.axial;
                for (let k in stress.muscles) {
                    state.peripheral[k] = (state.peripheral[k] || 0) + stress.muscles[k];
                }
            }
        });
    }

    // 2. Daily Decay (24 hours)
    const hours = 24;
    state.cns *= Math.exp(-DECAY_RATES.cns * hours);
    state.axial *= Math.exp(-DECAY_RATES.axial * hours);
    for (let k in state.peripheral) {
        state.peripheral[k] *= Math.exp(-DECAY_RATES.peripheral * hours);
    }

    // 3. Record History (at end of day)
    history.push({
        day,
        week: Math.floor(day / 7) + 1,
        cns: state.cns,
        axial: state.axial,
        quads: state.peripheral.quads || 0,
        chest: state.peripheral.chest || 0,
        lats: state.peripheral.lats || 0
    });
}

// 4. Output
const output = {
    labels: history.map(h => `Day ${h.day}`),
    datasets: [
        { label: 'CNS', data: history.map(h => h.cns), color: 'purple' },
        { label: 'Axial', data: history.map(h => h.axial), color: 'red' },
        { label: 'Quads', data: history.map(h => h.quads), color: 'blue' },
        { label: 'Chest', data: history.map(h => h.chest), color: 'green' }
    ]
};

fs.writeFileSync('/home/vincent/Documents/DevFolder/StrengthOptiApp/fatigue_30week_data.json', JSON.stringify(output, null, 2));
console.log("Simulation complete. Data saved to fatigue_30week_data.json");
