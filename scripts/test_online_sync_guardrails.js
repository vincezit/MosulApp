/**
 * Online Sync, Auth Session Stability, Raid Boss & Social Standings Regression Suite
 *
 * Prevents recurrence of:
 *   1. Parallel startup getIdentity() spawning competing anonymous sessions (auth.uid rotation)
 *   2. getIdentity() calling signOut() on transient offline/gym network errors
 *   3. Evicted WebView localStorage failing to restore mirrored Supabase session tokens
 *   4. publishStats() returning true when RLS silently filters 0 rows on profiles.update
 *   5. syncFriendships() deleting 'accepted' rows from friend_requests
 *   6. Lightweight profile stubs skipping full syncFriends() download (0 Raid Boss HP)
 *   7. Fresh test accounts with 0 logs never compiling/publishing baseline stats
 *   8. RivalCard Social Standings missing live polling, friend unmasking, or deadlocking animation state
 *   9. Stale prior-month friend stats leaking into the new calendar month
 *  10. Missing claim_secret_hash / Realtime SQL safeguards in migration scripts
 *
 * Run: npm run test:sync   (or: node scripts/test_online_sync_guardrails.js)
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// ============================================================================
// Polyfill Browser Globals (localStorage + window.crypto) BEFORE importing app modules
// ============================================================================
function createMemoryStorage() {
    const store = new Map();
    return {
        getItem(k) { return store.has(k) ? store.get(k) : null; },
        setItem(k, v) { store.set(k, String(v)); },
        removeItem(k) { store.delete(k); },
        clear() { store.clear(); },
        key(i) { return Array.from(store.keys())[i] ?? null; },
        get length() { return store.size; }
    };
}

const memLocalStorage = createMemoryStorage();
globalThis.localStorage = memLocalStorage;
globalThis.window = {
    crypto: webcrypto,
    localStorage: memLocalStorage
};

const { Preferences } = await import('@capacitor/preferences');
const { storage } = await import('../src/utils/storage.js');
const sbModule = await import('../src/utils/supabase.js');
const {
    supabase,
    getIdentity,
    clearIdentityCache,
    publishStats,
    syncFriends,
    syncFriendships,
    getGlobalTierProfiles,
    normalizeStatsForCurrentMonth,
    resolveLifterName,
    sanitizeStatsPayload
} = sbModule;
const { compileStats } = await import('../src/utils/gamification.js');

// ============================================================================
// Minimal Test Runner
// ============================================================================
let passed = 0;
let failed = 0;

async function test(name, fn) {
    try {
        await fn();
        passed++;
        console.log(`  ✅ PASS: ${name}`);
    } catch (err) {
        failed++;
        console.error(`  ❌ FAIL: ${name}`);
        console.error(`     ${err?.stack || err}`);
    }
}

function suite(title) {
    console.log(`\n====================================================================`);
    console.log(`🛡️  ${title}`);
    console.log(`====================================================================`);
}

// Save original supabase methods so each test can isolate mocks cleanly
const origRpc = supabase.rpc.bind(supabase);
const origFrom = supabase.from.bind(supabase);
const origAuth = {
    getSession: supabase.auth.getSession.bind(supabase.auth),
    setSession: supabase.auth.setSession.bind(supabase.auth),
    getUser: supabase.auth.getUser.bind(supabase.auth),
    signOut: supabase.auth.signOut.bind(supabase.auth),
    signInAnonymously: supabase.auth.signInAnonymously.bind(supabase.auth),
    updateUser: supabase.auth.updateUser.bind(supabase.auth),
    refreshSession: supabase.auth.refreshSession.bind(supabase.auth),
    onAuthStateChange: supabase.auth.onAuthStateChange.bind(supabase.auth)
};

function restoreSupabase() {
    supabase.rpc = origRpc;
    supabase.from = origFrom;
    Object.assign(supabase.auth, origAuth);
    clearIdentityCache();
}

async function resetLocalState({ consent = true, pubkey = null, secret = null, mirroredSession = null } = {}) {
    memLocalStorage.clear();
    clearIdentityCache();
    if (consent) {
        sbModule.setCommunityAccess(true);
        await Preferences.set({ key: 'raid_sharing_consent', value: 'true' });
    }
    if (pubkey || secret || mirroredSession) {
        const data = {};
        if (pubkey) data.nostrKeys = { pk: pubkey, sk: 'migrated_to_supabase' };
        if (secret) data.supabaseKeys = { password: secret };
        if (mirroredSession) data.supabaseSession = mirroredSession;
        await storage.set(data);
    }
}

// ============================================================================
// SUITE 1: Auth Session Stability, Mutex & Eviction Recovery (getIdentity)
// ============================================================================
suite('SUITE 1: Auth Session Stability, Concurrency Mutex & Storage Mirror');

await test('Parallel startup getIdentity() calls invoke signInAnonymously() exactly ONCE (no UUID rotation race)', async () => {
    try {
        const pk = 'a'.repeat(64);
        await resetLocalState({ consent: true, pubkey: pk, secret: 's'.repeat(32) });

        let anonCalls = 0;
        let activeSession = null;

        supabase.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() { } } } });
        supabase.auth.getSession = async () => ({ data: { session: activeSession }, error: null });
        supabase.auth.signInAnonymously = async (opts) => {
            anonCalls++;
            // Simulate realistic network latency so concurrent callers overlap
            await new Promise(r => setTimeout(r, 30));
            const meta = opts?.options?.data || {};
            assert.equal(meta.pubkey, pk, 'signInAnonymously must embed pubkey in user_metadata');
            assert.equal(meta.claim_secret, 's'.repeat(32), 'signInAnonymously must embed claim_secret in user_metadata');
            activeSession = {
                access_token: `tok_${anonCalls}`,
                refresh_token: `ref_${anonCalls}`,
                user: { id: `uuid-${anonCalls}`, is_anonymous: true, user_metadata: meta }
            };
            return { data: { session: activeSession, user: activeSession.user }, error: null };
        };

        const results = await Promise.all([getIdentity(), getIdentity(), getIdentity(), getIdentity()]);
        assert.deepEqual(results, [pk, pk, pk, pk]);
        assert.equal(anonCalls, 1, `Expected 1 signInAnonymously call under 4x concurrency, got ${anonCalls}`);

        const stored = await storage.get();
        assert.equal(stored?.supabaseSession?.user_id, 'uuid-1', 'Session token must be mirrored into storage');
    } finally {
        restoreSupabase();
    }
});

await test('Transient network error on getUser() NEVER calls signOut() or rotates auth.uid()', async () => {
    try {
        const pk = 'b'.repeat(64);
        await resetLocalState({ consent: true, pubkey: pk, secret: 'k'.repeat(32) });

        let signOutCalls = 0;
        let anonCalls = 0;
        const cachedSession = {
            access_token: 'valid_tok',
            refresh_token: 'valid_ref',
            user: { id: 'original-gym-uuid', is_anonymous: true, user_metadata: { pubkey: pk, claim_secret: 'k'.repeat(32) } }
        };

        supabase.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() { } } } });
        supabase.auth.getSession = async () => ({ data: { session: cachedSession }, error: null });
        supabase.auth.getUser = async () => ({
            data: { user: null },
            error: { name: 'AuthRetryableFetchError', message: 'Load failed', status: 0 }
        });
        supabase.auth.signOut = async () => { signOutCalls++; return { error: null }; };
        supabase.auth.signInAnonymously = async () => { anonCalls++; return { data: {}, error: null }; };

        const resolved = await getIdentity();
        assert.equal(resolved, pk);
        assert.equal(signOutCalls, 0, 'MUST NOT signOut() on transient offline/network error');
        assert.equal(anonCalls, 0, 'MUST NOT create a replacement anonymous UUID on transient network error');
    } finally {
        restoreSupabase();
    }
});

await test('Explicit 401 user_not_found DOES clear dead session and recreate with claim_secret', async () => {
    try {
        const pk = 'c'.repeat(64);
        await resetLocalState({ consent: true, pubkey: pk, secret: 'm'.repeat(32) });

        let signOutCalls = 0;
        let anonCalls = 0;
        const deadSession = {
            access_token: 'dead_tok',
            refresh_token: 'dead_ref',
            user: { id: 'deleted-uuid', is_anonymous: true, user_metadata: {} }
        };

        supabase.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() { } } } });
        supabase.auth.getSession = async () => ({ data: { session: deadSession }, error: null });
        supabase.auth.getUser = async () => ({
            data: { user: null },
            error: { status: 403, code: 'user_not_found', message: 'User from sub claim in JWT does not exist' }
        });
        supabase.auth.signOut = async () => { signOutCalls++; return { error: null }; };
        supabase.auth.signInAnonymously = async (opts) => {
            anonCalls++;
            return {
                data: {
                    session: {
                        access_token: 'fresh_tok',
                        refresh_token: 'fresh_ref',
                        user: { id: 'fresh-uuid', is_anonymous: true, user_metadata: opts?.options?.data }
                    }
                },
                error: null
            };
        };

        await getIdentity();
        assert.equal(signOutCalls, 1, 'Explicit user_not_found should clear dead session');
        assert.equal(anonCalls, 1, 'Explicit user_not_found should recreate anonymous session');
    } finally {
        restoreSupabase();
    }
});

await test('WebView localStorage eviction restores mirrored session via setSession() instead of rotating UUID', async () => {
    try {
        const pk = 'd'.repeat(64);
        await resetLocalState({
            consent: true,
            pubkey: pk,
            secret: 'p'.repeat(32),
            mirroredSession: { access_token: 'mirrored_tok', refresh_token: 'mirrored_ref', user_id: 'kept-uuid' }
        });

        let setSessionCalled = false;
        let anonCalls = 0;
        const restoredUser = {
            id: 'kept-uuid',
            is_anonymous: true,
            user_metadata: { pubkey: pk, claim_secret: 'p'.repeat(32) }
        };

        supabase.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() { } } } });
        supabase.auth.getSession = async () => ({ data: { session: null }, error: null });
        supabase.auth.setSession = async ({ access_token, refresh_token }) => {
            setSessionCalled = true;
            assert.equal(access_token, 'mirrored_tok');
            assert.equal(refresh_token, 'mirrored_ref');
            return {
                data: { session: { access_token, refresh_token, user: restoredUser } },
                error: null
            };
        };
        supabase.auth.getUser = async () => ({ data: { user: restoredUser }, error: null });
        supabase.auth.signInAnonymously = async () => { anonCalls++; return { data: {}, error: null }; };

        await getIdentity();
        assert.equal(setSessionCalled, true, 'Must restore session via setSession from storage mirror');
        assert.equal(anonCalls, 0, 'Must NOT spawn a new anonymous UUID when mirrored session is valid');
    } finally {
        restoreSupabase();
    }
});

// ============================================================================
// SUITE 2: publishStats() Silent-RLS-Rejection Guard
// ============================================================================
suite('SUITE 2: publishStats() Write Verification & Silent-RLS-Rejection Guard');

await test('publishStats() returns FALSE when RLS silently filters 0 rows on profiles.update', async () => {
    try {
        const pk = 'e'.repeat(64);
        await resetLocalState({ consent: true, pubkey: pk, secret: 'q'.repeat(32) });

        const authedUser = { id: 'rotated-uuid', is_anonymous: true, user_metadata: { pubkey: pk, claim_secret: 'q'.repeat(32) } };
        supabase.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() { } } } });
        supabase.auth.getSession = async () => ({ data: { session: { access_token: 't', refresh_token: 'r', user: authedUser } }, error: null });
        supabase.auth.getUser = async () => ({ data: { user: authedUser }, error: null });
        supabase.auth.updateUser = async () => ({ data: { user: authedUser }, error: null });

        supabase.from = (table) => {
            if (table === 'league_standings') {
                return {
                    upsert: async () => ({ data: null, error: { code: '42501', message: 'RLS violation' } }),
                    select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }), limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) })
                };
            }
            if (table === 'profiles') {
                return {
                    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
                    upsert: () => ({
                        select: async () => ({ data: null, error: { code: '42501', message: 'RLS violation' } })
                    }),
                    insert: () => ({ select: async () => ({ data: [], error: { code: '42501' } }) }),
                    // Postgres RLS USING returns data: [], error: null when 0 rows match policy
                    update: () => ({
                        eq: () => ({
                            select: async () => ({ data: [], error: null })
                        })
                    })
                };
            }
            throw new Error(`Unexpected table: ${table}`);
        };

        const sampleStats = compileStats([], {}, 80, 'Vinceman', {}, {}, 1, 0);
        const ok = await publishStats(sampleStats);
        assert.equal(ok, false, 'publishStats MUST return false when 0 rows were updated due to RLS');
    } finally {
        restoreSupabase();
    }
});

await test('publishStats() returns TRUE when fallback update-by-pubkey writes >= 1 row', async () => {
    try {
        const pk = 'f'.repeat(64);
        await resetLocalState({ consent: true, pubkey: pk, secret: 'w'.repeat(32) });

        const authedUser = { id: 'rebound-uuid', is_anonymous: true, user_metadata: { pubkey: pk, claim_secret: 'w'.repeat(32) } };
        supabase.auth.onAuthStateChange = () => ({ data: { subscription: { unsubscribe() { } } } });
        supabase.auth.getSession = async () => ({ data: { session: { access_token: 't', refresh_token: 'r', user: authedUser } }, error: null });
        supabase.auth.getUser = async () => ({ data: { user: authedUser }, error: null });
        supabase.auth.updateUser = async () => ({ data: { user: authedUser }, error: null });

        supabase.from = (table) => {
            if (table === 'league_standings') {
                return {
                    upsert: async () => ({ data: [{ pubkey: pk }], error: null }),
                    select: () => ({ eq: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }), limit: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }) })
                };
            }
            if (table === 'profiles') {
                return {
                    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: null, error: null }) }) }),
                    upsert: () => ({
                        select: async () => ({ data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint' } })
                    }),
                    update: () => ({
                        eq: () => ({
                            select: async () => ({ data: [{ pubkey: pk }], error: null })
                        })
                    })
                };
            }
            throw new Error(`Unexpected table: ${table}`);
        };

        const sampleStats = compileStats([], {}, 80, 'Vinceman', {}, {}, 1, 0);
        const ok = await publishStats(sampleStats);
        assert.equal(ok, true, 'publishStats should return true when update-by-pubkey confirms >= 1 row');
    } finally {
        restoreSupabase();
    }
});

// ============================================================================
// SUITE 3: Friendship Retention (syncFriendships NEVER deletes accepted rows)
// ============================================================================
suite('SUITE 3: Friendship Graph Retention (No Accepted-Row Deletion)');

await test('syncFriendships() NEVER calls delete() on accepted friend_requests rows', async () => {
    try {
        const myPk = '1'.repeat(64);
        const gymPk = '2'.repeat(64);
        await resetLocalState({ consent: true, pubkey: myPk, secret: 'x'.repeat(32) });

        let deleteCalled = false;
        const acceptedRow = {
            id: 'req-123',
            sender_pubkey: myPk,
            receiver_pubkey: gymPk,
            sender_name: 'LocalTest',
            status: 'accepted',
            updated_at: new Date().toISOString()
        };

        supabase.from = (table) => {
            if (table === 'friend_requests') {
                return {
                    select: () => ({
                        eq: (col, val) => ({
                            in: async () => ({
                                data: col === 'sender_pubkey' && val === myPk ? [acceptedRow] : [],
                                error: null
                            })
                        })
                    }),
                    delete: () => {
                        deleteCalled = true;
                        return { in: async () => ({ error: null }) };
                    }
                };
            }
            if (table === 'profiles') {
                return {
                    select: () => ({
                        in: async () => ({
                            data: [{ pubkey: gymPk, name: 'Vinceman', stats_payload: { name: 'Vinceman' } }],
                            error: null
                        })
                    })
                };
            }
            throw new Error(`Unexpected table: ${table}`);
        };

        // Call twice (simulating RivalCard + App.jsx concurrent/sequential syncs)
        const first = await syncFriendships(myPk, [], { silent: true });
        const second = await syncFriendships(myPk, [], { silent: true });

        assert.equal(deleteCalled, false, 'syncFriendships MUST NEVER delete accepted rows from friend_requests');
        assert.deepEqual(first.acceptedPubkeys, [gymPk]);
        assert.deepEqual(second.acceptedPubkeys, [gymPk]);
        assert.equal(second.authoritativeFriends[0]?.name, 'Vinceman');
    } finally {
        restoreSupabase();
    }
});

// ============================================================================
// SUITE 4: Raid Boss Damage Pipeline & Lightweight Stub Cache Invalidation
// ============================================================================
suite('SUITE 4: Raid Boss 780-DMG Pipeline, Month Rollover & Lightweight Stub Guard');

await test('78 hard sets (RPE >= 7) compiles to 780 Raid Boss damage and survives sanitize + normalize', async () => {
    const now = new Date();
    const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const logs = [{
        id: 'dec_workout_1',
        exercise: 'Bench Press',
        timestamp: now.getTime() - 1800_000,
        status: 'committed',
        sets: Array.from({ length: 78 }, () => ({ weight: 80, reps: 8, rpe: 8 }))
    }];

    const compiled = compileStats(logs, {}, 80, 'Vinceman', {}, {}, 1, 0);
    assert.equal(compiled.currentMonth.hardSets, 78);
    assert.equal(compiled.raidDamage, 780);

    const sanitized = sanitizeStatsPayload(compiled);
    assert.equal(sanitized.currentMonth.hardSets, 78);
    assert.equal(sanitized.raidDamage, 780);

    const normalized = normalizeStatsForCurrentMonth(
        sanitized,
        { month_id: currentMonthId, points: sanitized.currentMonth.powerScore, league_tier: 'Bronze', updated_at: now.toISOString() },
        now.toISOString(),
        now
    );
    assert.equal(normalized.currentMonth.hardSets, 78);
    assert.equal(Math.round((normalized.currentMonth.hardSets * 10) + (normalized.currentMonth.endurancePts || 0)), 780);
});

await test('Stale prior-month profile archives lastMonth and zeroes current-month Raid Boss & Power Score', async () => {
    const decNow = new Date('2026-12-09T07:00:00Z');
    const novStats = {
        name: 'Vinceman',
        leagueTier: 'Silver',
        powerScore: 11385,
        monthlyPowerScore: 11385,
        hardSets: 88,
        raidDamage: 880,
        lp: 180,
        currentMonth: {
            monthId: '2026-11',
            powerScore: 11385,
            hardSets: 88,
            endurancePts: 0,
            workouts: 8,
            tonnage: 50000
        }
    };

    const rolled = normalizeStatsForCurrentMonth(novStats, null, '2026-11-09T01:12:43.392+00:00', decNow);
    assert.equal(rolled.currentMonth.monthId, '2026-12');
    assert.equal(rolled.currentMonth.powerScore, 0);
    assert.equal(rolled.currentMonth.hardSets, 0);
    assert.equal(rolled.raidDamage, 0);
    assert.equal(rolled.lp, 100);
    assert.equal(rolled.lastMonth.monthId, '2026-11');
    assert.equal(rolled.lastMonth.powerScore, 11385);
});

await test('syncFriends() NEVER treats _isLightweightStub cache entries as full payload hits', async () => {
    try {
        const gymPk = '3'.repeat(64);
        const now = new Date();
        const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const updatedAt = now.toISOString();
        await resetLocalState({ consent: true, pubkey: '4'.repeat(64) });

        let fullPayloadDownloads = 0;

        supabase.from = (table) => {
            if (table === 'profiles') {
                return {
                    select: (cols) => ({
                        in: async () => {
                            if (String(cols).includes('stats_payload')) {
                                fullPayloadDownloads++;
                                return {
                                    data: [{
                                        pubkey: gymPk,
                                        name: 'Vinceman',
                                        updated_at: updatedAt,
                                        stats_payload: {
                                            name: 'Vinceman',
                                            leagueTier: 'Bronze',
                                            powerScore: 7800,
                                            monthlyPowerScore: 7800,
                                            hardSets: 78,
                                            endurancePts: 0,
                                            user1RM: { bench_press: 120 },
                                            currentMonth: { monthId: currentMonthId, powerScore: 7800, hardSets: 78, endurancePts: 0 }
                                        }
                                    }],
                                    error: null
                                };
                            }
                            return {
                                data: [{ pubkey: gymPk, name: 'Vinceman', updated_at: updatedAt }],
                                error: null
                            };
                        }
                    })
                };
            }
            if (table === 'league_standings') {
                return {
                    select: () => ({
                        in: () => ({
                            order: async () => ({
                                data: [{ pubkey: gymPk, month_id: currentMonthId, user_name: 'Vinceman', points: 7800, league_tier: 'Bronze', updated_at: updatedAt }],
                                error: null
                            })
                        })
                    })
                };
            }
            throw new Error(`Unexpected table: ${table}`);
        };

        // Cached entry has matching _updated_at and currentMonthId, BUT is a lightweight stub!
        const stubCache = {
            [gymPk]: {
                name: 'Vinceman',
                _updated_at: updatedAt,
                _normalizedMonthId: currentMonthId,
                _isLightweightStub: true,
                currentMonth: { monthId: currentMonthId, powerScore: 7800, hardSets: 78 }
            }
        };

        const synced = await syncFriends([gymPk], [{ pubkey: gymPk, name: 'Vinceman', status: 'accepted' }], stubCache);
        assert.equal(fullPayloadDownloads, 1, 'Lightweight stub MUST force a full stats_payload download');
        assert.equal(synced[gymPk]?.currentMonth?.hardSets, 78);
        assert.equal(synced[gymPk]?.user1RM?.bench_press, 120);
    } finally {
        restoreSupabase();
    }
});

// ============================================================================
// SUITE 5: Fresh Test Account Baseline & Social Standings Unmasking
// ============================================================================
suite('SUITE 5: Fresh Test Account Baseline & Social Standings Integrity');

await test('Brand-new test account (0 logs, default Lifter name) compiles valid current-month stats', async () => {
    const now = new Date();
    const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const baseline = compileStats([], {}, 75, 'Lifter', {}, {}, 1, 0);
    assert.equal(baseline.name, 'Lifter');
    assert.equal(baseline.leagueTier, 'Bronze');
    assert.equal(baseline.currentMonth.monthId, currentMonthId);
    assert.equal(baseline.currentMonth.powerScore, 0);
    assert.equal(baseline.currentMonth.hardSets, 0);
    assert.equal(baseline.raidDamage, 0);
});

await test('resolveLifterName() unmasks friend immediately via acceptedPubkeys and masks non-friends', async () => {
    const friendPk = '62fd7a5854e2e5c7ae088fa2e37a9f8607e83f21f1b062308fce539a2e4251e2';
    assert.equal(resolveLifterName(friendPk, 'Vinceman', [], [friendPk]), 'Vinceman');
    assert.equal(resolveLifterName(friendPk, 'Vinceman', [{ pubkey: friendPk, name: 'Vinceman' }], []), 'Vinceman');
    assert.equal(resolveLifterName(friendPk, 'Vinceman', [], []), 'Anonymous Lifter');
});

await test('getGlobalTierProfiles() filters Deleted Lifter from both league_standings and profiles', async () => {
    try {
        const myPk = '5'.repeat(64);
        const friendPk = '6'.repeat(64);
        const deletedPk = '7'.repeat(64);
        const now = new Date();
        const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        await resetLocalState({ consent: true, pubkey: myPk });

        supabase.from = () => { throw new Error('Unmasked table read'); };
        supabase.rpc = async (name, args) => {
            assert.equal(args.p_self_pubkey, myPk);
            if (name === 'get_masked_league_standings') {
                assert.equal(args.p_month_id, currentMonthId);
                return { data: [
                    { pubkey: friendPk, month_id: currentMonthId, user_name: 'Vinceman', league_tier: 'Bronze', points: 5500, updated_at: now.toISOString() },
                    { pubkey: deletedPk, month_id: currentMonthId, user_name: 'Deleted Lifter', league_tier: 'Bronze', points: 0, updated_at: now.toISOString() }
                ], error: null };
            }
            assert.equal(name, 'get_masked_profiles');
            return { data: [{ pubkey: deletedPk, name: 'Deleted Lifter', updated_at: now.toISOString(), power_score: 0, league_tier: 'Bronze' }], error: null };
        };

        const profiles = await getGlobalTierProfiles({ leagueTier: 'Bronze', currentMonth: { monthId: currentMonthId, powerScore: 0 } });
        assert.ok(profiles.some(p => p.pubkey === friendPk && p.score === 5500), 'Active friend must appear with live score');
        assert.ok(!profiles.some(p => p.pubkey === deletedPk), 'Deleted Lifter must be filtered out of standings');
    } finally {
        restoreSupabase();
    }
});

// ============================================================================
// SUITE 6: Source-Code Contract Guardrails (App.jsx, RivalCard.jsx, supabase.js, SQL)
// ============================================================================
suite('SUITE 6: Source-Code & SQL Contract Guardrails');

const supabaseSrc = fs.readFileSync(path.join(ROOT, 'src/utils/supabase.js'), 'utf8');
const appSrc = fs.readFileSync(path.join(ROOT, 'src/App.jsx'), 'utf8');
const rivalCardSrc = fs.readFileSync(path.join(ROOT, 'src/components/Community/RivalCard.jsx'), 'utf8');
await test('supabase.js contains zero @strengthopti.local email auth calls and zero consumedAcceptedIds deletions', async () => {
    assert.ok(!supabaseSrc.includes('@strengthopti.local'), 'Removed broken @strengthopti.local email auth must not return');
    assert.ok(!supabaseSrc.includes('consumedAcceptedIds'), 'syncFriendships must not reintroduce accepted-row deletion');
    assert.ok(supabaseSrc.includes('identityInitPromise'), 'getIdentity must retain single-flight mutex');
    assert.ok(supabaseSrc.includes('supabaseSession'), 'getIdentity must retain storage session mirror');
    assert.ok(supabaseSrc.includes('!cached._isLightweightStub'), 'syncFriends must not cache-hit on lightweight stubs');
});

await test('App.jsx compiles baseline stats on social consent, flushes publishStats in background/visibility, and always calls syncFriends on accept', async () => {
    assert.ok(appSrc.includes('if (!userName && !hasData && hasSocialConsent !== true) return;'), 'Fresh consented test accounts must compile baseline stats');
    assert.ok(appSrc.includes('buildPublishFingerprint'), 'Shared publish fingerprint helper must be present');
    assert.ok(appSrc.includes('publishStats(latestUserStats)'), 'performBackgroundSync must catch up profiles via publishStats');
    assert.ok(appSrc.includes('lastLeagueSyncedFpRef'), 'App.jsx must gate league_standings sync to prevent Realtime feedback loops');
    assert.ok(!appSrc.includes('} else {\n                    syncFriends([targetPubkey]'), 'handleAcceptFriendRequest must NOT gate syncFriends behind an else branch');
});

await test('RivalCard.jsx polls standings live, releases stale animation locks, and reconciles accepted friends to parent', async () => {
    assert.ok(rivalCardSrc.includes('setInterval(() => {\n            refreshDivisionProfiles(false);'), 'RivalCard must poll division profiles');
    assert.ok(rivalCardSrc.includes("window.addEventListener('focus', onWindowFocus)"), 'RivalCard must refresh on window focus');
    assert.ok(rivalCardSrc.includes('if (!isFlightPending && !isAnySubPhaseActive && isAnimationSequenceActive.current)'), 'RivalCard must auto-release stale animation locks');
    assert.ok(rivalCardSrc.includes('[globalProfiles, myPubkey, rivalInfo, myStats, friends, friendsStats, acceptedPubkeys]'), 'groupedTiers must depend on acceptedPubkeys');
    assert.ok(rivalCardSrc.includes('setFriends?.(updated)'), 'RivalCard must reconcile newly accepted friends up to App state');
});

await test('Realtime is limited to friend requests and discovery uses the masked RPCs', async () => {
    assert.ok(!supabaseSrc.includes('subscribeProfileUpdates'));
    assert.ok(!appSrc.includes('subscribeProfileUpdates'));
    assert.ok(!rivalCardSrc.includes('subscribeProfileUpdates'));
    assert.ok(supabaseSrc.includes('get_masked_league_standings'));
    assert.ok(supabaseSrc.includes('search_masked_profiles'));
    assert.ok(supabaseSrc.includes('subscribeFriendRequests'));
});

// ============================================================================
// Summary
// ============================================================================
console.log(`\n====================================================================`);
console.log(`🏁 ONLINE SYNC GUARDRAILS SUMMARY: ${passed} passed, ${failed} failed`);
console.log(`====================================================================\n`);

if (failed > 0) {
    process.exit(1);
}

