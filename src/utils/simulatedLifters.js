/**
 * simulatedLifters.js
 * Anonymous simulated lifters and individualized adaptive Pacer/Chaser rivals to populate
 * competitive leagues and drive rivalry motivation.
 *
 * Core Mechanics:
 * 1. All simulated lifters are strictly anonymous ('Anonymous Lifter') and indistinguishable
 *    from unfriended real players.
 * 2. Friend requests sent to simulated lifters enter the "abyss" (persisted infinitely as 'pending').
 * 3. Every user has an individualized Pacer (+2,500 to +5,000 pts ahead) and Chaser (-1,000 to -2,000 pts behind)
 *    that adaptively update 2 to 3.5 hours AFTER a workout is completed.
 * 4. The Pacer stops gaining points 5 days before the end of the month (daysRemaining <= 5)
 *    so the player can overtake them and win the division championship.
 */

import { getCurrentLeagueTier } from './leagueSystem.js';
import { ALL_RANKS } from './gamificationData.js';

export const BASE_SIMULATED_LIFTERS = [
    // --- BRONZE LEAGUE (Beginner / Casual lifters: 2-3 sessions/wk, ~4k - 16.5k monthly target) ---
    {
        id: 'sim_bronze_1',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000001',
        name: 'Anonymous Lifter',
        tierName: 'Bronze',
        species: 'Beetle',
        speciesIcon: '🪲',
        level: 14,
        rankName: 'Armored Beetle',
        monthlyTarget: 11500,
        consistency: 0.98,
        logoId: 18
    },
    {
        id: 'sim_bronze_2',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000002',
        name: 'Anonymous Lifter',
        tierName: 'Bronze',
        species: 'Scorpion',
        speciesIcon: '🦂',
        level: 19,
        rankName: 'Venomous Scorpion',
        monthlyTarget: 13800,
        consistency: 1.02,
        logoId: 28
    },
    {
        id: 'sim_bronze_3',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000003',
        name: 'Anonymous Lifter',
        tierName: 'Bronze',
        species: 'Bacteria',
        speciesIcon: '🧫',
        level: 8,
        rankName: 'Resistant Bacteria',
        monthlyTarget: 7500,
        consistency: 0.92,
        logoId: 9
    },
    {
        id: 'sim_bronze_4',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000004',
        name: 'Anonymous Lifter',
        tierName: 'Bronze',
        species: 'Mouse',
        speciesIcon: '🐭',
        level: 24,
        rankName: 'Survivor Mouse',
        monthlyTarget: 16500,
        consistency: 1.05,
        logoId: 34
    },
    {
        id: 'sim_bronze_5',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000005',
        name: 'Anonymous Lifter',
        tierName: 'Bronze',
        species: 'Virus',
        speciesIcon: '🦠',
        level: 4,
        rankName: 'Common Cold Virus',
        monthlyTarget: 4200,
        consistency: 0.85,
        logoId: 3
    },

    // --- SILVER LEAGUE (Consistent lifters: 3-4 sessions/wk, ~17k - 30.5k monthly target) ---
    {
        id: 'sim_silver_1',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000006',
        name: 'Anonymous Lifter',
        tierName: 'Silver',
        species: 'Wolf',
        speciesIcon: '🐺',
        level: 42,
        rankName: 'Pack Wolf',
        monthlyTarget: 21000,
        consistency: 0.96,
        logoId: 87
    },
    {
        id: 'sim_silver_2',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000007',
        name: 'Anonymous Lifter',
        tierName: 'Silver',
        species: 'Hawk',
        speciesIcon: '🦅',
        level: 48,
        rankName: 'Hunting Hawk',
        monthlyTarget: 24000,
        consistency: 0.99,
        logoId: 77
    },
    {
        id: 'sim_silver_3',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000008',
        name: 'Anonymous Lifter',
        tierName: 'Silver',
        species: 'Polar Bear',
        speciesIcon: '🐻‍❄️',
        level: 54,
        rankName: 'Ice Stalker',
        monthlyTarget: 27000,
        consistency: 1.02,
        logoId: 102
    },
    {
        id: 'sim_silver_4',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000009',
        name: 'Anonymous Lifter',
        tierName: 'Silver',
        species: 'Trout',
        speciesIcon: '🐟',
        level: 38,
        rankName: 'River Trout',
        monthlyTarget: 17500,
        consistency: 0.89,
        logoId: 62
    },
    {
        id: 'sim_silver_5',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000010',
        name: 'Anonymous Lifter',
        tierName: 'Silver',
        species: 'Orca',
        speciesIcon: '🐋',
        level: 60,
        rankName: 'Coordinated Hunter',
        monthlyTarget: 30500,
        consistency: 1.05,
        logoId: 112
    },

    // --- GOLD LEAGUE (Dedicated intermediate-advanced: 4-5 sessions/wk, ~33k - 44k monthly target) ---
    {
        id: 'sim_gold_1',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000011',
        name: 'Anonymous Lifter',
        tierName: 'Gold',
        species: 'Gorilla',
        speciesIcon: '🦍',
        level: 76,
        rankName: 'Dominant Silverback',
        monthlyTarget: 38000,
        consistency: 1.01,
        logoId: 128
    },
    {
        id: 'sim_gold_2',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000012',
        name: 'Anonymous Lifter',
        tierName: 'Gold',
        species: 'Rhino',
        speciesIcon: '🦏',
        level: 84,
        rankName: 'Battle Rhino',
        monthlyTarget: 44000,
        consistency: 1.04,
        logoId: 138
    },
    {
        id: 'sim_gold_3',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000013',
        name: 'Anonymous Lifter',
        tierName: 'Gold',
        species: 'Boar',
        speciesIcon: '🐗',
        level: 72,
        rankName: 'Battle Boar',
        monthlyTarget: 33000,
        consistency: 0.97,
        logoId: 118
    },

    // --- PLATINUM LEAGUE (Advanced powerlifters: 4-5 heavy sessions/wk, ~49k - 57k monthly target) ---
    {
        id: 'sim_plat_1',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000014',
        name: 'Anonymous Lifter',
        tierName: 'Platinum',
        species: 'Spartan',
        speciesIcon: '🛡️',
        level: 112,
        rankName: 'Spartan Elite',
        monthlyTarget: 49000,
        consistency: 1.02,
        logoId: 149
    },
    {
        id: 'sim_plat_2',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000015',
        name: 'Anonymous Lifter',
        tierName: 'Platinum',
        species: 'Knight',
        speciesIcon: '🏰',
        level: 120,
        rankName: 'High Knight',
        monthlyTarget: 57000,
        consistency: 1.05,
        logoId: 154
    },

    // --- DIAMOND LEAGUE (Elite volume beasts: 5-6 sessions/wk, ~72k+ monthly target) ---
    {
        id: 'sim_rad_1',
        pubkey: '0000000000000000000000000000000000000000000000000000000000000016',
        name: 'Anonymous Lifter',
        tierName: 'Diamond',
        species: 'God',
        speciesIcon: '☀️',
        level: 165,
        rankName: 'Overlord',
        monthlyTarget: 72000,
        consistency: 1.06,
        logoId: 179
    }
];

export const PACER_PUBKEY = '0000000000000000000000000000000000000000000000000000000000000099';
export const CHASER_PUBKEY = '0000000000000000000000000000000000000000000000000000000000000098';

const SIMULATED_REQUESTS_KEY = 'strengthopti_simulated_friend_requests';
const ADAPTIVE_RIVALS_STATE_PREFIX = 'strengthopti_adaptive_rivals_state_';

// Delay constants: 2 to 3.5 hours after workout completion
export const MIN_RIVAL_DELAY_MS = 2 * 60 * 60 * 1000;      // 2.0 hours
export const MAX_RIVAL_DELAY_MS = 3.5 * 60 * 60 * 1000;    // 3.5 hours

// Adaptive score band constants
export const PACER_MIN_OFFSET = 2500;
export const PACER_MAX_OFFSET = 5000;
export const CHASER_MIN_OFFSET = 1000;
export const CHASER_MAX_OFFSET = 2000;
export const PACER_FREEZE_DAYS_REMAINING = 5;

export function isSimulatedPubkey(pubkey) {
    if (!pubkey || typeof pubkey !== 'string') return false;
    const clean = pubkey.toLowerCase().trim();
    return clean.startsWith('sim_') || clean.startsWith('00000000000000000000000000000000000000000000000000000000000000');
}

export function getSimulatedRequests() {
    try {
        const raw = localStorage.getItem(SIMULATED_REQUESTS_KEY);
        return raw ? JSON.parse(raw) : {};
    } catch {
        return {};
    }
}

export function saveSimulatedRequest(targetPubkey) {
    if (!targetPubkey || typeof targetPubkey !== 'string') return;
    try {
        const clean = targetPubkey.toLowerCase().trim();
        const current = getSimulatedRequests();
        current[clean] = 'pending';
        localStorage.setItem(SIMULATED_REQUESTS_KEY, JSON.stringify(current));
    } catch (e) {
        console.warn('[SIM] Error saving simulated request', e);
    }
}

export function isSimulatedRequestPending(targetPubkey) {
    if (!targetPubkey || typeof targetPubkey !== 'string') return false;
    const clean = targetPubkey.toLowerCase().trim();
    const requests = getSimulatedRequests();
    return requests[clean] === 'pending' || requests[targetPubkey] === 'pending';
}

/**
 * Generates an integer in [min, max] inclusive.
 * Supports optional deterministic seed in [0, 1) for reproducible tests.
 */
function randomIntInBand(min, max, seed = Math.random()) {
    const clampedSeed = Math.max(0, Math.min(0.999999, Number.isFinite(seed) ? seed : Math.random()));
    return Math.floor(min + clampedSeed * (max - min + 1));
}

/**
 * Evaluates and persists the delayed adaptive Pacer and Chaser scores for the current user.
 *
 * Rules:
 * - Pacer targets userScore + [2500..5000].
 * - Chaser targets userScore - [1000..2000] (floored at 0).
 * - When userScore increases (workout completed), the new Pacer/Chaser scores do NOT take effect
 *   until 2 to 3.5 hours after the workout timestamp.
 * - When daysRemaining <= 5, the Pacer's score is frozen so the player can overtake them.
 *
 * @param {Object} userStats Current user's stats object
 * @param {Date|number} nowOverride Optional date/timestamp override for deterministic testing
 * @returns {Object} { pacerScore, chaserScore, isFrozen, daysRemaining, state }
 */
export function evaluateAdaptiveRivals(userStats = null, nowOverride = null) {
    const now = nowOverride ? new Date(nowOverride) : new Date();
    const nowMs = now.getTime();
    const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const dayOfMonth = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysRemaining = Math.max(0, daysInMonth - dayOfMonth);
    const isSprintPhase = daysRemaining <= PACER_FREEZE_DAYS_REMAINING;

    const rawUserScore = userStats?.currentMonth?.monthId === currentMonthId
        ? (userStats?.currentMonth?.powerScore ?? 0)
        : 0; // Stale monthly stats from a prior month must NOT bleed into current month!
    const userScore = Math.max(0, Math.round(Number(rawUserScore) || 0));

    // Optional workout completion timestamp from userStats (ms)
    const rawWorkoutTs = userStats?.lastWorkoutTimestamp
        ?? userStats?.currentMonth?.lastWorkoutTimestamp
        ?? userStats?.lastWorkoutAt
        ?? null;
    const workoutTs = rawWorkoutTs ? new Date(rawWorkoutTs).getTime() : null;

    const stateKey = `${ADAPTIVE_RIVALS_STATE_PREFIX}${currentMonthId}`;
    let state = null;
    try {
        const raw = localStorage.getItem(stateKey);
        if (raw) state = JSON.parse(raw);
    } catch {}

    const monthProgress = Math.min(1.0, Math.max(0.04, dayOfMonth / daysInMonth));

    // 1. Initialize state if missing or from a different month
    if (!state || state.monthId !== currentMonthId) {
        const initialPacerOffset = randomIntInBand(PACER_MIN_OFFSET, PACER_MAX_OFFSET);
        const initialChaserOffset = randomIntInBand(CHASER_MIN_OFFSET, CHASER_MAX_OFFSET);

        // On Day 1 with 0 user score, scale initial offset so rivals don't start with 4,500 pts at 4:00 AM!
        // Gives a realistic 1-workout morning lead (~180 - 350 pts on Day 1), while preserving full bands mid-month.
        const isDayOneStart = dayOfMonth <= 1 && userScore === 0;
        const scaledPacerOffset = isDayOneStart
            ? Math.max(180, Math.round(initialPacerOffset * (1 / daysInMonth) * 2))
            : initialPacerOffset;
        const scaledChaserOffset = isDayOneStart
            ? 0
            : initialChaserOffset;

        const initialPacerScore = userScore + scaledPacerOffset;
        const initialChaserScore = Math.max(0, userScore - scaledChaserOffset);

        state = {
            monthId: currentMonthId,
            knownUserScore: userScore,
            activePacerScore: initialPacerScore,
            activeChaserScore: initialChaserScore,
            pendingUpdate: null,
            frozenPacerScore: isSprintPhase ? initialPacerScore : null
        };

        try {
            localStorage.setItem(stateKey, JSON.stringify(state));
        } catch {}
    }

    let stateDirty = false;

    // Self-healing guard:
    // Case 1: Post-rollover or score reset where userScore < state.knownUserScore.
    // If state still holds prior-month or inflated scores (e.g. October's 16.5k), reconcile knownUserScore and clear pendingUpdate!
    if (userScore < (state.knownUserScore || 0)) {
        state.knownUserScore = userScore;
        state.pendingUpdate = null;
        stateDirty = true;
    }

    // Case 2: On Day 1 with 0 user score, if the pacer score is inflated (>= 1000 pts) from an unscaled offset or pre-rollover glitch,
    // immediately heal pacer to a realistic 1-workout morning lead (~180 - 350 pts) and chaser to 0.
    if (dayOfMonth <= 1 && userScore === 0 && (state.activePacerScore >= 1000 || state.activeChaserScore > 0 || state.pendingUpdate)) {
        const initialOffset = randomIntInBand(PACER_MIN_OFFSET, PACER_MAX_OFFSET);
        state.activePacerScore = Math.max(180, Math.round(initialOffset * (1 / daysInMonth) * 2));
        state.activeChaserScore = 0;
        state.knownUserScore = 0;
        state.pendingUpdate = null;
        stateDirty = true;
    }

    // 2. If entering sprint phase (<= 5 days left in month), lock frozenPacerScore if not already locked
    if (isSprintPhase && (state.frozenPacerScore === null || state.frozenPacerScore === undefined)) {
        state.frozenPacerScore = state.activePacerScore;
        stateDirty = true;
    }

    // 3. Detect if the user completed a new workout (userScore increased beyond knownUserScore)
    const latestRecordedUserScore = state.pendingUpdate
        ? Math.max(state.knownUserScore, state.pendingUpdate.targetUserScore)
        : state.knownUserScore;

    if (userScore > latestRecordedUserScore) {
        const userGain = userScore - latestRecordedUserScore;
        const delayMs = randomIntInBand(MIN_RIVAL_DELAY_MS, MAX_RIVAL_DELAY_MS);

        // Anchor delay to workout completion timestamp if valid and recent, else nowMs
        const baseTimestamp = (workoutTs && Number.isFinite(workoutTs) && workoutTs <= nowMs)
            ? workoutTs
            : nowMs;
        const triggerAt = baseTimestamp + delayMs;

        // Pacer gains points based on user's workout, clamped so lead stays in [PACER_MIN_OFFSET, PACER_MAX_OFFSET]
        const pacerTargetOffset = randomIntInBand(PACER_MIN_OFFSET, PACER_MAX_OFFSET);
        const dynamicPacerGain = Math.round(userGain * (0.85 + Math.random() * 0.3));
        const prospectivePacerScore = Math.max(state.activePacerScore + Math.max(120, dynamicPacerGain), userScore + pacerTargetOffset);
        const boundedPacerScore = Math.min(userScore + PACER_MAX_OFFSET, Math.max(userScore + PACER_MIN_OFFSET, prospectivePacerScore));

        const targetPacerScore = isSprintPhase
            ? (state.frozenPacerScore ?? state.activePacerScore)
            : Math.max(state.activePacerScore + 10, boundedPacerScore);

        // Chaser gains points based on user's workout, keeping trail in [-2000..-1000] band
        const chaserTargetOffset = randomIntInBand(CHASER_MIN_OFFSET, CHASER_MAX_OFFSET);
        const prospectiveChaserScore = userScore - chaserTargetOffset;
        const targetChaserScore = Math.max(
            state.activeChaserScore,
            Math.max(0, prospectiveChaserScore)
        );

        state.pendingUpdate = {
            targetUserScore: userScore,
            nextPacerScore: targetPacerScore,
            nextChaserScore: targetChaserScore,
            workoutTimestamp: baseTimestamp,
            triggerAt
        };
        stateDirty = true;
    } else if (
        state.pendingUpdate &&
        workoutTs &&
        Number.isFinite(workoutTs) &&
        workoutTs < state.pendingUpdate.workoutTimestamp
    ) {
        // Allow backdated workout timestamp in state/tests to adjust triggerAt accordingly
        const adjustedDelay = state.pendingUpdate.triggerAt - state.pendingUpdate.workoutTimestamp;
        state.pendingUpdate.workoutTimestamp = workoutTs;
        state.pendingUpdate.triggerAt = workoutTs + adjustedDelay;
        stateDirty = true;
    }

    // 4. Check if a pending post-workout rival update has matured (elapsed >= 2-3.5 hours)
    if (state.pendingUpdate && nowMs >= state.pendingUpdate.triggerAt) {
        state.knownUserScore = state.pendingUpdate.targetUserScore;
        if (!isSprintPhase) {
            state.activePacerScore = state.pendingUpdate.nextPacerScore;
        }
        state.activeChaserScore = state.pendingUpdate.nextChaserScore;
        state.pendingUpdate = null;
        stateDirty = true;
    }

    // 5. Enforce Pacer freeze during final 5 days of the month
    const finalPacerScore = isSprintPhase
        ? (state.frozenPacerScore ?? state.activePacerScore)
        : state.activePacerScore;

    const finalChaserScore = state.activeChaserScore;

    if (stateDirty) {
        try {
            localStorage.setItem(stateKey, JSON.stringify(state));
        } catch {}
    }

    return {
        pacerScore: finalPacerScore,
        chaserScore: finalChaserScore,
        isFrozen: isSprintPhase,
        daysRemaining,
        state
    };
}

/**
 * Generates all simulated profiles, with realistic scores based on day-of-month progression
 * and individualized adaptive Pacer & Chaser rivals.
 *
 * @param {Object} userStats Current user's stats object
 * @param {Date|number} nowOverride Optional date/timestamp override for deterministic testing
 * @returns {Array} List of simulated profile objects matching Supabase profile schema
 */
export function getSimulatedTierProfiles(userStats = null, nowOverride = null) {
    const now = nowOverride ? new Date(nowOverride) : new Date();
    const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const dayOfMonth = now.getDate();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const monthProgress = Math.min(1.0, Math.max(0.04, dayOfMonth / daysInMonth));

    const userLeague = userStats?.leagueTier || getCurrentLeagueTier() || 'Bronze';

    // 1. Build the calendar-progressed anonymous division bots
    const profiles = BASE_SIMULATED_LIFTERS.map((sim, index) => {
        const cadenceOffset = ((index * 7 + dayOfMonth) % 5 - 2) * 110;
        const rawScore = Math.round(sim.monthlyTarget * monthProgress * sim.consistency + cadenceOffset);
        const score = Math.max(300, rawScore);

        const rankInfo = ALL_RANKS[Math.min(ALL_RANKS.length - 1, Math.max(0, (sim.level || 1) - 1))] || ALL_RANKS[0];

        return {
            pubkey: sim.pubkey,
            name: 'Anonymous Lifter',
            tierName: sim.tierName,
            leagueTier: sim.tierName,
            score,
            isSimulated: true,
            species: rankInfo.speciesName,
            speciesIcon: rankInfo.speciesIcon,
            rankName: rankInfo.rankName,
            stats: {
                name: 'Anonymous Lifter',
                level: sim.level,
                rankName: rankInfo.rankName,
                species: rankInfo.speciesName,
                speciesIcon: rankInfo.speciesIcon,
                leagueTier: sim.tierName,
                prestigeName: rankInfo.prestigeName,
                prestigeTier: rankInfo.prestigeTier,
                monthlyPowerScore: score,
                powerScore: score,
                logoId: rankInfo.logoId,
                currentMonth: {
                    monthId: currentMonthId,
                    powerScore: score
                }
            }
        };
    });

    // 2. Evaluate individualized adaptive Pacer and Chaser rivals
    const { pacerScore, chaserScore, isFrozen, daysRemaining } = evaluateAdaptiveRivals(userStats, nowOverride);

    const userLevel = userStats?.level || 15;
    const pacerLevel = Math.min(170, userLevel + 1);
    const pacerRank = ALL_RANKS[Math.min(ALL_RANKS.length - 1, Math.max(0, pacerLevel - 1))] || ALL_RANKS[0];

    const chLevel = Math.max(1, userLevel - 1);
    const chRank = ALL_RANKS[Math.min(ALL_RANKS.length - 1, Math.max(0, chLevel - 1))] || ALL_RANKS[0];

    const rivalPacer = {
        pubkey: PACER_PUBKEY,
        name: 'Anonymous Lifter',
        tierName: userLeague,
        leagueTier: userLeague,
        score: pacerScore,
        isSimulated: true,
        isAdaptiveRival: true,
        isFrozen,
        daysRemaining,
        species: pacerRank.speciesName || 'Beetle',
        speciesIcon: pacerRank.speciesIcon || '🪲',
        rankName: pacerRank.rankName || 'Pacesetter',
        stats: {
            name: 'Anonymous Lifter',
            level: pacerLevel,
            rankName: pacerRank.rankName || 'Pacesetter',
            species: pacerRank.speciesName || 'Beetle',
            speciesIcon: pacerRank.speciesIcon || '🪲',
            leagueTier: userLeague,
            prestigeName: pacerRank.prestigeName || 'Bronze',
            prestigeTier: pacerRank.prestigeTier || 1,
            logoId: pacerRank.logoId || 18,
            monthlyPowerScore: pacerScore,
            powerScore: pacerScore,
            isFrozen,
            daysRemaining,
            currentMonth: {
                monthId: currentMonthId,
                powerScore: pacerScore
            }
        }
    };

    const rivalChallenger = {
        pubkey: CHASER_PUBKEY,
        name: 'Anonymous Lifter',
        tierName: userLeague,
        leagueTier: userLeague,
        score: chaserScore,
        isSimulated: true,
        isAdaptiveRival: true,
        species: chRank.speciesName || 'Scorpion',
        speciesIcon: chRank.speciesIcon || '🦂',
        rankName: chRank.rankName || 'Challenger',
        stats: {
            name: 'Anonymous Lifter',
            level: chLevel,
            rankName: chRank.rankName || 'Challenger',
            species: chRank.speciesName || 'Scorpion',
            speciesIcon: chRank.speciesIcon || '🦂',
            leagueTier: userLeague,
            prestigeName: chRank.prestigeName || 'Bronze',
            prestigeTier: chRank.prestigeTier || 1,
            logoId: chRank.logoId || 28,
            monthlyPowerScore: chaserScore,
            powerScore: chaserScore,
            currentMonth: {
                monthId: currentMonthId,
                powerScore: chaserScore
            }
        }
    };

    profiles.push(rivalPacer, rivalChallenger);
    return profiles;
}
