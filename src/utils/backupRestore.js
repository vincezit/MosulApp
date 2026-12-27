const DATA_MIRRORS = [
    'pwa_session_id', 'pwa_logs_backup', 'pwa_current_day', 'pwa_true_day',
    'pwa_onboarding_step', 'pwa_peak_xp', 'pwa_total_xp', 'pwa_last_rest_xp_date',
    'pwa_user1rm_backup', 'pwa_program_backup', 'pwa_lifetime_stats_backup',
    'pwa_friends_backup', 'pwa_user_name_backup'
];

const COMMUNITY_MIRRORS = [
    'pwa_gym_removal_pending', 'pwa_gym_details', 'pwa_gym_visible', 'pwa_community_routes_local', 'pwa_route_efforts_local',
    'pwa_my_exercise_proposals', 'pwa_community_exercise_proposals', 'gym_avatar_state_self_v1',
    'gym_avatar_state_self_owner'
];

export async function assertRestoreAllowed(preferences) {
    const { value } = await preferences.get({ key: 'cloud_deletion_pending' });
    if (value === 'true') throw new Error('Complete pending account deletion before transferring an account.');
}

const PENDING = 'backup_restore_pending';
const COMMIT = 'backup_restore_commit';

function clearMirrors(local, transfer) {
    const keys = transfer ? [...DATA_MIRRORS, ...COMMUNITY_MIRRORS] : DATA_MIRRORS;
    for (const key of keys) local.removeItem(key);
    if (transfer) {
        for (let i = local.length - 1; i >= 0; i--) {
            const key = local.key(i);
            if (key?.startsWith('gym_avatar_state_cache_v1:') || key?.startsWith('strengthopti_gym_last_synced_g2')) {
                local.removeItem(key);
            }
        }
    }
}

// Keep the old keys in their original store until the training transaction commits.
// A matching marker in that transaction lets startup finish an interrupted transfer.
export async function recoverInterruptedRestore({ db, preferences, storage, local }) {
    const { value } = await preferences.get({ key: PENDING });
    if (value !== 'true') return;
    const stored = await storage.get();
    const journal = stored?.backupRestore;
    if (journal) {
        const { id, identity, hadKeys } = journal;
        if (!id || !identity || typeof hadKeys !== 'boolean') throw new Error('Invalid transfer state.');
        if (await db.getSetting(COMMIT) === id) {
            await assertRestoreAllowed(preferences);
            clearMirrors(local, true);
            await storage.set(identity);
            if (JSON.stringify(await storage.get()) !== JSON.stringify(identity)) {
                throw new Error('Account storage could not be verified.');
            }
        } else if (hadKeys) {
            const previous = { ...stored };
            delete previous.backupRestore;
            await storage.set(previous);
        } else {
            await storage.remove();
        }
    }
    await preferences.remove({ key: PENDING });
}

export async function restoreBackup(backup, services) {
    const { db, preferences, storage, local, prepareIdentityRestore } = services;
    const { identity } = backup;
    await assertRestoreAllowed(preferences);
    if ((await preferences.get({ key: PENDING })).value === 'true') {
        throw new Error('Restart to finish the previous transfer.');
    }
    const settings = { ...backup.settings };
    if (!identity) {
        for (const key of ['dbConsent', 'dbConsentVersion', 'friends']) {
            const value = await db.getSetting(key);
            if (value != null) settings[key] = value;
        }
        await assertRestoreAllowed(preferences);
        const mirrors = DATA_MIRRORS.map(key => [key, local.getItem(key)]);
        try {
            clearMirrors(local, false);
            await db.replaceTrainingData({ ...backup, settings });
        } catch (error) {
            for (const [key, value] of mirrors) {
                if (value !== null) local.setItem(key, value);
            }
            throw error;
        }
        return;
    }

    await prepareIdentityRestore();
    const previous = await storage.get();
    if (previous?.supabaseSession || previous?.backupRestore) {
        throw new Error('The previous session is still active.');
    }
    await assertRestoreAllowed(preferences);
    await preferences.set({ key: 'raid_sharing_consent', value: 'false' });
    const id = Array.from(crypto.getRandomValues(new Uint8Array(16))).join('-');
    const staged = { ...previous, backupRestore: { id, identity, hadKeys: previous != null } };
    await preferences.set({ key: PENDING, value: 'true' });
    try {
        await storage.set(staged);
        if (JSON.stringify(await storage.get()) !== JSON.stringify(staged)) {
            throw new Error('Account storage could not be verified.');
        }
        await assertRestoreAllowed(preferences);
        settings[COMMIT] = id;
        await db.replaceTrainingData({ ...backup, settings });
    } catch (error) {
        await recoverInterruptedRestore(services);
        throw error;
    }
    await recoverInterruptedRestore(services);
}
