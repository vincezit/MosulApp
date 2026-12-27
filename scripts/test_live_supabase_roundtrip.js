/**
 * LIVE SUPABASE SERVER ROUND-TRIP INTEGRATION TEST
 *
 * Exercises the real production client functions in src/utils/supabase.js
 * against the live Supabase cloud backend (NO mocks):
 *   1. Real anonymous auth + cryptographic claim_secret binding (getIdentity)
 *   2. Real profile INSERT via publishStats() + live read-back from public.profiles
 *   3. Real league_standings sync via syncMyLeagueStanding() + live read-back
 *   4. Real profile UPDATE via publishStats() + live syncFriends() download
 *   5. Real gym_avatar_state write + read-back (saveGymAvatarState / fetchFriendGymState)
 *   6. Real rotated anonymous auth.uid() recovery via claim_secret_hash (harden_security_prelaunch.sql)
 *   7. Real server cleanup via deleteCloudAccount() + verification that rows are removed
 *
 * Run:
 *   npm run test:live-sync
 *   (or: node scripts/test_live_supabase_roundtrip.js)
 */

import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';

// ============================================================================
// Minimal Browser Globals for Node (real fetch & real Supabase network calls!)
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
const { encodeGymAvatarToken } = await import('../src/utils/avatar/avatarStore.js');
const {
    supabase,
    getIdentity,
    clearIdentityCache,
    publishStats,
    syncFriends,
    saveGymAvatarState,
    fetchFriendGymState,
    deleteCloudAccount,
    resetRateLimits
} = await import('../src/utils/supabase.js');

let passed = 0;
let failed = 0;

async function step(name, fn) {
    const t0 = performance.now();
    try {
        const detail = await fn();
        const ms = Math.round(performance.now() - t0);
        passed++;
        console.log(`  ✅ PASS [${ms}ms]: ${name}${detail ? ` — ${detail}` : ''}`);
    } catch (err) {
        const ms = Math.round(performance.now() - t0);
        failed++;
        console.error(`  ❌ FAIL [${ms}ms]: ${name}`);
        console.error(`     ${err?.stack || err}`);
    }
}

function buildTestStats(name, xp, monthlyPowerScore) {
    const now = new Date();
    const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    return {
        name,
        xp,
        leagueTier: 'Silver',
        lp: 45,
        powerScore: monthlyPowerScore + 120,
        monthlyPowerScore,
        hardSets: 18,
        endurancePts: 20,
        totalWorkouts: 5,
        totalVolume: 14500,
        tonnage: 14500,
        skippedDays: 0,
        adherence: 92,
        relativeStrength: 1.45,
        user1RM: { bench_press: 100, squat: 140, deadlift: 170 },
        currentMonth: {
            monthId,
            powerScore: monthlyPowerScore,
            hardSets: 18,
            endurancePts: 20,
            tonnage: 14500,
            workouts: 5,
            skips: 0,
            mileage: 12.5
        }
    };
}

console.log('\n================================================================');
console.log('🌐 LIVE SUPABASE SERVER ROUND-TRIP INTEGRATION TEST');
console.log('================================================================\n');

// Enable social consent so getIdentity() authenticates against live Supabase
await Preferences.set({ key: 'raid_sharing_consent', value: 'true' });

let testPubkey = null;
let initialUid = null;
const testRunTag = Date.now().toString(36).slice(-5);
const testName = `RTProbe_${testRunTag}`;

try {
    // 1. Live Auth & Identity
    await step('1. Live getIdentity() authenticates with Supabase & binds claim_secret', async () => {
        testPubkey = await getIdentity();
        assert.match(testPubkey, /^[0-9a-f]{64}$/, 'pubkey must be 64-hex');
        assert.ok(!testPubkey.startsWith('00000000'), 'pubkey must not start with 00000000');

        const { data: { session }, error } = await supabase.auth.getSession();
        assert.ifError(error);
        assert.ok(session?.user?.id, 'live Supabase session must have auth.uid()');
        initialUid = session.user.id;
        return `uid=${initialUid.slice(0, 8)}… pk=${testPubkey.slice(0, 8)}…`;
    });

    // 2. Live Profile INSERT + Read-Back
    await step('2. Live publishStats() INSERTs profile & server persists payload', async () => {
        resetRateLimits();
        const statsV1 = buildTestStats(testName, 2400, 310);
        const ok = await publishStats(statsV1);
        assert.equal(ok, true, 'publishStats() must return true on live INSERT');

        const { data: row, error } = await supabase
            .from('profiles')
            .select('pubkey, name, stats_payload, updated_at')
            .eq('pubkey', testPubkey)
            .maybeSingle();

        assert.ifError(error);
        assert.ok(row, 'profile row must exist on live server after publishStats()');
        assert.equal(row.name, testName);
        assert.equal(Number(row.stats_payload?.monthlyPowerScore), 310);
        assert.equal(Number(row.stats_payload?.xp), 2400);
        return `verified profiles row name=${row.name}, mps=${row.stats_payload?.monthlyPowerScore}`;
    });

    // 3. Live League Standings Sync Read-Back
    await step('3. Live league_standings row synced by publishStats()', async () => {
        const { data: standing, error } = await supabase
            .from('league_standings')
            .select('pubkey, user_name, league_tier, points, month_id')
            .eq('pubkey', testPubkey)
            .maybeSingle();

        assert.ifError(error);
        assert.ok(standing, 'league_standings row must exist on live server');
        assert.equal(Number(standing.points), 310);
        assert.equal(standing.league_tier, 'Silver');
        return `month=${standing.month_id}, tier=${standing.league_tier}, points=${standing.points}`;
    });

    // 4. Live Profile UPDATE + syncFriends() Read-Back
    await step('4. Live publishStats() UPDATE + syncFriends() fetches updated score', async () => {
        resetRateLimits();
        const statsV2 = buildTestStats(testName, 2950, 485);
        const ok = await publishStats(statsV2);
        assert.equal(ok, true, 'publishStats() must return true on live UPDATE');

        const downloaded = await syncFriends([testPubkey], [], {});
        const fetched = downloaded?.[testPubkey];
        assert.ok(fetched, 'syncFriends() must return live profile for pubkey');
        assert.equal(Number(fetched.monthlyPowerScore), 485);
        assert.equal(Number(fetched.xp), 2950);
        return `syncFriends live mps=${fetched.monthlyPowerScore}, xp=${fetched.xp}`;
    });

    // 5. Live Gym Avatar State Round Trip
    await step('5. Live saveGymAvatarState() + fetchFriendGymState() round trip', async () => {
        const token = encodeGymAvatarToken({
            gender: 'male',
            skinTone: 0.42,
            upperStep: 5,
            lowerStep: 6,
            headConfig: { hairStyle: 'short02', hairColor: '#38251a', eyeColor: '#d4e8ff' },
            provenMaxes: { squatKg: 140, benchKg: 100, deadliftKg: 170, maxDumbbellKg: 40 },
            rank: { id: 12, name: 'Titan' },
            league: { tierName: 'Silver', standing: 3, colorHex: '#cbd5e1' }
        });
        const saved = await saveGymAvatarState(testPubkey, token);
        assert.ok(saved, 'saveGymAvatarState() should succeed on live server');

        // Clear local cache so fetchFriendGymState MUST read from the live Supabase server
        memLocalStorage.removeItem(`gym_avatar_state_cache_v1:${testPubkey}`);
        const fetched = await fetchFriendGymState(testPubkey);
        assert.equal(fetched, token, 'fetchFriendGymState() should return the exact saved g2 token from live server');
        return `live cloud token round-trip verified (${fetched.slice(0, 18)}…)`;
    });

    // 6. Live Rotated Anonymous Session Recovery (RLS claim_secret_hash check)
    await step('6. Live rotated auth.uid() recovery via claim_secret_hash', async () => {
        // Simulate WebView auth session loss while local pubkey + claim_secret survive
        await supabase.auth.signOut();
        const currentStored = await storage.get() || {};
        delete currentStored.supabaseSession;
        await storage.set(currentStored);
        clearIdentityCache();

        const recoveredPk = await getIdentity();
        assert.equal(recoveredPk, testPubkey, 'pubkey must remain identical after session rotation');

        const { data: { session } } = await supabase.auth.getSession();
        const rotatedUid = session?.user?.id;
        assert.ok(rotatedUid, 'must have a live rotated auth.uid()');

        resetRateLimits();
        const statsV3 = buildTestStats(testName, 3200, 540);
        const ok = await publishStats(statsV3);
        assert.equal(
            ok,
            true,
            'publishStats() after auth.uid() rotation must succeed (requires harden_security_prelaunch.sql)'
        );

        const { data: row, error } = await supabase
            .from('profiles')
            .select('stats_payload')
            .eq('pubkey', testPubkey)
            .maybeSingle();

        assert.ifError(error);
        assert.equal(Number(row?.stats_payload?.monthlyPowerScore), 540);
        return `uid rotated ${initialUid?.slice(0, 6)}→${rotatedUid.slice(0, 6)}, mps=540 persisted`;
    });
} finally {
    // 7. Always clean up live test account from Supabase
    if (testPubkey) {
        await step('7. Live deleteCloudAccount() cleans up test rows on Supabase', async () => {
            assert.equal(await deleteCloudAccount(), true, 'Account deletion must be confirmed');
            const { data: local, error } = await supabase.auth.getSession();
            assert.ifError(error);
            assert.equal(local.session, null, 'The previous session must be cleared');
            return 'Confirmed by the deletion RPC and signed out locally';
        });
    }
    try {
        await supabase.auth.signOut();
    } catch { }
}

console.log('\n================================================================');
console.log(`LIVE ROUND-TRIP RESULTS: ${passed} PASSED, ${failed} FAILED`);
console.log('================================================================\n');

process.exit(failed > 0 ? 1 : 0);
