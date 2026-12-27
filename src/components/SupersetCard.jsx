import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Icons } from './Icons';
import { calculatePersonalizedK, calculateLoadFrom1RM, calculateE1RM, getLiftKey, normalizeExerciseName, formatPace, calculateSetStress, getExerciseMetadata, calculateFatigueDiscount, calculateOverloadIncrement, getLocalToday } from '../utils/helpers';
import { SCALAR_MATRIX } from '../utils/mhe/scalars';
import { RPEInfoModal } from './ui/InfoTooltip';
import { calculateExercisePowerScore, launchScoreFlightSequence, flushScoreFlightSequence } from '../utils/gamification';
import { createPoolState, advancePools, depletePoolsFromSet, computePoolDiscount, computeLiveRecoveryClock, resolveEffectiveRest, liftPoolsFromLegacyFatigue, updateBiologicalParams, formatRecoveryClockSuffix } from '../utils/fatigue/biologicalBudgets';
import { RestTargetBar } from './ui/RestTargetBar';

const TRANSITION_REST_SEC = 20;

const resolveSupersetInitialPools = ({ fatigueEnabled, exercises, pastLogs, dayId, fatiguePools, systemicFatigue }) => {
    if (!fatigueEnabled) return createPoolState();
    const firstPastPrePools = (exercises || [])
        .map((ex) => {
            const cleanName = normalizeExerciseName(ex.name);
            const past = pastLogs?.[`${dayId}-${cleanName}`] || pastLogs?.[cleanName];
            return past?.prePools || past?.prePoolsSnapshot || past?.sessionPoolsSnapshot || null;
        })
        .find(Boolean) || null;
    if (firstPastPrePools) return createPoolState(firstPastPrePools);
    return fatiguePools ? createPoolState(fatiguePools) : liftPoolsFromLegacyFatigue(systemicFatigue);
};

const resolveSupersetRoundRestSec = (prevSet, primaryName, cardRestPrefSec) => {
    const restInput = {
        reps: prevSet?.reps ?? 5,
        rpe: prevSet?.rpe ?? 8,
        type: prevSet?.type || 'normal',
        targetRest: cardRestPrefSec ?? prevSet?.targetRest,
        restTime: prevSet?.restTime ?? null,
        restSource: (prevSet?.restTime > 0) ? (prevSet?.restSource || 'timer') : 'target'
    };
    return resolveEffectiveRest(restInput, primaryName, {
        isFirstSet: false,
        preferredRestSec: cardRestPrefSec
    }).restSec;
};

export const SupersetCard = React.memo(function SupersetCard({
    dayId,
    sessionId,
    sessionDate,
    exercises, // Array of exercise objects in this superset
    supersetId,
    onCommitLog,
    user1RM,
    kBase,
    systemicFatigue,
    fatigueEnabled,
    preferredRestSec = null,
    onUpdatePreferredRest = null,
    fatiguePools = null,
    biologicalParams = null,
    onUpdateBiologicalParams = null,
    isCompleted,
    pastLogs = {}, // Map of exerciseName -> log
    drafts = {}, // Map of exerciseName -> draft sets
    onUpdateDraft, // (exerciseName, sets) => ...
    updateDailyStress, // Fatigue system callback
    expLevel, // Experience level for stress calculation
    mheStates = {},
    userAge,
    userSex,
    bodyweight,
    logsByExercise = {},
    fatigueParams = {},
    exerciseLibrary = [], // Inject library for increments
    onExerciseScoreEarned = null
}) {
    const [isExpanded, setExpanded] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isOptimisticallySaved, setIsOptimisticallySaved] = useState(false);
    const [showRPEInfo, setShowRPEInfo] = useState(false);
    const [scoreReveal, setScoreReveal] = useState(null);
    const saveButtonRef = useRef(null);
    const pendingCommitRef = useRef(null);
    const phase1TimerRef = useRef(null);
    const fallbackCommitTimerRef = useRef(null);

    useEffect(() => {
        if (isCompleted) {
            setIsOptimisticallySaved(false);
        }
    }, [isCompleted]);

    useEffect(() => {
        return () => flushScoreFlightSequence({ pendingCommitRef, phase1TimerRef, fallbackCommitTimerRef });
    }, []);

    const firstCleanName = exercises.length > 0 ? normalizeExerciseName(exercises[0].name) : '';
    const firstDraft = firstCleanName ? drafts[`${dayId}-${firstCleanName}`] : null;

    // Timer state initialized from draft metadata if present
    const [restStart, setRestStart] = useState(() => firstDraft?._timerStart || null);
    const [activeTimerRound, setActiveTimerRound] = useState(() => firstDraft?._timerSetId ?? null);
    const [timeElapsed, setTimeElapsed] = useState(() => {
        if (firstDraft?._timerStart) return Math.floor((Date.now() - firstDraft._timerStart) / 1000);
        return 0;
    });
    const [localRestPref, setLocalRestPref] = useState(() => (
        Object.prototype.hasOwnProperty.call(firstDraft || {}, '_restPrefSec')
            ? firstDraft._restPrefSec
            : undefined
    ));
    const cardRestPrefSec = localRestPref !== undefined ? localRestPref : (preferredRestSec ?? null);

    // Timer effect
    useEffect(() => {
        if (restStart) {
            const id = setInterval(() => {
                setTimeElapsed(Math.floor((Date.now() - restStart) / 1000));
            }, 1000);
            return () => clearInterval(id);
        }
    }, [restStart]);

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    // Combine names for header
    const title = exercises.map(e => e.name).join(' + ');

    // Normalize sets across exercises (respecting any saved drafts that have extra rounds)
    const maxSets = useMemo(() => {
        return Math.max(...exercises.map(e => {
            const cleanName = normalizeExerciseName(e.name);
            const draft = drafts[`${dayId}-${cleanName}`];
            if (Array.isArray(draft) && draft.length > 0) return draft.length;
            if (!e.reps) return 3;
            return e.reps.toString().split(',').length;
        }));
    }, [exercises, drafts, dayId]);

    // Track number of rounds (can be increased by user)
    const [roundCount, setRoundCount] = useState(maxSets);

    // Update roundCount if maxSets changes
    useEffect(() => {
        setRoundCount(prev => Math.max(prev, maxSets));
    }, [maxSets]);

    // Initialize state for all exercises
    const [sessionData, setSessionData] = useState({});

    // Load drafts or initialize with true round-by-round interleaved pool simulation
    useEffect(() => {
        if (!Array.isArray(exercises) || exercises.length === 0) {
            setSessionData({});
            return;
        }

        const bw = Number(bodyweight) || 75;
        const exConfigs = exercises.map((ex) => {
            const cleanName = normalizeExerciseName(ex.name);
            const ssKey = `${dayId}-${cleanName}`;
            const draft = drafts[ssKey] || drafts[`${dayId}-${ex.name}`];
            const pastLog = pastLogs[ssKey] || pastLogs[cleanName];
            const meta = getExerciseMetadata(cleanName);
            const detectedType = ex.type || meta.category || 'strength';
            const liftKey = getLiftKey(cleanName);
            const stored1RM = user1RM?.[liftKey] || 0;
            const history = logsByExercise[cleanName] || logsByExercise[ex.name] || [];

            // Ground Truth Hierarchy: Inspect actual performance history before relying on theoretical scalars
            let empirical1RM = 0;
            const targetLog = pastLog || (Array.isArray(history) && history.length > 0 ? history[0] : null);
            if (targetLog && Array.isArray(targetLog.sets)) {
                const scanSets = (ignoreAutoFlag = false) => {
                    const candidates = [];
                    targetLog.sets.forEach(s => {
                        if (s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial') return;
                        if (!ignoreAutoFlag && s.isAutoSuggested) return;
                        const w = Number(s.weight) || 0;
                        const r = Number(s.reps) || 0;
                        const rp = (s.rpe === '' || s.rpe === null || s.rpe === undefined || isNaN(Number(s.rpe)))
                            ? 8.0
                            : Math.max(5.0, Math.min(10.0, Number(s.rpe)));
                        if (w > 0 && r > 0 && r <= 20 && rp >= 6.5) {
                            const e = calculateE1RM(w, r, rp, 36);
                            if (e > 0) candidates.push(e);
                        }
                    });
                    if (candidates.length === 0) return 0;
                    if (candidates.length === 1) return candidates[0];
                    const sorted = [...candidates].sort((a, b) => a - b);
                    const mid = Math.floor(sorted.length / 2);
                    const median = sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
                    const filtered = candidates.filter(e => e <= median * 1.40);
                    return filtered.length > 0 ? Math.max(...filtered) : median;
                };
                empirical1RM = scanSets(false);
                if (empirical1RM === 0) {
                    empirical1RM = scanSets(true);
                }
            }

            let base1RM = 0;
            if (empirical1RM > 0) {
                base1RM = empirical1RM;
            } else if (stored1RM > 0) {
                base1RM = stored1RM;
            } else {
                const config = SCALAR_MATRIX[liftKey];
                if (config && config.parent && user1RM?.[config.parent]) {
                    base1RM = user1RM[config.parent] * config.scalar;
                } else {
                    const isHeavyCompound = (meta.cns || 0) >= 0.8;
                    const isModerate = (meta.cns || 0) >= 0.4;
                    base1RM = isHeavyCompound ? (bw * 0.8) : isModerate ? (bw * 0.5) : (bw * 0.25);
                }
            }

            const overload = calculateOverloadIncrement(base1RM, expLevel, bodyweight, cleanName, history, mheStates[liftKey], { age: userAge, sex: userSex });
            const overloaded1RM = base1RM + overload;
            const kVal = Number(mheStates?.[liftKey]?.k_pers || kBase || 36);
            const hasDraft = Array.isArray(draft) && draft.length > 0;
            const sets = hasDraft ? draft.map(s => ({ ...s })) : [];
            if (hasDraft && Object.prototype.hasOwnProperty.call(draft, '_restPrefSec')) {
                sets._restPrefSec = draft._restPrefSec;
            }

            return {
                ex,
                cleanName,
                ssKey,
                pastLog,
                detectedType,
                liftKey,
                overloaded1RM,
                kVal,
                hasDraft,
                sets,
                repsArr: ex.reps ? ex.reps.toString().split(',') : [],
                rpeArr: ex.rpe ? ex.rpe.toString().split(',') : []
            };
        });

        let roundPool = resolveSupersetInitialPools({ fatigueEnabled, exercises, pastLogs, dayId, fatiguePools, systemicFatigue });
        if (fatigueEnabled && roundPool.sessionWorkLoad > 0) {
            roundPool = advancePools(roundPool, 180, biologicalParams);
        }

        const primaryCleanName = exConfigs[0].cleanName;
        const maxRounds = Math.max(roundCount, ...exConfigs.map(cfg => (cfg.hasDraft ? cfg.sets.length : 0)));

        for (let rIdx = 0; rIdx < maxRounds; rIdx++) {
            if (rIdx > 0 && fatigueEnabled) {
                const prevPrimarySet = exConfigs[0]?.sets?.[rIdx - 1]
                    || exConfigs.map(cfg => cfg.sets?.[rIdx - 1]).find(Boolean)
                    || null;
                const roundRestSec = resolveSupersetRoundRestSec(prevPrimarySet, primaryCleanName, cardRestPrefSec);
                if (roundRestSec > 0) {
                    roundPool = advancePools(roundPool, roundRestSec, biologicalParams);
                }
            }

            let ranInRound = false;
            for (let exIdx = 0; exIdx < exConfigs.length; exIdx++) {
                const cfg = exConfigs[exIdx];
                if (cfg.hasDraft) {
                    if (rIdx >= cfg.sets.length) continue;
                    if (ranInRound && fatigueEnabled) {
                        roundPool = advancePools(roundPool, TRANSITION_REST_SEC, biologicalParams);
                    }
                    const s = cfg.sets[rIdx];
                    if (fatigueEnabled) {
                        const ref1RM = s.autoBase1RM > 0 ? s.autoBase1RM : (cfg.overloaded1RM > 0 ? cfg.overloaded1RM : 100);
                        const refK = s.autoKVal || cfg.kVal;
                        if (s.isAutoSuggested && !s.completed && ref1RM > 0) {
                            const discD = computePoolDiscount(roundPool, cfg.cleanName, biologicalParams, { liftKey: cfg.liftKey }).discount;
                            const sugD = calculateLoadFrom1RM(ref1RM * discD, s.reps || 5, s.rpe || 8, refK, { systemic: 0 }, cfg.cleanName, 1.0);
                            if (sugD?.load > 0) s.weight = sugD.load;
                        }
                        roundPool = depletePoolsFromSet(
                            roundPool,
                            { weight: Number(s.weight) || 0, reps: Number(s.reps) || 5, rpe: Number(s.rpe) || 8, type: s.type },
                            ref1RM,
                            cfg.cleanName,
                            biologicalParams,
                            { liftKey: cfg.liftKey, experienceLevel: expLevel, k: refK, bodyweight: bw }
                        );
                    }
                    ranInRound = true;
                } else {
                    if (rIdx >= roundCount) continue;
                    if (ranInRound && fatigueEnabled) {
                        roundPool = advancePools(roundPool, TRANSITION_REST_SEC, biologicalParams);
                    }
                    const isAlreadyDone = cfg.pastLog && cfg.pastLog.sets && cfg.pastLog.sets[rIdx] && cfg.pastLog.sets[rIdx].completed;
                    const setReps = cfg.repsArr[rIdx] || (cfg.repsArr.length ? cfg.repsArr[cfg.repsArr.length - 1] : '5');
                    const setRPE = cfg.rpeArr[rIdx] || (cfg.rpeArr.length ? cfg.rpeArr[cfg.rpeArr.length - 1] : '8');
                    const ssDisc = fatigueEnabled ? computePoolDiscount(roundPool, cfg.cleanName, biologicalParams, { liftKey: cfg.liftKey }).discount : 1.0;
                    const loadSug = calculateLoadFrom1RM(cfg.overloaded1RM * ssDisc, setReps, setRPE, cfg.kVal, { systemic: 0 }, cfg.cleanName, 1.0);
                    const suggestedWeight = loadSug?.load || (cfg.overloaded1RM > 0 ? Math.round(cfg.overloaded1RM * 0.75) : 0);

                    const newSet = {
                        id: rIdx,
                        weight: isAlreadyDone ? cfg.pastLog.sets[rIdx].weight : suggestedWeight,
                        reps: isAlreadyDone ? cfg.pastLog.sets[rIdx].reps : setReps,
                        rpe: isAlreadyDone ? cfg.pastLog.sets[rIdx].rpe : setRPE,
                        completed: !!isAlreadyDone,
                        type: cfg.detectedType,
                        restTime: isAlreadyDone ? (cfg.pastLog.sets[rIdx].restTime ?? null) : null,
                        isAutoSuggested: !isAlreadyDone,
                        autoBase1RM: cfg.overloaded1RM,
                        autoKVal: cfg.kVal
                    };
                    cfg.sets.push(newSet);

                    if (fatigueEnabled) {
                        roundPool = depletePoolsFromSet(
                            roundPool,
                            {
                                weight: Number(newSet.weight) || 0,
                                reps: Number(newSet.reps) || 5,
                                rpe: Number(newSet.rpe) || 8,
                                type: cfg.detectedType
                            },
                            cfg.overloaded1RM > 0 ? cfg.overloaded1RM : 100,
                            cfg.cleanName,
                            biologicalParams,
                            { liftKey: cfg.liftKey, experienceLevel: expLevel, k: cfg.kVal, bodyweight: bw }
                        );
                    }
                    ranInRound = true;
                }
            }
        }

        const newData = {};
        exConfigs.forEach((cfg) => {
            newData[cfg.ex.name] = cfg.sets;
        });
        setSessionData(newData);
    }, [exercises, drafts, roundCount, dayId, pastLogs, user1RM, mheStates, userAge, userSex, bodyweight, logsByExercise, expLevel, fatiguePools, biologicalParams, fatigueEnabled, systemicFatigue, kBase, preferredRestSec, localRestPref]);

    const syncDraftWithTimer = (cleanName, exSets, timerStartVal = restStart, timerRoundVal = activeTimerRound, restPrefOverride = localRestPref) => {
        if (!onUpdateDraft) return;
        const draftCopy = [...exSets];
        if (timerStartVal !== undefined) draftCopy._timerStart = timerStartVal;
        if (timerRoundVal !== undefined) draftCopy._timerSetId = timerRoundVal;
        if (restPrefOverride !== undefined) draftCopy._restPrefSec = restPrefOverride;
        onUpdateDraft(`${dayId}-${cleanName}`, draftCopy);
    };

    const handleSelectRestPref = (val) => {
        setLocalRestPref(val);
        if (firstCleanName && Array.isArray(sessionData[exercises[0]?.name])) {
            syncDraftWithTimer(firstCleanName, sessionData[exercises[0].name], restStart, activeTimerRound, val);
        }
    };

    const handleSetDefaultRestPref = (val) => {
        if (onUpdatePreferredRest) onUpdatePreferredRest(val);
        setLocalRestPref(undefined);
        if (firstCleanName && Array.isArray(sessionData[exercises[0]?.name])) {
            syncDraftWithTimer(firstCleanName, sessionData[exercises[0].name], restStart, activeTimerRound, undefined);
        }
    };

    const addRound = () => {
        setRoundCount(prev => prev + 1);
        setSessionData(prev => {
            const next = { ...prev };
            exercises.forEach(ex => {
                const cleanName = normalizeExerciseName(ex.name);
                const existing = next[ex.name] || [];
                const meta = getExerciseMetadata(cleanName);
                const detectedType = ex.type || meta.category || 'strength';
                const lastSet = existing.length > 0 ? existing[existing.length - 1] : {};
                const updatedSets = [...existing, {
                    id: existing.length,
                    weight: lastSet.weight || '',
                    reps: lastSet.reps || '5',
                    rpe: lastSet.rpe || '8',
                    completed: false,
                    type: detectedType,
                    restTime: null,
                    isAutoSuggested: true,
                    autoBase1RM: lastSet.autoBase1RM,
                    autoKVal: lastSet.autoKVal
                }];
                next[ex.name] = updatedSets;
                syncDraftWithTimer(cleanName, updatedSets);
            });
            return next;
        });
    };

    const updateSet = (exName, setIndex, field, value) => {
        const cleanName = normalizeExerciseName(exName);
        setSessionData(prev => {
            const exSets = [...(prev[exName] || [])];
            exSets[setIndex] = { ...exSets[setIndex], [field]: value };

            if (field === 'weight') {
                exSets[setIndex].isAutoSuggested = (value === '' || value === null || value === undefined);
            }

            syncDraftWithTimer(cleanName, exSets);

            return { ...prev, [exName]: exSets };
        });
    };

    const toggleSetComplete = (exName, setIndex) => {
        const cleanName = normalizeExerciseName(exName);
        setSessionData(prev => {
            const exSets = [...(prev[exName] || [])];
            exSets[setIndex] = { ...exSets[setIndex], completed: !exSets[setIndex].completed };

            syncDraftWithTimer(cleanName, exSets);

            return { ...prev, [exName]: exSets };
        });
    };

    const handleTimerClick = (roundIdx) => {
        const now = Date.now();
        let nextTimerStart = null;
        let nextTimerRound = null;

        if (!(activeTimerRound === roundIdx && restStart)) {
            nextTimerStart = now;
            nextTimerRound = roundIdx;
        }

        setSessionData(prev => {
            const next = { ...prev };
            exercises.forEach(ex => {
                const cleanName = normalizeExerciseName(ex.name);
                const exSets = [...(next[ex.name] || [])];
                if (activeTimerRound !== null && restStart && exSets[activeTimerRound]) {
                    const elapsed = Math.floor((now - restStart) / 1000);
                    exSets[activeTimerRound] = { ...exSets[activeTimerRound], restTime: elapsed, restSource: 'timer' };
                }
                next[ex.name] = exSets;
                syncDraftWithTimer(cleanName, exSets, nextTimerStart, nextTimerRound);
            });
            return next;
        });

        setRestStart(nextTimerStart);
        setActiveTimerRound(nextTimerRound);
        if (nextTimerStart) setTimeElapsed(0);
    };

    const handleSaveAll = () => {
        if (isSaving) return;
        setIsSaving(true);

        // Capture running timer into sessionData synchronously
        let currentSessionData = { ...sessionData };
        if (activeTimerRound !== null && restStart) {
            const elapsed = Math.floor((Date.now() - restStart) / 1000);
            exercises.forEach(ex => {
                const exSets = [...(currentSessionData[ex.name] || [])];
                if (exSets[activeTimerRound]) {
                    exSets[activeTimerRound] = { ...exSets[activeTimerRound], restTime: elapsed, restSource: 'timer' };
                }
                currentSessionData[ex.name] = exSets;
            });
            setSessionData(currentSessionData);
            setRestStart(null);
            setActiveTimerRound(null);
        }

        // Calculate aggregate power score across all exercises
        let totalEarnedScore = 0;
        exercises.forEach(ex => {
            const sets = currentSessionData[ex.name];
            if (!sets) return;
            const validSets = sets.filter(s => s.completed).map(s => ({
                weight: Number(s.weight) || 0,
                reps: Number(s.reps) || 0,
                rpe: Number(s.rpe) || 8,
                type: s.type || 'standard'
            }));
            if (validSets.length > 0) {
                totalEarnedScore += calculateExercisePowerScore(ex.name, validSets, bodyweight || 75, ex.type || 'strength');
            }
        });

        launchScoreFlightSequence({
            score: totalEarnedScore,
            exerciseName: title,
            saveButtonEl: saveButtonRef.current,
            onExerciseScoreEarned,
            onCollapse: () => {
                setIsOptimisticallySaved(true);
                setExpanded(false);
            },
            setScoreReveal,
            setIsSaving,
            commitFn: () => proceedWithSaveAll(currentSessionData),
            refs: { pendingCommitRef, phase1TimerRef, fallbackCommitTimerRef }
        });
    };

    const proceedWithSaveAll = (currentSessionData) => {
        const todayStr = getLocalToday();
        const isToday = !sessionDate || sessionDate === todayStr;
        const bw = Number(bodyweight) || 75;

        const activeExercises = [];
        exercises.forEach((ex) => {
            const sets = currentSessionData[ex.name];
            if (!Array.isArray(sets)) return;

            const completedEntries = [];
            sets.forEach((s, rIdx) => {
                if (!s || !s.completed) return;
                completedEntries.push({
                    roundIdx: rIdx,
                    setData: {
                        weight: Number(s.weight) || 0,
                        reps: Number(s.reps) || 0,
                        rpe: (s.rpe !== '' && s.rpe !== null && s.rpe !== undefined) ? Number(s.rpe) : 8,
                        type: s.type || 'normal',
                        completed: true,
                        restTime: s.restTime ?? null,
                        restSource: s.restSource || (s.restTime > 0 ? 'timer' : 'target'),
                        isAutoSuggested: !!s.isAutoSuggested
                    }
                });
            });

            if (completedEntries.length > 0) {
                const cleanName = normalizeExerciseName(ex.name);
                const liftKey = getLiftKey(cleanName);
                const meta = getExerciseMetadata(cleanName);
                const ssKey = `${dayId}-${cleanName}`;
                const pastLog = pastLogs[ssKey] || pastLogs[cleanName];
                const rmVal = user1RM?.[liftKey];
                const autoRM = sets.find(st => st?.autoBase1RM > 0)?.autoBase1RM || 0;
                const oneRM = (typeof rmVal === 'number' ? rmVal : (rmVal?.e1rm || 0)) || autoRM || 100;
                const kVal = Number(mheStates?.[liftKey]?.k_pers || kBase || 36);
                activeExercises.push({
                    ex,
                    cleanName,
                    liftKey,
                    meta,
                    ssKey,
                    pastLog,
                    oneRM,
                    kVal,
                    completedEntries,
                    validSets: completedEntries.map(e => e.setData),
                    entryByRound: new Map(completedEntries.map(e => [e.roundIdx, e.setData])),
                    prePools: null,
                    preRound1Discount: 1.0
                });
            }
        });

        if (activeExercises.length === 0) {
            setIsOptimisticallySaved(false);
            setIsSaving(false);
            setExpanded(true);
            return;
        }

        const initialPoolsSnap = resolveSupersetInitialPools({
            fatigueEnabled,
            exercises,
            pastLogs,
            dayId,
            fatiguePools,
            systemicFatigue
        });
        let rollingSupersetPools = createPoolState(initialPoolsSnap);

        const roundSet = new Set();
        activeExercises.forEach((ae) => ae.completedEntries.forEach((ce) => roundSet.add(ce.roundIdx)));
        const activeRounds = [...roundSet].sort((a, b) => a - b);

        if (fatigueEnabled && rollingSupersetPools.sessionWorkLoad > 0) {
            // Preserve true pre-superset pools on primary exercise before inter-exercise entry rest
            activeExercises[0].prePools = createPoolState(rollingSupersetPools);
            rollingSupersetPools = advancePools(rollingSupersetPools, 180, biologicalParams);
        }

        const primaryActive = activeExercises[0];
        const primaryCleanName = normalizeExerciseName(exercises[0]?.name || primaryActive.cleanName);

        for (let rPos = 0; rPos < activeRounds.length; rPos++) {
            const rIdx = activeRounds[rPos];

            if (rPos > 0 && fatigueEnabled) {
                const prevRoundIdx = activeRounds[rPos - 1];
                const prevPrimarySet = (currentSessionData[exercises[0]?.name] || [])[prevRoundIdx]
                    || primaryActive.entryByRound.get(prevRoundIdx)
                    || null;
                const roundRestSec = resolveSupersetRoundRestSec(prevPrimarySet, primaryCleanName, cardRestPrefSec);
                if (roundRestSec > 0) {
                    rollingSupersetPools = advancePools(rollingSupersetPools, roundRestSec, biologicalParams);
                }
            }

            let ranInRound = false;
            for (let exIdx = 0; exIdx < activeExercises.length; exIdx++) {
                const ae = activeExercises[exIdx];
                const setForRound = ae.entryByRound.get(rIdx);
                if (!setForRound) continue;

                if (ranInRound && fatigueEnabled) {
                    rollingSupersetPools = advancePools(rollingSupersetPools, TRANSITION_REST_SEC, biologicalParams);
                }
                if (!ae.prePools) {
                    ae.prePools = createPoolState(rollingSupersetPools);
                }
                if (ae.completedEntries[0]?.roundIdx === rIdx) {
                    ae.preRound1Discount = fatigueEnabled
                        ? computePoolDiscount(rollingSupersetPools, ae.cleanName, biologicalParams, { liftKey: ae.liftKey }).discount
                        : 1.0;
                }
                if (fatigueEnabled) {
                    rollingSupersetPools = depletePoolsFromSet(rollingSupersetPools, setForRound, ae.oneRM || 100, ae.cleanName, biologicalParams, {
                        liftKey: ae.liftKey,
                        experienceLevel: expLevel,
                        k: ae.kVal,
                        type: setForRound.type,
                        bodyweight: bw
                    });
                }
                ranInRound = true;
            }
        }

        const finalSupersetPools = createPoolState(rollingSupersetPools);

        activeExercises.forEach((ae) => {
            const exPrePools = ae.prePools || createPoolState(initialPoolsSnap);
            const exPostPools = finalSupersetPools;
            const exType = ae.ex.type || ae.meta?.category || 'strength';
            const isNonCalibrationType = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance', 'cardio', 'isometric'].includes(exType);

            // Skip standalone bio calibration on multi-exercise supersets where interleaved transition fatigue confounds tau/eta fitting
            if (fatigueEnabled && onUpdateBiologicalParams && activeExercises.length === 1 && ae.validSets.length >= 2 && !isNonCalibrationType) {
                const bioSets = ae.validSets.map((cs, idx) => idx === 0
                    ? { ...cs, restTime: null, restSource: 'session_start' }
                    : {
                        ...cs,
                        targetRest: cardRestPrefSec ?? cs.targetRest,
                        restTime: ae.validSets[idx - 1]?.restTime ?? null,
                        restSource: (ae.validSets[idx - 1]?.restTime > 0)
                            ? (ae.validSets[idx - 1]?.restSource || 'timer')
                            : 'target'
                    });
                const traceSessionId = ae.pastLog?.sessionId || sessionId || '';
                onUpdateBiologicalParams((prev) =>
                    updateBiologicalParams(prev, bioSets, ae.cleanName, {
                        k: ae.kVal,
                        experienceLevel: expLevel,
                        initialPools: exPrePools,
                        interExerciseRestSec: initialPoolsSnap?.sessionWorkLoad > 0 ? 180 : 0,
                        dayId,
                        sessionId: traceSessionId,
                        bodyweight: bw,
                        traceId: `${dayId}-${traceSessionId}-ss-${supersetId}-${ae.liftKey}`
                    })
                );
            }

            let timestamp;
            if (ae.pastLog?.timestamp) {
                timestamp = ae.pastLog.timestamp;
            } else if (sessionDate && !isToday) {
                timestamp = new Date(sessionDate + 'T12:00:00').getTime();
            } else {
                timestamp = Date.now();
            }

            const logEntry = {
                exercise: ae.cleanName,
                timestamp,
                id: ae.pastLog?.id,
                originalSessionId: ae.pastLog?.sessionId,
                sessionId: ae.pastLog?.sessionId || sessionId,
                sets: ae.validSets,
                type: ae.ex.type || 'strength',
                programDay: dayId,
                superSetId: supersetId,
                muscles: ae.ex.muscles || ae.meta.muscles,
                cnsFactor: ae.ex.cns !== undefined ? ae.ex.cns : ae.meta.cns,
                axialFactor: ae.ex.axial !== undefined ? ae.ex.axial : ae.meta.axial,
                prePools: exPrePools,
                postPools: exPostPools,
                fatigueDiscount: ae.preRound1Discount
            };
            onCommitLog(ae.ssKey, logEntry);
        });

        setTimeout(() => setIsSaving(false), 500);
    };

    return (
        (isCompleted || isOptimisticallySaved) && !isExpanded ? (
            <div className="mb-4 bg-green-900/10 border border-green-500/20 rounded-xl p-4 flex justify-between items-center animate-fade-in shadow-sm">
                <div>
                    <h3 className="font-bold text-green-400 flex items-center gap-2">
                        <Icons.Check />
                        <span className="truncate max-w-[200px]">{title}</span>
                    </h3>
                    <div className="text-xs text-green-500/60 mt-1">Superset Completed</div>
                </div>
                <button
                    onClick={() => setExpanded(true)}
                    className="text-xs text-slate-500 underline hover:text-white"
                >
                    Edit
                </button>
            </div>
        ) : (
            <div className={`mb-4 transition-all duration-300 ${isExpanded ? 'bg-slate-900 border-l-4 border-blue-500 shadow-2xl' : 'bg-slate-900/40 border-l-4 border-blue-500/50 hover:bg-slate-800'} shadow-sm rounded-r-xl`}>
                <div className="p-6 cursor-pointer group" onClick={() => setExpanded(!isExpanded)}>
                    <div className="flex justify-between items-start">
                        <div>
                            <div className="flex items-center gap-2 mb-1">
                                <span className="text-[10px] font-black uppercase tracking-widest text-blue-400 border border-blue-500/30 px-1.5 py-0.5 rounded bg-blue-500/10">Superset</span>
                            </div>
                            <h3 className="text-lg font-bold text-white group-hover:text-blue-400 transition-colors">{title}</h3>
                            <div className="text-xs text-slate-500 mt-1">{roundCount} Rounds × {exercises.length} Exercises</div>
                        </div>
                        <div className="text-slate-500 group-hover:text-white transition-colors">
                            {isExpanded ? <Icons.Up /> : <Icons.Down />}
                        </div>
                    </div>
                </div>

                {isExpanded && (
                    <div className="px-4 pb-4 animate-fade-in">
                        <RestTargetBar
                            value={cardRestPrefSec}
                            globalDefault={preferredRestSec ?? null}
                            onSelect={handleSelectRestPref}
                            onSetDefault={onUpdatePreferredRest ? handleSetDefaultRestPref : null}
                        />
                        {/* Column labels */}
                        <div className="flex items-center gap-1.5 text-[9px] uppercase text-slate-600 font-bold tracking-wider mb-2 px-2">
                            <div className="w-[72px]">Exercise</div>
                            <div className="flex-1 min-w-0 text-center">Load / +kg</div>
                            <div className="flex-1 min-w-0 text-center">Reps / Time</div>
                            <div className="flex-1 min-w-0 text-center">RPE / Zone</div>
                            <div className="w-7 shrink-0"></div>
                        </div>
                        <div className="space-y-3">
                            {Array.from({ length: roundCount }).map((_, setIdx) => (
                                <div key={setIdx} className="bg-black/20 rounded-lg p-2 border border-slate-800/50">
                                    <div className="text-[10px] font-bold text-slate-600 uppercase tracking-widest pl-1 mb-2">Round {setIdx + 1}</div>
                                    <div className="space-y-1.5">
                                        {exercises.map((ex) => {
                                            const sets = sessionData[ex.name] || [];
                                            const set = sets[setIdx] || {};
                                            const isComplete = set.completed;

                                            return (
                                                <div key={`${ex.name}-${setIdx}`} className={`flex items-center gap-1.5 ${isComplete ? 'opacity-40' : ''}`}>
                                                    <div className="w-[72px] text-[10px] font-bold text-slate-400 truncate leading-tight">{ex.name}</div>

                                                    {/* Weight / +kg Field */}
                                                    <div className="flex-1 min-w-0 relative group/input">
                                                        <input
                                                            type="number"
                                                            placeholder={set.type === 'isometric' ? "+kg" : "kg"}
                                                            value={set.weight || ''}
                                                            onChange={(e) => updateSet(ex.name, setIdx, 'weight', e.target.value)}
                                                            className="w-full bg-slate-800 border-none rounded p-1 text-center text-sm font-mono text-yellow-500 focus:ring-1 focus:ring-yellow-500 placeholder-slate-700"
                                                        />
                                                        {set.type === 'isometric' && !set.weight && (
                                                            <span className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-700 pointer-events-none">+kg</span>
                                                        )}
                                                    </div>

                                                    {/* Reps / Time Field */}
                                                    <div className="flex-1 min-w-0 relative group/input">
                                                        <input
                                                            type="text"
                                                            placeholder={set.type === 'run' ? "dist" : (set.type === 'isometric' ? "sec" : "reps")}
                                                            value={set.reps || ''}
                                                            onChange={(e) => updateSet(ex.name, setIdx, 'reps', e.target.value)}
                                                            className="w-full bg-slate-800 border-none rounded p-1 text-center text-sm font-mono text-blue-400 focus:ring-1 focus:ring-blue-500 placeholder-slate-700"
                                                        />
                                                        {!set.reps && (
                                                            <span className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-700 pointer-events-none">
                                                                {set.type === 'run' ? 'km' : (set.type === 'isometric' ? 'sec' : 'reps')}
                                                            </span>
                                                        )}
                                                    </div>

                                                    {/* RPE / Zone Field */}
                                                    <div className="flex-1 min-w-0 relative group/input">
                                                        <input
                                                            type="number"
                                                            placeholder={set.type === 'run' ? "zone" : "RPE"}
                                                            value={set.rpe || ''}
                                                            onChange={(e) => updateSet(ex.name, setIdx, 'rpe', e.target.value)}
                                                            className="w-full bg-slate-800 border-none rounded p-1 text-center text-sm font-mono text-emerald-500 focus:ring-1 focus:ring-emerald-500 placeholder-slate-700"
                                                        />
                                                        {!set.rpe && (
                                                            <span className="absolute inset-0 flex items-center justify-center text-[10px] text-slate-700 pointer-events-none">
                                                                {set.type === 'run' ? 'zone' : 'RPE'}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <button
                                                        onClick={() => toggleSetComplete(ex.name, setIdx)}
                                                        className={`w-7 h-7 shrink-0 rounded flex items-center justify-center transition-colors ${isComplete ? 'bg-green-500/20 text-green-500' : 'bg-slate-800 text-slate-600 hover:text-white'}`}
                                                    >
                                                        <Icons.Check size={14} />
                                                    </button>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    {/* Rest Timer — below exercises */}
                                    {(() => {
                                        const isRunning = activeTimerRound === setIdx && !!restStart;
                                        let clk = null;
                                        let progressPct = 0;
                                        let targetSec = cardRestPrefSec ?? 120;
                                        if (isRunning && fatigueEnabled) {
                                            let poolAfter = resolveSupersetInitialPools({
                                                fatigueEnabled,
                                                exercises,
                                                pastLogs,
                                                dayId,
                                                fatiguePools,
                                                systemicFatigue
                                            });
                                            if (poolAfter.sessionWorkLoad > 0) {
                                                poolAfter = advancePools(poolAfter, 180, biologicalParams);
                                            }
                                            const primaryName = normalizeExerciseName(exercises[0]?.name || 'Compound');
                                            const bw = Number(bodyweight) || 75;
                                            for (let rIdx = 0; rIdx <= setIdx; rIdx++) {
                                                if (rIdx > 0) {
                                                    const prevFirst = (sessionData[exercises[0]?.name] || [])[rIdx - 1] || {};
                                                    const rSec = resolveSupersetRoundRestSec(prevFirst, primaryName, cardRestPrefSec);
                                                    if (rSec > 0) {
                                                        poolAfter = advancePools(poolAfter, rSec, biologicalParams);
                                                    }
                                                }
                                                let ranInClockRound = false;
                                                for (let exIdx = 0; exIdx < exercises.length; exIdx++) {
                                                    const ex = exercises[exIdx];
                                                    const exClean = normalizeExerciseName(ex.name);
                                                    const exKey = getLiftKey(exClean);
                                                    const exSet = (sessionData[ex.name] || [])[rIdx];
                                                    if (exSet && Number(exSet.reps) > 0) {
                                                        if (ranInClockRound) {
                                                            poolAfter = advancePools(poolAfter, TRANSITION_REST_SEC, biologicalParams);
                                                        }
                                                        const rmVal = user1RM?.[exKey];
                                                        const baseRM = typeof rmVal === 'number' ? rmVal : (rmVal?.e1rm || 0);
                                                        const ex1RM = baseRM > 0 ? baseRM : (exSet.autoBase1RM > 0 ? exSet.autoBase1RM : (Number(exSet.weight) > 0 ? Number(exSet.weight) * 1.25 : 100));
                                                        poolAfter = depletePoolsFromSet(poolAfter, exSet, ex1RM, exClean, biologicalParams, {
                                                            liftKey: exKey,
                                                            experienceLevel: expLevel,
                                                            type: exSet.type,
                                                            bodyweight: bw
                                                        });
                                                        ranInClockRound = true;
                                                    }
                                                }
                                            }
                                            const firstSet = (sessionData[exercises[0]?.name] || [])[setIdx] || {};
                                            targetSec = resolveEffectiveRest(
                                                { ...firstSet, targetRest: cardRestPrefSec ?? firstSet.targetRest, restTime: null },
                                                primaryName,
                                                { preferredRestSec: cardRestPrefSec }
                                            ).targetRestSec || 120;
                                            clk = computeLiveRecoveryClock(poolAfter, timeElapsed, targetSec, primaryName, biologicalParams);
                                            progressPct = Math.min(100, Math.round((timeElapsed / Math.max(1, targetSec)) * 100));
                                        }
                                        return (
                                            <div
                                                className={`relative overflow-hidden mt-2 min-h-7 py-0.5 px-2.5 border ${isRunning ? 'border-green-500/30 bg-green-500/5' : 'border-slate-800 bg-slate-900/30'} rounded-full flex items-center justify-center cursor-pointer hover:border-slate-700 transition-colors select-none gap-1.5`}
                                                onClick={() => handleTimerClick(setIdx)}
                                            >
                                                <Icons.Clock size={10} className={isRunning ? 'text-green-500 animate-pulse shrink-0' : 'text-slate-600 shrink-0'} />
                                                <span className={`font-mono font-bold text-[10px] leading-tight truncate ${isRunning ? 'text-green-400' : 'text-slate-500'}`}>
                                                    {activeTimerRound === setIdx && restStart
                                                        ? formatTime(timeElapsed)
                                                        : (cardRestPrefSec !== null && fatigueEnabled ? `REST · ${formatTime(cardRestPrefSec)}` : 'REST')}
                                                    {formatRecoveryClockSuffix(clk ? { ...clk, targetSec } : null, formatTime)}
                                                </span>
                                                {clk && (
                                                    <div
                                                        className={`absolute bottom-0 left-0 h-[2px] transition-all duration-500 ${clk.isTargetReached ? 'bg-emerald-400' : 'bg-green-500/70'}`}
                                                        style={{ width: `${progressPct}%` }}
                                                    />
                                                )}
                                            </div>
                                        );
                                    })()}
                                </div>
                            ))}
                        </div>

                        {/* Add Round Button */}
                        <button
                            onClick={addRound}
                            className="w-full mt-3 py-2.5 border border-dashed border-slate-800 text-slate-500 hover:border-slate-600 hover:text-slate-300 rounded-lg flex justify-center items-center gap-2 transition-colors text-xs font-bold"
                        >
                            <Icons.Plus size={12} /> Add Round
                        </button>

                        <div className="mt-4 flex gap-2">
                            <button
                                ref={saveButtonRef}
                                disabled={isSaving}
                                onClick={handleSaveAll}
                                className={`flex-1 ${scoreReveal !== null
                                    ? 'bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 text-white shadow-[0_0_20px_rgba(16,185,129,0.6)] border border-emerald-300/80 animate-score-pop'
                                    : isSaving
                                        ? 'bg-slate-700 text-white'
                                        : 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-900/20'
                                    } py-3 rounded-lg text-sm font-bold flex items-center justify-center gap-2 transition-all duration-300`}
                            >
                                {scoreReveal !== null ? (
                                    <span className="flex items-center gap-1.5 font-black text-sm tracking-wide">
                                        <span className="text-amber-300 text-base drop-shadow-sm">⚡</span>
                                        <span className="tabular-nums">+{scoreReveal}</span>
                                        <span className="text-[11px] uppercase tracking-wider text-emerald-200 font-extrabold">PTS EARNED!</span>
                                    </span>
                                ) : isSaving ? (
                                    <span className="animate-pulse">Logging...</span>
                                ) : (
                                    <><Icons.Save /> Log Superset</>
                                )}
                            </button>
                        </div>
                        {showRPEInfo && <RPEInfoModal />}
                    </div>
                )}
            </div>
        )
    );
});
