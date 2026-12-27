
// Mock Dependencies
const calculateLoadFrom1RM = (oneRM, reps, rpe) => ({ load: 100, isDiscounted: false });
const calculateE1RM = () => 100;
const calculateSetStress = () => ({ systemic: 0 });
const getLiftKey = () => "Squat";

// Mock Data
const lift = { name: "Squat", sets: 3, defaultReps: 5, targetRpe: 8 };
const user1RM = { Squat: 100 };
const fatigueEnabled = false;

// Mock State
let draftSets = [
    { id: 1, reps: 5, rpe: 8, weight: null, type: 'normal' },
    { id: 2, reps: 5, rpe: 8, weight: null, type: 'normal' },
    { id: 3, reps: 5, rpe: 8, weight: null, type: 'normal' }
];

// The Component Logic (Simplified)
const recalculateSets = (sourceSets) => {
    return sourceSets.map((s, i) => {
        // ... (Logic from ExerciseCard)
        const suggestion = { load: 90, isDiscounted: false };

        return {
            ...s, // The suspect: does this preserve restTime?
            weight: (s.weight !== undefined && s.weight !== null && s.weight !== '') ? s.weight : null,
            suggestion: suggestion.load,
            isDiscounted: suggestion.isDiscounted
        };
    });
};

// Simulation
console.log("Initial Draft Sets:", draftSets);

// 1. Initial Render Generation
let generatedSets = recalculateSets(draftSets);
console.log("Generated Sets (Initial):", generatedSets);

// 2. User starts Timer on Set 1 (Index 0)
// ... wait 5 seconds ...
const elapsed = 5;

// 3. User stops Timer (updateSet called)
// updateSet implementation
const updateSet = (index, field, value) => {
    const currentSets = generatedSets;
    const newSets = [...currentSets];
    // Mutation simulation
    // In React: newSets[index] = { ...newSets[index], [field]: value } usually?
    // But code was: newSets[index][field] = value;
    // Since generatedSets are new objects from recalculateSets map, this mutation is local to newSets array elements.

    // BUT generatedSets elements are references to objects returned by recalculateSets.
    // If we mutate them, do we mutate the ones in 'generatedSets'? Yes.
    // But 'generatedSets' is about to be replaced.

    newSets[index][field] = value;

    // Reactive Update loop
    for (let i = index + 1; i < newSets.length; i++) {
        newSets[i].weight = null;
    }

    const recalculated = recalculateSets(newSets);
    return recalculated;
};

const updatedDraft = updateSet(0, 'restTime', elapsed);
console.log("Updated Draft (after Timer):", updatedDraft);

// Verify
if (updatedDraft[0].restTime === 5) {
    console.log("SUCCESS: restTime persisted.");
} else {
    console.log("FAILURE: restTime lost.");
}

// 4. Simulate Parent Update Loop
draftSets = updatedDraft;
generatedSets = recalculateSets(draftSets);
console.log("Generated Sets (Round 2):", generatedSets);

if (generatedSets[0].restTime === 5) {
    console.log("SUCCESS: restTime persisted after re-render.");
} else {
    console.log("FAILURE: restTime lost after re-render.");
}
