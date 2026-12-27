// Diagnostic: trace with user's ACTUAL state
// stored1RM = 144, 4th training day, high axial fatigue
const K = 34;
const stored1RM = 144;
const overload = 0.5;
const runningBase = stored1RM + overload; // 144.5

// Deadlift metadata
const meta = { cns: 1.5, axial: 2.0, muscles: { back: 40, glutes: 25, hamstrings: 25, quads: 10 } };

// Simulate existing fatigue (4th training day — high axial)
const existingFatigue = {
    peripheral: { back: 1.5, glutes: 0.8, hamstrings: 0.8, quads: 0.3 },
    cns: 2.5,
    axial: 4.0
};

function computeFatigueDiscount(totalFatigue) {
    const aggLocal = Object.entries(meta.muscles).reduce((sum, [m, pct]) => {
        const periph = totalFatigue.peripheral[m] || 0;
        return sum + periph * (pct / 100);
    }, 0);
    const cnsFat = (totalFatigue.cns * meta.cns);
    const axFat = (totalFatigue.axial * meta.axial);
    const relevantFatigue = aggLocal * 1.0 + cnsFat * 0.4 + axFat * 0.2;
    let discount = 1.0;
    if (relevantFatigue > 0.3) {
        discount = Math.max(0.5, 1 - (relevantFatigue - 0.3) * 0.02);
    }
    return { discount, relevantFatigue };
}

function traceSession(weight, reps, rpe, label) {
    let rsRM = runningBase;

    // SET 1: Suggestion (before user enters data)
    const s1disc = computeFatigueDiscount(existingFatigue);
    const s1base = rsRM / (1 + (3 + (10 - 7)) / K); // 3@7 default
    const s1sugg = Math.round(s1base * s1disc.discount / 2.5) * 2.5;

    // User enters weight — E1RM update
    const rir = 10 - rpe;
    const effReps = reps + rir;
    const impliedE1RM = weight * (1 + effReps / K);
    const updated = impliedE1RM > rsRM;
    if (updated) rsRM = impliedE1RM;

    // Stress from set 1
    const relInt = weight / rsRM;
    const rpeFactor = Math.pow(1.6, rpe - 8);
    const volFactor = Math.pow(Math.max(1, reps), 0.55);
    const rawStress = relInt * rpeFactor * volFactor;

    // Accumulate intra-session fatigue ON TOP of existing
    const totalFatigue = {
        peripheral: { ...existingFatigue.peripheral },
        cns: existingFatigue.cns + rawStress * meta.cns,
        axial: existingFatigue.axial + rawStress * meta.axial
    };
    for (const [m, pct] of Object.entries(meta.muscles)) {
        totalFatigue.peripheral[m] = (totalFatigue.peripheral[m] || 0) + rawStress * (pct / 100);
    }

    // SET 2 suggestion: 3@7
    const s2disc = computeFatigueDiscount(totalFatigue);
    const s2effReps = 3 + 3; // 3 reps + RIR 3
    const s2base = rsRM / (1 + s2effReps / K);
    const s2raw = s2base * s2disc.discount;
    const s2rnd = Math.round(s2raw / 2.5) * 2.5;

    console.log(`${label}: E1RM=${impliedE1RM.toFixed(1)} ${updated ? '↑→' + rsRM.toFixed(1) : 'no-up'} | set2base=${s2base.toFixed(1)} × disc=${s2disc.discount.toFixed(4)} (fat=${s2disc.relevantFatigue.toFixed(2)}) = ${s2raw.toFixed(1)} → ${s2rnd}kg`);
}

// Initial set 1 suggestion
const initDisc = computeFatigueDiscount(existingFatigue);
const initBase = runningBase / (1 + 6 / K);
console.log(`Set1 suggestion (3@7, no entry): base=${initBase.toFixed(1)} × disc=${initDisc.discount.toFixed(4)} (fat=${initDisc.relevantFatigue.toFixed(2)}) = ${(initBase * initDisc.discount).toFixed(1)} → ${Math.round(initBase * initDisc.discount / 2.5) * 2.5}kg\n`);

console.log("=== VARY REPS: type 125kg @ RPE 7 ===");
[1, 3, 4, 5, 6, 10].forEach(r => traceSession(125, r, 7, `125x${r}@7`));

console.log("\n=== VARY WEIGHT: Xx3 @ RPE 7 ===");
[120, 125, 130, 135].forEach(w => traceSession(w, 3, 7, `${w}x3@7`));

console.log("\n=== NO WEIGHT ENTRY CASES ===");
// When no weight entered, effectiveWeight = suggestion (different for each rep count)
function traceNoWeight(targetReps, targetRPE, label) {
    const rsRM = runningBase;
    const effR = targetReps + (10 - targetRPE);
    const s1disc = computeFatigueDiscount(existingFatigue);
    const s1base = rsRM / (1 + effR / K);
    const s1sugg = s1base * s1disc.discount;
    const s1rnd = Math.round(s1sugg / 2.5) * 2.5;

    // Stress uses suggestion as weight (effectiveWeight fallback)
    const relInt = s1rnd / rsRM; // Uses suggestion as weight
    const rpeFactor = Math.pow(1.6, targetRPE - 8);
    const volFactor = Math.pow(Math.max(1, targetReps), 0.55);
    const rawStress = relInt * rpeFactor * volFactor;

    const totalFatigue = {
        peripheral: { ...existingFatigue.peripheral },
        cns: existingFatigue.cns + rawStress * meta.cns,
        axial: existingFatigue.axial + rawStress * meta.axial
    };
    for (const [m, pct] of Object.entries(meta.muscles)) {
        totalFatigue.peripheral[m] = (totalFatigue.peripheral[m] || 0) + rawStress * (pct / 100);
    }

    const s2disc = computeFatigueDiscount(totalFatigue);
    const s2base = rsRM / (1 + 6 / K);
    const s2raw = s2base * s2disc.discount;
    const s2rnd = Math.round(s2raw / 2.5) * 2.5;

    console.log(`${label}: Set1 sugg=${s1rnd}kg | Set2: base=${s2base.toFixed(1)} × disc=${s2disc.discount.toFixed(4)} = ${s2raw.toFixed(1)} → ${s2rnd}kg`);
}

traceNoWeight(3, 7, "NoWt 3@7 ");
traceNoWeight(10, 7, "NoWt 10@7");
