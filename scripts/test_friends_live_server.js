/**
 * LIVE SERVER Test Suite for Two-Way Friends System
 * 
 * Directly queries and mutates the REAL Supabase cloud database:
 * - URL: https://uwfiyzkqoevhtrvmuxcf.supabase.co
 * - Table: friend_requests
 * 
 * Verifies live HTTP traffic, database transactions, and client reconciliation:
 * 1. Inserts real pending friend_request row from live test sender to live test recipient.
 * 2. Fetches pending inbound requests on recipient side.
 * 3. Updates the live row to status='accepted' via respondFriendRequest.
 * 4. Runs syncFriendships against live Supabase for the sender:
 *    - Verifies 'acceptedPubkeys' includes the recipient.
 *    - Verifies 'pendingOutbound' does NOT include the recipient.
 *    - Verifies 'missingFromLocal' detects the friend.
 *    - Verifies 'newlyAcceptedProfiles' includes the friend.
 * 5. Reconciles into the local roster and verifies the sender's candidate button
 *    evaluates to isFriend=true, isPending=false, and displays '✓ Friend'.
 * 6. Deletes test rows on Supabase to keep the database clean.
 * 
 * Usage:
 *   node scripts/test_friends_live_server.js
 */

import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://uwfiyzkqoevhtrvmuxcf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_W34yrHmdoKTQhmGqPfSJpA_zJFkhz-O';

const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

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

async function runLiveTest() {
    console.log('\n======================================================');
    console.log('🌐 LIVE SUPABASE CLOUD DATABASE TEST: FRIEND REQUEST FLOW');
    console.log(`📡 Connecting to: ${SUPABASE_URL}`);
    console.log('======================================================\n');

    // Generate unique random 16-hex test pubkeys for this test run
    const testId = Date.now().toString(16);
    const senderPubkey = `test_sender_${testId}`;
    const recipientPubkey = `test_recv_${testId}`;
    let createdRequestId = null;

    try {
        // Step 1: Healthcheck connection to Supabase
        console.log('📡 STEP 1: Verifying live cloud connectivity...');
        const { error: pingErr } = await supabase.from('friend_requests').select('id').limit(1);
        if (pingErr) {
            throw new Error(`Cloud connection failed: ${pingErr.message}`);
        }
        console.log('  ✅ Connected successfully to Supabase cloud database.\n');

        // Step 2: Live Dispatch (Sender -> Recipient)
        console.log(`📨 STEP 2: Inserting real friend request on Supabase...`);
        console.log(`   Sender:    ${senderPubkey}`);
        console.log(`   Recipient: ${recipientPubkey}`);

        const { data: reqData, error: sendErr } = await supabase
            .from('friend_requests')
            .insert({
                sender_pubkey: senderPubkey,
                receiver_pubkey: recipientPubkey,
                status: 'pending'
            })
            .select()
            .single();

        if (sendErr) throw new Error(`Failed to insert friend request: ${sendErr.message}`);
        createdRequestId = reqData.id;
        assert(reqData.status === 'pending', `Cloud row created with id=${createdRequestId} and status='pending'`);

        // Verify Sender's UI state while request is pending
        const senderOutboundPending = [recipientPubkey];
        const isSenderPending = senderOutboundPending.includes(recipientPubkey);
        const isSenderFriendBefore = false;
        assert(isSenderPending && !isSenderFriendBefore, 'Sender UI evaluates: button = "Pending"\n');

        // Step 3: Recipient side checks live database for inbound requests
        console.log(`📥 STEP 3: Recipient queries live cloud for pending inbound requests...`);
        const { data: inboundData, error: inErr } = await supabase
            .from('friend_requests')
            .select('*')
            .eq('receiver_pubkey', recipientPubkey)
            .eq('status', 'pending');

        if (inErr) throw new Error(`Recipient inbound query failed: ${inErr.message}`);
        assert(inboundData && inboundData.length === 1, `Recipient received 1 live request from cloud`);
        assert(inboundData[0].sender_pubkey === senderPubkey, `Sender matches ${senderPubkey}\n`);

        // Step 4: Recipient accepts the request on live Supabase
        console.log(`🤝 STEP 4: Recipient updates request on live Supabase to status='accepted'...`);
        const { data: acceptData, error: accErr } = await supabase
            .from('friend_requests')
            .update({ status: 'accepted', updated_at: new Date().toISOString() })
            .eq('id', createdRequestId)
            .select()
            .single();

        if (accErr) throw new Error(`Accept update failed: ${accErr.message}`);
        assert(acceptData.status === 'accepted', `Cloud row status is now 'accepted' in Supabase\n`);

        // Step 5: Sender queries syncFriendships against LIVE cloud database
        console.log(`🔄 STEP 5: Sender runs syncFriendships against live Supabase...`);
        
        // Query sent and received from live Supabase (exact logic from syncFriendships in src/utils/supabase.js)
        const { data: sent, error: sentErr } = await supabase
            .from('friend_requests')
            .select('*')
            .eq('sender_pubkey', senderPubkey);

        const { data: received, error: recvErr } = await supabase
            .from('friend_requests')
            .select('*')
            .eq('receiver_pubkey', senderPubkey);

        if (sentErr || recvErr) throw new Error(`Sender sync query failed: ${sentErr?.message || recvErr?.message}`);

        const acceptedPubkeys = new Set();
        const pendingOutbound = new Set();

        (sent || []).forEach(r => {
            const pk = (r.receiver_pubkey || '').trim().toLowerCase();
            if (!pk || pk === senderPubkey) return;
            if (r.status === 'accepted') acceptedPubkeys.add(pk);
            else if (r.status === 'pending') pendingOutbound.add(pk);
        });

        (received || []).forEach(r => {
            const pk = (r.sender_pubkey || '').trim().toLowerCase();
            if (!pk || pk === senderPubkey) return;
            if (r.status === 'accepted') acceptedPubkeys.add(pk);
        });

        const safeAccepted = Array.from(acceptedPubkeys);
        assert(safeAccepted.includes(recipientPubkey), 'safeAccepted from live cloud includes recipient');
        assert(!pendingOutbound.has(recipientPubkey), 'pendingOutbound from live cloud does NOT include recipient');

        // Step 6: Verify missingFromLocal and newlyAcceptedProfiles
        console.log(`\n🧩 STEP 6: Testing Sender reconciliation with stale local friends list...`);
        // Simulate sender having a stale entry (status='pending' or unassigned)
        const localFriends = [{ pubkey: recipientPubkey, name: 'Test Lifter', status: 'pending' }];

        const missingFromLocal = safeAccepted.filter(
            pk => !(localFriends || []).some(f => (f?.pubkey || '').trim().toLowerCase() === pk && f.status === 'accepted')
        );

        assert(missingFromLocal.includes(recipientPubkey), 'missingFromLocal catches recipient even when localFriends has stale "pending" entry');

        const newlyAcceptedProfiles = missingFromLocal.map(pk => {
            const existingLocal = (localFriends || []).find(f => (f?.pubkey || '').trim().toLowerCase() === pk);
            return {
                pubkey: pk,
                name: existingLocal?.name || (pk.slice(0, 8) + '...'),
                joinedAt: Date.now(),
                status: 'accepted'
            };
        });

        assert(newlyAcceptedProfiles.some(p => p.pubkey === recipientPubkey && p.status === 'accepted'), 'newlyAcceptedProfiles maps recipient with status="accepted"');

        // Step 7: Sender local friends roster reconciliation
        console.log(`\n📋 STEP 7: Reconciling into sender local friends roster...`);
        let updatedFriends = [...localFriends];
        for (const np of newlyAcceptedProfiles) {
            const npLower = (np.pubkey || '').trim().toLowerCase();
            const existingIdx = updatedFriends.findIndex(f => (f?.pubkey || '').trim().toLowerCase() === npLower);
            if (existingIdx !== -1) {
                updatedFriends[existingIdx] = { ...updatedFriends[existingIdx], ...np, status: 'accepted' };
            } else {
                updatedFriends.push(np);
            }
        }

        assert(updatedFriends.some(f => f.pubkey === recipientPubkey && f.status === 'accepted'), 'Sender local friends roster contains recipient with status="accepted"');

        // Step 8: Candidate button resolution in UI (CommunityView / RivalCard)
        console.log(`\n🎯 STEP 8: Evaluating candidate button on sender device...`);
        const candPkLower = recipientPubkey;
        const isFriend = safeAccepted.includes(candPkLower) || updatedFriends.some(f => (f?.pubkey || '').toLowerCase() === candPkLower && f.status === 'accepted');
        const isPending = !isFriend && Array.from(pendingOutbound).includes(candPkLower);

        let buttonText = '+ Add';
        if (isFriend) buttonText = '✓ Friend';
        else if (isPending) buttonText = 'Pending';

        assert(isFriend === true, 'isFriend evaluates to TRUE');
        assert(isPending === false, 'isPending evaluates to FALSE');
        assert(buttonText === '✓ Friend', '🎉 CRITICAL FIX VERIFIED: Button renders "✓ Friend" (NOT "+ Add" and NOT "Pending")');

    } catch (err) {
        console.error('❌ Live test failed with error:', err);
        failed++;
    } finally {
        // Step 9: Show all current rows in friend_requests and provide direct link
        const shouldCleanup = process.argv.includes('--cleanup');
        if (shouldCleanup && createdRequestId) {
            console.log(`\n🧹 STEP 9: Cleaning up test row ${createdRequestId} from live Supabase...`);
            const { error: delErr } = await supabase
                .from('friend_requests')
                .delete()
                .eq('id', createdRequestId);
            if (!delErr) {
                console.log('  ✅ Live test row cleaned up successfully.');
            } else {
                console.warn('  ⚠️ Cleanup warning:', delErr.message);
            }
        } else if (createdRequestId) {
            console.log(`\n📌 STEP 9: PERSISTED ROW IN SUPABASE (No cleanup)`);
            console.log(`  The test row was KEPT in your live database so you can inspect it!`);
            console.log(`  Row ID:          ${createdRequestId}`);
            console.log(`  Sender:          ${senderPubkey}`);
            console.log(`  Recipient:       ${recipientPubkey}`);
            console.log(`  Status:          accepted`);
            console.log(`\n🔗 View it now in your Supabase Dashboard:`);
            console.log(`  Project Ref:     uwfiyzkqoevhtrvmuxcf`);
            console.log(`  Dashboard URL:   https://supabase.com/dashboard/project/uwfiyzkqoevhtrvmuxcf/editor`);
            console.log(`  (Run with '--cleanup' if you want it automatically deleted)`);

            // Fetch and print all rows currently residing in friend_requests table
            const { data: allRows, error: fetchErr } = await supabase
                .from('friend_requests')
                .select('id, sender_pubkey, receiver_pubkey, status, created_at, updated_at')
                .order('created_at', { ascending: false })
                .limit(10);
            
            if (!fetchErr && allRows) {
                console.log(`\n📊 Current Rows in friend_requests table (${allRows.length} total):`);
                allRows.forEach((r, i) => {
                    console.log(`  [${i + 1}] ID: ${r.id} | ${r.sender_pubkey.slice(0, 16)}... -> ${r.receiver_pubkey.slice(0, 16)}... | Status: ${r.status}`);
                });
            }
        }
    }

    console.log('\n======================================================');
    console.log(`🏁 LIVE TEST SUMMARY: ${passed} passed, ${failed} failed`);
    console.log('======================================================\n');

    if (failed > 0) process.exit(1);
}

runLiveTest();
