import { IS_DEMO_MODE } from '../demoSandbox.js';
import { getSavedGymAvatarState, normalizeGender } from './avatarStore.js';
import { getCachedWorkoutMetrics } from './gymStatsEngine.js';

let latest;

// React replaces history and library arrays on edits. Identity is the cheap
// in-session revision. The worker verifies content across reloads.
export function requestGymMetrics(workoutHistory, exercisesMap, now, weight, sex = getSavedGymAvatarState().gender) {
    const bodyweight = Number(weight) || 75;
    const gender = normalizeGender(sex);
    const input = {workoutHistory, exercisesMap, now, bodyweight, gender};
    if (latest && Object.keys(input).every(k => latest.input[k] === input[k])) return latest.promise;
    latest?.cancel();

    let finish;
    let worker;
    let watchdog;
    const promise = new Promise(resolve => { finish = resolve; });
    const job = latest = {input, promise, cancel: () => settle(null)};
    function settle(result) {
        clearTimeout(watchdog);
        worker?.terminate();
        worker = null;
        finish(result);
    }
    function fallback() {
        worker?.terminate();
        if (job !== latest || window.isResetting) return settle(null);
        const { provenMaxes, physique } = getCachedWorkoutMetrics(workoutHistory, bodyweight, gender, exercisesMap, now);
        settle({ provenMaxes, physique });
    }
    // Bound structured-clone work per task and leave GPS tracks, photos and
    // unrelated analytics out of the worker message.
    function send(offset) {
        if (!worker || job !== latest) return;
        if (window.isResetting) return settle(null);
        try {
            const end = Math.min(workoutHistory.length, offset + 256);
            const batch = [];
            for (let i = offset; i < end; i++) {
                const log = workoutHistory[i];
                if (!log || log.isRun || log.isExcluded || log.status === 'pending') continue;
                const { exercise, name, type, timestamp, date, created_at, sets, exercises } = log;
                if (sets?.length || exercises?.length) {
                    batch.push({ exercise, name, type, timestamp, date, created_at, sets, exercises });
                }
            }
            worker.postMessage({batch, options: end === workoutHistory.length
                ? {bodyweight, gender, exercisesMap, now} : null});
            if (end < workoutHistory.length) setTimeout(() => send(end), 0);
        } catch { fallback(); }
    }
    function start() {
        if (IS_DEMO_MODE) return fallback();
        if (job !== latest || window.isResetting) return settle(null);
        try {
            worker = new Worker(new URL('./gymMetrics.worker.js', import.meta.url), {type:'module'});
            // Recover from a stalled webview storage request.
            watchdog = setTimeout(fallback, 15000);
            worker.onmessage = ({data}) => settle(data);
            worker.onerror = worker.onmessageerror = fallback;
            send(0);
        } catch { fallback(); }
    }
    if (window.requestIdleCallback) window.requestIdleCallback(start, {timeout: 750});
    else setTimeout(start, 32);
    return promise;
}
