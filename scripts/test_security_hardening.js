/**
 * Pre-Launch Security Hardening Regression Suite
 *
 * Verifies SQL RLS policies/RPCs, asset/path traversal sanitization,
 * GPS privacy zone trimming, polyline DoS caps, backup security & encryption,
 * storage export redaction, and production bundle hygiene.
 *
 * Run: node scripts/test_security_hardening.js
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

// Polyfill browser globals before importing client modules
const store = new Map();
globalThis.localStorage = {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
    clear: () => store.clear(),
    key: (i) => Array.from(store.keys())[i] ?? null,
    get length() { return store.size; }
};
globalThis.window = { crypto: webcrypto, localStorage: globalThis.localStorage };
if (!globalThis.crypto) globalThis.crypto = webcrypto;

const { sanitizeLogoId, sanitizeLikeTerm, sanitizeStatsPayload } = await import('../src/utils/supabase.js');
const { deserializeGymAvatarState, normalizeHeadConfig } = await import('../src/utils/avatar/avatarStore.js');
const { trimRoutePrivacyZones, decodePolyline } = await import('../src/utils/routeCompression.js');
const {
    stripDangerousKeys,
    validateAndSanitizeBackupData,
    encryptBackupPayload,
    decryptBackupPayload
} = await import('../src/utils/backupSecurity.js');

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

console.log('\n====================================================================');
console.log('🔒 PRE-LAUNCH SECURITY HARDENING REGRESSION SUITE');
console.log('====================================================================');

await test('SQL hardening migration covers private credentials, community RLS, friend transitions, and GDPR deletion', async () => {
    const hardenSql = fs.readFileSync(path.join(ROOT, 'scripts/harden_security_prelaunch.sql'), 'utf8');
    const exSql = fs.readFileSync(path.join(ROOT, 'scripts/create_community_exercises.sql'), 'utf8');
    const rtSql = fs.readFileSync(path.join(ROOT, 'scripts/create_community_routes.sql'), 'utf8');

    for (const [name, sql] of [['harden_security_prelaunch.sql', hardenSql], ['create_community_exercises.sql', exSql], ['create_community_routes.sql', rtSql]]) {
        assert.ok(!/FOR\s+(INSERT|UPDATE)\b[^;]*?(USING|WITH\s+CHECK)\s*\(\s*true\s*\)/is.test(sql), `${name} must not contain permissive USING(true)/WITH CHECK(true) write policies`);
    }

    assert.ok(hardenSql.includes('CREATE TABLE IF NOT EXISTS private.profile_credentials'), 'Must isolate verifier hashes in private.profile_credentials');
    assert.ok(hardenSql.includes('CREATE OR REPLACE FUNCTION public.cast_exercise_jury_vote'), 'Must define atomic jury voting RPC');
    assert.ok(hardenSql.includes('CREATE OR REPLACE FUNCTION public.delete_my_cloud_account'), 'Must define atomic GDPR deletion RPC');
    assert.ok(hardenSql.includes('IF NOT public.is_pubkey_owner(viewer) THEN'), 'get_masked_profiles must enforce caller ownership');
    assert.ok(hardenSql.includes('CREATE OR REPLACE FUNCTION public.enforce_friend_request_transitions'), 'Must enforce receiver-only friend acceptance trigger');
    assert.ok(hardenSql.includes('CREATE TABLE IF NOT EXISTS public.user_blocks'), 'Must define user_blocks table');
});

await test('sanitizeLogoId & sanitizeLikeTerm block path traversal and wildcard injection', async () => {
    assert.equal(sanitizeLogoId('42'), '42');
    assert.equal(sanitizeLogoId(7), '7');
    assert.equal(sanitizeLogoId('../../../etc/passwd'), '');
    assert.equal(sanitizeLogoId('12?foo=bar'), '');
    assert.equal(sanitizeLogoId('1234'), '');

    const safeStats = sanitizeStatsPayload({ logoId: '../../bad', powerScore: 999999 });
    assert.equal(safeStats.logoId, '');
    assert.equal(safeStats.powerScore, 250000);

    assert.equal(sanitizeLikeTerm('100%_bench\\press'), '100\\%\\_bench\\\\press');
});

await test('avatarStore rejects remote imageUrl and path-traversal hairStyle', async () => {
    const cleanHead = normalizeHeadConfig({
        hairStyle: '../../malicious',
        hairColor: 'javascript:alert(1)',
        eyeColor: '#123456'
    });
    assert.equal(cleanHead.hairStyle, 'short02');
    assert.equal(cleanHead.hairColor, '#38251a');
    assert.equal(cleanHead.eyeColor, '#123456');

    const unpackedV1 = deserializeGymAvatarState({
        v: 1,
        rk: { id: 12, n: 'Titan', img: 'https://evil.example/tracker.png' }
    });
    assert.equal(unpackedV1.rank.imageUrl, '/ranks/12.webp');

    const unpackedExpanded = deserializeGymAvatarState({
        gender: 'male',
        rank: { id: 999, name: 'Titan', imageUrl: 'https://evil.example/x.webp' }
    });
    assert.equal(unpackedExpanded.rank.imageUrl, '/ranks/255.webp');
});

await test('trimRoutePrivacyZones strips home start/end coordinates and decodePolyline caps oversized inputs', async () => {
    // 2km straight line north from 53.5500, 9.9900
    const pts = [];
    for (let i = 0; i <= 40; i++) {
        pts.push({ lat: 53.5500 + i * 0.00045, lng: 9.9900 });
    }
    const trimmed = trimRoutePrivacyZones(pts, { startMeters: 250, endMeters: 250 });
    assert.ok(trimmed && trimmed.length < pts.length);
    assert.ok(trimmed[0].lat > pts[0].lat, 'Start coordinate must be trimmed inward');
    assert.ok(trimmed[trimmed.length - 1].lat < pts[pts.length - 1].lat, 'End coordinate must be trimmed inward');

    assert.equal(trimRoutePrivacyZones([{ lat: 53.55, lng: 9.99 }, { lat: 53.551, lng: 9.99 }]), null, 'Short routes must return null');
    assert.deepEqual(decodePolyline('a'.repeat(40000)), [], 'Oversized polyline strings must return []');
});

await test('backupSecurity fails closed on deep nesting, blocks silent dbConsent, and round-trips AES-256-GCM encryption', async () => {
    let deep = { a: 1 };
    for (let i = 0; i < 25; i++) deep = { nested: deep };
    assert.throws(() => stripDangerousKeys(deep), /depth/i);

    const sanitized = validateAndSanitizeBackupData({
        userName: 'Alice',
        peakXP: 999999999,
        dbConsent: true,
        supabaseSession: { access_token: 'secret' },
        friends: [{ pubkey: 'not-hex', name: 'Bad' }, { pubkey: 'a'.repeat(64), name: 'Good' }]
    });
    assert.equal(sanitized.peakXP, 10_000_000);
    assert.equal(sanitized.dbConsent, undefined);
    assert.equal(sanitized.supabaseSession, undefined);
    assert.equal(sanitized.friends.length, 1);

    const payload = JSON.stringify({ userName: 'Vincent', peakXP: 5000 });
    const enc = await encryptBackupPayload(payload, 'correct-horse-battery');
    assert.equal(enc.encrypted, true);
    const dec = await decryptBackupPayload(enc, 'correct-horse-battery');
    assert.equal(dec, payload);
});

await test('StorageRecoveryModal does not dump arbitrary localStorage keys', async () => {
    const src = fs.readFileSync(path.join(ROOT, 'src/components/StorageRecoveryModal.jsx'), 'utf8');
    assert.ok(!src.includes('localStorage.key(i)'), 'StorageRecoveryModal must use an explicit allowlist, not iterate all localStorage keys');
    assert.ok(src.includes('SAFE_RECOVERY_LS_KEYS'), 'StorageRecoveryModal must define SAFE_RECOVERY_LS_KEYS');
});

await test('Production dist/ contains no diagnostic hooks, prototype lab chunks, or secret files', async () => {
    const distAssetsDir = path.join(ROOT, 'dist/assets');
    assert.ok(fs.existsSync(distAssetsDir), 'dist/assets must exist after npm run build');
    const files = fs.readdirSync(distAssetsDir);

    for (const forbidden of ['AvatarStudioLab', 'Gym3DLab', 'ScoreFlightSkeleton']) {
        assert.ok(!files.some(f => f.startsWith(forbidden)), `Production dist/assets must not ship ${forbidden} chunk`);
    }

    const jsFiles = files.filter(f => f.endsWith('.js'));
    for (const f of jsFiles) {
        const content = fs.readFileSync(path.join(distAssetsDir, f), 'utf8');
        assert.ok(!content.includes('__APP_DIAGNOSTIC_CONTEXT__'), `${f} must not expose __APP_DIAGNOSTIC_CONTEXT__`);
        assert.ok(!content.includes('runBenchDiagnostic'), `${f} must not expose runBenchDiagnostic`);
        assert.ok(!content.includes('__AGENT_BRIDGE__'), `${f} must not expose __AGENT_BRIDGE__`);
    }

    assert.ok(!fs.existsSync(path.join(ROOT, 'scratch/.api_key')), 'scratch/.api_key must be deleted');
    assert.ok(!fs.existsSync(path.join(ROOT, 'patches/@capacitor-community+sqlite+8.0.0.patch')), 'Corrupted SQLite patch must be deleted');
});

console.log(`\n====================================================================`);
console.log(`🏁 SECURITY HARDENING SUMMARY: ${passed} passed, ${failed} failed`);
console.log(`====================================================================\n`);

if (failed > 0) process.exit(1);
