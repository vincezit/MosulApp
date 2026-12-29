import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

// All identities, credential stores and server responses are synthetic.
const memory = new Map();
globalThis.localStorage = {
    getItem: key => memory.get(key) ?? null,
    setItem: (key, value) => memory.set(key, String(value)),
    removeItem: key => memory.delete(key),
    key: i => [...memory.keys()][i] ?? null,
    get length() { return memory.size; }
};
globalThis.window = { crypto: webcrypto, localStorage };
globalThis.fetch = () => { throw new Error('Tests must stay offline'); };
const { Preferences } = await import('@capacitor/preferences');
const { storage, createProtectedStore } = await import('../src/utils/storage.js');
const {
    supabase, setCommunityAccess, hasSocialConsent, isCloudDeletionPending, deleteCloudAccount, clearIdentityCache,
    getIdentity, getLocalPubkey, publishStats, hasPendingGymRemoval, prepareIdentityRestore,
    getGymClan, getOwnGym, searchProfiles, getTierLifters, syncFriends, fetchFriendGymState
} = await import('../src/utils/supabase.js');

const pk = '1'.repeat(64);
const other = '2'.repeat(64);
const claim = 'a'.repeat(32);
const user = { id: 'auth-1', user_metadata: { pubkey: pk, claim_secret: claim } };
const tokens = { access_token: 'test-access', refresh_token: 'test-refresh' };
const credentials = { nostrKeys: { pk }, supabaseKeys: { password: claim } };
const stats = { name: 'Test', level: 2, leagueTier: 'Bronze' };
let active, listener, signouts = 0, created = 0;
const consent = enabled => Preferences.set({ key: 'raid_sharing_consent', value: String(enabled) });
Object.assign(supabase.auth, {
    onAuthStateChange: fn => { listener = fn; },
    getSession: async () => ({ data: { session: active }, error: null }),
    getUser: async () => ({ data: { user: active?.user }, error: null }),
    signOut: async () => { signouts++; active = null; return { error: null }; },
    updateUser: async () => ({ data: { user }, error: null }),
    setSession: async session => {
        assert.deepEqual(session, tokens);
        active = { ...tokens, user };
        return { data: { session: active } };
    },
    signInAnonymously: async ({ options }) => {
        assert.deepEqual(options.data, user.user_metadata);
        created++;
        active = { ...tokens, user };
        return { data: { session: active } };
    }
});
const newAccount = async () => {
    memory.clear();
    clearIdentityCache();
    await storage.set(credentials);
    active = { ...tokens, user };
    await consent(true);
    setCommunityAccess(true);
    assert.equal(await getIdentity(), pk);
};

const encrypted = new Map();
let denied = true;
const secure = createProtectedStore({
    get: async ({ key }) => ({ value: encrypted.get(key) ?? null }),
    set: async ({ key, value }) => {
        if (denied) throw new Error('Keystore unavailable');
        encrypted.set(key, value);
    },
    remove: async ({ key }) => encrypted.delete(key)
}, localStorage);
localStorage.setItem('test', 'old');
await assert.rejects(secure.getItem('test'));
assert.equal(localStorage.getItem('test'), 'old');
denied = false;
const [legacy] = await Promise.all([secure.getItem('test'), secure.setItem('test', 'new')]);
assert.equal(legacy, 'old');
assert.equal(localStorage.getItem('test'), null);
assert.equal(await secure.getItem('test'), 'new');
await secure.removeItem('test');
assert.equal(await secure.getItem('test'), null);
console.log('PASS protected storage migration preserves credentials on failure and serializes refresh');

active = null;
const keys = await Promise.all([getLocalPubkey(), getLocalPubkey(), getLocalPubkey()]);
assert.equal(new Set(keys).size, 1);
assert.equal((await storage.get()).nostrKeys.pk, keys[0]);
assert.equal(await deleteCloudAccount(), true);
assert.equal(created + signouts, 0);
assert.equal(await storage.get(), null);
console.log('PASS local-only reset requires no network account or sign-in');

await newAccount();
const calls = [];
supabase.from = table => { throw new Error('Unexpected raw table read ' + table); };
supabase.rpc = async (name, args) => {
    calls.push({ name, ...args });
    return { data: [{ pubkey: args.p_search === pk ? pk : other, gym_id: 'gym', is_gym_visible: true,
        name: 'Test', stats_payload: { level: 2, leagueTier: 'Bronze' } }] };
};
assert.equal((await getOwnGym(pk)).gym_id, 'gym');
assert.equal((await getGymClan('gym', pk))[0].pubkey, other);
assert.equal((await searchProfiles(other, pk))[0].pubkey, other);
await getTierLifters('Bronze', pk);
assert.equal(calls.length, 4);
assert.ok(calls.every(call => call.name === 'search_masked_profiles' && call.p_self_pubkey === pk));
assert.deepEqual([calls[0].p_search, calls[1].p_gym_id, calls[2].p_search, calls[3].p_tier],
    [pk, 'gym', other, 'Bronze']);
const cacheKey = 'gym_avatar_state_cache_v1:' + other;
localStorage.setItem(cacheKey, JSON.stringify({ v: 1, hc: {} }));
supabase.from = () => ({ select: () => ({
    eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }),
    in: () => ({ data: [], error: null, order: () => ({ data: [] }) })
}) });
assert.equal(await fetchFriendGymState(other), null);
assert.equal(localStorage.getItem(cacheKey), null);
assert.deepEqual(await syncFriends([other], [], { [other]: { name: 'Old name', level: 55 } }), {});
console.log('PASS discovery uses masked RPCs and removed friends lose cached details');

let failWrite = false;
let registered = false;
const writes = [];
supabase.from = table => {
    if (table === 'league_standings') return {
        upsert: async () => { writes.push('standing'); return { error: null }; }
    };
    assert.equal(table, 'profiles');
    return {
        update: payload => ({ eq: () => ({ select: async () => {
            writes.push(payload);
            if (failWrite) return { data: null, error: { code: '42501' } };
            return { data: registered ? [{ pubkey: pk }] : [] };
        } }) }),
        insert: () => ({ select: async () => {
            registered = true;
            writes.push('insert');
            return { data: [{ pubkey: pk }] };
        } })
    };
};
assert.equal(await publishStats(stats, { id: 'gym', name: 'Local' }, true), true);
assert.deepEqual(writes.slice(1), ['insert', 'standing']);
assert.equal(writes[0].gym_id, 'gym');
failWrite = true;
assert.equal(await publishStats(stats, null, false), false);
assert.equal(hasPendingGymRemoval(), true);
assert.equal(localStorage.getItem('pwa_gym_details'), null);
clearIdentityCache();
assert.equal(await hasSocialConsent(), false);
setCommunityAccess(true);
failWrite = false;
assert.equal(await publishStats(stats), true);
assert.equal(hasPendingGymRemoval(), false);
const scrub = writes.at(-2);
assert.deepEqual([scrub.gym_id, scrub.gym_name, scrub.is_gym_visible], [null, null, false]);
console.log('PASS first registration precedes standings and failed gym removal retries after restart');

window.isRestoringBackup = true;
assert.equal(await hasSocialConsent(), false);
const signOut = supabase.auth.signOut;
supabase.auth.signOut = async () => ({ error: new Error('offline') });
await assert.rejects(prepareIdentityRestore());
assert.equal((await storage.get()).supabaseSession.access_token, tokens.access_token);
supabase.auth.signOut = async () => ({ error: null }); // SDK reports success but session remains.
await assert.rejects(prepareIdentityRestore());
supabase.auth.signOut = signOut;
await prepareIdentityRestore();
listener('TOKEN_REFRESHED', { ...tokens, user });
await new Promise(resolve => setImmediate(resolve));
assert.deepEqual(await storage.get(), credentials);
window.isRestoringBackup = false;
await Preferences.set({ key: 'backup_restore_pending', value: 'true' });
assert.equal(await hasSocialConsent(), false);
await Preferences.remove({ key: 'backup_restore_pending' });
console.log('PASS restore refuses sign-out errors and stale sessions, and suppresses late auth events');

await newAccount();
let attempts = 0;
let fallback = false;
supabase.from = () => { fallback = true; throw new Error('No fallback allowed'); };
supabase.rpc = async (name, args) => {
    assert.equal(name, 'delete_my_cloud_account');
    assert.deepEqual(args, { p_pubkey: pk });
    attempts++;
    return attempts === 1 ? { data: true, error: { code: '42501' } } : { data: attempts >= 3 };
};
const before = await storage.get();
assert.deepEqual(await Promise.all([deleteCloudAccount(), deleteCloudAccount()]), [false, false]);
assert.equal(attempts, 1);
assert.equal(await hasSocialConsent(), false);
assert.equal(await isCloudDeletionPending(), true);
assert.equal(await publishStats(stats), false);
assert.deepEqual(await storage.get(), before);
active = null;
assert.equal(await deleteCloudAccount(), false);
assert.equal(active.user.id, user.id);
assert.equal(await isCloudDeletionPending(), true);
assert.equal(fallback, false);
supabase.auth.signOut = async () => ({ error: new Error('offline') });
assert.equal(await deleteCloudAccount(), false);
assert.equal(attempts, 3);
assert.equal(await isCloudDeletionPending(), true);
supabase.auth.signOut = signOut;
assert.equal(await deleteCloudAccount(), true);
assert.equal(attempts, 3);
assert.equal(await storage.get(), null);
assert.equal(await isCloudDeletionPending(), false);
assert.equal(await hasSocialConsent(), false);
console.log('PASS deletion requires explicit server confirmation and cleanup retries retain the recovery key');

active = null;
await storage.set(credentials);
assert.equal(await deleteCloudAccount(), true);
assert.equal(created, 1);
assert.equal(await storage.get(), null);
assert.equal(await hasSocialConsent(), false);
console.log('PASS recovery-only deletion uses the existing claim without re-enabling sharing');

await newAccount();
const { voteCommunityExercise, getPendingCommunityExercises } = await import('../src/utils/supabase.js');
const legacyProposal = {
    id: 'legacy-1', name: 'Legacy Cable Press Variation', status: 'pending', approvals: 2,
    rejections: 0, submitted_by: other, voters: [other, '3'.repeat(64)], voter_calibrations: [],
    muscles: { chest: 100 }, cns: 0.6, axial: 0.1, scalar: 0.7
};
const proposalCache = 'pwa_community_exercise_proposals';
localStorage.setItem(proposalCache, JSON.stringify([legacyProposal]));
let refusedVotes = 0;
supabase.rpc = async name => {
    assert.equal(name, 'cast_exercise_jury_vote');
    refusedVotes++;
    return { data: { error: 'jury_history_incomplete' } };
};
const held = { ...legacyProposal, jury_history_incomplete: true };
supabase.from = () => ({ select: () => ({ eq: () => ({ order: () => ({
    limit: async () => ({ data: [held] })
}) }) }) });
assert.deepEqual(await getPendingCommunityExercises(), []);
assert.equal((await voteCommunityExercise(legacyProposal.id, 'approve', pk)).error, 'jury_history_incomplete');
assert.deepEqual(JSON.parse(localStorage.getItem(proposalCache)), [legacyProposal]);
localStorage.setItem(proposalCache, JSON.stringify([held]));
assert.equal((await voteCommunityExercise(held.id, 'reject', pk)).error, 'jury_history_incomplete');
assert.equal(refusedVotes, 1);
console.log('PASS held legacy proposals stay outside the jury queue and refused votes leave cached totals unchanged');
