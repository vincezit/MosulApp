import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Icons } from './Icons';
import { InfoTooltip, RPEInfoModal } from './ui/InfoTooltip';
import { TimeInput } from './ui/TimeInput';
import { calculatePersonalizedK, calculateRPEConfidence, calculateLoadFrom1RM, calculateRepsFrom1RM, calculateRPEFrom1RM, getLiftKey, normalizeExerciseName, formatPace, calculateSetStress, calculateE1RM, updateFatigueSensitivity, calculateCurrent1RM, getExerciseMetadata, calculateOverloadIncrement, calculateFatigueDiscount, calculateRelevantFatigue, getLocalToday, getExerciseDefaultK, getExerciseDefaultFatigueSensitivity, updateRollingK, formatDisplayDate, K_MODEL_VERSION } from '../utils/helpers';
import {
    createPoolState,
    advancePools,
    resolveEffectiveRest,
    depletePoolsFromSet,
    computePoolDiscount,
    computeLiveRecoveryClock,
    liftPoolsFromLegacyFatigue,
    updateBiologicalParams,
    formatRecoveryClockSuffix
} from '../utils/fatigue/biologicalBudgets';
import { RestTargetBar } from './ui/RestTargetBar';
import { SCALAR_MATRIX } from '../utils/mhe/scalars';
import { calculateExercisePowerScore, launchScoreFlightSequence, flushScoreFlightSequence } from '../utils/gamification';
import { AppModal } from './ui/AppModal';
import { LastRunGraph } from './LastRunGraph';
import { engineTelemetry } from '../utils/engineTelemetry';

export const ExerciseCard = React.memo(function ExerciseCard({ dayId, sessionId, index, totalItems, lift, lastSession, pastLog, isPastDay, draftSets, onUpdateDraft, onCommitLog, onRename, onReorder, onDelete, user1RM, mheStates = {}, userRunProfile, isCompleted, logs = [], kBase, systemicFatigue, fatigueEnabled, updateDailyStress, expLevel, sessionDate, fatigueParams, onUpdateFatigueParams, fatiguePools = null, biologicalParams = null, onUpdateBiologicalParams = null, onNext, draftKey, isSession = true, bodyweight, onStartRun, userAge, userSex, weightSuggestionsEnabled = true, preferredRestSec = null, onUpdatePreferredRest = null, exerciseLibrary = [], onExerciseScoreEarned = null }) {
    const liftName = useMemo(() => normalizeExerciseName(typeof lift === 'string' ? lift : (lift.name || "Exercise")), [lift]);
    const [modalConfig, setModalConfig] = useState(null);
    const [showHistory, setShowHistory] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editName, setEditName] = useState(liftName);
    const [showAddMenu, setShowAddMenu] = useState(false);
    const [showRPEInfo, setShowRPEInfo] = useState(false);
    const [showPrevPerformance, setShowPrevPerformance] = useState(false);
    const [scoreReveal, setScoreReveal] = useState(null);
    const saveButtonRef = useRef(null);

    // Helpers to format MM:SS
    const formatMinutesAsMMSS = useCallback((val) => {
        const mins = Math.floor(val || 0);
        const secs = Math.round(((val || 0) - mins) * 60);
        return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
    }, []);

    const formatSecondsAsMMSS = useCallback((seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    }, []);


    const liftKey = useMemo(() => getLiftKey(liftName), [liftName]);

    // Strictly filter logs to THIS specific exercise (normalized, committed only)
    const exerciseLogs = useMemo(() => {
        if (!Array.isArray(logs) || logs.length === 0) return [];
        const cleanLift = normalizeExerciseName(liftName || '').trim().toLowerCase();
        return logs
            .filter(l => l && l.status !== 'pending' && !l.isExcluded && normalizeExerciseName(l.exercise || '').trim().toLowerCase() === cleanLift)
            .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
    }, [logs, liftName]);

    const priorExerciseLogs = useMemo(() => {
        if (exerciseLogs.length === 0) return [];

        let referenceTimestamp = Date.now();
        if (pastLog?.timestamp) {
            referenceTimestamp = Number(pastLog.timestamp);
        } else if (sessionDate) {
            const [year, month, day] = sessionDate.split('-').map(Number);
            const isPastDate = sessionDate < getLocalToday();
            const d = isPastDate
                ? new Date(year, month - 1, day, 0, 0, 0, 0)
                : new Date(year, month - 1, day, 23, 59, 59, 999);
            if (!isNaN(d.getTime())) {
                referenceTimestamp = d.getTime();
            }
        }

        return exerciseLogs.filter(log => {
            const logTs = Number(log.timestamp);
            return !isNaN(logTs) && logTs < referenceTimestamp && log.id !== pastLog?.id && (!sessionId || String(log.sessionId) !== String(sessionId));
        });
    }, [exerciseLogs, pastLog, sessionDate, sessionId]);

    const previousSessionLog = useMemo(() => {
        return priorExerciseLogs[0] || null;
    }, [priorExerciseLogs]);


    // Draft/Session State (must be above hooks that target them)
    const [notes, setNotes] = useState(() => draftSets?._notes || "");
    const [restStart, setRestStart] = useState(() => draftSets?._timerStart || null);
    const [activeTimerSetId, setActiveTimerSetId] = useState(() => draftSets?._timerSetId ?? null);
    const prePoolsSnapshotRef = useRef(createPoolState());
    const postPoolsSnapshotRef = useRef(createPoolState());
    const poolsAfterSetsRef = useRef([]);
    const devLiveSnapshotRef = useRef(null);
    const lastOverloadRef = useRef(0);
    const [timeElapsed, setTimeElapsed] = useState(() => {
        if (draftSets?._timerStart) return Math.floor((Date.now() - draftSets._timerStart) / 1000);
        return 0;
    });
    const [customInputMode, setCustomInputMode] = useState(null); // index of group
    const [customTag, setCustomTag] = useState("");

    // Endurance State
    const [isStationary, setIsStationary] = useState(false);
    const [incline, setIncline] = useState(0);

    const [isExpanded, setExpanded] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isOptimisticallySaved, setIsOptimisticallySaved] = useState(false);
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

    const meta = useMemo(() => getExerciseMetadata(liftName), [liftName]);
    const libraryEntry = useMemo(() => {
        const clean = (liftName || '').trim().toLowerCase();
        return exerciseLibrary.find(e => (e.name || '').trim().toLowerCase() === clean);
    }, [liftName, exerciseLibrary]);
    const increment = Number(lift.increment) || Number(libraryEntry?.increment) || 2.5;

    const handleShowFatigueDetails = useCallback((target) => {
        const disc = Number(target?.discount || 1);
        const discountPct = ((1 - disc) * 100).toFixed(1);
        const rawTarget = Number(target?.rawSuggestion || 0);
        const freshTarget = (target?.freshSuggestion && (! (disc < 0.999 && Math.abs(target.freshSuggestion - rawTarget) < 0.05)))
            ? Number(target.freshSuggestion)
            : (disc > 0.01 ? rawTarget / disc : rawTarget);
        const details = [
            { label: "Fresh Target Load", value: `${freshTarget.toFixed(2)} kg` },
            { label: "Unrounded Decay Target", value: `${rawTarget.toFixed(2)} kg` },
            { label: "Barbell Snap Increment", value: `${increment.toFixed(2)} kg` },
            { label: "Snapped Target Load", value: `${Number(target?.suggestion || 0).toFixed(2)} kg` },
            { label: "Fatigue Discount", value: `${discountPct}%` }
        ];
        if (target?.weight && Number(target.weight) > 0 && Math.abs(Number(target.weight) - Number(target.suggestion || 0)) >= 0.1) {
            details.push({
                label: "Active Entered Load",
                value: `${Number(target.weight).toFixed(2)} kg (Est. ${target.suggestedReps} reps @ RPE ${target.suggestedRPE})`
            });
        }
        setModalConfig({
            title: "FATIGUE DECAY CALCULATION",
            description: "Real-time fatigue auto-regulation adjusted this set:",
            type: "warning",
            details,
            confirmText: "UNDERSTOOD",
            cancelText: null,
            onConfirm: () => setModalConfig(null)
        });
    }, [increment]);

    useEffect(() => {
        if (isExpanded) {
            console.log(`[DEBUG PREV SESSION] Lift: ${liftName} | Logs Count: ${logs?.length} | Has pastLog: ${!!pastLog} | Previous Log:`, previousSessionLog);
        }
    }, [isExpanded, liftName, logs, pastLog, previousSessionLog]);

    const liftType = useMemo(() => {
        // Only trust specific non-generic types directly
        if (lift.type && ['run', 'cycle', 'swim', 'row', 'hike', 'isometric', 'bodyweight'].includes(lift.type)) {
            return lift.type;
        }

        const name = (liftName || '').toLowerCase();

        // 1. HARDCODED ENDURANCE KEYWORDS (User Requested)
        if (/\b(run|running|jog|sprint)\b/i.test(name)) return 'run';
        if (/\b(cycle|cycling|bike|biking|ride|spinning)\b/i.test(name)) return 'cycle';
        if (/\b(swim|swimming|pool|lap)\b/i.test(name)) return 'swim';
        if (/\b(rowing|concept2|erg)\b/i.test(name)) return 'row';

        if (/\b(hike|hiking|ruck|rucking|walk|walking)\b/i.test(name)) return 'hike';
        if (/\b(elliptical|cross trainer|stair|stepper|climber|skipping|jump rope)\b/i.test(name)) return 'run';

        // 2. ISOMETRIC KEYWORDS
        if (/\b(plank|hold|iso|isometric|wall sit|l-sit|dead hang|hang|static)\b/i.test(name)) return 'isometric';

        // 3. Metadata Check (Secondary)
        const meta = getExerciseMetadata(liftName);
        if (meta && meta.category) {
            const cat = meta.category.toLowerCase();
            if (cat === 'endurance' || cat === 'cardio') {
                if (name.includes('cycle') || name.includes('bike')) return 'cycle';
                if (name.includes('swim')) return 'swim';
                if (name.includes('row')) return 'row';
                if (name.includes('hike') || name.includes('ruck')) return 'hike';
                return 'run';
            }
            if (cat === 'isometric') return 'isometric';
            if (cat === 'bodyweight') return 'bodyweight';
        }

        // 4. Fallback / Existing Checks
        if (lift.type === 'run' || lift.type === 'endurance' || lift.type === 'cardio' || lift.group === 'cardio') return 'run';

        return 'strength';
    }, [lift.type, lift.group, liftName]);

    // Use liftType directly instead of local state
    const isRun = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance', 'cardio'].includes(liftType);
    const isIsometric = liftType === 'isometric';
    const isBodyweight = liftType === 'bodyweight';
    const effectiveFatigue = fatigueEnabled ? systemicFatigue : { peripheral: {}, cns: 0, axial: 0 };
    const effectiveSensitivity = useMemo(() => {
        if (fatigueParams?.[liftKey]?.sensitivity) return Number(fatigueParams[liftKey].sensitivity);
        if (fatigueParams?.sensitivity) return Number(fatigueParams.sensitivity);
        return getExerciseDefaultFatigueSensitivity(liftName, expLevel);
    }, [liftKey, fatigueParams, liftName, expLevel]);

    const kData = useMemo(() => {
        const isIsolation = (meta?.cns || 0) <= 0.4 && (meta?.axial || 0) <= 0.2;
        const maxValidK = isIsolation ? 36 : 46;
        const persistedK = mheStates?.[liftKey]?.k_pers;
        const persistedModelV = mheStates?.[liftKey]?.k_model_v;
        if (persistedModelV === K_MODEL_VERSION && persistedK && Number(persistedK) >= 24 && Number(persistedK) <= maxValidK) {
            return {
                k: Number(persistedK),
                confidence: mheStates[liftKey]?.k_confidence ?? 0.8,
                sampleCount: mheStates[liftKey]?.k_samples ?? 1,
                meanSampleK: Number(persistedK),
                k_model_v: K_MODEL_VERSION
            };
        }
        const defaultK = getExerciseDefaultK(liftName, kBase);
        const safeLogs = Array.isArray(logs) ? logs : [];
        return calculatePersonalizedK(safeLogs, liftName, defaultK);
    }, [logs, liftName, kBase, liftKey, mheStates, meta]);
    const k = kData.k;

    const enduranceOverload = useMemo(() => {
        if (!isRun) return 1.0;

        const thirtyDaysAgo = Date.now() - (30 * 24 * 60 * 60 * 1000);
        const relevantLogs = (logs || []).filter(l => l.exercise === liftName && l.timestamp > thirtyDaysAgo);

        if (relevantLogs.length > 0) {
            let maxDuration = 0;
            relevantLogs.forEach(l => {
                let duration = 0;
                (l.sets || []).forEach(s => duration += Number(s.reps || 0));
                if (duration > maxDuration) maxDuration = duration;
            });

            const baseDuration = lift.defaultReps || 30;
            if (maxDuration >= baseDuration && baseDuration > 0) {
                // Add 10% to the maximum completed duration, capped at 2x base for safety
                const progressiveMultiplier = (maxDuration * 1.1) / baseDuration;
                return Math.min(2.0, Math.max(1.0, progressiveMultiplier));
            }
        }
        return 1.0;
    }, [isRun, logs, liftName, lift.defaultReps]);

    const enduranceSplitsInfo = useMemo(() => {
        if (!isRun) return null;
        const sourceLog = (pastLog && (pastLog.splits?.length > 1 || pastLog.sets?.[0]?.splits?.length > 1))
            ? pastLog
            : (previousSessionLog && (previousSessionLog.splits?.length > 1 || previousSessionLog.sets?.[0]?.splits?.length > 1))
                ? previousSessionLog
                : (lastSession && (lastSession.splits?.length > 1 || lastSession.sets?.[0]?.splits?.length > 1))
                    ? lastSession
                    : null;
        if (!sourceLog) return null;
        const s = sourceLog.splits || sourceLog.sets?.[0]?.splits;
        if (!Array.isArray(s) || s.length < 2) return null;
        const isCurrentSession = sourceLog === pastLog;
        const sportLabel = liftType === 'cycle' ? 'Ride' : liftType === 'hike' ? 'Hike' : 'Run';
        const title = isCurrentSession
            ? `Completed ${sportLabel} Splits`
            : `Previous ${sportLabel} Splits`;
        return { splits: s, title, sportType: liftType };
    }, [isRun, pastLog, previousSessionLog, lastSession, liftType]);

    const [isExcluded, setIsExcluded] = useState(pastLog?.isExcluded || false);

    // STABLE HANDLERS: Wrap external props to avoid inline arrow functions in render


    const handleCommit = useCallback((logData) => {
        if (onCommitLog) onCommitLog(draftKey, {
            ...logData,
            programDay: dayId,
            originalSessionId: pastLog?.sessionId,
            prePools: logData?.prePools || prePoolsSnapshotRef.current,
            postPools: logData?.postPools || postPoolsSnapshotRef.current
        });
    }, [onCommitLog, draftKey, dayId, pastLog?.sessionId]);

    const handleDelete = useCallback(() => {
        if (onDelete) onDelete(dayId, index, isSession, lift?.id || liftName);
    }, [onDelete, dayId, index, isSession, lift, liftName]);

    const handleRenameFunc = useCallback((name) => {
        if (onRename) onRename(dayId, index, name, isSession);
    }, [onRename, dayId, index, isSession]);

    const handleReorderFunc = useCallback((from, to) => {
        if (onReorder) onReorder(dayId, from, to, isSession);
    }, [onReorder, dayId, isSession]);

    // Helper: Resolve the grounded baseline 1RM for this exercise
    // STRICT RULE: Once >= 1 empirical log exists for this exercise, progression is 100% driven
    // by empirical history of this specific lift — NEVER by SCALAR_MATRIX or parent cross-derivation.
    // Helper: Resolve the grounded baseline 1RM for this exercise
    // STRICT RULE: Once >= 1 empirical log exists for this exercise, progression is 100% driven
    // by empirical history of this specific lift — NEVER by SCALAR_MATRIX or parent cross-derivation.
    const resolveGroundedBase1RM = useCallback(() => {
        let empirical1RM = 0;
        const candidateLog = previousSessionLog || (exerciseLogs.length > 0 ? exerciseLogs[0] : null);

        const extractBestE1RMFromLog = (log, ignoreAutoFlag = false, allowSubmaximal = false) => {
            if (!log || !Array.isArray(log.sets)) return 0;
            const validE1RMs = [];
            const preExerciseDisc = Number(log.sets?.[0]?.discount) || 1.0;
            log.sets.forEach(s => {
                if (s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial') return;
                if (!ignoreAutoFlag && s.isAutoSuggested) return;
                const w = Number(s.weight) || 0;
                const r = Number(s.reps) || 0;
                if (r > 20) return; // Ignore high-rep endurance sets and fat-finger typos (e.g., 67 reps)
                const rp = (s.rpe === '' || s.rpe === null || s.rpe === undefined || isNaN(Number(s.rpe)))
                    ? 8.0
                    : Math.max(5.0, Math.min(10.0, Number(s.rpe)));
                // Sub-maximal recovery/deload sets (< RPE 7.0 without a perfect prescription match)
                // must NOT overwrite an athlete's grounded 1RM baseline (matches App.jsx & replay).
                if (!allowSubmaximal && rp < 7.0 && !s.isPerfectMatch) return;
                if (w > 0 && r > 0) {
                    const e = calculateE1RM(w, r, rp, k);
                    if (e > 0) {
                        const priorCap = Number(log.preSessionBase1RM) || 0;
                        const preserved = (!log.isDetrainedReturn && priorCap > 0 && preExerciseDisc > 0.3 && preExerciseDisc < 0.995)
                            ? Math.min(priorCap, e / Math.max(0.75, preExerciseDisc))
                            : e;
                        validE1RMs.push(Math.max(e, preserved));
                    }
                }
            });
            if (validE1RMs.length === 0) return 0;
            if (validE1RMs.length === 1) return validE1RMs[0];
            // Intra-session typo guardrail: if multiple working sets exist, reject single-set outliers > 1.40x median
            const sorted = [...validE1RMs].sort((a, b) => a - b);
            const median = sorted[Math.floor(sorted.length / 2)];
            const filtered = validE1RMs.filter(e => e <= median * 1.40);
            return Math.max(...(filtered.length > 0 ? filtered : validE1RMs));
        };

        // 1. Check most recent log (strictly user-typed hard sets first, then fallback to accepted suggested hard sets)
        empirical1RM = extractBestE1RMFromLog(candidateLog, false, false);
        if (empirical1RM === 0 && candidateLog) {
            empirical1RM = extractBestE1RMFromLog(candidateLog, true, false);
        }

        // Scan earlier logs of this lift if needed (skipping sub-maximal deloads < RPE 7.0)
        if (empirical1RM === 0 && exerciseLogs.length > 0) {
            for (const log of exerciseLogs) {
                empirical1RM = extractBestE1RMFromLog(log, true, false);
                if (empirical1RM > 0) break;
            }
        }

        if (empirical1RM > 0) {
            return empirical1RM;
        }

        // 2. Stored user1RM baseline (handles onboarding cold start OR when only deloads were recently logged)
        const directStored1RM = Number(user1RM?.[liftKey]) || 0;
        if (directStored1RM > 0) {
            return directStored1RM;
        }

        // 2b. Sub-maximal fallback only when no hard session or stored 1RM exists anywhere
        if (candidateLog) {
            const submax1RM = extractBestE1RMFromLog(candidateLog, true, true);
            if (submax1RM > 0) return submax1RM;
        }

        // 3. Cold Start (0 empirical logs & no direct 1RM): Use SCALAR_MATRIX from parent or bodyweight
        const config = SCALAR_MATRIX[liftKey];
        if (config && config.parent && Number(user1RM?.[config.parent]) > 0) {
            return Number(user1RM[config.parent]) * config.scalar;
        }

        const exMeta = getExerciseMetadata(liftName);
        const isHeavyCompound = (exMeta.cns || 0) >= 0.8;
        const isModerate = (exMeta.cns || 0) >= 0.4;
        const bw = Number(bodyweight) || 75;
        return isHeavyCompound ? (bw * 0.8) : isModerate ? (bw * 0.5) : (bw * 0.25);
    }, [previousSessionLog, exerciseLogs, k, user1RM, liftKey, liftName, bodyweight]);

    const resolveInitialPools = useCallback(() => {
        if (!fatigueEnabled) return createPoolState();
        if (isPastDay && fatiguePools) return createPoolState(fatiguePools);
        const pastPrePools = pastLog?.prePools || pastLog?.prePoolsSnapshot || pastLog?.sessionPoolsSnapshot || null;
        if (pastPrePools) return createPoolState(pastPrePools);
        if (fatiguePools) return createPoolState(fatiguePools);
        return liftPoolsFromLegacyFatigue(effectiveFatigue);
    }, [fatigueEnabled, isPastDay, pastLog, fatiguePools, effectiveFatigue]);

    const recalculateSets = (sourceSets) => {
        let currentPools = resolveInitialPools();
        const prePoolsSnapshot = createPoolState(currentPools);
        prePoolsSnapshotRef.current = prePoolsSnapshot;
        postPoolsSnapshotRef.current = prePoolsSnapshot;
        const poolsBeforeSets = [];
        const poolsAfterSets = [];
        const setRestUsed = [];
        const setRestIsReliable = [];
        let currentFatigue = {
            peripheral: { ...(effectiveFatigue.peripheral || {}) },
            cns: effectiveFatigue.cns || 0,
            axial: effectiveFatigue.axial || 0
        };

        const hasEmpiricalHistory = Boolean(previousSessionLog) || exerciseLogs.length > 0;
        const stored1RM = Number(user1RM?.[liftKey]) || 0;
        const isColdStart = !hasEmpiricalHistory && stored1RM === 0;
        const base1RM = resolveGroundedBase1RM();
        const refNowMs = pastLog?.timestamp
            ? Number(pastLog.timestamp)
            : (sessionDate ? (new Date(sessionDate + 'T12:00:00').getTime() || Date.now()) : Date.now());
        const daysSincePriorSession = previousSessionLog?.timestamp
            ? Math.max(0, (refNowMs - Number(previousSessionLog.timestamp)) / 86400000)
            : 0;
        const isDetrainedReturn = daysSincePriorSession >= 14;

        const overload = isColdStart ? 0 : calculateOverloadIncrement(
            base1RM,
            expLevel,
            bodyweight,
            liftName,
            priorExerciseLogs,
            mheStates[liftKey],
            { age: userAge, sex: userSex }
        );
        lastOverloadRef.current = overload;
        const sessionTarget1RM = base1RM + overload;
        let runningSession1RM = sessionTarget1RM;
        let isColdStartCalibrated = false;
        let hasCalibratedWorkingSet = false;

        console.log(`[DEBUG MHE-OVERLOAD] ${liftName}: Stored 1RM=${stored1RM}kg | Grounded Base1RM=${base1RM.toFixed(1)}kg | Overload=+${overload.toFixed(2)}kg | Target=${runningSession1RM.toFixed(2)}kg | ColdStart=${isColdStart}`);
        if (engineTelemetry.isRecording) {
            engineTelemetry.log('1ERM', {
                lift: liftName,
                stored1RM,
                base1RM,
                overload,
                target1RM: runningSession1RM,
                isColdStart
            }, `${liftName}: Base 1RM = ${base1RM.toFixed(1)}kg (Overload: +${overload.toFixed(2)}kg) -> Target 1eRM = ${runningSession1RM.toFixed(1)}kg`);

            engineTelemetry.log('LEARNED_CONSTANTS', {
                lift: liftName,
                constant: 'K_REP_ENDURANCE',
                k: kData.k,
                confidence: kData.confidence,
                sampleCount: kData.sampleCount,
                meanSampleK: kData.meanSampleK,
                priorK: kBase
            }, `${liftName}: Rep-Discrepancy Factor K = ${kData.k} (Confidence: ${(kData.confidence * 100).toFixed(0)}%, Samples: ${kData.sampleCount})`);
        }

        const resolvedSets = [];
        for (let i = 0; i < sourceSets.length; i++) {
            const s = sourceSets[i];
            const prevResolved = i > 0 ? resolvedSets[i - 1] : null;
            const prevIsModifierSet = prevResolved && (prevResolved.type === 'warmup' || prevResolved.type === 'drop' || prevResolved.type === 'myo' || prevResolved.type === 'partial');

            if (isRun) {
                const effectiveDist = (s.weight !== undefined && s.weight !== null && s.weight !== '') ? s.weight : (s.suggestion || 0);
                const effectiveDur = Number(s.reps) || 0;
                const runZone = Number(s.rpe) || 2;
                const runRpe = Math.min(9.5, Math.max(4.0, 3.5 + runZone * 1.2));
                if (fatigueEnabled && effectiveDur > 0) {
                    if (i > 0) currentPools = advancePools(currentPools, 60, biologicalParams, { enduranceProfile: userRunProfile });
                    currentPools = depletePoolsFromSet(
                        currentPools,
                        { duration: effectiveDur, reps: effectiveDur, rpe: runRpe },
                        100,
                        liftName,
                        biologicalParams,
                        { liftKey, experienceLevel: expLevel, type: 'endurance', sportType: liftType, bodyweight: Number(bodyweight) || 75 }
                    );
                }
                poolsBeforeSets[i] = createPoolState(currentPools);
                poolsAfterSets[i] = createPoolState(currentPools);
                if (i === sourceSets.length - 1) {
                    prePoolsSnapshotRef.current = prePoolsSnapshot;
                    postPoolsSnapshotRef.current = createPoolState(currentPools);
                    poolsAfterSetsRef.current = poolsAfterSets;
                }
                let dynamicPace = s.pace || 0;
                if (effectiveDist > 0 && effectiveDur > 0) {
                    dynamicPace = effectiveDur / effectiveDist;
                }

                resolvedSets.push({
                    ...s,
                    weight: (s.weight !== undefined && s.weight !== null && s.weight !== '') ? s.weight : null,
                    isStationary,
                    incline,
                    pace: dynamicPace
                });
                continue;
            }

            if (isIsometric || isBodyweight) {
                const prevRawSet = i > 0 ? sourceSets[i - 1] : null;
                const prevHasTimer = Boolean(prevRawSet && prevRawSet.restTime !== null && prevRawSet.restTime !== undefined && Number(prevRawSet.restTime) > 0);
                const cardRestPref = sourceSets?._restPrefSec !== undefined ? sourceSets._restPrefSec : (preferredRestSec ?? null);
                const prevType = prevRawSet?.type || s.type;
                const isPrevDensity = prevType === 'warmup' || prevType === 'drop' || prevType === 'myo' || prevType === 'partial' || prevType === 'rest_pause';
                const restQuery = i === 0
                    ? { ...s, restTime: null }
                    : {
                        ...s,
                        type: prevType,
                        targetRest: isPrevDensity ? (s.targetRest ?? prevRawSet?.targetRest) : (cardRestPref ?? s.targetRest ?? prevRawSet?.targetRest),
                        restTime: prevHasTimer ? prevRawSet.restTime : s.restTime,
                        restSource: prevHasTimer ? (prevRawSet.restSource || 'timer') : s.restSource
                    };
                const rInfo = resolveEffectiveRest(restQuery, liftName, {
                    isFirstSet: i === 0,
                    interExerciseRestSec: (i === 0 && currentPools.sessionWorkLoad > 0) ? 240 : 0,
                    preferredRestSec: cardRestPref
                });
                if (rInfo.restSec > 0) {
                    currentPools = advancePools(currentPools, rInfo.restSec, biologicalParams, { enduranceProfile: userRunProfile });
                }
                poolsBeforeSets[i] = createPoolState(currentPools);
                setRestUsed[i] = rInfo.restSec || 0;
                setRestIsReliable[i] = Boolean(rInfo.reliableForTauFit);
                if (fatigueEnabled) {
                    const effWt = (s.weight !== undefined && s.weight !== null && s.weight !== '') ? Number(s.weight) || 0 : 0;
                    const effRep = Number(s.reps) || (isIsometric ? 30 : 10);
                    const effRpe = Number(s.rpe) || Number(lift.targetRpe) || 7;
                    currentPools = depletePoolsFromSet(
                        currentPools,
                        {
                            ...s,
                            weight: effWt,
                            reps: effRep,
                            duration: isIsometric ? effRep : undefined,
                            rpe: effRpe,
                            setType: isIsometric ? 'isometric' : 'bodyweight'
                        },
                        runningSession1RM || (Number(bodyweight) || 75),
                        liftName,
                        biologicalParams,
                        { liftKey, experienceLevel: expLevel, k, type: isIsometric ? 'isometric' : 'strength', bodyweight: Number(bodyweight) || 75 }
                    );
                }
                poolsAfterSets[i] = createPoolState(currentPools);
                if (i === sourceSets.length - 1) {
                    prePoolsSnapshotRef.current = prePoolsSnapshot;
                    postPoolsSnapshotRef.current = createPoolState(currentPools);
                    poolsAfterSetsRef.current = poolsAfterSets;
                }
                resolvedSets.push({
                    ...s,
                    weight: (s.weight !== undefined && s.weight !== null && s.weight !== '') ? s.weight : null,
                    restTime: s.restTime
                });
                continue;
            }

            // Program target values for deterministic fallback
            const programTargetRPE = Number(s.originalRPE ?? lift.targetRpe ?? 8.0);
            let programTargetReps = Number(s.originalReps ?? lift.defaultReps ?? 10);

            const isModifierSet = s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial';

            // If a preceding working set had its working rep target (>= 3 reps) explicitly edited by the user,
            // carry that working rep target forward to subsequent unedited normal sets so Set 3 doesn't jump back to defaultReps (e.g. 10).
            let effectiveSetRepsVal = s.reps;
            if (i > 0 && !isModifierSet && prevResolved && !prevIsModifierSet && !s.userEditedReps) {
                const prevEffectiveReps = (prevResolved.reps !== null && prevResolved.reps !== undefined && prevResolved.reps !== '')
                    ? Number(prevResolved.reps)
                    : Number(prevResolved.suggestedReps || programTargetReps);
                if (prevResolved.userEditedReps && prevEffectiveReps >= 3) {
                    programTargetReps = prevEffectiveReps;
                    if (effectiveSetRepsVal === s.originalReps) {
                        effectiveSetRepsVal = prevEffectiveReps;
                    }
                }
            }

            const hasUserReps = effectiveSetRepsVal !== '' && effectiveSetRepsVal !== null && effectiveSetRepsVal !== undefined && Number(effectiveSetRepsVal) > 0;
            const hasUserRPE = s.rpe !== '' && s.rpe !== null && s.rpe !== undefined && Number(s.rpe) > 0;
            const hasUserWeight = s.weight !== '' && s.weight !== null && s.weight !== undefined && Number(s.weight) > 0;

            const calcReps = (!hasUserWeight ? hasUserReps : (hasUserReps && hasUserRPE))
                ? Number(effectiveSetRepsVal)
                : (Number(s.targetReps) || programTargetReps);
            const calcRPE = (!hasUserWeight ? hasUserRPE : (hasUserReps && hasUserRPE))
                ? Number(s.rpe)
                : (Number(s.targetRPE || s.originalRPE) || programTargetRPE);

            // 0. Continuous physiological pool progression anchored to deterministic targetRest
            // (or verified explicit timer) before this set begins.
            // Note: UI stores inter-set rest timer clicked below Set (i-1) onto sourceSets[i-1].restTime.
            const prevRawSet = i > 0 ? sourceSets[i - 1] : null;
            const prevHasTimer = Boolean(prevRawSet && prevRawSet.restTime !== null && prevRawSet.restTime !== undefined && Number(prevRawSet.restTime) > 0);
            const cardRestPref = sourceSets?._restPrefSec !== undefined ? sourceSets._restPrefSec : (preferredRestSec ?? null);
            const prevType = prevRawSet?.type || s.type;
            const isPrevDensity = prevType === 'warmup' || prevType === 'drop' || prevType === 'myo' || prevType === 'partial' || prevType === 'rest_pause';
            const restQuerySet = i === 0
                ? { ...s, reps: calcReps, rpe: calcRPE, restTime: null }
                : {
                    ...s,
                    reps: prevResolved?.reps ?? prevResolved?.suggestedReps ?? calcReps,
                    rpe: prevResolved?.rpe ?? prevResolved?.suggestedRPE ?? calcRPE,
                    type: prevType,
                    targetRest: isPrevDensity ? (s.targetRest ?? prevRawSet?.targetRest) : (cardRestPref ?? s.targetRest ?? prevRawSet?.targetRest),
                    restTime: prevHasTimer ? prevRawSet.restTime : s.restTime,
                    restSource: prevHasTimer ? (prevRawSet.restSource || 'timer') : s.restSource
                };
            const restInfo = resolveEffectiveRest(restQuerySet, liftName, {
                isFirstSet: i === 0,
                interExerciseRestSec: (i === 0 && currentPools.sessionWorkLoad > 0) ? 240 : 0,
                preferredRestSec: cardRestPref
            });
            if (restInfo.restSec > 0) {
                currentPools = advancePools(currentPools, restInfo.restSec, biologicalParams, { enduranceProfile: userRunProfile });
            }
            poolsBeforeSets[i] = createPoolState(currentPools);
            setRestUsed[i] = restInfo.restSec || 0;
            setRestIsReliable[i] = Boolean(restInfo.reliableForTauFit);
            const activePoolDiscount = fatigueEnabled
                ? computePoolDiscount(currentPools, liftName, biologicalParams, { liftKey }).discount
                : 1.0;

            // 1. Compute the deterministic weight suggestion for THIS set using pre-set fatigue
            let suggestion = { load: 0, rawLoad: 0, freshLoad: 0, isDiscounted: false, discount: activePoolDiscount };
            if (calcReps > 0 && calcRPE > 0 && s.type !== 'drop' && s.type !== 'myo' && s.type !== 'partial') {
                suggestion = calculateLoadFrom1RM(
                    runningSession1RM * activePoolDiscount,
                    calcReps,
                    calcRPE,
                    k,
                    { systemic: 0 },
                    liftName,
                    1.0,
                    effectiveSensitivity,
                    increment
                );
                const freshLoad = activePoolDiscount > 0.01 ? (suggestion.rawLoad / activePoolDiscount) : suggestion.freshLoad;
                suggestion = {
                    ...suggestion,
                    freshLoad,
                    isDiscounted: activePoolDiscount < 0.9999,
                    discount: activePoolDiscount
                };
                if (!weightSuggestionsEnabled) {
                    suggestion = { ...suggestion, load: 0, rawLoad: 0, freshLoad: 0 };
                }
            }

            // Logic Cap: On working sets, follow-up sets must not exceed previous set's weight
            // unless session 1eRM calibrated upward, previous set was a submaximal/manual feeler,
            // target RPE increased, or longer rest recovered capacity.
            let isCapped = false;
            if (i > 0 && !isModifierSet && prevResolved && !prevIsModifierSet) {
                const prevEffectiveLoad = (prevResolved.weight !== null && prevResolved.weight !== undefined && prevResolved.weight !== '')
                    ? Number(prevResolved.weight)
                    : Number(prevResolved.suggestion || 0);

                const prevEffectiveReps = (prevResolved.reps !== null && prevResolved.reps !== undefined && prevResolved.reps !== '')
                    ? Number(prevResolved.reps)
                    : Number(prevResolved.suggestedReps || programTargetReps);

                const prevEffectiveRPE = (prevResolved.rpe !== null && prevResolved.rpe !== undefined && prevResolved.rpe !== '')
                    ? Number(prevResolved.rpe)
                    : Number(prevResolved.suggestedRPE || programTargetRPE);

                const calibratedUpward = runningSession1RM > Number(prevResolved.effectiveBase1RM || 0) + 0.05;
                const higherTargetRPE = calcRPE > prevEffectiveRPE + 0.05;
                const recoveredMore = activePoolDiscount > Number(prevResolved.discount ?? 1.0) + 0.005;
                const isFeelerExemption = prevEffectiveRPE < 7.5 || calibratedUpward || higherTargetRPE || recoveredMore;

                if (prevEffectiveLoad > 0 && !isFeelerExemption) {
                    if (calcReps >= prevEffectiveReps && suggestion.load > prevEffectiveLoad) {
                        suggestion.load = prevEffectiveLoad;
                        isCapped = true;
                    }
                }
            }

            if (engineTelemetry.isRecording && !isPastDay && s.type !== 'drop' && s.type !== 'myo' && s.type !== 'partial' && suggestion.load > 0) {
                const typeLabel = s.type === 'primer' ? 'Primer' : (s.type || 'normal');
                engineTelemetry.log('WEIGHT_REC', {
                    lift: liftName,
                    setIndex: i + 1,
                    setType: s.type || 'normal',
                    running1RM: runningSession1RM,
                    reps: calcReps,
                    rpe: calcRPE,
                    discount: suggestion.discount,
                    freshLoad: suggestion.freshLoad,
                    suggestedLoad: suggestion.load,
                    isCapped
                }, `${liftName} Set ${i + 1} (${typeLabel}): Suggested ${suggestion.load}kg (${calcReps} reps @ RPE ${calcRPE}) [1eRM: ${runningSession1RM.toFixed(1)}kg, Fatigue Disc: ${(suggestion.discount * 100).toFixed(1)}%]`);
            }

            // 2. Coupled Solver for Suggested Reps & Suggested RPE at the active weight (using pre-set fatigue)
            // Runs BEFORE Live Intra-Session Auto-Regulation so unedited RPE/Reps are solved from the clean runningSession1RM
            const activeWeight = hasUserWeight ? Number(s.weight) : (suggestion.load || 0);
            let sugReps = calcReps;
            let sugRPE = calcRPE;

            if (activeWeight > 0 && runningSession1RM > 0 && !isModifierSet) {
                const isAtSuggestedLoad = Math.abs(activeWeight - Number(suggestion.load || 0)) < 0.1;

                const anchor = isColdStartCalibrated ? runningSession1RM : (base1RM > 0 ? base1RM : runningSession1RM);
                const minPlausibleRatio = isDetrainedReturn ? 0.12 : 0.25;
                const isLoadOutlier = !isColdStart && (activeWeight < (anchor * minPlausibleRatio) || activeWeight > (anchor * 1.50));

                if (!isLoadOutlier) {
                    if (!hasUserWeight) {
                        // Weight is not locked by user -> suggestion.load was already solved from (calcReps, calcRPE)
                        sugReps = calcReps;
                        sugRPE = calcRPE;
                    } else if (isAtSuggestedLoad && !s.userEditedReps && !s.userEditedRPE && hasUserReps && hasUserRPE) {
                        // Exact match with suggested weight and untouched reps/RPE -> keep program target
                        sugReps = calcReps;
                        sugRPE = calcRPE;
                    } else if (hasUserReps && !hasUserRPE) {
                        // User locked in Weight + Reps -> solve strictly for RPE
                        sugReps = Number(effectiveSetRepsVal);
                        sugRPE = calculateRPEFrom1RM(
                            runningSession1RM * activePoolDiscount,
                            activeWeight,
                            sugReps,
                            k,
                            { systemic: 0 },
                            liftName,
                            effectiveSensitivity
                        );
                    } else if (!hasUserReps && hasUserRPE) {
                        // User locked in Weight + RPE -> solve strictly for Reps
                        sugReps = calculateRepsFrom1RM(
                            runningSession1RM * activePoolDiscount,
                            activeWeight,
                            Number(s.rpe),
                            k,
                            { systemic: 0 },
                            liftName,
                            effectiveSensitivity
                        );
                        sugRPE = Number(s.rpe);
                    } else if (!hasUserReps && !hasUserRPE) {
                        // Neither Reps nor RPE entered -> coupled solve around programTargetRPE
                        sugReps = calculateRepsFrom1RM(
                            runningSession1RM * activePoolDiscount,
                            activeWeight,
                            programTargetRPE,
                            k,
                            { systemic: 0 },
                            liftName,
                            effectiveSensitivity
                        );
                        sugRPE = calculateRPEFrom1RM(
                            runningSession1RM * activePoolDiscount,
                            activeWeight,
                            sugReps,
                            k,
                            { systemic: 0 },
                            liftName,
                            effectiveSensitivity
                        );
                    } else {
                        // Both Reps and RPE explicitly present
                        sugReps = Number(effectiveSetRepsVal);
                        sugRPE = Number(s.rpe);
                    }

                    // Monotonic Rep Guardrail across consecutive working sets:
                    // A lifter cannot do MORE reps at the same/higher weight and same/lower RPE than the previous set!
                    if (i > 0 && !isModifierSet && prevResolved && !prevIsModifierSet) {
                        const prevEffectiveLoad = (prevResolved.weight !== null && prevResolved.weight !== undefined && prevResolved.weight !== '')
                            ? Number(prevResolved.weight)
                            : Number(prevResolved.suggestion || 0);

                        const prevEffectiveReps = (prevResolved.reps !== null && prevResolved.reps !== undefined && prevResolved.reps !== '')
                            ? Number(prevResolved.reps)
                            : Number(prevResolved.suggestedReps || programTargetReps);

                        const prevEffectiveRPE = (prevResolved.rpe !== null && prevResolved.rpe !== undefined && prevResolved.rpe !== '')
                            ? Number(prevResolved.rpe)
                            : Number(prevResolved.suggestedRPE || programTargetRPE);

                        const currentEffectiveRPE = hasUserRPE ? Number(s.rpe) : sugRPE;

                        if (prevEffectiveReps > 0 && activeWeight >= (prevEffectiveLoad - 0.1) && currentEffectiveRPE <= (prevEffectiveRPE + 0.1)) {
                            if (sugReps > prevEffectiveReps) {
                                sugReps = prevEffectiveReps;
                                if (!hasUserRPE) {
                                    sugRPE = calculateRPEFrom1RM(
                                        runningSession1RM * activePoolDiscount,
                                        activeWeight,
                                        sugReps,
                                        k,
                                        { systemic: 0 },
                                        liftName,
                                        effectiveSensitivity
                                    );
                                }
                            }
                        }
                    }
                }
            }

            let currIsPerfectMatch = false;
            let currTargetE1RM = null;

            // 3. LIVE INTRA-SESSION AUTO-REGULATION
            const hasLaterUserEngagement = sourceSets.slice(i + 1).some(later =>
                (later.weight !== '' && later.weight !== null && later.weight !== undefined && Number(later.weight) > 0) ||
                later.userEditedReps ||
                later.userEditedRPE
            );
            const effectiveUserWeight = hasUserWeight
                ? Number(s.weight)
                : (hasLaterUserEngagement && suggestion.load > 0 ? Number(suggestion.load) : 0);
            const userReps = hasUserReps ? Number(effectiveSetRepsVal) : sugReps;
            const userRPE = hasUserRPE ? Number(s.rpe) : sugRPE;
            // Only adapt runningSession1RM from confirmed effort (avoid feeding auto-solved RPE back into 1RM on calibrated lifts)
            const isCompletedSet = effectiveUserWeight > 0 && hasUserReps && (hasUserRPE || !hasEmpiricalHistory) && !isModifierSet;

            if (isCompletedSet) {
                const userWeight = effectiveUserWeight;
                const isMeaningfulEffort = (userRPE >= 7.0 || isColdStart || !hasEmpiricalHistory) && !isModifierSet;

                // Undo pre-set fatigue discount so impliedE1RM is in fresh-equivalent space (matching runningSession1RM)
                // and never double-discounts subsequent sets!
                const activeDiscount = (suggestion.isDiscounted && suggestion.discount > 0.3 && suggestion.discount < 1.0)
                    ? suggestion.discount
                    : 1.0;

                if (userReps > 0 && userReps <= 20 && isMeaningfulEffort) {
                    const intentE1RM = runningSession1RM;
                    const rawImpliedE1RM = calculateE1RM(userWeight, userReps, userRPE, k);
                    const impliedE1RM = rawImpliedE1RM / activeDiscount;

                    const rpeConf = calculateRPEConfidence(userRPE, userReps);
                    const observationWeight = rpeConf.totalWeight;

                    // Uncalibrated / First-session sets snap directly to the lifter's actual performance
                    if (!hasEmpiricalHistory && !isColdStartCalibrated) {
                        if (impliedE1RM >= 2.5 && impliedE1RM <= 800.0) {
                            runningSession1RM = impliedE1RM;
                            isColdStartCalibrated = true;
                            hasCalibratedWorkingSet = true;
                            currTargetE1RM = impliedE1RM;
                        }
                    } else {
                        // Grounded exercise outlier guardrail against extreme typos (relaxed when returning after >= 14 days off)
                        const anchor = isColdStartCalibrated ? runningSession1RM : (base1RM > 0 ? base1RM : runningSession1RM);
                        const floor = isDetrainedReturn
                            ? Math.max(2.0, anchor * 0.15)
                            : Math.max(2.5, anchor * 0.30);
                        const ceil = Math.max(anchor * 1.45, anchor + 35.0);

                        if (impliedE1RM >= floor && impliedE1RM <= ceil) {
                            const isWeightMatch = Math.abs(userWeight - Number(suggestion.load)) < 0.1;
                            const isRepsMatch = Math.abs(userReps - programTargetReps) < 0.1;
                            const isRPEMatch = Math.abs(userRPE - programTargetRPE) <= 0.5;
                            const isPerfectMatch = isWeightMatch && isRepsMatch && isRPEMatch;

                            const delta = impliedE1RM - intentE1RM;

                            if (isPerfectMatch) {
                                runningSession1RM = intentE1RM;
                                hasCalibratedWorkingSet = true;
                            } else if (delta > 0.5) {
                                // Upward adaptation: scaled by observation confidence
                                const upwardGain = Math.min(1.0, observationWeight * 0.85);
                                const upwardCeiling = isColdStart
                                    ? impliedE1RM
                                    : (intentE1RM > 0 ? Math.max(intentE1RM * 1.15, intentE1RM + 10.0) : impliedE1RM);
                                const adapted = intentE1RM + (upwardGain * delta);
                                runningSession1RM = Math.max(runningSession1RM, Math.min(adapted, upwardCeiling));
                                hasCalibratedWorkingSet = true;
                            } else {
                                // On the first working set (or detrained return), snap directly to demonstrated fresh capacity
                                // so subsequent sets immediately match the lower weight entered rather than clinging to an old peak.
                                const isBelowSuggestedLoad = Number(suggestion.load || 0) > 0 && userWeight < Number(suggestion.load) - 0.1;
                                if (!hasCalibratedWorkingSet && (userRPE >= 7.5 || isDetrainedReturn || isBelowSuggestedLoad)) {
                                    runningSession1RM = Math.max(floor, impliedE1RM);
                                } else {
                                    // Subsequent intra-session sets: damp single-set dips smoothly so unmeasured short rests don't over-slash
                                    let downwardGain = Math.min(0.85, Math.max(0.45, observationWeight * 0.85));
                                    if (i > 0 && setRestUsed[i] > 0 && !setRestIsReliable[i]) {
                                        downwardGain = Math.min(downwardGain, Math.min(0.55, observationWeight * 0.65));
                                    }
                                    runningSession1RM = Math.max(floor, intentE1RM + downwardGain * delta);
                                }
                                hasCalibratedWorkingSet = true;
                            }

                            currIsPerfectMatch = isPerfectMatch;
                            currTargetE1RM = delta > 0.5 ? null : intentE1RM;
                        }
                    }

                    if (engineTelemetry.isRecording) {
                        engineTelemetry.log('USER_INPUT', {
                            lift: liftName,
                            setIndex: i + 1,
                            weight: userWeight,
                            reps: userReps,
                            rpe: userRPE,
                            rir: rpeConf.rir,
                            rpeConfidence: rpeConf.rpeConfidence,
                            observationWeight: rpeConf.totalWeight,
                            implied1eRM: impliedE1RM,
                            previousSession1RM: intentE1RM,
                            calibrated1eRM: runningSession1RM
                        }, `${liftName} Set ${i + 1}: Entered ${userWeight}kg x ${userReps} @ RPE ${userRPE} (RIR: ${rpeConf.rir}) -> Implied: ${impliedE1RM.toFixed(1)}kg [RPE Conf: ${(rpeConf.rpeConfidence * 100).toFixed(0)}% -> Calibrated 1eRM: ${runningSession1RM.toFixed(1)}kg]`);
                    }
                }
            }

            // 4. Accumulate acute set stress into currentFatigue for Set i + 1 (compounding per channel)
            const effectiveRepsForStress = hasUserReps ? Number(effectiveSetRepsVal) : sugReps;
            const effectiveRPEForStress = hasUserRPE ? Number(s.rpe) : sugRPE;
            const thisSetStress = calculateSetStress(
                {
                    ...s,
                    weight: activeWeight,
                    reps: effectiveRepsForStress,
                    rpe: effectiveRPEForStress
                },
                runningSession1RM,
                'strength',
                liftName,
                expLevel,
                currentFatigue
            );
            currentPools = depletePoolsFromSet(
                currentPools,
                {
                    ...s,
                    weight: activeWeight,
                    reps: effectiveRepsForStress,
                    rpe: effectiveRPEForStress
                },
                runningSession1RM,
                liftName,
                biologicalParams,
                { liftKey, experienceLevel: expLevel, preSetDiscount: activePoolDiscount, k, bodyweight: Number(bodyweight) || 75 }
            );
            poolsAfterSets[i] = createPoolState(currentPools);
            if (i === sourceSets.length - 1) {
                prePoolsSnapshotRef.current = prePoolsSnapshot;
                postPoolsSnapshotRef.current = createPoolState(currentPools);
                poolsAfterSetsRef.current = poolsAfterSets;
            }

            if (!currentFatigue.peripheral) currentFatigue.peripheral = {};
            if (thisSetStress.peripheral) {
                for (const m in thisSetStress.peripheral) {
                    currentFatigue.peripheral[m] = (currentFatigue.peripheral[m] || 0) + thisSetStress.peripheral[m];
                }
            }
            currentFatigue.cns = (currentFatigue.cns || 0) + (thisSetStress.cns || 0);
            currentFatigue.axial = (currentFatigue.axial || 0) + (thisSetStress.axial || 0);

            resolvedSets.push({
                ...s,
                reps: effectiveSetRepsVal,
                weight: hasUserWeight ? s.weight : null,
                suggestion: suggestion.load,
                rawSuggestion: suggestion.rawLoad,
                freshSuggestion: suggestion.freshLoad,
                isDiscounted: suggestion.isDiscounted,
                discount: suggestion.discount,
                effectiveBase1RM: runningSession1RM,
                isPerfectMatch: currIsPerfectMatch,
                targetE1RM: currTargetE1RM,
                isCapped: isCapped,
                suggestedReps: sugReps,
                suggestedRPE: sugRPE,
                restTime: s.restTime
            });
        }
        if (import.meta.env.DEV) {
            devLiveSnapshotRef.current = {
                liftName,
                runningSession1RM,
                prePools: prePoolsSnapshot,
                postPools: createPoolState(currentPools),
                updatedAt: Date.now(),
                sets: resolvedSets.map((rs, idx) => ({
                    setIndex: idx + 1,
                    type: rs.type || 'normal',
                    weight: rs.weight !== null && rs.weight !== '' ? Number(rs.weight) : Number(rs.suggestion || 0),
                    freshLoad: Number(rs.freshSuggestion || 0),
                    rawLoad: Number(rs.rawSuggestion || 0),
                    suggestedLoad: Number(rs.suggestion || 0),
                    discount: Number(rs.discount ?? 1),
                    reps: rs.reps !== null && rs.reps !== '' ? Number(rs.reps) : Number(rs.suggestedReps || 0),
                    rpe: rs.rpe !== null && rs.rpe !== '' ? Number(rs.rpe) : Number(rs.suggestedRPE || 0),
                    restTime: rs.restTime ?? null,
                    restSecUsed: setRestUsed[idx] || 0,
                    prePcrMin: Math.min(1, ...Object.values(poolsBeforeSets[idx]?.pcr || { _: 1 })),
                    postPcrMin: Math.min(1, ...Object.values(poolsAfterSets[idx]?.pcr || { _: 1 })),
                    postCnsAcute: poolsAfterSets[idx]?.cnsAcute ?? 1
                }))
            };
        }
        return resolvedSets;
    };


    const generatedSets = useMemo(() => {
        let sourceSets = [];

        if (draftSets !== undefined && draftSets !== null) {
            sourceSets = draftSets;
        } else if (pastLog) {
            // HISTORY: Load exact sets from history
            // Standardize format
            sourceSets = pastLog.sets.map(s => ({
                ...s,
                weight: s.weight,
                reps: s.reps,
                rpe: s.rpe,
                originalReps: s.reps,
                originalRPE: s.rpe,
                userEditedReps: s.reps !== '' && s.reps !== null && s.reps !== undefined,
                userEditedRPE: s.rpe !== '' && s.rpe !== null && s.rpe !== undefined,
                rpeRatedAtLoad: Boolean(Number(s.weight) > 0 && s.rpe !== '' && s.rpe !== null && s.rpe !== undefined),
                // Ensure type is preserved or default to normal
                type: s.type || 'normal',
                restTime: s.restTime, // PRESERVE REST TIME FROM HISTORY (don't default to 0 to distinguish old logs)
                // Clear obsolete flags
                isDiscounted: false,
                discount: 1.0,
                suggestion: null
            }));
        } else if (isRun && lift.setScheme) {
            const runInitPools = resolveInitialPools();
            const runDiscount = fatigueEnabled ? computePoolDiscount(runInitPools, liftName, biologicalParams, { liftKey }).discount : 1.0;
            sourceSets = lift.setScheme.map((s, i) => {
                const discount = runDiscount;
                const freshPace = (1000 / (userRunProfile.cs * (s.rpe === 5 ? 1.1 : s.rpe === 4 ? 1.0 : s.rpe === 3 ? 0.9 : 0.75))) / 60;
                const fatiguePace = freshPace / discount; // Slower pace due to discount < 1.0

                // s.reps is duration in minutes. Compute suggested distance.
                const projectedDist = (s.reps / 60) * (userRunProfile.cs * (s.rpe === 5 ? 1.1 : s.rpe === 4 ? 1.0 : s.rpe === 3 ? 0.9 : 0.75) * 3600 / 1000) * discount;
                const roundedDist = Math.round(projectedDist * 10) / 10;

                return {
                    id: i, weight: roundedDist, reps: s.reps, rpe: s.rpe, type: 'run',
                    isDiscounted: discount < 1.0, discount: discount, suggestion: roundedDist,
                    pace: fatiguePace,
                    msg: s.rpe >= 4 ? "Quality Interval" : s.rpe === 3 ? "Tempo Segment" : "Aerobic Base (Zone 2 Strict)"
                };
            });
        } else if (isRun) {
            const baseDuration = lift.defaultReps || 30;
            const overloadedDuration = Math.round(baseDuration * enduranceOverload);
            const defaultZone = Math.min(5, Math.max(1, lift.targetRpe || 2));

            const runInitPools = resolveInitialPools();
            const discount = fatigueEnabled ? computePoolDiscount(runInitPools, liftName, biologicalParams, { liftKey }).discount : 1.0;
            const freshPace = (1000 / (userRunProfile.cs * (defaultZone === 5 ? 1.1 : defaultZone === 4 ? 1.0 : defaultZone === 3 ? 0.9 : 0.75))) / 60;
            const fatiguePace = freshPace / discount;

            const projectedDist = (overloadedDuration / 60) * (userRunProfile.cs * (defaultZone === 5 ? 1.1 : defaultZone === 4 ? 1.0 : defaultZone === 3 ? 0.9 : 0.75) * 3600 / 1000) * discount;

            const suggestion = {
                dist: projectedDist,
                adjustedDuration: overloadedDuration,
                zone: defaultZone,
                isDiscounted: discount < 1.0,
                discount: discount,
                msg: overloadedDuration > baseDuration ? "Overload Progression Applied" : "Base Work",
                pace: fatiguePace
            };
            sourceSets = [{ id: 0, weight: Math.round(suggestion.dist * 10) / 10, reps: suggestion.adjustedDuration, rpe: suggestion.zone, type: 'run', isDiscounted: suggestion.isDiscounted, discount: suggestion.discount, msg: suggestion.msg, pace: suggestion.pace, suggestion: Math.round(suggestion.dist * 10) / 10 }];
        } else if (isIsometric) {
            // ISOMETRIC DEFAULTS: time from defaultReps (in seconds), +kg=0, RPE=7
            const numSets = lift.sets || 3;
            const defaultTime = lift.defaultReps || 30; // seconds
            const defaultRPE = lift.targetRpe || 7;
            let scheme = lift.setScheme || Array(numSets).fill(0).map(() => ({ reps: defaultTime, rpe: defaultRPE, type: 'isometric' }));
            sourceSets = scheme.map((s, i) => ({ id: i, reps: s.reps || defaultTime, rpe: s.rpe || defaultRPE, type: 'isometric', weight: null, ...(s.targetRest ? { targetRest: s.targetRest } : {}) }));
        } else if (isBodyweight) {
            // BODYWEIGHT DEFAULTS: reps from defaultReps, +kg=0, RPE=7
            const numSets = lift.sets || 3;
            const defaultReps = lift.defaultReps || 10;
            const defaultRPE = lift.targetRpe || 7;
            let scheme = lift.setScheme || Array(numSets).fill(0).map(() => ({ reps: defaultReps, rpe: defaultRPE, type: 'bodyweight' }));
            sourceSets = scheme.map((s, i) => ({ id: i, reps: s.reps || defaultReps, rpe: s.rpe || defaultRPE, type: 'bodyweight', weight: null, ...(s.targetRest ? { targetRest: s.targetRest } : {}) }));
        } else {
            let scheme = lift.setScheme || Array(lift.sets).fill(0).map(() => ({ reps: lift.defaultReps, rpe: lift.targetRpe, type: 'normal' }));
            sourceSets = scheme.map((s, i) => ({ id: i, reps: s.reps, rpe: s.rpe, type: s.type || 'normal', weight: null, originalReps: s.reps, originalRPE: s.rpe, ...(s.targetRest ? { targetRest: s.targetRest } : {}) }));
        }

        const result = recalculateSets(sourceSets);
        // Preserve timer and rest-preference metadata through recalculation
        if (sourceSets._timerStart) result._timerStart = sourceSets._timerStart;
        if (sourceSets._timerSetId !== undefined) result._timerSetId = sourceSets._timerSetId;
        if (sourceSets._restPrefSec !== undefined) result._restPrefSec = sourceSets._restPrefSec;
        return result;
    }, [lift, liftName, liftKey, pastLog, lastSession, previousSessionLog, priorExerciseLogs, resolveGroundedBase1RM, user1RM, userRunProfile, k, effectiveFatigue, fatiguePools, biologicalParams, fatigueEnabled, weightSuggestionsEnabled, preferredRestSec, mheStates, isPastDay, isRun, isIsometric, isBodyweight, draftSets, fatigueParams, effectiveSensitivity, expLevel, bodyweight, isStationary, incline, enduranceOverload, increment, resolveInitialPools]);
    // NOTE: We keep draftSets in dep array so external updates (like reset) trigger this.
    // BUT the 'updateSet' handler manually calls onUpdateDraft, which updates draftSets, which triggers this.
    // The key is that `recalculateSets` preserves user input (s.weight) for the current index, but we want it to OVERWRITE future indices?
    // In `useMemo`, we can't distinguish "User Typed" vs "Draft Loaded".
    // So `generatedSets` MUST be passive (respect weight).
    // We need `currentSets` to be the *Result* of the reactive logic.

    // Fix: delete `if (draftSets && draftSets.length > 0) return draftSets;` at top.
    // Use `draftSets` as INPUT to the recursive calculation.

    const currentSets = generatedSets;

    useEffect(() => {
        if (!import.meta.env.DEV || typeof window === 'undefined') return;
        const snap = devLiveSnapshotRef.current;
        if (!snap) return;
        const key = draftKey || `${dayId}-${liftName}`;
        if (!window.__BIO_DEV_LIVE__) window.__BIO_DEV_LIVE__ = {};
        window.__BIO_DEV_LIVE__[key] = snap;
        window.dispatchEvent(new CustomEvent('bio-dev-update'));
        return () => {
            if (window.__BIO_DEV_LIVE__ && window.__BIO_DEV_LIVE__[key]) {
                delete window.__BIO_DEV_LIVE__[key];
                window.dispatchEvent(new CustomEvent('bio-dev-update'));
            }
        };
    }, [generatedSets, draftKey, dayId, liftName]);

    const handleUpdateDraft = useCallback((sets, explicitNotes) => {
        // Automatically preserve timer and rest-preference metadata if not explicitly provided
        // This prevents the timer or per-card rest target from disappearing when editing fields
        if (sets._timerStart === undefined) sets._timerStart = currentSets._timerStart;
        if (sets._timerSetId === undefined) sets._timerSetId = currentSets._timerSetId;
        if (!Object.prototype.hasOwnProperty.call(sets, '_restPrefSec') && Object.prototype.hasOwnProperty.call(currentSets, '_restPrefSec')) {
            sets._restPrefSec = currentSets._restPrefSec;
        }
        sets._notes = explicitNotes !== undefined ? explicitNotes : notes;
        if (onUpdateDraft) onUpdateDraft(draftKey, sets);
    }, [onUpdateDraft, draftKey, currentSets, notes]);

    const cardRestPrefSec = Object.prototype.hasOwnProperty.call(currentSets || {}, '_restPrefSec')
        ? currentSets._restPrefSec
        : (preferredRestSec ?? null);

    const handleSelectRestPref = useCallback((val) => {
        const nextSets = (currentSets || []).map(s => ({ ...s }));
        nextSets._restPrefSec = val;
        handleUpdateDraft(nextSets);
    }, [currentSets, handleUpdateDraft]);

    const handleSetDefaultRestPref = useCallback((val) => {
        if (onUpdatePreferredRest) onUpdatePreferredRest(val);
        const nextSets = (currentSets || []).map(s => ({ ...s }));
        delete nextSets._restPrefSec;
        handleUpdateDraft(nextSets);
    }, [onUpdatePreferredRest, currentSets, handleUpdateDraft]);

    // UI REFACTOR: Group Sets Logic
    // Group "Normal" sets with their subsequent "Drop/Myo" sets
    const setGroups = useMemo(() => {
        const groups = [];
        let currentGroup = null;

        currentSets.forEach((set, originalIndex) => {
            const isSpecial = set.type === 'drop' || set.type === 'myo' || set.type === 'partial' || set.type === 'custom';
            if (!isSpecial || !currentGroup) {
                // Start new group
                if (currentGroup) groups.push(currentGroup);
                currentGroup = {
                    main: { ...set, originalIndex },
                    subs: []
                };
            } else {
                // Add to current group
                if (currentGroup) {
                    currentGroup.subs.push({ ...set, originalIndex });
                }
            }
        });
        if (currentGroup) groups.push(currentGroup);
        return groups;
    }, [currentSets]);

    // Update handler needs to update the "Draft" but allow the cycle to continue.
    // When we call `onUpdateDraft(newSets)`, it saves to parent. 
    // Parent passes it back as `draftSets`.
    // We consume it, Recalc, and render. Correct.

    // Timer Logic
    useEffect(() => {
        let interval;
        if (restStart) {
            interval = setInterval(() => {
                setTimeElapsed(Math.floor((Date.now() - restStart) / 1000));
            }, 1000);
        }
        return () => clearInterval(interval);
    }, [restStart]);

    const formatTime = (seconds) => {
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const getLiveClockForSet = (setObj, setIdx) => {
        if (!fatigueEnabled || activeTimerSetId !== setIdx || !restStart) return null;
        const poolAfter = poolsAfterSetsRef.current?.[setIdx] || resolveInitialPools();
        if (!poolAfter) return null;
        const sType = setObj?.type || 'working';
        const isDensity = sType === 'warmup' || sType === 'drop' || sType === 'myo' || sType === 'partial' || sType === 'rest_pause';
        const resolvedSetContext = {
            ...(setObj || {}),
            weight: (setObj?.weight !== '' && setObj?.weight !== null && setObj?.weight !== undefined) ? setObj.weight : setObj?.suggestion,
            reps: (setObj?.reps !== '' && setObj?.reps !== null && setObj?.reps !== undefined) ? setObj.reps : (setObj?.suggestedReps || lift?.defaultReps),
            rpe: (setObj?.rpe !== '' && setObj?.rpe !== null && setObj?.rpe !== undefined) ? setObj.rpe : (setObj?.suggestedRPE || lift?.targetRpe),
            targetRest: isDensity ? setObj?.targetRest : (cardRestPrefSec ?? setObj?.targetRest),
            restTime: null
        };
        const targetSec = resolveEffectiveRest(resolvedSetContext, liftName, { preferredRestSec: cardRestPrefSec }).targetRestSec || 150;
        const clk = computeLiveRecoveryClock(poolAfter, timeElapsed, targetSec, liftName, biologicalParams);
        const progressPct = Math.min(100, Math.round((timeElapsed / Math.max(1, targetSec)) * 100));

        // Live "Go now" load preview if lifting early shifts prescribed weight on the next set
        let nowWeightStr = null;
        const nextSet = currentSets?.[setIdx + 1];
        if (!clk.isTargetReached && nextSet && !isRun && !isIsometric && !isBodyweight) {
            const hasManualLoad = Number(nextSet.weight) > 0 && nextSet.isManualWeight;
            const hasBothLogged = Number(nextSet.weight) > 0 && Number(nextSet.reps) > 0;
            const plannedLoad = Number(nextSet.suggestion || 0);
            const baseRM = Number(nextSet.effectiveBase1RM || 0);
            if (!hasManualLoad && !hasBothLogged && plannedLoad > 0 && baseRM > 0) {
                const nxtReps = Number(nextSet.reps || nextSet.suggestedReps || lift?.defaultReps || 8);
                const nxtRpe = Number(nextSet.rpe || nextSet.suggestedRPE || lift?.targetRpe || 8);
                if (nxtReps > 0 && nxtRpe >= 4) {
                    const nowLoadRes = calculateLoadFrom1RM(
                        baseRM * clk.currentDiscount,
                        nxtReps,
                        nxtRpe,
                        k,
                        { systemic: 0 },
                        liftName,
                        1.0,
                        0.02,
                        increment
                    );
                    const nowLoad = Math.round(nowLoadRes.rawLoad);
                    if (nowLoad > 0 && Math.abs(nowLoad - plannedLoad) >= 1) {
                        nowWeightStr = `${nowLoad}kg`;
                    }
                }
            }
        }

        return { ...clk, targetSec, progressPct, nowWeightStr };
    };

    const formatClockSuffix = (clk) => formatRecoveryClockSuffix(clk, formatTime, clk?.nowWeightStr || null);

    // Single shared field-update helper for both interactive inputs (updateSet) and batch updates.
    const applyFieldMutation = (workingSets, index, field, value) => {
        if (!workingSets[index]) return;
        const target = workingSets[index];
        target[field] = value;

        if (!isRun && !isIsometric && !isBodyweight) {
            const hasWeight = target.weight !== '' && target.weight !== null && target.weight !== undefined && Number(target.weight) > 0;
            const isNormalSet = target.type !== 'drop' && target.type !== 'myo' && target.type !== 'partial' && target.type !== 'warmup';
            const sugLoad = Number(target.suggestion || 0);
            const isAtSuggestedWeight = hasWeight && sugLoad > 0 && Math.abs(Number(target.weight) - sugLoad) < 0.1;

            if (field === 'reps') {
                const isNonEmpty = value !== '' && value !== null && value !== undefined;
                const numReps = isNonEmpty ? Number(value) : NaN;
                const matchesOriginalReps = isNonEmpty
                    && Number.isFinite(numReps)
                    && target.originalReps !== undefined
                    && Math.abs(numReps - Number(target.originalReps)) < 0.01;

                if (!isNonEmpty) {
                    // Do not wipe RPE on empty/backspace; clearing Reps solves suggestedReps from (Weight, RPE)
                    target.userEditedReps = false;
                    if (target._preClearRPE !== undefined && (target.rpe === '' || target.rpe === null || target.rpe === undefined)) {
                        target.rpe = target._preClearRPE;
                        delete target._preClearRPE;
                        delete target._preClearSug;
                    }
                } else {
                    target.userEditedReps = !matchesOriginalReps;
                    // Clear unrated prescription RPE only when a weight is present AND reps deviate from target.
                    // Never wipe when confirming exact/same reps, editing pre-weight rep targets, or after RPE was rated at load.
                    if (matchesOriginalReps) {
                        if (target._preClearRPE !== undefined && (target.rpe === '' || target.rpe === null || target.rpe === undefined)) {
                            target.rpe = target._preClearRPE;
                            delete target._preClearRPE;
                            delete target._preClearSug;
                        }
                    } else if (hasWeight && !target.rpeRatedAtLoad) {
                        const isLoweredWorkingSet = sugLoad > 0 && Number(target.weight) < sugLoad - 0.1 && numReps >= 3;
                        if (!isLoweredWorkingSet) {
                            if (target.rpe !== '' && target.rpe !== null && target.rpe !== undefined) {
                                target._preClearRPE = target.rpe;
                                delete target._preClearSug;
                            }
                            target.rpe = '';
                        }
                    }
                    if (Number(value) >= 3 && isNormalSet) {
                        for (let j = index + 1; j < workingSets.length; j++) {
                            const nextSet = workingSets[j];
                            if (!nextSet.userEditedReps && nextSet.type !== 'drop' && nextSet.type !== 'myo' && nextSet.type !== 'partial' && nextSet.type !== 'warmup') {
                                nextSet.reps = value;
                                nextSet.originalReps = Number(value);
                            }
                        }
                    }
                }
            } else if (field === 'rpe') {
                const isNonEmpty = value !== '' && value !== null && value !== undefined;
                target.userEditedRPE = isNonEmpty;
                target.rpeRatedAtLoad = Boolean(isNonEmpty && hasWeight);
                delete target._preClearRPE;
                delete target._preClearSug;
                if (!hasWeight && isNonEmpty) {
                    target.originalRPE = Number(value);
                }
            } else if (field === 'weight') {
                if (hasWeight) {
                    const restoreSug = Number(target._preClearSug || sugLoad || 0);
                    const isAtRestoreWeight = restoreSug > 0 && Math.abs(Number(target.weight) - restoreSug) < 0.1;
                    const isPlausibleTypingLoad = sugLoad <= 0 || Number(target.weight) >= sugLoad * 0.35;
                    const curRepsNum = Number(target.reps);
                    const repsChangedFromOrig = target.userEditedReps
                        && target.originalReps !== undefined
                        && Number.isFinite(curRepsNum)
                        && Math.abs(curRepsNum - Number(target.originalReps)) >= 0.01;

                    if (isAtRestoreWeight && (!repsChangedFromOrig || target._preClearSug !== undefined)) {
                        if (target._preClearRPE !== undefined && (target.rpe === '' || target.rpe === null || target.rpe === undefined)) {
                            target.rpe = target._preClearRPE;
                            delete target._preClearRPE;
                            delete target._preClearSug;
                        }
                    } else if (isPlausibleTypingLoad && !target.rpeRatedAtLoad && repsChangedFromOrig && !isAtSuggestedWeight) {
                        const isLoweredWorkingSet = sugLoad > 0 && Number(target.weight) < sugLoad - 0.1 && curRepsNum >= 3;
                        if (!isLoweredWorkingSet) {
                            if (target.rpe !== '' && target.rpe !== null && target.rpe !== undefined) {
                                target._preClearRPE = target.rpe;
                                target._preClearSug = sugLoad;
                            }
                            target.rpe = '';
                        }
                    }
                } else if (target._preClearRPE !== undefined && (target.rpe === '' || target.rpe === null || target.rpe === undefined)) {
                    target.rpe = target._preClearRPE;
                    delete target._preClearRPE;
                    delete target._preClearSug;
                }
            }
        }

        // Clear weights for future normal sets so they recompute reactively under updated intra-session state
        if (target.type !== 'drop' && target.type !== 'myo' && target.type !== 'partial') {
            for (let i = index + 1; i < workingSets.length; i++) {
                if (workingSets[i].type !== 'drop' && workingSets[i].type !== 'myo' && workingSets[i].type !== 'partial' && workingSets[i].type !== 'custom') {
                    workingSets[i].weight = null;
                }
            }
        }
    };

    const updateSet = (index, field, value) => {
        const newSets = currentSets.map(s => ({ ...s }));
        applyFieldMutation(newSets, index, field, value);
        handleUpdateDraft(newSets);
    };

    const deleteSet = (targetIndex) => {
        if (currentSets.length <= 1) return;
        const newSets = currentSets.filter((_, idx) => idx !== targetIndex);

        if (activeTimerSetId !== null) {
            if (activeTimerSetId === targetIndex) {
                setRestStart(null);
                setActiveTimerSetId(null);
                newSets._timerStart = null;
                newSets._timerSetId = null;
            } else if (activeTimerSetId > targetIndex) {
                const shiftedId = activeTimerSetId - 1;
                setActiveTimerSetId(shiftedId);
                newSets._timerStart = restStart;
                newSets._timerSetId = shiftedId;
            }
        }

        handleUpdateDraft(newSets);
    };

    const addSet = (type = 'normal', insertIndex = -1, customTagVal = null) => {
        const baseSet = insertIndex >= 0 ? currentSets[insertIndex] : currentSets[currentSets.length - 1];
        const baseWeight = Number(baseSet?.weight) || Number(baseSet?.suggestion) || 0;
        const effectiveBaseReps = (baseSet?.reps !== '' && baseSet?.reps !== null && baseSet?.reps !== undefined)
            ? Number(baseSet.reps)
            : Number(baseSet?.suggestedReps || baseSet?.originalReps || lift.defaultReps || 10);
        const effectiveBaseRPE = (baseSet?.rpe !== '' && baseSet?.rpe !== null && baseSet?.rpe !== undefined)
            ? Number(baseSet.rpe)
            : Number(baseSet?.suggestedRPE || baseSet?.originalRPE || lift.targetRpe || 8);
        let newSet = {
            ...baseSet,
            id: Date.now(),
            type: type || 'normal',
            weight: null,
            reps: effectiveBaseReps >= 3 ? effectiveBaseReps : (Number(lift.defaultReps) || 5),
            rpe: effectiveBaseRPE,
            originalReps: effectiveBaseReps >= 3 ? effectiveBaseReps : (Number(lift.defaultReps) || 5),
            originalRPE: effectiveBaseRPE,
            userEditedReps: false,
            userEditedRPE: false,
            rpeRatedAtLoad: false
        };
        delete newSet._preClearRPE;

        if (type === 'drop') {
            // 80% of preceding set's active weight (explicit or suggested), rounded to 0.5kg precision
            newSet.weight = baseWeight > 0 ? Math.round((baseWeight * 0.8) * 2) / 2 : null;
            newSet.rpe = 10;
        } else if (type === 'myo') {
            newSet.weight = baseWeight > 0 ? baseWeight : null;
            newSet.rpe = 10;
            newSet.reps = 5;
        } else if (type === 'partial') {
            newSet.weight = baseWeight > 0 ? baseWeight : null;
            newSet.rpe = 10;
            newSet.reps = 5;
        } else if (type === 'custom') {
            newSet.weight = baseWeight > 0 ? baseWeight : null;
            newSet.rpe = baseSet?.rpe ?? 8;
            newSet.customTag = customTagVal || 'Special';
        }

        const newSets = [...currentSets];
        const targetIndex = insertIndex >= 0 ? insertIndex + 1 : newSets.length;
        newSets.splice(targetIndex, 0, newSet);

        if (activeTimerSetId !== null && activeTimerSetId >= targetIndex) {
            const shiftedId = activeTimerSetId + 1;
            setActiveTimerSetId(shiftedId);
            newSets._timerStart = restStart;
            newSets._timerSetId = shiftedId;
        }

        handleUpdateDraft(newSets);
        setShowAddMenu(null);
    };

    const handleSave = () => {
        if (isSaving) return;
        setIsSaving(true);

        let finalSets = [...currentSets];

        // If a timer is currently running and points to a valid set, capture its final value
        if (activeTimerSetId !== null && restStart && finalSets[activeTimerSetId]) {
            const elapsed = Math.floor((Date.now() - restStart) / 1000);
            finalSets[activeTimerSetId] = { ...finalSets[activeTimerSetId], restTime: elapsed, restSource: 'timer' };
        }

        if (isPastDay) {
            setIsOptimisticallySaved(true);
            setExpanded(false);
            setIsSaving(false);
            proceedWithCommit(finalSets);
            return;
        }

        // Calculate candidate score for immediate button transformation (Sketch Panel 2)
        const candidateSets = finalSets.map(s => {
            const suggestedWeight = (s.suggestion && typeof s.suggestion === 'object') ? (s.suggestion.load || 0) : Number(s.suggestion || 0);
            const userWeight = (s.weight !== null && s.weight !== '') ? Number(s.weight) : suggestedWeight;
            const userReps = (s.reps !== '' && s.reps !== null && s.reps !== undefined) ? Number(s.reps) : (s.suggestedReps || s.originalReps || 0);
            const userRPE = (s.rpe !== '' && s.rpe !== null && s.rpe !== undefined) ? Number(s.rpe) : (s.suggestedRPE || s.originalRPE || 8);
            return {
                weight: userWeight,
                reps: userReps,
                rpe: userRPE,
                type: s.type || 'normal'
            };
        });
        const exerciseType = isRun ? liftType : isIsometric ? 'isometric' : isBodyweight ? 'bodyweight' : (lift.type || 'strength');
        const earnedScore = calculateExercisePowerScore(liftName, candidateSets, bodyweight || 75, exerciseType);

        launchScoreFlightSequence({
            score: earnedScore,
            exerciseName: liftName,
            saveButtonEl: saveButtonRef.current,
            onExerciseScoreEarned,
            onCollapse: () => {
                setIsOptimisticallySaved(true);
                setExpanded(false);
            },
            setScoreReveal,
            setIsSaving,
            commitFn: () => proceedWithCommit(finalSets),
            refs: { pendingCommitRef, phase1TimerRef, fallbackCommitTimerRef }
        });
    };

    const proceedWithCommit = (finalSets = currentSets) => {
        pendingCommitRef.current = null;
        // Build finalized sets FIRST using grounded base1RM (never 20kg amnesia)
        const base1RMValue = isRun ? 0 : resolveGroundedBase1RM();
        const overloadValue = isRun ? 0 : calculateOverloadIncrement(
            base1RMValue,
            expLevel,
            bodyweight,
            liftName,
            priorExerciseLogs,
            mheStates[liftKey],
            { age: userAge, sex: userSex }
        );
        const commitTarget1RM = base1RMValue + overloadValue;

        const committedSets = finalSets.map(s => {
            const suggestedWeight = (s.suggestion && typeof s.suggestion === 'object') ? (s.suggestion.load || 0) : Number(s.suggestion || 0);
            const userWeight = (s.weight !== null && s.weight !== '') ? Number(s.weight) : suggestedWeight;
            const userReps = (s.reps !== '' && s.reps !== null && s.reps !== undefined) ? Number(s.reps) : (s.suggestedReps || s.originalReps || 0);
            const userRPE = (s.rpe !== '' && s.rpe !== null && s.rpe !== undefined) ? Number(s.rpe) : (s.suggestedRPE || s.originalRPE || 8);
            const setType = s.type || 'normal';
            const isModifierSet = setType === 'warmup' || setType === 'drop' || setType === 'myo' || setType === 'partial';
            let finalIsPerfectMatch = (!isModifierSet && s.isPerfectMatch) || false;
            let finalTargetE1RM = (!isModifierSet && s.targetE1RM) || null;

            // If the user left fields blank and implicitly accepted the reactive suggestions,
            // we must retroactively grant them the perfect match status because recalculateSets
            // would have skipped the check (since field was empty). We STRICTLY enforce the 3D match here.
            if (!isModifierSet && !finalIsPerfectMatch && userWeight > 0) {
                const isWeightMatch = (Math.abs(userWeight - suggestedWeight) < 0.1) && !s.isCapped;
                // Use program prescription; fall back to what the set carried (which is the user's input)
                const programReps = Number(s.originalReps ?? s.reps);
                const programRPE = Number(s.originalRPE ?? s.rpe);
                const isRepsMatch = Math.abs(userReps - programReps) < 0.1;
                const isRPEMatch = Math.abs(userRPE - programRPE) < 0.3;

                if (isWeightMatch && isRepsMatch && isRPEMatch) {
                    finalIsPerfectMatch = true;
                    finalTargetE1RM = commitTarget1RM;
                }
            }

            return {
                weight: userWeight,
                reps: userReps,
                rpe: userRPE,
                type: setType,
                restTime: s.restTime ?? null,
                restSource: s.restSource || (s.restTime > 0 ? 'timer' : 'target'),
                discount: s.discount || 1.0,
                isPerfectMatch: finalIsPerfectMatch,
                targetE1RM: finalTargetE1RM,
                isAutoSuggested: (s.weight === null || s.weight === '')
            };
        });

        if (updateDailyStress && (!fatigueEnabled || isPastDay)) {
            let stressObj = { peripheral: {}, cns: 0, axial: 0 };
            let cumulativeCommitFatigue = {
                ...(effectiveFatigue || {}),
                peripheral: { ...(effectiveFatigue?.peripheral || {}) },
                cns: effectiveFatigue?.cns || 0,
                axial: effectiveFatigue?.axial || 0
            };
            committedSets.forEach(s => {
                const current1RM = isRun ? 0 : (user1RM[liftKey] || base1RMValue || 100);
                const sStress = calculateSetStress(s, current1RM, isRun ? 'run' : 'strength', liftName, expLevel, cumulativeCommitFatigue);

                stressObj.cns += sStress.cns || 0;
                stressObj.axial += sStress.axial || 0;
                cumulativeCommitFatigue.cns += sStress.cns || 0;
                cumulativeCommitFatigue.axial += sStress.axial || 0;
                if (sStress.peripheral) {
                    Object.entries(sStress.peripheral).forEach(([m, val]) => {
                        stressObj.peripheral[m] = (stressObj.peripheral[m] || 0) + val;
                        cumulativeCommitFatigue.peripheral[m] = (cumulativeCommitFatigue.peripheral[m] || 0) + val;
                    });
                }
            });
            updateDailyStress(stressObj, dayId);
        }

        // FIX: If sessionDate is Today, use actual current time (Date.now())
        // Otherwise, use Noon to place it purely in that day (avoid timezone distinctness issues for history)
        // FIX: If we are editing an already existing log, STRICTLY preserve its original chronological timestamp!
        // Otherwise, place it accurately in the sessionDate context (noon) or fallback to Date.now()
        const todayStr = getLocalToday(); // YYYY-MM-DD local
        const isToday = sessionDate === todayStr;

        let timestamp;
        if (pastLog && pastLog.timestamp) {
            timestamp = pastLog.timestamp; // PRESERVE HISTORY!
        } else if (sessionDate && !isToday) {
            timestamp = new Date(sessionDate + 'T12:00:00').getTime() + (index * 60000);
        } else {
            timestamp = Date.now();
        }

        if (fatigueEnabled && onUpdateBiologicalParams && !isRun && !isIsometric) {
            const prePoolsForFit = prePoolsSnapshotRef.current;
            // UI stores post-set rest clicked after Set i onto committedSets[i].restTime;
            // shift to pre-set rest convention expected by extractSessionCalibrationTrace.
            const bioSets = committedSets.map((cs, idx) => {
                if (idx === 0) return { ...cs, restTime: null, restSource: 'session_start' };
                const prevCs = committedSets[idx - 1];
                const prevType = prevCs?.type || cs?.type;
                const isPrevDensity = prevType === 'warmup' || prevType === 'drop' || prevType === 'myo' || prevType === 'partial' || prevType === 'rest_pause';
                return {
                    ...cs,
                    targetRest: isPrevDensity ? cs.targetRest : (cardRestPrefSec ?? cs.targetRest),
                    restTime: prevCs?.restTime ?? null,
                    restSource: (prevCs?.restTime > 0)
                        ? (prevCs?.restSource || 'timer')
                        : 'target'
                };
            });
            const traceSessionId = pastLog?.sessionId || sessionId || '';
            onUpdateBiologicalParams((prev) =>
                updateBiologicalParams(prev, bioSets, liftName, {
                    k,
                    increment,
                    experienceLevel: expLevel,
                    initialPools: prePoolsForFit,
                    interExerciseRestSec: prePoolsForFit?.sessionWorkLoad > 0 ? 240 : 0,
                    dayId,
                    sessionId: traceSessionId,
                    bodyweight: Number(bodyweight) || 75,
                    traceId: `${dayId}-${traceSessionId}-${liftKey}`
                })
            );
        }

        // For endurance: derive top-level distance/duration/pace/rpe from sets
        // sets[].weight = distance (km), sets[].reps = duration (min), sets[].rpe = zone
        const enduranceFields = isRun ? (() => {
            const totalDist = committedSets.reduce((sum, s) => sum + (Number(s.weight) || 0), 0);
            const totalDur = committedSets.reduce((sum, s) => sum + (Number(s.reps) || 0), 0);
            const avgZone = committedSets.length > 0
                ? Math.round(committedSets.reduce((sum, s) => sum + (Number(s.rpe) || 0), 0) / committedSets.length)
                : 5;
            return {
                distance: totalDist,
                duration: totalDur,
                pace: totalDist > 0 ? totalDur / totalDist : 0,
                rpe: avgZone,
                name: liftName,
            };
        })() : {};

        const meta = getExerciseMetadata(liftName);
        handleCommit({
            timestamp: timestamp,
            exercise: liftName,
            programDay: dayId,
            type: isRun ? liftType : isIsometric ? 'isometric' : isBodyweight ? 'bodyweight' : (lift.type || 'strength'),
            isStationary: isStationary,
            incline: incline,
            ...enduranceFields,
            sets: committedSets,
            muscles: lift.muscles || meta.muscles,
            cnsFactor: lift.cns !== undefined ? lift.cns : meta.cns,
            axialFactor: lift.axial !== undefined ? lift.axial : meta.axial,
            fatigue: effectiveFatigue ? (effectiveFatigue.cns || 0) : 0,
            fatigueDiscount: calculateFatigueDiscount(liftName, effectiveFatigue, effectiveSensitivity),
            fatigueSensitivity: effectiveSensitivity,
            preSessionBase1RM: base1RMValue,
            isDetrainedReturn: (previousSessionLog?.timestamp && (timestamp - Number(previousSessionLog.timestamp)) >= 14 * 86400000) ? true : undefined,
            notes: notes,
            isExcluded: isExcluded ? true : undefined,
            id: pastLog ? pastLog.id : undefined, // Pass ID to enable updates
            originalSessionId: pastLog ? pastLog.sessionId : undefined
        });
        setRestStart(null);
        // Reset saving state when finished or on unmount
        setTimeout(() => setIsSaving(false), 500);
    };

    // Register live ExerciseCard handle for Headless Agent Swarm (DEV only)
    const agentCardRef = useRef(null);
    agentCardRef.current = {
        draftKey: draftKey || `${dayId}-${liftName}`,
        liftName,
        liftKey,
        dayId,
        index,
        type: isRun ? liftType : isIsometric ? 'isometric' : isBodyweight ? 'bodyweight' : (lift.type || 'strength'),
        isRun,
        isIsometric,
        isBodyweight,
        isCompleted,
        isExpanded,
        isPastDay,
        increment,
        overloadValue: lastOverloadRef.current,
        base1RMValue: resolveGroundedBase1RM(),
        k,
        effectiveSensitivity,
        previousSessionSets: previousSessionLog?.sets || null,
        previousSessionFormattedDate: previousSessionLog?.timestamp ? formatDisplayDate(previousSessionLog.timestamp) : null,
        currentSets,
        modalConfig,
        setExpanded,
        updateSet,
        batchUpdateSets: (updates = []) => {
            let working = currentSets.map(s => ({ ...s }));
            for (const upd of updates) {
                const idx = upd.setIndex ?? 0;
                if (!working[idx]) continue;
                if (upd.weight !== undefined) applyFieldMutation(working, idx, 'weight', upd.weight);
                if (upd.reps !== undefined) applyFieldMutation(working, idx, 'reps', upd.reps);
                if (upd.rpe !== undefined) applyFieldMutation(working, idx, 'rpe', upd.rpe);
                working = recalculateSets(working);
            }
            handleUpdateDraft(working);
            return working;
        },
        addSet,
        deleteSet,
        handleSave,
        proceedWithCommit,
        flushPendingCommit: () => {
            setIsOptimisticallySaved(true);
            setExpanded(false);
            setScoreReveal(null);
            flushScoreFlightSequence({ pendingCommitRef, phase1TimerRef, fallbackCommitTimerRef });
        },
        confirmCardModal: () => {
            if (modalConfig?.onConfirm) modalConfig.onConfirm();
        },
        cancelCardModal: () => {
            if (modalConfig?.onCancel) modalConfig.onCancel();
            setModalConfig(null);
        }
    };
    useEffect(() => {
        if (!import.meta.env.DEV) return;
        const key = draftKey || `${dayId}-${liftName}`;
        if (!window.__AGENT_CARDS__) window.__AGENT_CARDS__ = {};
        window.__AGENT_CARDS__[key] = {
            getState: () => agentCardRef.current
        };
        return () => {
            if (window.__AGENT_CARDS__ && window.__AGENT_CARDS__[key]) {
                delete window.__AGENT_CARDS__[key];
            }
        };
    }, [draftKey, dayId, liftName]);

    if ((isCompleted || isOptimisticallySaved) && !isExpanded) return <div className="bg-green-900/10 border border-green-500/20 rounded-xl p-4 flex justify-between items-center animate-fade-in"><div><h3 className="font-bold text-green-400 flex items-center gap-2"><Icons.Check /> {liftName}</h3><div className="text-xs text-green-500/60 mt-1">Done</div></div><button onClick={() => setExpanded(true)} className="text-xs text-slate-500 underline hover:text-white">Edit</button></div>;
    const getLivePace = (dist, time) => { if (!dist || !time) return "-:--"; return formatPace(time / dist); };

    // UI State for Menu
    // Moved to top level

    // Helpers for styles
    const getTypeStyle = (t) => {
        switch (t) {
            case 'warmup': return 'text-yellow-500 border-yellow-500/50 bg-yellow-500/10';
            case 'drop': return 'text-red-500 border-red-500/50 bg-red-500/10';
            case 'myo': return 'text-fuchsia-500 border-fuchsia-500/50 bg-fuchsia-500/10';
            case 'partial': return 'text-orange-400 border-orange-500/50 bg-orange-500/10';
            default: return 'text-slate-400 border-transparent hover:border-slate-600';
        }
    };
    const getTypeLabel = (t, i) => {
        switch (t) {
            case 'warmup': return 'W';
            case 'drop': return 'D';
            case 'myo': return 'M';
            case 'partial': return 'P';
            default: return i + 1;
        }
    };

    // Helper to get insertion index for special sets (last sub set or main set)
    const subLastIndex = (group) => {
        if (group.subs.length > 0) return group.subs[group.subs.length - 1].originalIndex;
        return group.main.originalIndex;
    };

    return (
        <div className={`mb-4 transition-all duration-300 ${isExpanded ? 'bg-slate-900 border-l-4 border-blue-500' : 'bg-slate-900 border-l-4 border-blue-500 hover:bg-slate-800'} shadow-sm`}>
            <div className="p-6 flex flex-col gap-2 cursor-pointer group" onClick={() => setExpanded(!isExpanded)}>
                <div className="flex justify-between items-center">
                    <div className="flex-1 min-w-0">
                        <div className="flex justify-between items-start">
                            <div>
                                <div className="text-xs font-mono text-slate-500 mb-1">0{index + 1} // {isRun ? 'CARDIO' : isIsometric ? 'ISOMETRIC' : isBodyweight ? 'BODYWEIGHT' : 'STRENGTH'}</div>
                                <h3 className="text-2xl font-bold tracking-tight flex items-center gap-2 group-hover:translate-x-1 transition-transform">{liftName}{draftSets && !isExpanded && <span className="text-[10px] bg-blue-900 text-blue-300 px-1.5 py-0.5 rounded uppercase tracking-wide">Draft</span>}{isRun && <Icons.Run className="w-5 h-5 text-blue-500" />}</h3>
                            </div>
                        </div>
                        <div className="flex gap-4 mt-2 text-sm font-medium text-slate-400">
                            {isRun ? (
                                <div className="flex items-center gap-2 flex-wrap">
                                    <span>{lift.setScheme ? `${lift.setScheme.length} Intervals` : `${lift.sets} x ${lift.defaultReps} min`}</span>
                                    <span className="px-2 py-0.5 rounded text-[11px] font-black bg-emerald-950/80 text-emerald-400 border border-emerald-500/40 inline-flex items-center gap-1 shadow-sm">
                                        ⚡ Zone {Math.min(5, Math.max(1, currentSets?.[0]?.rpe || lift.targetRpe || lift.rpe || 2))}
                                    </span>
                                </div>
                            ) : (
                                <>
                                    <span>{lift.sets} Sets</span>
                                    <span className="text-slate-700">/</span>
                                    <span>{lift.defaultReps} Reps</span>
                                </>
                            )}
                        </div>
                    </div>
                    <div className="text-right flex items-center gap-3 pl-4 shrink-0">
                        {liftType === 'rest' ? (
                            <Icons.Check className="text-green-500 w-8 h-8" />
                        ) : (
                            <>
                                {isExpanded && (
                                    <div className="flex bg-slate-800 rounded-none p-1 border border-slate-700" onClick={(e) => e.stopPropagation()}>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleReorderFunc(index, index - 1); }}
                                            disabled={index === 0}
                                            className="p-2 hover:bg-slate-700 text-slate-400 disabled:opacity-20 transition-colors"
                                        >
                                            <Icons.Up size={16} />
                                        </button>
                                        <div className="w-px bg-slate-700 mx-1"></div>
                                        <button
                                            onClick={(e) => { e.stopPropagation(); handleReorderFunc(index, index + 1); }}
                                            disabled={index === totalItems - 1}
                                            className="p-2 hover:bg-slate-700 text-slate-400 disabled:opacity-20 transition-colors"
                                        >
                                            <Icons.Down size={16} />
                                        </button>
                                    </div>
                                )}
                                <div className={`h-8 w-8 rounded-full border border-slate-800 flex items-center justify-center transition-all ${isExpanded ? 'text-blue-500 border-blue-500 rotate-90' : 'text-slate-600 group-hover:border-blue-500 group-hover:text-blue-500'}`}>
                                    <Icons.Forward size={16} />
                                </div>
                            </>
                        )}
                    </div>
                </div>
                {liftType !== 'rest' && restStart && activeTimerSetId !== null && (() => {
                    const hdrClk = getLiveClockForSet(currentSets?.[activeTimerSetId], activeTimerSetId);
                    return (
                        <div className="flex justify-end">
                            <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 bg-green-500/10 border border-green-500/30 rounded-full animate-pulse max-w-full">
                                <Icons.Clock size={11} className="text-green-500 shrink-0" />
                                <span className="text-[10px] font-mono font-bold text-green-400 leading-tight">
                                    {formatTime(timeElapsed)}{formatClockSuffix(hdrClk)}
                                </span>
                            </div>
                        </div>
                    );
                })()}
            </div>

            {isExpanded && (
                <div className="p-4 border-t border-slate-800 bg-slate-900/30">
                    {liftType === 'rest' ? (
                        <div className="text-center py-6">
                            <div className="text-slate-400 italic mb-4">"Recovery is where the growth happens."</div>
                            <button onClick={handleSave} className="bg-green-600 hover:bg-green-500 text-white px-6 py-2 rounded-lg font-bold transition-colors">
                                Mark Rest Day as Done
                            </button>
                        </div>
                    ) : (
                        <>
                            {/* Previous Session Performance Lookup */}
                            {previousSessionLog && (
                                <div className="mb-4">
                                    <button
                                        type="button"
                                        onClick={() => setShowPrevPerformance(!showPrevPerformance)}
                                        className="w-full flex items-center justify-between px-3 py-2 bg-slate-950/40 hover:bg-slate-950/60 border border-slate-800/80 hover:border-slate-700 transition-all rounded text-xs font-semibold text-slate-400 hover:text-slate-200"
                                    >
                                        <div className="flex items-center gap-2">
                                            <Icons.Calendar size={14} className="text-blue-500" />
                                            <span>Previous Performance: <span className="font-mono text-white">{formatDisplayDate(previousSessionLog.timestamp)}</span></span>
                                        </div>
                                        <div className="flex items-center gap-1.5">
                                            <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">{showPrevPerformance ? 'Hide' : 'Show'}</span>
                                            {showPrevPerformance ? <Icons.ChevronUp size={14} className="text-slate-500" /> : <Icons.ChevronDown size={14} className="text-slate-500" />}
                                        </div>
                                    </button>

                                    {showPrevPerformance && (
                                        <div className="mt-1 p-3 bg-slate-950/60 border border-slate-800 text-xs text-slate-300 space-y-2 rounded">
                                            <div className="space-y-1">
                                                {previousSessionLog.sets && previousSessionLog.sets.map((set, sIdx) => {
                                                    const isRunType = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(previousSessionLog.type);
                                                    const isIsoType = previousSessionLog.type === 'isometric';
                                                    const isBwType = previousSessionLog.type === 'bodyweight';

                                                    let valStr = "";
                                                    if (isRunType) {
                                                        valStr = `${set.weight || 0} km in ${formatMinutesAsMMSS(set.reps || 0)} (Zone ${set.rpe || 0})`;
                                                    } else if (isIsoType) {
                                                        valStr = `${formatMinutesAsMMSS(set.reps || 0)} hold @ +${set.weight || 0} kg (RPE ${set.rpe || 0})`;
                                                    } else if (isBwType) {
                                                        valStr = `${set.reps || 0} reps @ +${set.weight || 0} kg (RPE ${set.rpe || 0})`;
                                                    } else {
                                                        valStr = `${set.weight || 0} kg x ${set.reps || 0} (RPE ${set.rpe || 0})`;
                                                    }

                                                    const label = set.type === 'warmup' ? 'W' : set.type === 'drop' ? 'D' : set.type === 'myo' ? 'M' : set.type === 'partial' ? 'P' : String(sIdx + 1);

                                                    return (
                                                        <div key={sIdx} className="flex justify-between items-center bg-slate-900/40 p-1.5 border border-slate-900/60 font-mono text-[11px] rounded-sm">
                                                            <div className="flex items-center gap-2">
                                                                <span className="w-5 h-5 flex items-center justify-center font-bold text-[9px] bg-slate-800 rounded border border-slate-700/50">{label}</span>
                                                                <span>{valStr}</span>
                                                            </div>
                                                            {set.restTime > 0 && (
                                                                <div className="flex items-center gap-1 text-[10px] text-slate-500">
                                                                    <Icons.Clock size={10} />
                                                                    <span>{formatSecondsAsMMSS(set.restTime)}</span>
                                                                </div>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>

                                            {previousSessionLog.notes && (
                                                <div className="p-2 bg-slate-900/50 border border-slate-800 rounded italic text-slate-400 flex items-start gap-1.5 text-[11px] mt-2">
                                                    <Icons.FileText size={12} className="text-slate-500 mt-0.5 shrink-0" />
                                                    <span>"{previousSessionLog.notes}"</span>
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            )}

                            {!isRun && (
                                <RestTargetBar
                                    value={cardRestPrefSec}
                                    globalDefault={preferredRestSec ?? null}
                                    onSelect={handleSelectRestPref}
                                    onSetDefault={onUpdatePreferredRest ? handleSetDefaultRestPref : null}
                                />
                            )}

                            {isRun ? (
                                <>
                                    {/* Type Indicator Badge and Start Outdoor */}
                                    <div className="flex items-center justify-between mb-4 bg-slate-900/60 p-2.5 rounded-xl border border-slate-800/80 shadow-sm">
                                        <span className="px-3 py-1 bg-blue-900/40 border border-blue-500/40 text-blue-300 rounded-full text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 shadow-inner">
                                            {liftType === 'cycle' ? '🚲 Bike' : liftType === 'swim' ? '🏊 Swim' : liftType === 'row' ? '🚣 Row' : liftType === 'hike' ? '🥾 Hike' : '🏃 Run'}
                                        </span>

                                        {!isStationary && onStartRun && ['run', 'cycle', 'hike', 'cardio', 'endurance'].includes(liftType) ? (
                                            <button
                                                type="button"
                                                onClick={() => onStartRun({ name: liftName, type: ['cycle', 'hike'].includes(liftType) ? liftType : 'run' })}
                                                className="bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 active:scale-95 text-white px-4 py-1.5 rounded-lg text-xs font-extrabold transition-all flex items-center gap-1.5 shadow-md shadow-blue-500/25 border border-blue-400/30 cursor-pointer"
                                            >
                                                <Icons.Play size={12} className="fill-white" /> Start Outdoor {liftType === 'cycle' ? 'Ride' : liftType === 'hike' ? 'Hike' : 'Run'}
                                            </button>
                                        ) : isStationary ? (
                                            <span className="text-[11px] text-slate-500 italic">Indoor / Treadmill Mode</span>
                                        ) : null}
                                    </div>

                                    {/* Embedded Performance Graph for this endurance activity */}
                                    {enduranceSplitsInfo && (
                                        <LastRunGraph
                                            splits={enduranceSplitsInfo.splits}
                                            title={enduranceSplitsInfo.title}
                                            sportType={enduranceSplitsInfo.sportType}
                                        />
                                    )}

                                    <div className="flex gap-4 mb-4 bg-slate-950/30 p-2 rounded border border-slate-800/50 items-center justify-between">
                                        <div className="flex items-center gap-4">
                                            <label className="flex items-center gap-2 cursor-pointer group">
                                                <div className={`w-4 h-4 rounded border flex items-center justify-center transition-colors ${isStationary ? 'bg-blue-500 border-blue-500' : 'border-slate-600 bg-slate-900'}`}>
                                                    {isStationary && <Icons.Check size={10} className="text-white" />}
                                                </div>
                                                <input type="checkbox" checked={isStationary} onChange={e => setIsStationary(e.target.checked)} className="hidden" />
                                                <span className={`text-xs font-bold ${isStationary ? 'text-blue-400' : 'text-slate-500 group-hover:text-slate-400'}`}>Stationary</span>
                                            </label>

                                            <div className="h-4 w-px bg-slate-800"></div>

                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-bold text-slate-500">Incline</span>
                                                <div className="relative w-16">
                                                    <input
                                                        type="number"
                                                        value={incline}
                                                        onChange={e => setIncline(Number(e.target.value))}
                                                        className="w-full bg-slate-900 border border-slate-700 rounded py-0.5 px-2 text-center text-xs text-white font-mono focus:border-blue-500 outline-none"
                                                        placeholder="0"
                                                    />
                                                    <span className="absolute right-1 top-0.5 text-[9px] text-slate-500">%</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="bg-slate-800/50 p-3 rounded mb-4 text-xs text-slate-300 border border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                                        <div>
                                            <strong className="text-blue-400">Coach:</strong> {currentSets[0].msg}<br />Target: <span className="font-mono text-white font-bold">{formatPace(currentSets[0].pace)}/{liftType === 'swim' ? '100m' : 'km'}</span>
                                        </div>
                                        <div className="self-start sm:self-auto px-2.5 py-1 bg-emerald-950/80 border border-emerald-500/40 rounded-lg text-emerald-400 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-sm">
                                            <span>⚡ Target Zone {Math.min(5, Math.max(1, currentSets[0].rpe || 2))}</span>
                                        </div>
                                    </div>
                                    <div className="grid grid-cols-12 gap-1.5 sm:gap-2 mb-2 text-xs font-bold text-slate-500 text-center uppercase items-center">
                                        <div className="col-span-1">#</div>
                                        <div className="col-span-3">Dist</div>
                                        <div className="col-span-4">Time <InfoTooltip text="Duration in MM:SS" /></div>
                                        <div className="col-span-3 text-emerald-400 font-black tracking-wider">Zone</div>
                                        <div className="col-span-1"></div>
                                    </div>
                                    <div className="space-y-2 mb-4">
                                        {currentSets.map((set, i) => (
                                            <div key={i} className="grid grid-cols-12 gap-1.5 sm:gap-2 items-center relative">
                                                <div className="col-span-1 text-center text-slate-400 font-mono text-sm">{i + 1}</div>
                                                <div className="col-span-3 relative">
                                                    <input type="number" value={set.weight || ''} onChange={(e) => updateSet(i, 'weight', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-center text-white font-mono focus:border-blue-500 outline-none" placeholder={set.suggestion ? Math.round(set.suggestion * 10) / 10 : '-'} />
                                                    {set.isDiscounted && <span onClick={() => handleShowFatigueDetails(set)} title={`Unrounded Decay (Before ${increment}kg Plate Snap): ${set.rawSuggestion?.toFixed(1)}kg`} className={`absolute -top-3 right-0 text-[9px] font-bold text-orange-400 bg-slate-900 px-1.5 py-0.5 rounded-md border border-orange-500/30 shadow-sm cursor-help ${set.discount < 0.85 ? 'animate-pulse' : ''}`}>FATIGUE</span>}
                                                </div>
                                                <div className="col-span-4">
                                                    <TimeInput value={set.reps} onChange={(val) => updateSet(i, 'reps', val)} />
                                                </div>
                                                <div className="col-span-3">
                                                    <select
                                                        value={set.rpe}
                                                        onChange={(e) => updateSet(i, 'rpe', e.target.value)}
                                                        className="w-full bg-slate-950 border border-emerald-500/50 rounded p-2 text-center text-emerald-400 font-bold font-mono focus:border-emerald-400 outline-none text-xs sm:text-sm cursor-pointer hover:bg-slate-900 transition-colors shadow-inner"
                                                    >
                                                        {[1, 2, 3, 4, 5].map(z => <option key={z} value={z}>Zone {z}</option>)}
                                                    </select>
                                                </div>
                                                <div className="col-span-1 flex justify-center">
                                                    <button
                                                        onClick={() => deleteSet(i)}
                                                        className="text-slate-600 hover:text-red-400 p-1.5 transition-colors"
                                                        title="Delete round"
                                                    >
                                                        <Icons.Trash size={16} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => {
                                            const lastSet = currentSets[currentSets.length - 1];
                                            const newRound = { ...lastSet, id: Date.now(), weight: null, reps: null };
                                            handleUpdateDraft([...currentSets, newRound]);
                                        }}
                                        className="w-full py-3 border border-dashed border-slate-800 text-slate-500 hover:border-blue-500/50 hover:text-blue-400 rounded-lg flex justify-center items-center gap-2 transition-colors mb-4"
                                    >
                                        <Icons.Plus size={16} /> Add Another Round
                                    </button>
                                </>
                            ) : isIsometric ? (
                                <>
                                    {/* ISOMETRIC UI */}
                                    <div className="flex items-center mb-4">
                                        <span className="px-3 py-1 bg-slate-800/50 border border-slate-700 text-slate-300 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                            Isometric / Hold
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-2 mb-2 text-xs font-bold text-slate-500 text-center uppercase">
                                        <div className="col-span-1">#</div>
                                        <div className="col-span-5">Time <InfoTooltip text="Hold duration in MM:SS" /></div>
                                        <div className="col-span-3">+kg</div>
                                        <div className="col-span-2">
                                            <button
                                                onClick={(e) => { e.stopPropagation(); setShowRPEInfo(true); }}
                                                className="flex items-center gap-1 mx-auto text-slate-500 hover:text-blue-400 transition-colors"
                                            >
                                                RPE <Icons.Info size={12} className="opacity-70" />
                                            </button>
                                        </div>
                                        <div className="col-span-1"></div>
                                    </div>
                                    <div className="space-y-2 mb-4">
                                        {currentSets.map((set, i) => (
                                            <div key={i} className="flex flex-col gap-1.5 mb-2 bg-slate-900/20 p-2 rounded-lg border border-slate-800/30">
                                                <div className="grid grid-cols-12 gap-2 items-center">
                                                    <div className="col-span-1 text-center text-slate-400 font-mono text-sm">{i + 1}</div>
                                                    <div className="col-span-5">
                                                        <TimeInput value={set.reps} onChange={(val) => updateSet(i, 'reps', val)} />
                                                    </div>
                                                    <div className="col-span-3">
                                                        <input type="number" value={set.weight || ''} onChange={(e) => updateSet(i, 'weight', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-center text-white font-mono focus:border-blue-500 outline-none" placeholder="0" />
                                                    </div>
                                                    <div className="col-span-2">
                                                        <input type="number" max="10" step="0.5" value={set.rpe} onChange={(e) => updateSet(i, 'rpe', e.target.value === '' ? '' : Math.min(10, Number(e.target.value)))} className={`w-full bg-slate-950 border border-slate-700 rounded p-2 text-center font-bold font-mono focus:border-blue-500 outline-none ${set.rpe > 8 ? 'text-red-400 border-red-900/50' : 'text-emerald-500'}`} />
                                                    </div>
                                                    <div className="col-span-1 flex justify-center">
                                                        <button onClick={() => deleteSet(i)} className="text-slate-600 hover:text-red-400 p-1 transition-colors"><Icons.Trash size={14} /></button>
                                                    </div>
                                                </div>
                                                {/* Timer Widget */}
                                                {(() => {
                                                    const clk = getLiveClockForSet(set, i);
                                                    return (
                                                        <div
                                                            className={`relative overflow-hidden min-h-7 py-1 w-full border ${activeTimerSetId === i && restStart ? 'border-green-500/30 bg-green-500/5' : 'border-slate-800 bg-slate-900/30'} rounded-full flex items-center justify-between px-3 cursor-pointer hover:border-slate-700 transition-colors select-none gap-2`}
                                                            onClick={() => {
                                                                const now = Date.now();
                                                                let newSets = currentSets.map(s => ({ ...s }));
                                                                if (activeTimerSetId !== null && restStart) {
                                                                    const elapsed = Math.floor((now - restStart) / 1000);
                                                                    newSets[activeTimerSetId].restTime = elapsed;
                                                                    newSets[activeTimerSetId].restSource = 'timer';
                                                                }
                                                                if (activeTimerSetId === i && restStart) {
                                                                    setRestStart(null);
                                                                    setActiveTimerSetId(null);
                                                                    newSets._timerStart = null;
                                                                    newSets._timerSetId = null;
                                                                } else {
                                                                    setRestStart(now);
                                                                    setActiveTimerSetId(i);
                                                                    setTimeElapsed(0);
                                                                    newSets._timerStart = now;
                                                                    newSets._timerSetId = i;
                                                                }
                                                                handleUpdateDraft(newSets);
                                                            }}
                                                        >
                                                            <Icons.Clock size={12} className={activeTimerSetId === i && restStart ? 'text-green-500 animate-pulse shrink-0' : 'text-slate-600 shrink-0'} />
                                                            <span className={`font-mono font-bold text-[10px] sm:text-[11px] leading-tight flex-1 text-right ${activeTimerSetId === i && restStart ? 'text-green-400' : 'text-slate-500'}`}>
                                                                {activeTimerSetId === i && restStart ? formatTime(timeElapsed) : ((set.restTime !== undefined && set.restTime !== null) ? formatTime(set.restTime) : (fatigueEnabled && cardRestPrefSec !== null && set.type !== 'warmup' && set.type !== 'drop' && set.type !== 'myo' && set.type !== 'partial' ? `REST · ${formatTime(cardRestPrefSec)}` : "REST"))}
                                                                {formatClockSuffix(clk)}
                                                            </span>
                                                            {clk && (
                                                                <div
                                                                    className={`absolute bottom-0 left-0 h-[2px] transition-all duration-500 ${clk.isTargetReached ? 'bg-emerald-400' : 'bg-green-500/70'}`}
                                                                    style={{ width: `${clk.progressPct}%` }}
                                                                />
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => {
                                            const lastSet = currentSets[currentSets.length - 1];
                                            const newSet = { ...lastSet, id: Date.now(), weight: null, reps: lastSet.reps || 30, rpe: lastSet.rpe || 7 };
                                            handleUpdateDraft([...currentSets, newSet]);
                                        }}
                                        className="w-full py-3 border border-dashed border-slate-800 text-slate-500 hover:border-blue-500/50 hover:text-blue-400 rounded-lg flex justify-center items-center gap-2 transition-colors mb-4"
                                    >
                                        <Icons.Plus size={16} /> Add Set
                                    </button>
                                </>
                            ) : isBodyweight ? (
                                <>
                                    {/* BODYWEIGHT UI */}
                                    <div className="flex items-center mb-4">
                                        <span className="px-3 py-1 bg-slate-800/50 border border-slate-700 text-slate-300 rounded-full text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                                            Bodyweight
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-12 gap-2 mb-2 text-xs font-bold text-slate-500 text-center uppercase">
                                        <div className="col-span-1">#</div>
                                        <div className="col-span-3">+kg</div>
                                        <div className="col-span-3">Reps</div>
                                        <div className="col-span-3">
                                            <button
                                                onClick={(e) => { e.stopPropagation(); setShowRPEInfo(true); }}
                                                className="flex items-center gap-1 mx-auto text-slate-500 hover:text-blue-400 transition-colors"
                                            >
                                                RPE <Icons.Info size={12} className="opacity-70" />
                                            </button>
                                        </div>
                                        <div className="col-span-2"></div>
                                    </div>
                                    <div className="space-y-2 mb-4">
                                        {currentSets.map((set, i) => (
                                            <div key={i} className="flex flex-col gap-1.5 mb-2 bg-slate-900/20 p-2 rounded-lg border border-slate-800/30">
                                                <div className="grid grid-cols-12 gap-2 items-center">
                                                    <div className="col-span-1 text-center text-slate-400 font-mono text-sm">{i + 1}</div>
                                                    <div className="col-span-3">
                                                        <input type="number" value={set.weight || ''} onChange={(e) => updateSet(i, 'weight', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-center text-white font-mono focus:border-blue-500 outline-none" placeholder="0" />
                                                    </div>
                                                    <div className="col-span-3">
                                                        <input type="number" value={set.reps} onChange={(e) => updateSet(i, 'reps', e.target.value)} className="w-full bg-slate-950 border border-slate-700 rounded p-2 text-center text-white font-mono text-base font-bold focus:border-blue-500 outline-none" />
                                                    </div>
                                                    <div className="col-span-3">
                                                        <input type="number" max="12" step="0.5" value={set.rpe} onChange={(e) => updateSet(i, 'rpe', e.target.value === '' ? '' : Math.min(12, Number(e.target.value)))} className={`w-full bg-slate-950 border border-slate-700 rounded p-2 text-center font-bold font-mono focus:border-blue-500 outline-none ${set.rpe > 9.5 ? 'text-red-400 border-red-900/50' : 'text-emerald-500'}`} />
                                                    </div>
                                                    <div className="col-span-2 flex justify-center">
                                                        <button onClick={() => deleteSet(i)} className="text-slate-600 hover:text-red-400 p-2 transition-colors"><Icons.Trash size={18} /></button>
                                                    </div>
                                                </div>
                                                {/* Timer Widget */}
                                                {(() => {
                                                    const clk = getLiveClockForSet(set, i);
                                                    return (
                                                        <div
                                                            className={`relative overflow-hidden min-h-7 py-1 w-full border ${activeTimerSetId === i && restStart ? 'border-green-500/30 bg-green-500/5' : 'border-slate-800 bg-slate-900/30'} rounded-full flex items-center justify-between px-3 cursor-pointer hover:border-slate-700 transition-colors select-none gap-2`}
                                                            onClick={() => {
                                                                const now = Date.now();
                                                                let newSets = currentSets.map(s => ({ ...s }));
                                                                if (activeTimerSetId !== null && restStart) {
                                                                    const elapsed = Math.floor((now - restStart) / 1000);
                                                                    newSets[activeTimerSetId].restTime = elapsed;
                                                                    newSets[activeTimerSetId].restSource = 'timer';
                                                                }
                                                                if (activeTimerSetId === i && restStart) {
                                                                    setRestStart(null);
                                                                    setActiveTimerSetId(null);
                                                                    newSets._timerStart = null;
                                                                    newSets._timerSetId = null;
                                                                } else {
                                                                    setRestStart(now);
                                                                    setActiveTimerSetId(i);
                                                                    setTimeElapsed(0);
                                                                    newSets._timerStart = now;
                                                                    newSets._timerSetId = i;
                                                                }
                                                                handleUpdateDraft(newSets);
                                                            }}
                                                        >
                                                            <Icons.Clock size={12} className={activeTimerSetId === i && restStart ? 'text-green-500 animate-pulse shrink-0' : 'text-slate-600 shrink-0'} />
                                                            <span className={`font-mono font-bold text-[10px] sm:text-[11px] leading-tight flex-1 text-right ${activeTimerSetId === i && restStart ? 'text-green-400' : 'text-slate-500'}`}>
                                                                {activeTimerSetId === i && restStart ? formatTime(timeElapsed) : ((set.restTime !== undefined && set.restTime !== null) ? formatTime(set.restTime) : (fatigueEnabled && cardRestPrefSec !== null && set.type !== 'warmup' && set.type !== 'drop' && set.type !== 'myo' && set.type !== 'partial' ? `REST · ${formatTime(cardRestPrefSec)}` : "REST"))}
                                                                {formatClockSuffix(clk)}
                                                            </span>
                                                            {clk && (
                                                                <div
                                                                    className={`absolute bottom-0 left-0 h-[2px] transition-all duration-500 ${clk.isTargetReached ? 'bg-emerald-400' : 'bg-green-500/70'}`}
                                                                    style={{ width: `${clk.progressPct}%` }}
                                                                />
                                                            )}
                                                        </div>
                                                    );
                                                })()}
                                            </div>
                                        ))}
                                    </div>
                                    <button
                                        onClick={() => {
                                            const lastSet = currentSets[currentSets.length - 1];
                                            const newSet = { ...lastSet, id: Date.now(), weight: null, reps: lastSet.reps || 10, rpe: null };
                                            handleUpdateDraft([...currentSets, newSet]);
                                        }}
                                        className="w-full py-3 border border-dashed border-slate-800 text-slate-500 hover:border-blue-500/50 hover:text-blue-400 rounded-lg flex justify-center items-center gap-2 transition-colors mb-4"
                                    >
                                        <Icons.Plus size={16} /> Add Set
                                    </button>
                                </>
                            ) : (
                                <>
                                    <div className="grid grid-cols-12 gap-2 mb-2 text-xs font-bold text-slate-500 text-center uppercase">
                                        <div className="col-span-1">Type</div>
                                        <div className="col-span-3">Kg</div>
                                        <div className="col-span-3">Reps</div>
                                        <div className="col-span-3">
                                            <button
                                                onClick={(e) => { e.stopPropagation(); setShowRPEInfo(true); }}
                                                className="flex items-center gap-1 mx-auto text-slate-500 hover:text-blue-400 transition-colors"
                                            >
                                                RPE <Icons.Info size={12} className="opacity-70" />
                                            </button>
                                        </div>
                                        <div className="col-span-2"></div>
                                    </div>
                                    <div className="space-y-6 mb-6">
                                        {setGroups.map((group, gIndex) => {
                                            const { main, subs } = group;
                                            const i = main.originalIndex;

                                            return (
                                                <div key={gIndex} className="bg-slate-950/30 rounded-lg p-2 border border-slate-800/30 relative">
                                                    {/* MAIN SET ROW */}
                                                    <div className="grid grid-cols-12 gap-2 items-center relative z-10">
                                                        <div className="col-span-1 flex justify-center">
                                                            <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-mono text-sm font-bold border shadow-sm ${getTypeStyle(main.type || 'normal')}`}>
                                                                {getTypeLabel(main.type || 'normal', i)}
                                                            </div>
                                                        </div>
                                                        <div className="col-span-4 relative">
                                                            <input type="number" value={main.weight || ''} onChange={(e) => updateSet(i, 'weight', e.target.value)} className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-center text-white font-mono text-base font-bold focus:border-blue-500 outline-none" placeholder={main.suggestion ? main.suggestion : '-'} />
                                                            {main.isDiscounted && <span onClick={() => handleShowFatigueDetails(main)} title={`Unrounded Decay (Before ${increment}kg Plate Snap): ${main.rawSuggestion?.toFixed(1)}kg`} className={`absolute -top-2 right-0 text-[8px] font-bold text-orange-400 bg-slate-950 px-1 py-px rounded-sm border border-orange-500/30 cursor-help ${main.discount < 0.85 ? 'animate-pulse' : ''}`}>FATIGUE</span>}
                                                        </div>
                                                        <div className="col-span-2">
                                                            <input type="number" value={main.reps === '' || main.reps === null || main.reps === undefined ? '' : main.reps} onChange={(e) => updateSet(i, 'reps', e.target.value === '' ? '' : e.target.value)} className={`w-full bg-slate-900 border border-slate-700 rounded p-2 text-center font-mono text-base font-bold focus:border-blue-500 outline-none ${(main.reps === '' || main.reps === null || main.reps === undefined) && main.suggestedReps ? 'text-blue-400 placeholder-blue-400/60' : 'text-white'}`} placeholder={main.suggestedReps || main.originalReps || lift.defaultReps || '-'} />
                                                        </div>
                                                        <div className="col-span-3">
                                                            <input type="number" max="12" step="0.5" value={main.rpe === '' || main.rpe === null || main.rpe === undefined ? '' : main.rpe} onChange={(e) => updateSet(i, 'rpe', e.target.value === '' ? '' : Math.min(12, Number(e.target.value)))} className={`w-full bg-slate-900 border border-slate-700 rounded p-2 text-center font-bold font-mono text-base focus:border-blue-500 outline-none ${(main.rpe === '' || main.rpe === null || main.rpe === undefined) && main.suggestedRPE ? 'text-blue-400 placeholder-blue-400/60' : main.rpe > 9.5 ? 'text-red-400 border-red-900/50' : 'text-green-400'}`} placeholder={main.suggestedRPE || main.originalRPE || lift.targetRpe || '-'} />
                                                        </div>
                                                        <div className="col-span-2 flex justify-center">
                                                            <button onClick={() => deleteSet(i)} className="text-slate-600 hover:text-red-400 p-2 transition-colors"><Icons.Trash size={18} /></button>
                                                        </div>
                                                    </div>

                                                    {/* SUB SETS (Drops / Myo) */}
                                                    {subs.length > 0 && (
                                                        <div className="mt-2 pl-4 space-y-2 border-l-2 border-slate-800 ml-4">
                                                            {subs.map((sub, sIdx) => (
                                                                <div key={sIdx} className="grid grid-cols-12 gap-2 items-center relative">
                                                                    <div className="col-span-1 flex justify-center">
                                                                        <div className={`w-6 h-6 rounded flex items-center justify-center font-mono text-[10px] font-bold border ${sub.type === 'custom' ? 'border-cyan-500 text-cyan-500 bg-cyan-950' : getTypeStyle(sub.type)}`}>
                                                                            {sub.type === 'custom' ? (sub.customTag?.[0] || 'C').toUpperCase() : getTypeLabel(sub.type, sub.originalIndex)}
                                                                        </div>
                                                                    </div>
                                                                    <div className="col-span-3">
                                                                        <input type="number" value={sub.weight} onChange={(e) => updateSet(sub.originalIndex, 'weight', e.target.value)} className="w-full bg-slate-950/50 border border-slate-800/50 rounded py-1 px-2 text-center text-slate-300 font-mono text-sm focus:border-blue-500 outline-none" />
                                                                    </div>
                                                                    <div className="col-span-3">
                                                                        <input type="number" value={sub.reps} onChange={(e) => updateSet(sub.originalIndex, 'reps', e.target.value)} className="w-full bg-slate-950/50 border border-slate-800/50 rounded py-1 px-2 text-center text-slate-300 font-mono text-sm focus:border-blue-500 outline-none" />
                                                                    </div>
                                                                    <div className="col-span-3">
                                                                        <input type="number" value={sub.rpe} onChange={(e) => updateSet(sub.originalIndex, 'rpe', e.target.value)} className="w-full bg-slate-950/50 border border-slate-800/50 rounded py-1 px-2 text-center text-slate-300 font-mono text-sm focus:border-blue-500 outline-none" />
                                                                    </div>
                                                                    <div className="col-span-2 flex justify-center">
                                                                        <button onClick={() => deleteSet(sub.originalIndex)} className="text-slate-700 hover:text-red-400 p-1"><Icons.Trash size={14} /></button>
                                                                    </div>
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}

                                                    {/* CONTROLS (Add Special + Timer on separate rows) - Pushed to bottom of group */}
                                                    <div className="flex flex-col gap-2 mt-3 pt-2 border-t border-slate-800/20 pl-1">
                                                        {/* Row 1: Add Special Set Button */}
                                                        <div className="flex items-center">
                                                            <div className="relative">
                                                                <button
                                                                    onClick={() => setShowAddMenu(showAddMenu === i ? null : i)}
                                                                    className="h-7 px-3 border border-slate-800 bg-slate-900/30 hover:bg-slate-800 rounded-full flex items-center justify-center gap-2 text-slate-500 hover:text-blue-400 transition-colors text-xs font-bold"
                                                                >
                                                                    <Icons.Plus size={12} /> Special
                                                                </button>

                                                                {showAddMenu === i && (
                                                                    <div className="absolute top-8 left-0 z-20 bg-slate-900 border border-slate-700 rounded-lg shadow-xl w-32 overflow-hidden animate-fade-in flex flex-col">
                                                                        <button onClick={() => addSet('drop', subLastIndex(group))} className="px-3 py-2 text-left hover:bg-slate-800 text-xs font-bold text-red-500 border-b border-slate-800">Drop Set</button>
                                                                        <button onClick={() => addSet('myo', subLastIndex(group))} className="px-3 py-2 text-left hover:bg-slate-800 text-xs font-bold text-fuchsia-500 border-b border-slate-800">Myo-Reps</button>
                                                                        <button onClick={() => addSet('partial', subLastIndex(group))} className="px-3 py-2 text-left hover:bg-slate-800 text-xs font-bold text-orange-400 border-b border-slate-800">Partials</button>
                                                                        {customInputMode === i ? (
                                                                            <div className="p-2 flex gap-1">
                                                                                <input
                                                                                    autoFocus
                                                                                    className="w-full bg-black border border-slate-700 rounded px-1 py-0.5 text-xs text-white"
                                                                                    placeholder="Tag..."
                                                                                    value={customTag}
                                                                                    onChange={(e) => setCustomTag(e.target.value)}
                                                                                    onKeyDown={(e) => {
                                                                                        if (e.key === 'Enter' && customTag.trim()) {
                                                                                            addSet('custom', subLastIndex(group), customTag.trim());
                                                                                            setCustomInputMode(null);
                                                                                            setCustomTag("");
                                                                                        }
                                                                                    }}
                                                                                />
                                                                                <button
                                                                                    onClick={() => {
                                                                                        if (customTag.trim()) {
                                                                                            addSet('custom', subLastIndex(group), customTag.trim());
                                                                                            setCustomInputMode(null);
                                                                                            setCustomTag("");
                                                                                        }
                                                                                    }}
                                                                                    className="bg-blue-600 text-white px-2 rounded text-[10px] font-bold"
                                                                                >
                                                                                    +
                                                                                </button>
                                                                            </div>
                                                                        ) : (
                                                                            <button onClick={() => setCustomInputMode(i)} className="px-3 py-2 text-left hover:bg-slate-800 text-xs font-bold text-blue-400">Custom...</button>
                                                                        )}
                                                                    </div>
                                                                )}
                                                            </div>
                                                        </div>

                                                        {/* Row 2: Timer Widget (Full width so rest time & recovery info never cut off) */}
                                                        {(() => {
                                                            const clk = getLiveClockForSet(main, i);
                                                            return (
                                                                <div
                                                                    className={`relative overflow-hidden min-h-7 py-1 w-full border ${activeTimerSetId === i && restStart ? 'border-green-500/30 bg-green-500/5' : 'border-slate-800 bg-slate-900/30'} rounded-full flex items-center justify-between px-3 cursor-pointer hover:border-slate-700 transition-colors select-none gap-2`}
                                                                    onClick={() => {
                                                                        const now = Date.now();
                                                                        let newSets = currentSets.map(s => ({ ...s }));

                                                                        // 1. Save previous timer if running
                                                                        if (activeTimerSetId !== null && restStart) {
                                                                            const elapsed = Math.floor((now - restStart) / 1000);
                                                                            newSets[activeTimerSetId].restTime = elapsed;
                                                                            newSets[activeTimerSetId].restSource = 'timer';
                                                                        }

                                                                        if (activeTimerSetId === i && restStart) {
                                                                            // Stopping current
                                                                            setRestStart(null);
                                                                            setActiveTimerSetId(null);
                                                                            // Persist cleared timer to draft
                                                                            newSets._timerStart = null;
                                                                            newSets._timerSetId = null;
                                                                        } else {
                                                                            // Starting new
                                                                            setRestStart(now);
                                                                            setActiveTimerSetId(i);
                                                                            setTimeElapsed(0);
                                                                            // Persist timer to draft so it survives navigation
                                                                            newSets._timerStart = now;
                                                                            newSets._timerSetId = i;
                                                                        }

                                                                        handleUpdateDraft(newSets);
                                                                    }}
                                                                >
                                                                    <Icons.Clock size={12} className={activeTimerSetId === i && restStart ? 'text-green-500 animate-pulse shrink-0' : 'text-slate-600 shrink-0'} />
                                                                    <span className={`font-mono font-bold text-[10px] sm:text-[11px] leading-tight flex-1 text-right ${activeTimerSetId === i && restStart ? 'text-green-400' : 'text-slate-500'}`}>
                                                                        {activeTimerSetId === i && restStart ? formatTime(timeElapsed) : ((main.restTime !== undefined && main.restTime !== null) ? formatTime(main.restTime) : (fatigueEnabled && cardRestPrefSec !== null && main.type !== 'warmup' && main.type !== 'drop' && main.type !== 'myo' && main.type !== 'partial' ? `REST · ${formatTime(cardRestPrefSec)}` : "REST"))}
                                                                        {formatClockSuffix(clk)}
                                                                    </span>
                                                                    {clk && (
                                                                        <div
                                                                            className={`absolute bottom-0 left-0 h-[2px] transition-all duration-500 ${clk.isTargetReached ? 'bg-emerald-400' : 'bg-green-500/70'}`}
                                                                            style={{ width: `${clk.progressPct}%` }}
                                                                        />
                                                                    )}
                                                                </div>
                                                            );
                                                        })()}
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        <button onClick={() => addSet('normal')} className="w-full py-3 border border-dashed border-slate-800 text-slate-500 hover:border-slate-600 hover:text-slate-300 rounded-lg flex justify-center items-center gap-2 transition-colors">
                                            <Icons.Plus size={16} /> Add Standard Set
                                        </button>
                                    </div>
                                </>
                            )}
                        </>
                    )}

                    <div className="mb-4">
                        <label className="text-[10px] font-bold text-slate-500 mb-1 block uppercase tracking-wider">Session Notes</label>
                        <textarea
                            value={notes}
                            onChange={(e) => {
                                const val = e.target.value;
                                setNotes(val);
                                const newSets = currentSets.map(s => ({ ...s }));
                                handleUpdateDraft(newSets, val);
                            }}
                            className="w-full bg-slate-950 border border-slate-800 rounded p-3 text-sm text-slate-300 focus:border-blue-500 outline-none resize-none h-20 placeholder-slate-700"
                            placeholder="How did it feel? Any pain or adjustments?"
                        />
                    </div>

                    {/* Exclude from 1RM Toggle */}
                    <div className="flex items-center gap-2 mb-4 px-2">
                        <input
                            type="checkbox"
                            id={`exclude-${dayId}-${index}`}
                            checked={isExcluded}
                            onChange={(e) => setIsExcluded(e.target.checked)}
                            className="w-4 h-4 rounded border-slate-700 bg-slate-900 text-blue-500 focus:ring-blue-500/50"
                        />
                        <label htmlFor={`exclude-${dayId}-${index}`} className="text-xs font-bold text-slate-400">
                            Exclude from 1RM tracking (Injured / Bad equipment)
                        </label>
                    </div>

                    <div className="flex gap-2">
                        <button onClick={handleDelete} className="px-4 py-3 border border-red-500/20 text-red-400/80 hover:bg-red-500/10 hover:text-red-400 rounded-lg transition-colors flex items-center justify-center">
                            <Icons.Trash size={18} />
                        </button>
                        <button
                            ref={saveButtonRef}
                            disabled={isSaving}
                            onClick={handleSave}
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
                                <><Icons.Save /> {lift.superSetId ? 'Log & Next in Circuit' : 'Log Exercise'}</>
                            )}
                        </button>
                    </div>
                    {lift.superSetId && onNext && (
                        <button
                            onClick={onNext}
                            className="w-full mt-2 py-2 text-[10px] font-bold uppercase tracking-widest text-blue-400 hover:text-white transition-colors border border-blue-500/20 rounded-lg bg-blue-500/5"
                        >
                            Skip to Next in Circuit
                        </button>
                    )}
                    {showRPEInfo && <RPEInfoModal onClose={() => setShowRPEInfo(false)} />}
                </div>
            )}
            {modalConfig && (
                <AppModal
                    isOpen={!!modalConfig}
                    title={modalConfig.title}
                    description={modalConfig.description}
                    type={modalConfig.type || 'info'}
                    details={modalConfig.details}
                    confirmText={modalConfig.confirmText}
                    cancelText={modalConfig.cancelText}
                    onConfirm={modalConfig.onConfirm}
                    onCancel={() => {
                        if (modalConfig.onCancel) modalConfig.onCancel();
                        setModalConfig(null);
                    }}
                />
            )}
        </div>
    );
});
