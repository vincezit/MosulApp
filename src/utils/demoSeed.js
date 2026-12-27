import { createBiologicalParams, createPoolState, depletePoolsFromSet, advancePools } from './fatigue/biologicalBudgets.js';
import { K_MODEL_VERSION } from './helpers.js';

/**
 * Generates a deterministic, in-memory demo athlete snapshot for `?demo=1`
 * (used by the GitHub Pages interactive walkthrough iframe).
 * Never writes to IndexedDB, localStorage, or Supabase.
 */
export function createDemoSeed() {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const timestampDaysAgo = (d, hour = 17) => {
        const dt = new Date(now - d * dayMs);
        dt.setHours(hour, 30, 0, 0);
        return dt.getTime();
    };

    const program = {
        '1': {
            name: 'Upper Power & Hypertrophy',
            type: 'strength',
            exercises: [
                { name: 'Bench Press', sets: 4, reps: '5', defaultReps: 5, rpe: 8, targetRpe: 8, restSec: 180, type: 'strength' },
                { name: 'Barbell Row', sets: 4, reps: '6', defaultReps: 6, rpe: 8, targetRpe: 8, restSec: 150, type: 'strength' },
                { name: 'Incline Dumbbell Press', sets: 3, reps: '10', defaultReps: 10, rpe: 8.5, targetRpe: 8.5, restSec: 120, type: 'strength' },
                { name: 'Lateral Raise', sets: 3, reps: '15', defaultReps: 15, rpe: 9, targetRpe: 9, restSec: 75, type: 'strength' },
                { name: 'Tricep Pushdown', sets: 3, reps: '12', defaultReps: 12, rpe: 8.5, targetRpe: 8.5, restSec: 75, type: 'strength' }
            ]
        },
        '2': {
            name: 'Lower Strength & Posterior',
            type: 'strength',
            exercises: [
                { name: 'Squat', sets: 4, reps: '5', defaultReps: 5, rpe: 8, targetRpe: 8, restSec: 210, type: 'strength' },
                { name: 'Romanian Deadlift', sets: 3, reps: '8', defaultReps: 8, rpe: 8, targetRpe: 8, restSec: 150, type: 'strength' },
                { name: 'Leg Press', sets: 3, reps: '12', defaultReps: 12, rpe: 8.5, targetRpe: 8.5, restSec: 120, type: 'strength' },
                { name: 'Standing Calf Raise', sets: 4, reps: '15', defaultReps: 15, rpe: 9, targetRpe: 9, restSec: 75, type: 'strength' }
            ]
        },
        '3': {
            name: 'Aerobic Threshold Run',
            type: 'run',
            exercises: [
                { name: 'Tempo Run', type: 'run', distance: 6.0, targetPace: '4:45', notes: 'Zone 3–4 aerobic progression' }
            ]
        },
        '4': {
            name: 'Pull & Deadlift Peak',
            type: 'strength',
            exercises: [
                { name: 'Deadlift', sets: 3, reps: '4', defaultReps: 4, rpe: 8.5, targetRpe: 8.5, restSec: 240, type: 'strength' },
                { name: 'Pull Up', sets: 4, reps: '8', defaultReps: 8, rpe: 8.5, targetRpe: 8.5, restSec: 150, type: 'strength' },
                { name: 'Overhead Press', sets: 3, reps: '6', defaultReps: 6, rpe: 8, targetRpe: 8, restSec: 150, type: 'strength' },
                { name: 'Bicep Curl', sets: 3, reps: '12', defaultReps: 12, rpe: 9, targetRpe: 9, restSec: 75, type: 'strength' }
            ]
        }
    };

    const logs = [
        {
            id: 'demo-log-1',
            timestamp: timestampDaysAgo(11),
            exercise: 'Bench Press',
            type: 'strength',
            programDay: 1,
            sets: [
                { weight: 112.5, reps: 5, rpe: 8, completed: true },
                { weight: 112.5, reps: 5, rpe: 8.5, completed: true },
                { weight: 110, reps: 5, rpe: 8.5, completed: true },
                { weight: 107.5, reps: 5, rpe: 9, completed: true }
            ]
        },
        {
            id: 'demo-log-2',
            timestamp: timestampDaysAgo(10),
            exercise: 'Squat',
            type: 'strength',
            programDay: 2,
            sets: [
                { weight: 145, reps: 5, rpe: 8, completed: true },
                { weight: 145, reps: 5, rpe: 8.5, completed: true },
                { weight: 142.5, reps: 5, rpe: 8.5, completed: true },
                { weight: 140, reps: 5, rpe: 9, completed: true }
            ]
        },
        {
            id: 'demo-log-3',
            timestamp: timestampDaysAgo(8),
            exercise: 'Deadlift',
            type: 'strength',
            programDay: 4,
            sets: [
                { weight: 185, reps: 4, rpe: 8, completed: true },
                { weight: 185, reps: 4, rpe: 8.5, completed: true },
                { weight: 180, reps: 4, rpe: 9, completed: true }
            ]
        },
        {
            id: 'demo-log-4',
            timestamp: timestampDaysAgo(6),
            exercise: 'Bench Press',
            type: 'strength',
            programDay: 5,
            sets: [
                { weight: 115, reps: 5, rpe: 8, completed: true },
                { weight: 115, reps: 5, rpe: 8.5, completed: true },
                { weight: 112.5, reps: 5, rpe: 8.5, completed: true },
                { weight: 110, reps: 5, rpe: 9, completed: true }
            ]
        },
        {
            id: 'demo-log-5',
            timestamp: timestampDaysAgo(6),
            exercise: 'Barbell Row',
            type: 'strength',
            programDay: 5,
            sets: [
                { weight: 90, reps: 6, rpe: 8, completed: true },
                { weight: 90, reps: 6, rpe: 8.5, completed: true },
                { weight: 87.5, reps: 6, rpe: 8.5, completed: true }
            ]
        },
        {
            id: 'demo-log-6',
            timestamp: timestampDaysAgo(4),
            exercise: 'Squat',
            type: 'strength',
            programDay: 6,
            sets: [
                { weight: 150, reps: 5, rpe: 8, completed: true },
                { weight: 150, reps: 5, rpe: 8.5, completed: true },
                { weight: 147.5, reps: 5, rpe: 9, completed: true },
                { weight: 145, reps: 5, rpe: 9, completed: true }
            ]
        },
        {
            id: 'demo-log-7',
            timestamp: timestampDaysAgo(3),
            exercise: 'Tempo Run',
            type: 'run',
            programDay: 7,
            distance: 6.2,
            isRun: true,
            duration: 1750 / 60,
            durationSeconds: 1750,
            elevationGain: 42,
            avgPace: 1750 / 60 / 6.2
        },
        {
            id: 'demo-log-8',
            timestamp: timestampDaysAgo(2),
            exercise: 'Deadlift',
            type: 'strength',
            programDay: 8,
            sets: [
                { weight: 190, reps: 4, rpe: 8.5, completed: true },
                { weight: 190, reps: 4, rpe: 9, completed: true },
                { weight: 185, reps: 4, rpe: 9, completed: true }
            ]
        },
        {
            id: 'demo-log-9',
            timestamp: timestampDaysAgo(2),
            exercise: 'Overhead Press',
            type: 'strength',
            programDay: 8,
            sets: [
                { weight: 67.5, reps: 6, rpe: 8, completed: true },
                { weight: 67.5, reps: 6, rpe: 8.5, completed: true },
                { weight: 65, reps: 6, rpe: 9, completed: true }
            ]
        }
    ];

    const user1RM = {
        bench: 139.8,
        squat: 175,
        deadlift: 215,
        ohp: 82.5,
        barbell_row: 112.5,
        incline_db_bench: 95,
        rdl: 160
    };

    const mheStates = {
        bench: { k_pers: 34, k_count: 8, k_model_v: K_MODEL_VERSION, eta: 0.020, eta_count: 14 },
        squat: { k_pers: 35, k_count: 8, k_model_v: K_MODEL_VERSION, eta: 0.022, eta_count: 12 },
        deadlift: { k_pers: 33, k_count: 6, k_model_v: K_MODEL_VERSION, eta: 0.024, eta_count: 9 }
    };

    // Build realistic mid-week biological fatigue pools (48h post-deadlift)
    const biologicalParams = createBiologicalParams();
    let pools = createPoolState();
    for (const s of logs[7].sets) {
        pools = depletePoolsFromSet(pools, s, user1RM.deadlift, 'Deadlift', biologicalParams, { experienceLevel: 'adv', bodyweight: 82 });
    }
    pools = advancePools(pools, (now - logs[7].timestamp) / 1000, biologicalParams);

    return {
        userName: 'Alex (Demo)',
        userBodyweight: 82,
        userAge: 26,
        userSex: 'M',
        expLevel: 'adv',
        kBase: 34,
        currentDay: 9,
        trueDay: 9,
        onboardingStep: 0,
        program,
        logs,
        user1RM,
        mheStates,
        fatiguePools: pools,
        biologicalParams,
        lastFatigueTimestamp: now,
        userRunProfile: { fiveKTime: 21.5, weeklyVol: 24, cs: 3.9 },
        peakXP: 14800,
        lifetimeStats: {
            totalWorkouts: 42,
            totalVolume: 384000,
            totalMileage: 148.5,
            hardSets: 312
        }
    };
}

