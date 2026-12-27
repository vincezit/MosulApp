
const fs = require('fs');

const LOCAL_DB_PATH = './src/utils/localExercises.js';
const TEMP_DB_PATH = './temp_exercises.json';

// Read Local DB (Need to handle ESM export)
let localContent = fs.readFileSync(LOCAL_DB_PATH, 'utf8');
// Extract the array part
const start = localContent.indexOf('[');
const end = localContent.lastIndexOf(']');
const jsonStr = localContent.substring(start, end + 1);
const localExercises = JSON.parse(jsonStr);

// Read Temp DB
const tempContent = fs.readFileSync(TEMP_DB_PATH, 'utf8');
const tempExercises = JSON.parse(tempContent).exercises;

let updatedCount = 0;

localExercises.forEach(local => {
    if (local.video) return; // Already has video

    // Try finding a match with video
    let match = null;

    // 1. Exact Name
    match = tempExercises.find(t => t.video && t.name.toLowerCase() === local.name.toLowerCase());

    // 2. Local name contains Temp name (e.g. Local="Barbell Squat", Temp="Squat")
    if (!match) {
        match = tempExercises.find(t => t.video && local.name.toLowerCase().includes(t.name.toLowerCase()));
    }

    // 3. Temp name contains Local name (e.g. Local="Squat", Temp="Barbell Squat")
    if (!match) {
        match = tempExercises.find(t => t.video && t.name.toLowerCase().includes(local.name.toLowerCase()));
    }

    // 4. Specific known mappings (manual overrides for common mismatches)
    // 4. Specific known mappings (manual overrides for common mismatches)
    const MANUAL_VIDEOS = {
        // LEGS - QUADS
        "Squat": "GbUShgjRdkU",
        "Squat (High Bar)": "GbUShgjRdkU",
        "Squat (Low Bar)": "AcwT9Gzksik",
        "Front Squat": "v-mQm_droHg",
        "Safety Bar Squat": "b2jmZyptN64",
        "Goblet Squat": "FQiMMHcWLLM",
        "Leg Press": "IZxyjW7MPJQ",
        "Hack Squat": "0tn5K9NlCfo",
        "Bulgarian Split Squat": "UJWLxHAYxx4",
        "Lunge": "QOVaHwm-Q6U",
        "Leg Extension": "sU142YqE5fU",
        "Step Up": "7AtIjR-QqVA",

        // LEGS - HINGE / GLUTES
        "Deadlift": "AweC3UaM14o",
        "Deadlift (Sumo)": "OKMDYjnK8m8",
        "RDL": "JCXUYuzwNrM",
        "Stiff Leg Deadlift": "CN_7cz3P-1U",
        "Trap Bar Deadlift": "v709aJKv-gM",
        "Hip Thrust": "pF17m_CXfL0",
        "Leg Curl": "1Tq3QdYUuHs",
        "Back Extension": "ph3pddpKzzw",
        "Good Morning": "0Syp9iyINZ4",


        // PUSH - HORIZONTAL
        "Bench Press": "CjHIKDQ4RQo",
        "Bench Press (Close Grip)": "o0v4k3aM82E",
        "Bench Press (Close Grip)": "nEF0bv2FW94",
        "Incline Bench": "PZ7waXzAzZc",
        "Decline Bench": "LfyQBUKR8SE",
        "Dumbbell Press": "VmB1G1K7v94",
        "Incline Dumbbell Press": "jMQA3XtJSgo",
        "Floor Press": "tXv-rEa5xn8",
        "Push Up": "IODxDxX7oi4",
        "Dips": "2z8JmcrW-As",
        "Cable Crossover": "taI4XduLpTk",
        "Pec Deck": "eGjt4lk6g34",

        // PUSH - VERTICAL
        "Overhead Press": "cGnhixvC8uA",
        "Seated Press": "qEwKCR5JCog",
        "Dumbbell Shoulder Press": "qEwKCR5JCog",
        "Dumbbell Shoulder Press": "B-aVuyhvLHU",
        "Arnold Press": "3ml7BH7mNwQ",
        "Push Press": "HKx22sWywxc",
        "Lateral Raise": "3VcKaXpzqRo",
        "Front Raise": "-t7fuZ0KhDA",
        "Rear Delt Fly": "nlkF7_2O_Lw",

        // PULL - VERTICAL
        "Pull Up": "eGo4IYlbE5g",
        "Chin Up": "brhRXlOhsAM",
        "Lat Pulldown": "CAwf7n6Luuc",
        "Close Grip Pulldown": "IjoFCmLX7z0",
        "Straight Arm Pulldown": "ey9Fv3FGrRg",

        // PULL - HORIZONTAL
        "Barbell Row": "FsK19s8eGFs",
        "Row": "roCP6wCXPqo",
        "Pendlay Row": "Wv7f0uIKh8o",
        "Dumbbell Row": "pYcpY20QaE8",
        "Cable Row": "lJoozxC0Rns",
        "T-Bar Row": "hYo72r8Ivso",
        "Chest Supported Row": "H_yQG81Y8cM",
        "Chest Supported Row": "0UBRfiO4zDs",
        "Face Pull": "0Po47vvj9g4", // Alex Leonidas (Updated)
        "Shrugs": "larn3Asl6oM",

        // ARMS
        "Bicep Curl": "in7PaeYlhrM",
        "Hammer Curl": "TwD-YGVP4Bk",
        "Preacher Curl": "fIWP-FRFNU0",
        "Tricep Extension": "6SS6K3lAwZ8",
        "Skullcrusher": "eluOhtYkm-0",
        "Overhead Extension": "nRiJVZDpdL0",
        "Overhead Extension": "YbX7Wd8jQ-Q",

        // CORE / CALVES
        "Plank": "pSHjTRCQxIw",
        "Hanging Leg Raise": "Pr1ieGZ5atk",
        "Cable Crunch": "ToJeyhydUxU",
        "Russian Twist": "99T1EfpMwPA",
        "Ab Wheel": "PfeLyF5J0a0",
        "Calf Raise": "YMmgqO8Jo-k",
        "Seated Calf Raise": "JbyjNymZOt0"
    };

    // 1. Check MANUAL_VIDEOS first (Priority Override)
    if (MANUAL_VIDEOS[local.name]) {
        local.video = `https://www.youtube.com/watch?v=${MANUAL_VIDEOS[local.name]}`;
        updatedCount++;
        return;
    }

    if (local.video) return; // Already has video (and no manual override)

    // Fallback logical maps if no direct match 
    if (!match) {
        if (local.name === "Row") match = tempExercises.find(t => t.video && t.name.includes("Row"));
        if (local.name === "Dips") match = { video: `https://www.youtube.com/watch?v=${MANUAL_VIDEOS["Dips"]}` };
    }

    if (match) {
        local.video = match.video;
        updatedCount++;
    }
});

console.log(`Updated ${updatedCount} exercises with videos.`);

// Write back
const newContent = `/**
 * Local Exercise Database
 * Generated on ${new Date().toISOString()}
 * Source: exercemus/exercises.json (Public Domain) + Custom Enhancements
 */

export const LOCAL_EXERCISES = ${JSON.stringify(localExercises, null, 4)};
`;

fs.writeFileSync(LOCAL_DB_PATH, newContent);

