import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { Icons } from './Icons';
import { ExerciseCard } from './ExerciseCard';
import { SupersetCard } from './SupersetCard';
import { XPRewardModal } from './XPRewardModal';
import { SocialConsentModal } from './Community/SocialConsentModal';
import { RivalCard } from './Community/RivalCard';
import { ScoreFlightPortal } from './Community/ScoreFlightPortal';
import { getScheduleDay, applyTaper, getLocalToday, fromLocalDateStr, toLocalDateStr, normalizeExerciseName, getLiftKey, getExerciseMetadata, getExerciseDefaultK, calculateE1RM } from '../utils/helpers';
import { calculateSessionXP, estimateMaxSessionXP, calculateLevel, XP_SOURCES } from '../utils/XPUtils';
import { compileStats, buildLeaderboard, calculateTotalXP } from '../utils/gamification';
import {
    applyReadinessToPools,
    createPoolState,
    createBiologicalParams,
    advancePools,
    depletePoolsFromSet,
    computePoolDiscount,
    resolveEffectiveRest
} from '../utils/fatigue/biologicalBudgets';
import { replayBiologicalPools } from '../utils/timeConsistentReplay';
import { resolveHistoricalDateForDay } from '../utils/scheduleTimeUtils';

const BiologicalDebugPanel = import.meta.env.DEV
    ? React.lazy(() => import('./dev/BiologicalDebugPanel'))
    : null;


const META_LOG_TYPES = new Set(['skip', 'rest', 'raid_boss_victory', 'jury_duty', 'versus_battle_win']);
const isWorkoutMetaLog = (log) => !log || META_LOG_TYPES.has(log.type);
const EMPTY_EXERCISE_LOGS = [];

const formatBackdateLabel = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return dateStr || '';
    const parts = dateStr.split('-').map(Number);
    if (parts.length !== 3 || parts.some(isNaN)) return dateStr;
    const d = new Date(parts[0], parts[1] - 1, parts[2]);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
};

export function Dashboard({ currentDay, trueDay, logs = [], drafts = {}, sessionId, onUpdateDraft, onCommitLog, user1RM = {}, mheStates = {}, userRunProfile, onAdvanceDay, onSkipDay, onNavigateDay, onAddExercise, onRenameExercise, onReorderExercise, onDeleteExercise, onClearPlannedExercises, program = {}, kBase, systemicFatigue = {}, fatigueEnabled, weightSuggestionsEnabled, preferredRestSec = null, onUpdatePreferredRest = null, updateDailyStress, expLevel, programPhase, programFocus, onStartRun, dailyReadiness, onInsertDay, onInsertRestDay, onInsertProgramDay, onRenameDay, fatigueParams, onUpdateFatigueParams, fatiguePools = null, biologicalParams = null, onUpdateBiologicalParams = null, onDevResetBio = null, onSaveAsTemplate, peakDate, peakType, userStats, lastAdvanceDate, lastRestDayXPDate, userBodyweight, userAge, userSex, exerciseLibrary = [], hasSocialConsent, onGrantConsent, onDeclineConsent, friends = [], setFriends = null, friendsStats, setFriendsStats = null, lifetimeStats, pendingFriendRequests = [], onNavigateToCommunity, onReviewFriendRequests, acceptedPubkeys = [], setAcceptedPubkeys = null, pendingOutbound = [], setPendingOutbound = null, editingDateStr = null, onChangeEditingDate = null, onReturnToToday = null, onSaveHistoricalSession = null, onBackdateCurrentSession = null, onSwapProgramDay = null, onInsertRetroactiveProgramDay = null }) {
    const safeProgram = useMemo(() => program || {}, [program]);
    const safeDrafts = useMemo(() => drafts || {}, [drafts]);
    const safeLogs = useMemo(() => (Array.isArray(logs) ? logs : []), [logs]);
    const todayStr = getLocalToday();

    const yesterdayStr = useMemo(() => {
        const d = fromLocalDateStr(todayStr);
        d.setDate(d.getDate() - 1);
        return toLocalDateStr(d);
    }, [todayStr]);

    const isExplicitDateEdit = Boolean(editingDateStr && editingDateStr < todayStr);
    const isEditMode = Boolean(isExplicitDateEdit || (currentDay < trueDay));

    // Resolve the exact logical date for the currently viewed dashboard session
    const sessionDate = useMemo(() => {
        if (editingDateStr && /^\d{4}-\d{2}-\d{2}$/.test(editingDateStr)) {
            return editingDateStr;
        }
        if (currentDay < trueDay) {
            const todayEnd = fromLocalDateStr(todayStr);
            todayEnd.setHours(23, 59, 59, 999);
            return resolveHistoricalDateForDay({
                targetDay: currentDay,
                trueDay,
                logs: safeLogs,
                lastAdvanceDate,
                now: todayEnd.getTime()
            });
        }

        // Present & Future: Project forward fluidly
        const d = fromLocalDateStr(todayStr);
        let offset = currentDay - trueDay;
        if (currentDay > trueDay && lastAdvanceDate === todayStr) {
            offset += 1;
        }
        d.setDate(d.getDate() + offset);
        return toLocalDateStr(d);
    }, [editingDateStr, currentDay, trueDay, safeLogs, lastAdvanceDate, todayStr]);

    // Map currentDay to program cycle robustly
    // Filter out session-specific overrides starting with 's' to get the actual template cycle length
    const cycleLength = Object.keys(safeProgram).filter(k => !k.startsWith('s') && !isNaN(Number(k))).length || 7;
    const scheduleDay = getScheduleDay(currentDay, cycleLength);

    // Date-scoped override ONLY applies in Explicit Calendar-Date Edit Mode (opened from Calendar or Editing Date picker).
    // When browsing historical Program Days via < / >, use that Program Day's own session override / template
    // so a backdated sdate_* override on a single calendar date can never hijack multiple Program Days.
    const effectiveEditDate = isExplicitDateEdit ? editingDateStr : null;
    const dateOverrideData = (effectiveEditDate && (safeProgram[`sdate_${effectiveEditDate}`] || safeProgram[`s_${effectiveEditDate}`])) || null;
    const hasDateOverride = Boolean(dateOverrideData);

    let dayDataRaw;
    if (isExplicitDateEdit) {
        if (dateOverrideData) {
            dayDataRaw = dateOverrideData;
        } else if (currentDay < trueDay) {
            dayDataRaw = safeProgram["s" + currentDay] || safeProgram[String(scheduleDay)];
        } else {
            // Arbitrary past calendar date opened without a matching programDay: start clean instead of pulling Today's live plan
            dayDataRaw = { name: 'Past Session', exercises: [] };
        }
    } else {
        dayDataRaw = safeProgram["s" + currentDay] || safeProgram[String(scheduleDay)];
    }

    // Apply Taper Logic if Peak Date exists
    let daysOut = null;
    if (peakDate && !isEditMode) {
        const diffStats = new Date(peakDate).getTime() - new Date().getTime(); // Calc vs Today
        // Actually we should prob calc vs "Simulated Date"? But Dashboard is "Today". 
        // If user is viewing future days, taper should apply?
        // Typically taper is strictly time-based relative to the EVENT.
        daysOut = Math.ceil(diffStats / (1000 * 60 * 60 * 24));
    }

    const dayData = useMemo(() => (isEditMode ? dayDataRaw : applyTaper(dayDataRaw, daysOut, peakType)), [dayDataRaw, daysOut, peakType, isEditMode]);

    // Effective Fatigue = Accumulated + Daily Readiness Penalty
    const penalty = dailyReadiness?.penalty || 0;
    const effectiveFatigue = {
        ...systemicFatigue,
        cns: Math.max(0, (systemicFatigue.cns || 0) + penalty),
        axial: Math.max(0, (systemicFatigue.axial || 0) + penalty)
    };
    const effectiveFatiguePools = useMemo(
        () => applyReadinessToPools(fatiguePools, dailyReadiness),
        [fatiguePools, dailyReadiness]
    );

    // Harmoniously combine planned workout template exercises with actually tracked session logs.
    // NEVER discard planned or newly added exercises just because an exercise was logged!
    const displayData = useMemo(() => {
        const enhancedDayData = dayData || {};
        const isCurrentOrFutureDay = !isExplicitDateEdit && currentDay >= trueDay;

        // Check if this day is planned as a rest day
        const isTemplateRest = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');

        // Check if there is an explicit session-specific or date-specific override for this day
        const hasSessionOverride = Boolean(hasDateOverride || (!isExplicitDateEdit && safeProgram["s" + currentDay]));

        // 1. Base planned exercises from dayData
        const rawPlanned = (dayData ? (dayData.exercises || dayData.lifts || []) : [])
            .filter(ex => ex && ex.type !== 'rest' && !String(ex.name || ex).toLowerCase().includes('rest'));
        const plannedExercises = rawPlanned.map((ex, idx) => {
            if (typeof ex === 'string') return { name: normalizeExerciseName(ex), sets: 3, id: `plan-${currentDay}-${idx}` };
            return { ...ex, name: normalizeExerciseName(ex.name || ex), id: ex.id || `plan-${currentDay}-${idx}` };
        });

        const getLogExName = (l) => normalizeExerciseName(l.exercise || (l.type === 'run' ? 'Running' : String(l.type || 'Exercise')));

        const dedupeLogsToExercises = (logList, idPrefix) => {
            const out = [];
            const seen = new Set();
            logList.forEach(l => {
                const cleanName = getLogExName(l);
                if (!cleanName || seen.has(cleanName)) return;
                seen.add(cleanName);
                out.push({
                    name: cleanName,
                    sets: Array.isArray(l.sets) ? l.sets.length : 3,
                    superSetId: l.superSetId,
                    id: l.id || `${idPrefix}-${l.timestamp}`
                });
            });
            return out;
        };

        // Explicit Past Calendar Date mode (editingDateStr < todayStr):
        // Match ALL non-meta workout logs on editingDateStr cleanly (even if programDay differs or is null).
        if (isExplicitDateEdit) {
            const dateLogs = safeLogs
                .filter(l => !isWorkoutMetaLog(l) && l.status !== 'pending' && toLocalDateStr(l.timestamp) === editingDateStr)
                .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

            if (dateLogs.length === 0) {
                return {
                    ...enhancedDayData,
                    exercises: plannedExercises
                };
            }

            const hasEditDraft = Object.keys(safeDrafts).some(k => k.startsWith(`edit-${editingDateStr}-`) || k.startsWith(`${currentDay}-`));
            const plannedNames = new Set(plannedExercises.map(ex => normalizeExerciseName(ex.name)));
            const loggedNames = new Set(dateLogs.map(getLogExName));
            const hasMatchingExercises = [...loggedNames].some(name => plannedNames.has(name));

            if (hasDateOverride || hasMatchingExercises || hasEditDraft) {
                const extraLoggedExercises = [];
                const seenExtra = new Set();
                dateLogs.forEach(l => {
                    const cleanName = getLogExName(l);
                    if (cleanName && !plannedNames.has(cleanName) && !seenExtra.has(cleanName)) {
                        seenExtra.add(cleanName);
                        extraLoggedExercises.push({
                            name: cleanName,
                            sets: Array.isArray(l.sets) ? l.sets.length : 3,
                            superSetId: l.superSetId,
                            id: l.id || `extra-${l.timestamp}`
                        });
                    }
                });
                const resolvedName = (enhancedDayData.name && !enhancedDayData.name.toLowerCase().includes('rest'))
                    ? enhancedDayData.name
                    : 'Past Session';
                return {
                    ...enhancedDayData,
                    name: resolvedName,
                    exercises: [...plannedExercises, ...extraLoggedExercises]
                };
            }

            // Date has actual logs on editingDateStr that don't overlap a generic/rest template:
            // Show all logged exercises from that calendar date cleanly.
            const resolvedName = (enhancedDayData.name && !enhancedDayData.name.toLowerCase().includes('rest'))
                ? enhancedDayData.name
                : 'Logged Past Session';
            return {
                ...enhancedDayData,
                name: resolvedName,
                exercises: dedupeLogsToExercises(dateLogs, 'hist')
            };
        }

        // REST DAY INTEGRITY: If the day is a rest day and has no explicit session override with planned exercises,
        // it must NEVER be populated with old workout logs from previous cycles/programs!
        if (isTemplateRest && (!hasSessionOverride || plannedExercises.length === 0)) {
            // Check if there are active session logs created TODAY or in this active session
            const activeSessionExercises = [];
            if (isCurrentOrFutureDay) {
                const seenActive = new Set();
                safeLogs.forEach(l => {
                    if (isWorkoutMetaLog(l)) return;
                    const matchesSession = sessionId && l.sessionId && String(l.sessionId) === String(sessionId);
                    const matchesToday = toLocalDateStr(l.timestamp) === todayStr && (String(l.programDay) === String(currentDay) || String(l.day) === String(currentDay));
                    if (matchesSession || matchesToday) {
                        const cleanName = getLogExName(l);
                        if (cleanName && !seenActive.has(cleanName)) {
                            seenActive.add(cleanName);
                            activeSessionExercises.push({
                                name: cleanName,
                                sets: Array.isArray(l.sets) ? l.sets.length : 3,
                                superSetId: l.superSetId,
                                id: l.id || `active-${l.timestamp}`
                            });
                        }
                    }
                });
            }
            return {
                ...enhancedDayData,
                exercises: activeSessionExercises
            };
        }

        // 2. Find all non-meta logs associated with this session/day
        // CRITICAL FIX: NEVER pull in months-old logs from prior cycles/programs just because they share programDay!
        const rawCandidateLogs = safeLogs.filter(l => {
            if (isWorkoutMetaLog(l)) return false;

            const logDateStr = toLocalDateStr(l.timestamp);
            const matchesDayNum = l.programDay != null
                ? String(l.programDay) === String(currentDay)
                : String(l.day) === String(currentDay);
            const matchesSessionId = sessionId && l.sessionId && String(l.sessionId) === String(sessionId);
            const matchesActiveDate = (sessionDate && logDateStr === sessionDate) || logDateStr === todayStr;

            if (isCurrentOrFutureDay) {
                // On current or future day, strictly require matching day number AND either active session or active date
                return matchesDayNum && (matchesSessionId || matchesActiveDate);
            }

            // On historical days (currentDay < trueDay), strictly require committed log matching day number
            // AND must match sessionDate or belong to recent program window (within 45 days)
            if (l.status === 'pending') return false;
            if (!matchesDayNum) return false;
            if (sessionDate && logDateStr === sessionDate) return true;
            const daysOld = (Date.now() - Number(l.timestamp || 0)) / (1000 * 60 * 60 * 24);
            return daysOld <= 45;
        });

        // For historical days that may have been repeated across multiple training cycles,
        // isolate ONLY the most recent session cluster for that historical day so old cycle exercises don't bleed in.
        let logsForSession = rawCandidateLogs;
        if (!isCurrentOrFutureDay && rawCandidateLogs.length > 1) {
            const latestLog = rawCandidateLogs.reduce((latest, curr) =>
                (curr.timestamp || 0) > (latest.timestamp || 0) ? curr : latest
                , rawCandidateLogs[0]);
            const latestDateStr = toLocalDateStr(latestLog.timestamp);
            const latestSessionId = latestLog.sessionId;

            logsForSession = rawCandidateLogs.filter(l =>
                (latestSessionId && l.sessionId && String(l.sessionId) === String(latestSessionId)) ||
                toLocalDateStr(l.timestamp) === latestDateStr
            );
        }

        if (logsForSession.length === 0) {
            return {
                ...enhancedDayData,
                exercises: plannedExercises
            };
        }

        // Sort logs chronologically
        const sortedLogs = [...logsForSession].sort((a, b) => a.timestamp - b.timestamp);

        // Check if user is actively logging today or has active drafts for this day
        const hasLogToday = sortedLogs.some(l => toLocalDateStr(l.timestamp) === todayStr);
        const hasDraftToday = Object.keys(safeDrafts).some(k => k.startsWith(`${currentDay}-`));
        const isActivelyLogging = isCurrentOrFutureDay || hasLogToday || hasDraftToday || hasSessionOverride;

        // Check overlap between planned exercises and logged exercises
        const plannedNames = new Set(plannedExercises.map(ex => normalizeExerciseName(ex.name)));
        const loggedNames = new Set(sortedLogs.map(getLogExName));
        const hasMatchingExercises = [...loggedNames].some(name => plannedNames.has(name));

        // When actively logging, or when planned exercises match the logs, or when customized via session override:
        // Keep all planned exercises visible (so the lifter can log the remaining exercises and see added exercises),
        // and append any extra logged exercises that were logged in THIS active session.
        if (isActivelyLogging || hasMatchingExercises || isCurrentOrFutureDay) {
            const extraLoggedExercises = [];
            const seenExtra = new Set();
            sortedLogs.forEach(l => {
                const cleanName = getLogExName(l);
                if (cleanName && !plannedNames.has(cleanName) && !seenExtra.has(cleanName)) {
                    seenExtra.add(cleanName);
                    extraLoggedExercises.push({
                        name: cleanName,
                        sets: Array.isArray(l.sets) ? l.sets.length : 3,
                        superSetId: l.superSetId,
                        id: l.id || `extra-${l.timestamp}`
                    });
                }
            });

            return {
                ...enhancedDayData,
                exercises: [...plannedExercises, ...extraLoggedExercises]
            };
        }

        // If this template is a rest day, NEVER fall back to archive workout logs!
        if (isTemplateRest) {
            return {
                ...enhancedDayData,
                exercises: []
            };
        }

        // Archive fallback: Pure historical day from an older cycle that has past logs with zero overlap to modern template
        return {
            ...enhancedDayData,
            exercises: dedupeLogsToExercises(sortedLogs, 'hist')
        };
    }, [isExplicitDateEdit, editingDateStr, currentDay, trueDay, sessionId, sessionDate, safeLogs, dayData, safeProgram, safeDrafts, hasDateOverride, todayStr]);



    const [showEditMenu, setShowEditMenu] = useState(false);
    const [showInsertProgramDayModal, setShowInsertProgramDayModal] = useState(false);
    const [showBackdateModal, setShowBackdateModal] = useState(false);
    const [backdateTargetStr, setBackdateTargetStr] = useState(() => {
        const d = fromLocalDateStr(getLocalToday());
        d.setDate(d.getDate() - 1);
        return toLocalDateStr(d);
    });
    const [isRenaming, setIsRenaming] = useState(false);
    const [renameValue, setRenameValue] = useState("");
    const [xpModalData, setXpModalData] = useState(null);
    const [isFinishing, setIsFinishing] = useState(false);
    const [scoreFlight, setScoreFlight] = useState(null);
    const [scoreImpactEvent, setScoreImpactEvent] = useState(null);

    // --- RENAME MODAL LOGIC ---
    useEffect(() => {
        setRenameValue(displayData ? displayData.name : 'Rest / Custom');
    }, [displayData]);

    const handleStartRename = () => {
        setRenameValue(displayData ? displayData.name : 'Rest / Custom');
        setIsRenaming(true);
        setShowEditMenu(false);
    };

    const handleSaveRename = () => {
        if (onRenameDay) onRenameDay(currentDay, renameValue, true); // Session rename
        setIsRenaming(false);
    };

    const exercises = useMemo(
        () => (displayData ? (displayData.exercises || displayData.lifts || []) : []),
        [displayData]
    );
    const hasLoggedExercises = Boolean(isExplicitDateEdit && safeLogs.some(l => !isWorkoutMetaLog(l) && l.status !== 'pending' && toLocalDateStr(l.timestamp) === editingDateStr));
    const isExplicitRestLogOnDate = safeLogs.some(l =>
        l.type === 'rest' && (
            isExplicitDateEdit
                ? toLocalDateStr(l.timestamp) === sessionDate
                : (l.programDay != null ? String(l.programDay) === String(currentDay) : (String(l.day) === String(currentDay) || toLocalDateStr(l.timestamp) === sessionDate))
        )
    );
    const isBlankFreestylePastDate = Boolean(
        isExplicitDateEdit &&
        exercises.length === 0 &&
        !isExplicitRestLogOnDate &&
        !dayDataRaw?.name?.toLowerCase().includes('rest') &&
        !hasLoggedExercises
    );
    const isRestDay = !isBlankFreestylePastDate && (
        !displayData ||
        !displayData.exercises ||
        displayData.exercises.length === 0 ||
        Boolean(displayData.name?.toLowerCase().includes('rest') && exercises.length === 0)
    );

    const isRestDayAlreadyLogged = isRestDay && (
        isExplicitRestLogOnDate || (currentDay < trueDay && !editingDateStr) || (isEditMode && isExplicitRestLogOnDate)
    );

    const isRestXpBlocked = isRestDay && (
        isEditMode ||
        isRestDayAlreadyLogged ||
        lastRestDayXPDate === todayStr ||
        safeLogs.some(l => l.type === 'rest' && toLocalDateStr(l.timestamp) === todayStr)
    );

    // In Edit Mode, the session MUST ALWAYS remain historical even if logs exist or are added during editing.
    const isHistoricalSession = isEditMode;

    const maxXP = useMemo(() => {
        if (isHistoricalSession) return 0;
        if (isRestDay) {
            return isRestXpBlocked ? 0 : XP_SOURCES.WORKOUT_OS;
        }
        return estimateMaxSessionXP(exercises);
    }, [isHistoricalSession, isRestDay, isRestXpBlocked, exercises]);

    // Consent gate state
    const [showConsentModal, setShowConsentModal] = useState(false);
    const pendingFinishRef = useRef(false);

    const handleSavePastSession = useCallback(() => {
        if (isFinishing) return;
        setIsFinishing(true);
        if (onSaveHistoricalSession) {
            onSaveHistoricalSession({ day: currentDay, dateStr: sessionDate });
        } else if (onReturnToToday) {
            onReturnToToday();
        }
        setTimeout(() => setIsFinishing(false), 400);
    }, [isFinishing, onSaveHistoricalSession, onReturnToToday, currentDay, sessionDate]);

    // The actual finish logic (extracted so consent flow can call it after response)
    const executeFinish = () => {
        if (isEditMode) {
            handleSavePastSession();
            return;
        }
        let sessionLogs = safeLogs.filter(l =>
            (sessionId && String(l.sessionId) === String(sessionId)) ||
            (String(l.programDay) === String(currentDay) && (toLocalDateStr(l.timestamp) === sessionDate || toLocalDateStr(l.timestamp) === todayStr))
        );
        const previousLogs = safeLogs.filter(l =>
            !sessionLogs.includes(l)
        );

        if (isRestDay && sessionLogs.length === 0) {
            if (!isRestXpBlocked && !isHistoricalSession) {
                sessionLogs = [{ type: 'rest', sessionId, timestamp: Date.now() }];
            }
        }

        const xpResult = (isHistoricalSession || (isRestDay && isRestXpBlocked))
            ? { items: [], total: 0 }
            : calculateSessionXP(sessionLogs, previousLogs);

        if (xpResult.items.length > 0 && !isHistoricalSession) {
            // Anchor baseXP to verified userStats.xp (or peakXP) to prevent rank regression,
            // using O(1) fast-path: 1 session cannot physically yield > 2,000 XP.
            const theoreticalMaxBaseXP = previousLogs.length * 2000 + 1000;
            const rawXP = (userStats && typeof userStats.xp === 'number' && userStats.xp > 0)
                ? userStats.xp
                : (userStats?.peakXP || 0);
            const baseXP = (rawXP <= theoreticalMaxBaseXP)
                ? rawXP
                : calculateTotalXP(previousLogs, user1RM);
            const levelBefore = calculateLevel(baseXP);
            const levelAfter = calculateLevel(baseXP + xpResult.total);

            // Compile my stats including the new session
            const committedLogs = safeLogs.map(l => (sessionId && String(l.sessionId) === String(sessionId)) ? { ...l, status: 'committed' } : l);
            const compiledMyStats = compileStats(committedLogs, user1RM, userBodyweight, userStats?.name || 'You', lifetimeStats, safeProgram, currentDay, userStats?.peakXP || 0);

            let rankings = null;
            if (friendsStats && Object.keys(friendsStats).length > 0) {
                const tonnageLboard = buildLeaderboard(compiledMyStats, friendsStats, 'volume', null, null, null, 'month');
                const mileageLboard = buildLeaderboard(compiledMyStats, friendsStats, 'mileage', null, null, 'run', 'month');
                const shameLboard = buildLeaderboard(compiledMyStats, friendsStats, 'shame', null, null, null, 'month');

                const findMe = (lboard) => {
                    const myEntry = lboard.find(e => e.isMe);
                    return myEntry ? { rank: myEntry.rank, total: lboard.length, value: myEntry.value } : null;
                };

                rankings = {
                    tonnage: findMe(tonnageLboard),
                    mileage: findMe(mileageLboard),
                    shame: findMe(shameLboard)
                };
            }

            setXpModalData({ breakdown: xpResult, levelBefore, levelAfter, rankings });
        } else {
            setIsFinishing(true);
            setTimeout(() => {
                setIsFinishing(false);
                if (onAdvanceDay) onAdvanceDay(isHistoricalSession ? 0 : (xpResult?.total || 0));
            }, 500);
        }
    };

    // Handle Finish with consent gate
    const handleFinish = () => {
        if (isEditMode) {
            handleSavePastSession();
            return;
        }
        // If consent has never been asked, show it ONCE before any data could be shared
        if (hasSocialConsent === null) {
            pendingFinishRef.current = true;
            setShowConsentModal(true);
            return;
        }
        executeFinish();
    };

    // After consent is given or declined, proceed with the pending finish
    const handleConsentResponse = (grantFn) => () => {
        grantFn();
        setShowConsentModal(false);
        // Small delay to let state propagate, then proceed
        setTimeout(() => {
            if (pendingFinishRef.current) {
                pendingFinishRef.current = false;
                executeFinish();
            }
        }, 100);
    };

    // Optimization: Pre-calculate logs by exercise/date to avoid O(N*M) lookups in render
    const { logsByExercise, logsByDate } = useMemo(() => {
        const byEx = {};
        const byDate = {};

        safeLogs.forEach(log => {
            if (isWorkoutMetaLog(log)) return;
            const rawEx = log.exercise || (log.type === 'run' ? 'Running' : '');
            if (!rawEx) return;
            const cleanEx = normalizeExerciseName(rawEx);
            // Index by Exercise
            if (!byEx[cleanEx]) byEx[cleanEx] = [];
            byEx[cleanEx].push({ ...log, exercise: cleanEx });

            // Index by actual Date string instead of Program Day to avoid cross-program collisions
            const logDate = toLocalDateStr(log.timestamp);
            const dateKey = `${logDate}-${cleanEx}`;

            if (!byDate[dateKey] || log.timestamp > byDate[dateKey].timestamp) {
                byDate[dateKey] = { ...log, exercise: cleanEx };
            }
        });

        // Sort each exercise array by timestamp descending (newest first)
        Object.keys(byEx).forEach(key => {
            byEx[key].sort((a, b) => b.timestamp - a.timestamp);
        });

        return { logsByExercise: byEx, logsByDate: byDate };
    }, [safeLogs]);

    // Robust session log resolver: strictly isolates active/upcoming sessions from old historical cycles,
    // and matches exact calendar date ONLY in Explicit Calendar-Date Edit Mode.
    const getSessionLog = useCallback((exerciseName) => {
        const cleanName = normalizeExerciseName(exerciseName);
        const isCurrentOrFutureDay = !isExplicitDateEdit && currentDay >= trueDay;

        // Explicit calendar date edit mode: match strictly on editingDateStr
        if (isExplicitDateEdit) {
            const matchesOnDate = safeLogs.filter(l => {
                if (isWorkoutMetaLog(l) || l.status === 'pending') return false;
                const exName = normalizeExerciseName(l.exercise || (l.type === 'run' ? 'Running' : ''));
                return exName === cleanName && toLocalDateStr(l.timestamp) === editingDateStr;
            });
            if (matchesOnDate.length === 0) return null;
            matchesOnDate.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
            const dayPreferred = matchesOnDate.find(l => l.programDay != null ? String(l.programDay) === String(currentDay) : String(l.day) === String(currentDay));
            return dayPreferred || matchesOnDate[0];
        }

        // 1. First priority: match by active sessionId for the current workout
        if (sessionId) {
            const sessionMatch = safeLogs.find(l => {
                if (isWorkoutMetaLog(l)) return false;
                const exName = normalizeExerciseName(l.exercise || (l.type === 'run' ? 'Running' : ''));
                if (exName !== cleanName || String(l.sessionId) !== String(sessionId)) return false;
                const matchesDay = l.programDay != null ? String(l.programDay) === String(currentDay) : String(l.day) === String(currentDay);
                if (isCurrentOrFutureDay) {
                    return matchesDay;
                }
                return (!sessionDate || toLocalDateStr(l.timestamp) === sessionDate) && matchesDay;
            });
            if (sessionMatch) return sessionMatch;
        }

        // 2. Second priority: match by programDay for this session
        const dayMatches = safeLogs.filter(l => {
            if (isWorkoutMetaLog(l)) return false;
            if (!isCurrentOrFutureDay && l.status === 'pending') return false;
            const exName = normalizeExerciseName(l.exercise || (l.type === 'run' ? 'Running' : ''));
            const matchesDay = l.programDay != null ? String(l.programDay) === String(currentDay) : String(l.day) === String(currentDay);
            return exName === cleanName && matchesDay;
        });

        if (dayMatches.length > 0) {
            dayMatches.sort((a, b) => b.timestamp - a.timestamp);
            if (isCurrentOrFutureDay) {
                // On current or future day, ONLY match if it's from current sessionId or logged today / active sessionDate
                const todayMatch = dayMatches.find(l =>
                    (sessionId && l.sessionId && String(l.sessionId) === String(sessionId)) ||
                    (sessionDate && toLocalDateStr(l.timestamp) === sessionDate) ||
                    toLocalDateStr(l.timestamp) === todayStr
                );
                return todayMatch || null;
            } else {
                // On historical day, verify the log belongs to the most recent session date for this day (or sessionDate)
                if (sessionDate) {
                    const exactDateMatch = dayMatches.find(l => toLocalDateStr(l.timestamp) === sessionDate);
                    if (exactDateMatch) return exactDateMatch;
                }
                const allDayLogs = safeLogs.filter(l =>
                    (l.programDay != null ? String(l.programDay) === String(currentDay) : String(l.day) === String(currentDay)) &&
                    !isWorkoutMetaLog(l) && l.status !== 'pending'
                );
                if (allDayLogs.length > 0) {
                    const latestDayTimestamp = Math.max(...allDayLogs.map(l => l.timestamp || 0));
                    const latestDayDateStr = toLocalDateStr(latestDayTimestamp);
                    const recentCycleMatch = dayMatches.find(l => toLocalDateStr(l.timestamp) === latestDayDateStr);
                    if (recentCycleMatch) return recentCycleMatch;
                    return null;
                }
                return dayMatches[0];
            }
        }

        // 3. Fallback: match legacy logs without programDay on sessionDate, NEVER pulling logs
        // owned by another programDay or standalone retroactive calendar inserts (retro_*).
        if (!isCurrentOrFutureDay && sessionDate && logsByDate[`${sessionDate}-${cleanName}`]) {
            const candidate = logsByDate[`${sessionDate}-${cleanName}`];
            const isStandaloneRetro = Boolean(candidate.isRetroactiveEdit || String(candidate.sessionId || '').startsWith('retro_'));
            if (candidate.programDay == null && candidate.day == null && !isStandaloneRetro) {
                return candidate;
            }
        }

        return null;
    }, [isExplicitDateEdit, editingDateStr, safeLogs, sessionId, currentDay, trueDay, sessionDate, logsByDate, todayStr]);

    const handleCommitLogWrapped = useCallback((key, logData) => {
        if (!onCommitLog) return;
        if (!isEditMode) {
            onCommitLog(key, logData);
            return;
        }
        const effectiveDateStr = sessionDate || editingDateStr;
        const enriched = {
            ...logData,
            targetDateStr: effectiveDateStr,
            isRetroactiveEdit: true,
        };
        if (typeof enriched.programDay === 'string' && enriched.programDay.startsWith('edit-')) {
            if (currentDay < trueDay) {
                enriched.programDay = currentDay;
            } else if (enriched.id) {
                delete enriched.programDay;
            } else {
                enriched.programDay = null;
            }
        } else if (isExplicitDateEdit && currentDay >= trueDay && String(enriched.programDay) === String(currentDay)) {
            if (enriched.id) {
                delete enriched.programDay;
            } else {
                enriched.programDay = null;
            }
        }
        if (!enriched.timestamp || (effectiveDateStr && toLocalDateStr(enriched.timestamp) !== effectiveDateStr)) {
            const d = fromLocalDateStr(effectiveDateStr);
            d.setHours(12, 0, 0, 0);
            enriched.timestamp = d.getTime();
        }
        onCommitLog(key, enriched);
    }, [onCommitLog, isEditMode, isExplicitDateEdit, sessionDate, editingDateStr, currentDay, trueDay]);

    const sessionLogsMap = useMemo(() => {
        const map = {};
        const exs = displayData ? (displayData.exercises || displayData.lifts || []) : [];
        exs.forEach(ex => {
            const exName = typeof ex === 'string' ? ex : (ex.name || '');
            const cleanName = normalizeExerciseName(exName);
            const log = getSessionLog(cleanName);
            if (log) {
                map[cleanName] = log;
                map[`${currentDay}-${cleanName}`] = log;
                map[`${sessionDate}-${cleanName}`] = log;
                if (editingDateStr) {
                    map[`edit-${editingDateStr}-${cleanName}`] = log;
                }
            }
        });
        return map;
    }, [displayData, getSessionLog, currentDay, sessionDate, editingDateStr]);

    const editSessionCardPools = useMemo(() => {
        if (!isEditMode || !fatigueEnabled || !sessionDate) return {};
        const exList = (displayData ? (displayData.exercises || displayData.lifts || []) : [])
            .filter(ex => ex && ex.type !== 'rest' && !String(ex.name || ex).toLowerCase().includes('rest'));
        if (exList.length === 0) return {};

        const preDateLogs = safeLogs.filter(l =>
            l && !isWorkoutMetaLog(l) && l.status !== 'pending' && l.timestamp && toLocalDateStr(l.timestamp) < sessionDate
        );
        const sessionStartDate = fromLocalDateStr(sessionDate);
        sessionStartDate.setHours(12, 0, 0, 0);
        const sessionNoonTs = sessionStartDate.getTime();
        const bw = Math.max(35, Number(userBodyweight) || 75);
        const preRes = replayBiologicalPools({
            logs: preDateLogs,
            biologicalParams,
            userRunProfile,
            fatigueEnabled: true,
            now: sessionNoonTs,
            windowDays: 14,
            user1RM,
            experienceLevel: expLevel || 'int',
            bodyweight: bw,
            kBase: Number(kBase) || 36
        });

        let runningPools = createPoolState(preRes.fatiguePools);
        runningPools.sessionWorkLoad = 0;
        const bioParams = createBiologicalParams(preRes.biologicalParams || biologicalParams);
        const map = {};

        for (let idx = 0; idx < exList.length; idx++) {
            const liftItem = exList[idx];
            const liftName = normalizeExerciseName(typeof liftItem === 'string' ? liftItem : (liftItem?.name || ''));
            map[idx] = createPoolState(runningPools);
            if (!liftName) continue;

            const liftKey = getLiftKey(liftName) || liftName.toLowerCase();
            const k = getExerciseDefaultK(liftName, Number(kBase) || 36);
            const meta = getExerciseMetadata(liftName);
            const cat = String(meta?.category || '').toLowerCase();
            const log = getSessionLog(liftName);
            const cardDraftKey = isExplicitDateEdit ? `edit-${editingDateStr}-${liftName}` : `${currentDay}-${liftName}`;
            const draftVal = safeDrafts[cardDraftKey];
            const draftSets = Array.isArray(draftVal) ? draftVal : (draftVal?.sets || []);

            const rawSets = Array.isArray(log?.sets) && log.sets.length > 0 ? log.sets : draftSets;
            const activeSets = rawSets.filter(s =>
                s && !s.isAutoSuggested && (Number(s.weight) > 0 || Number(s.reps) > 0 || Number(s.duration) > 0)
            );
            if (activeSets.length === 0) continue;

            if (runningPools.sessionWorkLoad > 0) {
                runningPools = advancePools(runningPools, 240, bioParams, { enduranceProfile: userRunProfile });
            }

            const logType = String(log?.type || liftItem?.type || '').toLowerCase();
            const isEndurance = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance', 'cardio'].includes(logType) || cat === 'endurance';
            if (isEndurance) {
                const dur = Number(log?.duration) || activeSets.reduce((acc, s) => acc + (Number(s.duration ?? s.reps) || 0), 0);
                if (dur > 0) {
                    const rpe = Number(log?.rpe ?? activeSets[0]?.rpe) || 5;
                    const effRpe = Math.min(10, Math.max(4, rpe <= 5 ? 3.5 + rpe * 1.2 : rpe));
                    runningPools = depletePoolsFromSet(
                        runningPools,
                        { duration: dur, reps: dur, rpe: effRpe, type: logType || 'run' },
                        100,
                        liftName,
                        bioParams,
                        { liftKey, experienceLevel: expLevel || 'int', type: 'endurance', sportType: logType || 'run', bodyweight: bw }
                    );
                }
                continue;
            }

            const isIso = logType === 'isometric' || cat === 'isometric';
            const isBw = logType === 'bodyweight' || cat === 'bodyweight';
            let oneRM = Number(log?.preSessionBase1RM) || Number(user1RM?.[liftKey]) || 0;
            if (!(oneRM > 0)) {
                for (const st of activeSets) {
                    const w = Number(st.weight) || 0;
                    const r = Number(st.reps) || 0;
                    if (w > 0 && r > 0 && r <= 20) {
                        const est = calculateE1RM(w, r, Number(st.rpe) || 8, k);
                        if (est > oneRM) oneRM = est;
                    }
                }
            }
            if (!(oneRM > 0)) oneRM = isBw ? bw : 100;

            for (let sIdx = 0; sIdx < activeSets.length; sIdx++) {
                const s = activeSets[sIdx];
                if (sIdx > 0) {
                    const prev = activeSets[sIdx - 1];
                    const restInfo = resolveEffectiveRest(
                        { ...s, reps: prev?.reps ?? s.reps, rpe: prev?.rpe ?? s.rpe, restTime: prev?.restTime ?? s.restTime },
                        liftName,
                        { isFirstSet: false, meta }
                    );
                    if (restInfo.restSec > 0) {
                        runningPools = advancePools(runningPools, restInfo.restSec, bioParams, { enduranceProfile: userRunProfile });
                    }
                }
                if (isIso) {
                    const holdSec = Number(s.duration ?? s.reps) || 30;
                    runningPools = depletePoolsFromSet(
                        runningPools,
                        { ...s, weight: Number(s.weight) || 0, reps: holdSec, duration: holdSec, rpe: Number(s.rpe) || 7, setType: 'isometric' },
                        oneRM,
                        liftName,
                        bioParams,
                        { liftKey, experienceLevel: expLevel || 'int', k, type: 'isometric', bodyweight: bw, meta }
                    );
                } else {
                    const preDiscount = computePoolDiscount(runningPools, liftName, bioParams, { liftKey, meta }).discount;
                    runningPools = depletePoolsFromSet(
                        runningPools,
                        isBw ? { ...s, setType: s.setType || s.type || 'bodyweight' } : s,
                        oneRM,
                        liftName,
                        bioParams,
                        { liftKey, experienceLevel: expLevel || 'int', preSetDiscount: preDiscount, k, type: 'strength', bodyweight: bw, meta }
                    );
                }
            }
        }
        return map;
    }, [isEditMode, isExplicitDateEdit, fatigueEnabled, sessionDate, displayData, safeLogs, safeDrafts, biologicalParams, userRunProfile, user1RM, expLevel, userBodyweight, kBase, editingDateStr, currentDay, getSessionLog]);

    return (
        <>
            <div className="space-y-6 animate-fade-in relative">
                {/* Historical Edit Mode Banner */}
                {isEditMode && (
                    <div className="bg-gradient-to-r from-amber-950/85 via-indigo-950/75 to-slate-900 border-2 border-amber-500/50 rounded-2xl p-4 shadow-xl shadow-amber-950/30 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/40 text-amber-300 text-[10px] font-black uppercase tracking-widest">
                                    <Icons.Calendar size={12} />
                                    PAST SESSION EDIT MODE
                                </span>
                                {currentDay != null && currentDay < trueDay && (
                                    <span className="px-2 py-0.5 rounded-full bg-indigo-500/20 border border-indigo-400/30 text-indigo-200 text-[10px] font-bold uppercase tracking-wider">
                                        Day {currentDay}
                                    </span>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => {
                                    if (onReturnToToday) {
                                        onReturnToToday();
                                    } else if (onNavigateDay && typeof trueDay === 'number' && typeof currentDay === 'number') {
                                        onNavigateDay(trueDay - currentDay);
                                    }
                                }}
                                className="px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-extrabold flex items-center gap-1.5 shadow-md shadow-indigo-900/40 transition-colors cursor-pointer"
                            >
                                Return to Today (Day {trueDay})
                                <Icons.Forward size={14} />
                            </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-amber-500/20">
                            <div className="flex items-center gap-2">
                                <label className="text-[11px] font-bold text-amber-200/80 uppercase tracking-wider">
                                    Editing Date:
                                </label>
                                <input
                                    type="date"
                                    max={todayStr}
                                    value={sessionDate || ''}
                                    onChange={(e) => {
                                        const val = e.target.value;
                                        if (val && onChangeEditingDate) onChangeEditingDate(val);
                                    }}
                                    className="bg-slate-950/90 border border-amber-500/40 rounded-lg px-2.5 py-1 text-xs font-mono text-amber-200 focus:outline-none focus:border-amber-400"
                                />
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowInsertProgramDayModal(true)}
                                className="px-3 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer"
                            >
                                <Icons.Plus size={13} />
                                Load Program Day...
                            </button>
                        </div>
                    </div>
                )}

                {/* Home Screen Friend Request Notification */}
                {pendingFriendRequests && pendingFriendRequests.length > 0 && (
                    <div
                        onClick={onReviewFriendRequests || onNavigateToCommunity}
                        className="cursor-pointer bg-gradient-to-r from-blue-950/80 via-indigo-950/70 to-slate-900 border border-blue-500/40 hover:border-blue-400 p-3.5 rounded-2xl flex items-center justify-between shadow-lg shadow-blue-950/50 transition-all active:scale-[0.99] group"
                    >
                        <div className="flex items-center gap-3">
                            <div className="w-10 h-10 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-lg shrink-0 animate-pulse">
                                📬
                            </div>
                            <div>
                                <div className="text-xs font-black text-white flex items-center gap-2">
                                    <span>Friend Request{pendingFriendRequests.length > 1 ? 's' : ''} Received!</span>
                                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-rose-600 text-white font-bold">
                                        {pendingFriendRequests.length} New
                                    </span>
                                </div>
                                <div className="text-[11px] text-blue-200/80 mt-0.5">
                                    {pendingFriendRequests.length === 1
                                        ? `${pendingFriendRequests[0].name || pendingFriendRequests[0].sender_name || 'A lifter'} sent you a friend request.`
                                        : `${pendingFriendRequests.length} lifters want to connect with you.`}
                                    <span className="text-blue-400 font-semibold ml-1 underline group-hover:text-blue-300">Tap to review &rarr;</span>
                                </div>
                            </div>
                        </div>
                        <Icons.ChevronRight size={18} className="text-blue-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
                    </div>
                )}

                {/* Header / Navigation */}
                <div className="mb-8 pt-2 relative">
                    <div className="flex justify-between items-end border-b border-slate-800 pb-4">
                        <div>
                            <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-1">current phase: {programPhase}</p>
                            <div className="flex items-center gap-2" onClick={() => setShowEditMenu(!showEditMenu)}>
                                <h1 className="text-4xl font-black tracking-tighter text-white cursor-pointer hover:text-blue-500 transition-colors">
                                    {isRenaming ? (
                                        <input
                                            autoFocus
                                            className="bg-transparent border-b border-blue-500 text-white outline-none w-full"
                                            value={renameValue}
                                            onChange={(e) => setRenameValue(e.target.value)}
                                            onBlur={handleSaveRename}
                                            onKeyDown={(e) => e.key === 'Enter' && handleSaveRename()}
                                        />
                                    ) : (
                                        (() => {
                                            if (isBlankFreestylePastDate) return 'Past Session';
                                            const isRest = !displayData || !displayData.exercises || displayData.exercises.length === 0 || (displayData.name?.toLowerCase().includes('rest') && exercises.length === 0);
                                            return isRest ? 'Rest / Action' :
                                                displayData ? displayData.name : 'Rest / Custom';
                                        })()
                                    )}
                                </h1>
                                {!isRenaming ? <Icons.Edit size={16} className="text-slate-700" /> : null}
                            </div>
                            {!isEditMode && (
                                <div className="mt-2">
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setBackdateTargetStr(yesterdayStr);
                                            setShowBackdateModal(true);
                                        }}
                                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-900 hover:bg-slate-800 border border-slate-800 hover:border-amber-500/40 text-[11px] font-semibold text-slate-400 hover:text-amber-300 transition-colors cursor-pointer"
                                    >
                                        <Icons.Clock size={12} />
                                        <span>Logged Late? Backdate Session...</span>
                                    </button>
                                </div>
                            )}
                        </div>
                        <div className="text-right">
                            <div className="flex gap-2 justify-end mb-1">
                                <button onClick={() => onNavigateDay && onNavigateDay(-1)} className="text-slate-500 hover:text-white"><Icons.Back size={16} /></button>
                                <button onClick={() => onNavigateDay && onNavigateDay(1)} className="text-slate-500 hover:text-white"><Icons.Forward size={16} /></button>
                            </div>
                            <div className="text-3xl font-bold text-white leading-none">
                                {isEditMode && currentDay >= trueDay ? 'Past Log' : `Day ${currentDay}`}
                            </div>
                            <div className="text-[10px] font-mono text-blue-400 uppercase tracking-wider mt-1">
                                {(() => {
                                    const parts = (sessionDate || '').split('-');
                                    if (parts.length === 3) {
                                        const d = new Date(parts[0], parts[1] - 1, parts[2]);
                                        return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
                                    }
                                    return sessionDate;
                                })()}
                            </div>
                            <div className="text-[10px] font-mono text-slate-600 uppercase mt-0.5">{programFocus}</div>
                        </div>
                    </div>

                    {/* Edit Menu Dropdown */}
                    {showEditMenu && (
                        <div className="absolute top-20 left-0 mt-2 w-64 bg-slate-900 border border-slate-800 shadow-xl z-50 rounded-xl overflow-hidden">
                            <button onClick={handleStartRename} className="w-full text-left px-4 py-3 text-sm text-slate-300 hover:bg-slate-800 hover:text-white border-b border-slate-800 font-mono uppercase tracking-wide">
                                Rename Session
                            </button>
                            <button onClick={() => { const fn = onInsertRestDay || onInsertDay; if (fn) fn(currentDay); setShowEditMenu(false); }} className="w-full text-left px-4 py-3 text-sm text-slate-300 hover:bg-slate-800 hover:text-white border-b border-slate-800 font-mono uppercase tracking-wide">
                                Insert Rest Day
                            </button>
                            <button onClick={() => { setShowInsertProgramDayModal(true); setShowEditMenu(false); }} className="w-full text-left px-4 py-3 text-sm text-blue-400 hover:bg-slate-800 hover:text-blue-300 border-b border-slate-800 font-mono uppercase tracking-wide flex items-center justify-between">
                                <span>Insert Day from Program</span>
                                <Icons.Forward size={14} />
                            </button>
                            {!isEditMode && (
                                <button
                                    onClick={() => {
                                        setBackdateTargetStr(yesterdayStr);
                                        setShowBackdateModal(true);
                                        setShowEditMenu(false);
                                    }}
                                    className="w-full text-left px-4 py-3 text-sm text-amber-400 hover:bg-amber-500/10 hover:text-amber-300 border-b border-slate-800 font-mono uppercase tracking-wide flex items-center gap-2"
                                >
                                    <Icons.Clock size={14} />
                                    <span>Logged Late? Backdate Session...</span>
                                </button>
                            )}
                            <button onClick={() => { if (onClearPlannedExercises) onClearPlannedExercises(currentDay); setShowEditMenu(false); }} className="w-full text-left px-4 py-3 text-sm text-red-400 hover:bg-red-500/10 hover:text-red-300 font-mono uppercase tracking-wide flex items-center gap-2">
                                <Icons.Trash size={14} />
                                Clear Planned Exercises
                            </button>
                        </div>
                    )}

                    {/* Insert Program Day Modal */}
                    {showInsertProgramDayModal && (
                        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
                            <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4 max-h-[85vh] flex flex-col">
                                <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                                    <div>
                                        <h3 className="font-bold text-lg text-white">
                                            {isEditMode ? 'Load Program Day' : 'Insert Day from Regime'}
                                        </h3>
                                        <p className="text-xs text-slate-400 mt-0.5">
                                            {isEditMode
                                                ? `Select a program template to load onto ${sessionDate}:`
                                                : `Swap Day ${currentDay} with a regime day so nothing is lost, or replace Today only:`}
                                        </p>
                                    </div>
                                    <button
                                        onClick={() => setShowInsertProgramDayModal(false)}
                                        className="text-slate-500 hover:text-white p-1 rounded-lg transition-colors"
                                    >
                                        <Icons.Close size={20} />
                                    </button>
                                </div>

                                <div className="space-y-2.5 overflow-y-auto flex-1 pr-1 hide-scrollbar">
                                    {(() => {
                                        const templateKeys = Object.keys(safeProgram)
                                            .filter(k => !k.startsWith('s') && !isNaN(Number(k)))
                                            .sort((a, b) => Number(a) - Number(b));

                                        if (templateKeys.length === 0) {
                                            return <p className="text-slate-500 text-sm italic py-4 text-center">No program days available.</p>;
                                        }

                                        return templateKeys.map(k => {
                                            const pDay = safeProgram[k] || {};
                                            const exs = (pDay.exercises || pDay.lifts || []);
                                            const isRest = !exs.length || pDay.name?.toLowerCase().includes('rest');

                                            if (isEditMode) {
                                                return (
                                                    <button
                                                        key={k}
                                                        onClick={() => {
                                                            if (onInsertRetroactiveProgramDay) {
                                                                onInsertRetroactiveProgramDay(currentDay, sessionDate, k);
                                                            } else if (onInsertProgramDay) {
                                                                onInsertProgramDay(currentDay, k);
                                                            }
                                                            setShowInsertProgramDayModal(false);
                                                        }}
                                                        className="w-full text-left p-4 rounded-xl bg-slate-950/60 hover:bg-amber-500/10 border border-slate-800/80 hover:border-amber-500/50 transition-all group"
                                                    >
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="text-xs font-mono font-bold text-amber-400 uppercase tracking-wider">Day {k}</span>
                                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isRest ? 'bg-slate-800 text-slate-400' : 'bg-amber-500/20 text-amber-300'}`}>
                                                                {isRest ? 'Rest' : `${exs.length} Exercises`}
                                                            </span>
                                                        </div>
                                                        <div className="font-bold text-sm text-white group-hover:text-amber-300 transition-colors">
                                                            {pDay.name || `Day ${k}`}
                                                        </div>
                                                        {!isRest && (
                                                            <div className="text-xs text-slate-500 line-clamp-1 mt-1">
                                                                {exs.map(e => (typeof e === 'string' ? e : e.name)).join(' • ')}
                                                            </div>
                                                        )}
                                                    </button>
                                                );
                                            }

                                            return (
                                                <div
                                                    key={k}
                                                    className="w-full text-left p-4 rounded-xl bg-slate-950/60 border border-slate-800/80 space-y-3"
                                                >
                                                    <div>
                                                        <div className="flex items-center justify-between mb-1">
                                                            <span className="text-xs font-mono font-bold text-blue-400 uppercase tracking-wider">Day {k}</span>
                                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isRest ? 'bg-slate-800 text-slate-400' : 'bg-blue-500/20 text-blue-300'}`}>
                                                                {isRest ? 'Rest' : `${exs.length} Exercises`}
                                                            </span>
                                                        </div>
                                                        <div className="font-bold text-sm text-white">
                                                            {pDay.name || `Day ${k}`}
                                                        </div>
                                                        {!isRest && (
                                                            <div className="text-xs text-slate-500 line-clamp-1 mt-1">
                                                                {exs.map(e => (typeof e === 'string' ? e : e.name)).join(' • ')}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex flex-col sm:flex-row gap-2 pt-1">
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (onSwapProgramDay) {
                                                                    onSwapProgramDay(currentDay, k);
                                                                } else if (onInsertProgramDay) {
                                                                    onInsertProgramDay(currentDay, k);
                                                                }
                                                                setShowInsertProgramDayModal(false);
                                                            }}
                                                            className="flex-1 px-3 py-2 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 text-blue-200 text-xs font-bold transition-colors cursor-pointer"
                                                        >
                                                            Swap with Day {k} (Recommended)
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                if (onInsertProgramDay) onInsertProgramDay(currentDay, k);
                                                                setShowInsertProgramDayModal(false);
                                                            }}
                                                            className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-slate-700 text-slate-300 text-xs font-semibold transition-colors cursor-pointer"
                                                        >
                                                            Replace Today Only
                                                        </button>
                                                    </div>
                                                </div>
                                            );
                                        });
                                    })()}
                                </div>

                                <div className="pt-2 border-t border-slate-800 flex justify-end">
                                    <button
                                        onClick={() => setShowInsertProgramDayModal(false)}
                                        className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white transition-colors"
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Backdate Current Session Modal */}
                    {showBackdateModal && !isEditMode && (() => {
                        const isValidBackdate = Boolean(backdateTargetStr && backdateTargetStr < todayStr);
                        const dateLabel = formatBackdateLabel(backdateTargetStr);
                        return (
                            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
                                <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-2xl p-6 shadow-2xl space-y-4">
                                    <div className="flex items-center justify-between pb-3 border-b border-slate-800">
                                        <div>
                                            <h3 className="font-bold text-lg text-white">Backdate Today&apos;s Session</h3>
                                            <p className="text-xs text-slate-400 mt-0.5">
                                                Move Day {currentDay}&apos;s logged &amp; drafted sets onto the actual date you trained.
                                            </p>
                                        </div>
                                        <button
                                            onClick={() => setShowBackdateModal(false)}
                                            className="text-slate-500 hover:text-white p-1 rounded-lg transition-colors"
                                        >
                                            <Icons.Close size={20} />
                                        </button>
                                    </div>

                                    <div className="space-y-2">
                                        <label className="block text-xs font-bold uppercase tracking-wider text-slate-400">
                                            Actual Workout Date
                                        </label>
                                        <input
                                            type="date"
                                            max={yesterdayStr}
                                            value={backdateTargetStr}
                                            onChange={(e) => setBackdateTargetStr(e.target.value)}
                                            className="w-full bg-slate-950 border border-slate-700 focus:border-amber-500 rounded-xl px-3 py-2.5 text-sm font-mono text-white outline-none"
                                        />
                                        {!isValidBackdate && (
                                            <p className="text-xs text-amber-400">
                                                Please select a past date strictly before today ({todayStr}).
                                            </p>
                                        )}
                                    </div>

                                    <div className="pt-2 border-t border-slate-800 flex items-center justify-end gap-2">
                                        <button
                                            type="button"
                                            onClick={() => setShowBackdateModal(false)}
                                            className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white transition-colors"
                                        >
                                            Cancel
                                        </button>
                                        <button
                                            type="button"
                                            disabled={!isValidBackdate}
                                            onClick={() => {
                                                if (isValidBackdate && onBackdateCurrentSession) {
                                                    onBackdateCurrentSession(backdateTargetStr);
                                                }
                                                setShowBackdateModal(false);
                                            }}
                                            className="px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-extrabold transition-colors cursor-pointer"
                                        >
                                            Move &amp; Finish on {dateLabel}
                                        </button>
                                    </div>
                                </div>
                            </div>
                        );
                    })()}
                </div>

                {/* Pre-Training Rival Card */}
                {hasSocialConsent && (
                    <RivalCard
                        myStats={userStats}
                        friends={friends}
                        setFriends={setFriends}
                        friendsStats={friendsStats}
                        setFriendsStats={setFriendsStats}
                        program={safeProgram}
                        currentDay={currentDay}
                        allowMinimize={true}
                        scoreImpactEvent={scoreImpactEvent}
                        isFlightPending={!!scoreFlight}
                        acceptedPubkeys={acceptedPubkeys}
                        setAcceptedPubkeys={setAcceptedPubkeys}
                        pendingOutbound={pendingOutbound}
                        setPendingOutbound={setPendingOutbound}
                    />
                )}

                {/* Blank Past Date Card (freestyle calendar edit with no exercises yet) */}
                {isBlankFreestylePastDate && (
                    <div className="p-6 rounded-2xl bg-gradient-to-br from-indigo-950/40 via-slate-900 to-slate-900 border border-indigo-500/25 shadow-xl space-y-3 animate-fade-in text-center">
                        <div className="text-3xl">🗓️</div>
                        <h3 className="font-bold text-white text-base">
                            No Workout Logged on {formatBackdateLabel(sessionDate)}
                        </h3>
                        <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                            Load a template day from your program or add exercises below to backfill this date.
                        </p>
                        <button
                            type="button"
                            onClick={() => setShowInsertProgramDayModal(true)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600/20 hover:bg-amber-600/30 border border-amber-500/40 text-amber-200 text-xs font-bold transition-colors cursor-pointer"
                        >
                            <Icons.Plus size={14} />
                            Load Program Day...
                        </button>
                    </div>
                )}

                {/* Recovery Day Card */}
                {isRestDay && (
                    <div className="p-6 rounded-2xl bg-gradient-to-br from-emerald-950/40 via-slate-900 to-slate-900 border border-emerald-500/20 shadow-xl space-y-3 animate-fade-in text-center">
                        <div className="text-3xl">🌿</div>
                        <h3 className="font-bold text-white text-base">
                            {isRestDayAlreadyLogged ? "Recovery Day Logged" : "Active Rest & Recovery"}
                        </h3>
                        <p className="text-xs text-slate-300 max-w-sm mx-auto leading-relaxed">
                            {isRestDayAlreadyLogged
                                ? "You have already completed recovery for this session. Muscle fibers are synthesizing and CNS fatigue is dissipating."
                                : "No lifting scheduled today. Hydrate, eat adequate protein, and allow your central nervous system to recharge for your next session."}
                        </p>
                        {isRestDayAlreadyLogged && (
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold">
                                <Icons.Check size={14} />
                                <span>Rest Complete ✓</span>
                            </div>
                        )}
                    </div>
                )}

                {/* Exercise List */}
                {(!isRestDay || (exercises && exercises.length > 0)) && (
                    <div className="space-y-4">
                        {(() => {
                            const elements = [];
                            const filteredExercises = (displayData ? (displayData.exercises || displayData.lifts || []) : [])
                                .filter(ex => ex && ex.type !== 'rest' && !String(ex.name || ex).toLowerCase().includes('rest'));

                            let i = 0;
                            while (i < filteredExercises.length) {
                                const lift = filteredExercises[i];
                                const isSuperset = lift.superSetId;

                                if (isSuperset) {
                                    // Find all in this superset
                                    const group = [lift];
                                    let j = i + 1;
                                    while (j < filteredExercises.length && filteredExercises[j].superSetId === lift.superSetId) {
                                        group.push(filteredExercises[j]);
                                        j++;
                                    }

                                    // Check if logged in CURRENT session
                                    const isCompleted = group.every(ex => {
                                        return getSessionLog(ex.name) != null;
                                    });

                                    // Render Superset Card
                                    elements.push(
                                        <SupersetCard
                                            key={`ss-${isExplicitDateEdit ? editingDateStr : currentDay}-${lift.superSetId}-${i}`}
                                            dayId={isExplicitDateEdit && currentDay >= trueDay ? `edit-${editingDateStr}` : currentDay}
                                            sessionId={sessionId}
                                            sessionDate={sessionDate}
                                            exerciseLibrary={exerciseLibrary}
                                            exercises={group}
                                            supersetId={lift.superSetId}
                                            onCommitLog={handleCommitLogWrapped}
                                            user1RM={user1RM}
                                            kBase={kBase}
                                            systemicFatigue={effectiveFatigue}
                                            fatiguePools={isEditMode ? (editSessionCardPools[i] || effectiveFatiguePools) : effectiveFatiguePools}
                                            biologicalParams={biologicalParams}
                                            onUpdateBiologicalParams={onUpdateBiologicalParams}
                                            fatigueEnabled={fatigueEnabled}
                                            preferredRestSec={preferredRestSec}
                                            onUpdatePreferredRest={onUpdatePreferredRest}
                                            isCompleted={isCompleted}
                                            pastLogs={{ ...logsByDate, ...sessionLogsMap }}
                                            drafts={safeDrafts}
                                            onUpdateDraft={onUpdateDraft}
                                            updateDailyStress={isEditMode ? null : updateDailyStress}
                                            expLevel={expLevel}
                                            mheStates={mheStates} userAge={userAge}
                                            userSex={userSex}
                                            bodyweight={userBodyweight}
                                            logsByExercise={logsByExercise}
                                            onExerciseScoreEarned={hasSocialConsent && !isEditMode ? setScoreFlight : null}
                                        />
                                    );

                                    i = j; // Skip processed items
                                } else {
                                    // Render Single Card
                                    const liftName = normalizeExerciseName(lift.name || lift);
                                    const exerciseHistory = logsByExercise[liftName] || EMPTY_EXERCISE_LOGS;
                                    const pastLog = getSessionLog(liftName);
                                    const lastSession = exerciseHistory.find(l =>
                                        l.id !== pastLog?.id &&
                                        (!sessionId || String(l.sessionId) !== String(sessionId)) &&
                                        (!isEditMode || !sessionDate || toLocalDateStr(l.timestamp) < sessionDate)
                                    ) || null;
                                    const isCompleted = !!pastLog;
                                    const isPastDay = isEditMode;
                                    const cardDraftKey = isExplicitDateEdit ? `edit-${editingDateStr}-${liftName}` : `${currentDay}-${liftName}`;

                                    elements.push(
                                        <ExerciseCard
                                            key={`${isExplicitDateEdit ? editingDateStr : currentDay}-${lift.id || liftName}`}
                                            dayId={currentDay}
                                            sessionId={sessionId}
                                            exerciseLibrary={exerciseLibrary}
                                            index={i}
                                            totalItems={filteredExercises.length}
                                            lift={lift}
                                            lastSession={lastSession}
                                            pastLog={pastLog}
                                            isPastDay={isPastDay}
                                            isSession={true}
                                            draftKey={cardDraftKey}
                                            draftSets={safeDrafts[cardDraftKey]}
                                            onUpdateDraft={onUpdateDraft}
                                            onCommitLog={handleCommitLogWrapped}
                                            onRename={onRenameExercise}
                                            onReorder={onReorderExercise}
                                            onDelete={onDeleteExercise}
                                            user1RM={user1RM}
                                            userRunProfile={userRunProfile}
                                            isCompleted={isCompleted}
                                            logs={exerciseHistory}
                                            kBase={kBase}
                                            systemicFatigue={effectiveFatigue}
                                            fatigueEnabled={fatigueEnabled}
                                            updateDailyStress={isEditMode ? null : updateDailyStress}
                                            expLevel={expLevel}
                                            sessionDate={sessionDate}
                                            fatigueParams={fatigueParams}
                                            fatiguePools={isEditMode ? (editSessionCardPools[i] || effectiveFatiguePools) : effectiveFatiguePools}
                                            biologicalParams={biologicalParams}
                                            onUpdateBiologicalParams={onUpdateBiologicalParams}
                                            onUpdateFatigueParams={onUpdateFatigueParams}
                                            bodyweight={userBodyweight}
                                            onStartRun={onStartRun}
                                            mheStates={mheStates}
                                            userAge={userAge}
                                            userSex={userSex}
                                            weightSuggestionsEnabled={weightSuggestionsEnabled}
                                            preferredRestSec={preferredRestSec}
                                            onUpdatePreferredRest={onUpdatePreferredRest}
                                            onExerciseScoreEarned={hasSocialConsent && !isEditMode ? setScoreFlight : null}
                                        />
                                    );
                                    i++;
                                }
                            }
                            return elements;
                        })()}
                    </div>
                )}

                {/* Add Exercise Button */}
                <button onClick={() => onAddExercise && onAddExercise(currentDay, true)} className="w-full py-3 rounded-xl border border-dashed border-slate-700 text-slate-500 hover:text-white hover:border-slate-500 transition-colors flex items-center justify-center gap-2 text-sm font-semibold cursor-pointer">
                    <Icons.Plus size={16} /> Add Exercise
                </button>

                {/* Action Buttons */}
                <div className="pt-8 border-t border-slate-800 flex gap-4">
                    {isEditMode ? (
                        <button
                            type="button"
                            onClick={handleSavePastSession}
                            disabled={isFinishing}
                            className={`flex-[2] ${isFinishing ? 'bg-emerald-600 border-emerald-500 shadow-emerald-900/40' : 'bg-gradient-to-r from-amber-600 to-indigo-600 hover:from-amber-500 hover:to-indigo-500 border-amber-400/30 shadow-amber-950/30'} text-white shadow-lg border py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-300 cursor-pointer`}
                        >
                            {isFinishing ? (
                                <>
                                    <Icons.Check size={20} className="animate-bounce" /> Saved!
                                </>
                            ) : (
                                <>
                                    <Icons.Save size={18} />
                                    SAVE PAST SESSION &amp; RECALCULATE
                                </>
                            )}
                        </button>
                    ) : (
                        <button
                            onClick={handleFinish}
                            disabled={isFinishing}
                            className={`flex-[2] ${isFinishing ? 'bg-green-600 border-green-500 shadow-green-900/40' : 'bg-blue-600 hover:bg-blue-500 border-blue-500/20 shadow-blue-900/20'} text-white shadow-lg border py-4 rounded-xl font-bold flex items-center justify-center gap-2 transition-all duration-300`}
                        >
                            {isFinishing ? (
                                <>
                                    <Icons.Check size={20} className="animate-bounce" /> Saved!
                                </>
                            ) : (
                                <>
                                    {isRestDay && isRestDayAlreadyLogged ? 'Advance to Next Day' : 'Finish & Next Day'} <Icons.Forward />
                                </>
                            )}
                        </button>
                    )}
                </div>

                {/* Max XP Preview */}
                {isHistoricalSession ? (
                    <div className="text-center mt-3">
                        <span className="text-[10px] text-amber-400/80 font-bold uppercase tracking-wider">
                            📜 Historical Session ({sessionDate})
                        </span>
                    </div>
                ) : maxXP > 0 ? (
                    <div className="text-center mt-3">
                        <span className="text-[10px] text-slate-600 font-bold uppercase tracking-wider">
                            ⚡ Up to ~{maxXP} XP this session
                        </span>
                    </div>
                ) : isRestDay && isRestXpBlocked ? (
                    <div className="text-center mt-3">
                        <span className="text-[10px] text-slate-500 font-bold uppercase tracking-wider">
                            🌿 Rest Day Logged (0 XP)
                        </span>
                    </div>
                ) : null}

                {import.meta.env.DEV && BiologicalDebugPanel && (
                    <div className="mt-6 mb-24">
                        <React.Suspense fallback={null}>
                            <BiologicalDebugPanel
                                fatiguePools={fatiguePools}
                                biologicalParams={biologicalParams}
                                systemicFatigue={systemicFatigue}
                                fatigueEnabled={fatigueEnabled}
                                onDevResetBio={onDevResetBio}
                            />
                        </React.Suspense>
                    </div>
                )}
            </div>

            {/* 60fps Score Trajectory Flight Portal */}
            {hasSocialConsent && (
                <ScoreFlightPortal
                    flightData={scoreFlight}
                    onFlightComplete={(score) => {
                        setScoreImpactEvent({ score, timestamp: Date.now() });
                        setScoreFlight(null);
                    }}
                />
            )}

            {/* Data Sharing Consent Modal — shown once before first workout save */}
            {showConsentModal && (
                <SocialConsentModal
                    onGrant={handleConsentResponse(onGrantConsent)}
                    onDecline={handleConsentResponse(onDeclineConsent)}
                />
            )}

            {/* XP Reward Modal */}
            {
                !isEditMode && xpModalData && (
                    <XPRewardModal
                        xpBreakdown={xpModalData.breakdown}
                        levelBefore={xpModalData.levelBefore}
                        levelAfter={xpModalData.levelAfter}
                        rankings={xpModalData.rankings}
                        onContinue={() => {
                            const earnedXP = xpModalData?.breakdown?.total || 0;
                            setXpModalData(null);
                            if (!isEditMode && onAdvanceDay) onAdvanceDay(earnedXP);
                        }}
                    />
                )
            }

        </>
    );
}

