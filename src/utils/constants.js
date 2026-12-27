export const GOALS = {
    STRENGTH: 'Strength',
    ENDURANCE: 'Endurance',
    HYPERTROPHY: 'Hypertrophy'
};

export const STRENGTH_TEMPLATES = {
    beg: {
        freq: 2,
        days: [
            {
                name: "Full Body A", lifts: [
                    { name: "Squat", sets: 3, defaultReps: 5, targetRpe: 8, group: "lower" },
                    { name: "Bench Press", sets: 3, defaultReps: 5, targetRpe: 8, group: "upper" },
                    { name: "Row", sets: 3, defaultReps: 8, targetRpe: 8, group: "upper" },
                    { name: "Overhead Press", sets: 2, defaultReps: 8, targetRpe: 8, group: "upper" }
                ]
            },
            {
                name: "Full Body B", lifts: [
                    { name: "Deadlift", sets: 3, defaultReps: 5, targetRpe: 8, group: "lower" },
                    { name: "Incline Bench", sets: 3, defaultReps: 8, targetRpe: 8, group: "upper" },
                    { name: "Pull Up", sets: 3, defaultReps: 0, targetRpe: 9, group: "upper" }, // 0 = AMRAP
                    { name: "Lunge", sets: 2, defaultReps: 10, targetRpe: 8, group: "lower" }
                ]
            }
        ]
    },
    int: {
        freq: 3,
        days: [
            {
                name: "Lower Body", lifts: [
                    { name: "Squat", sets: 4, defaultReps: 6, targetRpe: 8, group: "lower" },
                    { name: "RDL", sets: 3, defaultReps: 8, targetRpe: 8, group: "lower" },
                    { name: "Bulgarian Split Squat", sets: 3, defaultReps: 10, targetRpe: 9, group: "lower" },
                    { name: "Calf Raise", sets: 4, defaultReps: 15, targetRpe: 9, group: "lower" }
                ]
            },
            {
                name: "Upper Body", lifts: [
                    { name: "Bench Press", sets: 4, defaultReps: 6, targetRpe: 8, group: "upper" },
                    { name: "Row", sets: 4, defaultReps: 8, targetRpe: 8, group: "upper" },
                    { name: "Overhead Press", sets: 3, defaultReps: 8, targetRpe: 9, group: "upper" },
                    { name: "Lateral Raise", sets: 3, defaultReps: 15, targetRpe: 9, group: "upper" }
                ]
            },
            {
                name: "Full Body Volume", lifts: [
                    { name: "Front Squat", sets: 3, defaultReps: 8, targetRpe: 8, group: "lower" },
                    { name: "Incline DB Press", sets: 3, defaultReps: 10, targetRpe: 8, group: "upper" },
                    { name: "Chin Up", sets: 3, defaultReps: 0, targetRpe: 9, group: "upper" },
                    { name: "Leg Curl", sets: 3, defaultReps: 12, targetRpe: 9, group: "lower" }
                ]
            }
        ]
    },
    adv: {
        freq: 4,
        days: [
            {
                name: "Lower A", lifts: [
                    {
                        name: "Squat", group: "lower", setScheme: [
                            { reps: 1, rpe: 8, type: 'primer', weight: 0 }, // Primer
                            { reps: 3, rpe: 9, type: 'work' }, // Top Set
                            { reps: 5, rpe: 8, type: 'normal' }, // Backoff 1
                            { reps: 5, rpe: 8, type: 'normal' }, // Backoff 2
                            { reps: 5, rpe: 8, type: 'normal' }  // Backoff 3
                        ]
                    },
                    { name: "RDL", sets: 4, defaultReps: 8, targetRpe: 8, group: "lower" },
                    { name: "Leg Press", sets: 3, defaultReps: 12, targetRpe: 9, group: "lower" }
                ]
            },
            {
                name: "Upper A", lifts: [
                    {
                        name: "Bench Press", group: "upper", setScheme: [
                            { reps: 1, rpe: 8, type: 'primer', weight: 0 },
                            { reps: 3, rpe: 9, type: 'work' },
                            { reps: 5, rpe: 8, type: 'normal' },
                            { reps: 5, rpe: 8, type: 'normal' },
                            { reps: 5, rpe: 8, type: 'normal' }
                        ]
                    },
                    { name: "Row", sets: 4, defaultReps: 8, targetRpe: 8, group: "upper" },
                    { name: "OHP", sets: 3, defaultReps: 8, targetRpe: 9, group: "upper" }
                ]
            },
            {
                name: "Lower B", lifts: [
                    {
                        name: "Deadlift", group: "lower", setScheme: [
                            { reps: 1, rpe: 7, type: 'primer', weight: 0 },
                            { reps: 3, rpe: 8.5, type: 'work' },
                            { reps: 3, rpe: 8, type: 'normal' },
                            { reps: 3, rpe: 8, type: 'normal' }
                        ]
                    },
                    { name: "Front Squat", sets: 3, defaultReps: 8, targetRpe: 8, group: "lower" },
                    { name: "Lunge", sets: 3, defaultReps: 10, targetRpe: 9, group: "lower" }
                ]
            },
            {
                name: "Upper B", lifts: [
                    {
                        name: "Incline Bench", group: "upper", setScheme: [
                            { reps: 6, rpe: 9, type: 'work' },
                            { reps: 6, rpe: 8.5, type: 'normal' },
                            { reps: 6, rpe: 8, type: 'normal' },
                            { reps: 6, rpe: 8, type: 'normal' }
                        ]
                    },
                    { name: "Pull Up", sets: 4, defaultReps: 0, targetRpe: 9, group: "upper" },
                    { name: "Dips", sets: 3, defaultReps: 12, targetRpe: 9, group: "upper" }
                ]
            }
        ]
    }
};

// ADAPTIVE MENUS
export const STRENGTH_MENU = [
    {
        id: 'compound_heavy_a',
        name: "Heavy Lower (Squat Focus)",
        exercises: [
            { name: "Squat", sets: 3, defaultReps: 5, targetRpe: 8, group: "lower", type: "strength", setScheme: [{ reps: 1, rpe: 8, type: 'primer' }, { reps: 5, rpe: 8, type: 'work' }, { reps: 5, rpe: 8, type: 'work' }] },
            { name: "RDL", sets: 3, defaultReps: 8, targetRpe: 8, group: "lower", type: "strength" },
            { name: "Lunge", sets: 2, defaultReps: 10, targetRpe: 8, group: "lower", type: "strength" }
        ],
        stress: 1.0,
        tags: ['priority', 'lower']
    },
    {
        id: 'compound_heavy_b',
        name: "Heavy Upper (Bench Focus)",
        exercises: [
            { name: "Bench Press", sets: 3, defaultReps: 5, targetRpe: 8, group: "upper", type: "strength", setScheme: [{ reps: 1, rpe: 8, type: 'primer' }, { reps: 5, rpe: 8, type: 'work' }, { reps: 5, rpe: 8, type: 'work' }] },
            { name: "Row", sets: 3, defaultReps: 8, targetRpe: 8, group: "upper", type: "strength" },
            { name: "Overhead Press", sets: 3, defaultReps: 8, targetRpe: 8, group: "upper", type: "strength" }
        ],
        stress: 1.0,
        tags: ['priority', 'upper']
    },
    {
        id: 'compound_heavy_c',
        name: "Heavy Hinge (Deadlift Focus)",
        exercises: [
            { name: "Deadlift", sets: 2, defaultReps: 5, targetRpe: 8, group: "lower", type: "strength", setScheme: [{ reps: 1, rpe: 7, type: 'primer' }, { reps: 5, rpe: 8, type: 'work' }] },
            { name: "Front Squat", sets: 3, defaultReps: 8, targetRpe: 8, group: "lower", type: "strength" },
            { name: "Chin Up", sets: 3, defaultReps: 0, targetRpe: 9, group: "upper", type: "strength" }
        ],
        stress: 1.2, // Higher fatigue
        tags: ['priority', 'lower']
    },
    {
        id: 'full_body_vol',
        name: "Full Body Volume",
        exercises: [
            { name: "Incline Bench", sets: 3, defaultReps: 10, targetRpe: 8, group: "upper", type: "strength" },
            { name: "Leg Press", sets: 3, defaultReps: 12, targetRpe: 9, group: "lower", type: "strength" },
            { name: "Dips", sets: 3, defaultReps: 0, targetRpe: 9, group: "upper", type: "strength" },
            { name: "Lat Pulldown", sets: 3, defaultReps: 12, targetRpe: 9, group: "upper", type: "strength" }
        ],
        stress: 0.8,
        tags: ['volume']
    },
    {
        id: 'accessory_arms',
        name: "Accessory: Arms & Shoulders",
        exercises: [
            { name: "Bicep Curl", sets: 3, defaultReps: 12, targetRpe: 9, group: "upper", type: "strength" },
            { name: "Tricep Extension", sets: 3, defaultReps: 12, targetRpe: 9, group: "upper", type: "strength" },
            { name: "Lateral Raise", sets: 4, defaultReps: 15, targetRpe: 9, group: "upper", type: "strength" }
        ],
        stress: 0.4,
        tags: ['accessory', 'hypertrophy']
    }
];

export const ENDURANCE_MENU = [
    {
        id: 'long_run',
        name: "Long Run",
        exercises: [
            { name: "Long Run", type: "run", group: "lower", sets: 1, defaultReps: 90, targetRpe: 2, setScheme: [{ reps: 90, weight: 15, rpe: 2, type: 'run' }] } // Placeholder scheme, updated dynamically
        ],
        stress: 1.5,
        tags: ['priority', 'aerobic']
    },
    {
        id: 'threshold',
        name: "Threshold Intervals",
        exercises: [
            { name: "Threshold Run", type: "run", group: "lower", sets: 1, defaultReps: 40, targetRpe: 4, setScheme: [{ reps: 5, rpe: 4 }, { reps: 5, rpe: 4 }, { reps: 5, rpe: 4 }] }
        ],
        stress: 1.2,
        tags: ['quality', 'anaerobic']
    },
    {
        id: 'base_run_a',
        name: "Base Run A",
        exercises: [
            { name: "Base Run", type: "run", group: "lower", sets: 1, defaultReps: 45, targetRpe: 2 }
        ],
        stress: 0.6,
        tags: ['volume', 'aerobic']
    },
    {
        id: 'tempo',
        name: "Tempo Run",
        exercises: [
            { name: "Tempo Run", type: "run", group: "lower", sets: 1, defaultReps: 30, targetRpe: 3 }
        ],
        stress: 1.0,
        tags: ['quality', 'aerobic']
    },
    {
        id: 'base_run_b',
        name: "Base Run B",
        exercises: [
            { name: "Base Run", type: "run", group: "lower", sets: 1, defaultReps: 30, targetRpe: 2 }
        ],
        stress: 0.5,
        tags: ['volume', 'aerobic']
    },
    {
        id: 'recovery_run',
        name: "Recovery Shakeout",
        exercises: [
            { name: "Recovery Run", type: "run", group: "lower", sets: 1, defaultReps: 20, targetRpe: 1 }
        ],
        stress: 0.3,
    }
];

import { LOCAL_EXERCISES } from './localExercises.js';

export const CORE_EXERCISES = LOCAL_EXERCISES;
