/**
 * leagueSystem.js
 * Monthly Competitive League System (Gym Nemesis / Active Rivalry)
 * Totally separate from the XP/Prestige character evolution system.
 * 
 * Rules:
 * - Tiers: Bronze -> Silver -> Gold -> Platinum -> Diamond
 * - Everyone starts in Bronze League by default.
 * - Rankings are driven by Monthly Power Score (from 1st of each calendar month).
 * - End of Month:
 *   - Top 40% (or Top 3 in small tiers) earn PROMOTION to the next league.
 *   - Bottom 25% (in Silver and higher) face DEMOTION to the lower league.
 *   - Middle tier lifters remain SAFE in their current league.
 */

export const LEAGUE_TIERS = [
    { id: 1, name: 'Bronze', color: 'from-amber-700 to-amber-900', border: 'border-amber-600', badgeColor: 'bg-amber-500/20 text-amber-300 border-amber-500/30' },
    { id: 2, name: 'Silver', color: 'from-slate-400 to-slate-600', border: 'border-slate-300', badgeColor: 'bg-slate-400/20 text-slate-300 border-slate-400/30' },
    { id: 3, name: 'Gold', color: 'from-yellow-400 to-yellow-600', border: 'border-yellow-400', badgeColor: 'bg-yellow-500/20 text-yellow-300 border-yellow-500/30' },
    { id: 4, name: 'Platinum', color: 'from-cyan-300 to-blue-500', border: 'border-cyan-300', badgeColor: 'bg-cyan-500/20 text-cyan-300 border-cyan-500/30' },
    { id: 5, name: 'Diamond', color: 'from-fuchsia-500 to-rose-500', border: 'border-fuchsia-400', badgeColor: 'bg-fuchsia-500/20 text-fuchsia-300 border-fuchsia-500/30' }
];

const LEAGUE_STORAGE_KEY = 'strengthopti_competitive_league_tier';
const LEAGUE_SETTLED_MONTH_KEY = 'strengthopti_last_settled_league_month';
const LEAGUE_SETTLEMENT_EVENT_KEY = 'strengthopti_pending_league_settlement';

/**
 * Get current competitive league tier for this user.
 * Default is ALWAYS 'Bronze'. Totally decoupled from XP/Prestige.
 */
export function getCurrentLeagueTier() {
    try {
        const stored = localStorage.getItem(LEAGUE_STORAGE_KEY);
        if (stored && LEAGUE_TIERS.some(t => t.name.toLowerCase() === stored.toLowerCase())) {
            const found = LEAGUE_TIERS.find(t => t.name.toLowerCase() === stored.toLowerCase());
            return found.name;
        }
    } catch (e) {}
    return 'Bronze'; // Everyone starts in Bronze League
}

/**
 * Persist competitive league tier
 */
export function setCurrentLeagueTier(tierName) {
    try {
        const found = LEAGUE_TIERS.find(t => t.name.toLowerCase() === String(tierName).toLowerCase());
        const validName = found ? found.name : 'Bronze';
        localStorage.setItem(LEAGUE_STORAGE_KEY, validName);
        return validName;
    } catch (e) {
        return 'Bronze';
    }
}

/**
 * Determine live promotion/demotion zone status for a user within a sorted tier roster.
 * 
 * @param {number} userScore User's monthly Power Score
 * @param {Array} sortedTierLifters All lifters in this tier, sorted by score DESC
 * @param {string} userTier Current tier name
 * @returns {Object} Standing details
 */
export function getLeagueStanding(userScore, sortedTierLifters = [], userTier = 'Bronze') {
    const safeUserScore = Number.isFinite(Number(userScore)) ? Number(userScore) : 0;
    const validLifters = Array.isArray(sortedTierLifters) ? sortedTierLifters : [];
    const total = Math.max(1, validLifters.length);
    const myIndex = validLifters.findIndex(p => p?.isMe);
    const fallbackIndex = validLifters.findIndex(p => Number(p?.score || 0) === safeUserScore);
    const resolvedIndex = myIndex !== -1 ? myIndex : fallbackIndex;
    const rank = resolvedIndex !== -1 ? resolvedIndex + 1 : 1;

    // Promotion threshold: Pure top 40% of monthly users (requires score > 0 to be in active promotion zone)
    const promoCutoffRank = Math.max(1, Math.ceil(total * 0.40));
    // Demotion threshold: Bottom 25% (only in Silver and above; Bronze cannot be demoted)
    const safeTierName = typeof userTier === 'string' && userTier ? userTier : 'Bronze';
    const isBronze = safeTierName.toLowerCase() === 'bronze';
    const demoCutoffRank = isBronze ? total + 1 : Math.max(promoCutoffRank + 1, total - Math.floor(total * 0.25) + 1);

    let zone = 'safe';
    let label = 'Safe Zone 🛡️';
    let badgeClass = 'bg-slate-500/20 text-slate-300 border-slate-500/30';

    if (rank <= promoCutoffRank && safeUserScore > 0) {
        zone = 'promotion';
        label = 'Promotion Zone ⬆️';
        badgeClass = 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30 animate-pulse';
    } else if (rank >= demoCutoffRank && !isBronze) {
        zone = 'demotion';
        label = 'Demotion Danger ⬇️';
        badgeClass = 'bg-rose-500/20 text-rose-300 border-rose-500/30';
    }

    // Pts needed to reach promotion zone
    let ptsToPromotion = 0;
    if (zone !== 'promotion' && promoCutoffRank > 0 && validLifters.length >= promoCutoffRank) {
        const cutoffScore = Number(validLifters[promoCutoffRank - 1]?.score) || 0;
        ptsToPromotion = Math.max(10, cutoffScore - safeUserScore + 10);
    }

    // Pts above demotion zone
    let ptsAboveDemotion = 0;
    if (zone !== 'demotion' && !isBronze && demoCutoffRank <= validLifters.length) {
        const demoScore = Number(validLifters[demoCutoffRank - 1]?.score) || 0;
        ptsAboveDemotion = Math.max(0, safeUserScore - demoScore);
    }

    return {
        rank,
        total,
        zone,
        label,
        badgeClass,
        promoCutoffRank,
        demoCutoffRank,
        ptsToPromotion,
        ptsAboveDemotion,
        tierName: safeTierName
    };
}

/**
 * Reset competitive league tier to Bronze (or any tier)
 */
export function resetLeagueTier(tierName = 'Bronze') {
    return setCurrentLeagueTier(tierName);
}

/**
 * Helper to compute the YYYY-MM string of the calendar month immediately preceding `date`.
 */
export function getPreviousCalendarMonthId(date = new Date()) {
    const year = date.getFullYear();
    const month = date.getMonth(); // 0-indexed (0 = Jan)
    if (month === 0) {
        return `${year - 1}-12`;
    }
    return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Check and settle monthly promotions/demotions at the start of each calendar month.
 * Evaluates the user's final performance from the previous month.
 */
export function checkAndSettleMonthlyLeague(myStats, tierProfiles = []) {
    if (!myStats || typeof myStats !== 'object') {
        return null;
    }

    // Guard: Only settle once actual stats or monthly history have finished loading from storage
    if (!myStats.lastMonth && !myStats.currentMonth && myStats.workouts === undefined) {
        return null;
    }

    const now = new Date();
    const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const expectedPrevMonthId = getPreviousCalendarMonthId(now);

    try {
        const lastSettled = localStorage.getItem(LEAGUE_SETTLED_MONTH_KEY);

        // First run initialization: set last settled to current month so fresh installs start clean
        if (!lastSettled) {
            localStorage.setItem(LEAGUE_SETTLED_MONTH_KEY, currentMonthId);
            const initialEvaluated = myStats?.currentMonth?.monthId === currentMonthId
                ? (myStats?.lastMonth?.monthId || expectedPrevMonthId)
                : (myStats?.currentMonth?.monthId || expectedPrevMonthId);
            localStorage.setItem('strengthopti_last_evaluated_settlement_month', initialEvaluated);
            return null;
        }

        // Resolve completed month score accurately whether myStats has rolled over to currentMonthId or not:
        // Case A: myStats has rolled over (currentMonth.monthId === currentMonthId).
        //         The completed month score is in myStats.lastMonth.
        // Case B: myStats has NOT rolled over yet (currentMonth.monthId === expectedPrevMonthId).
        //         The completed month score is in myStats.currentMonth!
        // Case C: myStats.lastMonth.monthId === expectedPrevMonthId.
        let targetMonthId = expectedPrevMonthId;
        let lastMonthScore = 0;
        let isLastMonthRecent = false;

        if (myStats.currentMonth?.monthId === currentMonthId) {
            isLastMonthRecent = !myStats.lastMonth?.monthId || myStats.lastMonth.monthId === expectedPrevMonthId;
            lastMonthScore = isLastMonthRecent ? Math.max(0, Number(myStats.lastMonth?.powerScore) || 0) : 0;
            targetMonthId = myStats.lastMonth?.monthId || expectedPrevMonthId;
        } else if (myStats.currentMonth?.monthId === expectedPrevMonthId) {
            isLastMonthRecent = true;
            lastMonthScore = Math.max(0, Number(myStats.currentMonth?.powerScore) || 0);
            targetMonthId = expectedPrevMonthId;
        } else if (myStats.lastMonth?.monthId === expectedPrevMonthId) {
            isLastMonthRecent = true;
            lastMonthScore = Math.max(0, Number(myStats.lastMonth?.powerScore) || 0);
            targetMonthId = expectedPrevMonthId;
        } else {
            isLastMonthRecent = false;
            lastMonthScore = 0;
            targetMonthId = expectedPrevMonthId;
        }

        // Only run settlement if we transitioned to a new calendar month
        // (or if lastMonth was never evaluated due to an earlier initial null race condition)
        const lastEvaluatedMonth = localStorage.getItem('strengthopti_last_evaluated_settlement_month');

        const needsCatchup = lastSettled === currentMonthId &&
            targetMonthId === expectedPrevMonthId &&
            lastEvaluatedMonth !== targetMonthId &&
            lastMonthScore > 0;

        if (lastSettled === currentMonthId && !needsCatchup) {
            return null;
        }

        const currentTier = getCurrentLeagueTier();
        const currentTierObj = LEAGUE_TIERS.find(t => t.name.toLowerCase() === currentTier.toLowerCase()) || LEAGUE_TIERS[0];
        const tierId = currentTierObj.id; // 1 to 5
        const isBronze = currentTier.toLowerCase() === 'bronze';

        const TIER_TARGET_BENCHMARKS = {
            bronze: [16500, 13800, 11500, 7500, 4200],
            silver: [30500, 27000, 24000, 21000, 17500],
            gold: [44000, 38000, 33000],
            platinum: [57000, 49000],
            diamond: [72000]
        };

        // Build division roster for the completed month
        let divisionRoster = [];
        if (Array.isArray(tierProfiles) && tierProfiles.length > 0) {
            divisionRoster = tierProfiles
                .filter(p => p && (p.leagueTier || p.tierName || '').toLowerCase() === currentTier.toLowerCase())
                .map(p => {
                    const rivalCompletedScore = p.stats?.lastMonth?.powerScore ?? p.stats?.monthlyPowerScore ?? p.monthlyTarget ?? 0;
                    return {
                        pubkey: p.pubkey,
                        name: p.name,
                        score: p.isMe ? lastMonthScore : (Number.isFinite(Number(rivalCompletedScore)) && rivalCompletedScore > 0 ? Number(rivalCompletedScore) : Number(p.score || 0)),
                        isMe: !!p.isMe
                    };
                });
        }

        // Standard division baseline roster if tierProfiles not passed or lacks rivals with scores
        if (divisionRoster.filter(p => !p.isMe && (p.score || 0) > 0).length === 0) {
            const scores = TIER_TARGET_BENCHMARKS[currentTier.toLowerCase()] || TIER_TARGET_BENCHMARKS.bronze;
            divisionRoster = scores.map((s, idx) => ({
                pubkey: `bench_${idx}`,
                name: `Rival_${idx + 1}`,
                score: s,
                isMe: false
            }));
        }

        if (!divisionRoster.some(p => p.isMe)) {
            divisionRoster.push({
                pubkey: 'me',
                name: myStats?.name || 'You',
                score: lastMonthScore,
                isMe: true
            });
        }

        // Sort descending by score; on exact tie, active lifters (>0) win ties, 0-score lifters place behind
        divisionRoster.sort((a, b) => {
            const diff = (b.score || 0) - (a.score || 0);
            if (diff !== 0) return diff;
            if (a.isMe !== b.isMe) {
                return (a.score || 0) > 0 ? (a.isMe ? -1 : 1) : (a.isMe ? 1 : -1);
            }
            return 0;
        });

        const myIndex = divisionRoster.findIndex(p => p.isMe);
        const rank = myIndex !== -1 ? myIndex + 1 : divisionRoster.length;
        const total = divisionRoster.length;

        // Pure competitive standings thresholds:
        // Promotion: Strictly Top 40% of division users AND must have non-zero score
        const promoCutoffRank = Math.max(1, Math.ceil(total * 0.40));
        // Demotion: Bottom 25% (Silver and higher; Bronze cannot demote)
        const demoCutoffRank = isBronze
            ? total + 1
            : Math.max(promoCutoffRank + 1, total - Math.floor(total * 0.25) + 1);

        let result = {
            type: 'retained',
            fromTier: currentTier,
            toTier: currentTier,
            rank,
            total,
            promoCutoffRank,
            demoCutoffRank,
            monthId: targetMonthId,
            score: lastMonthScore
        };

        if (rank <= promoCutoffRank && lastMonthScore > 0 && tierId < LEAGUE_TIERS.length) {
            // PROMOTION: Finished in Top 40% of division standing with active score
            const nextTier = LEAGUE_TIERS[tierId].name; // Next tier up
            setCurrentLeagueTier(nextTier);
            result = {
                type: 'promoted',
                fromTier: currentTier,
                toTier: nextTier,
                rank,
                total,
                promoCutoffRank,
                demoCutoffRank,
                monthId: targetMonthId,
                score: lastMonthScore
            };
        } else if (!isBronze && rank >= demoCutoffRank && tierId > 1) {
            // DEMOTION: Finished in Bottom 25% of division standing
            const prevTier = LEAGUE_TIERS[tierId - 2].name; // Previous tier down
            setCurrentLeagueTier(prevTier);
            result = {
                type: 'demoted',
                fromTier: currentTier,
                toTier: prevTier,
                rank,
                total,
                promoCutoffRank,
                demoCutoffRank,
                monthId: targetMonthId,
                score: lastMonthScore
            };
        }

        // Mark this month and evaluated targetMonthId as settled
        localStorage.setItem(LEAGUE_SETTLED_MONTH_KEY, currentMonthId);
        if (targetMonthId) {
            localStorage.setItem('strengthopti_last_evaluated_settlement_month', targetMonthId);
        }
        localStorage.setItem(LEAGUE_SETTLEMENT_EVENT_KEY, JSON.stringify(result));
        return result;
    } catch (e) {
        console.warn('[LEAGUE] Settlement error', e);
        return null;
    }
}

/**
 * Get and clear pending settlement announcement for modal display
 */
export function getPendingSettlement() {
    try {
        const raw = localStorage.getItem(LEAGUE_SETTLEMENT_EVENT_KEY);
        if (raw) {
            localStorage.removeItem(LEAGUE_SETTLEMENT_EVENT_KEY);
            return JSON.parse(raw);
        }
    } catch (e) {}
    return null;
}
