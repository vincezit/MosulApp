/**
 * XPUtils.js
 * Core logic for the Titan XP System
 */

// CONSTANTS
import { ALL_RANKS } from './gamificationData.js';
import { getLiftKey, getLiftFamily, toLocalDateStr, getLocalToday } from './helpers.js';

// XP CURVE CONSTANTS
const BASE_XP = 200; // Starting cost for Rank 1
const REALM_MULTIPLIER = 1.5; // Each Realm is 50% harder than the last base
const SPECIES_GROWTH = 1.1; // Each Species within a realm is 10% harder
const RANK_GROWTH = 1.2; // Each Rank (1-5) is 20% harder

export const XP_SOURCES = {
    WORKOUT_OS: 100, // On Schedule
    STREAK_KEPT: 300, // Weekly Bonus
    HARD_SET: 10,
    ENDURANCE_EFFORT: 1, // 1 XP per 1 Relative Effort Point
    CLASS_TOP_20: 100,
    RAID_BOSS: 2000,
    STRENGTH_PROGRESSION: 20, // Beat current e1RM
    NEW_PR: 200,              // Significant Strength PR (>= 2.5% increase)
    NEW_MILE_RECORD: 200,     // Endurance Pace Record
    NEW_LONGEST_RUN: 200,     // Endurance Distance Record
    VERSUS_BATTLE_WIN: 100,   // Weekly PvP Matchup
    JURY_DUTY: 50,            // Community Exercise Peer Review Vote
    JURY_CALIBRATED_BONUS: 25 // Bonus XP for calibrating biomechanics during Jury Vote
};

// Generate Cumulative XP Thresholds
const RANK_THRESHOLDS = [];
let cumulative = 0;

ALL_RANKS.forEach((rank, i) => {
    let baseCost = 350; // Bronze: ~1 committed workout (~350 XP)

    if (rank.prestigeTier === 2) {
        baseCost = 750; // Silver: ~2-3 workouts
    } else if (rank.prestigeTier === 3) {
        baseCost = 1800; // Gold: ~1 week of training
    } else if (rank.prestigeTier === 4) {
        baseCost = 3600; // Platinum: ~2 weeks of training
    } else if (rank.prestigeTier === 5) {
        baseCost = 7200; // Radiant: ~1 month of training
    }

    let stepCost = Math.round(baseCost + (baseCost / 350) * 100);

    cumulative += stepCost;
    RANK_THRESHOLDS.push({
        ...rank,
        xpRequired: stepCost,
        cumulativeXP: cumulative
    });
});


/**
 * Calculate Level and Progress from Total XP
 * @param {number} totalXP 
 * @returns {Object} { level, currentLevelXP, nextLevelXP, progressPercent }
 */
export function calculateLevel(totalXP) {
    if (!totalXP || totalXP < 0) totalXP = 0;

    // Find the highest rank achieved
    let currentRankIndex = RANK_THRESHOLDS.findIndex(r => totalXP < r.cumulativeXP);

    if (currentRankIndex === -1) {
        // Maxed out? Or totalXP is higher than max?
        if (totalXP >= RANK_THRESHOLDS[RANK_THRESHOLDS.length - 1].cumulativeXP) {
            currentRankIndex = RANK_THRESHOLDS.length - 1;
        } else {
            currentRankIndex = 0; // Should not happen given logic
        }
    }

    // If we found index X, it means we haven't finished X yet. We are working ON X.
    // Wait, typically level 1 is 0 XP. 
    // If totalXP = 0, index 0 is {cum: 150}. 0 < 150. So index = 0.
    // Correct. We are AT Rank 0.

    const rankData = RANK_THRESHOLDS[currentRankIndex];
    const prevRankCumulative = currentRankIndex > 0 ? RANK_THRESHOLDS[currentRankIndex - 1].cumulativeXP : 0;

    const currentLevelXP = totalXP - prevRankCumulative;
    const nextLevelXP = rankData.xpRequired;
    const progressPercent = Math.min(100, (currentLevelXP / nextLevelXP) * 100);

    return {
        level: currentRankIndex + 1, // Numeric Level (1-175) for legacy compatibility
        // Evolutionary Data
        realm: rankData.realmName,
        species: rankData.speciesName,
        speciesIcon: rankData.speciesIcon,
        rankName: rankData.rankName,
        fullTitle: rankData.rankName,
        
        // Prestige Data
        prestigeTier: rankData.prestigeTier,
        prestigeName: rankData.prestigeName,
        prestigeColor: rankData.prestigeColor,
        prestigeBorder: rankData.prestigeBorder,
        logoId: rankData.logoId,

        // XP Data
        currentLevelXP: Math.floor(currentLevelXP),
        nextLevelXP: Math.floor(nextLevelXP),
        progressPercent,
        totalXP
    };
}


/**
 * Get Class Title based on DOTS score
 * @param {number} dots 
 */
export function getClassTitle(dots) {
    if (dots >= 400) return { title: 'Titan', tier: 'Elite', color: 'text-yellow-400' };
    if (dots >= 300) return { title: 'Advanced', tier: 'Advanced', color: 'text-purple-400' };
    if (dots >= 200) return { title: 'Intermediate', tier: 'Intermediate', color: 'text-blue-400' };
    return { title: 'Novice', tier: 'Novice', color: 'text-slate-400' };
}

const IMPORTANT_EXERCISES = ['Squat', 'Bench Press', 'Deadlift', 'Overhead Press'];

/**
 * Calculate XP earned for a single session's logs
 * Returns { items: [{label, icon, xp}], total }
 */
export function calculateSessionXP(sessionLogs, previousLogs = []) {
    const items = [];
    let total = 0;

    // Filter to logs that count towards daily completion (including rest)
    const validLogs = sessionLogs.filter(l => l.type !== 'skip');
    if (validLogs.length === 0) return { items, total };

    // 1. On Schedule Bonus (once per session, includes rest days at most once per calendar day)
    const isOnlyRest = validLogs.every(l => l.type === 'rest');
    let awardOnSchedule = true;

    if (isOnlyRest) {
        // Rest Day XP Exploit Guard: At most 1 rest day bonus per physical calendar day!
        const sessionDate = validLogs[0]?.timestamp ? toLocalDateStr(validLogs[0].timestamp) : getLocalToday();
        const hasRestAlreadyLogged = previousLogs.some(l => 
            l.type === 'rest' && toLocalDateStr(l.timestamp) === sessionDate
        );
        if (hasRestAlreadyLogged) {
            awardOnSchedule = false;
        }
    }

    if (awardOnSchedule) {
        const onSchedule = XP_SOURCES.WORKOUT_OS;
        items.push({ label: 'On Schedule Bonus', icon: '📅', xp: onSchedule });
        total += onSchedule;
    }

    // Filter to actual workout logs for performance XP
    const workoutLogs = sessionLogs.filter(l => l.type !== 'skip' && l.type !== 'rest');

    // 2. Hard Sets (RPE >= 7)
    let hardSetCount = 0;
    const enduranceTypes = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];

    workoutLogs.forEach(l => {
        if (!enduranceTypes.includes(l.type) && l.sets && Array.isArray(l.sets)) {
            l.sets.forEach(s => {
                if (s.rpe >= 7) hardSetCount++;
            });
        }
    });

    if (hardSetCount > 0) {
        const hardXP = hardSetCount * XP_SOURCES.HARD_SET;
        items.push({ label: `${hardSetCount} Hard Sets`, icon: '🔥', xp: hardXP });
        total += hardXP;
    }

    // 3. Endurance Effort
    let enduranceXP = 0;
    workoutLogs.forEach(l => {
        if (enduranceTypes.includes(l.type)) {
            // Simple effort estimate: duration * zone-multiplier
            const dist = l.distance || l.sets?.[0]?.weight || 0;
            const dur = l.duration || l.sets?.[0]?.reps || 0;
            const rpe = l.rpe || l.sets?.[0]?.rpe || 5;

            let intensityFactor = 1.0;
            if (rpe >= 9) intensityFactor = 3.0;
            else if (rpe >= 7) intensityFactor = 2.0;
            else if (rpe >= 4) intensityFactor = 1.0;
            else intensityFactor = 0.5;

            enduranceXP += Math.round(5 * intensityFactor * Math.pow(dur, 0.7));
        }
    });

    if (enduranceXP > 0) {
        items.push({ label: 'Endurance Effort', icon: '🏃', xp: enduranceXP });
        total += enduranceXP;
    }

    // 4. Session-over-Session Progression & All-Time PRs
    // Find the MOST RECENT previous session's best e1RM per exercise (not all-time max)
    const prevSessionBest = {};  // { mainLift: e1rm from the most recent previous session }
    const prevAllTimeMax = {};   // { mainLift: all-time best for NEW_PR check }

    // Sort previous logs by timestamp descending to find most recent session per exercise
    const sortedPrev = [...previousLogs].sort((a, b) => b.timestamp - a.timestamp);
    const foundPrevSession = new Set(); // Track which exercises we've already found a previous session for

    sortedPrev.forEach(l => {
        if (enduranceTypes.includes(l.type)) return;
        if (!l.sets) return;
        const mainLift = IMPORTANT_EXERCISES.find(ex => l.exercise?.includes(ex));
        if (!mainLift) return;

        l.sets.forEach(s => {
            const w = parseFloat(s.weight || 0);
            const r = parseFloat(s.reps || 0);
            if (w > 0 && r > 0) {
                const e1rm = w * (1 + r / 30);

                // All-time max (for NEW_PR)
                prevAllTimeMax[mainLift] = Math.max(prevAllTimeMax[mainLift] || 0, e1rm);

                // Most recent session best (for PROGRESSION)
                // Since logs are sorted descending, the first session we encounter for each exercise IS the most recent
                const sessionKey = l.sessionId || String(l.day);
                const trackKey = `${mainLift}_session`;
                if (!foundPrevSession.has(mainLift)) {
                    // First encounter — this is the most recent session
                    if (!prevSessionBest[trackKey]) {
                        prevSessionBest[trackKey] = sessionKey;
                        prevSessionBest[mainLift] = e1rm;
                    } else if (prevSessionBest[trackKey] === sessionKey) {
                        // Same session — update running best
                        prevSessionBest[mainLift] = Math.max(prevSessionBest[mainLift] || 0, e1rm);
                    } else {
                        // Different session — we've moved past the most recent one
                        foundPrevSession.add(mainLift);
                    }
                }
            }
        });
    });

    let prCount = 0;
    let progressionCount = 0;
    const sessionPRs = new Set();

    workoutLogs.forEach(l => {
        if (enduranceTypes.includes(l.type)) return;
        if (!l.sets) return;

        const exKey = getLiftKey(l.exercise);
        const mainLift = IMPORTANT_EXERCISES.find(ex => l.exercise?.includes(ex));

        if (!mainLift || sessionPRs.has(exKey)) return;

        let sessionBest = 0;
        l.sets.forEach(s => {
            const w = parseFloat(s.weight || 0);
            const r = parseFloat(s.reps || 0);
            if (w > 0 && r > 0) {
                const e1rm = w * (1 + r / 30);
                sessionBest = Math.max(sessionBest, e1rm);
            }
        });

        if (sessionBest > 0) {
            const prevBest = prevSessionBest[mainLift] || 0;
            const allTimeMax = prevAllTimeMax[mainLift] || 0;

            // Session-over-session PROGRESSION
            if (prevBest > 0 && sessionBest > prevBest && !sessionPRs.has(exKey)) {
                progressionCount++;
                sessionPRs.add(exKey);
            }

            // All-time NEW_PR (>= 2.5% above all-time best)
            if (allTimeMax > 0 && sessionBest > allTimeMax * 1.025) {
                prCount++;
            }
        }
    });

    if (progressionCount > 0) {
        const progXP = progressionCount * XP_SOURCES.STRENGTH_PROGRESSION;
        items.push({ label: `${progressionCount} Lift Progression${progressionCount > 1 ? 's' : ''}`, icon: '📈', xp: progXP });
        total += progXP;
    }

    if (prCount > 0) {
        const prXP = prCount * XP_SOURCES.NEW_PR;
        items.push({ label: `${prCount} New PR${prCount > 1 ? 's' : ''}`, icon: '🏆', xp: prXP });
        total += prXP;
    }

    return { items, total };
}

/**
 * Estimate maximum possible XP for a workout day
 * @param {Array} exercises - Array of exercise objects for the day
 * @returns {number} Estimated max XP
 */
export function estimateMaxSessionXP(exercises = []) {
    let maxXP = XP_SOURCES.WORKOUT_OS; // Always get on-schedule bonus

    const enduranceTypes = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];

    exercises.forEach(ex => {
        const isEndurance = enduranceTypes.includes(ex.type);
        const sets = ex.sets || [];
        const setCount = sets.length || (ex.defaultSets || 3);

        if (isEndurance) {
            // Estimate effort: assume 30min at zone 3 (~threshold)
            maxXP += Math.round(5 * 2.0 * Math.pow(30, 0.7));
        } else {
            // Assume all sets are hard (RPE >= 7)
            maxXP += setCount * XP_SOURCES.HARD_SET;
            // PRs excluded from estimate — they're rare (2.5% threshold)
        }
    });

    return maxXP;
}
