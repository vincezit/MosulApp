
const fs = require('fs');

const TEMP_DB_PATH = './temp_exercises.json';
const OUTPUT_PATH = './src/utils/localExercises.js';

// Load external data
let externalExercises = [];
try {
    const rawData = fs.readFileSync(TEMP_DB_PATH);
    const parsed = JSON.parse(rawData);
    externalExercises = parsed.exercises || [];
} catch (err) {
    console.error("Error reading temp_exercises.json:", err.message);
    process.exit(1);
}

// --- CONFIGURATION: TARGET EXERCISES ---
// This defines the ~100 exercises we want, plus their metadata.
const EXERCISE_CONFIG = [
    // LEGS - QUADS
    { name: "Squat", search: ["Barbell Squat", "Squat"], fatigueGroup: "legs_quad", systemicFactor: 1.0 },
    { name: "Squat (High Bar)", search: ["High Bar Squat", "Barbell Squat"], fatigueGroup: "legs_quad", systemicFactor: 1.0 },
    { name: "Squat (Low Bar)", search: ["Low Bar Squat", "Barbell Squat"], fatigueGroup: "legs_quad", systemicFactor: 1.1 },
    { name: "Front Squat", search: ["Front Barbell Squat", "Front Squat"], fatigueGroup: "legs_quad", systemicFactor: 0.9 },
    { name: "Safety Bar Squat", search: ["Safety Bar Squat", "Barbell Squat"], fatigueGroup: "legs_quad", systemicFactor: 1.0 },
    { name: "Goblet Squat", search: ["Goblet Squat"], fatigueGroup: "legs_quad", systemicFactor: 0.6 },
    { name: "Leg Press", search: ["Leg Press"], fatigueGroup: "legs_quad", systemicFactor: 0.6 },
    { name: "Hack Squat", search: ["Hack Squat", "Sled Hack Squat"], fatigueGroup: "legs_quad", systemicFactor: 0.7 },
    { name: "Bulgarian Split Squat", search: ["Split Squats", "Bulgarian Split Squat"], fatigueGroup: "legs_quad", systemicFactor: 0.8 },
    { name: "Lunge", search: ["Barbell Lunge", "Dumbbell Lunge"], fatigueGroup: "legs_quad", systemicFactor: 0.6 },
    { name: "Leg Extension", search: ["Leg Extensions"], fatigueGroup: "legs_quad", systemicFactor: 0.3 },
    { name: "Step Up", search: ["Step-up", "Dumbbell Step Ups"], fatigueGroup: "legs_quad", systemicFactor: 0.5 },

    // LEGS - HINGE / HAMSTRINGS / GLUTES
    { name: "Deadlift", search: ["Barbell Deadlift", "Deadlift"], fatigueGroup: "legs_hinge", systemicFactor: 1.3 },
    { name: "Deadlift (Sumo)", search: ["Sumo Deadlift"], fatigueGroup: "legs_hinge", systemicFactor: 1.2 },
    { name: "RDL", search: ["Romanian Deadlift", "Barbell Romanian Deadlift"], fatigueGroup: "legs_hinge", systemicFactor: 0.9 },
    { name: "Stiff Leg Deadlift", search: ["Stiff-Legged Barbell Deadlift"], fatigueGroup: "legs_hinge", systemicFactor: 1.0 },
    { name: "Trap Bar Deadlift", search: ["Trap Bar Deadlift", "Deadlift"], fatigueGroup: "legs_hinge", systemicFactor: 1.1 },
    { name: "Hip Thrust", search: ["Barbell Hip Thrust", "Glute Bridge"], fatigueGroup: "legs_hinge", systemicFactor: 0.8 },
    { name: "Leg Curl", search: ["Seated Leg Curl", "Lying Leg Curls"], fatigueGroup: "legs_hinge", systemicFactor: 0.3 },
    { name: "Back Extension", search: ["Hyperextensions", "Back Extension"], fatigueGroup: "legs_hinge", systemicFactor: 0.4 },
    { name: "Good Morning", search: ["Good Morning"], fatigueGroup: "legs_hinge", systemicFactor: 0.7 },

    // PUSH - HORIZONTAL (CHEST)
    { name: "Bench Press", search: ["Barbell Bench Press"], fatigueGroup: "push_horizontal", systemicFactor: 0.8 },
    { name: "Bench Press (Close Grip)", search: ["Close-Grip Barbell Bench Press"], fatigueGroup: "push_horizontal", systemicFactor: 0.7 },
    {
        name: "Incline Bench", search: ["Incline Barbell Bench Press"], fatigueGroup: "push_horizontal", systemicFactor: 0.7, instructions: [
            "Lie back on an incline bench set to 30-45 degrees.",
            "Grip the bar slightly wider than shoulder width.",
            "Unrack the bar and lower it to your upper chest.",
            "Press the bar back up to the starting position.",
            "Keep your elbows tucked at about 45 degrees."
        ]
    },
    { name: "Decline Bench", search: ["Decline Barbell Bench Press"], fatigueGroup: "push_horizontal", systemicFactor: 0.7 },
    { name: "Dumbbell Press", search: ["Dumbbell Bench Press"], fatigueGroup: "push_horizontal", systemicFactor: 0.6 },
    { name: "Incline Dumbbell Press", search: ["Incline Dumbbell Press"], fatigueGroup: "push_horizontal", systemicFactor: 0.6 },
    { name: "Floor Press", search: ["Floor Press", "Barbell Floor Press"], fatigueGroup: "push_horizontal", systemicFactor: 0.7 },
    { name: "Push Up", search: ["Pushups"], fatigueGroup: "push_horizontal", systemicFactor: 0.4 },
    { name: "Dips", search: ["Dips - Chest Version", "Dips"], fatigueGroup: "push_vertical", systemicFactor: 0.6 },
    { name: "Cable Crossover", search: ["Cable Crossover"], fatigueGroup: "push_iso", systemicFactor: 0.2 },
    {
        name: "Pec Deck", search: ["Butterfly", "Pec Deck"], fatigueGroup: "push_iso", systemicFactor: 0.2, instructions: [
            "Sit on the machine with your back flat against the pad.",
            "Grasp the handles with your arms parallel to the floor.",
            "Push the handles together in front of your chest, squeezing your pecs.",
            "Slowly return to the starting position, feeling a stretch in your chest."
        ]
    },

    // PUSH - VERTICAL (SHOULDERS)
    { name: "Overhead Press", search: ["Standing Military Press", "Military Press"], fatigueGroup: "push_vertical", systemicFactor: 0.75 },
    { name: "Seated Press", search: ["Seated Barbell Military Press"], fatigueGroup: "push_vertical", systemicFactor: 0.6 },
    { name: "Dumbbell Shoulder Press", search: ["Seated Dumbbell Press", "Dumbbell Shoulder Press"], fatigueGroup: "push_vertical", systemicFactor: 0.5 },
    { name: "Arnold Press", search: ["Arnold Dumbbell Press"], fatigueGroup: "push_vertical", systemicFactor: 0.5 },
    {
        name: "Push Press", search: ["Push Press"], fatigueGroup: "push_vertical", systemicFactor: 0.9, instructions: [
            "Stand with feet shoulder-width apart, holding the barbell on your upper chest/shoulders.",
            "Dip your knees slightly (quarter squat) keeping your torso upright.",
            "Drive up explosively with your legs to generate momentum.",
            "As the bar rises, press it overhead to lockout.",
            "Lower safely to the starting position."
        ]
    },
    { name: "Lateral Raise", search: ["Side Lateral Raise"], fatigueGroup: "push_iso", systemicFactor: 0.2 },
    { name: "Front Raise", search: ["Front Dumbbell Raise"], fatigueGroup: "push_iso", systemicFactor: 0.2 },
    { name: "Rear Delt Fly", search: ["Rear Delt Fly", "Reverse Machine Flyes"], fatigueGroup: "pull_iso", systemicFactor: 0.2 },

    // PULL - VERTICAL (LATS)
    { name: "Pull Up", search: ["Pullups"], fatigueGroup: "pull_vertical", systemicFactor: 0.7 },
    { name: "Chin Up", search: ["Chin-Up"], fatigueGroup: "pull_vertical", systemicFactor: 0.7 },
    { name: "Lat Pulldown", search: ["Wide-Grip Lat Pulldown"], fatigueGroup: "pull_vertical", systemicFactor: 0.5 },
    {
        name: "Close Grip Pulldown", search: ["Close-Grip Lat Pulldown"], fatigueGroup: "pull_vertical", systemicFactor: 0.5, instructions: [
            "Attach a V-bar handle to the lat pulldown machine.",
            "Sit down and secure your knees under the pads.",
            "Pull the handle down to your upper chest, arching your back slightly.",
            "Squeeze your lats at the bottom.",
            "Return the handle slowly to the top position."
        ]
    },
    { name: "Straight Arm Pulldown", search: ["Straight-Arm Pulldown"], fatigueGroup: "pull_iso", systemicFactor: 0.3 },

    // PULL - HORIZONTAL (BACK THICKNESS)
    { name: "Barbell Row", search: ["Bent Over Barbell Row"], fatigueGroup: "pull_horizontal", systemicFactor: 0.8 },
    { name: "Row", search: ["Bent Over Barbell Row"], fatigueGroup: "pull_horizontal", systemicFactor: 0.8 }, // Generic alias
    { name: "Pendlay Row", search: ["Pendlay Row", "Bent Over Barbell Row"], fatigueGroup: "pull_horizontal", systemicFactor: 0.9 },
    { name: "Dumbbell Row", search: ["One-Arm Dumbbell Row"], fatigueGroup: "pull_horizontal", systemicFactor: 0.6 },
    { name: "Cable Row", search: ["Seated Cable Rows"], fatigueGroup: "pull_horizontal", systemicFactor: 0.5 },
    { name: "T-Bar Row", search: ["T-Bar Row"], fatigueGroup: "pull_horizontal", systemicFactor: 0.7 },
    { name: "Chest Supported Row", search: ["Machine Row", "T-Bar Row"], fatigueGroup: "pull_horizontal", systemicFactor: 0.6 },
    { name: "Face Pull", search: ["Face Pull"], fatigueGroup: "pull_iso", systemicFactor: 0.3 },
    { name: "Shrugs", search: ["Dumbbell Shrug", "Barbell Shrug"], fatigueGroup: "pull_iso", systemicFactor: 0.4 },

    // ARMS
    { name: "Bicep Curl", search: ["Barbell Curl", "Dumbbell Bicep Curl"], fatigueGroup: "pull_iso", systemicFactor: 0.2 },
    { name: "Hammer Curl", search: ["Hammer Curls"], fatigueGroup: "pull_iso", systemicFactor: 0.2 },
    { name: "Preacher Curl", search: ["Preacher Curl"], fatigueGroup: "pull_iso", systemicFactor: 0.2 },
    { name: "Tricep Extension", search: ["Triceps Pushdown", "Standing Dumbbell Triceps Extension"], fatigueGroup: "push_iso", systemicFactor: 0.2 },
    { name: "Skullcrusher", search: ["Lying Triceps Press"], fatigueGroup: "push_iso", systemicFactor: 0.3 },
    { name: "Overhead Extension", search: ["Standing Dumbbell Triceps Extension"], fatigueGroup: "push_iso", systemicFactor: 0.2 },

    // ABS / CORE
    { name: "Plank", search: ["Plank"], fatigueGroup: "core", systemicFactor: 0.3 },
    { name: "Hanging Leg Raise", search: ["Hanging Leg Raise"], fatigueGroup: "core", systemicFactor: 0.4 },
    { name: "Cable Crunch", search: ["Cable Crunch"], fatigueGroup: "core", systemicFactor: 0.3 },
    { name: "Ab Wheel", search: ["Ab Roller"], fatigueGroup: "core", systemicFactor: 0.4 },
    { name: "Russian Twist", search: ["Russian Twist"], fatigueGroup: "core", systemicFactor: 0.2 },

    // CALVES
    { name: "Calf Raise", search: ["Standing Barbell Calf Raise", "Calf Press On The Leg Press Machine"], fatigueGroup: "legs_calf", systemicFactor: 0.1 },
    { name: "Seated Calf Raise", search: ["Seated Calf Raise"], fatigueGroup: "legs_calf", systemicFactor: 0.1 },

    // ENDURANCE / CARDIO (MANUAL OVERRIDES)
    { name: "Outdoor Run", search: [], fatigueGroup: "legs_quad", systemicFactor: 1.0, isCardio: true },
    { name: "Base Run", search: [], fatigueGroup: "legs_quad", systemicFactor: 1.0, isCardio: true },
    { name: "Long Run", search: [], fatigueGroup: "legs_quad", systemicFactor: 1.5, isCardio: true },
    { name: "Threshold Run", search: [], fatigueGroup: "legs_quad", systemicFactor: 1.2, isCardio: true },
    { name: "Tempo Run", search: [], fatigueGroup: "legs_quad", systemicFactor: 1.0, isCardio: true },
    { name: "Recovery Run", search: [], fatigueGroup: "legs_quad", systemicFactor: 0.4, isCardio: true },
    { name: "Cycling (Road)", search: [], fatigueGroup: "legs_quad", systemicFactor: 0.6, isCardio: true },
    { name: "Cycling (Indoor)", search: [], fatigueGroup: "legs_quad", systemicFactor: 0.6, isCardio: true },
    { name: "Swimming (Freestyle)", search: [], fatigueGroup: "pull_vertical", systemicFactor: 1.1, isCardio: true },
    { name: "Rowing (Erg)", search: ["Rowing, Stationary"], fatigueGroup: "cardio_full", systemicFactor: 1.3, isCardio: true },
    { name: "Ski Erg", search: [], fatigueGroup: "pull_vertical", systemicFactor: 1.0, isCardio: true },
    { name: "Rucking", search: [], fatigueGroup: "legs_hinge", systemicFactor: 1.2, isCardio: true },
    { name: "Assault Bike", search: [], fatigueGroup: "legs_quad", systemicFactor: 1.5, isCardio: true },
];

const processedExercises = [];

EXERCISE_CONFIG.forEach(config => {
    let match = null;

    // Search logic
    if (config.search && config.search.length > 0) {
        for (const term of config.search) {
            // 1. Exact Match
            match = externalExercises.find(ex => ex.name.toLowerCase() === term.toLowerCase());
            if (match) break;

            // 2. Fuzzy Match (Start with)
            match = externalExercises.find(ex => ex.name.toLowerCase().startsWith(term.toLowerCase()));
            if (match) break;

            // 3. Includes match
            match = externalExercises.find(ex => ex.name.toLowerCase().includes(term.toLowerCase()));
            if (match) break;
        }
    }

    // Default data for missing matches (Cardio mostly)
    const exerciseData = {
        name: config.name,
        category: match ? match.category : (config.isCardio ? "Endurance" : "Strength"),
        instructions: config.instructions ? config.instructions : (match ? match.instructions : ["No specific instructions available."]),
        video: match ? match.video : null,
        primary_muscles: match ? match.primary_muscles : [],
        secondary_muscles: match ? match.secondary_muscles : [],
        equipment: match ? match.equipment : (config.isCardio ? ["none"] : []),
        fatigueGroup: config.fatigueGroup,
        systemicFactor: config.systemicFactor,
        source: 'core' // Mark as core DB item
    };

    // Explicit overrides
    if (config.name === "Bench Press") {
        exerciseData.fatigueGroup = "push_horizontal";
        exerciseData.systemicFactor = 0.8;
    }

    processedExercises.push(exerciseData);
});

// Generate content
const fileContent = `/**
 * Local Exercise Database
 * Generated on ${new Date().toISOString()}
 * Source: exercemus/exercises.json (Public Domain) + Custom Enhancements
 */

export const LOCAL_EXERCISES = ${JSON.stringify(processedExercises, null, 4)};
`;

fs.writeFileSync(OUTPUT_PATH, fileContent);
console.log(`Successfully generated ${OUTPUT_PATH} with ${processedExercises.length} exercises.`);
