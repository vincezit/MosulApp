import {
    getLiftKey,
    normalizeExerciseName,
    getExerciseMetadata,
    calculateE1RM,
    calculatePersonalizedK,
    updateRollingK,
    getExerciseDefaultK,
    calculateOptimization1RM,
    calculateCompetitive1RM,
    toLocalDateStr,
    K_MODEL_VERSION
} from './helpers.js';
import {
    createPoolState,
    createBiologicalParams,
    advancePools,
    depletePoolsFromSet,
    computePoolDiscount,
    resolveEffectiveRest,
    applyReadinessToPools,
    projectPoolsToLegacyFatigue,
    updateBiologicalParams
} from './fatigue/biologicalBudgets.js';
import { processSession } from './mhe/mheProgression.js';
import { calculateTotalXP } from './gamification.js';
import { calculateLevel } from './XPUtils.js';

const MS_PER_DAY = 86400000;
const EXCLUDED_WORKOUT_TYPES = new Set([
    'skip',
    'rest',
    'raid_boss_victory',
    'jury_duty',
    'versus_battle_win'
]);
const ENDURANCE_TYPES = new Set([
    'run',
    'cycle',
    'swim',
    'row',
    'hike',
    'endurance',
    'cardio'
]);

const isValidPositiveNumber = (val) => {
    const n = Number(val);
    return Number.isFinite(n) && n > 0;
};

const getLogType = (log) => String(log?.type || '').toLowerCase().trim();

const isEnduranceLog = (log) => {
    if (!log || typeof log !== 'object') return false;
    const t = getLogType(log);
    if (ENDURANCE_TYPES.has(t) || Boolean(log.isRun)) return true;
    const name = log.exercise || log.name || '';
    if (!name) return false;
    const cat = String(getExerciseMetadata(name)?.category || '').toLowerCase();
    return cat === 'endurance';
};

const getEnduranceDistance = (log) => {
    const topDist = Number(log?.distance);
    if (Number.isFinite(topDist) && topDist > 0) return topDist;
    if (!Array.isArray(log?.sets) || log.sets.length === 0) return 0;
    return log.sets.reduce((sum, s) => {
        const d = Number(s?.distance ?? s?.weight ?? 0);
        return sum + (Number.isFinite(d) && d > 0 ? d : 0);
    }, 0);
};

const getEnduranceDurationMinutes = (log, set = null) => {
    const rawSetDur = Number(set?.duration ?? set?.reps ?? 0);
    if (Number.isFinite(rawSetDur) && rawSetDur > 0) {
        return rawSetDur > 300 ? rawSetDur / 60 : rawSetDur;
    }
    const rawSetSecs = Number(set?.durationSeconds ?? 0);
    if (Number.isFinite(rawSetSecs) && rawSetSecs > 0) return rawSetSecs / 60;

    const topDur = Number(log?.duration ?? 0);
    if (Number.isFinite(topDur) && topDur > 0) {
        return topDur > 300 ? topDur / 60 : topDur;
    }
    const topSecs = Number(log?.durationSeconds ?? 0);
    if (Number.isFinite(topSecs) && topSecs > 0) return topSecs / 60;

    const dist = Number(set?.distance ?? set?.weight ?? log?.distance ?? 0);
    if (Number.isFinite(dist) && dist > 0) {
        const sport = String(log?.sportType || log?.type || '').toLowerCase();
        if (sport === 'cycle') return dist * 3;
        if (sport === 'swim') return dist * 20;
        return dist * 6;
    }
    return 0;
};

const resolveEnduranceRpe = (rawRpe) => {
    const r = Number(rawRpe);
    if (!Number.isFinite(r) || r <= 0) return 5.9; // Zone 2 default (3.5 + 2 * 1.2)
    return Math.min(10, Math.max(4, r <= 5 ? 3.5 + r * 1.2 : r));
};

const resolveSportType = (log, exerciseName) => {
    const sport = String(log?.sportType || '').toLowerCase().trim();
    if (sport) return sport;
    const t = getLogType(log);
    if (t && t !== 'endurance' && t !== 'cardio' && t !== 'strength') return t;
    return String(exerciseName || 'run').toLowerCase();
};

const resolveLogOneRM = (log, user1RM, liftKey, k) => {
    const preBase = Number(log?.preSessionBase1RM);
    if (Number.isFinite(preBase) && preBase > 0) return preBase;

    const stored = user1RM?.[liftKey];
    const storedNum = typeof stored === 'object' ? Number(stored?.e1rm ?? stored?.weight ?? 0) : Number(stored ?? 0);
    if (Number.isFinite(storedNum) && storedNum > 0) return storedNum;

    let best = 0;
    if (Array.isArray(log?.sets)) {
        for (const s of log.sets) {
            if (!s || s.type === 'warmup') continue;
            const w = Number(s.weight);
            const r = Number(s.reps);
            const rpe = Number(s.rpe) || 8;
            if (Number.isFinite(w) && w > 0 && Number.isFinite(r) && r > 0 && r <= 20) {
                const est = calculateE1RM(w, r, rpe, k);
                if (est > best) best = est;
            }
        }
    }
    return best > 0 ? best : 100;
};

const sortByTimestampAsc = (items) =>
    items
        .map((log, idx) => ({ log, ts: Number(log.timestamp), idx }))
        .sort((a, b) => (a.ts !== b.ts ? a.ts - b.ts : a.idx - b.idx));

const runProcessSessionAtTimestamp = (ts, ...args) => {
    const origNow = Date.now;
    let patched = false;
    try {
        if (Number.isFinite(ts) && ts > 0) {
            Date.now = () => ts;
            patched = true;
        }
    } catch {
        patched = false;
    }
    try {
        return processSession(...args);
    } finally {
        if (patched) {
            try {
                Date.now = origNow;
            } catch {
                // ignore non-writable Date.now in locked hosts
            }
        }
    }
};

const getEffectiveSetRpe = (set) => {
    if (set?.rpe === undefined || set?.rpe === null || set?.rpe === '') return 8.0;
    const n = Number(set.rpe);
    return Number.isFinite(n) ? n : NaN;
};

const buildCleanEmptyMheState = (exerciseName, kBase, base1RM = 0, prevMhe = null) => {
    const defaultK = getExerciseDefaultK(exerciseName, kBase);
    const out = {
        observations: [],
        phase: 'linear',
        k_pers: defaultK,
        k_confidence: 0,
        k_samples: 0,
        k_model_v: K_MODEL_VERSION
    };
    if (base1RM > 0) {
        out.startingStrength = base1RM;
    }
    if (prevMhe?.sPrior > 0) {
        out.sPrior = prevMhe.sPrior;
    }
    return out;
};

const resolveStored1RMValue = (entry) => {
    if (entry && typeof entry === 'object') {
        const n = Number(entry.e1rm ?? entry.weight ?? 0);
        return Number.isFinite(n) ? n : 0;
    }
    const n = Number(entry);
    return Number.isFinite(n) ? n : 0;
};

const getDiscountLookupKey = (log, ts, liftKey) =>
    (log?.id !== undefined && log?.id !== null && log?.id !== '')
        ? String(log.id)
        : `${ts}_${liftKey}`;

/**
 * Replays biological fatigue pools and learnable biological parameters chronologically
 * over committed logs within [now - windowDays, now].
 */
export function replayBiologicalPools({
    logs = [],
    biologicalParams = null,
    userRunProfile = null,
    dailyReadiness = null,
    fatigueEnabled = true,
    now = Date.now(),
    windowDays = 14,
    user1RM = {},
    experienceLevel = 'int',
    bodyweight = 75,
    kBase = 36
} = {}) {
    const nowMs = isValidPositiveNumber(now) ? Number(now) : Date.now();
    const hasPriorReplayBuffer = Array.isArray(biologicalParams?.observationBuffer) && biologicalParams.observationBuffer.length > 0;
    let bioParams = hasPriorReplayBuffer
        ? createBiologicalParams({
            tauSlowMult: biologicalParams?.tauSlowMult,
            aerobicFitness: biologicalParams?.aerobicFitness
        })
        : createBiologicalParams(biologicalParams);
    const setDiscountsByLogId = {};

    if (!fatigueEnabled) {
        const fresh = createPoolState();
        return {
            fatiguePools: fresh,
            systemicFatigue: projectPoolsToLegacyFatigue(fresh),
            lastFatigueTimestamp: nowMs,
            biologicalParams: bioParams,
            setDiscountsByLogId
        };
    }

    const safeWindowDays = Number.isFinite(Number(windowDays)) ? Math.max(0, Number(windowDays)) : 14;
    const minTs = nowMs - safeWindowDays * MS_PER_DAY;
    const runProfile = userRunProfile || { fiveKTime: 30, weeklyVol: 0, cs: 3.5 };
    const bw = Math.max(35, Number(bodyweight) || 75);

    const eligibleLogs = (Array.isArray(logs) ? logs : []).filter((l) => {
        if (!l || typeof l !== 'object') return false;
        if (l.status === 'pending') return false;
        if (EXCLUDED_WORKOUT_TYPES.has(getLogType(l))) return false;
        const ts = Number(l.timestamp);
        return Number.isFinite(ts) && ts > 0 && ts >= minTs && ts <= nowMs;
    });

    if (eligibleLogs.length === 0) {
        const fresh = createPoolState();
        return {
            fatiguePools: fresh,
            systemicFatigue: projectPoolsToLegacyFatigue(fresh),
            lastFatigueTimestamp: nowMs,
            biologicalParams: bioParams,
            setDiscountsByLogId
        };
    }

    const sorted = sortByTimestampAsc(eligibleLogs);
    let pools = createPoolState();
    let lastTs = sorted[0].ts;
    let prevDateStr = null;

    const hasReadinessPenalty = Number(dailyReadiness?.penalty) > 0;
    const readinessDateStr = dailyReadiness?.date || toLocalDateStr(nowMs);
    const unitReadiness = hasReadinessPenalty ? applyReadinessToPools(createPoolState(), dailyReadiness) : null;

    for (const { log, ts } of sorted) {
        const curDateStr = toLocalDateStr(ts);
        const isSameSession = prevDateStr !== null && prevDateStr === curDateStr && (ts - lastTs) < 3 * 3600 * 1000;

        if (prevDateStr !== null) {
            if (!isSameSession) {
                if (ts > lastTs) {
                    const elapsedSec = (ts - lastTs) / 1000;
                    pools = advancePools(pools, elapsedSec, bioParams, { enduranceProfile: runProfile });
                }
                pools.sessionWorkLoad = 0;
                lastTs = ts;
            } else {
                const interSec = Math.max(
                    Math.max(0, (ts - lastTs) / 1000),
                    pools.sessionWorkLoad > 0 ? 240 : 0
                );
                if (interSec > 0) {
                    pools = advancePools(pools, interSec, bioParams, { enduranceProfile: runProfile });
                }
                lastTs = ts;
            }
        }

        const preLogPools = createPoolState(pools);
        const applyReadinessForLog = Boolean(unitReadiness && curDateStr === readinessDateStr);
        let workingPools = applyReadinessForLog ? applyReadinessToPools(pools, dailyReadiness) : pools;

        const exerciseName = normalizeExerciseName(log.exercise || log.name || '') || 'Squat';
        const liftKey = getLiftKey(exerciseName) || exerciseName.toLowerCase();
        const k = getExerciseDefaultK(exerciseName, kBase);

        if (isEnduranceLog(log)) {
            const sportType = resolveSportType(log, exerciseName);
            const rawSets = Array.isArray(log.sets) && log.sets.length > 0
                ? log.sets
                : [{ duration: getEnduranceDurationMinutes(log), rpe: log.rpe ?? 5 }];

            for (let i = 0; i < rawSets.length; i++) {
                const s = rawSets[i] || {};
                const durMin = getEnduranceDurationMinutes(log, s);
                if (durMin <= 0) continue;
                if (i > 0) {
                    workingPools = advancePools(workingPools, 60, bioParams, { enduranceProfile: runProfile });
                }
                const runRpe = resolveEnduranceRpe(s.rpe ?? log.rpe);
                workingPools = depletePoolsFromSet(
                    workingPools,
                    { duration: Math.max(1, durMin), reps: Math.max(1, durMin), rpe: runRpe, type: sportType },
                    100,
                    exerciseName,
                    bioParams,
                    { liftKey, experienceLevel, type: 'endurance', sportType, bodyweight: bw }
                );
            }
        } else {
            const logType = getLogType(log);
            const meta = getExerciseMetadata(exerciseName);
            const cat = String(meta?.category || '').toLowerCase();
            const isIsometric = logType === 'isometric' || cat === 'isometric';
            const isBodyweight = logType === 'bodyweight' || cat === 'bodyweight';
            const oneRM = isBodyweight
                ? (resolveLogOneRM(log, user1RM, liftKey, k) || bw)
                : resolveLogOneRM(log, user1RM, liftKey, k);

            const activeSets = (Array.isArray(log.sets) ? log.sets : []).filter((s) => {
                if (!s || typeof s !== 'object') return false;
                return Number(s.weight) > 0 || Number(s.reps) > 0 || Number(s.duration) > 0;
            });

            const perSetDiscounts = [];
            for (let i = 0; i < activeSets.length; i++) {
                const s = activeSets[i];
                if (i > 0) {
                    const prevSet = activeSets[i - 1];
                    const prevType = prevSet?.type || s.type;
                    const isPrevDensity = prevType === 'warmup' || prevType === 'drop' || prevType === 'myo' || prevType === 'partial' || prevType === 'rest_pause';
                    const prevHasTimer = Boolean(prevSet && prevSet.restTime !== null && prevSet.restTime !== undefined && Number(prevSet.restTime) > 0);
                    const restQuery = {
                        ...s,
                        reps: prevSet?.reps ?? s.reps,
                        rpe: prevSet?.rpe ?? s.rpe,
                        type: prevType,
                        targetRest: isPrevDensity ? s.targetRest : (s.targetRest ?? prevSet?.targetRest),
                        restTime: prevHasTimer ? prevSet.restTime : s.restTime,
                        restSource: prevHasTimer ? (prevSet.restSource || 'timer') : s.restSource
                    };
                    const restInfo = resolveEffectiveRest(restQuery, exerciseName, { isFirstSet: false, meta });
                    if (restInfo.restSec > 0) {
                        workingPools = advancePools(workingPools, restInfo.restSec, bioParams, { enduranceProfile: runProfile });
                    }
                }

                if (isIsometric) {
                    const holdSec = Number(s.duration ?? s.reps) || 30;
                    workingPools = depletePoolsFromSet(
                        workingPools,
                        { ...s, weight: Number(s.weight) || 0, reps: holdSec, duration: holdSec, rpe: Number(s.rpe) || 7, setType: 'isometric' },
                        oneRM,
                        exerciseName,
                        bioParams,
                        { liftKey, experienceLevel, k, type: 'isometric', bodyweight: bw, meta }
                    );
                } else {
                    const preDiscount = computePoolDiscount(workingPools, exerciseName, bioParams, { liftKey, meta }).discount;
                    perSetDiscounts.push(preDiscount);
                    const setPayload = isBodyweight
                        ? { ...s, setType: s.setType || s.type || 'bodyweight' }
                        : s;
                    workingPools = depletePoolsFromSet(
                        workingPools,
                        setPayload,
                        oneRM,
                        exerciseName,
                        bioParams,
                        {
                            liftKey,
                            experienceLevel,
                            preSetDiscount: preDiscount,
                            k,
                            type: 'strength',
                            bodyweight: bw,
                            meta
                        }
                    );
                }
            }

            if (!isIsometric && activeSets.length > 0) {
                const discountKey = getDiscountLookupKey(log, ts, liftKey);
                setDiscountsByLogId[discountKey] = {
                    discounts: perSetDiscounts,
                    preSessionBase1RM: oneRM
                };
                if (activeSets.length >= 2 && !log.isExcluded) {
                    const bioSets = activeSets.map((cs, idx) => {
                        if (idx === 0) return { ...cs, restTime: null, restSource: 'session_start' };
                        const prevCs = activeSets[idx - 1];
                        const prevType = prevCs?.type || cs?.type;
                        const isPrevDensity = prevType === 'warmup' || prevType === 'drop' || prevType === 'myo' || prevType === 'partial' || prevType === 'rest_pause';
                        return {
                            ...cs,
                            targetRest: isPrevDensity ? cs.targetRest : (cs.targetRest ?? prevCs?.targetRest),
                            restTime: prevCs?.restTime ?? null,
                            restSource: (prevCs?.restTime > 0)
                                ? (prevCs?.restSource || 'timer')
                                : 'target'
                        };
                    });
                    const nextBio = updateBiologicalParams(bioParams, bioSets, exerciseName, {
                        k,
                        increment: Number(log.increment) || 2.5,
                        experienceLevel,
                        initialPools: preLogPools,
                        interExerciseRestSec: 0,
                        dayId: log.programDay ?? log.day ?? '',
                        sessionId: log.sessionId ?? '',
                        bodyweight: bw,
                        traceId: `${log.id || ts}-${liftKey}`,
                        isReplay: true,
                        meta
                    });
                    bioParams = {
                        ...nextBio,
                        lastUpdatedAt: new Date(ts).toISOString()
                    };
                }
            }
        }

        if (applyReadinessForLog && unitReadiness) {
            if (unitReadiness.cnsChronic > 0) {
                workingPools.cnsChronic = Math.min(1.0, Math.max(0.01, workingPools.cnsChronic / unitReadiness.cnsChronic));
            }
            if (unitReadiness.axial > 0) {
                workingPools.axial = Math.min(1.0, Math.max(0.01, workingPools.axial / unitReadiness.axial));
            }
        }
        pools = workingPools;
        prevDateStr = curDateStr;
    }

    if (nowMs > lastTs) {
        pools = advancePools(pools, (nowMs - lastTs) / 1000, bioParams, { enduranceProfile: runProfile });
    }
    if (prevDateStr !== toLocalDateStr(nowMs)) {
        pools.sessionWorkLoad = 0;
    }

    return {
        fatiguePools: pools,
        systemicFatigue: projectPoolsToLegacyFatigue(pools),
        lastFatigueTimestamp: nowMs,
        biologicalParams: bioParams,
        setDiscountsByLogId
    };
}

/**
 * Replays personalized K, optimization 1RM EMA, Brzycki lifetime PR, and MHE state chronologically
 * for a single exercise across committed, non-excluded strength logs.
 */
export function replayExerciseProgression({
    exerciseName,
    logs = [],
    baseUser1RM = {},
    prevMheStates = {},
    kBase = 36,
    demographics = {}
} = {}) {
    const normInput = normalizeExerciseName(exerciseName || '');
    const liftKey = getLiftKey(normInput);
    if (!normInput || !liftKey) {
        return {
            liftKey: '',
            updated1RM: 0,
            updatedLifetimeStat: null,
            updatedMheState: null
        };
    }

    const normInputLower = normInput.toLowerCase();
    const matchingLogs = (Array.isArray(logs) ? logs : []).filter((l) => {
        if (!l || typeof l !== 'object') return false;
        if (l.status === 'pending' || l.isExcluded) return false;
        if (EXCLUDED_WORKOUT_TYPES.has(getLogType(l))) return false;
        if (isEnduranceLog(l)) return false;
        if (!Array.isArray(l.sets) || l.sets.length === 0) return false;
        if (!isValidPositiveNumber(l.timestamp)) return false;

        const logEx = normalizeExerciseName(l.exercise || l.name || '');
        if (!logEx) return false;
        return logEx.toLowerCase() === normInputLower || getLiftKey(logEx) === liftKey;
    });

    const base1RMVal = resolveStored1RMValue(baseUser1RM?.[liftKey]);
    const prevMhe = prevMheStates?.[liftKey] || null;

    if (matchingLogs.length === 0) {
        return {
            liftKey,
            updated1RM: base1RMVal > 0 ? Math.round(base1RMVal * 100) / 100 : 0,
            updatedLifetimeStat: base1RMVal > 0
                ? {
                    e1rm: Math.round(base1RMVal * 10) / 10,
                    weight: base1RMVal,
                    reps: 1,
                    date: 0
                }
                : null,
            updatedMheState: buildCleanEmptyMheState(normInput, kBase, base1RMVal, prevMhe)
        };
    }

    const sorted = sortByTimestampAsc(matchingLogs);
    const canonicalName = sorted.find(({ log }) => normalizeExerciseName(log.exercise || '').toLowerCase() === normInputLower)?.log?.exercise
        || normalizeExerciseName(sorted[0].log.exercise || normInput);
    const defaultK = getExerciseDefaultK(canonicalName, kBase);

    let current1RM = base1RMVal > 0 ? base1RMVal : 0;
    let empiricalCount = 0;
    let mheState = {};
    let kState = null;
    let bestLifetimeStat = null;
    let prevProcessedTs = null;
    let processedSessionCount = 0;

    for (let i = 0; i < sorted.length; i++) {
        const { log, ts } = sorted[i];
        const logExName = normalizeExerciseName(log.exercise || canonicalName) || canonicalName;

        const firstHardSet = log.sets.find((s) => {
            if (!s) return false;
            if (s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial' || s.isAutoSuggested) return false;
            const w = Number(s.weight);
            const r = Number(s.reps);
            const rpe = getEffectiveSetRpe(s);
            return w > 0 && r > 0 && rpe >= 7.0;
        });

        if (kState?.k_pers && firstHardSet) {
            const kBase1RM = current1RM || mheState.startingStrength || 100;
            kState = updateRollingK(kState, firstHardSet, kBase1RM, logExName, kBase);
        } else if (!kState) {
            const historyUpToNow = sorted.slice(0, i + 1).map((item) => ({
                ...item.log,
                exercise: logExName
            }));
            const fullK = calculatePersonalizedK(historyUpToNow, logExName, defaultK);
            kState = {
                k_pers: fullK.k,
                k_confidence: fullK.confidence,
                k_samples: fullK.sampleCount,
                meanSampleK: fullK.meanSampleK,
                k_model_v: K_MODEL_VERSION
            };
        }

        const effectiveK = kState.k_pers || defaultK;
        let bestSetParams = null;
        let bestE1RM = 0;
        const isDetrainedLog = Boolean(log.isDetrainedReturn || (prevProcessedTs && (ts - prevProcessedTs) >= 14 * MS_PER_DAY));
        const effectiveLog = isDetrainedLog ? { ...log, isDetrainedReturn: true } : log;

        for (const s of log.sets) {
            if (!s) continue;
            if (s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial') continue;
            const w = Number(s.weight);
            const r = Number(s.reps);
            if (!(w > 0) || !(r > 0) || r > 20) continue;
            const rpe = getEffectiveSetRpe(s);
            if (!Number.isFinite(rpe) || rpe <= 0) continue;
            if (rpe < 7.0 && !s.isPerfectMatch) continue;

            const normalizedSet = { ...s, weight: w, reps: r, rpe };
            const opt1RM = calculateOptimization1RM(normalizedSet, effectiveLog, effectiveK);
            if (opt1RM > bestE1RM) {
                bestE1RM = opt1RM;
                bestSetParams = { ...normalizedSet, opt1RM };
            }
        }

        if (!bestSetParams) {
            continue;
        }

        const preLog1RM = current1RM;
        empiricalCount += 1;

        let new1RMValue;
        if (preLog1RM === 0 || empiricalCount <= 1 || isDetrainedLog || preLog1RM > bestE1RM * 1.15) {
            new1RMValue = bestE1RM;
        } else {
            const rpe = Number(bestSetParams.rpe);
            let alpha = 0.25;
            if (rpe >= 8.5) alpha = 0.35;
            else if (rpe >= 7) alpha = 0.25;
            else if (rpe >= 5) alpha = 0.10;
            else alpha = 0.05;

            const emaResult = alpha * bestE1RM + (1 - alpha) * preLog1RM;
            new1RMValue = Math.max(emaResult, bestE1RM);
        }
        current1RM = Math.round(new1RMValue * 100) / 100;

        const competitiveE1RM = calculateCompetitive1RM(bestSetParams.weight, bestSetParams.reps);
        if (competitiveE1RM > 0 && (!bestLifetimeStat || competitiveE1RM > bestLifetimeStat.e1rm)) {
            bestLifetimeStat = {
                e1rm: Math.round(competitiveE1RM * 10) / 10,
                weight: bestSetParams.weight,
                reps: bestSetParams.reps,
                date: ts
            };
        }

        if (bestE1RM > 0 && (Number(bestSetParams.rpe) > 6.5 || preLog1RM === 0)) {
            processedSessionCount += 1;
            const userProfile = {
                sex: demographics?.sex || 'M',
                age: demographics?.age || 25,
                bodyweight: Number(demographics?.bodyweight) || 75,
                ...(demographics || {}),
                startingStrength: mheState.startingStrength || preLog1RM || bestE1RM
            };
            try {
                const { updatedState } = runProcessSessionAtTimestamp(
                    ts,
                    liftKey,
                    bestE1RM,
                    processedSessionCount,
                    mheState,
                    userProfile,
                    {
                        isCommit: true,
                        lastTimestamp: prevProcessedTs,
                        isAutoSuggested: !!bestSetParams.isAutoSuggested
                    }
                );
                const { fatigue_eta: _dropEta, ...cleanUpdated } = updatedState || {};
                mheState = {
                    ...cleanUpdated,
                    k_pers: kState.k_pers,
                    k_confidence: kState.k_confidence,
                    k_samples: kState.k_samples,
                    k_model_v: K_MODEL_VERSION
                };
                prevProcessedTs = ts;
            } catch {
                mheState = {
                    ...mheState,
                    k_pers: kState.k_pers,
                    k_confidence: kState.k_confidence,
                    k_samples: kState.k_samples,
                    k_model_v: K_MODEL_VERSION
                };
            }
        } else {
            const { fatigue_eta: _dropEta, ...cleanMhe } = mheState || {};
            mheState = {
                ...cleanMhe,
                k_pers: kState.k_pers,
                k_confidence: kState.k_confidence,
                k_samples: kState.k_samples,
                k_model_v: K_MODEL_VERSION
            };
        }
    }

    if (empiricalCount === 0) {
        return {
            liftKey,
            updated1RM: base1RMVal > 0 ? Math.round(base1RMVal * 100) / 100 : 0,
            updatedLifetimeStat: base1RMVal > 0
                ? {
                    e1rm: Math.round(base1RMVal * 10) / 10,
                    weight: base1RMVal,
                    reps: 1,
                    date: 0
                }
                : null,
            updatedMheState: {
                ...buildCleanEmptyMheState(canonicalName, kBase, base1RMVal, prevMhe),
                ...(kState ? {
                    k_pers: kState.k_pers,
                    k_confidence: kState.k_confidence,
                    k_samples: kState.k_samples
                } : {})
            }
        };
    }

    return {
        liftKey,
        updated1RM: current1RM,
        updatedLifetimeStat: bestLifetimeStat,
        updatedMheState: mheState
    };
}

/**
 * Recomputes trailing 7-day weeklyVol and chronological 5K/CS autoregulation up to `now`.
 */
export function replayEnduranceProfile({
    logs = [],
    currentRunProfile = { fiveKTime: 30, weeklyVol: 0, cs: 3.5 },
    baseRunProfile = null,
    now = Date.now()
} = {}) {
    const nowMs = isValidPositiveNumber(now) ? Number(now) : Date.now();
    const sevenDaysAgo = nowMs - 7 * MS_PER_DAY;

    const fallbackProfile = { fiveKTime: 30, weeklyVol: 0, cs: 3.5 };
    const baseSource = baseRunProfile || currentRunProfile || fallbackProfile;
    const initFiveK = isValidPositiveNumber(baseSource?.fiveKTime) ? Number(baseSource.fiveKTime) : 30;
    const initCs = isValidPositiveNumber(baseSource?.cs)
        ? Number(baseSource.cs)
        : Math.round(((5000 / (initFiveK * 60)) * 0.93) * 100) / 100;

    const profile = {
        ...fallbackProfile,
        ...(currentRunProfile || {}),
        ...(baseRunProfile || {}),
        fiveKTime: initFiveK,
        cs: initCs,
        weeklyVol: 0
    };

    const enduranceLogs = (Array.isArray(logs) ? logs : []).filter((l) => {
        if (!l || typeof l !== 'object') return false;
        if (l.status === 'pending' || l.isExcluded) return false;
        if (EXCLUDED_WORKOUT_TYPES.has(getLogType(l))) return false;
        if (!isEnduranceLog(l)) return false;
        const ts = Number(l.timestamp);
        return Number.isFinite(ts) && ts > 0 && ts <= nowMs;
    });

    const sorted = sortByTimestampAsc(enduranceLogs);
    let trailing7dVol = 0;

    for (const { log, ts } of sorted) {
        const dist = getEnduranceDistance(log);
        if (ts > sevenDaysAgo && dist > 0) {
            trailing7dVol += dist;
        }

        const exName = String(log.exercise || log.name || '');
        const isRunSession = getLogType(log) === 'run'
            || (exName && /run|jog|treadmill|5k|10k/i.test(exName));
        const durMin = getEnduranceDurationMinutes(log, log.sets?.[0] || null);

        if (isRunSession && dist >= 1 && durMin > 0) {
            const sessionRpe = Number(log.rpe || log.sets?.[0]?.rpe || 7);
            const est5KTime = durMin * Math.pow(5 / dist, 1.06);

            if (Number.isFinite(est5KTime) && est5KTime > 0 && (est5KTime < profile.fiveKTime || sessionRpe >= 7.5)) {
                const alpha = sessionRpe >= 8.5 ? 0.25 : 0.15;
                const new5K = profile.fiveKTime > 0
                    ? (alpha * est5KTime + (1 - alpha) * profile.fiveKTime)
                    : est5KTime;
                const bounded5K = Math.max(12, Math.min(60, new5K));
                const newCS = (5000 / (bounded5K * 60)) * 0.93;

                profile.fiveKTime = Math.round(bounded5K * 10) / 10;
                profile.cs = Math.round(newCS * 100) / 100;
            }
        }
    }

    profile.weeklyVol = Math.round(trailing7dVol * 10) / 10;
    return profile;
}

const scoreWorkoutLogForDedup = (log) => {
    if (!Array.isArray(log?.sets)) return (Number(log?.distance) || 0) + (Number(log?.duration) || 0);
    return log.sets.reduce((acc, s) => {
        const w = Number(s?.weight) || 0;
        const r = Number(s?.reps) || 0;
        const hard = Number(s?.rpe) >= 7 ? 50 : 0;
        return acc + hard + w * r;
    }, 0);
};

const deduplicateLogsForXP = (allLogs) => {
    const valid = (Array.isArray(allLogs) ? allLogs : []).filter((l) => {
        if (!l || typeof l !== 'object') return false;
        if (l.status === 'pending') return false;
        return isValidPositiveNumber(l.timestamp);
    });

    // 1. Deduplicate identical explicit log IDs (keeping latest occurrence)
    const seenIds = new Map();
    const idFiltered = [];
    for (let i = 0; i < valid.length; i++) {
        const l = valid[i];
        if (l.id !== undefined && l.id !== null && l.id !== '') {
            const idKey = String(l.id);
            if (seenIds.has(idKey)) {
                idFiltered[seenIds.get(idKey)] = null;
            }
            seenIds.set(idKey, idFiltered.length);
        }
        idFiltered.push(l);
    }

    const uniqueById = idFiltered.filter(Boolean);
    const specialTypes = new Set(['skip', 'jury_duty', 'raid_boss_victory', 'versus_battle_win']);
    const specialLogs = [];
    const byDate = new Map();

    for (const l of uniqueById) {
        const t = getLogType(l);
        if (specialTypes.has(t)) {
            specialLogs.push({ ...l });
            continue;
        }
        const dateStr = toLocalDateStr(Number(l.timestamp));
        if (!byDate.has(dateStr)) byDate.set(dateStr, []);
        byDate.get(dateStr).push(l);
    }

    const dedupedLogs = [...specialLogs];

    for (const [dateStr, dayLogs] of byDate.entries()) {
        const workoutLogs = dayLogs.filter((l) => getLogType(l) !== 'rest');
        const restLogs = dayLogs.filter((l) => getLogType(l) === 'rest');

        if (workoutLogs.length === 0) {
            if (restLogs.length > 0) {
                dedupedLogs.push({ ...restLogs[0], sessionId: `rest_${dateStr}` });
            }
            continue;
        }

        // Prevent same-day farming: unify sessionId per calendar date so WORKOUT_OS,
        // STRENGTH_PROGRESSION, and NEW_PR fire at most once per date/exercise,
        // and keep at most one entry per (dateStr, liftKey) for strength or identical endurance log.
        const bestStrengthByLift = new Map();
        const seenEnduranceSigs = new Set();

        for (const l of workoutLogs) {
            const canonicalSessionId = `day_${dateStr}`;
            if (isEnduranceLog(l)) {
                const dist = getEnduranceDistance(l);
                const dur = getEnduranceDurationMinutes(l, l.sets?.[0] || null);
                const sig = `${getLogType(l)}|${normalizeExerciseName(l.exercise || l.name || '').toLowerCase()}|${Math.round(dist * 100)}|${Math.round(dur * 100)}`;
                if (seenEnduranceSigs.has(sig)) continue;
                seenEnduranceSigs.add(sig);
                dedupedLogs.push({ ...l, sessionId: canonicalSessionId });
            } else {
                const exName = normalizeExerciseName(l.exercise || l.name || '');
                const lk = getLiftKey(exName) || exName.toLowerCase() || `raw_${dedupedLogs.length}`;
                const existing = bestStrengthByLift.get(lk);
                if (!existing || scoreWorkoutLogForDedup(l) >= scoreWorkoutLogForDedup(existing)) {
                    bestStrengthByLift.set(lk, { ...l, sessionId: canonicalSessionId });
                }
            }
        }

        for (const strengthLog of bestStrengthByLift.values()) {
            dedupedLogs.push(strengthLog);
        }
    }

    return dedupedLogs;
};

/**
 * Reconciles verified ground-truth XP via calculateTotalXP while guarding against same-day XP
 * farming and preserving legitimate non-regressing peak XP.
 */
export function reconcileRetroactiveXP({
    allLogs = [],
    user1RM = {},
    previousPeakXP = 0
} = {}) {
    const cleanLogs = deduplicateLogsForXP(allLogs);
    const groundTruthXP = cleanLogs.length > 0
        ? calculateTotalXP(cleanLogs, user1RM || {})
        : 0;

    const prevPeak = Number(previousPeakXP) || 0;
    let totalXP = groundTruthXP;

    if (cleanLogs.length === 0) {
        totalXP = 0;
    } else if (prevPeak > 0) {
        const maxPlausiblePeakXP = Math.max(
            groundTruthXP * 1.5 + 3000,
            cleanLogs.length * 2000 + 1000
        );
        const sanitizedPrevPeak = prevPeak > maxPlausiblePeakXP ? groundTruthXP : prevPeak;
        totalXP = Math.max(groundTruthXP, sanitizedPrevPeak);
    }

    return {
        totalXP,
        peakXP: totalXP,
        groundTruthXP,
        levelInfo: calculateLevel(totalXP)
    };
}

const CORE_SBD_KEYS = new Set(['squat', 'bench', 'deadlift']);

const collectExercisesToReplay = (logs, mheStates, affectedExercises) => {
    const logsByLiftKey = new Map();
    for (const l of (Array.isArray(logs) ? logs : [])) {
        if (!l || typeof l !== 'object') continue;
        if (l.status === 'pending' || l.isExcluded) continue;
        if (EXCLUDED_WORKOUT_TYPES.has(getLogType(l)) || isEnduranceLog(l)) continue;
        const exName = normalizeExerciseName(l.exercise || l.name || '');
        if (!exName) continue;
        const lk = getLiftKey(exName);
        if (lk && !logsByLiftKey.has(lk)) {
            logsByLiftKey.set(lk, exName);
        }
    }

    const targets = new Map();
    if (Array.isArray(affectedExercises)) {
        for (const item of affectedExercises) {
            const raw = typeof item === 'string' ? item : (item?.exercise || item?.name || '');
            const norm = normalizeExerciseName(raw);
            if (!norm) continue;
            const lk = getLiftKey(norm);
            if (!lk || targets.has(lk)) continue;
            const preferredName = logsByLiftKey.get(lk) || norm;
            targets.set(lk, preferredName);
        }
        return targets;
    }

    for (const [lk, exName] of logsByLiftKey.entries()) {
        targets.set(lk, exName);
    }
    for (const key of Object.keys(mheStates || {})) {
        if (!key || targets.has(key)) continue;
        const norm = normalizeExerciseName(key.replace(/_/g, ' '));
        const lk = getLiftKey(key) || key;
        if (!targets.has(lk)) {
            targets.set(lk, logsByLiftKey.get(lk) || norm || key);
        }
    }
    return targets;
};

const inferBase1RMForLift = (liftKey, user1RM, mheStates, lifetimeStats, baseUser1RM) => {
    if (baseUser1RM && typeof baseUser1RM === 'object') {
        return resolveStored1RMValue(baseUser1RM[liftKey]);
    }
    const prevMhe = mheStates?.[liftKey];
    const hasObs = Array.isArray(prevMhe?.observations) && prevMhe.observations.length > 0;
    if (hasObs) {
        const obs0 = Number(prevMhe.observations[0]?.z) || 0;
        const ss = Number(prevMhe.startingStrength) || 0;
        if (ss > 0 && obs0 > 0 && Math.abs(ss - obs0) > 0.01) {
            return ss;
        }
        return 0;
    }
    const prevStat = lifetimeStats?.[liftKey];
    if (prevStat && Number(prevStat.reps) > 1) {
        return 0;
    }
    return resolveStored1RMValue(user1RM?.[liftKey]);
};

/**
 * High-level orchestrator that deterministically replays all time-dependent physiological,
 * strength, endurance, and XP state from committed logs.
 */
export function replayAllTimeDependentState({
    logs = [],
    affectedExercises = null,
    user1RM = {},
    mheStates = {},
    lifetimeStats = {},
    biologicalParams = null,
    userRunProfile = { fiveKTime: 30, weeklyVol: 0, cs: 3.5 },
    baseUser1RM = null,
    baseRunProfile = null,
    dailyReadiness = null,
    fatigueEnabled = true,
    kBase = 36,
    demographics = {},
    previousPeakXP = 0,
    now = Date.now(),
    windowDays = 14,
    experienceLevel = 'int'
} = {}) {
    const nowMs = isValidPositiveNumber(now) ? Number(now) : Date.now();
    const bw = Number(demographics?.bodyweight) || 75;
    const nextUser1RM = { ...(user1RM || {}) };
    const nextMheStates = { ...(mheStates || {}) };
    const nextLifetimeStats = { ...(lifetimeStats || {}) };

    const targets = collectExercisesToReplay(logs, mheStates, affectedExercises);
    const inferredBase1RMMap = { ...(baseUser1RM || user1RM || {}) };
    for (const [liftKey] of targets.entries()) {
        const inferred = inferBase1RMForLift(liftKey, user1RM, mheStates, lifetimeStats, baseUser1RM);
        if (inferred > 0) {
            inferredBase1RMMap[liftKey] = inferred;
        } else {
            delete inferredBase1RMMap[liftKey];
        }
    }

    const initialPoolPass = replayBiologicalPools({
        logs,
        biologicalParams,
        userRunProfile,
        dailyReadiness,
        fatigueEnabled,
        now: nowMs,
        windowDays,
        user1RM: inferredBase1RMMap,
        experienceLevel,
        bodyweight: bw,
        kBase
    });

    const discountsMap = initialPoolPass.setDiscountsByLogId || {};
    const enrichedLogs = (Array.isArray(logs) ? logs : []).map((l) => {
        if (!l || typeof l !== 'object' || !Array.isArray(l.sets) || l.sets.length === 0) return l;
        if (l.status === 'pending' || l.isExcluded || EXCLUDED_WORKOUT_TYPES.has(getLogType(l)) || isEnduranceLog(l)) {
            return l;
        }
        const exName = normalizeExerciseName(l.exercise || l.name || '');
        const lk = getLiftKey(exName) || exName.toLowerCase();
        const ts = Number(l.timestamp);
        if (!Number.isFinite(ts) || ts <= 0) return l;
        const entry = discountsMap[getDiscountLookupKey(l, ts, lk)];
        if (!entry || !Array.isArray(entry.discounts) || entry.discounts.length === 0) return l;

        let activeIdx = 0;
        let setsModified = false;
        const updatedSets = l.sets.map((s) => {
            if (!s || typeof s !== 'object') return s;
            const isActive = Number(s.weight) > 0 || Number(s.reps) > 0 || Number(s.duration) > 0;
            if (!isActive) return s;
            const preDisc = entry.discounts[activeIdx];
            activeIdx += 1;
            const needsDiscount = s.discount === undefined || s.discount === null || Number(s.discount) === 1;
            if (needsDiscount && Number.isFinite(preDisc) && preDisc > 0 && preDisc < 0.999) {
                setsModified = true;
                return { ...s, discount: Number(preDisc.toFixed(4)) };
            }
            return s;
        });

        if (!setsModified) return l;
        return {
            ...l,
            sets: updatedSets
        };
    });

    const replayedExercises = {};

    for (const [liftKey, exerciseName] of targets.entries()) {
        const baseVal = inferBase1RMForLift(liftKey, user1RM, mheStates, lifetimeStats, baseUser1RM);
        const res = replayExerciseProgression({
            exerciseName,
            logs: enrichedLogs,
            baseUser1RM: baseVal > 0 ? { [liftKey]: baseVal } : {},
            prevMheStates: mheStates,
            kBase,
            demographics
        });

        replayedExercises[liftKey] = res;

        if (res.updated1RM > 0) {
            nextUser1RM[liftKey] = res.updated1RM;
        } else if (CORE_SBD_KEYS.has(liftKey)) {
            nextUser1RM[liftKey] = 0;
        } else {
            delete nextUser1RM[liftKey];
        }

        if (res.updatedLifetimeStat) {
            nextLifetimeStats[liftKey] = res.updatedLifetimeStat;
        } else {
            delete nextLifetimeStats[liftKey];
        }

        if (res.updatedMheState) {
            nextMheStates[liftKey] = res.updatedMheState;
        } else {
            delete nextMheStates[liftKey];
        }
    }

    const nextRunProfile = replayEnduranceProfile({
        logs: enrichedLogs,
        currentRunProfile: userRunProfile,
        baseRunProfile,
        now: nowMs
    });

    const poolResult = replayBiologicalPools({
        logs: enrichedLogs,
        biologicalParams,
        userRunProfile: nextRunProfile,
        dailyReadiness,
        fatigueEnabled,
        now: nowMs,
        windowDays,
        user1RM: nextUser1RM,
        experienceLevel,
        bodyweight: bw,
        kBase
    });

    const xpResult = reconcileRetroactiveXP({
        allLogs: enrichedLogs,
        user1RM: nextUser1RM,
        previousPeakXP
    });

    return {
        user1RM: nextUser1RM,
        mheStates: nextMheStates,
        lifetimeStats: nextLifetimeStats,
        userRunProfile: nextRunProfile,
        fatiguePools: poolResult.fatiguePools,
        systemicFatigue: poolResult.systemicFatigue,
        lastFatigueTimestamp: poolResult.lastFatigueTimestamp,
        biologicalParams: poolResult.biologicalParams,
        xp: xpResult.totalXP,
        peakXP: xpResult.peakXP,
        groundTruthXP: xpResult.groundTruthXP,
        levelInfo: xpResult.levelInfo,
        replayedExercises
    };
}
