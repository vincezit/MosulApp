import { toLocalDateStr, fromLocalDateStr, getScheduleDay } from './helpers.js';
import { calculateSessionXP } from './XPUtils.js';
import { calculateTotalXP } from './gamification.js';

const IGNORED_LOG_TYPES = new Set(['skip', 'raid_boss_victory', 'jury_duty', 'versus_battle_win']);

function parseLocalDateParts(dateStr) {
    if (typeof dateStr !== 'string') return null;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const probe = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (probe.getFullYear() !== year || probe.getMonth() !== month - 1 || probe.getDate() !== day) {
        return null;
    }
    return { year, month, day };
}

function diffCalendarDays(fromDateStr, toDateStr) {
    const p1 = parseLocalDateParts(fromDateStr);
    const p2 = parseLocalDateParts(toDateStr);
    if (!p1 || !p2) return 0;
    return Math.round((Date.UTC(p2.year, p2.month - 1, p2.day) - Date.UTC(p1.year, p1.month - 1, p1.day)) / 86400000);
}

function addLocalCalendarDays(dateStr, deltaDays) {
    const d = fromLocalDateStr(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return toLocalDateStr(d);
}

function getLocalNoonTimestamp(dateStr) {
    const p = parseLocalDateParts(dateStr);
    if (!p) return null;
    return new Date(p.year, p.month - 1, p.day, 12, 0, 0, 0).getTime();
}

function resolveEffectiveLastAdvanceDate({ lastAdvanceDate, logs, liveTrueDay, todayDateStr, now }) {
    if (parseLocalDateParts(lastAdvanceDate)) {
        return lastAdvanceDate.trim();
    }
    if (liveTrueDay > 1 && Array.isArray(logs) && logs.length > 0) {
        let maxPriorTs = 0;
        for (const l of logs) {
            if (!l || IGNORED_LOG_TYPES.has(l.type) || l.isRetroactiveEdit) continue;
            const logProgDay = l.programDay != null ? Number(l.programDay) : (l.day != null ? Number(l.day) : null);
            if (logProgDay === null || !Number.isFinite(logProgDay) || logProgDay >= liveTrueDay) continue;
            const ts = Number(l.timestamp);
            if (!Number.isFinite(ts) || ts <= 0) continue;
            const daysOld = (now - ts) / 86400000;
            if (daysOld <= 45 && toLocalDateStr(ts) <= todayDateStr && ts > maxPriorTs) {
                maxPriorTs = ts;
            }
        }
        if (maxPriorTs > 0) {
            return toLocalDateStr(maxPriorTs);
        }
    }
    return null;
}

function isActiveSessionLog(l, { currentProgDay, liveTrueDay, sessionId, effectiveLastAdvanceDate, now }) {
    if (!l || IGNORED_LOG_TYPES.has(l.type)) return false;

    // Retroactive edits / historical calendar insertions NEVER trigger live auto-advance
    if (l.isRetroactiveEdit) return false;

    // Logs belonging to an earlier program day (< trueDay) NEVER auto-advance live trueDay
    if (l.programDay != null && Number(l.programDay) < liveTrueDay) return false;
    if (l.day != null && Number(l.day) < liveTrueDay) return false;

    const matchesDay = String(l.programDay) === String(currentProgDay) || String(l.day) === String(currentProgDay);
    if (!matchesDay) return false;

    const ts = Number(l.timestamp);
    if (!Number.isFinite(ts) || ts <= 0) return false;

    if (l.sessionId && (String(l.sessionId).startsWith('retro') || String(l.sessionId).startsWith('hist'))) {
        return false;
    }

    // Session ID isolation: if sessionId is provided and log has sessionId, must match or share prefix
    if (sessionId && l.sessionId) {
        const s1 = String(sessionId);
        const s2 = String(l.sessionId);
        if (s1 !== s2 && !s2.startsWith(s1) && !s1.startsWith(s2)) {
            return false;
        }
    }

    const logDateStr = toLocalDateStr(ts);
    // If lastAdvanceDate is known (or inferred from prior days), logs for currentDay MUST be on or after it
    if (effectiveLastAdvanceDate) {
        if (logDateStr < effectiveLastAdvanceDate) return false;
    } else {
        // Guard: logs older than 7 days cannot be part of an active uncommitted session today
        const daysOld = (now - ts) / (1000 * 60 * 60 * 24);
        if (daysOld > 7) return false;
    }

    return true;
}

/**
 * Checks whether the current workout session is inactive and should be automatically committed & advanced.
 * 
 * Rules:
 * 1. Only active live days can be auto-advanced (currentDay >= trueDay). Historical day views are immune.
 * 2. An untouched workout day (0 completed sets, 0 endurance distance/duration, 0 active drafts) is NEVER auto-advanced.
 * 3. Thresholds:
 *    - Across midnight / new calendar day (today > activityDate): Requires >= 3.5 hours of inactivity.
 *      (Strictly protects lifters training across midnight from having their day advanced mid-workout).
 *    - Same calendar day: Requires >= 5.0 hours of inactivity.
 *      (Covers late-night lifters who finished after midnight and wake up 5+ hours later on the same calendar day,
 *       or morning lifters opening the app in the evening).
 */
export function shouldAutoAdvanceDay({
    currentDay,
    trueDay = currentDay,
    logs = [],
    drafts = {},
    program = {},
    lastAdvanceDate = null,
    sessionId = null,
    now = Date.now()
}) {
    if (!currentDay || Number(currentDay) < 1) {
        return { shouldAdvance: false, reason: 'invalid_current_day' };
    }

    const currentProgDay = Number(currentDay);
    const liveTrueDay = Number(trueDay) || currentProgDay;

    // Historical guard: viewing past historical days should never trigger auto-advance
    if (currentProgDay < liveTrueDay) {
        return { shouldAdvance: false, reason: 'historical_day' };
    }

    const cycleLength = Object.keys(program || {}).filter(k => !String(k).startsWith('s') && !isNaN(Number(k))).length || 7;
    const scheduleDay = getScheduleDay(currentProgDay, cycleLength);
    const dayData = program?.["s" + currentProgDay] || program?.[String(scheduleDay)];
    const isRestDay = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');

    const todayDateStr = toLocalDateStr(now);
    const effectiveLastAdvanceDate = resolveEffectiveLastAdvanceDate({
        lastAdvanceDate,
        logs,
        liveTrueDay,
        todayDateStr,
        now
    });

    // 1. Check for logged activity on currentDay strictly for the CURRENT session / cycle
    const dayLogs = (Array.isArray(logs) ? logs : []).filter(l =>
        isActiveSessionLog(l, { currentProgDay, liveTrueDay, sessionId, effectiveLastAdvanceDate, now })
    );

    const hasCompletedWorkoutLogs = dayLogs.some(l =>
        (Array.isArray(l.sets) && l.sets.some(s => Number(s.weight) > 0 || Number(s.reps) > 0)) ||
        Number(l.distance) > 0 || Number(l.duration) > 0
    );

    const hasRestLog = dayLogs.some(l => l.type === 'rest');

    // 2. Check for uncommitted draft sets on currentDay
    const prefix = `${currentProgDay}-`;
    let hasDraftActivity = false;
    const draftTimestamps = [];

    if (drafts && typeof drafts === 'object') {
        for (const [key, draftVal] of Object.entries(drafts)) {
            if (!key.startsWith(prefix)) continue;
            if (draftVal?._isRetroactiveEdit) continue;
            const sets = Array.isArray(draftVal) ? draftVal : (draftVal?.sets || []);
            const hasSets = sets.some(s => Number(s.weight) > 0 || Number(s.reps) > 0);
            if (hasSets) {
                hasDraftActivity = true;
            }
            if (draftVal?._timerStart) draftTimestamps.push(Number(draftVal._timerStart));
            if (draftVal?._lastModified) draftTimestamps.push(Number(draftVal._lastModified));
        }
    }

    const hasWorkoutActivity = hasCompletedWorkoutLogs || hasDraftActivity;

    // Rule 2: Untouched workout day: NEVER auto-advance!
    if (!isRestDay && !hasWorkoutActivity) {
        return { shouldAdvance: false, reason: 'untouched_workout_day' };
    }

    // Determine latest activity timestamp
    const logTimestamps = dayLogs.map(l => Number(l.timestamp)).filter(t => !isNaN(t) && t > 0);
    const allTimestamps = [...logTimestamps, ...draftTimestamps];

    let latestActivityTs;
    if (allTimestamps.length > 0) {
        latestActivityTs = Math.max(...allTimestamps);
    } else if (hasDraftActivity) {
        // User entered draft sets. If lastAdvanceDate is prior to today, the draft was created on a prior day
        if (lastAdvanceDate && todayDateStr > lastAdvanceDate) {
            latestActivityTs = new Date(lastAdvanceDate + 'T20:00:00').getTime();
        } else {
            latestActivityTs = now;
        }
    } else if (isRestDay && hasRestLog) {
        latestActivityTs = dayLogs.find(l => l.type === 'rest')?.timestamp || now;
    } else if (isRestDay && parseLocalDateParts(lastAdvanceDate)) {
        // Scheduled rest day with prior advance date:
        // A scheduled rest day belongs to the calendar day AFTER lastAdvanceDate.
        // Example: Day 1 finished Monday (lastAdvanceDate = Monday). Day 2 (Rest Day) is Tuesday.
        // On Tuesday, the lifter is resting! It must NEVER auto-advance while the rest day is in progress.
        // It can ONLY auto-advance when Tuesday has elapsed (i.e. Wednesday or later).
        const diffDays = diffCalendarDays(lastAdvanceDate, todayDateStr);
        if (diffDays <= 1) {
            return { shouldAdvance: false, reason: 'rest_day_in_progress' };
        }
        const scheduledRestDateStr = addLocalCalendarDays(lastAdvanceDate, 1);
        latestActivityTs = getLocalNoonTimestamp(scheduledRestDateStr); // noon of the scheduled rest day
    } else {
        return { shouldAdvance: false, reason: 'no_activity_timestamp' };
    }

    const hoursSinceActivity = (now - latestActivityTs) / (1000 * 60 * 60);
    if (hoursSinceActivity < 0) {
        return { shouldAdvance: false, reason: 'clock_skew', hoursSinceActivity };
    }

    const activityDateStr = toLocalDateStr(latestActivityTs);
    const isDifferentCalendarDay = todayDateStr > activityDateStr;

    // Dual-threshold inactivity test
    const isInactive = (isDifferentCalendarDay && hoursSinceActivity >= 3.5) || (hoursSinceActivity >= 5.0);

    if (!isInactive) {
        return {
            shouldAdvance: false,
            reason: 'session_active_or_too_soon',
            hoursSinceActivity,
            isDifferentCalendarDay,
            latestActivityTs
        };
    }

    return {
        shouldAdvance: true,
        currentDay: currentProgDay,
        nextDay: currentProgDay + 1,
        latestActivityTs,
        activityDateStr,
        todayDateStr,
        hoursSinceActivity,
        isDifferentCalendarDay,
        isRestDay,
        hasCompletedWorkoutLogs,
        hasDraftActivity
    };
}

/**
 * Converts uncommitted drafts for currentDay that have entered sets into committed logs.
 */
export function convertDraftsToLogs(currentDay, drafts = {}, existingLogs = [], defaultTs = Date.now(), sessionId = null) {
    const newLogs = [];
    if (!drafts || typeof drafts !== 'object') return newLogs;

    const prefix = `${currentDay}-`;
    for (const [key, draftVal] of Object.entries(drafts)) {
        if (!key.startsWith(prefix)) continue;
        if (draftVal?._isRetroactiveEdit) continue;
        const exerciseName = key.slice(prefix.length).trim();
        if (!exerciseName) continue;

        // Skip if this exercise already has a committed log for this day
        const alreadyLogged = existingLogs.some(l =>
            (String(l.programDay) === String(currentDay) || String(l.day) === String(currentDay)) &&
            (l.exercise || '').trim().toLowerCase() === exerciseName.toLowerCase() &&
            l.type !== 'skip' && l.type !== 'rest'
        );
        if (alreadyLogged) continue;

        const candidateSets = Array.isArray(draftVal) ? draftVal : (draftVal?.sets || []);
        const validSets = candidateSets.filter(s =>
            s && !s.isAutoSuggested && (Number(s.weight) > 0 || Number(s.reps) > 0)
        ).map(s => ({
            weight: Number(s.weight) || 0,
            reps: Number(s.reps) || 0,
            rpe: Number(s.rpe) || 8,
            type: s.type || 'normal',
            restTime: Number(s.restTime) || 0
        }));

        if (validSets.length > 0) {
            newLogs.push({
                id: `log_autocommit_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
                exercise: exerciseName,
                programDay: currentDay,
                day: currentDay,
                timestamp: defaultTs,
                sessionId: sessionId || defaultTs,
                status: 'committed',
                sets: validSets,
                type: 'strength'
            });
        }
    }
    return newLogs;
}

/**
 * Pure state calculation for auto-advancing an abandoned completed day.
 */
export function executeAutoAdvance({
    currentDay,
    trueDay = currentDay,
    logs = [],
    drafts = {},
    program = {},
    lastAdvanceDate = null,
    sessionId = null,
    peakXP = 0,
    userStats = {},
    now = Date.now()
}) {
    const check = shouldAutoAdvanceDay({
        currentDay,
        trueDay,
        logs,
        drafts,
        program,
        lastAdvanceDate,
        sessionId,
        now
    });

    if (!check.shouldAdvance) {
        return { advanced: false, reason: check.reason };
    }

    const currentProgDay = Number(currentDay);
    const liveTrueDay = Number(trueDay) || currentProgDay;
    const effectiveTs = check.latestActivityTs || now;
    const activityDateStr = check.activityDateStr || toLocalDateStr(effectiveTs);
    const todayDateStr = check.todayDateStr || toLocalDateStr(now);
    const effectiveLastAdvanceDate = resolveEffectiveLastAdvanceDate({
        lastAdvanceDate,
        logs,
        liveTrueDay,
        todayDateStr,
        now
    });

    const isActiveForSession = (l) => isActiveSessionLog(l, {
        currentProgDay,
        liveTrueDay,
        sessionId,
        effectiveLastAdvanceDate,
        now
    });

    // 1. Commit any pending logs belonging to the active currentDay session
    const activeDayLogs = [];
    const updatedLogs = (Array.isArray(logs) ? logs : []).map(l => {
        if (isActiveForSession(l)) {
            const committed = l.status === 'pending' ? { ...l, status: 'committed' } : l;
            activeDayLogs.push(committed);
            return committed;
        }
        return l;
    });

    // 2. Convert any uncommitted draft sets for currentDay (checked against active session logs only)
    const newConvertedLogs = convertDraftsToLogs(currentDay, drafts, activeDayLogs, effectiveTs, sessionId);

    // 3. Collect all logs for this session to compute XP
    const sessionLogs = [
        ...activeDayLogs,
        ...newConvertedLogs
    ];

    const sessionLogSet = new Set(sessionLogs);
    const sessionIdSet = new Set(sessionLogs.map(l => l.id).filter(Boolean));
    const previousLogs = updatedLogs.filter(l => !sessionLogSet.has(l) && !(l.id && sessionIdSet.has(l.id)));
    const xpResult = calculateSessionXP(sessionLogs, previousLogs);
    const earnedXP = xpResult?.total || 0;
    const rawPrevXP = Math.max(userStats?.xp || 0, peakXP || 0);
    const theoreticalMaxPrevXP = previousLogs.length * 2000 + 1000;
    const sanitizedPrevXP = (rawPrevXP <= theoreticalMaxPrevXP)
        ? rawPrevXP
        : calculateTotalXP(previousLogs, userStats?.user1RM || {});
    const nextPeakXP = sanitizedPrevXP + earnedXP;

    // 4. Clean drafts for currentDay
    const cleanedDrafts = { ...drafts };
    const prefix = `${currentDay}-`;
    Object.keys(cleanedDrafts).forEach(k => {
        if (k.startsWith(prefix)) delete cleanedDrafts[k];
    });

    // 5. Initial advance to next day
    let nextCurrentDay = currentDay + 1;
    let nextTrueDay = Math.max(Number(trueDay) || 1, nextCurrentDay);

    // 6. Check for missed calendar days between activityDateStr and todayDateStr
    // Flexible schedule: backfill rest logs ONLY for scheduled rest days that elapsed
    const cycleLength = Object.keys(program || {}).filter(k => !String(k).startsWith('s') && !isNaN(Number(k))).length || 7;
    const backfilledRestLogs = [];
    let lastRestDateStr = null;

    const rawDiffDays = Math.max(0, diffCalendarDays(activityDateStr, todayDateStr));
    const diffDays = Math.min(rawDiffDays, cycleLength);
    if (diffDays > 1) {
        for (let i = 1; i < diffDays; i++) {
            const missedDateStr = addLocalCalendarDays(activityDateStr, i);
            if (missedDateStr >= todayDateStr) break;

            const schedDay = getScheduleDay(nextCurrentDay, cycleLength);
            const dayData = program?.["s" + nextCurrentDay] || program?.[String(schedDay)];
            const isRest = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');

            if (isRest) {
                const hasWorkoutOnMissed = updatedLogs.some(l => {
                    if (!l || IGNORED_LOG_TYPES.has(l.type) || l.type === 'rest') return false;
                    const ts = Number(l.timestamp);
                    return Number.isFinite(ts) && ts > 0 && toLocalDateStr(ts) === missedDateStr;
                });
                if (hasWorkoutOnMissed) break;

                const hasRestOnMissed = updatedLogs.some(l => {
                    if (!l || l.type !== 'rest') return false;
                    const ts = Number(l.timestamp);
                    return Number.isFinite(ts) && ts > 0 && toLocalDateStr(ts) === missedDateStr;
                });
                if (!hasRestOnMissed) {
                    const restNoonTs = getLocalNoonTimestamp(missedDateStr);
                    const restLog = {
                        id: `rest-${missedDateStr}-${now}_${i}`,
                        type: 'rest',
                        timestamp: restNoonTs,
                        day: nextCurrentDay,
                        programDay: nextCurrentDay,
                        sessionId: `${restNoonTs}`,
                        status: 'committed'
                    };
                    backfilledRestLogs.push(restLog);
                }
                lastRestDateStr = missedDateStr;
                nextCurrentDay += 1;
                nextTrueDay = Math.max(nextTrueDay, nextCurrentDay);
            } else {
                // Next day is a workout day. Since the user didn't do it, stop advancing!
                break;
            }
        }
    }

    const allNewLogs = [...newConvertedLogs, ...backfilledRestLogs];
    const finalLogs = [...updatedLogs, ...allNewLogs];
    const newSessionId = now;
    const newLastAdvanceDate = lastRestDateStr || activityDateStr;
    const fatigueDecayDays = Math.max(1, diffDays);

    return {
        advanced: true,
        previousDay: currentDay,
        nextCurrentDay,
        nextTrueDay,
        earnedXP,
        nextPeakXP,
        cleanedDrafts,
        newConvertedLogs,
        backfilledRestLogs,
        allNewLogs,
        finalLogs,
        newSessionId,
        newLastAdvanceDate,
        fatigueDecayDays,
        hoursSinceActivity: check.hoursSinceActivity
    };
}
