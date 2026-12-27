import { GOALS, STRENGTH_TEMPLATES, STRENGTH_MENU, ENDURANCE_MENU } from './constants.js';
import { calculateExperienceScore } from './helpers.js';

export const generateRunningProgram = (goalDist, currentWeeklyVol, cs, allowUltra = false) => {
    return { program: {}, phase: "Legacy", focus: "Legacy", targetWeeklyVol: 0 };
};

export const generateHybridProgram = (
    goalDist,
    currentWeeklyVol,
    cs,
    strengthLevel = 'int',
    priorities = ['Strength', 'Endurance', 'Hypertrophy'],
    peakDate = null,
    allowUltra = false,
    lifts = null,
    runParams = null,
    bw = 75,
    endurancePhase = 'base'
) => {
    // Safety Checks
    const safeLifts = lifts && typeof lifts === 'object' ? lifts : {};
    const safeRunParams = runParams && typeof runParams === 'object' ? runParams : {};
    const safePriorities = Array.isArray(priorities) && priorities.filter(Boolean).length > 0
        ? priorities.filter(Boolean)
        : ['Strength', 'Endurance', 'Hypertrophy'];

    // 0. Inputs & Scoring
    let scores = { strengthScore: 0, runScore: 0 };
    const hasExplicitMetrics = Object.keys(safeLifts).length > 0 || Object.keys(safeRunParams).length > 0;

    if (hasExplicitMetrics) {
        scores = calculateExperienceScore(safeLifts, safeRunParams, bw);
    } else {
        // Fallback for legacy calls or missing lift/run objects
        const map = { 'untrained': 0, 'beg': 1, 'int': 2, 'adv': 3.5 };
        scores.strengthScore = map[strengthLevel] !== undefined ? map[strengthLevel] : 2;
        const vol = Number(currentWeeklyVol) || 0;
        scores.runScore = vol > 40 ? 3 : (vol > 20 ? 2 : 1);
    }

    const Ls = Number.isFinite(scores.strengthScore) ? scores.strengthScore : 0;
    const Le = Number.isFinite(scores.runScore) ? scores.runScore : 0;

    // 1. Capacity Budget (Base = 3.0, capped [3, 7])
    const C_base = 3.0;
    const C_total = Math.round(C_base + (Ls * 0.5) + (Le * 0.5));
    const capacitySlots = Math.min(7, Math.max(3, C_total));

    // 2. Allocation (The Budgeting)
    const activePriorities = safePriorities.slice(0, 3);

    let w1 = 1.0, w2 = 0.0, w3 = 0.0;
    if (activePriorities.length === 2) { w1 = 0.65; w2 = 0.35; }
    else if (activePriorities.length >= 3) { w1 = 0.50; w2 = 0.30; w3 = 0.20; }

    const P1 = activePriorities[0];
    const P2 = activePriorities[1];
    const P3 = activePriorities[2];

    let slots1 = Math.max(1, Math.round(capacitySlots * w1));
    let slots2 = P2 ? Math.max(1, Math.round(capacitySlots * w2)) : 0;
    let slots3 = P3 ? Math.max(1, capacitySlots - slots1 - slots2) : 0;

    // Adjust for rounding errors to guarantee exact sum === capacitySlots
    let currentSum = slots1 + slots2 + slots3;
    while (currentSum > capacitySlots) {
        if (slots1 > 1) slots1--;
        else if (slots2 > 1) slots2--;
        else if (slots3 > 1) slots3--;
        else break;
        currentSum = slots1 + slots2 + slots3;
    }
    if (currentSum < capacitySlots) {
        slots1 += (capacitySlots - currentSum);
    }

    // 3. Selection from Menus
    const getMenu = (goal) => {
        if (goal === GOALS.STRENGTH) return { type: 'strength', data: STRENGTH_MENU };
        if (goal === GOALS.HYPERTROPHY) return { type: 'strength', data: STRENGTH_MENU };
        if (goal === GOALS.ENDURANCE) {
            if (endurancePhase === 'tempo' || endurancePhase === 'intensity') {
                return { type: 'endurance', data: ENDURANCE_MENU };
            } else {
                return {
                    type: 'endurance',
                    data: ENDURANCE_MENU.filter(item => !item.id.includes('tempo') && !item.id.includes('threshold'))
                };
            }
        }
        return { type: 'none', data: [] };
    };

    const selectedSessions = [];
    const menuCursors = new Map();

    const pickSessions = (goal, count) => {
        const menuObj = getMenu(goal);
        const menuType = menuObj.type;
        const menu = menuObj.data;

        if (!menu || menu.length === 0 || count <= 0) return;

        const modality = safeRunParams?.modality || 'run';
        const modalityMap = {
            run: { suffix: 'Run', label: 'Run' },
            cycle: { suffix: 'Ride', label: 'Bike' },
            swim: { suffix: 'Swim', label: 'Swim' },
            multisport: { suffix: 'Session', label: 'Mixed' }
        };
        const config = modalityMap[modality] || modalityMap.run;

        const enduranceScale = goal === GOALS.ENDURANCE
            ? Math.max(0.33, Math.min(1.0, 0.33 + (Le * 0.22)))
            : 1.0;

        let cursor = menuCursors.get(menuType) || 0;

        for (let i = 0; i < count; i++) {
            const item = menu[cursor % menu.length];
            if (!item) {
                cursor++;
                continue;
            }
            const session = JSON.parse(JSON.stringify(item));
            session.sourceGoal = goal;

            if (goal === GOALS.ENDURANCE) {
                session.name = session.name.replace('Run', config.suffix);
                session.exercises = (session.exercises || []).map(ex => {
                    const scaled = {
                        ...ex,
                        name: (ex.name || '').replace('Run', config.suffix),
                        defaultReps: Math.max(1, Math.round((ex.defaultReps || 1) * enduranceScale)),
                    };
                    if (scaled.setScheme) {
                        scaled.setScheme = scaled.setScheme.map(s => ({
                            ...s,
                            reps: Math.max(1, Math.round((s.reps || 1) * enduranceScale)),
                            weight: s.weight ? Math.max(0.5, Math.round(s.weight * enduranceScale * 10) / 10) : s.weight,
                        }));
                    }
                    return scaled;
                });
            }

            selectedSessions.push(session);
            cursor++;
        }

        menuCursors.set(menuType, cursor);
    };

    if (P1) pickSessions(P1, slots1);
    if (P2) pickSessions(P2, slots2);
    if (P3) pickSessions(P3, slots3);

    // 4. Scheduling (Constraint Solving)
    const program = {};
    const days = [1, 2, 3, 4, 5, 6, 7];
    const occupied = new Set();

    const assign = (day, session) => {
        program[day] = {
            name: `Day ${day}: ${session.name}`,
            exercises: session.exercises || [],
            stress: session.stress || 0
        };
        occupied.add(day);
    };

    // Constraint 1: Long Run (Endurance) -> Day 7
    const longRunIdx = selectedSessions.findIndex(s => s.id === 'long_run');
    if (longRunIdx !== -1) {
        assign(7, selectedSessions[longRunIdx]);
        selectedSessions.splice(longRunIdx, 1);
    }

    // Constraint 2: Heavy Strength -> Spaced out
    selectedSessions.sort((a, b) => (b.stress || 0) - (a.stress || 0));

    const preferredStrengthDays = [1, 3, 5, 2, 6, 4];
    const preferredRunDays = [2, 4, 6, 1, 3, 5];

    selectedSessions.forEach(session => {
        let placed = false;
        const preference = (session.sourceGoal === GOALS.STRENGTH || session.sourceGoal === GOALS.HYPERTROPHY)
            ? preferredStrengthDays
            : preferredRunDays;

        for (const d of preference) {
            if (!occupied.has(d)) {
                assign(d, session);
                placed = true;
                break;
            }
        }

        if (!placed) {
            for (const d of days) {
                if (!occupied.has(d)) {
                    assign(d, session);
                    placed = true;
                    break;
                }
            }
        }
    });

    // Fill remaining days with Rest
    days.forEach(d => {
        if (!occupied.has(d)) {
            program[d] = { name: `Day ${d}: Rest`, exercises: [] };
        }
    });

    // 5. Phase & Focus
    const phase = endurancePhase === 'tempo' ? "Tempo & Threshold" : "Base Building";
    const focus = activePriorities[0] || "General";
    const safeWeeklyVol = Number(currentWeeklyVol) || 0;

    return { program, phase, focus, targetWeeklyVol: safeWeeklyVol * 1.1 };
};

export const generateRunProjections = (currentVol, goalDist, currentCS) => {
    const data = [];
    let simVol = Math.max(Number(currentVol) || 0, 5);
    let simCS = Number(currentCS) > 0 ? Number(currentCS) : 3.0;
    const targetDist = Number(goalDist) || 10;
    let requiredVol = targetDist > 50 ? 80 : targetDist;
    if (targetDist < 21) requiredVol = targetDist * 2.5;

    for (let w = 1; w <= 12; w++) {
        let phase = "Build";
        if (simVol >= requiredVol) phase = "Perform";

        if (phase === "Build") {
            simVol = simVol * 1.1;
        } else {
            simCS = simCS * 1.005;
        }

        if (simVol > 120) simVol = 120;

        data.push({
            week: `Wk ${w}`,
            volume: Math.round(simVol),
            longRunCap: Math.round(simVol * 0.5),
            pace: (1000 / simCS) / 60,
            phase: phase
        });
    }
    return data;
};
