/**
 * Program Loader Service
 * Handles fetching program indexes and detailed program JSONs.
 * Ideally points to a raw GitHub content URL in production.
 */

import { getLiftKey } from './helpers.js';
import { publicUrl } from './publicUrl.js';

const BASE_URL = publicUrl('programs');

export const fetchProgramIndex = async () => {
    try {
        const response = await fetch(`${BASE_URL}/index.json`);
        if (!response.ok) throw new Error("Failed to load program library");
        return await response.json();
    } catch (e) {
        console.error("Program Index Load Error", e);
        return [];
    }
};

export const fetchProgramDetails = async (programId) => {
    try {
        if (typeof programId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(programId)) {
            throw new Error(`Invalid programId: ${programId}`);
        }
        const response = await fetch(`${BASE_URL}/${programId}.json`);
        if (!response.ok) throw new Error(`Failed to load program: ${programId}`);
        return await response.json();
    } catch (e) {
        console.error("Program Details Load Error", e);
        return null;
    }
};

/**
 * Safely extracts a finite numeric 1RM from polymorphic user1RM entries
 * (supports raw numbers, numeric strings, and MHE state objects { e1rm, value, weight, max }).
 */
export const resolveNumeric1RM = (entry) => {
    if (entry === null || entry === undefined) return 0;
    if (typeof entry === 'number') return Number.isFinite(entry) && entry > 0 ? entry : 0;
    if (typeof entry === 'string') {
        const parsed = parseFloat(entry);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    if (typeof entry === 'object') {
        const candidate = entry.e1rm ?? entry.value ?? entry.weight ?? entry.max ?? 0;
        const parsed = Number(candidate);
        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
    }
    return 0;
};

/**
 * Computes rounded target load (nearest 2.5kg) from 1RM, reps, and RPE using Epley-RPE inverse.
 */
const calculateLoadFrom1RM = (userMax, reps, rpe) => {
    const validMax = resolveNumeric1RM(userMax);
    const r = Number(reps);
    const targetRpe = Number(rpe);
    if (!validMax || !Number.isFinite(r) || r <= 0 || !Number.isFinite(targetRpe) || targetRpe <= 0) {
        return undefined;
    }
    const rir = Math.max(0, 10 - targetRpe);
    const estimatedLoad = validMax / (1 + (r + rir) / 30);
    const rounded = Math.round(estimatedLoad / 2.5) * 2.5;
    return Number.isFinite(rounded) && rounded > 0 ? rounded : undefined;
};

/**
 * Converts a static V1 JSON program into the App's internal format with User Logic applied.
 */
export const adaptProgramToInternal = (programJson, startWeekIdx = 0, user1RM = null) => {
    if (!programJson || !Array.isArray(programJson.weeks) || programJson.weeks.length === 0) return {};

    const internalProgram = {};
    const weeksToLoad = programJson.weeks.slice(Math.max(0, Number(startWeekIdx) || 0));
    // Bundled plans may span longer cycles than AI Coach's seven-day weeks.
    // Bound the schedule before expanding gaps into rest days.
    const maxDays = 366;
    if (weeksToLoad.length > 52) return {};
    let generatedSets = 0;
    let cumulativeDayOffset = 0;

    for (const [weekIndex, weekData] of weeksToLoad.entries()) {
        let maxDayInWeek = 0;
        const days = Array.isArray(weekData?.days) ? weekData.days : [];

        if (days.length > maxDays) return {};
        for (const [dayIdx, day] of days.entries()) {
            const dayNumber = Number(day?.day_number ?? dayIdx + 1);
            const absoluteDayNum = cumulativeDayOffset + dayNumber;
            if (!Number.isInteger(dayNumber) || dayNumber < 1 ||
                absoluteDayNum > maxDays || internalProgram[absoluteDayNum]) return {};
            if (!Array.isArray(day?.exercises) || day.exercises.length > 32) return {};
            for (const ex of day.exercises) {
                if (typeof ex === 'string') {
                    generatedSets += 3;
                    continue;
                }
                if (!ex || typeof ex.name !== 'string') return {};
                const sets = Number(ex.sets ?? 1);
                if (!Number.isInteger(sets) || sets < 1 || sets > 50) return {};
                const reps = String(ex.reps ?? '10');
                const rpe = String(ex.rpe ?? '');
                if (reps.length > 1250 || rpe.length > 1250) return {};
                const repCount = reps.split(',').length;
                if (repCount > 50 || rpe.split(',').length > 50) return {};
                generatedSets += Math.max(sets, repCount);
            }
            if (generatedSets > 10000) return {};
            // Track max day number to correctly offset the next week
            if (dayNumber > maxDayInWeek) maxDayInWeek = dayNumber;

            // Hydrate exercises
            const hydratedExercises = (day?.exercises || []).map(ex => {
                if (!ex) return null;
                const exObj = typeof ex === 'string' ? { name: ex, sets: 3, reps: '10', rpe: '8' } : ex;

                const setsCount = Math.min(50, Math.max(1, parseInt(exObj.sets, 10) || 1));
                let finalReps = exObj.reps !== undefined && exObj.reps !== null ? String(exObj.reps) : "10";
                let finalRpe = exObj.rpe !== undefined && exObj.rpe !== null ? String(exObj.rpe) : "";

                if (setsCount > 1 && !finalReps.includes(',')) {
                    finalReps = Array(setsCount).fill(finalReps).join(',');
                }
                if (setsCount > 1 && finalRpe && !finalRpe.includes(',')) {
                    finalRpe = Array(setsCount).fill(finalRpe).join(',');
                }

                const repsArray = finalReps.split(',').map(s => {
                    const parsed = parseInt(s.trim(), 10);
                    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
                });

                const rpesArray = finalRpe
                    ? finalRpe.split(',').map(s => {
                        const parsed = parseFloat(s.trim());
                        return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
                    })
                    : [];

                const key = getLiftKey(exObj.name);
                const userMax = user1RM ? resolveNumeric1RM(user1RM[key] ?? user1RM[exObj.name]) : 0;

                const rawRestSec = Number(exObj.rest_sec ?? exObj.restSec ?? exObj.targetRest);
                const targetRestSec = Number.isFinite(rawRestSec) && rawRestSec >= 10 && rawRestSec <= 900
                    ? Math.round(rawRestSec)
                    : undefined;

                const setScheme = repsArray.map((r, i) => {
                    const setRpe = rpesArray[i] !== undefined ? rpesArray[i] : (rpesArray[rpesArray.length - 1] || 0);
                    const setWeight = (userMax > 0 && setRpe > 0 && r > 0)
                        ? calculateLoadFrom1RM(userMax, r, setRpe)
                        : (Number.isFinite(Number(exObj.weight)) && Number(exObj.weight) > 0 ? Number(exObj.weight) : undefined);

                    return {
                        reps: r,
                        rpe: setRpe,
                        weight: setWeight,
                        ...(targetRestSec !== undefined ? { targetRest: targetRestSec } : {}),
                        type: i === 0 && r === 1 && repsArray.length > 1 ? 'primer' : 'work'
                    };
                });

                // Primary target load prefers the first work set (or set 0 if all sets are singles)
                const primaryWorkSet = setScheme.find(s => s.type === 'work' && s.weight !== undefined) || setScheme[0];
                const calculatedWeight = primaryWorkSet?.weight;

                return {
                    name: exObj.name,
                    sets: repsArray.length || setsCount,
                    reps: finalReps,
                    rpe: finalRpe,
                    weight: calculatedWeight !== undefined ? String(calculatedWeight) : undefined,
                    group: exObj.group || 'systemic',
                    type: exObj.type || 'strength',
                    setScheme: setScheme,
                    defaultReps: repsArray[0] || 0,
                    targetRpe: rpesArray[0] || 0,
                    targetLoad: calculatedWeight,
                    ...(targetRestSec !== undefined ? { restSec: targetRestSec } : {}),
                    note: exObj.note
                };
            }).filter(Boolean);

            internalProgram[absoluteDayNum] = {
                name: day.name || `${weekData.name || 'Week ' + (weekIndex + 1)} - Day ${dayNumber}`,
                exercises: hydratedExercises
            };
        }

        // Ensure next week starts after the longest week duration (usually 7, but could be more)
        cumulativeDayOffset += Math.max(maxDayInWeek, 7);
    }

    // Fill gaps with explicit rest days
    const maxDay = Math.max(...Object.keys(internalProgram).map(Number).filter(Number.isFinite), 0);
    for (let i = 1; i <= maxDay; i++) {
        if (!internalProgram[i]) {
            internalProgram[i] = {
                name: "Rest Day",
                exercises: []
            };
        }
    }

    return internalProgram;
};
