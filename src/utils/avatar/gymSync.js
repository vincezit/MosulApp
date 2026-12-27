import { getLocalPubkey, hasSocialConsent, saveGymAvatarState } from '../supabase.js';
import { serializeGymAvatarState, getLastSyncedGymToken, setLastSyncedGymToken } from './avatarStore.js';

// Serialize writes even when navigation unmounts the editor mid-request. A delayed
// response must never replace a newer snapshot or acknowledge a cache-only save.
let pending = Promise.resolve();
export function queueGymSync(profile) {
    const token = serializeGymAvatarState(profile);
    if (!token) return Promise.resolve(false);
    pending = pending.catch(() => false).then(async () => {
        if (!await hasSocialConsent()) return false;
        const id = await getLocalPubkey();
        if (!id) return false;
        if (token === getLastSyncedGymToken(id)) return true;
        const saved = await saveGymAvatarState(id, token);
        if (saved !== token) return false;
        setLastSyncedGymToken(token, id);
        return true;
    });
    return pending;
}

export function watchGymSync(profile) {
    let closed = false;
    let timer;
    let delay = 10000;
    const run = async () => {
        clearTimeout(timer);
        if (!await hasSocialConsent() || closed) return;
        const ok = await queueGymSync(profile).catch(() => false);
        if (!ok && !closed) {
            clearTimeout(timer);
            timer = setTimeout(run, delay);
            delay = Math.min(delay * 2, 300000);
        }
    };
    window.addEventListener('online', run);
    run();
    return () => {
        closed = true;
        clearTimeout(timer);
        window.removeEventListener('online', run);
    };
}
