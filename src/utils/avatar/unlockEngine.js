/**
 * unlockEngine.js
 * Aggregates muscle group session volume from workout logs and evaluates
 * unlock status & progress for all items in the avatar catalog.
 */

import { ITEM_CATALOG } from './avatarConstants.js';
import { LOCAL_EXERCISES } from '../localExercises.js';
import { normalizeExerciseName } from '../helpers.js';

// Pre-build a quick lookup map for normalized exercise names -> muscle info
const EXERCISE_CACHE = new Map();
LOCAL_EXERCISES.forEach(ex => {
    if (ex.name) {
        EXERCISE_CACHE.set(normalizeExerciseName(ex.name), ex);
    }
});

/**
 * Aggregates muscle exposures across workout logs.
 * A session counts toward a muscle if at least 1 set targeting that muscle is logged in that session.
 * 
 * @param {Array} logs Array of user workout logs
 * @returns {Object} { sessionsByMuscle, setsByMuscle, totalWorkouts }
 */
export function calculateMuscleAggregates(logs = []) {
    const sessionsByMuscle = {
        quads: new Set(),
        chest: new Set(),
        lats: new Set(),
        core: new Set(),
        glutes: new Set(),
        hamstrings: new Set(),
        shoulders: new Set(),
        biceps: new Set(),
        triceps: new Set(),
        calves: new Set()
    };

    const setsByMuscle = {
        quads: 0,
        chest: 0,
        lats: 0,
        core: 0,
        glutes: 0,
        hamstrings: 0,
        shoulders: 0,
        biceps: 0,
        triceps: 0,
        calves: 0
    };

    const allSessions = new Set();

    if (!Array.isArray(logs) || logs.length === 0) {
        return {
            sessionsByMuscle: Object.fromEntries(Object.keys(sessionsByMuscle).map(k => [k, 0])),
            setsByMuscle,
            totalWorkouts: 0
        };
    }

    logs.forEach(log => {
        if (!log.exercise) return;
        const sessionId = log.sessionId || log.programDay || (log.timestamp ? new Date(log.timestamp).toISOString().slice(0, 10) : 'unknown');
        allSessions.add(sessionId);

        const norm = normalizeExerciseName(log.exercise);
        const exData = EXERCISE_CACHE.get(norm);

        const primary = exData?.primary_muscles || [];
        const musclesMap = exData?.muscles || {};

        // Identify which muscle groups this exercise hits
        const hitMuscles = new Set();

        // 1. Check primary muscles
        primary.forEach(m => {
            const low = m.toLowerCase();
            if (low.includes('quad')) hitMuscles.add('quads');
            if (low.includes('chest') || low.includes('pec')) hitMuscles.add('chest');
            if (low.includes('lat') || low.includes('back')) hitMuscles.add('lats');
            if (low.includes('abs') || low.includes('core')) hitMuscles.add('core');
            if (low.includes('glute')) hitMuscles.add('glutes');
            if (low.includes('hamstring')) hitMuscles.add('hamstrings');
            if (low.includes('delt') || low.includes('shoulder')) hitMuscles.add('shoulders');
            if (low.includes('bicep')) hitMuscles.add('biceps');
            if (low.includes('tricep')) hitMuscles.add('triceps');
            if (low.includes('calve') || low.includes('calf')) hitMuscles.add('calves');
        });

        // 2. Check granular muscle map
        Object.entries(musclesMap).forEach(([muscle, pct]) => {
            if (pct >= 15) { // significant contribution
                const low = muscle.toLowerCase();
                if (low.includes('quad')) hitMuscles.add('quads');
                if (low.includes('chest')) hitMuscles.add('chest');
                if (low.includes('lat') || low.includes('rhomboid') || low.includes('erector')) hitMuscles.add('lats');
                if (low.includes('core') || low.includes('oblique')) hitMuscles.add('core');
                if (low.includes('glute')) hitMuscles.add('glutes');
                if (low.includes('hamstring')) hitMuscles.add('hamstrings');
                if (low.includes('delt')) hitMuscles.add('shoulders');
                if (low.includes('bicep')) hitMuscles.add('biceps');
                if (low.includes('tricep')) hitMuscles.add('triceps');
                if (low.includes('calve')) hitMuscles.add('calves');
            }
        });

        // Tally sets and sessions
        const setCount = Array.isArray(log.sets) ? log.sets.length : (Number(log.completedSets) || 1);

        hitMuscles.forEach(m => {
            if (sessionsByMuscle[m]) {
                sessionsByMuscle[m].add(sessionId);
                setsByMuscle[m] = (setsByMuscle[m] || 0) + setCount;
            }
        });
    });

    const sessionCounts = {};
    Object.keys(sessionsByMuscle).forEach(k => {
        sessionCounts[k] = sessionsByMuscle[k].size;
    });

    return {
        sessionsByMuscle: sessionCounts,
        setsByMuscle,
        totalWorkouts: allSessions.size
    };
}

/**
 * Evaluates the unlock status of a single item against user stats.
 * 
 * @param {Object} item Item from ITEM_CATALOG
 * @param {Object} userStats User context { muscleSessions, totalWorkouts, level, prestigeTier, leagueTier, streakDays, e1rm }
 * @returns {Object} { isUnlocked, progressPercent, currentVal, targetVal, desc }
 */
export function evaluateItemUnlock(item, userStats = {}) {
    const {
        muscleSessions = {},
        totalWorkouts = 0,
        level = 1,
        prestigeTier = 1,
        leagueTier = 'Bronze',
        streakDays = 0,
        e1rm = 100
    } = userStats;

    const rule = item.unlock || { type: 'default' };

    switch (rule.type) {
        case 'default':
            return {
                isUnlocked: true,
                progressPercent: 100,
                currentVal: 1,
                targetVal: 1,
                desc: 'Unlocked by default'
            };

        case 'muscle_sessions': {
            const current = muscleSessions[rule.muscle] || 0;
            const target = rule.count || 1;
            const isUnlocked = current >= target;
            const progressPercent = Math.min(100, Math.round((current / target) * 100));
            return {
                isUnlocked,
                progressPercent,
                currentVal: current,
                targetVal: target,
                desc: `${current}/${target} ${rule.muscle.toUpperCase()} Workouts`
            };
        }

        case 'total_workouts': {
            const current = totalWorkouts;
            const target = rule.count || 1;
            const isUnlocked = current >= target;
            const progressPercent = Math.min(100, Math.round((current / target) * 100));
            return {
                isUnlocked,
                progressPercent,
                currentVal: current,
                targetVal: target,
                desc: `${current}/${target} Total Workouts`
            };
        }

        case 'level': {
            const current = level;
            const target = rule.level || 1;
            const isUnlocked = current >= target;
            const progressPercent = Math.min(100, Math.round((current / target) * 100));
            return {
                isUnlocked,
                progressPercent,
                currentVal: current,
                targetVal: target,
                desc: `Level ${current}/${target}`
            };
        }

        case 'prestige_tier': {
            const current = prestigeTier;
            const target = rule.tier || 1;
            const isUnlocked = current >= target;
            const progressPercent = Math.min(100, Math.round((current / target) * 100));
            return {
                isUnlocked,
                progressPercent,
                currentVal: current,
                targetVal: target,
                desc: `Prestige Tier ${current}/${target}`
            };
        }

        case 'league_tier': {
            const tiers = ['Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'];
            const currentIdx = Math.max(0, tiers.findIndex(t => t.toLowerCase() === String(leagueTier).toLowerCase()));
            const targetIdx = Math.max(0, tiers.findIndex(t => t.toLowerCase() === String(rule.tier).toLowerCase()));
            const isUnlocked = currentIdx >= targetIdx;
            const progressPercent = isUnlocked ? 100 : Math.round(((currentIdx + 1) / (targetIdx + 1)) * 100);
            return {
                isUnlocked,
                progressPercent,
                currentVal: currentIdx + 1,
                targetVal: targetIdx + 1,
                desc: `League: ${leagueTier} (Requires ${rule.tier})`
            };
        }

        case 'streak_days': {
            const current = streakDays;
            const target = rule.count || 1;
            const isUnlocked = current >= target;
            const progressPercent = Math.min(100, Math.round((current / target) * 100));
            return {
                isUnlocked,
                progressPercent,
                currentVal: current,
                targetVal: target,
                desc: `${current}/${target} Day Streak`
            };
        }

        default:
            return {
                isUnlocked: true,
                progressPercent: 100,
                currentVal: 1,
                targetVal: 1,
                desc: 'Unlocked'
            };
    }
}

/**
 * Evaluates entire catalog and returns a mapped status object keyed by item ID.
 */
export function evaluateAllCatalogItems(userStats = {}) {
    const statuses = {};
    Object.entries(ITEM_CATALOG).forEach(([category, items]) => {
        items.forEach(item => {
            statuses[item.id] = {
                ...item,
                category,
                ...evaluateItemUnlock(item, userStats)
            };
        });
    });
    return statuses;
}
