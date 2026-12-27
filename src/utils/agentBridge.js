/**
 * ============================================================================
 * STRENGTHOPTI HEADLESS AGENT CONTROL PLANE (DEV / TEST ONLY)
 * ============================================================================
 * Exposes `window.__AGENT_BRIDGE__` so autonomous subagents can navigate,
 * play user personas, mutate workouts/programs/settings/community, and detect
 * UI/DOM/State bugs at 1000x human speed without screenshots or coordinate clicks.
 */

import {
    getLiftKey,
    normalizeExerciseName,
    getScheduleDay,
    calculateE1RM,
    calculateLoadFrom1RM,
    getLocalToday,
    fromLocalDateStr,
    toLocalDateStr
} from './helpers';
import { calculateTotalXP, compileStats } from './gamification';

// Global runtime error & console error collector
const runtimeAnomalies = [];
let errorHooksInstalled = false;

export function installGlobalErrorHooks() {
    if (errorHooksInstalled || typeof window === 'undefined') return;
    errorHooksInstalled = true;

    window.addEventListener('error', (event) => {
        runtimeAnomalies.push({
            type: 'UNCAUGHT_ERROR',
            message: event.message || String(event.error),
            stack: event.error?.stack || null,
            filename: event.filename,
            lineno: event.lineno,
            timestamp: Date.now()
        });
    });

    window.addEventListener('unhandledrejection', (event) => {
        const reason = event.reason;
        runtimeAnomalies.push({
            type: 'UNHANDLED_REJECTION',
            message: reason?.message || String(reason),
            stack: reason?.stack || null,
            timestamp: Date.now()
        });
    });

    const origConsoleError = console.error;
    console.error = (...args) => {
        origConsoleError.apply(console, args);
        const joined = args.map(a => {
            if (a instanceof Error) return `${a.message}\n${a.stack}`;
            if (typeof a === 'object') {
                try { return JSON.stringify(a); } catch { return String(a); }
            }
            return String(a);
        }).join(' ');

        // Ignore expected network offline warnings when testing offline/local-first
        if (
            joined.includes('Failed to fetch') ||
            joined.includes('NetworkError') ||
            joined.includes('[SUPABASE]') ||
            joined.includes('[COMMUNITY-JURY] Failed to load exercises')
        ) return;

        runtimeAnomalies.push({
            type: 'CONSOLE_ERROR',
            message: joined.slice(0, 1000),
            timestamp: Date.now()
        });
    };
}

/**
 * Scans the live rendered DOM and current React state for invariant violations:
 * - Rendered "NaN", "undefined", "[object Object]", "Infinity" in visible text
 * - Negative or NaN 1RMs, XP, weights, or fatigue values
 * - Duplicate log IDs or corrupted sets
 */
export function scanInvariants(state) {
    const issues = [];

    // 1. DOM Text Corruption Check
    if (typeof document !== 'undefined' && document.body) {
        const bodyText = document.body.innerText || '';
        const badTokens = [
            { pattern: /\bNaN\b/, label: 'Rendered NaN in DOM text' },
            { pattern: /\bundefined\b/, label: 'Rendered undefined in DOM text' },
            { pattern: /\[object Object\]/, label: 'Rendered [object Object] in DOM text' },
            { pattern: /\bInfinity\b/, label: 'Rendered Infinity in DOM text' },
            { pattern: /Previous Performance:.*\b25[5-9]\d\b/, label: 'Rendered Buddhist Era year (25xx) in Previous Performance date' }
        ];

        for (const token of badTokens) {
            if (token.pattern.test(bodyText)) {
                const lines = bodyText.split('\n').filter(l => token.pattern.test(l));
                issues.push({
                    type: 'DOM_TEXT_CORRUPTION',
                    severity: 'HIGH',
                    detail: `${token.label}: ${JSON.stringify(lines.slice(0, 3))}`,
                    view: state.view
                });
            }
        }

        // Check input values for NaN
        const inputs = document.querySelectorAll('input');
        inputs.forEach((inp, idx) => {
            const val = inp.value || '';
            const ph = inp.placeholder || '';
            if (val.includes('NaN') || ph.includes('NaN') || val.includes('undefined') || ph.includes('undefined')) {
                issues.push({
                    type: 'DOM_INPUT_CORRUPTION',
                    severity: 'HIGH',
                    detail: `Input[${idx}] has corrupted value="${val}" placeholder="${ph}"`,
                    view: state.view
                });
            }
        });
    }

    // 2. State Invariant Checks
    if (state.user1RM && typeof state.user1RM === 'object') {
        for (const [k, v] of Object.entries(state.user1RM)) {
            const num = Number(v);
            if (Number.isNaN(num) || !Number.isFinite(num) || num < 0) {
                issues.push({
                    type: 'STATE_INVALID_1RM',
                    severity: 'CRITICAL',
                    detail: `user1RM["${k}"] is invalid: ${v}`
                });
            }
        }
    }

    if (state.peakXP !== undefined && (Number.isNaN(Number(state.peakXP)) || Number(state.peakXP) < 0)) {
        issues.push({
            type: 'STATE_INVALID_XP',
            severity: 'CRITICAL',
            detail: `peakXP is invalid: ${state.peakXP}`
        });
    }

    if (state.userStats) {
        if (Number.isNaN(Number(state.userStats.xp)) || Number(state.userStats.xp) < 0) {
            issues.push({
                type: 'STATE_INVALID_STATS_XP',
                severity: 'CRITICAL',
                detail: `userStats.xp is invalid: ${state.userStats.xp}`
            });
        }
        if (Number.isNaN(Number(state.userStats.powerScore)) || Number(state.userStats.powerScore) < 0) {
            issues.push({
                type: 'STATE_INVALID_POWERSCORE',
                severity: 'HIGH',
                detail: `userStats.powerScore is invalid: ${state.userStats.powerScore}`
            });
        }
    }

    if (state.systemicFatigue) {
        const { cns, axial, peripheral } = state.systemicFatigue;
        if (Number.isNaN(Number(cns)) || Number(cns) < 0 || Number.isNaN(Number(axial)) || Number(axial) < 0) {
            issues.push({
                type: 'STATE_INVALID_FATIGUE',
                severity: 'HIGH',
                detail: `systemicFatigue has NaN or negative values: cns=${cns}, axial=${axial}`
            });
        }
        if (peripheral && typeof peripheral === 'object') {
            for (const [m, val] of Object.entries(peripheral)) {
                if (Number.isNaN(Number(val)) || Number(val) < -0.01) {
                    issues.push({
                        type: 'STATE_INVALID_PERIPHERAL_FATIGUE',
                        severity: 'HIGH',
                        detail: `systemicFatigue.peripheral["${m}"] = ${val}`
                    });
                }
            }
        }
    }

    if (Array.isArray(state.logs)) {
        const seenIds = new Set();
        state.logs.forEach((l, idx) => {
            if (!l) {
                issues.push({ type: 'LOG_NULL_ENTRY', severity: 'HIGH', detail: `logs[${idx}] is null/undefined` });
                return;
            }
            if (l.id) {
                if (seenIds.has(l.id)) {
                    issues.push({ type: 'LOG_DUPLICATE_ID', severity: 'HIGH', detail: `Duplicate log id: ${l.id}` });
                }
                seenIds.add(l.id);
            }
            if (Array.isArray(l.sets)) {
                l.sets.forEach((s, sIdx) => {
                    if (Number.isNaN(Number(s.weight)) || Number.isNaN(Number(s.reps)) || Number.isNaN(Number(s.rpe))) {
                        issues.push({
                            type: 'LOG_SET_NAN',
                            severity: 'CRITICAL',
                            detail: `Log "${l.exercise}" (idx ${idx}) set ${sIdx} has NaN: ${JSON.stringify(s)}`
                        });
                    }
                });
            }
        });
    }

    // 4. Live ExerciseCard Recommendation Invariants
    if (typeof window !== 'undefined' && window.__AGENT_CARDS__ && state.view === 'dashboard') {
        for (const [cardKey, handle] of Object.entries(window.__AGENT_CARDS__)) {
            const c = handle?.getState?.();
            if (!c || c.isRun || c.isIsometric || c.isBodyweight) continue;
            const sets = c.currentSets || [];
            sets.forEach((s, idx) => {
                if (s.type === 'drop' || s.type === 'myo' || s.type === 'partial') return;
                const sug = Number(s.suggestion || 0);
                const disc = Number(s.discount ?? 1.0);
                if (!Number.isFinite(sug) || sug < 0) {
                    issues.push({
                        type: 'CARD_REC_NAN_OR_NEG',
                        severity: 'CRITICAL',
                        detail: `${cardKey} Set ${idx + 1} suggestion is invalid: ${s.suggestion}`
                    });
                }
                if (!Number.isFinite(disc) || disc <= 0.1 || disc > 1.05) {
                    issues.push({
                        type: 'CARD_DISCOUNT_OUT_OF_BOUNDS',
                        severity: 'HIGH',
                        detail: `${cardKey} Set ${idx + 1} discount is out of bounds: ${s.discount}`
                    });
                }
                if (c.base1RMValue > 0 && sug > c.base1RMValue * 1.35) {
                    issues.push({
                        type: 'CARD_REC_EXPLOSION',
                        severity: 'CRITICAL',
                        detail: `${cardKey} Set ${idx + 1} suggested ${sug}kg which exceeds 1.35x grounded 1RM (${c.base1RMValue.toFixed(1)}kg)`
                    });
                }
            });
        }
    }

    return issues;
}

/**
 * Creates or updates the global `__AGENT_BRIDGE__` object with live closures from App.jsx
 */
export function attachAgentBridge(ctx) {
    if (typeof window === 'undefined') return;
    installGlobalErrorHooks();

    const getActiveDayData = () => {
        const { program, currentDay, editingDateStr } = ctx.getState();
        const cycleLength = Object.keys(program || {}).filter(k => !k.startsWith('s') && !isNaN(Number(k))).length || 7;
        const scheduleDay = getScheduleDay(currentDay, cycleLength);
        const dateOverride = editingDateStr ? (program?.[`sdate_${editingDateStr}`] || program?.[`s_${editingDateStr}`]) : null;
        const raw = dateOverride || program?.[`s${currentDay}`] || program?.[String(scheduleDay)] || { name: 'Rest', exercises: [] };
        const exercises = (raw.exercises || raw.lifts || []).map((ex, i) => {
            const name = normalizeExerciseName(typeof ex === 'string' ? ex : ex.name);
            const liftKey = getLiftKey(name);
            return {
                index: i,
                id: ex.id || `ex-${i}`,
                name,
                liftKey,
                sets: ex.sets || 3,
                defaultReps: ex.defaultReps || 10,
                targetRpe: ex.targetRpe || 8,
                type: ex.type || 'strength',
                increment: ex.increment || 2.5
            };
        });
        return {
            currentDay,
            scheduleDay,
            cycleLength,
            dayName: raw.name || `Day ${currentDay}`,
            isRestDay: exercises.length === 0 || (raw.name || '').toLowerCase().includes('rest'),
            exercises
        };
    };

    const serializeCardSet = (st, idx) => ({
        index: idx,
        type: st.type || 'normal',
        weight: st.weight,
        reps: st.reps,
        rpe: st.rpe,
        suggestion: st.suggestion,
        rawSuggestion: st.rawSuggestion,
        freshSuggestion: st.freshSuggestion,
        discount: st.discount,
        isDiscounted: Boolean(st.isDiscounted),
        isCapped: Boolean(st.isCapped),
        isPerfectMatch: Boolean(st.isPerfectMatch),
        targetE1RM: st.targetE1RM ?? null,
        effectiveBase1RM: st.effectiveBase1RM ?? null,
        suggestedReps: st.suggestedReps,
        suggestedRPE: st.suggestedRPE,
        userEditedReps: Boolean(st.userEditedReps),
        userEditedRPE: Boolean(st.userEditedRPE)
    });

    const shiftCalendarStateBack = (days = 1) => {
        const shiftDays = Math.max(0, Number(days) || 0);
        if (shiftDays <= 0) return;
        const handlers = ctx.getHandlers();
        const SHIFT_MS = shiftDays * 86400000;
        const shiftDateStr = (dStr) => {
            if (!dStr || typeof dStr !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(dStr)) return dStr;
            const d = fromLocalDateStr(dStr);
            d.setDate(d.getDate() - shiftDays);
            return toLocalDateStr(d);
        };

        if (handlers.setLogs) {
            handlers.setLogs(prevLogs => {
                const shifted = (prevLogs || []).map(l => ({
                    ...l,
                    timestamp: (Number(l.timestamp) || Date.now()) - SHIFT_MS
                }));
                if (handlers.logsRef) handlers.logsRef.current = shifted;
                return shifted;
            });
        }
        if (handlers.setHistoricalLogs) {
            handlers.setHistoricalLogs(prevHist => {
                const shifted = (prevHist || []).map(l => ({
                    ...l,
                    timestamp: (Number(l.timestamp) || Date.now()) - SHIFT_MS
                }));
                if (handlers.historicalLogsRef) handlers.historicalLogsRef.current = shifted;
                return shifted;
            });
        }
        if (handlers.setMheStates) {
            handlers.setMheStates(prevMhe => {
                if (!prevMhe || typeof prevMhe !== 'object') return prevMhe;
                const nextMhe = {};
                for (const [k, st] of Object.entries(prevMhe)) {
                    if (!st || typeof st !== 'object') continue;
                    nextMhe[k] = {
                        ...st,
                        lastTimestamp: st.lastTimestamp ? st.lastTimestamp - SHIFT_MS : st.lastTimestamp,
                        lastCommitTimestamp: st.lastCommitTimestamp ? st.lastCommitTimestamp - SHIFT_MS : st.lastCommitTimestamp
                    };
                }
                if (handlers.mheStatesRef) handlers.mheStatesRef.current = nextMhe;
                return nextMhe;
            });
        }
        if (handlers.setProgram) {
            handlers.setProgram(prevProg => {
                if (!prevProg || typeof prevProg !== 'object') return prevProg;
                const nextProg = {};
                for (const [k, val] of Object.entries(prevProg)) {
                    if (k.startsWith('sdate_') && /^\d{4}-\d{2}-\d{2}$/.test(k.slice(6))) {
                        nextProg[`sdate_${shiftDateStr(k.slice(6))}`] = val;
                    } else {
                        nextProg[k] = val;
                    }
                }
                if (handlers.programRef) handlers.programRef.current = nextProg;
                return nextProg;
            });
        }
        const curState = ctx.getState();
        if (handlers.setLastAdvanceDate) {
            handlers.setLastAdvanceDate(
                curState.lastAdvanceDate
                    ? shiftDateStr(curState.lastAdvanceDate)
                    : toLocalDateStr(Date.now() - SHIFT_MS)
            );
        }
        if (handlers.setLastRestDayXPDate && curState.lastRestDayXPDate) {
            handlers.setLastRestDayXPDate(shiftDateStr(curState.lastRestDayXPDate));
        }
    };

    const getSnapshot = () => {
        const s = ctx.getState();
        const activeDay = getActiveDayData();
        const invariantIssues = scanInvariants(s);
        const programOverrides = {};
        if (s.program && typeof s.program === 'object') {
            for (const [k, val] of Object.entries(s.program)) {
                if (k.startsWith('s')) {
                    programOverrides[k] = {
                        name: val?.name || k,
                        exercises: (val?.exercises || val?.lifts || []).map(e => normalizeExerciseName(e?.name || e || ''))
                    };
                }
            }
        }

        return {
            ready: Boolean(s.isDbReady && s.isLoaded),
            dbError: s.dbError || null,
            onboardingStep: s.onboardingStep,
            view: s.view,
            currentDay: s.currentDay,
            trueDay: s.trueDay,
            editingDateStr: s.editingDateStr ?? null,
            sessionId: s.sessionId,
            lastAdvanceDate: s.lastAdvanceDate,
            lastRestDayXPDate: s.lastRestDayXPDate,
            activeDay,
            programOverrides,
            profile: {
                userName: s.userName,
                userAge: s.userAge,
                userSex: s.userSex,
                userBodyweight: s.userBodyweight,
                expLevel: s.expLevel,
                goalDist: s.goalDist,
                allowUltra: s.allowUltra,
                peakDate: s.peakDate,
                peakType: s.peakType,
                programPhase: s.programPhase,
                programFocus: s.programFocus,
                endurancePhase: s.endurancePhase,
                hasSocialConsent: s.hasSocialConsent
            },
            user1RM: s.user1RM,
            mheStates: s.mheStates,
            lifetimeStats: s.lifetimeStats,
            userRunProfile: s.userRunProfile,
            peakXP: s.peakXP,
            userStats: s.userStats ? {
                xp: s.userStats.xp,
                peakXP: s.userStats.peakXP,
                level: s.userStats.level,
                rankName: s.userStats.rankName,
                powerScore: s.userStats.powerScore,
                monthlyPowerScore: s.userStats.monthlyPowerScore,
                totalWorkouts: s.userStats.totalWorkouts,
                tonnage: s.userStats.tonnage
            } : null,
            systemicFatigue: s.systemicFatigue,
            fatiguePools: s.fatiguePools || null,
            biologicalParams: s.biologicalParams ? {
                workCapacity: s.biologicalParams.workCapacity,
                tauFastMult: s.biologicalParams.tauFastMult,
                tauSlowMult: s.biologicalParams.tauSlowMult,
                liftEta: s.biologicalParams.liftEta,
                observationBufferCount: Array.isArray(s.biologicalParams.observationBuffer)
                    ? s.biologicalParams.observationBuffer.length
                    : 0,
                observationTraceIds: Array.isArray(s.biologicalParams.observationBuffer)
                    ? s.biologicalParams.observationBuffer.map(tr => tr?.traceId).filter(Boolean)
                    : [],
                updateCount: s.biologicalParams.updateCount || 0
            } : null,
            dailyReadiness: s.dailyReadiness,
            draftKeys: Object.keys(s.drafts || {}),
            logsCount: (s.logs || []).length,
            logs: (s.logs || []).map(l => ({
                id: l.id,
                exercise: l.exercise,
                type: l.type,
                programDay: l.programDay,
                day: l.day,
                sessionId: l.sessionId,
                timestamp: l.timestamp,
                dateStr: l.timestamp ? toLocalDateStr(l.timestamp) : null,
                isRetroactiveEdit: Boolean(l.isRetroactiveEdit),
                preSessionBase1RM: l.preSessionBase1RM ?? null,
                status: l.status,
                sets: Array.isArray(l.sets) ? l.sets.map(st => ({
                    weight: st.weight,
                    reps: st.reps,
                    rpe: st.rpe,
                    type: st.type || 'normal',
                    discount: st.discount ?? 1,
                    isPerfectMatch: Boolean(st.isPerfectMatch),
                    targetE1RM: st.targetE1RM ?? null,
                    isAutoSuggested: Boolean(st.isAutoSuggested)
                })) : []
            })),
            recentLogs: (s.logs || []).slice(-5).map(l => ({
                id: l.id,
                exercise: l.exercise,
                type: l.type,
                programDay: l.programDay,
                timestamp: l.timestamp,
                setsCount: l.sets?.length || 0,
                status: l.status
            })),
            modals: {
                appModal: s.modalConfig ? {
                    title: s.modalConfig.title,
                    description: s.modalConfig.description,
                    type: s.modalConfig.type,
                    confirmText: s.modalConfig.confirmText,
                    cancelText: s.modalConfig.cancelText
                } : null,
                readinessModal: Boolean(s.showReadinessModal),
                runTracker: Boolean(s.showRunTracker),
                runSummary: Boolean(s.showRunSummary),
                addExerciseModal: Boolean(s.showAddExerciseModal),
                tempoPrompt: Boolean(s.showTempoPrompt),
                infoExercise: s.infoExercise ? s.infoExercise.name : null
            },
            exerciseCards: typeof window !== 'undefined' && window.__AGENT_CARDS__
                ? Object.values(window.__AGENT_CARDS__).map(h => {
                    const c = h?.getState?.();
                    if (!c) return null;
                    return {
                        draftKey: c.draftKey,
                        liftName: c.liftName,
                        liftKey: c.liftKey,
                        dayId: c.dayId,
                        index: c.index,
                        type: c.type,
                        isCompleted: c.isCompleted,
                        isExpanded: c.isExpanded,
                        isPastDay: Boolean(c.isPastDay),
                        increment: c.increment ?? 2.5,
                        overloadValue: c.overloadValue ?? 0,
                        base1RMValue: c.base1RMValue,
                        k: c.k,
                        effectiveSensitivity: c.effectiveSensitivity,
                        previousSessionSets: c.previousSessionSets,
                        previousSessionFormattedDate: c.previousSessionFormattedDate,
                        sets: (c.currentSets || []).map(serializeCardSet)
                    };
                }).filter(Boolean).sort((a, b) => a.index - b.index)
                : [],
            community: {
                friendsCount: (s.friends || []).length,
                friendsStatsCount: Object.keys(s.friendsStats || {}).length,
                pendingFriendRequestsCount: (s.pendingFriendRequests || []).length,
                pendingJuryCount: s.pendingJuryCount || 0,
                mountedView: typeof window !== 'undefined' && window.__AGENT_COMMUNITY__?.getState?.()
                    ? {
                        activeTab: window.__AGENT_COMMUNITY__.getState().activeTab,
                        showEvolution: window.__AGENT_COMMUNITY__.getState().showEvolution,
                        showAchievements: window.__AGENT_COMMUNITY__.getState().showAchievements,
                        showRecap: window.__AGENT_COMMUNITY__.getState().showRecap,
                        showTierLifters: window.__AGENT_COMMUNITY__.getState().showTierLifters,
                        tierLiftersCount: window.__AGENT_COMMUNITY__.getState().tierLiftersCount,
                        discoveryTier: window.__AGENT_COMMUNITY__.getState().discoveryTier
                    }
                    : null
            },
            anomalies: {
                runtimeCount: runtimeAnomalies.length,
                runtimeErrors: runtimeAnomalies.slice(-10),
                invariantCount: invariantIssues.length,
                invariantIssues
            }
        };
    };

    const act = async (action, payload = {}) => {
        const s = ctx.getState();
        const handlers = ctx.getHandlers();

        switch (action) {
            case 'NAVIGATE': {
                const targetView = payload.view || 'dashboard';
                handlers.setView(targetView);
                return { ok: true, view: targetView };
            }

            case 'COMPLETE_ONBOARDING': {
                const lifts = payload.lifts || { squat: 140, bench: 100, deadlift: 180 };
                const name = payload.name || 'AgentLifter';
                const runData = payload.runData || { fiveKTime: 25, weeklyVol: 15 };
                const goal = payload.goalDist || 10;
                const bw = payload.bodyweight || 80;
                const options = { age: payload.age || 28, sex: payload.sex || 'M', modality: payload.modality || 'run' };
                const priorities = payload.priorities || ['Strength', 'Hypertrophy'];

                await handlers.saveStep1(lifts, name, runData, goal, bw, options);
                await handlers.saveStep2(priorities);
                await handlers.finishOnboarding();
                if (payload.grantSocialConsent !== undefined) {
                    if (payload.grantSocialConsent) await handlers.handleGrantSocialConsent();
                    else await handlers.handleDeclineSocialConsent();
                }
                return { ok: true, step: 0 };
            }

            case 'SUBMIT_READINESS': {
                const metrics = {
                    sleep: payload.sleep ?? 8,
                    stress: payload.stress ?? 3,
                    soreness: payload.soreness ?? 3
                };
                handlers.handleSaveReadiness(metrics);
                return { ok: true, metrics };
            }

            case 'DISMISS_MODAL': {
                if (s.modalConfig) {
                    if (payload.confirm && s.modalConfig.onConfirm) {
                        await s.modalConfig.onConfirm(payload.inputValue);
                    } else if (s.modalConfig.onCancel) {
                        s.modalConfig.onCancel();
                    }
                    handlers.setModalConfig(null);
                }
                if (s.showReadinessModal) handlers.handleCloseReadiness();
                if (s.showRunSummary) handlers.setShowRunSummary(false);
                if (s.showAddExerciseModal) handlers.setShowAddExerciseModal(false);
                if (s.infoExercise) handlers.setInfoExercise(null);
                return { ok: true };
            }

            case 'UPDATE_DRAFT': {
                const exName = normalizeExerciseName(payload.exercise || 'Barbell Bench Press');
                const dayId = payload.dayId ?? s.currentDay;
                const draftKey = `${dayId}-${exName}`;
                handlers.handleUpdateDraft(draftKey, payload.sets || []);
                return { ok: true, draftKey };
            }

            case 'COMMIT_EXERCISE': {
                const exName = normalizeExerciseName(payload.exercise || 'Barbell Bench Press');
                const dayId = payload.dayId ?? s.currentDay;
                const draftKey = `${dayId}-${exName}`;
                const logData = {
                    timestamp: payload.timestamp || Date.now(),
                    exercise: exName,
                    programDay: dayId,
                    type: payload.type || 'strength',
                    sets: payload.sets || [
                        { weight: 100, reps: 8, rpe: 8, type: 'normal', restTime: 90 }
                    ],
                    notes: payload.notes || '',
                    isExcluded: payload.isExcluded || false,
                    ...(payload.distance !== undefined ? { distance: payload.distance } : {}),
                    ...(payload.duration !== undefined ? { duration: payload.duration } : {})
                };
                handlers.handleCommitLog(draftKey, logData);
                return { ok: true, draftKey, exercise: exName };
            }

            case 'FINISH_RUN': {
                handlers.handleFinishRun({
                    exercise: payload.exercise || 'Running',
                    sportType: payload.sportType || 'run',
                    distance: payload.distance ?? 5.0,
                    duration: payload.duration ?? 25,
                    durationSeconds: (payload.duration ?? 25) * 60,
                    movingTime: (payload.duration ?? 25) * 60,
                    elapsedTime: (payload.duration ?? 25) * 60,
                    rpe: payload.rpe ?? 7,
                    elevationGain: payload.elevationGain ?? 40,
                    splits: payload.splits || [],
                    route: payload.route || []
                });
                return { ok: true };
            }

            case 'ADVANCE_DAY': {
                if (typeof window !== 'undefined' && window.__AGENT_CARDS__) {
                    Object.values(window.__AGENT_CARDS__).forEach(h => h?.getState?.()?.flushPendingCommit?.());
                }
                const prevDay = s.currentDay;
                handlers.handleAdvanceDay(payload.earnedXP ?? 250);
                if (payload.simulateCalendarDay !== false && handlers.setLogs) {
                    shiftCalendarStateBack(1);
                    const yesterdayStr = toLocalDateStr(Date.now() - 86400000);
                    if (handlers.setLastAdvanceDate) handlers.setLastAdvanceDate(yesterdayStr);
                    if (handlers.setLastRestDayXPDate) handlers.setLastRestDayXPDate(yesterdayStr);
                }
                return { ok: true, previousDay: prevDay, nextDay: prevDay + 1, simulatedCalendarDay: payload.simulateCalendarDay !== false };
            }

            case 'SHIFT_SIMULATED_CALENDAR': {
                const days = Math.max(1, Number(payload.days) || 1);
                shiftCalendarStateBack(days);
                if (payload.decayFatigue !== false && handlers.decayFatigue) {
                    handlers.decayFatigue(days);
                }
                return { ok: true, shiftedDays: days };
            }

            case 'OPEN_HISTORICAL_EDIT': {
                handlers.handleOpenHistoricalEdit(payload.dateStr, payload.programDay ?? null);
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, dateStr: payload.dateStr, programDay: payload.programDay ?? null };
            }

            case 'INSERT_PAST_WORKOUT': {
                handlers.handleInsertPastWorkout(payload.dateStr, payload.templateDayKey ?? '1');
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, dateStr: payload.dateStr, templateDayKey: payload.templateDayKey ?? '1' };
            }

            case 'INSERT_RETROACTIVE_PROGRAM_DAY': {
                handlers.handleInsertRetroactiveProgramDay(payload.dayId ?? s.currentDay, payload.dateStr, payload.templateDayKey ?? '1');
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, dateStr: payload.dateStr, templateDayKey: payload.templateDayKey ?? '1' };
            }

            case 'SAVE_HISTORICAL_SESSION': {
                handlers.handleSaveHistoricalSession({
                    day: payload.day ?? s.currentDay,
                    dateStr: payload.dateStr ?? s.editingDateStr
                });
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, dateStr: payload.dateStr ?? s.editingDateStr };
            }

            case 'BACKDATE_CURRENT_SESSION': {
                handlers.handleBackdateCurrentSession(payload.targetDateStr);
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, targetDateStr: payload.targetDateStr };
            }

            case 'SWAP_PROGRAM_DAY': {
                handlers.handleSwapProgramDay(payload.dayA ?? s.currentDay, String(payload.dayBKey ?? '5'));
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, dayA: payload.dayA ?? s.currentDay, dayBKey: String(payload.dayBKey ?? '5') };
            }

            case 'RETURN_TO_TODAY': {
                handlers.handleReturnToToday();
                await new Promise(r => setTimeout(r, 30));
                return { ok: true };
            }

            case 'CHANGE_EDITING_DATE': {
                handlers.handleChangeEditingDate(payload.dateStr);
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, dateStr: payload.dateStr };
            }

            case 'SET_PROGRAM': {
                const prog = payload.program;
                if (!prog || typeof prog !== 'object') {
                    return { ok: false, error: 'SET_PROGRAM requires payload.program object' };
                }
                if (handlers.setProgram) {
                    handlers.setProgram(prog);
                    if (handlers.programRef) handlers.programRef.current = prog;
                }
                await new Promise(r => setTimeout(r, 30));
                return { ok: true, days: Object.keys(prog).length };
            }

            case 'SKIP_DAY': {
                const prevDay = s.currentDay;
                handlers.handleSkipDay();
                if (payload.simulateCalendarDay !== false && handlers.setLogs) {
                    shiftCalendarStateBack(1);
                    const yesterdayStr = toLocalDateStr(Date.now() - 86400000);
                    if (handlers.setLastAdvanceDate) handlers.setLastAdvanceDate(yesterdayStr);
                }
                return { ok: true, previousDay: prevDay, nextDay: prevDay + 1 };
            }

            case 'INSPECT_EXERCISE_CARDS': {
                const snap = getSnapshot();
                return { ok: true, currentDay: s.currentDay, cards: snap.exerciseCards || [] };
            }

            case 'INTERACT_EXERCISE_CARD': {
                const cardsMap = window.__AGENT_CARDS__ || {};
                const targetName = payload.exercise ? normalizeExerciseName(payload.exercise).toLowerCase() : null;
                let handle = payload.draftKey ? cardsMap[payload.draftKey] : null;
                if (!handle && targetName) {
                    handle = Object.values(cardsMap).find(h => {
                        const st = h?.getState?.();
                        return st && normalizeExerciseName(st.liftName).toLowerCase() === targetName;
                    });
                }
                if (!handle && payload.index !== undefined) {
                    handle = Object.values(cardsMap).find(h => h?.getState?.()?.index === payload.index);
                }
                if (!handle) {
                    return { ok: false, error: `ExerciseCard not found for ${payload.exercise || payload.draftKey || payload.index}` };
                }

                const waitTick = (ms = 20) => new Promise(r => setTimeout(r, ms));
                const card = handle.getState();
                if (payload.expand !== undefined) {
                    card.setExpanded(Boolean(payload.expand));
                    await waitTick();
                }
                if (payload.addSet) {
                    handle.getState().addSet(payload.addSet.type || 'normal', payload.addSet.afterIndex, payload.addSet.customTag);
                    await waitTick();
                }
                let updatedSets = null;
                if (Array.isArray(payload.editSteps) && payload.editSteps.length > 0) {
                    for (const step of payload.editSteps) {
                        const latestCard = handle.getState();
                        latestCard.updateSet(step.setIndex ?? 0, step.field, step.value);
                        await waitTick();
                    }
                    updatedSets = handle.getState().currentSets;
                }
                if (Array.isArray(payload.setUpdates) && payload.setUpdates.length > 0) {
                    updatedSets = handle.getState().batchUpdateSets(payload.setUpdates);
                    await waitTick();
                }
                if (payload.confirmModal) {
                    handle.getState().confirmCardModal();
                    await waitTick();
                }
                if (payload.cancelModal) {
                    handle.getState().cancelCardModal();
                    await waitTick();
                }
                if (payload.commit) {
                    const latestCard = handle.getState();
                    if (payload.directCommit) {
                        latestCard.proceedWithCommit(updatedSets || latestCard.currentSets);
                    } else {
                        latestCard.handleSave();
                        if (payload.flushAfterSave) {
                            latestCard.flushPendingCommit?.();
                        }
                    }
                    await waitTick();
                }

                const freshCard = handle.getState();
                const finalSetsList = updatedSets || freshCard.currentSets || [];
                return {
                    ok: true,
                    draftKey: freshCard.draftKey,
                    liftName: freshCard.liftName,
                    increment: freshCard.increment ?? 2.5,
                    overloadValue: freshCard.overloadValue ?? 0,
                    isPastDay: Boolean(freshCard.isPastDay),
                    base1RMValue: freshCard.base1RMValue,
                    k: freshCard.k,
                    effectiveSensitivity: freshCard.effectiveSensitivity,
                    previousSessionFormattedDate: freshCard.previousSessionFormattedDate,
                    isCompleted: freshCard.isCompleted,
                    isExpanded: freshCard.isExpanded,
                    hasModal: Boolean(freshCard.modalConfig),
                    modalTitle: freshCard.modalConfig?.title || null,
                    sets: finalSetsList.map(serializeCardSet)
                };
            }

            case 'SEED_SOCIAL_ROSTER': {
                const now = new Date();
                const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                const lastMonthDate = new Date(now.getFullYear(), now.getMonth() - 1, 1);
                const lastMonthId = `${lastMonthDate.getFullYear()}-${String(lastMonthDate.getMonth() + 1).padStart(2, '0')}`;

                const mockFriends = payload.friends || [
                    { pubkey: 'a'.repeat(64), name: 'Marcus Titan', joinedAt: Date.now() - 86400000 * 20, status: 'accepted' },
                    { pubkey: 'b'.repeat(64), name: 'Elena Ranger', joinedAt: Date.now() - 86400000 * 15, status: 'accepted' },
                    { pubkey: 'c'.repeat(64), name: 'Viktor Iron', joinedAt: Date.now() - 86400000 * 10, status: 'accepted' }
                ];

                const mockFriendsStats = payload.friendsStats || {
                    ['a'.repeat(64)]: {
                        name: 'Marcus Titan',
                        xp: 14500,
                        level: 14,
                        rankName: 'Apex Predator',
                        speciesIcon: '🦖',
                        leagueTier: 'Bronze',
                        powerScore: 620,
                        monthlyPowerScore: 620,
                        hardSets: 32,
                        endurancePts: 95,
                        tonnage: 48500,
                        totalWorkouts: 14,
                        lp: 95,
                        relativeStrength: {
                            squat: { weight: 180, ratio: 2.1, actual: { weight: 160, reps: 5 } },
                            bench: { weight: 130, ratio: 1.5, actual: { weight: 115, reps: 5 } },
                            deadlift: { weight: 220, ratio: 2.6, actual: { weight: 200, reps: 3 } }
                        },
                        classInfo: { className: 'Titan', tier: 'Gold', score: 410 },
                        currentMonth: {
                            monthId: currentMonthId,
                            powerScore: 620,
                            hardSets: 32,
                            endurancePts: 95,
                            tonnage: 48500,
                            mileage: 22,
                            skips: 1
                        },
                        lastMonth: {
                            monthId: lastMonthId,
                            tonnage: 112000,
                            mileage: 45,
                            skips: 1
                        }
                    },
                    ['b'.repeat(64)]: {
                        name: 'Elena Ranger',
                        xp: 11200,
                        level: 11,
                        rankName: 'Cyber Wolf',
                        speciesIcon: '🐺',
                        leagueTier: 'Bronze',
                        powerScore: 480,
                        monthlyPowerScore: 480,
                        hardSets: 18,
                        endurancePts: 240,
                        tonnage: 26000,
                        totalWorkouts: 16,
                        lp: 100,
                        relativeStrength: {
                            squat: { weight: 110, ratio: 1.75, actual: { weight: 95, reps: 5 } },
                            bench: { weight: 72.5, ratio: 1.15, actual: { weight: 65, reps: 5 } },
                            deadlift: { weight: 145, ratio: 2.3, actual: { weight: 130, reps: 5 } }
                        },
                        classInfo: { className: 'Ranger', tier: 'Gold', score: 445 },
                        currentMonth: {
                            monthId: currentMonthId,
                            powerScore: 480,
                            hardSets: 18,
                            endurancePts: 240,
                            tonnage: 26000,
                            mileage: 88,
                            skips: 0
                        },
                        lastMonth: {
                            monthId: lastMonthId,
                            tonnage: 64000,
                            mileage: 140,
                            skips: 0
                        }
                    },
                    ['c'.repeat(64)]: {
                        name: 'Viktor Iron',
                        xp: 7800,
                        level: 8,
                        rankName: 'Iron Golem',
                        speciesIcon: '🗿',
                        leagueTier: 'Bronze',
                        powerScore: 310,
                        monthlyPowerScore: 310,
                        hardSets: 14,
                        endurancePts: 20,
                        tonnage: 19500,
                        totalWorkouts: 7,
                        lp: 40,
                        relativeStrength: {
                            squat: { weight: 150, ratio: 1.65, actual: { weight: 135, reps: 4 } },
                            bench: { weight: 110, ratio: 1.2, actual: { weight: 100, reps: 4 } },
                            deadlift: { weight: 185, ratio: 2.05, actual: { weight: 170, reps: 3 } }
                        },
                        classInfo: { className: 'Titan', tier: 'Silver', score: 330 },
                        currentMonth: {
                            monthId: currentMonthId,
                            powerScore: 310,
                            hardSets: 14,
                            endurancePts: 20,
                            tonnage: 19500,
                            mileage: 5,
                            skips: 4
                        },
                        lastMonth: {
                            monthId: lastMonthId,
                            tonnage: 55000,
                            mileage: 12,
                            skips: 3
                        }
                    }
                };

                const mockInbound = payload.pendingRequests || [
                    {
                        requestId: 'req-sim-001',
                        pubkey: 'd'.repeat(64),
                        sender_pubkey: 'd'.repeat(64),
                        name: 'Sora Striker',
                        stats: {
                            name: 'Sora Striker',
                            level: 9,
                            speciesIcon: '🦅',
                            powerScore: 390,
                            monthlyPowerScore: 390,
                            classStats: { name: 'Titan' }
                        }
                    }
                ];

                if (handlers.setFriends) handlers.setFriends(mockFriends);
                if (handlers.setFriendsStats) handlers.setFriendsStats(mockFriendsStats);
                if (handlers.setAcceptedPubkeys) handlers.setAcceptedPubkeys(mockFriends.map(f => f.pubkey));
                if (handlers.setPendingFriendRequests) handlers.setPendingFriendRequests(mockInbound);
                if (handlers.setPendingJuryCount) handlers.setPendingJuryCount(payload.pendingJuryCount ?? 2);

                return {
                    ok: true,
                    friendsSeeded: mockFriends.length,
                    inboundRequestsSeeded: mockInbound.length
                };
            }

            case 'COMMUNITY_ACTION': {
                const comm = typeof window !== 'undefined' ? window.__AGENT_COMMUNITY__?.getState?.() : null;
                const subAction = payload.subAction;

                if (subAction === 'OPEN_DEV_LAB') {
                    if (payload.lab === 'score' && handlers.setIsScoreLabOpen) handlers.setIsScoreLabOpen(Boolean(payload.open ?? true));
                    if (payload.lab === 'gym3d' && handlers.setIsGym3DLabOpen) handlers.setIsGym3DLabOpen(Boolean(payload.open ?? true));
                    if (payload.lab === 'avatar' && handlers.setIsAvatarLabOpen) handlers.setIsAvatarLabOpen(Boolean(payload.open ?? true));
                    return { ok: true, lab: payload.lab, open: Boolean(payload.open ?? true) };
                }

                if (!comm) {
                    return { ok: false, error: 'CommunityView is not currently mounted (navigate to view: "community" and ensure hasSocialConsent: true)' };
                }

                switch (subAction) {
                    case 'SET_TAB':
                        comm.setActiveTab(payload.tab);
                        break;
                    case 'TOGGLE_EVOLUTION':
                        comm.setShowEvolution(payload.open ?? !comm.showEvolution);
                        break;
                    case 'TOGGLE_ACHIEVEMENTS':
                        comm.setShowAchievements(payload.open ?? !comm.showAchievements);
                        break;
                    case 'TOGGLE_RECAP':
                        comm.setShowRecap(payload.open ?? !comm.showRecap);
                        break;
                    case 'LOAD_TIER_LIFTERS':
                        await comm.handleLoadTierLifters(payload.tier || 'Bronze', true);
                        break;
                    case 'SEED_RECOMMENDED_PROFILES':
                        if (comm.setRecommendedProfiles) {
                            comm.setRecommendedProfiles(payload.profiles || []);
                        }
                        break;
                    case 'ADD_TIER_FRIEND': {
                        const candidates = comm.tierLifters || [];
                        const target = candidates[payload.index ?? 0];
                        if (target) {
                            await comm.handleAddFriendProfile(target);
                        }
                        break;
                    }
                    case 'REMOVE_FRIEND': {
                        const targetPk = payload.pubkey || (s.friends?.[0]?.pubkey);
                        if (targetPk) {
                            await comm.handleRemoveFriend(targetPk);
                        }
                        break;
                    }
                    case 'CONFIRM_COMMUNITY_MODAL':
                        comm.confirmCommunityModal();
                        break;
                    default:
                        break;
                }

                const nextComm = window.__AGENT_COMMUNITY__?.getState?.();
                return {
                    ok: true,
                    subAction,
                    communityState: nextComm ? {
                        activeTab: nextComm.activeTab,
                        showEvolution: nextComm.showEvolution,
                        showAchievements: nextComm.showAchievements,
                        showRecap: nextComm.showRecap,
                        showTierLifters: nextComm.showTierLifters,
                        tierLiftersCount: nextComm.tierLiftersCount,
                        discoveryTier: nextComm.discoveryTier,
                        hasModal: Boolean(nextComm.modalConfig)
                    } : null
                };
            }

            case 'ACCEPT_TEMPO_PROMPT': {
                if (handlers.setShowTempoPrompt) handlers.setShowTempoPrompt(false);
                return { ok: true };
            }

            case 'NAVIGATE_DAY': {
                handlers.handleNavigateDay(payload.delta ?? 1);
                return { ok: true, currentDay: s.currentDay + (payload.delta ?? 1) };
            }

            case 'ADD_EXERCISE_TO_DAY': {
                const dayId = payload.dayId ?? s.currentDay;
                const isSession = payload.isSession ?? true;
                handlers.handleAddExercise(dayId, isSession);
                // Directly save via handleSaveNewExercise
                handlers.setAddingExerciseDayId(dayId);
                handlers.setAddingExerciseIsSession(isSession);
                return { ok: true, dayId };
            }

            case 'SAVE_NEW_EXERCISE': {
                const targetDay = payload.dayId ?? s.currentDay;
                handlers.handleSaveNewExercise(
                    payload.name,
                    payload.config || { type: 'strength', increment: 2.5 },
                    targetDay,
                    payload.isSession ?? true
                );
                await new Promise(r => setTimeout(r, 25));
                return { ok: true, name: payload.name, dayId: targetDay };
            }

            case 'RENAME_EXERCISE': {
                handlers.handleRenameExercise(
                    payload.dayId ?? s.currentDay,
                    payload.index ?? 0,
                    payload.newName,
                    payload.isSession ?? true
                );
                return { ok: true };
            }

            case 'REORDER_EXERCISE': {
                handlers.handleReorderExercise(
                    payload.dayId ?? s.currentDay,
                    payload.fromIndex ?? 0,
                    payload.toIndex ?? 1,
                    payload.isSession ?? true
                );
                return { ok: true };
            }

            case 'DELETE_EXERCISE': {
                handlers.handleDeleteExercise(
                    payload.dayId ?? s.currentDay,
                    payload.index ?? 0,
                    payload.isSession ?? true,
                    payload.identifier || null
                );
                // Confirm modal if opened
                return { ok: true, modalOpened: true };
            }

            case 'INSERT_REST_DAY': {
                handlers.handleInsertRestDay(payload.dayId ?? s.currentDay);
                return { ok: true };
            }

            case 'INSERT_PROGRAM_DAY': {
                handlers.handleInsertProgramDay(payload.dayId ?? s.currentDay, payload.sourceDayKey ?? 1);
                return { ok: true };
            }

            case 'RENAME_DAY': {
                handlers.handleRenameDay(payload.dayId ?? s.currentDay, payload.newName || 'Custom Day', payload.isSession ?? true);
                return { ok: true };
            }

            case 'MOVE_DAY': {
                handlers.handleMoveDay(payload.fromIndex ?? 1, payload.toIndex ?? 2);
                return { ok: true };
            }

            case 'CLEAR_PLANNED_EXERCISES': {
                handlers.handleClearPlannedExercises(payload.dayId ?? s.currentDay);
                return { ok: true };
            }

            case 'DELETE_LOG': {
                handlers.handleDeleteLog(payload.timestamp, payload.targetLog || null);
                return { ok: true };
            }

            case 'UPDATE_PROFILE': {
                await handlers.handleUpdateProfile(payload.lifts, payload.runProfile, payload.name);
                return { ok: true };
            }

            case 'REGENERATE_PROGRAM': {
                handlers.handleRegenerate(payload);
                return { ok: true };
            }

            case 'RECALIBRATE_ENGINE': {
                handlers.handleRecalibrateEngine();
                return { ok: true };
            }

            case 'ERASE_1ERM_HISTORY': {
                await handlers.handleErase1eRMHistory();
                return { ok: true };
            }

            case 'APPLY_OUTLIER_FIXES': {
                await handlers.handleApplyOutlierFixes(
                    payload.newUser1RM || s.user1RM,
                    new Set(payload.outlierTimestamps || []),
                    payload.rawCorrections || {}
                );
                return { ok: true };
            }

            case 'TRIGGER_AUTO_ADVANCE': {
                handlers.triggerAutoAdvanceCheck();
                return { ok: true };
            }

            case 'IMPORT_BACKUP_JSON': {
                handlers.handleImport(typeof payload.json === 'string' ? payload.json : JSON.stringify(payload.json));
                return { ok: true };
            }

            case 'TOGGLE_SETTINGS': {
                if (payload.fatigueEnabled !== undefined) handlers.setFatigueEnabled(Boolean(payload.fatigueEnabled));
                if (payload.weightSuggestionsEnabled !== undefined) handlers.setWeightSuggestionsEnabled(Boolean(payload.weightSuggestionsEnabled));
                if (payload.disableDailyCheckin !== undefined) await handlers.handleToggleDailyCheckin();
                return { ok: true };
            }

            case 'CLEAR_ANOMALIES': {
                runtimeAnomalies.length = 0;
                return { ok: true };
            }

            default:
                throw new Error(`Unknown Agent Bridge action: ${action}`);
        }
    };

    window.__AGENT_BRIDGE__ = {
        version: '1.0.0',
        getSnapshot,
        act,
        scanInvariants: () => scanInvariants(ctx.getState()),
        getAnomalies: () => [...runtimeAnomalies],
        clearAnomalies: () => { runtimeAnomalies.length = 0; }
    };
}

