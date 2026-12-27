import { getLiftKey, getLiftFamily, calculateAsymptoticEndurance } from './helpers.js';
import { processSession } from './mhe/mheProgression.js';

/**
 * Safely extracts a finite numeric 1RM from polymorphic currentMaxes entries
 * (supports raw numbers, numeric strings, and MHE state objects { e1rm, value, weight, max }).
 */
const resolveMaxNumber = (val) => {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') return Number.isFinite(val) && val > 0 ? val : 0;
    if (typeof val === 'string') {
        const parsed = parseFloat(val);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    if (typeof val === 'object') {
        const candidate = val.e1rm ?? val.value ?? val.weight ?? val.max ?? 0;
        const parsed = Number(candidate);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    return 0;
};

export const project12WeekMax = (currentMaxes, bodyweight, expLevel, program, recentLogs = [], userProfile = {}) => {
    const safeBw = Number(bodyweight);
    if (!currentMaxes || !Number.isFinite(safeBw) || safeBw <= 0) return null;

    // 1. Identify Frequency per Lift Family and Volume from Program
    // Only inspect base schedule days (ignore session overrides like 's1', 's2')
    const weeklyFreq = { squat: 0, bench: 0, deadlift: 0, ohp: 0 };
    let totalRunDist = 0;
    let numWeeksInCycle = 1;

    if (program && typeof program === 'object') {
        const baseKeys = Object.keys(program).filter(k => !String(k).startsWith('s') && !isNaN(Number(k)));
        const baseDays = baseKeys.map(k => program[k]).filter(Boolean);
        numWeeksInCycle = Math.max(1, baseDays.length / 7);

        baseDays.forEach(day => {
            const exercises = day.exercises || day.lifts || [];
            const familiesSeenToday = new Set();

            exercises.forEach(ex => {
                if (!ex) return;
                const name = ex.name || ex;
                const isRun = ex.type === 'run' || (typeof name === 'string' && name.toLowerCase().includes('run'));

                if (isRun) {
                    const duration = Number(ex.duration || ex.defaultReps) || 30;
                    const speed = (Number(currentMaxes.run?.cs) || 2.5) * 0.75;
                    totalRunDist += (speed * (duration * 60)) / 1000;
                } else {
                    const key = getLiftKey(name);
                    const family = getLiftFamily(key);
                    if (weeklyFreq[family] !== undefined && !familiesSeenToday.has(family)) {
                        weeklyFreq[family]++;
                        familiesSeenToday.add(family);
                    }
                }
            });
        });

        // Normalize multi-week programs to a 7-day weekly frequency
        Object.keys(weeklyFreq).forEach(fam => {
            if (weeklyFreq[fam] > 0) {
                weeklyFreq[fam] = Math.min(7, Math.max(1, Math.round(weeklyFreq[fam] / numWeeksInCycle)));
            }
        });
    }

    let weeklyRunDist = totalRunDist / numWeeksInCycle;

    if (Object.values(weeklyFreq).every(v => v === 0) && weeklyRunDist === 0) {
        weeklyFreq.squat = 2;
        weeklyFreq.bench = 2;
        weeklyFreq.deadlift = 1;
        weeklyFreq.ohp = 1;
        weeklyRunDist = 15;
    }

    const projections = { ...currentMaxes };
    // Normalize any polymorphic top-level lift entries to numbers in the output while keeping raw reference
    Object.keys(currentMaxes).forEach(k => {
        if (k !== 'run') {
            const numVal = resolveMaxNumber(currentMaxes[k]);
            if (numVal > 0) projections[k] = numVal;
        }
    });

    const WEEKS = 12;

    // --- STRENGTH PROJECTIONS ---
    const targets = ['squat', 'bench', 'deadlift', 'ohp'];

    targets.forEach(targetFamily => {
        let bestKey = null;
        let maxVal = 0;

        Object.keys(currentMaxes).forEach(k => {
            if (k === 'run') return;
            const family = getLiftFamily(getLiftKey(k));
            if (family === targetFamily) {
                const numericVal = resolveMaxNumber(currentMaxes[k]);
                if (numericVal > maxVal) {
                    maxVal = numericVal;
                    bestKey = k;
                }
            }
        });

        if (!bestKey || maxVal <= 0) return;

        let current = maxVal;
        const freq = weeklyFreq[targetFamily] || 1;
        const rawEntry = currentMaxes[bestKey];
        let mheState = (rawEntry && typeof rawEntry === 'object') ? { ...rawEntry } : {};

        for (let w = 0; w < WEEKS; w++) {
            for (let s = 0; s < freq; s++) {
                const sessionCount = (w * freq) + s;

                try {
                    const { predictedNext, updatedState } = processSession(
                        getLiftKey(bestKey),
                        current,
                        sessionCount,
                        mheState,
                        {
                            sex: 'M',
                            age: 25,
                            bodyweight: safeBw,
                            ...userProfile,
                            startingStrength: mheState?.startingStrength || userProfile?.startingStrength || maxVal
                        }
                    );
                    if (Number.isFinite(predictedNext) && predictedNext > 0) {
                        current = predictedNext;
                    }
                    if (updatedState) {
                        mheState = updatedState;
                    }
                } catch (e) {
                    // Safe asymptotic fallback if MHE fails in simulation
                    current += current * 0.005;
                }
            }
        }

        projections[targetFamily] = Math.round(current / 2.5) * 2.5;
    });

    // --- ENDURANCE PROJECTION ---
    const initialCS = Number(currentMaxes.run?.cs);
    if (Number.isFinite(initialCS) && initialCS > 0) {
        let currentCS = initialCS;
        const sessionsPerWeek = weeklyRunDist > 40 ? 4 : 3;
        const volumePerSession = Math.max(3, weeklyRunDist / sessionsPerWeek);

        for (let w = 0; w < WEEKS; w++) {
            for (let s = 0; s < sessionsPerWeek; s++) {
                const gain = calculateAsymptoticEndurance(currentCS);
                if (Number.isFinite(gain) && gain > 0) {
                    const sessionGain = gain * (volumePerSession / 10);
                    currentCS += sessionGain;
                }
            }
        }
        projections.run = {
            ...currentMaxes.run,
            cs: Number(currentCS.toFixed(2)),
            projectedFiveK: Number((5000 / currentCS / 60).toFixed(1))
        };
    }

    return projections;
};
