// CLI Bench Press Diagnostic Runner
import { generateBenchDiagnostic } from '../src/utils/benchDiagnostic.js';

// Sample test run with realistic mock data
const mockBenchLogs = [
    {
        exercise: 'Bench Press',
        timestamp: Date.now() - 14 * 24 * 60 * 60 * 1000,
        sets: [
            { weight: 60, reps: 10, rpe: 6, type: 'warmup' },
            { weight: 100, reps: 5, rpe: 8, type: 'strength' },
            { weight: 100, reps: 5, rpe: 8.5, type: 'strength' },
            { weight: 95, reps: 6, rpe: 9, type: 'strength' }
        ]
    },
    {
        exercise: 'Bench Press',
        timestamp: Date.now() - 7 * 24 * 60 * 60 * 1000,
        sets: [
            { weight: 102.5, reps: 5, rpe: 8.5, type: 'strength' },
            { weight: 102.5, reps: 4, rpe: 9, type: 'strength' },
            { weight: 95, reps: 6, rpe: 9.5, type: 'strength' }
        ]
    },
    {
        exercise: 'Bench Press',
        timestamp: Date.now() - 2 * 24 * 60 * 60 * 1000,
        sets: [
            { weight: 105, reps: 4, rpe: 9, type: 'strength' },
            { weight: 100, reps: 5, rpe: 9, type: 'strength' },
            { weight: 43, reps: 6, rpe: 9, type: 'strength' } // The user's test set
        ]
    }
];

const mockContext = {
    logs: mockBenchLogs,
    user1RM: { bench: 120, squat: 140, deadlift: 180 },
    mheStates: {
        bench: {
            phase: 'linear',
            observations: [115, 118, 120],
            globSmax: 185,
            globK: 0.05,
            certainty: 0.85
        }
    },
    fatigueParams: { sensitivity: 0.02 },
    kBase: 36,
    userAge: 26,
    userSex: 'M',
    bodyweight: 80,
    expLevel: 'adv'
};

console.log('Running Bench Diagnostic Test...\n');
const report = generateBenchDiagnostic(mockContext);
console.log('\nDiagnostic completed successfully. Length:', report.length, 'characters.');
