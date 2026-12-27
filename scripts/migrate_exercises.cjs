/**
 * Exercise DB Migration Script
 * Converts the legacy `fatigueGroup` and `systemicFactor` into the new granular 
 * { muscles: {}, cns: X, axial: Y } vector model.
 */
const fs = require('fs');

// Heuristics for converting old string categories into granular muscle percentage vectors
const MUSCLE_MAPPINGS = {
    // Legs
    "legs_quad": { quads: 70, glutes: 20, calves: 10 },
    "legs_hinge": { hamstrings: 50, glutes: 30, erectors: 20 },

    // Pushes
    "push_horizontal": { chest: 70, front_delt: 15, triceps: 15 },
    "push_vertical": { front_delt: 50, side_delt: 30, triceps: 20 },
    "push_iso": { chest: 100 }, // usually chest flies

    // Pulls
    "pull_horizontal": { lats: 40, rhomboids: 30, erectors: 15, biceps: 15 },
    "pull_vertical": { lats: 60, biceps: 30, rhomboids: 10 },
    "pull_iso": { lats: 100 }, // usually pullovers

    // Arms
    "arms_bicep": { biceps: 100 },
    "arms_tricep": { triceps: 100 },
    "arms_forearm": { forearms: 100 },

    // Shoulders isolated
    "shoulders_iso": { side_delt: 100 }, // usually lateral raises

    // Core/Misc
    "core": { core: 100 },
    "calves": { calves: 100 },
    "full_body": { quads: 30, glutes: 20, erectors: 20, shoulders: 15, core: 15 }
};

// Heuristics for estimating Spinal/Axial loading based on systemicFactor & group
// Legacy had no concept of spine load vs CNS load.
function calculateAxial(group, cns, name) {
    name = name.toLowerCase();

    // Movements that heavily compress the spine
    if (name.includes('deadlift') || name.includes('squat') || name.includes('good morning') || name.includes('yoke')) {
        // High axial load
        if (cns >= 1.0) return cns * 1.5; // Heavy compounds
        return cns * 1.0;
    }

    // Movements that require spinal stabilization (standing overhead press, bent over rows)
    if (name.includes('standing') || name.includes('bent') || name.includes('row')) {
        return cns * 0.8;
    }

    // Seated or lying movements have negligible axial loading
    if (name.includes('seated') || name.includes('lying') || name.includes('bench') || name.includes('machine') || group.includes('iso')) {
        return 0.0;
    }

    // Default minor stabilization
    return 0.1;
}

// 1. Read the old file
const fileContent = fs.readFileSync('/home/vincent/Documents/DevFolder/StrengthOptiApp/src/utils/localExercises.js', 'utf8');

// 2. Extract the array using a dirty regex eval since it's an ES6 export
// We'll chop off `export const LOCAL_EXERCISES = ` and evaluate the rest
const arrayStr = fileContent.match(/export const LOCAL_EXERCISES = (\[[\s\S]*?\]);/)[1];
const oldDB = eval(arrayStr);

// 3. Process the entire DB
const newDB = oldDB.map(ex => {
    // Determine vectors
    const muscles = MUSCLE_MAPPINGS[ex.fatigueGroup] || { unknown: 100 };

    // Extract multipliers
    const cns = ex.systemicFactor || 0.1;
    let axial = calculateAxial(ex.fatigueGroup || "", cns, ex.name);

    // Format to 2 decimal places to avoid messy floats
    const cleanAxial = parseFloat(axial.toFixed(2));

    // Create new object, replacing old properties
    const newEx = {
        ...ex,
        muscles: muscles,
        cns: cns,
        axial: cleanAxial
    };

    // Delete legacy props
    delete newEx.fatigueGroup;
    delete newEx.systemicFactor;

    return newEx;
});

// 4. Output the new file string
const header = `/**
 * Local Exercise Database
 * Generated: ${new Date().toISOString()}
 * Converted to Granular Vector Fatigue Model
 */\n\n`;

const exportString = `export const LOCAL_EXERCISES = ${JSON.stringify(newDB, null, 4)};\n`;

fs.writeFileSync('/home/vincent/Documents/DevFolder/StrengthOptiApp/src/utils/localExercises.js', header + exportString);
console.log(`Successfully migrated ${newDB.length} exercises. Legacy fields removed.`);
