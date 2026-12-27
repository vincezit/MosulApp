/**
 * Gamification Logic
 * Scientific games based on sports science principles
 */

import { getLiftFamily, getExerciseMetadata, calculateCurrent1RM, calculateCompetitiveBestSets, calculateEnduranceEffort, calculateRelativeEffort, getLiftKey, calculateCompetitive1RM, getScheduleDay, toLocalDateStr, isExerciseApproved } from './helpers.js';
import { XP_SOURCES, calculateLevel } from './XPUtils.js';
import { SCALAR_MATRIX, deriveMuscleVectorScalar } from './mhe/scalars.js';
import { calculateAchievementXP } from './achievementsData.js';
import { getCurrentLeagueTier } from './leagueSystem.js';

const IMPORTANT_EXERCISES = ['Squat', 'Bench Press', 'Deadlift', 'Overhead Press'];

/**
 * Calculate relative strength (1RM / Bodyweight)
 * @param {Object} user1RM - Map of exercise -> 1RM
 * @param {number} bodyweight - User bodyweight in kg
 * @returns {Object} Map of exercise -> { ratio, weight }
 */
export function calculateRelativeStrength(user1RM, bodyweight) {
    const bw = Number(bodyweight);
    if (!Number.isFinite(bw) || bw <= 0 || !user1RM || typeof user1RM !== 'object') return {};

    // First pass: collect all entries with their raw data
    const allEntries = {};
    for (const [key, val] of Object.entries(user1RM)) {
        let weight = 0;
        let actual = null;
        let reps = 1;

        if (typeof val === 'number' && Number.isFinite(val)) {
            weight = val;
            actual = { weight: val, reps: 1 };
        } else if (val && typeof val === 'object') {
            const rawE1rm = Number(val.e1rm);
            if (Number.isFinite(rawE1rm) && rawE1rm > 0) {
                weight = rawE1rm;
            } else if (Number.isFinite(Number(val.weight)) && Number(val.weight) > 0) {
                const w = Number(val.weight);
                const r = Number(val.reps) || 1;
                // Brzycki 1RM formula: w * (36 / (37 - r))
                weight = r > 1 ? Math.round(w * (36 / Math.max(1, 37 - r)) * 10) / 10 : w;
            } else {
                weight = 0;
            }
            actual = { weight: Number(val.weight) || 0, reps: Number(val.reps) || 1 };
            reps = Number(val.reps) || 1;
        }

        if (weight > 0) {
            allEntries[key] = {
                ratio: Math.round((weight / bw) * 100) / 100,
                weight: weight, // E1RM
                actual: actual,
                reps: reps
            };
        }
    }

    // Second pass: for each family, keep only the BEST variant (highest e1rm)
    const result = {};
    const bestByFamily = {};

    for (const [key, entry] of Object.entries(allEntries)) {
        const family = getLiftFamily(key);

        // Always store under the exact key (for non-family lookups)
        result[key] = entry;

        // Track best per family
        // NEW FIX: Only pool movements that are as hard or harder than the parent (scalar <= 1.0)
        // This mirrors the Lifetime stats tab logic Exactly.
        const config = SCALAR_MATRIX[key];
        if (!config || config.scalar <= 1.0) {
            if (!bestByFamily[family] || entry.weight > bestByFamily[family].weight) {
                bestByFamily[family] = { ...entry, sourceKey: key };
            }
        }
    }

    // Ensure each family's canonical key has the best value
    // e.g., if 'front_squat' has higher e1rm than 'squat', 
    // 'squat' (the canonical key users select) should reflect the family best
    const familyCanonical = {
        'squat': 'squat', 'bench': 'bench', 'deadlift': 'deadlift', 'ohp': 'ohp',
        'pull': 'pull'
    };

    for (const [family, bestEntry] of Object.entries(bestByFamily)) {
        const canonicalKey = familyCanonical[family] || family;
        // If canonical key doesn't exist or has a worse value, update it
        if (!result[canonicalKey] || bestEntry.weight > result[canonicalKey].weight) {
            result[canonicalKey] = bestEntry;
        }
    }

    return result;
}

/**
 * Calculate consistency metrics from logs
 * @param {Array} logs - Workout logs
 * @param {number} days - Lookback period (default 30)
 * @returns {Object} { adherence, streak, skippedDays }
 */
export function calculateConsistency(logs, days = 30, program = null, currentDay = null) {
    if (!Array.isArray(logs) || logs.length === 0) {
        return { adherence: 100, streak: 0, skippedDays: 0 };
    }

    const validLogs = logs.filter(l => l && Number.isFinite(Number(l.timestamp)) && Number(l.timestamp) > 0 && l.type !== 'jury_duty' && l.type !== 'versus_battle_win');
    if (validLogs.length === 0) {
        return { adherence: 100, streak: 0, skippedDays: 0 };
    }

    const now = new Date();

    // Map dates to logs for quick lookup
    // Convert timestamp to Local YYYY-MM-DD
    const toLocalDateKey = (ts) => {
        const d = new Date(Number(ts));
        if (isNaN(d.getTime())) return null;
        const offset = d.getTimezoneOffset() * 60000;
        return new Date(d.getTime() - offset).toISOString().split('T')[0];
    };

    const logMap = {};
    validLogs.forEach(l => {
        // Use Local Date to match user perception
        const d = toLocalDateKey(l.timestamp);
        if (!d) return;
        // If multiple logs, prioritized: workout > rest > skip
        if (!logMap[d] || (l.type !== 'skip' && logMap[d].type === 'skip')) {
            logMap[d] = l;
        }
    });

    let skippedCount = 0;
    let workoutCount = 0;
    let streak = 0;
    let streakBroken = false;

    // Determine First Log Date (User Start Date)
    // Identify earliest timestamp to avoid penalizing pre-user days
    const earliestLogTs = validLogs.reduce((min, l) => Math.min(min, Number(l.timestamp)), Date.now());
    // Use the ISO Date string of the earliest log as the start boundary
    const startDateStr = new Date(earliestLogTs).toISOString().split('T')[0];

    // Iterate backwards
    for (let i = 0; i < days; i++) {
        const d = new Date(now);
        // Subtract days from current time
        d.setDate(d.getDate() - i);

        // Convert lookup date to Local YYYY-MM-DD
        const offset = d.getTimezoneOffset() * 60000;
        const dateStr = new Date(d.getTime() - offset).toISOString().split('T')[0];

        // Safety: Don't count days before the user existed (String comparison works for ISO)
        if (dateStr < startDateStr) continue;

        const log = logMap[dateStr];

        if (!log) {
            // LOGIC: If missing, check if it was a scheduled rest day
            let isRealSkip = true;
            if (program && currentDay) {
                const cycleLength = Object.keys(program).filter(k => !k.startsWith('s')).length || 7;
                const progDay = Math.max(1, currentDay - i);
                const scheduleDay = getScheduleDay(progDay, cycleLength);
                const dayData = program[String(scheduleDay)];
                const isRest = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');
                if (isRest) isRealSkip = false;
            }

            if (isRealSkip) {
                skippedCount++;
                streakBroken = true;
            } else {
                // If it's a rest day, it doesn't break the streak and doesn't count as a skip
                if (!streakBroken) streak++;
            }
        } else if (log.type === 'skip') {
            skippedCount++;
            streakBroken = true;
        } else {
            // It's a workout or rest
            if (log.type !== 'rest') workoutCount++;

            if (!streakBroken) streak++;
        }
    }

    // Adjust 'Total Days' to be effectively observed days
    // If user is new (e.g. 5 days old), adherence should be X / 5, not X / 30.
    const observedDays = Math.min(days, Math.ceil((Date.now() - earliestLogTs) / (1000 * 60 * 60 * 24)) + 1);
    const effectiveDays = Math.max(1, observedDays);

    // Re-calculate adherence based on effective days logic or stick to strict 30?
    // User asked for "Wall of Shame" fix. If I skipped yesterday, I skipped. 
    // If I didn't exist 20 days ago, that's not a skip.
    // So the denominator should probably be 'effectiveDays' for fairness? 
    // OR keep denominator 30 but don't add to numerator (skips).
    // Let's keep strict 30 denominator for "Game" fairness? 
    // No, new users will have 5/30 adherence. That sucks.
    // Let's use effectiveDays for Adherence %.

    return {
        adherence: Math.round(((effectiveDays - skippedCount) / effectiveDays) * 100),
        streak,
        skippedDays: skippedCount
    };
}

/**
 * Calculate volume metrics (tonnage for strength, mileage for runs)
 * @param {Array} logs - Workout logs
 * @param {number} days - Lookback period (default 30)
 * @returns {Object} { tonnage, mileage }
 */
export function calculateVolume(logs, days = 30) {
    const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
    const recentLogs = logs.filter(l => l.timestamp >= cutoff);

    let tonnage = 0;
    const mileages = { run: 0, cycle: 0, swim: 0, row: 0, hike: 0 };

    for (const log of recentLogs) {
        if (['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(log.type) || log.isRun) {
            // Fallback: derive distance from distance or sets[0].distance/weight for legacy logs
            const dist = Number(log.distance || log.sets?.[0]?.distance || log.sets?.[0]?.weight || 0);
            const key = log.type === 'endurance' ? 'run' : (log.type || 'run');
            mileages[key] = (mileages[key] || 0) + dist;
        } else if (log.sets && Array.isArray(log.sets)) {
            for (const set of log.sets) {
                if (set.weight && set.reps) {
                    tonnage += set.weight * set.reps;
                }
            }
        }
    }

    return {
        tonnage: Math.round(tonnage),
        mileage: Math.round(mileages.run * 10) / 10, // Default to run for legacy UI
        mileages: Object.fromEntries(Object.entries(mileages).map(([k, v]) => [k, Math.round(v * 10) / 10]))
    };
}

/**
 * Calculate the Power Score for an individual set.
 * Equalizes sets across the 5 to 30 rep spectrum using the Wathan motor-unit capacity curve,
 * normalizes across movements via SCALAR_MATRIX, and handles custom bodyweight exercises.
 * 
 * @param {string} exerciseName - Exercise name
 * @param {Object} set - { reps, weight, rpe, type }
 * @param {number} bodyweight - User bodyweight in kg (default 75)
 * @param {string} logType - Log type from workout (e.g. 'strength', 'bodyweight')
 * @returns {number} Score for the set
 */
export function calculateSetPowerScore(exerciseName, set, bodyweight = 75, logType = 'strength') {
    if (!set) return 0;
    const reps = Number(set.reps) || 0;
    if (reps <= 0) return 0;

    const w = Number(set.weight) || 0;
    const bw = Number(bodyweight) > 0 ? Number(bodyweight) : 75;
    const nameLower = (exerciseName || '').toLowerCase().trim();

    // 1. Detect Bodyweight exercise & calculate effective load
    const meta = getExerciseMetadata(exerciseName);
    const isBw = logType === 'bodyweight' || set.type === 'bodyweight' || meta.category === 'bodyweight';

    let effectiveWeight = w;
    if (isBw) {
        let alphaBw = 0.65;
        // Keyword pattern matching
        if (/\b(pull|chin|dip|muscle[-_ ]?up|handstand)\b/i.test(nameLower)) {
            alphaBw = 0.90;
        } else if (/\b(push[-_ ]?up|press[-_ ]?up|inverted[-_ ]?row|aussie)\b/i.test(nameLower)) {
            alphaBw = 0.64;
        } else if (/\b(pistol|lunge|split[-_ ]?squat)\b/i.test(nameLower)) {
            alphaBw = 0.70;
        } else if (/\b(crunch|sit[-_ ]?up|leg[-_ ]?raise|plank|hollow)\b/i.test(nameLower)) {
            alphaBw = 0.35;
        } else if (meta.muscles) {
            // Footprint fallback for custom user-created exercises
            if (meta.muscles.lats || meta.muscles.biceps) alphaBw = 0.85;
            else if (meta.muscles.chest || meta.muscles.triceps || meta.muscles.front_delt) alphaBw = 0.64;
            else if (meta.muscles.quads || meta.muscles.glutes || meta.muscles.hamstrings) alphaBw = 0.70;
            else alphaBw = 0.65;
        }
        effectiveWeight = w + (bw * alphaBw);
    }

    if (effectiveWeight <= 0) return 0;

    // 2. Normalization via Biomechanical Scalar Matrix & Family Base
    const exKey = getLiftKey(exerciseName);
    const family = getLiftFamily(exKey);

    let globalBase = 1.0;
    if (family === 'squat') globalBase = 1.5;
    else if (family === 'deadlift') globalBase = 1.7;

    const scalarConfig = SCALAR_MATRIX[exKey];
    let scalar = scalarConfig?.scalar;
    if (!scalar || scalar <= 0) {
        if (isBw) {
            if (/\b(pull|chin)\b/i.test(nameLower)) scalar = 0.80;
            else if (/\b(dip)\b/i.test(nameLower)) scalar = 1.05;
            else if (/\b(push[-_ ]?up)\b/i.test(nameLower)) scalar = 1.00;
            else if (/\b(squat|lunge)\b/i.test(nameLower)) scalar = 0.60;
            else scalar = 0.70;
        } else {
            // Intelligent Biomechanical Derivation for unrecognized / custom exercises!
            scalar = deriveMuscleVectorScalar(meta.muscles, meta.cns ?? 0.5);
        }
    }

    // CLIPPING TOWARDS NON-ABUSEABLE BOUND UNTIL APPROVED:
    // If the movement is not yet approved (pending peer review or purely local),
    // clip its parameters so it cannot be abused for unfair leaderboard scoring:
    // 1. Clip scalar from below to 1.0 (prevents artificially multiplying weight via low isolation scalars)
    // 2. Clip per-set score ceiling to a safe non-abuseable bound (75 pts instead of 220 pts)
    const isApproved = isExerciseApproved(exerciseName);
    if (!isApproved) {
        scalar = Math.max(1.0, scalar);
    }

    const normWeight = effectiveWeight / (scalar * globalBase);

    // 3. Wathan 5–30 Rep Equivalence Curve:
    // %1RM(R) = (48.8 + 53.8 * exp(-0.075 * R)) / 100
    // Multiplier E(R) = 1 / %1RM(R)
    // Clamped at 30 reps to prevent junk endurance spam.
    const effectiveR = Math.min(30, Math.max(1, reps));
    const pct1RM = (48.8 + 53.8 * Math.exp(-0.075 * effectiveR)) / 100;
    const equivalenceMultiplier = 1 / pct1RM;

    const setScore = normWeight * equivalenceMultiplier;

    // 4. Anti-Abuse & Physiological Ceiling:
    // Approved exercises can reach up to biological human maximums (capped at 220 points).
    // Unapproved exercises are clipped to a non-abuseable bound (75 points) until verified by jury.
    const maxSetPoints = isApproved ? 220 : 75;
    return Math.round(Math.min(maxSetPoints, setScore));
}

/**
 * Calculate the total Power Score gained from completing an exercise session.
 * @param {string} exerciseName - Name of the exercise
 * @param {Array} sets - Completed sets [{ weight, reps, rpe, type }]
 * @param {number} bodyweight - User bodyweight in kg (default 75)
 * @param {string} logType - 'strength', 'bodyweight', 'run', etc.
 * @returns {number} Score earned for the exercise
 */
export function calculateExercisePowerScore(exerciseName, sets, bodyweight = 75, logType = 'strength') {
    if (!sets || !Array.isArray(sets) || sets.length === 0) return 0;
    const isEndurance = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(logType);
    if (isEndurance) {
        const totalDist = sets.reduce((sum, s) => sum + (Number(s.distance || s.weight) || 0), 0);
        let totalDur = sets.reduce((sum, s) => sum + (Number(s.duration || s.reps) || 0), 0);
        if (totalDur > 300) totalDur = totalDur / 60; // seconds to minutes
        return Math.max(15, Math.round(calculateEnduranceEffort(logType, totalDist, totalDur, false, 0)));
    }

    let total = 0;
    for (const set of sets) {
        if (set.type === 'warmup') continue;
        total += calculateSetPowerScore(exerciseName, set, bodyweight, logType);
    }
    return Math.max(5, Math.round(total));
}

/**
 * Calculate cumulative Power Score across workout logs.
 * @param {Array} logs - Workout logs
 * @param {string|number} days - 'month' (from 1st of current month) or number of days (default 'month')
 * @param {number} bodyweight - User bodyweight in kg (default 75)
 * @returns {number} Rounded total Power Score
 */
export function calculatePowerScore(logs, days = 'month', bodyweight = 75) {
    let cutoff;
    if (days === 'month') {
        const now = new Date();
        cutoff = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
    } else if (typeof days === 'number') {
        cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
    } else {
        const now = new Date();
        cutoff = new Date(now.getFullYear(), now.getMonth(), 1, 0, 0, 0, 0).getTime();
    }

    const recentLogs = logs.filter(l => l.timestamp >= cutoff);

    let totalScore = 0;
    for (const log of recentLogs) {
        if (log.type === 'rest' || log.type === 'skip' || log.type === 'jury_duty' || log.type === 'versus_battle_win' || log.type === 'raid_boss_victory') {
            continue;
        }
        const isEndurance = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(log.type) || !!log.isRun;
        if (isEndurance) {
            const dist = Number(log.distance || log.sets?.[0]?.distance || log.sets?.[0]?.weight || 0);
            let dur = Number(log.duration || log.sets?.[0]?.duration || log.sets?.[0]?.reps || 0);
            if (dur > 300) dur = dur / 60;
            totalScore += Math.max(15, Math.round(calculateEnduranceEffort(log.type || 'run', dist, dur, false, 0)));
            continue;
        }
        if (log.sets && Array.isArray(log.sets)) {
            const exName = log.exercise || log.name || '';
            for (const set of log.sets) {
                totalScore += calculateSetPowerScore(exName, set, bodyweight, log.type);
            }
        }
    }

    return Math.round(totalScore);
}

/**
 * Build leaderboard for a specific game
 * @param {Object} myStats - Current user stats
 * @param {Object} friendsStats - Map of pubkey -> stats
 * @param {string} game - Game type: 'equalizer', 'shame', 'consistency', 'volume'
 * @param {string} exercise - For equalizer, which exercise to compare
 * @param {string} sortBy - For equalizer: 'ratio' | 'weight'
 * @returns {Array} Sorted leaderboard entries
 */
export function buildLeaderboard(myStats = {}, friendsStats = {}, game, exercise = 'Squat', sortBy = 'ratio', subType = 'run', timeframe = 'month') {
    const safeMyStats = myStats || {};
    const safeFriendsStats = friendsStats || {};
    const entries = [];

    // Add self
    const myVal = getGameValue(safeMyStats, game, exercise, subType, timeframe);
    entries.push({
        name: 'You',
        pubkey: 'self',
        isMe: true,
        value: myVal,
        speciesIcon: safeMyStats.speciesIcon,
        rankName: safeMyStats.rankName,
        logoId: safeMyStats.logoId,
        prestigeColor: safeMyStats.prestigeColor
    });

    // Add friends
    for (const [pk, stats] of Object.entries(safeFriendsStats)) {
        if (!stats || typeof stats !== 'object') continue;
        let entryLogoId = stats.logoId;
        let entryColor = stats.prestigeColor;
        let entryBorder = stats.prestigeBorder;

        // Fallback for legacy events that didn't have the new prestige fields
        if (!entryLogoId && stats.xp !== undefined) {
            const reCalc = calculateLevel(stats.xp);
            entryLogoId = reCalc.logoId;
            entryColor = reCalc.prestigeColor;
            entryBorder = reCalc.prestigeBorder;
        }

        entries.push({
            name: stats.name || pk.slice(0, 8) + '...',
            pubkey: pk,
            isMe: false,
            value: getGameValue(stats, game, exercise, subType, timeframe),
            lastSeen: stats._updated_at || stats.updatedAt || stats.created_at,
            speciesIcon: stats.speciesIcon,
            rankName: stats.rankName,
            logoId: entryLogoId,
            prestigeColor: entryColor,
            prestigeBorder: entryBorder
        });
    }

    // Sort based on game type
    entries.sort((a, b) => {
        if (game === 'shame') {
            return (Number(b.value) || 0) - (Number(a.value) || 0); // Skipped days (Higher is "First" for wall of shame)
        } else if (game === 'equalizer') {
            // Handle object structure { ratio, weight }
            const valA = Number(a.value?.[sortBy]) || 0;
            const valB = Number(b.value?.[sortBy]) || 0;
            if (valB !== valA) {
                return valB - valA;
            }
            // Secondary tie-breaker:
            const secKey = sortBy === 'ratio' ? 'weight' : 'ratio';
            const secA = Number(a.value?.[secKey]) || 0;
            const secB = Number(b.value?.[secKey]) || 0;
            return secB - secA;
        } else {
            return (Number(b.value) || 0) - (Number(a.value) || 0);
        }
    });

    // Add rank
    return entries.map((e, i) => ({ ...e, rank: i + 1 }));
}

function getGameValue(stats, game, exercise, subType = 'run', timeframe = 'month') {
    if (!stats || typeof stats !== 'object') {
        return game === 'equalizer' ? { ratio: 0, weight: 0 } : 0;
    }
    const isMonthly = timeframe === 'month';
    const rawMonthData = stats.currentMonth || {};

    // FIX Issue 2: If friend's currentMonth is from a past month, treat all monthly values as 0.
    // This prevents stale data from persisting for friends who haven't synced yet.
    const currentMonthId = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
    const isCurrentMonth = rawMonthData.monthId === currentMonthId;
    const monthData = isCurrentMonth ? rawMonthData : {};

    switch (game) {
        case 'equalizer':
            // Relative strength is always "Best ever" (ratio)
            return stats.relativeStrength?.[exercise] || { ratio: 0, weight: 0 };
        case 'shame':
            return isMonthly ? (monthData.skips || 0) : (stats.skippedDays || 0);
        case 'consistency':
            return isMonthly ? (monthData.adherence ?? 100) : (stats.adherence || 0);
        case 'volume':
            if (timeframe === 'lifetime') {
                return stats.lifetimeVolume || 0;
            }
            return isMonthly ? (monthData.tonnage || 0) : (stats.tonnage || 0);
        case 'powerScore':
            if (timeframe === 'lifetime') {
                return stats.lifetimePowerScore || 0;
            }
            return isMonthly ? (monthData.powerScore || 0) : (stats.powerScore || 0);
        case 'mileage':
            if (isMonthly) {
                if (monthData.mileages && monthData.mileages[subType] !== undefined) {
                    return monthData.mileages[subType];
                }
                return subType === 'run' ? (monthData.mileage || 0) : 0;
            }
            // Priority: Specific Breakdown > Legacy Sum
            if (stats.mileages && stats.mileages[subType] !== undefined) {
                return stats.mileages[subType];
            }
            return subType === 'run' ? (stats.mileage || 0) : 0;
        case 'hardSets':
            return isMonthly ? (monthData.hardSets || 0) : (stats.hardSets || 0);
        case 'endurance':
            return isMonthly ? (monthData.endurancePts || 0) : (stats.endurancePts || 0);
        default:
            return 0;
    }
}


/**
 * Compile all stats for publishing
 */
export function compileStats(logs, user1RM, bodyweight, userName, lifetimeStats = null, program = null, currentDay = null, peakXP = 0) {
    // FIX: Calculate "True" Best Sets from logs OR use optimized lifetimeStats
    // Returns { key: { e1rm, weight, reps, date } }

    // DUAL-SYSTEM MAX TRACKING:
    // - lifetimeStats: Brzycki PRs from logged sets. Ratchet-only (only goes up). Used for competitive display.
    // - user1RM: EMA-smoothed training max. Adapts up AND down. Used for weight suggestions.
    // For the Equalizer / community stats, we want the ALL-TIME BEST (lifetimeStats),
    // falling back to user1RM only for exercises that have onboarding values but no logged history.
    let trueMaxes = {};

    // 1. Seed with lifetimeStats FIRST (the competitive all-time bests)
    if (lifetimeStats && Object.keys(lifetimeStats).length > 0) {
        for (const [k, v] of Object.entries(lifetimeStats)) {
            if (v && typeof v === 'object' && v.e1rm > 0) {
                trueMaxes[k] = { ...v };
            }
        }
    }

    // 2. Fill gaps with user1RM (onboarding maxes for exercises not yet logged)
    // FIX Issue 7: Re-derive using Brzycki instead of blindly copying Epley-derived values.
    if (user1RM) {
        for (const [k, v] of Object.entries(user1RM)) {
            if (!trueMaxes[k]) {
                const rawWeight = (typeof v === 'number') ? v : (v?.weight || v?.e1rm || 0);
                const rawReps = (typeof v === 'object') ? (v?.reps || 1) : 1;
                // Re-derive using Brzycki from the actual weight×reps
                const brz = calculateCompetitive1RM(rawWeight, rawReps);
                if (brz > 0) {
                    trueMaxes[k] = { e1rm: Math.round(brz * 10) / 10, weight: rawWeight, reps: rawReps };
                }
            }
        }
    }

    // 3. Absolute Fallback: if somehow empty, calculate from all logs
    if (Object.keys(trueMaxes).length === 0 && logs && logs.length > 0) {
        trueMaxes = calculateCompetitiveBestSets(logs, user1RM || {});
    }

    const relativeStrength = calculateRelativeStrength(trueMaxes, bodyweight);
    const consistency = calculateConsistency(logs, 30, program, currentDay);
    const volume = calculateVolume(logs, 30);

    // Calculate Calendar Month Stats
    const now = new Date();
    const currentMonthStats = calculateMonthlyStats(logs, now.getFullYear(), now.getMonth(), program, bodyweight);

    // Last Month
    const lastMonthDate = new Date();
    lastMonthDate.setDate(1); // Reset to 1st to avoid 31st -> Feb rollover bugs
    lastMonthDate.setMonth(lastMonthDate.getMonth() - 1);
    const lastMonthStats = calculateMonthlyStats(logs, lastMonthDate.getFullYear(), lastMonthDate.getMonth(), program, bodyweight);

    // Calculate League Points for Current Month
    const lpStats = calculateLeaguePoints(logs, now.getFullYear(), now.getMonth(), program);

    // Calculate Class & Mastery
    const classStats = determineUserClass({ user1RM: trueMaxes, bodyweight }, logs);

    // Calculate Total XP — FIX Issue 1: Apply high-water mark to prevent rank regression,
    // guarded against impossible ghost/zombie XP carryover from prior imported accounts.
    const logCount = Array.isArray(logs) ? logs.length : 0;
    let totalXP = calculateTotalXP(logs || [], trueMaxes);
    let sanitizedPeakXP = Number(peakXP) || 0;

    if (logCount === 0) {
        totalXP = 0;
        sanitizedPeakXP = 0;
    } else if (sanitizedPeakXP > 0) {
        const maxPlausiblePeakXP = Math.max(totalXP * 1.5 + 3000, logCount * 2000 + 1000);
        if (sanitizedPeakXP > maxPlausiblePeakXP) {
            sanitizedPeakXP = totalXP;
        }
        totalXP = Math.max(totalXP, sanitizedPeakXP);
    }
    const levelInfo = calculateLevel(totalXP);

    // Calculate Hard Sets (Last 30 Days) for Leaderboard
    const hardSets = calculateQualityHardSets(logs, 30);
    // Endurance Points (Last 30 Days) derived from Class Stats
    const endurancePts = classStats.endurancePts;

    // Calculate Lifetime Volume & Power Score
    const lifetimeVol = calculateVolume(logs, 99999); // Lookback "all time"
    const powerScoreMonth = currentMonthStats.powerScore; // 1st of month (League standard)
    const powerScore30 = calculatePowerScore(logs, 30, bodyweight);
    const lifetimePower = calculatePowerScore(logs, 99999, bodyweight);

    // Track User Join Date (Earliest log ever)
    const earliestLogTs = logs.reduce((min, l) => Math.min(min, l.timestamp), Date.now());

    return {
        name: userName,
        earliestLogTs,
        user1RM: trueMaxes,
        bodyweight,
        relativeStrength,
        ...consistency,
        ...volume,
        powerScore: powerScoreMonth, // 1st of month for leagues/rankings
        monthlyPowerScore: powerScoreMonth,
        powerScore30: powerScore30,
        lifetimePowerScore: lifetimePower,
        lifetimeVolume: lifetimeVol.tonnage,
        lp: lpStats.lp,
        classInfo: classStats,
        xp: totalXP,
        peakXP: totalXP, // FIX Issue 1: Persist high-water mark
        level: levelInfo.level,
        levelProgress: levelInfo.progressPercent,
        currentLevelXP: levelInfo.currentLevelXP,
        nextLevelXP: levelInfo.nextLevelXP,
        // Evolutionary Data
        realm: levelInfo.realm,
        species: levelInfo.species,
        speciesIcon: levelInfo.speciesIcon,
        rankName: levelInfo.rankName,
        fullTitle: levelInfo.fullTitle,
        logoId: levelInfo.logoId,
        prestigeTier: levelInfo.prestigeTier,
        prestigeName: levelInfo.prestigeName,
        leagueTier: getCurrentLeagueTier(),
        prestigeColor: levelInfo.prestigeColor,
        prestigeBorder: levelInfo.prestigeBorder,
        hardSets: currentMonthStats.hardSets, // 1st of month
        hardSets30: hardSets,
        endurancePts: currentMonthStats.endurancePts, // 1st of month
        raidDamage: Math.round((currentMonthStats.hardSets * 10) + currentMonthStats.endurancePts),
        currentMonth: currentMonthStats,
        lastMonth: lastMonthStats,
        updatedAt: Date.now()
    };
}


/**
 * Calculate total lifetime XP from logs
 */
export function calculateTotalXP(logs, initialMaxes = {}) {
    let totalXP = 0;

    // Track Personal Records State
    const maxLifts = {}; // { 'Squat': 100, ... }

    // Seed with onboarding/lifetime maxes so that the first ever app log can be a PR!
    // CRITICAL: Only seed with "baseline" maxes (date 0) to allow logs to trigger PRs correctly.
    if (initialMaxes) {
        for (const [k, v] of Object.entries(initialMaxes)) {
            const e1rm = (typeof v === 'object') ? (v.e1rm || v.weight || 0) : v;
            const date = (typeof v === 'object') ? (v.date || 0) : 0;
            if (e1rm > 0 && date === 0) maxLifts[k] = e1rm;
        }
    }

    const maxDistanceByType = {}; // { 'run': 10, 'cycle': 50 }
    const bestPaceByType = {};    // { 'run': 5.5, ... } 

    // 0. Sort Logs Chronologically (Oldest First) to replay history
    const sortedLogs = [...logs].sort((a, b) => a.timestamp - b.timestamp);

    // 1. Process Logs
    const weeksWithLogs = new Set();

    const sessions = new Set();
    const juryProposalsAwarded = new Set();
    const raidVictoriesAwarded = new Set();
    const versusWinsAwarded = new Set();

    const getIsoWeekId = (ts) => {
        const d = new Date(ts);
        const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
        const dayNum = utc.getUTCDay() || 7;
        utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
        const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
        const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
        return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
    };

    // Session-over-session progression tracking (per exercise)
    const prevSessionBest = {};  // { exKey: e1rm from previous session }
    const currSessionBest = {};  // { exKey: running best e1rm this session }
    const currSessionKey = {};   // { exKey: current sessionId }

    sortedLogs.forEach(l => {
        // Community Exercise Jury Duty XP (isolated from workout sessions & weekly streaks)
        if (l.type === 'jury_duty') {
            const propKey = l.proposalId ? String(l.proposalId) : `ts_${l.timestamp}`;
            if (!juryProposalsAwarded.has(propKey)) {
                juryProposalsAwarded.add(propKey);
                totalXP += Math.min(100, Math.max(0, Number(l.xp) || XP_SOURCES.JURY_DUTY));
            }
            return;
        }

        // A. Streaks Tracking (ISO week YYYY-Www avoids cross-month collisions)
        const weekId = getIsoWeekId(l.timestamp);
        weeksWithLogs.add(weekId);

        // B. Base XP (Workout On Schedule) - ONCE per session (rest days capped to at most 1 per calendar day)
        if (l.type !== 'skip' && l.type !== 'raid_boss_victory' && l.type !== 'versus_battle_win') {
            if (l.type === 'rest') {
                const restDateKey = `rest_${toLocalDateStr(l.timestamp)}`;
                if (!sessions.has(restDateKey)) {
                    sessions.add(restDateKey);
                    totalXP += XP_SOURCES.WORKOUT_OS;
                }
            } else {
                const sessionKey = l.sessionId || String(l.day);
                if (!sessions.has(sessionKey)) {
                    sessions.add(sessionKey);
                    totalXP += XP_SOURCES.WORKOUT_OS;
                }
            }
        }

        // Special rewards (deduplicated per victory/week)
        if (l.type === 'raid_boss_victory') {
            const vKey = l.victoryId ? String(l.victoryId) : `raid_${new Date(l.timestamp).getFullYear()}_${new Date(l.timestamp).getMonth()}`;
            if (!raidVictoriesAwarded.has(vKey)) {
                raidVictoriesAwarded.add(vKey);
                totalXP += Math.min(5000, Math.max(0, Number(l.xp) || XP_SOURCES.RAID_BOSS));
            }
        }
        if (l.type === 'versus_battle_win') {
            const wKey = l.weekId ? String(l.weekId) : weekId;
            if (!versusWinsAwarded.has(wKey)) {
                versusWinsAwarded.add(wKey);
                totalXP += Math.min(500, Math.max(0, Number(l.xp) || XP_SOURCES.VERSUS_BATTLE_WIN));
            }
        }

        // C. Strength Logic
        if (l.type !== 'run' && l.type !== 'cycle' && l.type !== 'swim' && l.sets && Array.isArray(l.sets)) {
            const exKey = getLiftKey(l.exercise);
            const exFamily = getLiftFamily(exKey);
            const isMainLiftVariant = ['squat', 'bench', 'deadlift', 'ohp'].includes(exFamily);
            const sessionKey = l.sessionId || String(l.day);
            const progAwardKey = `prog_${sessionKey}_${exKey}`;

            l.sets.forEach(s => {
                // Hard Sets
                if (s.rpe >= 7) {
                    totalXP += XP_SOURCES.HARD_SET;
                }

                // PR & Progression Tracking
                if (isMainLiftVariant) {
                    const weight = parseFloat(s.weight || 0);
                    const reps = parseFloat(s.reps || 0);

                    if (weight > 0 && reps > 0) {
                        const e1rm = calculateCompetitive1RM(weight, reps);

                        // --- Session-over-Session Progression ---
                        // Detect session boundary for this exercise
                        if (!currSessionKey[exKey]) {
                            currSessionKey[exKey] = sessionKey;
                            currSessionBest[exKey] = e1rm;
                        } else if (currSessionKey[exKey] !== sessionKey) {
                            // New session for this exercise — rotate
                            prevSessionBest[exKey] = currSessionBest[exKey];
                            currSessionKey[exKey] = sessionKey;
                            currSessionBest[exKey] = e1rm;
                        } else {
                            // Same session — update running best
                            currSessionBest[exKey] = Math.max(currSessionBest[exKey] || 0, e1rm);
                        }

                        // Award STRENGTH_PROGRESSION if this session beats the previous session (once per session per exercise)
                        if (prevSessionBest[exKey] > 0 && currSessionBest[exKey] > prevSessionBest[exKey] && !sessions.has(progAwardKey)) {
                            totalXP += XP_SOURCES.STRENGTH_PROGRESSION;
                            sessions.add(progAwardKey);
                        }

                        // --- All-Time NEW_PR (keep existing logic) ---
                        const currentMax = maxLifts[exKey] || 0;
                        if (e1rm > currentMax) {
                            if (currentMax > 0 && e1rm > currentMax * 1.025 && !sessions.has(`pr_${sessionKey}_${exKey}`)) {
                                totalXP += XP_SOURCES.NEW_PR;
                                sessions.add(`pr_${sessionKey}_${exKey}`);
                            }
                            maxLifts[exKey] = e1rm;
                        }
                    }
                }
            });
        }

        // D. Endurance Logic
        const enduranceTypes = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];
        if (enduranceTypes.includes(l.type) || l.isRun) {
            // Fallback: derive from sets[0] for legacy logs missing top-level fields
            let dist = Number(l.distance || 0);
            let dur = Number(l.duration || 0);
            if (!dist && l.sets?.[0]) {
                dist = Number(l.sets[0].distance || l.sets[0].weight || 0);
            }
            if (!dur && l.sets?.[0]) {
                dur = Number(l.sets[0].duration || l.sets[0].reps || 0);
            }
            if (dur > 300) dur = dur / 60; // normalize seconds to minutes

            if (!dur && dist) {
                if (l.type === 'run') dur = dist * 6;
                else if (l.type === 'cycle') dur = dist * 3;
                else if (l.type === 'swim') dur = dist * 20;
                else dur = dist * 12;
            }

            const rpe = l.rpe || l.sets?.[0]?.rpe || 5;
            const name = l.name || l.exercise;
            const meta = getExerciseMetadata(name);
            const effort = calculateRelativeEffort(dur, rpe, l.isStationary, l.incline, meta.effortFactor);
            totalXP += (effort * XP_SOURCES.ENDURANCE_EFFORT);

            // Endurance PR Tracking (Per Activity Type)
            if (dist > 0) {
                // Initialize trackers if needed
                if (!l.type_maxDist) l.type_maxDist = {};
                if (!l.type_bestPace) l.type_bestPace = {};

                // 1. Longest Distance for this type
                const currentMaxDist = maxDistanceByType[l.type] || 0;
                if (dist > currentMaxDist) {
                    maxDistanceByType[l.type] = dist;
                    totalXP += XP_SOURCES.NEW_LONGEST_RUN; // Use generic source point
                }

                // 2. Pace Record (Only for significant distances)
                const minThreshold = l.type === 'swim' ? 0.1 : 1.0;
                if (dist >= minThreshold) {
                    let pace = l.pace;
                    if (!pace && dur) pace = dur / dist;

                    const currentBestPace = bestPaceByType[l.type] || 999;
                    if (pace && pace > 0 && pace < currentBestPace) {
                        bestPaceByType[l.type] = pace;
                        totalXP += XP_SOURCES.NEW_MILE_RECORD; // Use generic source point
                    }
                }
            }
        }
    });

    // 2. Streaks Bonus
    totalXP += (weeksWithLogs.size * XP_SOURCES.STREAK_KEPT);

    // 3. Achievement Bonus XP (excluding non-workout XP events)
    const workoutLogsForAchievements = sortedLogs.filter(l => l.type !== 'jury_duty' && l.type !== 'versus_battle_win');
    totalXP += calculateAchievementXP(workoutLogsForAchievements, { user1RM: initialMaxes });

    return Math.round(totalXP);
}

function calculateMonthlyStats(logs, year, month, program = null, bodyweight = 75) {
    // Determine First Log Date (User Start Date)
    const earliestLogTs = logs.reduce((min, l) => Math.min(min, l.timestamp), Date.now());
    const startOfUserJourney = new Date(earliestLogTs);
    startOfUserJourney.setHours(0, 0, 0, 0);

    // Filter logs for this specific Year/Month (excluding non-workout XP reward events)
    const monthLogs = logs.filter(l => {
        if (!l || l.type === 'jury_duty' || l.type === 'versus_battle_win') return false;
        const d = new Date(l.timestamp);
        return d.getFullYear() === year && d.getMonth() === month;
    });

    let tonnage = 0;
    let powerScore = 0;
    const mileages = { run: 0, cycle: 0, swim: 0, row: 0, hike: 0 };
    let skips = 0;
    let workouts = 0;
    let hardSets = 0;
    let endurancePts = 0;

    // First, process volumes from actual logs
    monthLogs.forEach(l => {
        if (['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(l.type) || l.isRun) {
            // Fallback: derive distance from sets[0].distance or sets[0].weight for legacy logs
            const dist = Number(l.distance || l.sets?.[0]?.distance || l.sets?.[0]?.weight || 0);
            let dur = Number(l.duration || l.sets?.[0]?.duration || l.sets?.[0]?.reps || 0);
            if (dur > 300) dur = dur / 60;
            const modKey = l.type === 'endurance' ? 'run' : (l.type || 'run');
            mileages[modKey] = (mileages[modKey] || 0) + dist;

            // Endurance Points calculation (Match determineUserClass logic)
            const pts = calculateEnduranceEffort(l.type || 'run', dist, dur, false, 0);
            endurancePts += pts;
            powerScore += Math.max(15, Math.round(pts));
        } else if (l.type !== 'rest' && l.type !== 'skip') {
            const exName = l.exercise || l.name || '';
            if (l.sets) {
                l.sets.forEach(s => {
                    tonnage += (s.weight || 0) * (s.reps || 0);
                    powerScore += calculateSetPowerScore(exName, s, bodyweight, l.type);
                    if (s.rpe >= 7) hardSets++;
                });
            }
        } else if (l.type === 'raid_boss_victory') {
            workouts++; // Victory counts as engagement
        }
    });

    // Detect if Raid Boss was defeated this month
    const raidVictory = monthLogs.some(l => l.type === 'raid_boss_victory');

    // Second, calculate SKIPS (Explicit + Missing)
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const logMap = {};
    monthLogs.forEach(l => {
        const d = new Date(l.timestamp).getDate(); // 1-31
        if (!logMap[d] || (l.type !== 'skip' && logMap[d].type === 'skip')) {
            logMap[d] = l;
        }
    });

    for (let d = 1; d <= daysInMonth; d++) {
        const currentCheck = new Date(year, month, d);
        if (currentCheck < startOfUserJourney || currentCheck > new Date()) continue;

        const log = logMap[d];
        if (!log || log.type === 'skip') {
            let isRealSkip = true;
            if (!log && program) {
                // Check if this date was a scheduled rest day
                // We need to map 'Date' to 'Program Day'. 
                // This is tricky because program days are relative to start.
                // But we can approximate if we assume the user follows a cycle.
                // Actually, the app has 'currentDay' and 'trueDay'.

                // If we don't have the starting day, we can't be 100% sure.
                // However, many users use a 7-day week.
                const cycleLength = Object.keys(program).filter(k => !k.startsWith('s')).length || 7;
                const dayOfWeek = currentCheck.getDay(); // 0-6 (Sun-Sat)
                // Normalize to 1-7 (Mon-Sun preferred by many lifters, but JS is Sun=0)
                const schedDay = dayOfWeek === 0 ? 7 : dayOfWeek;
                const dayData = program[String(schedDay)];
                const isRest = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');
                if (isRest) isRealSkip = false;
            }

            if (isRealSkip) skips++;
        } else if (log.type !== 'rest' && log.type !== 'raid_boss_victory') workouts++;
    }

    const totalDays = workouts + skips;
    const adherence = totalDays > 0 ? Math.round((workouts / totalDays) * 100) : 100;

    return {
        monthId: `${year}-${String(month + 1).padStart(2, '0')}`,
        tonnage: Math.round(tonnage),
        powerScore: Math.round(powerScore),
        mileage: Math.round(mileages.run * 10) / 10,
        mileages: Object.fromEntries(Object.entries(mileages).map(([k, v]) => [k, Math.round(v * 10) / 10])),
        skips,
        workouts,
        hardSets,
        endurancePts: Math.round(endurancePts),
        adherence,
        raidVictory
    };
}

/**
 * Calculate DOTS Score (Modern Powerlifting Formula)
 * @param {number} totalWeight - Total of Best Squat + Bench + Deadlift (kg)
 * @param {number} bodyWeight - Bodyweight (kg)
 * @param {boolean} isFemale - Default false
 */
export function calculateDOTS(totalWeight, bodyWeight, isFemale = false) {
    if (!bodyWeight || bodyWeight <= 0) return 0;

    // DOTS Coefficients
    const MaleCoeffs = [-307.75076, 24.0900756, -0.1918759221, 0.0007391293, -0.000001093];
    const FemaleCoeffs = [-57.96288, 13.61536, -0.10673438, 0.000330676, -0.000000328];

    const c = isFemale ? FemaleCoeffs : MaleCoeffs;
    const bw = bodyWeight;

    const denominator = c[0] + c[1] * bw + c[2] * Math.pow(bw, 2) + c[3] * Math.pow(bw, 3) + c[4] * Math.pow(bw, 4);

    if (denominator === 0) return 0;

    const score = (totalWeight * 500) / denominator;
    return Math.round(score * 100) / 100; // 2 decimals
}

/**
 * Calculate Quality Hard Sets (QHS) from logs
 * Returns count of sets with RPE >= 7
 */
export function calculateQualityHardSets(logs, days = 30) {
    const cutoff = Date.now() - (days * 24 * 60 * 60 * 1000);
    const recentLogs = logs.filter(l => l.timestamp >= cutoff);

    let hardSets = 0;

    for (const log of recentLogs) {
        if (!log.sets || !Array.isArray(log.sets)) continue;

        for (const set of log.sets) {
            // Check for valid RPE
            if (set.rpe && set.rpe >= 7) {
                hardSets++;
            }
        }
    }
    return hardSets;
}

/**
 * Calculate League Points (The Undefeated)
 */
export function calculateLeaguePoints(logs, year = new Date().getFullYear(), month = new Date().getMonth(), program = null) {
    const STARTING_LP = 100;
    const SKIP_PENALTY = 5;

    // Use calculateMonthlyStats logic to get accurate skip count inclusive of missing logs
    // But we need daily breakdown for consecutive logic, so we need to iterate days again

    // 1. Map logs to days
    const monthLogs = logs.filter(l => {
        if (!l || l.type === 'jury_duty' || l.type === 'versus_battle_win') return false;
        const d = new Date(l.timestamp);
        return d.getFullYear() === year && d.getMonth() === month;
    });

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const logMap = {};
    monthLogs.forEach(l => {
        const d = new Date(l.timestamp).getDate();
        if (!logMap[d] || (l.type !== 'skip' && logMap[d].type === 'skip')) {
            logMap[d] = l;
        }
    });

    let currentLP = STARTING_LP;
    let consecutiveSkips = 0;
    let totalSkips = 0;

    const today = new Date();
    // Only check up to today if current month, else whole month
    const checkUntil = (today.getFullYear() === year && today.getMonth() === month) ? today.getDate() : daysInMonth;

    // Determine start date (don't penalize days before user existed)
    const earliestLogTs = logs.reduce((min, l) => Math.min(min, l.timestamp), Date.now());
    const startDate = new Date(earliestLogTs);

    for (let d = 1; d <= checkUntil; d++) {
        const dateToCheck = new Date(year, month, d);

        // Skip days before user started
        if (dateToCheck < startDate) continue;
        // Skip today if it hasn't ended? No, strict mode: check implies day fits.
        // Actually for real-time, we usually exclude "Today" from missing check until tomorrow.
        const isToday = (dateToCheck.toDateString() === today.toDateString());

        const log = logMap[d];
        let isSkip = false;

        if (!log) {
            // Missing log
            if (isToday) isSkip = false; // Give them time to log today
            else {
                // Check program
                let isRest = false;
                if (program) {
                    const cycleLength = Object.keys(program).filter(k => !k.startsWith('s')).length || 7;
                    const dayOfWeek = dateToCheck.getDay();
                    const schedDay = dayOfWeek === 0 ? 7 : dayOfWeek;
                    const dayData = program[String(schedDay)];
                    isRest = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');
                }
                isSkip = !isRest;
            }
        } else if (log.type === 'skip') {
            isSkip = true;
        }

        if (isSkip) {
            consecutiveSkips++;
            totalSkips++;
            // Penalty: 5 * (2^(n-1))
            const penalty = SKIP_PENALTY * Math.pow(2, consecutiveSkips - 1);
            currentLP -= penalty;
        } else {
            // Reset consecutive on workout. What about rest?
            // Usually rest preserves the streak or breaks it?
            // "Iron Consistency" implies Skip-Rest-Skip is not consecutive skip.
            // So Rest resets the "Consecutive Skip Counter".
            if (log && log.type !== 'skip') {
                consecutiveSkips = 0;
            }
        }
    }

    if (currentLP < 0) currentLP = 0;

    let status = 'safe';
    if (currentLP === 0) status = 'eliminated';
    else if (currentLP < 50) status = 'risk';

    return {
        lp: currentLP,
        status,
        skips: totalSkips
    };
}


/**
 * Determine User Class and Tier
 */
export function determineUserClass(stats, logs = []) {
    const weight = stats.bodyweight || 75;

    // 1. Titan Score (DOTS)
    // 1. Titan Score (DOTS)
    let totalLb = 0;
    let bestLift = null;
    let bestLiftRatio = 0;

    // Aggregate Best Lifts by Family
    const bestByFamily = { squat: 0, bench: 0, deadlift: 0 };

    if (stats.user1RM) {
        Object.entries(stats.user1RM).forEach(([key, entry]) => {
            const family = getLiftFamily(key);
            if (bestByFamily[family] === undefined) return;

            // Only pool movements that are as hard or harder than the parent (scalar <= 1.0)
            const config = SCALAR_MATRIX[key];
            if (config && config.scalar > 1.0) return;

            const w = (entry && typeof entry === 'object') ? parseFloat(entry.e1rm || entry.weight) : parseFloat(entry);
            if (w > bestByFamily[family]) bestByFamily[family] = w;
        });
    }

    // Sum the bests
    ['squat', 'bench', 'deadlift'].forEach(fam => {
        const w = bestByFamily[fam];
        if (w > 0) {
            totalLb += (w * 2.20462);
            const ratio = w / weight;
            if (ratio > bestLiftRatio) {
                bestLiftRatio = ratio;
                bestLift = fam.charAt(0).toUpperCase() + fam.slice(1); // Capitalize for display
            }
        }
    });

    const totalKg = totalLb / 2.20462;
    const dotsScore = calculateDOTS(totalKg, weight, true);

    // 2. Ranger Score (Endurance Relative Effort / 30 Days)
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 30);

    let endurancePoints = 0;
    const logList = Array.isArray(logs) ? logs : [];
    logList.forEach(l => {
        if (l.timestamp >= cutoff.getTime() && (['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(l.type) || l.isRun)) {
            // Fallback: derive from sets[0] for legacy logs
            let dist = Number(l.distance || 0);
            let dur = Number(l.duration || 0);
            if (!dist && l.sets?.[0]) {
                dist = Number(l.sets[0].distance || l.sets[0].weight || 0);
            }
            if (!dur && l.sets?.[0]) {
                dur = Number(l.sets[0].duration || l.sets[0].reps || 0);
            }
            if (dur > 300) dur = dur / 60; // normalize seconds to minutes

            if (!dur && dist) {
                if (l.type === 'run') dur = dist * 6; // 6min/km
                else if (l.type === 'cycle') dur = dist * 3;
                else if (l.type === 'swim') dur = dist * 20;
                else dur = dist * 10;
            }
            const rpe = l.rpe || l.sets?.[0]?.rpe || 5;
            const name = l.name || l.exercise;
            const meta = getExerciseMetadata(name);
            endurancePoints += calculateRelativeEffort(dur, rpe, l.isStationary, l.incline, meta.effortFactor);
        }
    });

    // 3. Classify
    const titanTiers = [0, 200, 300, 400];
    const rangerTiers = [0, 600, 1200, 3000];
    const tierNames = ['Novice', 'Intermediate', 'Advanced', 'Elite'];

    const getTierIndex = (score, thresholds) => {
        if (score >= thresholds[3]) return 3;
        if (score >= thresholds[2]) return 2;
        if (score >= thresholds[1]) return 1;
        return 0;
    };

    const titanTierIdx = getTierIndex(dotsScore, titanTiers);
    const rangerTierIdx = getTierIndex(endurancePoints, rangerTiers);

    let primaryClass = 'Titan';
    let primaryTier = tierNames[titanTierIdx];
    let score = Math.round(dotsScore);

    if (rangerTierIdx > titanTierIdx) {
        primaryClass = 'Ranger';
        primaryTier = tierNames[rangerTierIdx];
        score = Math.round(endurancePoints);
    }

    return {
        className: primaryClass,
        tier: primaryTier,
        specialist: bestLift || 'Generalist',
        score: score,
        dots: Math.round(dotsScore),
        endurancePts: Math.round(endurancePoints)
    };
}

/**
 * Execute the Animation Lab 2-phase log-exercise score sequence:
 *   Phase 1 (0..360ms): reveal `+score PTS EARNED!` in-place inside the expanded card button.
 *   Phase 2 (360ms+): collapse optimistically, launch ScoreFlightPortal, and defer commit until
 *                     landing (`onComplete`) or safety fallback (`1500ms`) to avoid main-thread jank.
 */
export function launchScoreFlightSequence({
    score,
    exerciseName,
    saveButtonEl,
    onExerciseScoreEarned,
    onCollapse,
    setScoreReveal,
    setIsSaving,
    commitFn,
    refs,
}) {
    if (!onExerciseScoreEarned || score <= 0) {
        onCollapse();
        setScoreReveal(null);
        commitFn();
        return;
    }

    const rect = saveButtonEl?.getBoundingClientRect();
    const startRect = rect ? {
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height
    } : null;

    if (!startRect) {
        onCollapse();
        setScoreReveal(null);
        commitFn();
        return;
    }

    const runDeferredCommit = () => {
        if (refs.fallbackCommitTimerRef.current) {
            clearTimeout(refs.fallbackCommitTimerRef.current);
            refs.fallbackCommitTimerRef.current = null;
        }
        if (refs.pendingCommitRef.current) {
            const fn = refs.pendingCommitRef.current;
            refs.pendingCommitRef.current = null;
            fn();
        }
    };

    // Register commit closure immediately so any unmount/flush during Phase 1/2 preserves logged sets
    refs.pendingCommitRef.current = commitFn;
    setScoreReveal(score);

    if (refs.phase1TimerRef.current) clearTimeout(refs.phase1TimerRef.current);
    refs.phase1TimerRef.current = setTimeout(() => {
        refs.phase1TimerRef.current = null;
        if (!refs.pendingCommitRef.current) return;

        onCollapse();
        setScoreReveal(null);
        setIsSaving(false);

        onExerciseScoreEarned({
            score,
            startRect,
            exerciseName,
            onComplete: runDeferredCommit
        });

        if (refs.fallbackCommitTimerRef.current) clearTimeout(refs.fallbackCommitTimerRef.current);
        refs.fallbackCommitTimerRef.current = setTimeout(runDeferredCommit, 1500);
    }, 360);
}

/** Cancel pending Phase 1/2 flight timers and immediately flush any uncommitted log closure. */
export function flushScoreFlightSequence(refs) {
    if (refs.phase1TimerRef.current) {
        clearTimeout(refs.phase1TimerRef.current);
        refs.phase1TimerRef.current = null;
    }
    if (refs.fallbackCommitTimerRef.current) {
        clearTimeout(refs.fallbackCommitTimerRef.current);
        refs.fallbackCommitTimerRef.current = null;
    }
    if (refs.pendingCommitRef.current) {
        const fn = refs.pendingCommitRef.current;
        refs.pendingCommitRef.current = null;
        fn();
    }
}
