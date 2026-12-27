/**
 * achievementsData.js
 * Tiered achievement definitions for the Skill Tree.
 * Each achievement is a "branch" with multiple tiers.
 * The user unlocks the current tier and sees progress toward the next.
 */

import { getLiftFamily, getLiftKey, calculateCompetitive1RM } from './helpers.js';

// ─── ACHIEVEMENT BRANCH DEFINITIONS ──────────────────────────────────
// Each branch has: id, name, icon, tiers: [{ name, threshold, xp }]
// The `compute` function receives (logs, stats) and returns the current numeric value.

export const ACHIEVEMENT_BRANCHES = [
    // ═══════════════════════════════════════════
    //  CONSISTENCY & STREAKS
    // ═══════════════════════════════════════════
    {
        id: 'workouts_completed',
        name: 'Workouts Completed',
        icon: '',
        category: 'Consistency',
        tiers: [
            { name: 'The First Step', threshold: 1, xp: 100 },
            { name: 'Base Camp', threshold: 10, xp: 250 },
            { name: 'Ascent', threshold: 50, xp: 1000 },
            { name: 'The Summit', threshold: 100, xp: 2500 },
            { name: 'Peak Performer', threshold: 250, xp: 5000 },
            { name: 'Immortal Titan', threshold: 1000, xp: 20000 },
        ],
        compute: (logs) => {
            const sessions = new Set();
            logs.forEach(l => {
                if (l.type !== 'skip' && l.type !== 'rest' && l.type !== 'raid_boss_victory') {
                    sessions.add(l.sessionId || String(l.day));
                }
            });
            return sessions.size;
        }
    },
    {
        id: 'workout_streak',
        name: 'Workout Streak',
        icon: '',
        category: 'Consistency',
        tiers: [
            { name: 'Iron Will I', threshold: 7, xp: 250 },
            { name: 'Iron Will II', threshold: 14, xp: 500 },
            { name: 'Habit Builder', threshold: 30, xp: 1500 },
            { name: 'Century Club', threshold: 200, xp: 5000 },
            { name: 'Year of the Titan', threshold: 365, xp: 15000 },
            { name: 'Undefeated', threshold: 730, xp: 25000 },
        ],
        compute: (logs) => {
            // Calculate the longest streak of consecutive days with a workout/rest log
            const dateSet = new Set();
            logs.forEach(l => {
                if (l.type !== 'skip') {
                    const d = new Date(l.timestamp);
                    dateSet.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
                }
            });
            if (dateSet.size === 0) return 0;

            const sorted = [...dateSet].sort();
            let maxStreak = 1, current = 1;
            for (let i = 1; i < sorted.length; i++) {
                const prev = new Date(sorted[i - 1]);
                const curr = new Date(sorted[i]);
                const diff = (curr - prev) / (1000 * 60 * 60 * 24);
                if (diff === 1) {
                    current++;
                    maxStreak = Math.max(maxStreak, current);
                } else {
                    current = 1;
                }
            }
            return maxStreak;
        }
    },

    // ═══════════════════════════════════════════
    //  TONNAGE
    // ═══════════════════════════════════════════
    {
        id: 'total_tonnage',
        name: 'Total Tonnage',
        icon: '',
        category: 'Volume',
        tiers: [
            { name: 'The Titanic’s Rudder', threshold: 100000, xp: 100 },
            { name: 'Boeing 747', threshold: 300000, xp: 500 },
            { name: 'Christ the Redeemer Statue', threshold: 900000, xp: 1000 },
            { name: 'Unfinished Obelisk of Minya', threshold: 1500000, xp: 5000 },
        ],
        compute: (logs) => {
            let tonnage = 0;
            logs.forEach(l => {
                if (l.sets && Array.isArray(l.sets)) {
                    l.sets.forEach(s => {
                        if (s.weight && s.reps) tonnage += s.weight * s.reps;
                    });
                }
            });
            return Math.round(tonnage);
        }
    },

    // ═══════════════════════════════════════════
    //  THE BIG THREE (SBD) SET MILESTONES
    // ═══════════════════════════════════════════
    {
        id: 'squat_sets',
        name: 'Squat Sets',
        icon: '',
        category: 'Big Three',
        tiers: [
            { name: 'Squat Trainee', threshold: 50, xp: 150 },
            { name: 'Squat Veteran', threshold: 200, xp: 500 },
            { name: 'Squat Master', threshold: 500, xp: 1500 },
            { name: 'Squat God', threshold: 1000, xp: 4000 },
        ],
        compute: (logs) => {
            let count = 0;
            logs.forEach(l => {
                const family = getLiftFamily(getLiftKey(l.exercise));
                if (family === 'squat' && l.sets) count += l.sets.length;
            });
            return count;
        }
    },
    {
        id: 'bench_sets',
        name: 'Bench Press Sets',
        icon: '',
        category: 'Big Three',
        tiers: [
            { name: 'Bench Trainee', threshold: 50, xp: 150 },
            { name: 'Bench Veteran', threshold: 200, xp: 500 },
            { name: 'Bench Master', threshold: 500, xp: 1500 },
            { name: 'Bench God', threshold: 1000, xp: 4000 },
        ],
        compute: (logs) => {
            let count = 0;
            logs.forEach(l => {
                const family = getLiftFamily(getLiftKey(l.exercise));
                if (family === 'bench' && l.sets) count += l.sets.length;
            });
            return count;
        }
    },
    {
        id: 'deadlift_sets',
        name: 'Deadlift Sets',
        icon: '',
        category: 'Big Three',
        tiers: [
            { name: 'Deadlift Trainee', threshold: 50, xp: 150 },
            { name: 'Deadlift Veteran', threshold: 200, xp: 500 },
            { name: 'Deadlift Master', threshold: 500, xp: 1500 },
            { name: 'Deadlift God', threshold: 1000, xp: 4000 },
        ],
        compute: (logs) => {
            let count = 0;
            logs.forEach(l => {
                const family = getLiftFamily(getLiftKey(l.exercise));
                if (family === 'deadlift' && l.sets) count += l.sets.length;
            });
            return count;
        }
    },

    // ═══════════════════════════════════════════
    //  INTENSITY & PRs
    // ═══════════════════════════════════════════
    {
        id: 'hard_sets_total',
        name: 'Hard Sets (RPE ≥ 7)',
        icon: '',
        category: 'Intensity',
        tiers: [
            { name: 'Pushing the Limit', threshold: 10, xp: 100 },
            { name: 'Iron Mind', threshold: 50, xp: 500 },
            { name: 'Grind Master', threshold: 300, xp: 1500 },
            { name: 'Unstoppable', threshold: 1500, xp: 5000 },
        ],
        compute: (logs) => {
            let count = 0;
            logs.forEach(l => {
                if (l.sets && Array.isArray(l.sets)) {
                    l.sets.forEach(s => { if (s.rpe >= 7) count++; });
                }
            });
            return count;
        }
    },
    {
        id: 'prs_achieved',
        name: 'Personal Records',
        icon: '',
        category: 'Intensity',
        tiers: [
            { name: 'PR Setter', threshold: 5, xp: 500 },
            { name: 'PR Crusher', threshold: 20, xp: 1500 },
            { name: 'PR Machine', threshold: 50, xp: 4000 },
            { name: 'PR God', threshold: 100, xp: 10000 },
        ],
        compute: (logs) => {
            // Count distinct PR events (e1rm improvements across main lifts)
            const maxLifts = {};
            let prCount = 0;
            const sorted = [...logs].sort((a, b) => a.timestamp - b.timestamp);
            sorted.forEach(l => {
                if (!l.sets) return;
                const family = getLiftFamily(getLiftKey(l.exercise));
                if (!['squat', 'bench', 'deadlift', 'ohp'].includes(family)) return;
                l.sets.forEach(s => {
                    const w = parseFloat(s.weight || 0);
                    const r = parseFloat(s.reps || 0);
                    if (w > 0 && r > 0) {
                        const e1rm = calculateCompetitive1RM(w, r);
                        const prev = maxLifts[family] || 0;
                        if (prev > 0 && e1rm > prev * 1.025) prCount++;
                        if (e1rm > (maxLifts[family] || 0)) maxLifts[family] = e1rm;
                    }
                });
            });
            return prCount;
        }
    },
    {
        id: 'thousand_lb_club',
        name: '1000lb Club',
        icon: '',
        category: 'Intensity',
        tiers: [
            { name: '1000lb Club', threshold: 1, xp: 7200 },
        ],
        compute: (logs, stats) => {
            // Check if combined SBD e1RM >= 453 kg (1000 lbs)
            const rm = stats?.user1RM || {};
            let total = 0;
            ['squat', 'bench', 'deadlift'].forEach(fam => {
                let best = 0;
                Object.entries(rm).forEach(([key, val]) => {
                    if (getLiftFamily(getLiftKey(key)) === fam) {
                        const w = typeof val === 'object' ? (val.e1rm || val.weight || 0) : val;
                        if (w > best) best = w;
                    }
                });
                total += best;
            });
            return total >= 453 ? 1 : 0;
        }
    },

    // ═══════════════════════════════════════════
    //  BOSSES
    // ═══════════════════════════════════════════
    {
        id: 'raid_bosses',
        name: 'Raid Bosses Defeated',
        icon: '',
        category: 'Combat',
        tiers: [
            { name: 'First Blood', threshold: 1, xp: 500 },
            { name: 'Boss Hunter', threshold: 5, xp: 2000 },
            { name: 'Boss Slayer', threshold: 10, xp: 5000 },
            { name: 'Raid Legend', threshold: 50, xp: 15000 },
        ],
        compute: (logs) => logs.filter(l => l.type === 'raid_boss_victory').length
    },

    // ═══════════════════════════════════════════
    //  ENDURANCE
    // ═══════════════════════════════════════════
    {
        id: 'total_distance',
        name: 'Total Distance',
        icon: '',
        category: 'Endurance',
        tiers: [
            { name: 'First Klick', threshold: 10, xp: 50 },
            { name: '50K Finisher', threshold: 50, xp: 150 },
            { name: '500K Finisher', threshold: 500, xp: 300 },
            { name: '1000K Finisher', threshold: 1000, xp: 300 },
            { name: '10 x Half Marathoner', threshold: 2100, xp: 1000 },
            { name: '10 x Marathoner', threshold: 4200, xp: 2500 },
            { name: 'Century Runner', threshold: 10000, xp: 5000 },
        ],
        compute: (logs) => {
            let dist = 0;
            const endTypes = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];
            logs.forEach(l => {
                if (endTypes.includes(l.type) || l.isRun) {
                    dist += Number(l.distance || l.sets?.[0]?.distance || l.sets?.[0]?.weight || 0);
                }
            });
            return Math.round(dist * 10) / 10;
        }
    },

    // ═══════════════════════════════════════════
    //  QUIRKS
    // ═══════════════════════════════════════════
    {
        id: 'early_bird',
        name: 'Early Bird',
        icon: '',
        category: 'Quirks',
        tiers: [
            { name: 'Early Bird', threshold: 1, xp: 250 },
        ],
        compute: (logs) => {
            return logs.some(l => {
                if (l.type === 'skip' || l.type === 'rest') return false;
                const h = new Date(l.timestamp).getHours();
                return h < 6;
            }) ? 1 : 0;
        }
    },
    {
        id: 'night_owl',
        name: 'Night Owl',
        icon: '',
        category: 'Quirks',
        tiers: [
            { name: 'Night Owl', threshold: 1, xp: 250 },
        ],
        compute: (logs) => {
            return logs.some(l => {
                if (l.type === 'skip' || l.type === 'rest') return false;
                const h = new Date(l.timestamp).getHours();
                return h >= 22;
            }) ? 1 : 0;
        }
    },
    {
        id: 'weekend_warrior',
        name: 'Weekend Warrior',
        icon: '',
        category: 'Quirks',
        tiers: [
            { name: 'Weekend Warrior', threshold: 1, xp: 250 },
        ],
        compute: (logs) => {
            // Check if both Saturday (6) and Sunday (0) have workout logs in any weekend
            const weekends = {};
            logs.forEach(l => {
                if (l.type === 'skip' || l.type === 'rest') return;
                const d = new Date(l.timestamp);
                const day = d.getDay();
                if (day === 0 || day === 6) {
                    // Get the week key (ISO week start)
                    const weekStart = new Date(d);
                    weekStart.setDate(d.getDate() - day);
                    const wk = weekStart.toISOString().split('T')[0];
                    if (!weekends[wk]) weekends[wk] = new Set();
                    weekends[wk].add(day);
                }
            });
            return Object.values(weekends).some(s => s.has(0) && s.has(6)) ? 1 : 0;
        }
    },
    {
        id: 'holiday_gains',
        name: 'Holiday Gains',
        icon: '',
        category: 'Quirks',
        tiers: [
            { name: 'Holiday Gains', threshold: 1, xp: 1000 },
        ],
        compute: (logs) => {
            return logs.some(l => {
                if (l.type === 'skip' || l.type === 'rest') return false;
                const d = new Date(l.timestamp);
                const month = d.getMonth();
                const day = d.getDate();
                return (month === 11 && day === 25) || (month === 0 && day === 1);
            }) ? 1 : 0;
        }
    },
    {
        id: 'supersets_done',
        name: 'Superset Specialist',
        icon: '',
        category: 'Quirks',
        tiers: [
            { name: 'Time Saver', threshold: 10, xp: 100 },
            { name: 'Efficiency Expert', threshold: 100, xp: 1000 },
        ],
        compute: (logs) => {
            // Count logs that were part of a superset
            return logs.filter(l => l.superSetId).length;
        }
    },
    {
        id: 'data_hoarder',
        name: 'Data Hoarder',
        icon: '',
        category: 'Quirks',
        tiers: [
            { name: 'Data Hoarder', threshold: 1, xp: 200 },
        ],
        // This one is tracked externally via a flag, not from logs
        compute: () => 0 // Will be set from app state
    },
];

// ─── CATEGORIES (for grouping in the UI) ──────────────────────────────
export const ACHIEVEMENT_CATEGORIES = [
    { id: 'Consistency', name: 'Consistency', icon: '' },
    { id: 'Volume', name: 'Volume', icon: '' },
    { id: 'Big Three', name: 'Big Three', icon: '' },
    { id: 'Intensity', name: 'Intensity', icon: '' },
    { id: 'Combat', name: 'Combat', icon: '' },
    { id: 'Endurance', name: 'Endurance', icon: '' },
    { id: 'Quirks', name: 'Quirks', icon: '' },
];

/**
 * Evaluate all achievement branches against the current logs/stats.
 * Returns an array of { ...branch, currentValue, currentTierIndex, nextTier, progress }
 */
export function evaluateAchievements(logs, stats) {
    return ACHIEVEMENT_BRANCHES.map(branch => {
        const value = branch.compute(logs, stats);

        // Find the highest unlocked tier
        let currentTierIndex = -1; // -1 = none unlocked
        for (let i = branch.tiers.length - 1; i >= 0; i--) {
            if (value >= branch.tiers[i].threshold) {
                currentTierIndex = i;
                break;
            }
        }

        const nextTier = currentTierIndex < branch.tiers.length - 1
            ? branch.tiers[currentTierIndex + 1]
            : null;

        const prevThreshold = currentTierIndex >= 0 ? branch.tiers[currentTierIndex].threshold : 0;
        const nextThreshold = nextTier ? nextTier.threshold : prevThreshold;
        const progress = nextTier
            ? Math.min(100, ((value - prevThreshold) / (nextThreshold - prevThreshold)) * 100)
            : 100; // Maxed out

        return {
            ...branch,
            currentValue: value,
            currentTierIndex,
            currentTier: currentTierIndex >= 0 ? branch.tiers[currentTierIndex] : null,
            nextTier,
            progress,
            isMaxed: currentTierIndex === branch.tiers.length - 1,
        };
    });
}

/**
 * Calculate total bonus XP from achievements
 */
export function calculateAchievementXP(logs, stats) {
    let totalXP = 0;
    ACHIEVEMENT_BRANCHES.forEach(branch => {
        const value = branch.compute(logs, stats);
        branch.tiers.forEach(tier => {
            if (value >= tier.threshold) totalXP += tier.xp;
        });
    });
    return totalXP;
}
