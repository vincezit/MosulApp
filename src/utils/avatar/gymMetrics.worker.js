import { workoutMetricsKey, computeProvenMaxes, computeHypertrophyPhysique } from './gymStatsEngine.js';

// One replaceable derived snapshot. Raw history and the serialized key stay in memory.
function snapshot(key, metrics) {
    return new Promise((resolve, reject) => {
        const open = indexedDB.open('gym_metrics', 1);
        open.onupgradeneeded = () => open.result.createObjectStore('metrics');
        open.onerror = open.onblocked = reject;
        open.onsuccess = () => {
            const db = open.result;
            const tx = db.transaction('metrics', metrics ? 'readwrite' : 'readonly');
            const store = tx.objectStore('metrics');
            const req = metrics ? store.put({key, metrics}, 'latest') : store.get('latest');
            tx.oncomplete = () => resolve(req.result?.key === key ? req.result.metrics : null);
            tx.onabort = reject;
            db.close();
        };
    });
}

const workoutHistory = [];
self.onmessage = async ({data: {batch, options}}) => {
    workoutHistory.push(...batch);
    if (!options) return;
    const {bodyweight, gender, exercisesMap, now} = options;
    let key;
    try {
        const serialized = workoutMetricsKey(workoutHistory, bodyweight, gender, exercisesMap, now);
        const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(serialized));
        key = Array.from(new Uint8Array(digest)).join('.');
        const cached = await snapshot(key);
        if (cached?.physique && cached.provenMaxes) {
            self.postMessage(cached);
            return;
        }
    } catch { /* Storage and Web Crypto may be unavailable in private webviews. */ }
    const metrics = {
        provenMaxes: computeProvenMaxes(workoutHistory, exercisesMap),
        physique: computeHypertrophyPhysique(workoutHistory, options),
    };
    if (key) await snapshot(key, metrics).catch(() => {});
    self.postMessage(metrics);
};
