/**
 * LIVE MULTI-PEER (P2P) ROUND-TRIP & ADVERSARIAL SANITY SUITE
 *
 * Spawns three independent authenticated Supabase clients (Alice, Bob, Charlie)
 * against the live backend and verifies end-to-end peer-to-peer interactions
 * and zero-trust security boundaries:
 *   1. Independent anonymous Auth + SHA-256 claim_secret registration for 3 peers
 *   2. Stranger isolation: direct profile reads blocked, handles/gyms masked in RPCs,
 *      cross-peer profile tampering rejected
 *   3. Friend request handshake: sender self-accept blocked by trigger, pending-sender
 *      name disclosure, receiver acceptance, and mutual 3D gym avatar + stats unmasking
 *   4. Gym clan co-presence: shared gym unmasked only between visible members of same gym
 *   5. Community exercise submission & live Jury RPC: author self-vote blocked, direct
 *      status tamper blocked, peer calibration vote median computed, clean author withdrawal
 *   6. Community GPS route & cross-peer Course Record (CR) leaderboard + >25 m/s cheat block
 *   7. Peer blocking: immediate revocation of friend profile read access & discovery visibility
 *   8. Atomic GDPR teardown (delete_my_cloud_account) for all 3 peers leaving zero orphan rows
 */

import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';
import { encodeGymAvatarToken } from '../src/utils/avatar/avatarStore.js';
import { prepareCommunityRoute } from '../src/utils/routeCompression.js';

const SUPABASE_URL = 'https://uwfiyzkqoevhtrvmuxcf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_W34yrHmdoKTQhmGqPfSJpA_zJFkhz-O';

function createPeerClient() {
    const mem = new Map();
    const storage = {
        getItem: (k) => (mem.has(k) ? mem.get(k) : null),
        setItem: (k, v) => mem.set(k, String(v)),
        removeItem: (k) => mem.delete(k)
    };
    return createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
        auth: { storage, persistSession: true, autoRefreshToken: false, detectSessionInUrl: false }
    });
}

function randomPubkey() {
    // Ensure non-00000000 prefix (reserved for simulated lifters)
    return 'f' + randomBytes(32).toString('hex').slice(1);
}

async function registerPeer(label, gymId = null, gymVisible = false) {
    const client = createPeerClient();
    const pubkey = randomPubkey();
    const claimSecret = randomBytes(24).toString('hex');
    const { data, error } = await client.auth.signInAnonymously({
        options: { data: { pubkey, claim_secret: claimSecret } }
    });
    assert.ifError(error);
    const uid = data?.user?.id;
    assert.ok(uid, `${label} must receive auth.uid()`);

    const now = new Date();
    const monthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const avatarToken = encodeGymAvatarToken({
        gender: label.includes('Alice') ? 'female' : 'male',
        skinTone: 0.38,
        upperStep: 6,
        lowerStep: 6,
        headConfig: { hairStyle: 'short02', hairColor: '#38251a', eyeColor: '#d4e8ff' },
        provenMaxes: { squatKg: 150, benchKg: 105, deadliftKg: 190, maxDumbbellKg: 42 },
        rank: { id: 25, name: 'Apex' },
        league: { tierName: 'Silver', standing: 2, colorHex: '#cbd5e1' }
    });

    const { error: profErr } = await client.from('profiles').insert({
        id: uid,
        pubkey,
        name: label,
        gym_id: gymId,
        gym_name: gymId ? `Gym_${gymId}` : null,
        is_gym_visible: gymVisible,
        gym_avatar_state: avatarToken,
        stats_payload: {
            name: label,
            level: 14,
            leagueTier: 'Silver',
            powerScore: 420,
            monthlyPowerScore: 420,
            user1RM: { squat: 150, bench_press: 105, deadlift: 190 },
            currentMonth: { monthId, powerScore: 420 }
        }
    });
    assert.ifError(profErr);

    const { error: lsErr } = await client.from('league_standings').upsert({
        pubkey,
        month_id: monthId,
        user_name: label,
        league_tier: 'Silver',
        points: 420,
        prev_month_points: 0,
        species_icon: '🐺',
        rank_name: 'Apex'
    });
    assert.ifError(lsErr);

    return { label, client, uid, pubkey, claimSecret, monthId, avatarToken };
}

let passed = 0;
let failed = 0;

async function step(name, fn) {
    const t0 = performance.now();
    try {
        const detail = await fn();
        passed++;
        console.log(`  ✅ PASS [${Math.round(performance.now() - t0)}ms]: ${name}${detail ? ` — ${detail}` : ''}`);
    } catch (err) {
        failed++;
        console.error(`  ❌ FAIL [${Math.round(performance.now() - t0)}ms]: ${name}`);
        console.error(`     ${err?.stack || err}`);
    }
}

console.log('\n====================================================================');
console.log('🤝 LIVE MULTI-PEER (P2P) ROUND-TRIP & ADVERSARIAL SECURITY SUITE');
console.log('====================================================================\n');

const tag = Date.now().toString(36).slice(-5);
const peers = [];
let createdExerciseId = null;

try {
    let alice, bob, charlie;

    await step('1. Register 3 independent authenticated peers (Alice, Bob, Charlie)', async () => {
        [alice, bob, charlie] = await Promise.all([
            registerPeer(`P2P_Alice_${tag}`, `gym_shared_${tag}`, false),
            registerPeer(`P2P_Bob_${tag}`, `gym_shared_${tag}`, false),
            registerPeer(`P2P_Charlie_${tag}`, `gym_other_${tag}`, true)
        ]);
        peers.push(alice, bob, charlie);
        return `Alice=${alice.pubkey.slice(0, 8)}… Bob=${bob.pubkey.slice(0, 8)}… Charlie=${charlie.pubkey.slice(0, 8)}…`;
    });

    await step('2. Zero-trust stranger isolation & tamper rejection', async () => {
        // Direct profile read by non-friend stranger must return null (filtered by RLS)
        const { data: directRead, error: readErr } = await bob.client
            .from('profiles')
            .select('pubkey, name, stats_payload, gym_avatar_state')
            .eq('pubkey', alice.pubkey)
            .maybeSingle();
        assert.ifError(readErr);
        assert.equal(directRead, null, 'Stranger must not read raw profile row before friendship');

        // Masked discovery hides Alice's real handle & gym while is_gym_visible is false
        const { data: maskedList, error: rpcErr } = await bob.client.rpc('search_masked_profiles', {
            p_self_pubkey: bob.pubkey,
            p_search: alice.pubkey
        });
        assert.ifError(rpcErr);
        assert.equal(maskedList?.length, 1);
        assert.equal(maskedList[0].name, 'Anonymous Lifter', 'Stranger handle must be masked');
        assert.equal(maskedList[0].gym_id, null, 'Hidden gym_id must not leak');
        assert.equal(maskedList[0].stats_payload?.user1RM, undefined, 'Private 1RM lifts must not leak in masked discovery');

        // Impersonating another user's pubkey in masked RPC or profile update must fail
        const { error: spoofRpcErr } = await bob.client.rpc('get_masked_profiles', {
            p_self_pubkey: alice.pubkey
        });
        assert.ok(spoofRpcErr, 'Calling get_masked_profiles as another user must be rejected');

        const { data: spoofUpdate } = await bob.client
            .from('profiles')
            .update({ name: 'HackedByBob' })
            .eq('pubkey', alice.pubkey)
            .select('pubkey');
        assert.equal(spoofUpdate?.length || 0, 0, 'Stranger profile UPDATE must modify 0 rows');
        return 'raw profile hidden, handle/gym/1RMs masked, spoofed RPC & UPDATE blocked';
    });

    await step('3. Friend request state machine, self-accept block & mutual unmasking', async () => {
        const { data: reqRow, error: sendErr } = await alice.client
            .from('friend_requests')
            .insert({
                sender_pubkey: alice.pubkey,
                receiver_pubkey: bob.pubkey,
                sender_name: alice.label,
                status: 'pending'
            })
            .select('id, status')
            .single();
        assert.ifError(sendErr);

        // Sender trying to force-accept their own outgoing request must be rejected by trigger!
        const { error: selfAcceptErr } = await alice.client
            .from('friend_requests')
            .update({ status: 'accepted' })
            .eq('id', reqRow.id);
        assert.ok(selfAcceptErr, 'Sender must not be allowed to accept their own friend request');

        // Third party (Charlie) cannot read Alice <-> Bob's friend request
        const { data: thirdPartyView } = await charlie.client
            .from('friend_requests')
            .select('id')
            .eq('id', reqRow.id);
        assert.equal(thirdPartyView?.length || 0, 0, 'Third party must not see private friend_requests');

        // Receiver (Bob) accepts request
        const { data: acceptedRow, error: acceptErr } = await bob.client
            .from('friend_requests')
            .update({ status: 'accepted' })
            .eq('id', reqRow.id)
            .select('status')
            .single();
        assert.ifError(acceptErr);
        assert.equal(acceptedRow.status, 'accepted');

        // Now BOTH peers can read each other's full stats_payload and 3D gym_avatar_state!
        const [{ data: bobSeesAlice }, { data: aliceSeesBob }] = await Promise.all([
            bob.client.from('profiles').select('name, stats_payload, gym_avatar_state').eq('pubkey', alice.pubkey).maybeSingle(),
            alice.client.from('profiles').select('name, stats_payload, gym_avatar_state').eq('pubkey', bob.pubkey).maybeSingle()
        ]);
        assert.equal(bobSeesAlice?.name, alice.label);
        assert.equal(bobSeesAlice?.gym_avatar_state, alice.avatarToken);
        assert.equal(bobSeesAlice?.stats_payload?.user1RM?.deadlift, 190);
        assert.equal(aliceSeesBob?.name, bob.label);
        assert.equal(aliceSeesBob?.gym_avatar_state, bob.avatarToken);
        return 'sender self-accept blocked, receiver accepted, mutual stats + g2 avatar unmasked';
    });

    await step('4. Gym clan co-presence isolation (same gym vs outsider)', async () => {
        await Promise.all([
            alice.client.from('profiles').update({ is_gym_visible: true }).eq('pubkey', alice.pubkey),
            bob.client.from('profiles').update({ is_gym_visible: true }).eq('pubkey', bob.pubkey)
        ]);

        const [{ data: bobClanView }, { data: charlieOutsiderView }] = await Promise.all([
            bob.client.rpc('search_masked_profiles', { p_self_pubkey: bob.pubkey, p_gym_id: `gym_shared_${tag}` }),
            charlie.client.rpc('search_masked_profiles', { p_self_pubkey: charlie.pubkey, p_search: alice.pubkey })
        ]);
        assert.ok(bobClanView?.some(r => r.pubkey === alice.pubkey && r.gym_id === `gym_shared_${tag}`), 'Visible gym mate must see shared gym_id');
        assert.equal(charlieOutsiderView?.[0]?.gym_id, null, 'Member of a different gym must NOT see Alice gym_id');
        return 'same-gym clan visibility verified, cross-gym location leak prevented';
    });

    await step('5. Community exercise proposal, Jury RPC consensus & author withdrawal', async () => {
        createdExerciseId = `p2p_ex_${tag}_${randomBytes(3).toString('hex')}`;
        const { error: exInsErr } = await alice.client.from('community_exercises').insert({
            id: createdExerciseId,
            name: `P2P Pendlay Row ${tag}`,
            category: 'strength',
            equipment: 'barbell',
            cns: 0.40,
            axial: 0.30,
            scalar: 1.00,
            muscles: { upper_back: 0.85, biceps: 0.35 },
            submitted_by: alice.pubkey,
            status: 'pending',
            approvals: 1,
            rejections: 0,
            voters: [alice.pubkey]
        });
        assert.ifError(exInsErr);

        // Author self-vote must return author_cannot_vote
        const { data: selfVote } = await alice.client.rpc('cast_exercise_jury_vote', {
            p_exercise_id: createdExerciseId,
            p_vote: 'approve',
            p_cns: 0.90,
            p_axial: 0.90,
            p_scalar: 2.00
        });
        assert.equal(selfVote?.error, 'author_cannot_vote', 'Author must be blocked from voting on own exercise');

        // Direct table tamper by Bob must fail
        const { data: tamperRows } = await bob.client
            .from('community_exercises')
            .update({ status: 'certified', approvals: 99 })
            .eq('id', createdExerciseId)
            .select('id');
        assert.equal(tamperRows?.length || 0, 0, 'Non-author direct UPDATE on community_exercises must fail');

        // Bob casts legitimate peer approval via RPC -> approvals=2 (still pending), median computed!
        const { data: bobVote, error: voteErr } = await bob.client.rpc('cast_exercise_jury_vote', {
            p_exercise_id: createdExerciseId,
            p_vote: 'approve',
            p_cns: 0.80,
            p_axial: 0.70,
            p_scalar: 1.40,
            p_muscles: { upper_back: 0.95, biceps: 0.45 }
        });
        assert.ifError(voteErr);
        assert.equal(bobVote?.approvals, 2);
        assert.equal(bobVote?.status, 'pending');
        assert.equal(Number(bobVote?.cns), 0.60, 'Median CNS of [0.40, 0.80] must equal 0.60');
        assert.equal(Number(bobVote?.axial), 0.50, 'Median Axial of [0.30, 0.70] must equal 0.50');

        // Author cleanly withdraws pending test exercise so zero rows persist in production catalog
        const { error: delExErr } = await alice.client
            .from('community_exercises')
            .delete()
            .eq('id', createdExerciseId);
        assert.ifError(delExErr);
        createdExerciseId = null;
        return 'self-vote blocked, tamper blocked, RPC median [0.4,0.8]->0.6 verified, cleanly withdrawn';
    });

    await step('6. Privacy-trimmed GPS route upload, multi-peer CR leaderboard & speed-cheat block', async () => {
        // Generate a 2.5 km run track in Hamburg so privacy trimmer strips 250m from both ends
        const rawTrack = [];
        for (let i = 0; i <= 60; i++) {
            rawTrack.push({ lat: 53.5500 + i * 0.0004, lng: 9.9900 + i * 0.0001 });
        }
        const prepared = prepareCommunityRoute(rawTrack);
        assert.ok(prepared, 'prepareCommunityRoute must trim endpoints and compress polyline');
        assert.ok(prepared.start_lat > rawTrack[0].lat, 'Published start_lat must exclude home start zone');

        const { data: routeRow, error: routeErr } = await alice.client
            .from('community_routes')
            .insert({
                creator_id: alice.pubkey,
                name: `P2P Alster Test ${tag}`,
                city: 'Hamburg',
                distance_meters: prepared.distance_meters,
                elevation_gain_meters: 14,
                encoded_polyline: prepared.encoded_polyline,
                start_lat: prepared.start_lat,
                start_lng: prepared.start_lng,
                end_lat: prepared.end_lat,
                end_lng: prepared.end_lng
            })
            .select('id, distance_meters')
            .single();
        assert.ifError(routeErr);

        // Speed-hacked effort (>25 m/s = >90 km/h) must be rejected by server trigger!
        const { error: cheatErr } = await bob.client.from('route_efforts').insert({
            route_id: routeRow.id,
            user_id: bob.pubkey,
            elapsed_seconds: 10,
            moving_seconds: 10,
            avg_pace_seconds: 5
        });
        assert.ok(cheatErr, 'Server trigger must reject implausible >25 m/s speed-hacked route effort');

        // Bob (540s) and Charlie (490s) submit valid efforts -> Charlie takes Course Record #1
        const [e1, e2] = await Promise.all([
            bob.client.from('route_efforts').insert({
                route_id: routeRow.id, user_id: bob.pubkey,
                elapsed_seconds: 550, moving_seconds: 540, avg_pace_seconds: 260
            }),
            charlie.client.from('route_efforts').insert({
                route_id: routeRow.id, user_id: charlie.pubkey,
                elapsed_seconds: 495, moving_seconds: 490, avg_pace_seconds: 235
            })
        ]);
        assert.ifError(e1.error);
        assert.ifError(e2.error);

        const { data: leaderboard, error: lbErr } = await alice.client
            .from('route_efforts')
            .select('user_id, moving_seconds')
            .eq('route_id', routeRow.id)
            .order('moving_seconds', { ascending: true });
        assert.ifError(lbErr);
        assert.equal(leaderboard?.length, 2);
        assert.equal(leaderboard[0].user_id, charlie.pubkey, 'Course Record #1 must belong to fastest peer (Charlie)');
        assert.equal(leaderboard[1].user_id, bob.pubkey);
        return `trimmed dist=${Math.round(routeRow.distance_meters)}m, >25m/s cheat blocked, CR #1 Charlie (490s) < Bob (540s)`;
    });

    await step('7. Peer block immediately revokes friend read access & discovery', async () => {
        const { error: blkErr } = await bob.client.from('user_blocks').insert({
            blocker_pubkey: bob.pubkey,
            blocked_pubkey: alice.pubkey
        });
        assert.ifError(blkErr);

        // Even with accepted friend_request row still present, Alice immediately loses access to Bob!
        const { data: aliceReadsBobAfterBlock } = await alice.client
            .from('profiles')
            .select('pubkey, stats_payload')
            .eq('pubkey', bob.pubkey)
            .maybeSingle();
        assert.equal(aliceReadsBobAfterBlock, null, 'Blocked peer must immediately lose profile SELECT access');

        const { data: aliceSearchBob } = await alice.client.rpc('search_masked_profiles', {
            p_self_pubkey: alice.pubkey,
            p_search: bob.pubkey
        });
        assert.equal(aliceSearchBob?.length || 0, 0, 'Blocked peer must be excluded from masked profile search');
        return 'block immediately revoked friend SELECT and masked search visibility';
    });
} finally {
    if (createdExerciseId && peers[0]) {
        try { await peers[0].client.from('community_exercises').delete().eq('id', createdExerciseId); } catch { }
    }
    await step('8. Atomic GDPR teardown (delete_my_cloud_account) for all 3 peers', async () => {
        for (const p of peers) {
            const { data: ok, error } = await p.client.rpc('delete_my_cloud_account', { p_pubkey: p.pubkey });
            assert.ifError(error);
            assert.equal(ok, true, `${p.label} cloud deletion must return true`);
            await p.client.auth.signOut().catch(() => {});
        }
        return `all ${peers.length} test accounts, routes, efforts, friendships & blocks erased cleanly`;
    });
}

console.log('\n====================================================================');
console.log(`🏁 LIVE P2P ROUND-TRIP SUMMARY: ${passed} passed, ${failed} failed`);
console.log('====================================================================\n');

process.exit(failed > 0 ? 1 : 0);

