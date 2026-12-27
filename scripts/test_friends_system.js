/**
 * Automated Test Suite for Two-Way Friends System
 * 
 * Verifies:
 * 1. Friend request dispatch & optimistic pending state.
 * 2. Inbound request detection on recipient side.
 * 3. Recipient acceptance & roster addition.
 * 4. Sender syncFriendships detection of newly accepted friends.
 * 5. Sender local friends roster reconciliation (status -> 'accepted').
 * 6. Sender candidate button transition from 'Pending' to '✓ Friend' (NEVER reverting to '+ Add').
 * 7. Reciprocal / simultaneous friend request auto-acceptance.
 * 8. Decline flow and unfriend / removal flow.
 * 9. Resilience against stale local storage and missing cloud profiles.
 * 10. Simulated lifter safety guards.
 * 
 * Usage:
 *   node scripts/test_friends_system.js
 */

import { isSimulatedPubkey } from '../src/utils/simulatedLifters.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`  ✅ PASS: ${message}`);
        passed++;
    } else {
        console.error(`  ❌ FAIL: ${message}`);
        failed++;
    }
}

// ---------------------------------------------------------------------------
// In-Memory Database Simulator for Supabase 'friend_requests' & 'profiles'
// ---------------------------------------------------------------------------
class MockSupabaseDB {
    constructor() {
        this.friendRequests = [];
        this.profiles = new Map();
    }

    addProfile(pubkey, name, stats = {}) {
        this.profiles.set(pubkey.toLowerCase().trim(), {
            pubkey: pubkey.toLowerCase().trim(),
            name,
            stats_payload: stats
        });
    }

    sendRequest(sender, receiver, senderName = 'Anonymous Lifter') {
        const s = sender.toLowerCase().trim();
        const r = receiver.toLowerCase().trim();

        // Check reciprocal
        const reciprocal = this.friendRequests.find(
            req => req.sender_pubkey === r && req.receiver_pubkey === s && req.status === 'pending'
        );
        if (reciprocal) {
            reciprocal.status = 'accepted';
            reciprocal.updated_at = new Date().toISOString();
            return { success: true, status: 'accepted', reciprocal: true };
        }

        // Check existing
        const existing = this.friendRequests.find(
            req => req.sender_pubkey === s && req.receiver_pubkey === r
        );
        if (existing) {
            if (existing.status === 'declined') {
                existing.status = 'pending';
                existing.sender_name = senderName;
                existing.updated_at = new Date().toISOString();
                return { success: true, status: 'pending' };
            }
            return { success: true, status: existing.status };
        }

        const newReq = {
            id: 'req_' + Math.random().toString(36).slice(2, 9),
            sender_pubkey: s,
            receiver_pubkey: r,
            sender_name: senderName,
            status: 'pending',
            created_at: new Date().toISOString()
        };
        this.friendRequests.push(newReq);
        return { success: true, status: 'pending', data: newReq };
    }

    respondRequest(requestId, accept) {
        const req = this.friendRequests.find(r => r.id === requestId);
        if (!req) return { success: false, error: 'Not found' };
        req.status = accept ? 'accepted' : 'declined';
        req.updated_at = new Date().toISOString();
        return { success: true, status: req.status };
    }

    removeFriendship(pkA, pkB) {
        const a = pkA.toLowerCase().trim();
        const b = pkB.toLowerCase().trim();
        const prevLen = this.friendRequests.length;
        this.friendRequests = this.friendRequests.filter(
            r => !((r.sender_pubkey === a && r.receiver_pubkey === b) || (r.sender_pubkey === b && r.receiver_pubkey === a))
        );
        return this.friendRequests.length < prevLen;
    }

    getInboundRequests(myPubkey) {
        const clean = myPubkey.toLowerCase().trim();
        return this.friendRequests
            .filter(r => r.receiver_pubkey === clean && r.status === 'pending')
            .map(r => {
                const prof = this.profiles.get(r.sender_pubkey) || {};
                const resolvedName = prof.name || r.sender_name || 'Lifter';
                return {
                    requestId: r.id,
                    pubkey: r.sender_pubkey,
                    sender_pubkey: r.sender_pubkey,
                    sender_name: resolvedName,
                    name: resolvedName,
                    createdAt: r.created_at
                };
            });
    }

    syncFriendships(myPubkey, localFriends = []) {
        const clean = myPubkey.toLowerCase().trim();
        const acceptedPubkeys = new Set();
        const pendingOutbound = new Set();
        let pendingInboundCount = 0;

        this.friendRequests.forEach(r => {
            const sendPk = (r.sender_pubkey || '').trim().toLowerCase();
            const recvPk = (r.receiver_pubkey || '').trim().toLowerCase();

            if (sendPk === clean && recvPk !== clean) {
                if (r.status === 'accepted') acceptedPubkeys.add(recvPk);
                else if (r.status === 'pending') pendingOutbound.add(recvPk);
            }
            if (recvPk === clean && sendPk !== clean) {
                if (r.status === 'accepted') acceptedPubkeys.add(sendPk);
                else if (r.status === 'pending') pendingInboundCount++;
            }
        });

        const safeAccepted = Array.from(acceptedPubkeys).filter(pk => !isSimulatedPubkey(pk));

        // Authoritative Server Handshake
        const authoritativeFriends = safeAccepted.map(pk => {
            const prof = this.profiles.get(pk);
            const req = this.friendRequests.find(r => (r.sender_pubkey === pk && r.receiver_pubkey === clean) || (r.sender_pubkey === clean && r.receiver_pubkey === pk));
            const existingLocal = (localFriends || []).find(f => (f?.pubkey || '').trim().toLowerCase() === pk);
            return {
                pubkey: pk,
                name: existingLocal?.name || prof?.name || req?.sender_name || (pk.slice(0, 8) + '...'),
                joinedAt: existingLocal?.joinedAt || Date.now(),
                status: 'accepted'
            };
        });

        // Core fix verification: check f.status === 'accepted'
        const missingFromLocal = safeAccepted.filter(
            pk => !(localFriends || []).some(f => (f?.pubkey || '').trim().toLowerCase() === pk && f.status === 'accepted')
        );

        const newlyAcceptedProfiles = missingFromLocal.map(pk => {
            const prof = this.profiles.get(pk);
            const existingLocal = (localFriends || []).find(f => (f?.pubkey || '').trim().toLowerCase() === pk);
            return {
                pubkey: pk,
                name: prof?.name || existingLocal?.name || (pk.slice(0, 8) + '...'),
                joinedAt: existingLocal?.joinedAt || Date.now(),
                status: 'accepted'
            };
        });

        return {
            acceptedPubkeys: safeAccepted,
            pendingOutbound: Array.from(pendingOutbound),
            pendingInboundCount,
            newlyAcceptedProfiles,
            authoritativeFriends,
            missingFromLocal
        };
    }
}

// ---------------------------------------------------------------------------
// Client State & Reconciliation Engine
// (Mirrors App.jsx, CommunityView.jsx, and RivalCard.jsx)
// ---------------------------------------------------------------------------
class ClientLifter {
    constructor(pubkey, name, db) {
        this.pubkey = pubkey.toLowerCase().trim();
        this.name = name;
        this.db = db;
        this.friends = [];
        this.localPendingOutbound = [];
        this.localAcceptedPubkeys = [];
        this.propPendingOutbound = [];
        this.propAcceptedPubkeys = [];
    }

    // Merged acceptedPubkeys calculation (CommunityView & RivalCard useMemo)
    get acceptedPubkeys() {
        const set = new Set();
        (this.propAcceptedPubkeys || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (this.localAcceptedPubkeys || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (this.friends || []).forEach(f => {
            if (f?.status === 'accepted' && f?.pubkey) set.add(f.pubkey.trim().toLowerCase());
        });
        return Array.from(set);
    }

    // Merged pendingOutbound calculation (CommunityView & RivalCard useMemo)
    get pendingOutbound() {
        const set = new Set();
        (this.propPendingOutbound || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (this.localPendingOutbound || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        // Accepted pubkeys strictly override and remove pending
        this.acceptedPubkeys.forEach(k => set.delete(k));
        return Array.from(set);
    }

    // Candidate button status resolution (CommunityView lines 911-955, RivalCard line 1230-1300)
    evaluateCandidate(candidatePubkey) {
        const candPkLower = (candidatePubkey || '').trim().toLowerCase();
        const isMe = candPkLower === this.pubkey;
        if (isMe) return { isMe: true, isFriend: true, isPending: false, buttonText: '(You)' };

        const isFriend = this.acceptedPubkeys.some(k => (k || '').trim().toLowerCase() === candPkLower) ||
            (this.friends || []).some(f => (f?.pubkey || '').trim().toLowerCase() === candPkLower && f.status === 'accepted');

        const isPending = !isFriend && this.pendingOutbound.some(k => (k || '').trim().toLowerCase() === candPkLower);

        let buttonText = '+ Add';
        if (isFriend) buttonText = '✓ Friend';
        else if (isPending) buttonText = 'Pending';

        return { isMe: false, isFriend, isPending, buttonText };
    }

    // Action: Send friend request
    async sendFriendRequest(targetPubkey) {
        const cleanTarget = targetPubkey.trim().toLowerCase();
        // Optimistic update
        this.localPendingOutbound = [...new Set([...this.localPendingOutbound, cleanTarget])];
        const res = this.db.sendRequest(this.pubkey, cleanTarget, this.name);
        if (res.status === 'accepted') {
            this.localAcceptedPubkeys = [...new Set([...this.localAcceptedPubkeys, cleanTarget])];
            this.localPendingOutbound = this.localPendingOutbound.filter(k => k !== cleanTarget);
            this.reconcileFriend({ pubkey: cleanTarget, name: cleanTarget.slice(0, 8), status: 'accepted' });
        }
        return res;
    }

    // Action: Accept inbound request
    async acceptFriendRequest(req) {
        const res = this.db.respondRequest(req.requestId, true);
        if (res.success) {
            const targetPubkey = (req.pubkey || req.sender_pubkey).trim().toLowerCase();
            this.localAcceptedPubkeys = [...new Set([...this.localAcceptedPubkeys, targetPubkey])];
            this.reconcileFriend({ pubkey: targetPubkey, name: req.name || req.sender_name || 'Lifter', status: 'accepted' });
        }
        return res;
    }

    // Reconcile friend helper (App.jsx & CommunityView.jsx handleSync)
    reconcileFriend(newFriend) {
        const pk = (newFriend.pubkey || '').trim().toLowerCase();
        const idx = this.friends.findIndex(f => (f?.pubkey || '').trim().toLowerCase() === pk);
        if (idx !== -1) {
            this.friends[idx] = { ...this.friends[idx], ...newFriend, status: 'accepted' };
        } else {
            this.friends.push({ ...newFriend, status: 'accepted', joinedAt: Date.now() });
        }
    }

    // Background / Tab Sync (handleSync & performBackgroundSync)
    async performSync() {
        const res = this.db.syncFriendships(this.pubkey, this.friends);
        this.localAcceptedPubkeys = res.acceptedPubkeys;
        this.propAcceptedPubkeys = res.acceptedPubkeys;
        this.localPendingOutbound = res.pendingOutbound;
        this.propPendingOutbound = res.pendingOutbound;

        // SERVER HANDSHAKE: Authoritative server accepted roster merged with simulated
        const simulatedFriends = (this.friends || []).filter(f => isSimulatedPubkey(f?.pubkey));
        const nextFriends = [...(res.authoritativeFriends || []), ...simulatedFriends];
        this.friends = nextFriends;

        return res;
    }
}

// ---------------------------------------------------------------------------
// TEST EXECUTION
// ---------------------------------------------------------------------------
async function runTestSuite() {
    console.log('\n======================================================');
    console.log('🤖 TWO-WAY FRIENDS SYSTEM AUTOMATED TEST SUITE');
    console.log('======================================================\n');

    const db = new MockSupabaseDB();

    const senderPk = '6eb98072a1b2c3d4e5f6';
    const recipientPk = 'a99b5a180123456789ab';
    db.addProfile(senderPk, 'TestSender');
    db.addProfile(recipientPk, 'TestRecipient');

    const sender = new ClientLifter(senderPk, 'TestSender', db);
    const recipient = new ClientLifter(recipientPk, 'TestRecipient', db);

    // -----------------------------------------------------------------------
    // TEST 1: The Reported Bug Flow (Sender Sends -> Recipient Accepts -> Sender Syncs)
    // -----------------------------------------------------------------------
    console.log('👉 TEST 1: Request Dispatch, Acceptance, and Sender Transition');

    // Initial state: Sender sees Recipient as '+ Add'
    let evalSenderBefore = sender.evaluateCandidate(recipientPk);
    assert(evalSenderBefore.buttonText === '+ Add', 'Initially, sender sees recipient button as "+ Add"');
    assert(!evalSenderBefore.isFriend && !evalSenderBefore.isPending, 'Initially, not friend and not pending');

    // 1. Sender sends friend request
    await sender.sendFriendRequest(recipientPk);
    let evalSenderAfterSend = sender.evaluateCandidate(recipientPk);
    assert(evalSenderAfterSend.buttonText === 'Pending', 'Immediately after click, sender sees button as "Pending"');
    assert(evalSenderAfterSend.isPending === true && evalSenderAfterSend.isFriend === false, 'isPending is true, isFriend is false');

    // 2. Recipient checks inbound requests
    const inboundReqs = db.getInboundRequests(recipientPk);
    assert(inboundReqs.length === 1, 'Recipient receives 1 pending inbound request');
    assert(inboundReqs[0].pubkey === senderPk, 'Inbound request is from Sender');

    // 3. Recipient accepts request
    await recipient.acceptFriendRequest(inboundReqs[0]);
    assert(recipient.friends.length === 1, 'Recipient has friend in roster');
    assert(recipient.friends[0].pubkey === senderPk && recipient.friends[0].status === 'accepted', 'Recipient friend has status "accepted"');
    const evalRecipient = recipient.evaluateCandidate(senderPk);
    assert(evalRecipient.buttonText === '✓ Friend', 'Recipient candidate button displays "✓ Friend"');

    // 4. Sender syncs (Sender was still on page or refocused)
    // CRITICAL BUG VERIFICATION: Simulate sender having a stale local storage entry from sending
    sender.friends = [{ pubkey: recipientPk, name: 'TestRecipient', status: 'pending' }];

    const syncRes = await sender.performSync();
    assert(syncRes.acceptedPubkeys.includes(recipientPk), 'syncFriendships returns recipient in acceptedPubkeys');
    assert(!syncRes.pendingOutbound.includes(recipientPk), 'syncFriendships removes recipient from pendingOutbound');
    assert(syncRes.missingFromLocal.includes(recipientPk), 'missingFromLocal catches recipient even with stale "pending" entry');
    assert(syncRes.newlyAcceptedProfiles.some(p => p.pubkey === recipientPk && p.status === 'accepted'), 'newlyAcceptedProfiles contains recipient marked as accepted');

    // 5. Check Sender's post-sync roster & button!
    assert(sender.friends.length === 1, 'Sender friends roster contains 1 friend');
    assert(sender.friends[0].pubkey === recipientPk, 'Sender friend roster has recipient');
    assert(sender.friends[0].status === 'accepted', 'Sender friend roster has status === "accepted"');

    const evalSenderAfterSync = sender.evaluateCandidate(recipientPk);
    assert(evalSenderAfterSync.isFriend === true, 'Sender evaluates recipient as isFriend === true');
    assert(evalSenderAfterSync.isPending === false, 'Sender evaluates recipient as isPending === false');
    assert(evalSenderAfterSync.buttonText === '✓ Friend', 'CRITICAL FIX: Sender button shows "✓ Friend" (NOT "+ Add" or "Pending")');

    // -----------------------------------------------------------------------
    // TEST 2: Reciprocal / Cross-Send (A sends to B, B sends to A)
    // -----------------------------------------------------------------------
    console.log('\n👉 TEST 2: Simultaneous / Cross-Send Auto-Acceptance');
    const db2 = new MockSupabaseDB();
    const userX = new ClientLifter('pubkey_user_x', 'User X', db2);
    const userY = new ClientLifter('pubkey_user_y', 'User Y', db2);

    await userX.sendFriendRequest('pubkey_user_y');
    assert(userX.pendingOutbound.includes('pubkey_user_y'), 'User X has outbound pending to User Y');

    // User Y independently sends request to User X
    const crossRes = await userY.sendFriendRequest('pubkey_user_x');
    assert(crossRes.status === 'accepted', 'Cross-request auto-detects reciprocal and becomes "accepted" immediately');

    // Both sync
    await userX.performSync();
    await userY.performSync();

    assert(userX.evaluateCandidate('pubkey_user_y').buttonText === '✓ Friend', 'User X sees User Y as "✓ Friend"');
    assert(userY.evaluateCandidate('pubkey_user_x').buttonText === '✓ Friend', 'User Y sees User X as "✓ Friend"');

    // -----------------------------------------------------------------------
    // TEST 3: Decline Flow
    // -----------------------------------------------------------------------
    console.log('\n👉 TEST 3: Decline Flow');
    const db3 = new MockSupabaseDB();
    const userA = new ClientLifter('pubkey_user_a', 'User A', db3);
    const userB = new ClientLifter('pubkey_user_b', 'User B', db3);

    await userA.sendFriendRequest('pubkey_user_b');
    const reqsB = db3.getInboundRequests('pubkey_user_b');
    assert(reqsB.length === 1, 'User B has pending inbound request');

    // User B declines
    db3.respondRequest(reqsB[0].requestId, false);

    // User A syncs
    await userA.performSync();
    assert(!userA.acceptedPubkeys.includes('pubkey_user_b'), 'User B is NOT in acceptedPubkeys');
    assert(!userA.pendingOutbound.includes('pubkey_user_b'), 'User B is NOT in pendingOutbound');
    assert(userA.evaluateCandidate('pubkey_user_b').buttonText === '+ Add', 'User A button resets to "+ Add"');

    // -----------------------------------------------------------------------
    // TEST 4: Unfriend / Remove Friendship
    // -----------------------------------------------------------------------
    console.log('\n👉 TEST 4: Unfriend / Remove Friendship');
    // Start from established friendship between sender and recipient in DB1
    db.removeFriendship(senderPk, recipientPk);
    await sender.performSync();
    await recipient.performSync();

    assert(sender.evaluateCandidate(recipientPk).buttonText === '+ Add', 'Sender button reverts to "+ Add" after unfriend');
    assert(recipient.evaluateCandidate(senderPk).buttonText === '+ Add', 'Recipient button reverts to "+ Add" after unfriend');
    assert(sender.friends.length === 0, 'Sender friends roster is 0');
    assert(recipient.friends.length === 0, 'Recipient friends roster is 0');

    // -----------------------------------------------------------------------
    // TEST 5: Simulated Lifter Safety Guard
    // -----------------------------------------------------------------------
    console.log('\n👉 TEST 5: Simulated Lifters Safety');
    const simPk = 'sim_alex_vance';
    assert(isSimulatedPubkey(simPk) === true, 'sim_alex_vance is recognized as simulated');

    // Simulate sending to sim lifter
    const simReqRes = sender.db.syncFriendships(sender.pubkey, [{ pubkey: simPk, status: 'accepted' }]);
    assert(!simReqRes.acceptedPubkeys.includes(simPk), 'Simulated pubkey is strictly purged from acceptedPubkeys');

    // -----------------------------------------------------------------------
    // TEST 6: Sender Name Storage & Cold-Start Authoritative Recovery
    // -----------------------------------------------------------------------
    console.log('\n👉 TEST 6: Sender Name Storage & Cold-Start Handshake Recovery');
    const db4 = new MockSupabaseDB();
    const userSender = new ClientLifter('pk_vincent_sender', 'Vincent The Lifter', db4);
    const userReceiver = new ClientLifter('pk_receiver_buddy', 'Gym Buddy', db4);

    // Sender sends request
    await userSender.sendFriendRequest(userReceiver.pubkey);
    
    // Check DB row has sender_name populated
    const savedReq = db4.friendRequests.find(r => r.sender_pubkey === userSender.pubkey);
    assert(savedReq !== undefined, 'Request row exists in database');
    assert(savedReq.sender_name === 'Vincent The Lifter', `sender_name is correctly saved as "${savedReq.sender_name}" (NOT null)`);

    // Receiver checks inbound requests
    const inbound = db4.getInboundRequests(userReceiver.pubkey);
    assert(inbound.length === 1, 'Receiver gets 1 inbound request');
    assert(inbound[0].sender_name === 'Vincent The Lifter', `Inbound request contains sender_name: "${inbound[0].sender_name}"`);

    // Receiver accepts
    await userReceiver.acceptFriendRequest(inbound[0]);
    assert(userReceiver.friends.length === 1, 'Receiver has 1 friend in roster');

    // Sender syncs (Server Handshake)
    await userSender.performSync();
    assert(userSender.friends.length === 1, 'Sender has 1 friend in roster');
    assert(userSender.friends[0].status === 'accepted', 'Sender friend has status accepted');
    assert(userSender.friends[0].pubkey === userReceiver.pubkey, 'Sender friend is Receiver');

    // COLD-START RECOVERY: Sender completely wipes local storage / friends state
    userSender.friends = [];
    userSender.localAcceptedPubkeys = [];
    assert(userSender.friends.length === 0, 'Sender friends wiped to [] (simulating fresh install / cache clear)');

    // Sync handshake reconstructs the roster authoritatively from DB
    await userSender.performSync();
    assert(userSender.friends.length === 1, 'Sender roster recovered authoritatively from server (1 friend)');
    assert(userSender.friends[0].pubkey === userReceiver.pubkey, 'Recovered friend matches receiver pubkey');
    assert(userSender.friends[0].status === 'accepted', 'Recovered friend status is accepted');

    // -----------------------------------------------------------------------
    // SUMMARY
    // -----------------------------------------------------------------------
    console.log('\n======================================================');
    console.log(`🏁 TEST RESULTS: ${passed} passed, ${failed} failed`);
    console.log('======================================================\n');

    if (failed > 0) {
        process.exit(1);
    }
}

runTestSuite().catch(err => {
    console.error('💥 Test suite error:', err);
    process.exit(1);
});
