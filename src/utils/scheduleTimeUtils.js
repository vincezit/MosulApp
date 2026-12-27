import { toLocalDateStr, fromLocalDateStr, getScheduleDay, normalizeProgram } from './helpers.js';
import { calculateSessionXP } from './XPUtils.js';
import { calculateTotalXP } from './gamification.js';
import { convertDraftsToLogs } from './sessionAutoAdvance.js';

const META_LOG_TYPES = new Set(['skip', 'raid_boss_victory', 'jury_duty', 'versus_battle_win']);
const DATE_STR_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function parseLocalDateParts(dateStr) {
    if (typeof dateStr !== 'string') return null;
    const match = DATE_STR_RE.exec(dateStr.trim());
    if (!match) return null;
    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const probe = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (
        probe.getFullYear() !== year ||
        probe.getMonth() !== month - 1 ||
        probe.getDate() !== day
    ) {
        return null;
    }
    return { year, month, day };
}

function getLocalNoonTimestamp(dateStr) {
    const parts = parseLocalDateParts(dateStr);
    if (!parts) return null;
    return new Date(parts.year, parts.month - 1, parts.day, 12, 0, 0, 0).getTime();
}

function diffCalendarDays(fromDateStr, toDateStr) {
    const p1 = parseLocalDateParts(fromDateStr);
    const p2 = parseLocalDateParts(toDateStr);
    if (!p1 || !p2) return 0;
    const utc1 = Date.UTC(p1.year, p1.month - 1, p1.day);
    const utc2 = Date.UTC(p2.year, p2.month - 1, p2.day);
    return Math.round((utc2 - utc1) / 86400000);
}

function addLocalCalendarDays(dateStr, deltaDays) {
    const d = fromLocalDateStr(dateStr);
    d.setDate(d.getDate() + deltaDays);
    return toLocalDateStr(d);
}

function getTemplateCycleLength(program) {
    const numKeys = Object.keys(program || {}).filter(k => !String(k).startsWith('s') && !isNaN(Number(k)));
    return numKeys.length || 7;
}

function isScheduledRestDay(dayData) {
    return !dayData || !Array.isArray(dayData.exercises) || dayData.exercises.length === 0 || Boolean(dayData.name?.toLowerCase().includes('rest'));
}

/**
 * Resolves a deterministic local timestamp on `targetDateStr` (YYYY-MM-DD).
 * Preserves existing session timestamp on that date when present, returns `now`
 * for today when no log exists on today, and stamps past dates at local noon.
 */
export function resolveTargetSessionTimestamp(targetDateStr, existingSessionLogs = [], now = Date.now()) {
    const safeNow = Number.isFinite(Number(now)) && Number(now) > 0 ? Number(now) : Date.now();
    const cleanDateStr = typeof targetDateStr === 'string' ? targetDateStr.trim() : '';
    if (!parseLocalDateParts(cleanDateStr)) {
        return safeNow;
    }

    const matchingTimestamps = (Array.isArray(existingSessionLogs) ? existingSessionLogs : [])
        .filter(l => l && !META_LOG_TYPES.has(l.type))
        .map(l => Number(l.timestamp))
        .filter(ts => Number.isFinite(ts) && ts > 0 && toLocalDateStr(ts) === cleanDateStr);

    if (matchingTimestamps.length > 0) {
        return Math.max(...matchingTimestamps);
    }

    const todayStr = toLocalDateStr(safeNow);
    if (cleanDateStr === todayStr) {
        return safeNow;
    }

    return getLocalNoonTimestamp(cleanDateStr);
}

/**
 * Resolves the YYYY-MM-DD local date string for `targetDay < trueDay`
 * from recent logs (within 45 days) or backward projection from `lastAdvanceDate` / today.
 */
export function resolveHistoricalDateForDay({
    targetDay,
    trueDay,
    logs = [],
    lastAdvanceDate = null,
    now = Date.now()
} = {}) {
    const safeNow = Number.isFinite(Number(now)) && Number(now) > 0 ? Number(now) : Date.now();
    const todayStr = toLocalDateStr(safeNow);
    const tDay = Number(targetDay);
    const trDay = Number(trueDay);

    if (!Number.isFinite(tDay) || !Number.isFinite(trDay)) {
        return todayStr;
    }

    if (tDay >= trDay) {
        let offset = tDay - trDay;
        if (tDay > trDay && lastAdvanceDate === todayStr) {
            offset += 1;
        }
        return addLocalCalendarDays(todayStr, offset);
    }

    const getLogProgDay = (l) => {
        if (l.programDay != null && l.programDay !== '') {
            const n = Number(l.programDay);
            return Number.isFinite(n) ? n : null;
        }
        if (l.day != null && l.day !== '') {
            const n = Number(l.day);
            return Number.isFinite(n) ? n : null;
        }
        return null;
    };

    const recentCommittedLogs = (Array.isArray(logs) ? logs : []).filter(l => {
        if (!l || META_LOG_TYPES.has(l.type) || l.status === 'pending') return false;
        const ts = Number(l.timestamp);
        if (!Number.isFinite(ts) || ts <= 0) return false;
        const daysOld = (safeNow - ts) / 86400000;
        return daysOld <= 45 && toLocalDateStr(ts) <= todayStr;
    });

    const pastLogs = recentCommittedLogs.filter(l => getLogProgDay(l) === tDay);

    if (pastLogs.length > 0) {
        const workoutLogs = pastLogs.filter(l => l.type !== 'rest');
        const preferred = workoutLogs.length > 0 ? workoutLogs : pastLogs;
        preferred.sort((a, b) => Number(b.timestamp) - Number(a.timestamp));
        return toLocalDateStr(Number(preferred[0].timestamp));
    }

    // No committed logs directly matching `tDay`: anchor backward projection to the nearest
    // logged historical programDay above `tDay` (tDay < dNum < trDay) so rest/gap days don't
    // collide onto dates already owned by another programDay.
    const upperDayMap = new Map();
    for (const l of recentCommittedLogs) {
        const dNum = getLogProgDay(l);
        if (dNum == null || dNum <= tDay || dNum >= trDay) continue;
        const isWorkout = l.type !== 'rest';
        const ts = Number(l.timestamp);
        const prev = upperDayMap.get(dNum);
        if (
            !prev ||
            (isWorkout && !prev.isWorkout) ||
            (isWorkout === prev.isWorkout && ts > prev.ts)
        ) {
            upperDayMap.set(dNum, { ts, dateStr: toLocalDateStr(ts), isWorkout });
        }
    }

    if (upperDayMap.size > 0) {
        let nearestUpperDay = Infinity;
        for (const dNum of upperDayMap.keys()) {
            if (dNum < nearestUpperDay) nearestUpperDay = dNum;
        }
        const anchor = upperDayMap.get(nearestUpperDay);
        if (anchor) {
            return addLocalCalendarDays(anchor.dateStr, tDay - nearestUpperDay);
        }
    }

    if (parseLocalDateParts(lastAdvanceDate)) {
        const cleanLastAdv = lastAdvanceDate.trim();
        const effectiveBase = cleanLastAdv <= todayStr ? cleanLastAdv : todayStr;
        const stepsBack = Math.max(0, (trDay - 1) - tDay);
        return addLocalCalendarDays(effectiveBase, -stepsBack);
    }

    const stepsBack = Math.max(1, trDay - tDay);
    return addLocalCalendarDays(todayStr, -stepsBack);
}

/**
 * Resolves the target programDay slot in the current (or upcoming) cycle for a template key.
 */
export function resolveCycleSlotForTemplate(currentDay, templateDayKey, program = {}) {
    const cur = Number(currentDay);
    const tpl = Number(String(templateDayKey ?? '').replace(/^s/i, ''));
    if (!Number.isInteger(cur) || cur < 1 || !Number.isInteger(tpl) || tpl < 1) {
        return tpl;
    }
    const cycleLength = getTemplateCycleLength(program);
    if (tpl > cycleLength) {
        return tpl;
    }
    const cycleBase = Math.floor((cur - 1) / cycleLength) * cycleLength;
    let slot = cycleBase + tpl;
    if (cur > cycleLength && slot < cur) {
        slot += cycleLength;
    }
    return slot;
}

/**
 * Swaps workouts between `dayA` and `dayB` via session overrides (`s<dayA>`, `s<dayB>`)
 * without mutating numeric template keys, materializing missing overrides from template.
 */
export function swapCycleDays({ program = {}, dayA, dayB } = {}) {
    const sourceProg = program && typeof program === 'object' ? program : {};
    const nextProg = {};
    for (const [k, v] of Object.entries(sourceProg)) {
        nextProg[k] = v && typeof v === 'object'
            ? JSON.parse(JSON.stringify(v))
            : v;
    }

    const a = Number(String(dayA ?? '').replace(/^s/i, ''));
    const b = Number(String(dayB ?? '').replace(/^s/i, ''));
    if (!Number.isInteger(a) || !Number.isInteger(b) || a < 1 || b < 1 || a === b) {
        return normalizeProgram(nextProg);
    }

    const cycleLength = getTemplateCycleLength(nextProg);
    const schedA = getScheduleDay(a, cycleLength);
    const schedB = getScheduleDay(b, cycleLength);

    const rawA = nextProg[`s${a}`] || nextProg[String(schedA)] || { name: `Day ${schedA}`, exercises: [] };
    const rawB = nextProg[`s${b}`] || nextProg[String(schedB)] || { name: `Day ${schedB}`, exercises: [] };

    const materializeDay = (src, targetDayNum, fallbackDayNum) => {
        const cloned = JSON.parse(JSON.stringify(src || {}));
        const rawExercises = Array.isArray(cloned.exercises)
            ? cloned.exercises
            : (Array.isArray(cloned.lifts) ? cloned.lifts : []);
        const exercises = rawExercises.map((ex, idx) => {
            if (typeof ex === 'string') {
                return { name: ex, id: `s${targetDayNum}-swap-${idx}` };
            }
            return {
                ...ex,
                id: ex?.id || `s${targetDayNum}-swap-${idx}`
            };
        });
        delete cloned.lifts;
        return {
            ...cloned,
            name: cloned.name || `Day ${fallbackDayNum}`,
            exercises
        };
    };

    nextProg[`s${a}`] = materializeDay(rawB, a, schedB);
    nextProg[`s${b}`] = materializeDay(rawA, b, schedA);

    return normalizeProgram(nextProg);
}

/**
 * Commits and advances a live/uncompleted session retroactively onto `targetDateStr` (<= today),
 * converting drafts, committing active/pending logs, backfilling intermediate rest days,
 * and returning the updated state payload.
 */
export function prepareBackdatedSessionCommit({
    currentDay,
    trueDay = currentDay,
    targetDateStr,
    logs = [],
    drafts = {},
    program = {},
    sessionId = null,
    userStats = {},
    peakXP = 0,
    user1RM = {},
    now = Date.now()
} = {}) {
    const safeNow = Number.isFinite(Number(now)) && Number(now) > 0 ? Number(now) : Date.now();
    const todayStr = toLocalDateStr(safeNow);
    const currentProgDay = Number(currentDay);

    if (!Number.isFinite(currentProgDay) || currentProgDay < 1) {
        return { committed: false, advanced: false, reason: 'invalid_current_day' };
    }

    const cleanTargetDateStr = typeof targetDateStr === 'string' ? targetDateStr.trim() : '';
    if (!parseLocalDateParts(cleanTargetDateStr)) {
        return { committed: false, advanced: false, reason: 'invalid_target_date' };
    }

    if (cleanTargetDateStr > todayStr) {
        return { committed: false, advanced: false, reason: 'future_date_not_allowed' };
    }

    const safeLogs = Array.isArray(logs) ? logs : [];
    const safeProgram = program && typeof program === 'object' ? program : {};
    const targetDateExistingLogs = safeLogs.filter(l => {
        if (!l || META_LOG_TYPES.has(l.type)) return false;
        const ts = Number(l.timestamp);
        return Number.isFinite(ts) && ts > 0 && toLocalDateStr(ts) === cleanTargetDateStr;
    });

    const targetTs = resolveTargetSessionTimestamp(cleanTargetDateStr, targetDateExistingLogs, safeNow);
    const effectiveSessionId = sessionId || targetTs;

    const isCurrentSessionLog = (l) => {
        if (!l || META_LOG_TYPES.has(l.type) || l.isRetroactiveEdit) return false;
        const matchesDay = String(l.programDay) === String(currentProgDay) || String(l.day) === String(currentProgDay);
        if (!matchesDay) return false;

        if (sessionId && l.sessionId) {
            const s1 = String(sessionId);
            const s2 = String(l.sessionId);
            return s1 === s2 || s2.startsWith(s1) || s1.startsWith(s2);
        }

        const ts = Number(l.timestamp);
        if (l.status === 'pending') {
            return !Number.isFinite(ts) || ts <= 0 || ((safeNow - ts) / 86400000 <= 14);
        }

        if (!Number.isFinite(ts) || ts <= 0) return false;
        const logDateStr = toLocalDateStr(ts);
        return logDateStr === todayStr || logDateStr === cleanTargetDateStr;
    };

    const modifiedExistingLogs = [];
    const activeSessionLogs = [];
    const updatedLogs = safeLogs.map(l => {
        if (isCurrentSessionLog(l)) {
            const ts = Number(l.timestamp);
            const currentLogDate = Number.isFinite(ts) && ts > 0 ? toLocalDateStr(ts) : null;
            const nextTs = currentLogDate === cleanTargetDateStr ? ts : targetTs;
            const committedLog = {
                ...l,
                timestamp: nextTs,
                programDay: currentProgDay,
                day: l.day ?? currentProgDay,
                sessionId: l.sessionId || effectiveSessionId,
                status: 'committed'
            };
            modifiedExistingLogs.push(committedLog);
            activeSessionLogs.push(committedLog);
            return committedLog;
        }
        return l;
    });

    const newConvertedLogs = convertDraftsToLogs(
        currentProgDay,
        drafts,
        activeSessionLogs,
        targetTs,
        effectiveSessionId
    );

    const cycleLength = getTemplateCycleLength(safeProgram);
    const currentSchedDay = getScheduleDay(currentProgDay, cycleLength);
    const currentDayData = safeProgram[`s${currentProgDay}`] || safeProgram[String(currentSchedDay)];
    if (isScheduledRestDay(currentDayData) && activeSessionLogs.length === 0 && newConvertedLogs.length === 0) {
        const hasRestOnTarget = updatedLogs.some(l => {
            if (!l || l.type !== 'rest') return false;
            const ts = Number(l.timestamp);
            return Number.isFinite(ts) && ts > 0 && toLocalDateStr(ts) === cleanTargetDateStr;
        });
        if (!hasRestOnTarget) {
            newConvertedLogs.push({
                id: `rest-${cleanTargetDateStr}-${safeNow}_0`,
                type: 'rest',
                day: currentProgDay,
                programDay: currentProgDay,
                timestamp: targetTs,
                sessionId: effectiveSessionId,
                status: 'committed'
            });
        }
    }

    const sessionLogs = [...activeSessionLogs, ...newConvertedLogs];
    const sessionLogSet = new Set(sessionLogs);
    const sessionIdSet = new Set(sessionLogs.map(l => l.id).filter(Boolean));
    const previousLogs = updatedLogs.filter(l => !sessionLogSet.has(l) && !(l.id && sessionIdSet.has(l.id)));

    const xpResult = calculateSessionXP(sessionLogs, previousLogs);
    const earnedXP = xpResult?.total || 0;
    const effective1RM = (user1RM && Object.keys(user1RM).length > 0) ? user1RM : (userStats?.user1RM || {});
    const rawPrevXP = Math.max(userStats?.xp || 0, peakXP || 0);
    const theoreticalMaxPrevXP = previousLogs.length * 2000 + 1000;
    const sanitizedPrevXP = (rawPrevXP <= theoreticalMaxPrevXP)
        ? rawPrevXP
        : calculateTotalXP(previousLogs, effective1RM);
    const nextPeakXP = sanitizedPrevXP + earnedXP;

    const cleanedDrafts = { ...(drafts || {}) };
    const prefix = `${currentProgDay}-`;
    Object.keys(cleanedDrafts).forEach(k => {
        if (k.startsWith(prefix)) delete cleanedDrafts[k];
    });

    let nextCurrentDay = currentProgDay + 1;
    let nextTrueDay = Math.max(Number(trueDay) || 1, nextCurrentDay);
    const backfilledRestLogs = [];
    let lastRestDate = null;

    const rawDiffDays = Math.max(0, diffCalendarDays(cleanTargetDateStr, todayStr));
    const diffDays = Math.min(rawDiffDays, cycleLength);
    if (diffDays > 1) {
        for (let i = 1; i < diffDays; i++) {
            const missedDateStr = addLocalCalendarDays(cleanTargetDateStr, i);
            if (missedDateStr >= todayStr) break;

            const schedDay = getScheduleDay(nextCurrentDay, cycleLength);
            const dayData = safeProgram[`s${nextCurrentDay}`] || safeProgram[String(schedDay)];
            if (isScheduledRestDay(dayData)) {
                const hasWorkoutOnMissed = updatedLogs.some(l => {
                    if (!l || META_LOG_TYPES.has(l.type) || l.type === 'rest') return false;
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
                    backfilledRestLogs.push({
                        id: `rest-${missedDateStr}-${safeNow}_${i}`,
                        type: 'rest',
                        timestamp: restNoonTs,
                        day: nextCurrentDay,
                        programDay: nextCurrentDay,
                        sessionId: `${restNoonTs}`,
                        status: 'committed'
                    });
                }
                lastRestDate = missedDateStr;
                nextCurrentDay += 1;
                nextTrueDay = Math.max(nextTrueDay, nextCurrentDay);
            } else {
                break;
            }
        }
    }

    const allNewLogs = [...newConvertedLogs, ...backfilledRestLogs];
    const modifiedLogs = [...modifiedExistingLogs, ...allNewLogs];
    const finalLogs = [...updatedLogs, ...allNewLogs];
    const newSessionId = safeNow;
    const newLastAdvanceDate = lastRestDate || cleanTargetDateStr;
    const fatigueDecayDays = Math.max(1, rawDiffDays);

    return {
        committed: true,
        advanced: true,
        previousDay: currentProgDay,
        targetDateStr: cleanTargetDateStr,
        targetTimestamp: targetTs,
        nextCurrentDay,
        nextTrueDay,
        earnedXP,
        nextPeakXP,
        cleanedDrafts,
        updatedLogs,
        newConvertedLogs,
        backfilledRestLogs,
        allNewLogs,
        modifiedLogs,
        finalLogs,
        newSessionId,
        newLastAdvanceDate,
        fatigueDecayDays
    };
}
