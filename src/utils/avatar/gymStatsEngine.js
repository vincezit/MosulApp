import { adaptivePhysique, avatarShares, trainingDay } from './adaptivePhysique.js';
import { MUSCLES } from './muscleScores.js';
import { CORE_EXERCISES } from '../constants.js';
/**
 * gymStatsEngine.js
 * Pure data, hypertrophy physique math, and proven-max engine for the Mobile 3D Gym.
 *
 * Rules:
 * - Proven maxes use ONLY actual lifted weights (weight > 0 && reps >= 1). NEVER e1RM formulas.
 * - Zero Three.js dependencies so importing this module adds no 3D bundle cost.
 */

import { getExerciseMetadata, getLiftKey } from '../helpers.js';
import { getCurrentLeagueTier } from '../leagueSystem.js';
import { ALL_RANKS } from '../gamificationData.js';
import { publicUrl } from '../publicUrl.js';
import {
    DEFAULT_GYM_HEAD_CONFIG,
    getSavedGymAvatarState,
    normalizeGender,
    normalizeSkinTone,
    normalizeHeadConfig,
    deserializeGymAvatarState,
} from './avatarStore.js';

const normalizeName = name => String(name).trim().toLowerCase().replace(/[-_\s]+/g, ' ');
const builtIns = new Map(CORE_EXERCISES.map(ex => [normalizeName(ex.name), ex]));

const IGNORED_LOG_TYPES = new Set([
    'rest',
    'skip',
    'run',
    'cycle',
    'swim',
    'row',
    'hike',
    'endurance',
    'walk',
    'cardio',
    'jury_duty',
    'versus_battle_win',
    'raid_boss_victory',
]);

const LEAGUE_COLOR_HEX = {
    bronze: '#d97706',
    silver: '#94a3b8',
    gold: '#eab308',
    platinum: '#22d3ee',
    diamond: '#e879f9',
};

const FALLBACK_HAIR_STYLES_MALE = ['short01', 'short02', 'short03', 'short04', 'afro01', 'none'];
const FALLBACK_HAIR_STYLES_FEMALE = ['bob01', 'bob02', 'ponytail01', 'braid01', 'long01', 'short02'];
const FALLBACK_HAIR_COLORS = ['#1a1a1c', '#38251a', '#633c24', '#8c3b22', '#c8a25a', '#9aa0a8'];
const FALLBACK_EYE_COLORS = ['#ffffff', '#f2e4cc', '#d4e8ff', '#d4f0dc', '#ffe3bd'];

function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

function round1(val) {
    return Math.round((Number(val) || 0) * 10) / 10;
}

/**
 * Resolve league tier color hex cleanly from tier name.
 */
export function getLeagueColorHex(tierName = 'Bronze') {
    const key = String(tierName || 'Bronze').trim().toLowerCase();
    return LEAGUE_COLOR_HEX[key] || LEAGUE_COLOR_HEX.bronze;
}

/**
 * Normalize an exercisesMap input (Array, Map, or plain Object) into a fast lookup helper.
 */
function createExerciseLookup(exercisesMap) {
    if (!exercisesMap) return () => null;
    if (Array.isArray(exercisesMap)) {
        const byLower = new Map();
        for (const ex of exercisesMap) {
            if (ex && ex.name) {
                byLower.set(String(ex.name).toLowerCase().trim(), ex);
            }
        }
        return (name) => (name ? byLower.get(String(name).toLowerCase().trim()) || null : null);
    }
    if (typeof exercisesMap === 'object') {
        const byLower = new Map();
        for (const [k, v] of exercisesMap instanceof Map ? exercisesMap : Object.entries(exercisesMap)) {
            byLower.set(String(k).toLowerCase().trim(), v);
            if (v && v.name) {
                byLower.set(String(v.name).toLowerCase().trim(), v);
            }
        }
        return (name) => (name ? byLower.get(String(name).toLowerCase().trim()) || null : null);
    }
    return () => null;
}

/**
 * Flatten workoutHistory into normalized exercise log entries:
 *   { exerciseName, timestamp, type, sets }
 * Supports both flat exercise logs (StrengthOptiApp default) and nested session logs ({ exercises: [...] }).
 */
function flattenWorkoutEntries(workoutHistory) {
    if (!Array.isArray(workoutHistory) || workoutHistory.length === 0) return [];
    const entries = [];

    for (const log of workoutHistory) {
        if (!log || typeof log !== 'object' || log.status === 'pending' || log.isExcluded) continue;
        const logType = String(log.type || 'strength').toLowerCase().trim();
        if (log.isRun || IGNORED_LOG_TYPES.has(logType)) continue;

        const ts = resolveTimestamp(log);

        // Nested workout session format: { exercises: [{ name, sets }] }
        if (Array.isArray(log.exercises) && log.exercises.length > 0) {
            for (const ex of log.exercises) {
                if (!ex || typeof ex !== 'object' || ex.isExcluded || ex.status === 'pending') continue;
                const exType = String(ex.type || logType).toLowerCase().trim();
                if (ex.isRun || IGNORED_LOG_TYPES.has(exType)) continue;
                const exName = ex.exercise || ex.name || '';
                if (!exName || !Array.isArray(ex.sets) || ex.sets.length === 0) continue;
                entries.push({
                    exerciseName: String(exName).trim(),
                    timestamp: resolveTimestamp(ex) || ts,
                    type: exType,
                    sets: ex.sets,
                });
            }
            continue;
        }

        // Standard flat exercise log format: { exercise, sets, timestamp, type }
        const exName = log.exercise || log.name || '';
        if (!exName || !Array.isArray(log.sets) || log.sets.length === 0) continue;
        entries.push({
            exerciseName: String(exName).trim(),
            timestamp: ts,
            type: logType,
            sets: log.sets,
        });
    }

    return entries;
}

function resolveTimestamp(obj) {
    if (!obj) return 0;
    const rawTs = Number(obj.timestamp);
    if (Number.isFinite(rawTs) && rawTs > 0) return rawTs;
    if (obj.date) {
        const parsed = Date.parse(obj.date);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (obj.created_at) {
        const parsed = Date.parse(obj.created_at);
        if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return 0;
}

function getEquipmentList(exObj) {
    if (!exObj || !exObj.equipment) return [];
    if (Array.isArray(exObj.equipment)) {
        return exObj.equipment.map((e) => String(e).toLowerCase().trim());
    }
    if (typeof exObj.equipment === 'string') {
        return [exObj.equipment.toLowerCase().trim()];
    }
    return [];
}

/**
 * Strict barbell squat detector (excludes dumbbell, smith, goblet, hack, split, bodyweight, machine).
 */
function isBarbellSquat(name, exObj = null) {
    const lower = String(name || '').toLowerCase().trim();
    if (!lower.includes('squat')) return false;

    const eq = getEquipmentList(exObj);
    if (eq.length > 0 && !eq.includes('barbell')) return false;

    if (/\b(dumbbell|dumbbells|db|dumbell|smith|goblet|hack|split|bulgarian|pistol|bodyweight|bw|air|jump|sissy|belt|machine|cable|kettlebell|kb|zercher|landmine|pendulum|single[\s-]?leg)\b/i.test(lower)) {
        return false;
    }

    const key = getLiftKey(lower);
    if (
        key === 'squat' ||
        key === 'back_squat' ||
        key === 'barbell_squat' ||
        key === 'front_squat' ||
        key === 'safety_bar_squat' ||
        key === 'low_bar_squat' ||
        key === 'high_bar_squat' ||
        key === 'pause_squat' ||
        key === 'paused_squat' ||
        key === 'box_squat'
    ) {
        return true;
    }

    return /^((barbell|bb|back|front|low[\s-]?bar|high[\s-]?bar|pause[d]?|box|safety[\s-]?bar|ssb|competition|comp)\s+)*squat(\s*\((high[\s-]?bar|low[\s-]?bar|barbell|back|front|paused?|comp(etition)?)\))?$/i.test(lower);
}

/**
 * Strict barbell bench press detector (excludes dumbbell, smith, machine, cable, bodyweight, incline/decline/floor).
 */
function isBarbellBench(name, exObj = null) {
    const lower = String(name || '').toLowerCase().trim();
    if (!lower.includes('bench') && !lower.includes('spoto') && !lower.includes('larsen')) return false;

    const eq = getEquipmentList(exObj);
    if (eq.length > 0 && !eq.includes('barbell')) return false;

    if (/\b(dumbbell|dumbbells|db|dumbell|smith|machine|cable|band|kettlebell|kb|bodyweight|bw|incline|decline|floor|dip|push[\s-]?up|fly|flye|pec|chest[\s-]?press)\b/i.test(lower)) {
        return false;
    }

    const key = getLiftKey(lower);
    if (
        key === 'bench' ||
        key === 'bench_press' ||
        key === 'barbell_bench' ||
        key === 'barbell_bench_press' ||
        key === 'flat_bench_press' ||
        key === 'close_grip_bench' ||
        key === 'close_grip_bench_press' ||
        key === 'pause_bench' ||
        key === 'paused_bench_press' ||
        key === 'larsen_press' ||
        key === 'spoto_press'
    ) {
        return true;
    }

    return /^((barbell|bb|flat|pause[d]?|close[\s-]?grip|wide[\s-]?grip|competition|comp)\s+)*bench(\s+press)?(\s*\((flat|barbell|close[\s-]?grip|wide[\s-]?grip|paused?|comp(etition)?)\))?$/i.test(lower);
}

/**
 * Strict barbell deadlift detector (excludes dumbbell, smith, kettlebell, RDL, stiff-leg, rack pull, trap/hex bar).
 */
function isBarbellDeadlift(name, exObj = null) {
    const lower = String(name || '').toLowerCase().trim();
    if (!lower.includes('deadlift')) return false;

    const eq = getEquipmentList(exObj);
    if (eq.length > 0 && !eq.includes('barbell')) return false;

    if (/\b(dumbbell|dumbbells|db|dumbell|smith|machine|cable|kettlebell|kb|bodyweight|bw|romanian|rdl|stiff[\s-]?leg(ged)?|sldl|straight[\s-]?leg|rack|block|trap[\s-]?bar|hex[\s-]?bar|single[\s-]?leg|suitcase|landmine)\b/i.test(lower)) {
        return false;
    }

    const key = getLiftKey(lower);
    if (
        key === 'deadlift' ||
        key === 'conventional_deadlift' ||
        key === 'sumo_deadlift' ||
        key === 'barbell_deadlift' ||
        key === 'pause_deadlift' ||
        key === 'paused_deadlift' ||
        key === 'deficit_deadlift'
    ) {
        return true;
    }

    return /^((barbell|bb|conventional|sumo|pause[d]?|deficit|competition|comp)\s+)*deadlift(\s*\((conventional|sumo|barbell|paused?|deficit|comp(etition)?)\))?$/i.test(lower);
}

/**
 * Detects whether an exercise is a dumbbell exercise (single-dumbbell load).
 */
function isDumbbellExercise(name, exObj = null) {
    const lower = String(name || '').toLowerCase().trim();
    if (!lower) return false;

    // Exclude barbell/smith/machine/cable overrides if name explicitly states them
    if (/\b(barbell|bb|smith|cable|machine|ez[\s-]?bar)\b/i.test(lower)) {
        return false;
    }

    if (/\b(dumbbell|dumbbells|dumbell|dumbells|db|dbs)\b/i.test(lower)) {
        return true;
    }

    const eq = getEquipmentList(exObj);
    if (eq.includes('dumbbell') && !eq.includes('barbell')) {
        return true;
    }

    return false;
}

/**
 * Compute strictly PROVEN lifted maximums from workout history.
 * Uses ONLY actual lifted weights (weight > 0 && reps >= 1). NEVER e1RM formulas.
 *
 * @param {Array} workoutHistory
 * @param {Array|Map|Object|null} [exercisesMap=null]
 * @returns {{ squatKg: number, benchKg: number, deadliftKg: number, maxDumbbellKg: number }}
 */
export function computeProvenMaxes(workoutHistory, exercisesMap = null) {
    const entries = flattenWorkoutEntries(workoutHistory);
    const lookup = createExerciseLookup(exercisesMap);

    let squatKg = 0;
    let benchKg = 0;
    let deadliftKg = 0;
    let maxDumbbellKg = 0;

    for (const entry of entries) {
        const exObj = lookup(entry.exerciseName);
        const matchSquat = isBarbellSquat(entry.exerciseName, exObj);
        const matchBench = !matchSquat && isBarbellBench(entry.exerciseName, exObj);
        const matchDeadlift = !matchSquat && !matchBench && isBarbellDeadlift(entry.exerciseName, exObj);
        const matchDumbbell = !matchSquat && !matchBench && !matchDeadlift && isDumbbellExercise(entry.exerciseName, exObj);

        if (!matchSquat && !matchBench && !matchDeadlift && !matchDumbbell) continue;

        for (const set of entry.sets) {
            if (!set || typeof set !== 'object') continue;
            if (set.completed === false) continue;

            const weight = Number(set.weight);
            const reps = Number(set.reps);
            if (!Number.isFinite(weight) || !Number.isFinite(reps)) continue;
            if (weight <= 0 || reps < 1) continue;

            if (matchSquat && weight <= 600 && weight > squatKg) {
                squatKg = weight;
            } else if (matchBench && weight <= 450 && weight > benchKg) {
                benchKg = weight;
            } else if (matchDeadlift && weight <= 600 && weight > deadliftKg) {
                deadliftKg = weight;
            } else if (matchDumbbell && weight <= 200 && weight > maxDumbbellKg) {
                maxDumbbellKg = weight;
            }
        }
    }

    return {
        squatKg: round1(squatKg),
        benchKg: round1(benchKg),
        deadliftKg: round1(deadliftKg),
        maxDumbbellKg: round1(maxDumbbellKg),
    };
}

function isBodyweightExercise(exerciseName, logType, set, meta) {
    if (logType === 'bodyweight' || set?.type === 'bodyweight' || meta?.category === 'bodyweight') {
        return true;
    }
    return /\b(pull[\s-]?up|chin[\s-]?up|push[\s-]?up|dip|muscle[\s-]?up|pistol|inverted\s*row|bodyweight)\b/i.test(exerciseName);
}

/**
 * Map composite hypertrophy score (0..100) to discrete 3D body morph step (1..10).
 * Calibration:
 *   Beginner: 1..2
 *   Late Beginner / Early Int: 3..4
 *   Intermediate: 5..6
 *   Advanced: 7..8
 *   Elite Long-Term (Hulk / Semi-Hulk): 9..10
 */
function scoreToStep(score) {
    const s = clamp(Number(score) || 0, 0, 100);
    if (s < 12) return 1;
    if (s < 24) return 2;
    if (s < 36) return 3;
    if (s < 48) return 4;
    if (s < 60) return 5;
    if (s < 71) return 6;
    if (s < 80) return 7;
    if (s < 88) return 8;
    if (s < 94) return 9;
    return 10;
}

/**
 * Classify upper vs lower physique balance into a human-readable badge label.
 */
function computeImbalanceLabel(upperStep, lowerStep) {
    if (upperStep <= 1 && lowerStep <= 1) return 'Starter Physique';
    const diff = upperStep - lowerStep;
    if (diff >= 3) return 'Skip-Leg-Day Alert';
    if (diff === 2) return 'Upper Dominant';
    if (diff <= -3) return 'Leg Specialist';
    if (diff === -2) return 'Lower Dominant';
    return 'Balanced Physique';
}

/**
 * Combine top compound strength pillar scores (0..100 each) fairly:
 * - 2+ compounds: 65% primary + 35% secondary
 * - 1 compound: 85% of that compound (encourages well-rounded compound development)
 */
function combineCompoundScores(scores) {
    const valid = scores.filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => b - a);
    if (valid.length === 0) return 0;
    if (valid.length === 1) return clamp(valid[0] * 0.85, 0, 100);
    return clamp(valid[0] * 0.65 + valid[1] * 0.35, 0, 100);
}

function ratioToStrengthScore(actualKg, bw, eliteRatio) {
    if (actualKg <= 0 || bw <= 0 || eliteRatio <= 0) return 0;
    const ratio = actualKg / bw;
    const normalized = clamp(ratio / eliteRatio, 0, 1);
    return 100 * Math.pow(normalized, 1.05);
}

/**
 * Compute independent Upper & Lower hypertrophy physique scores and 1..10 body steps.
 *
 * @param {Array} workoutHistory
 * @param {Object} [options]
 * @param {number} [options.bodyweight=75]
 * @param {'male'|'female'} [options.gender='male']
 * @param {Array|Map|Object|null} [options.exercisesMap=null]
 * @param {number} [options.now=Date.now()]
 * @returns {{
 *   muscleScores: Record<string,number>,
 *   muscleCondition: Record<string,number>,
 *   upperStep: number,
 *   lowerStep: number,
 *   upperScore: number,
 *   lowerScore: number,
 *   upperBreakdown: { volume: number, strength: number, consistency: number, activeWeeks: number },
 *   lowerBreakdown: { volume: number, strength: number, consistency: number, activeWeeks: number },
 *   imbalanceLabel: string
 * }}
 */
export function computeHypertrophyPhysique(workoutHistory, options = {}) {
    const bw = clamp(Number(options.bodyweight) > 0 ? Number(options.bodyweight) : 75, 40, 150);
    const gender = normalizeGender(options.gender);
    const isFemale = gender === 'female';
    const now = Number.isFinite(Number(options.now)) ? Number(options.now) : Date.now();
    const lookup = createExerciseLookup(options.exercisesMap);

    const entries = flattenWorkoutEntries(workoutHistory);
    const today = trainingDay(now);
    const days = Object.fromEntries(MUSCLES.map(k => [k, new Map()]));
    const benchmarks = {};
    const moves = new Map();
    for (const entry of entries) {
        const exName = entry.exerciseName;
        const day = entry.timestamp ? trainingDay(entry.timestamp) : today;
        if (day > today) continue;
        if (!moves.has(exName)) {
            const exObj = lookup(exName);
            const meta = exObj || builtIns.get(normalizeName(exName)) || getExerciseMetadata(exName);
            const shares = avatarShares(exName, exObj?.muscles || builtIns.get(normalizeName(exName))?.muscles);
            const overhead = /\b(overhead\s*press|military\s*press|strict\s*press|ohp)\b/i.test(exName)
                && !/\b(dumbbell|db|machine|smith|cable)\b/i.test(exName);
            const benchmark = isBarbellBench(exName,exObj) ? ['chest',1.75,450]
                : isBarbellSquat(exName,exObj) ? ['quads',2.15,600]
                : isBarbellDeadlift(exName,exObj) ? ['hamstrings',2.55,600]
                : overhead ? ['front_delt',1.05,300] : null;
            moves.set(exName, {meta,shares,benchmark});
        }
        const {meta,shares,benchmark} = moves.get(exName);
        if (!shares.size || IGNORED_LOG_TYPES.has(String(meta?.category).toLowerCase())) continue;
        for (const set of entry.sets) {
            if (!set || typeof set !== 'object') continue;
            if (set.completed === false || set.isWarmup || set.warmup || /^warm[- ]?up$/i.test(set.type)) continue;

            const weight = Number(set.weight) || 0;
            const reps = Number(set.reps) || 0;
            const rpe = Number(set.rpe);

            if (!Number.isFinite(reps) || reps < 1 || reps > 45 || !Number.isFinite(weight) || weight > 1000 || weight < 0) continue;

            const isBw = isBodyweightExercise(exName, entry.type, set, meta);
            if (!isBw && weight <= 0) continue;
            if (isBw && weight <= 0 && reps < 3) continue;

            // Reject junk low-effort warmup-like sets if RPE is explicitly logged below 5
            if (Number.isFinite(rpe) && rpe > 0 && rpe < 5) continue;

            for (const [muscle, dose] of shares) {
                const history = days[muscle];
                history.set(day, (history.get(day) || 0) + dose);
                if (benchmark && muscle === benchmark[0] && weight <= benchmark[2]) {
                    const mult = isFemale ? (muscle === 'quads' || muscle === 'hamstrings' ? .77 : .66) : 1;
                    benchmarks[muscle] = Math.max(benchmarks[muscle] || 0, ratioToStrengthScore(weight, bw, benchmark[1] * mult));
                }
            }

        }
    }
    const result = adaptivePhysique(days,today,benchmarks);
    const upperStep = scoreToStep(result.upperScore);
    const lowerStep = scoreToStep(result.lowerScore);
    return {...result,upperStep,lowerStep,imbalanceLabel:computeImbalanceLabel(upperStep,lowerStep)};
}

/**
 * Resolve rank object { id, name, imageUrl } from rankInfo / userProfile / stats.
 */
function resolveRankObject(rankInfo, fallbackObj = null) {
    const src = rankInfo || fallbackObj || {};
    const rawLogoId = src.logoId ?? src.id ?? fallbackObj?.logoId ?? null;
    const numericId = Number(rawLogoId);
    const matchedRank = Number.isFinite(numericId)
        ? ALL_RANKS.find((r) => r.logoId === numericId)
        : ALL_RANKS.find((r) => r.id === rawLogoId || r.rankName === src.rankName || r.rankName === src.name);

    const resolvedLogoId = Number.isFinite(numericId) && numericId > 0
        ? Math.round(numericId)
        : (matchedRank?.logoId || 1);
    const logoId = Math.min(255, Math.max(1, Number(resolvedLogoId) || 1));

    const name = src.rankName || src.name || matchedRank?.rankName || fallbackObj?.rankName || 'Dormant Virus';
    const imageUrl = publicUrl(`ranks/${logoId}.webp`);

    return {
        id: logoId,
        name,
        imageUrl,
    };
}

/**
 * Resolve league object { tierName, standing, colorHex } from leagueInfo / userProfile / stats.
 */
function resolveLeagueObject(leagueInfo, fallbackObj = null) {
    const src = leagueInfo || {};
    const tierName = src.tierName || src.name || fallbackObj?.leagueTier || fallbackObj?.tierName || getCurrentLeagueTier() || 'Bronze';
    const rawStanding = Number(src.standing ?? src.rank ?? fallbackObj?.standing ?? fallbackObj?.leagueRank ?? 1);
    const standing = Number.isFinite(rawStanding) && rawStanding >= 1 ? Math.round(rawStanding) : 1;
    const colorHex = src.colorHex || getLeagueColorHex(tierName);

    return {
        tierName,
        standing,
        colorHex,
    };
}

// Keep a single exact dependency snapshot in memory. Never persist raw sets or
// exercise metadata alongside the compact public token, even in a cache key.
let metricsCache;
export function workoutMetricsKey(workoutHistory, bodyweight, gender, exercisesMap, now) {
    const lookup = createExerciseLookup(exercisesMap);
    const entries = flattenWorkoutEntries(workoutHistory);
    const exercises = [...new Set(entries.map(e => e.exerciseName))].map(name => {
        const ex = lookup(name);
        return [name, ex?.category, ex?.muscles, ex?.equipment];
    });
    return JSON.stringify(['gym-v4', trainingDay(now), bodyweight, gender, entries, exercises]);
}

export function getCachedWorkoutMetrics(workoutHistory, bodyweight, gender, exercisesMap, now) {
    const key = workoutMetricsKey(workoutHistory, bodyweight, gender, exercisesMap, now);
    if (metricsCache?.key !== key) {
        metricsCache = {
            key,
            provenMaxes: computeProvenMaxes(workoutHistory, exercisesMap),
            physique: computeHypertrophyPhysique(workoutHistory, { bodyweight, gender, exercisesMap, now }),
        };
    }
    return metricsCache;
}

export function buildLocalGymProfile({
    now = Date.now(),
    workoutHistory = [],
    userProfile = {},
    rankInfo = null,
    leagueInfo = null,
    avatarState = null,
    metrics = null,
    exercisesMap = null,
} = {}) {
    const saved = avatarState ? {
        gender: normalizeGender(avatarState.gender ?? userProfile?.gender),
        skinTone: normalizeSkinTone(avatarState.skinTone),
        headConfig: normalizeHeadConfig(avatarState.headConfig),
    } : getSavedGymAvatarState();

    const gender = normalizeGender(avatarState?.gender ?? saved.gender ?? userProfile?.gender);
    const skinTone = normalizeSkinTone(avatarState?.skinTone ?? saved.skinTone);
    const headConfig = normalizeHeadConfig(avatarState?.headConfig ?? saved.headConfig);

    const bodyweight = Number(userProfile?.bodyweight ?? userProfile?.weight ?? 75) || 75;
    const { provenMaxes, physique } = metrics ?? getCachedWorkoutMetrics(
        workoutHistory,
        bodyweight,
        gender,
        exercisesMap,
        now
    );

    const userId = String(userProfile?.id || userProfile?.user_id || userProfile?.pubkey || 'local-self');
    const displayName = String(userProfile?.displayName || userProfile?.name || userProfile?.username || 'You');

    return {
        userId,
        displayName,
        isSelf: true,
        gender,
        skinTone,
        headConfig,
        upperStep: physique.upperStep,
        lowerStep: physique.lowerStep,
        hypertrophy: {
            muscleScores: physique.muscleScores,
            muscleCondition: physique.muscleCondition,
            upperScore: physique.upperScore,
            lowerScore: physique.lowerScore,
            upperBreakdown: physique.upperBreakdown,
            lowerBreakdown: physique.lowerBreakdown,
            imbalanceLabel: physique.imbalanceLabel,
        },
        provenMaxes,
        rank: resolveRankObject(rankInfo, userProfile),
        league: resolveLeagueObject(leagueInfo, userProfile),
    };
}

/**
 * Deterministic 32-bit FNV-1a hash for generating stable fallback friend avatars.
 */
function hashString(str) {
    let h = 2166136261;
    const s = String(str || 'lifter');
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return h >>> 0;
}

function buildDeterministicFallbackAppearance(seedStr, preferredGender = null) {
    const h1 = hashString(seedStr);
    const h2 = hashString(`${seedStr}_morph`);
    const h3 = hashString(`${seedStr}_color`);

    const gender = preferredGender
        ? normalizeGender(preferredGender)
        : ((h1 % 5) === 0 ? 'female' : 'male');

    const skinTone = Math.round((0.14 + ((h1 % 100) / 100) * 0.72) * 1000) / 1000;
    const hairList = gender === 'female' ? FALLBACK_HAIR_STYLES_FEMALE : FALLBACK_HAIR_STYLES_MALE;
    const hairStyle = hairList[h2 % hairList.length];
    const hairColor = FALLBACK_HAIR_COLORS[h3 % FALLBACK_HAIR_COLORS.length];
    const eyeColor = FALLBACK_EYE_COLORS[(h3 >> 4) % FALLBACK_EYE_COLORS.length];

    const unit = (shift) => (((h2 >> shift) & 0xff) / 255);

    const headConfig = normalizeHeadConfig({
        enabled: true,
        hairStyle,
        hairColor,
        eyeColor,
        morphs: {
            ...DEFAULT_GYM_HEAD_CONFIG.morphs,
            masculine: gender === 'male' ? round1(0.45 + unit(0) * 0.4) : 0.0,
            feminine: gender === 'female' ? round1(0.50 + unit(0) * 0.35) : 0.0,
            head_square: round1(unit(4) * 0.45),
            head_round: round1(unit(8) * 0.35),
            jaw_wide: round1((gender === 'male' ? 0.1 : -0.15) + unit(12) * 0.35),
            chin_strong: round1((gender === 'male' ? 0.1 : -0.1) + unit(16) * 0.35),
            cheekbones: round1(0.15 + unit(20) * 0.45),
            nose_wide: round1(-0.15 + unit(2) * 0.35),
            nose_long: round1(-0.1 + unit(6) * 0.3),
            eye_size: round1(-0.1 + unit(10) * 0.35),
            mouth_wide: round1(-0.1 + unit(14) * 0.3),
            lips_full: round1(-0.1 + unit(18) * 0.35),
        },
    });

    return { gender, skinTone, headConfig };
}

/**
 * Keep estimated maxes and unitless strength ratios off the equipment.
 * Older logs may store actual weight in either a nested or flat field.
 */
function extractFriendLiftKg(stats, keys) {
    if (!stats || typeof stats !== 'object') return 0;
    const maps = [stats.provenMaxes, stats.user1RM].filter(Boolean);
    let best = 0;

    for (const map of maps) {
        for (const k of keys) {
            const entry = map[k];
            if (!entry) continue;
            let kg = 0;
            if (map === stats.provenMaxes && typeof entry === 'number' && Number.isFinite(entry)) {
                kg = entry;
            } else if (typeof entry === 'object') {
                const actualW = Number(entry.actual?.weight ?? entry.weight);
                if (Number.isFinite(actualW) && actualW > 0) {
                    kg = actualW;
                }
            }
            if (kg > best && kg <= 600) best = kg;
        }
    }
    return round1(best);
}

/**
 * Build a complete GymProfileData contract for a friend / rival object.
 * Uses synced `gym_avatar_state` if present; otherwise gracefully derives all fields
 * from whatever stats the friend object has, plus a deterministic fallback headConfig.
 */
export function buildFriendGymProfile(friendObj = {}) {
    const f = friendObj && typeof friendObj === 'object' ? friendObj : {};
    const stats = f.stats && typeof f.stats === 'object' ? f.stats : f;

    const userId = String(f.id || f.user_id || f.pubkey || stats.pubkey || 'friend');
    const displayName = String(f.displayName || f.name || f.username || stats.name || 'Lifter');

    const rawSynced = f.gym_avatar_state || f.gymAvatarState || stats.gym_avatar_state || stats.gymAvatarState || null;
    const synced = deserializeGymAvatarState(rawSynced);

    const fallbackAppearance = buildDeterministicFallbackAppearance(
        `${userId}:${displayName}`,
        synced?.gender || f.gender || stats.gender || null
    );

    const gender = synced?.gender || fallbackAppearance.gender;
    const skinTone = synced?.skinTone !== undefined ? synced.skinTone : fallbackAppearance.skinTone;
    const headConfig = synced?.headConfig || fallbackAppearance.headConfig;

    // Proven maxes: prefer synced, else derive from friend stats
    const derivedProvenMaxes = {
        squatKg: extractFriendLiftKg(stats, ['squatKg', 'squat', 'Squat', 'back_squat']),
        benchKg: extractFriendLiftKg(stats, ['benchKg', 'bench', 'Bench Press', 'bench_press']),
        deadliftKg: extractFriendLiftKg(stats, ['deadliftKg', 'deadlift', 'Deadlift', 'conventional_deadlift']),
        maxDumbbellKg: extractFriendLiftKg(stats, ['maxDumbbellKg', 'db_bench', 'dumbbell_bench', 'incline_db_bench', 'dumbbell_row']),
    };

    const provenMaxes = synced?.provenMaxes || derivedProvenMaxes;

    // Hypertrophy: prefer synced, else derive gracefully from friend's level/strength/volume/adherence
    let upperStep;
    let lowerStep;
    let hypertrophy;

    if (synced?.hypertrophy) {
        upperStep = synced.upperStep || scoreToStep(synced.hypertrophy.upperScore || 0);
        lowerStep = synced.lowerStep || scoreToStep(synced.hypertrophy.lowerScore || 0);
        hypertrophy = {
            muscleScores: synced.hypertrophy.muscleScores,
            muscleCondition: synced.hypertrophy.muscleCondition,
            upperScore: synced.hypertrophy.upperScore,
            lowerScore: synced.hypertrophy.lowerScore,
            upperBreakdown: synced.hypertrophy.upperBreakdown,
            lowerBreakdown: synced.hypertrophy.lowerBreakdown,
            imbalanceLabel: synced.hypertrophy.imbalanceLabel || computeImbalanceLabel(upperStep, lowerStep),
        };
    } else {
        const bw = clamp(Number(stats.bodyweight || f.bodyweight || 75) || 75, 40, 150);
        const isFemale = gender === 'female';
        const upperMult = isFemale ? 0.66 : 1.0;
        const lowerMult = isFemale ? 0.77 : 1.0;

        const level = Math.max(1, Number(stats.level || f.level || 1));
        const lifetimeVol = Math.max(0, Number(stats.lifetimeVolume || f.lifetimeVolume || 0));
        const adherence = clamp(Number(stats.adherence ?? f.adherence ?? 60) || 0, 0, 100);
        const hardSets = Math.max(0, Number(stats.hardSets30 ?? stats.hardSets ?? f.hardSets ?? 0));

        // Estimate chronic volume tenure from lifetimeVolume / level
        const baseVolume = clamp(
            lifetimeVol > 0
                ? 100 * (1 - Math.exp(-lifetimeVol / 450000))
                : 100 * (1 - Math.exp(-(level * 12) / 280)),
            0,
            100
        );
        const estWeeks = Math.max(1, Math.round((baseVolume / 100) * 78));

        const upperStr = provenMaxes.benchKg > 0
            ? ratioToStrengthScore(provenMaxes.benchKg, bw, 1.75 * upperMult)
            : baseVolume * 0.85;

        const lowerStr = (provenMaxes.squatKg > 0 || provenMaxes.deadliftKg > 0)
            ? combineCompoundScores([
                ratioToStrengthScore(provenMaxes.squatKg, bw, 2.15 * lowerMult),
                ratioToStrengthScore(provenMaxes.deadliftKg, bw, 2.55 * lowerMult),
            ])
            : baseVolume * 0.80;

        const consistency = round1(clamp(
            hardSets > 0 ? Math.min(100, (hardSets / 40) * 100) : adherence * 0.85,
            0,
            100
        ));

        const upperScore = round1(clamp(baseVolume * 0.45 + upperStr * 0.35 + consistency * 0.20, 0, 100));
        const lowerScore = round1(clamp(baseVolume * 0.45 + lowerStr * 0.35 + consistency * 0.20, 0, 100));

        upperStep = synced?.upperStep || scoreToStep(upperScore);
        lowerStep = synced?.lowerStep || scoreToStep(lowerScore);

        hypertrophy = {
            upperScore,
            lowerScore,
            upperBreakdown: {
                volume: round1(baseVolume),
                strength: round1(upperStr),
                consistency,
                activeWeeks: estWeeks,
            },
            lowerBreakdown: {
                volume: round1(baseVolume),
                strength: round1(lowerStr),
                consistency,
                activeWeeks: estWeeks,
            },
            imbalanceLabel: computeImbalanceLabel(upperStep, lowerStep),
        };
    }

    if (synced?.upperStep && !synced.hypertrophy) hypertrophy.upperScore = (upperStep - 1) * 100 / 9;
    if (synced?.lowerStep && !synced.hypertrophy) hypertrophy.lowerScore = (lowerStep - 1) * 100 / 9;
    const rank = resolveRankObject(synced?.rank || f.rank || stats.rank, stats);
    const league = synced?.league || resolveLeagueObject(f.league || stats.league, {
        leagueTier: f.leagueTier || stats.leagueTier || 'Bronze',
        standing: f.standing ?? f.rankPosition ?? stats.standing ?? 1,
    });

    return {
        userId,
        displayName,
        isSelf: false,
        gender,
        skinTone,
        headConfig,
        upperStep,
        lowerStep,
        hypertrophy,
        provenMaxes,
        rank,
        league,
    };
}
