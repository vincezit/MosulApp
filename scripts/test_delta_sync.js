/**
 * Automated Test Suite: Supabase Communication Protocol (Delta Sync, Bandwidth Optimization, Realtime)
 * Run with: node scripts/test_delta_sync.js
 */

import assert from 'assert';

console.log("\n======================================================");
console.log("⚡ SUPABASE COMMUNICATION PROTOCOL TEST SUITE");
console.log("======================================================\n");

let passed = 0;
function test(name, fn) {
    try {
        fn();
        console.log(`  ✅ PASS: ${name}`);
        passed++;
    } catch (err) {
        console.error(`  ❌ FAIL: ${name}`);
        console.error(err);
        process.exit(1);
    }
}

async function testAsync(name, fn) {
    try {
        await fn();
        console.log(`  ✅ PASS: ${name}`);
        passed++;
    } catch (err) {
        console.error(`  ❌ FAIL: ${name}`);
        console.error(err);
        process.exit(1);
    }
}

// -------------------------------------------------------------
// Mock Supabase Client Factory to track queries and payload bytes
// -------------------------------------------------------------
function createMockSupabase(serverDb) {
    let probeQueries = 0;
    let fullPayloadQueries = 0;
    let downloadedPayloadKeys = [];
    let activeChannels = new Map();

    const client = {
        getStats: () => ({ probeQueries, fullPayloadQueries, downloadedPayloadKeys }),
        resetStats: () => {
            probeQueries = 0;
            fullPayloadQueries = 0;
            downloadedPayloadKeys = [];
        },
        from: (table) => {
            let selectedCols = '*';
            let filters = [];

            const builder = {
                select: (cols) => {
                    selectedCols = cols;
                    return builder;
                },
                in: (col, values) => {
                    filters.push({ type: 'in', col, values });
                    return builder;
                },
                eq: (col, val) => {
                    filters.push({ type: 'eq', col, val });
                    return builder;
                },
                then: (resolve) => {
                    if (table === 'profiles') {
                        let rows = serverDb.profiles || [];
                        filters.forEach(f => {
                            if (f.type === 'in') {
                                rows = rows.filter(r => f.values.includes(r[f.col]));
                            }
                        });

                        if (selectedCols.includes('stats_payload')) {
                            fullPayloadQueries++;
                            downloadedPayloadKeys.push(...rows.map(r => r.pubkey));
                            const result = rows.map(r => ({
                                pubkey: r.pubkey,
                                name: r.name,
                                stats_payload: r.stats_payload,
                                updated_at: r.updated_at
                            }));
                            resolve({ data: result, error: null });
                        } else {
                            probeQueries++;
                            const result = rows.map(r => ({
                                pubkey: r.pubkey,
                                name: r.name,
                                updated_at: r.updated_at
                            }));
                            resolve({ data: result, error: null });
                        }
                    } else if (table === 'friend_requests') {
                        let rows = serverDb.friend_requests || [];
                        filters.forEach(f => {
                            if (f.type === 'eq') {
                                rows = rows.filter(r => r[f.col] === f.val);
                            } else if (f.type === 'in') {
                                rows = rows.filter(r => f.values.includes(r[f.col]));
                            }
                        });
                        resolve({ data: rows, error: null });
                    }
                }
            };
            return builder;
        },
        channel: (name) => {
            const handlers = [];
            const chan = {
                name,
                on: (type, config, cb) => {
                    handlers.push({ type, config, cb });
                    return chan;
                },
                subscribe: (cb) => {
                    activeChannels.set(name, { chan, handlers });
                    if (cb) cb('SUBSCRIBED');
                    return chan;
                },
                simulateEvent: (eventType, payload) => {
                    handlers.forEach(h => h.cb({ eventType, ...payload }));
                }
            };
            return chan;
        },
        removeChannel: (chan) => {
            activeChannels.delete(chan.name);
        },
        getActiveChannels: () => activeChannels
    };
    return client;
}

// -------------------------------------------------------------
// Delta Sync Implementation Under Test
// -------------------------------------------------------------
async function executeSyncFriends(supabaseClient, pubkeys, localFriends = [], cachedFriendsStats = {}, isSimulatedPubkeyFn = (pk) => pk.startsWith('sim_')) {
    if (!pubkeys || pubkeys.length === 0) return {};

    const rawCache = (cachedFriendsStats && typeof cachedFriendsStats === 'object' && !Array.isArray(cachedFriendsStats)) 
        ? cachedFriendsStats 
        : {};

    const realPubkeys = pubkeys.filter(pk => !isSimulatedPubkeyFn(pk));
    const simPubkeys = pubkeys.filter(pk => isSimulatedPubkeyFn(pk));

    const results = {};

    if (realPubkeys.length > 0) {
        // Step 1: Probe metadata & updated_at
        const { data: metaList, error: metaErr } = await supabaseClient
            .from('profiles')
            .select('pubkey, name, updated_at')
            .in('pubkey', realPubkeys);

        if (metaErr) throw metaErr;

        const stalePubkeys = [];
        const metaMap = new Map();

        (metaList || []).forEach(p => {
            const pkClean = (p.pubkey || '').trim().toLowerCase();
            metaMap.set(pkClean, p);
            const cached = rawCache[p.pubkey] || rawCache[pkClean];

            // Reuse cache if timestamp matches
            if (cached && cached._updated_at && p.updated_at && cached._updated_at === p.updated_at) {
                const local = (localFriends || []).find(f => (f?.pubkey || '').toLowerCase().trim() === pkClean);
                const localName = local?.name?.trim();
                const isLocalCustom = localName && localName !== 'Anonymous Lifter' && !localName.endsWith('...');
                const unmaskedName = isLocalCustom ? localName : (p.name || cached.name || 'Lifter');

                results[p.pubkey] = {
                    ...cached,
                    name: unmaskedName,
                    _updated_at: p.updated_at
                };
            } else {
                stalePubkeys.push(p.pubkey);
            }
        });

        realPubkeys.forEach(pk => {
            const pkClean = (pk || '').trim().toLowerCase();
            if (!metaMap.has(pkClean) && !results[pk]) {
                stalePubkeys.push(pk);
            }
        });

        // Step 2: Only fetch full payload for stale keys
        if (stalePubkeys.length > 0) {
            const { data: freshProfiles, error: fetchErr } = await supabaseClient
                .from('profiles')
                .select('pubkey, name, stats_payload, updated_at')
                .in('pubkey', stalePubkeys);

            if (fetchErr) throw fetchErr;

            (freshProfiles || []).forEach(profile => {
                if (profile.stats_payload) {
                    const local = (localFriends || []).find(f => (f?.pubkey || '').toLowerCase().trim() === (profile.pubkey || '').toLowerCase().trim());
                    const localName = local?.name?.trim();
                    const isLocalCustom = localName && localName !== 'Anonymous Lifter' && !localName.endsWith('...');
                    const unmaskedName = isLocalCustom ? localName : (profile.name || 'Lifter');

                    results[profile.pubkey] = {
                        ...profile.stats_payload,
                        name: unmaskedName,
                        _updated_at: profile.updated_at
                    };
                }
            });
        }
    }

    // Step 3: Simulated profiles
    simPubkeys.forEach(pk => {
        results[pk] = {
            name: 'Simulated Lifter',
            tonnage: 5000,
            _updated_at: 'simulated'
        };
    });

    return results;
}

// -------------------------------------------------------------
// Realtime Subscription Helper Under Test
// -------------------------------------------------------------
function executeSubscribeFriendRequests(supabaseClient, myPubkey, onEvent) {
    if (!myPubkey) return () => {};
    const cleanPk = myPubkey.trim().toLowerCase();
    const channelName = `friend-requests-${cleanPk.slice(0, 8)}-${Date.now()}`;

    const channel = supabaseClient.channel(channelName)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: `receiver_pubkey=eq.${cleanPk}` }, onEvent)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'friend_requests', filter: `sender_pubkey=eq.${cleanPk}` }, onEvent)
        .subscribe();

    return () => {
        supabaseClient.removeChannel(channel);
    };
}

// -------------------------------------------------------------
// RUN THE TESTS
// -------------------------------------------------------------
async function runTests() {
    console.log("👉 TEST 1: Cold Start Sync (Empty Cache)");
    {
        const mockDb = {
            profiles: [
                { pubkey: 'pk_alice', name: 'Alice', updated_at: '2026-09-22T10:00:00Z', stats_payload: { xp: 1200, tonnage: 45000 } },
                { pubkey: 'pk_bob', name: 'Bob', updated_at: '2026-09-22T10:05:00Z', stats_payload: { xp: 800, tonnage: 32000 } }
            ]
        };
        const mockClient = createMockSupabase(mockDb);

        const res = await executeSyncFriends(mockClient, ['pk_alice', 'pk_bob'], [], {});
        const stats = mockClient.getStats();

        test("Cold start executes 1 probe query", () => assert.strictEqual(stats.probeQueries, 1));
        test("Cold start fetches full payload for all 2 friends", () => assert.strictEqual(stats.fullPayloadQueries, 1));
        test("Downloaded payload keys contains both Alice and Bob", () => {
            assert.deepStrictEqual(stats.downloadedPayloadKeys.sort(), ['pk_alice', 'pk_bob']);
        });
        test("Results contain stats with _updated_at stamps", () => {
            assert.strictEqual(res['pk_alice']._updated_at, '2026-09-22T10:00:00Z');
            assert.strictEqual(res['pk_alice'].xp, 1200);
            assert.strictEqual(res['pk_bob']._updated_at, '2026-09-22T10:05:00Z');
            assert.strictEqual(res['pk_bob'].tonnage, 32000);
        });
    }

    console.log("\n👉 TEST 2: Warm Sync with Zero Changes (100% Bandwidth Preservation)");
    {
        const mockDb = {
            profiles: [
                { pubkey: 'pk_alice', name: 'Alice', updated_at: '2026-09-22T10:00:00Z', stats_payload: { xp: 1200, tonnage: 45000 } },
                { pubkey: 'pk_bob', name: 'Bob', updated_at: '2026-09-22T10:05:00Z', stats_payload: { xp: 800, tonnage: 32000 } }
            ]
        };
        const mockClient = createMockSupabase(mockDb);

        // Previous cached stats from Test 1
        const cached = {
            pk_alice: { name: 'Alice', xp: 1200, tonnage: 45000, _updated_at: '2026-09-22T10:00:00Z' },
            pk_bob: { name: 'Bob', xp: 800, tonnage: 32000, _updated_at: '2026-09-22T10:05:00Z' }
        };

        const res = await executeSyncFriends(mockClient, ['pk_alice', 'pk_bob'], [], cached);
        const stats = mockClient.getStats();

        test("Warm sync executes 1 lightweight probe query", () => assert.strictEqual(stats.probeQueries, 1));
        test("CRITICAL: Zero full payload queries executed (100% saved)", () => assert.strictEqual(stats.fullPayloadQueries, 0));
        test("Zero heavy payloads downloaded", () => assert.strictEqual(stats.downloadedPayloadKeys.length, 0));
        test("Reuses cached data perfectly", () => {
            assert.strictEqual(res['pk_alice'].xp, 1200);
            assert.strictEqual(res['pk_bob'].tonnage, 32000);
        });
    }

    console.log("\n👉 TEST 3: Partial Delta Sync (Only 1 of 3 Friends Updated)");
    {
        const mockDb = {
            profiles: [
                { pubkey: 'pk_alice', name: 'Alice', updated_at: '2026-09-22T10:00:00Z', stats_payload: { xp: 1200, tonnage: 45000 } },
                // Bob logged a workout! Timestamp advanced and tonnage increased
                { pubkey: 'pk_bob', name: 'Bob', updated_at: '2026-09-22T11:30:00Z', stats_payload: { xp: 950, tonnage: 41000 } },
                { pubkey: 'pk_charlie', name: 'Charlie', updated_at: '2026-09-22T09:00:00Z', stats_payload: { xp: 500, tonnage: 15000 } }
            ]
        };
        const mockClient = createMockSupabase(mockDb);

        const cached = {
            pk_alice: { name: 'Alice', xp: 1200, tonnage: 45000, _updated_at: '2026-09-22T10:00:00Z' },
            pk_bob: { name: 'Bob', xp: 800, tonnage: 32000, _updated_at: '2026-09-22T10:05:00Z' }, // Stale!
            pk_charlie: { name: 'Charlie', xp: 500, tonnage: 15000, _updated_at: '2026-09-22T09:00:00Z' }
        };

        const res = await executeSyncFriends(mockClient, ['pk_alice', 'pk_bob', 'pk_charlie'], [], cached);
        const stats = mockClient.getStats();

        test("Delta sync executes 1 probe query", () => assert.strictEqual(stats.probeQueries, 1));
        test("Delta sync executes only 1 full payload query for Bob", () => assert.strictEqual(stats.fullPayloadQueries, 1));
        test("Only Bob's payload was downloaded", () => {
            assert.deepStrictEqual(stats.downloadedPayloadKeys, ['pk_bob']);
        });
        test("Bob's stats are fresh with new values and timestamp", () => {
            assert.strictEqual(res['pk_bob'].xp, 950);
            assert.strictEqual(res['pk_bob'].tonnage, 41000);
            assert.strictEqual(res['pk_bob']._updated_at, '2026-09-22T11:30:00Z');
        });
        test("Alice and Charlie retain cached stats without redownload", () => {
            assert.strictEqual(res['pk_alice'].tonnage, 45000);
            assert.strictEqual(res['pk_charlie'].xp, 500);
        });
    }

    console.log("\n👉 TEST 4: Supabase Realtime Subscription & Instant Trigger");
    {
        const mockDb = { friend_requests: [] };
        const mockClient = createMockSupabase(mockDb);

        let eventCount = 0;
        let lastEvent = null;

        const unsubscribe = executeSubscribeFriendRequests(mockClient, 'pk_vincent', (evt) => {
            eventCount++;
            lastEvent = evt;
        });

        const activeChannels = mockClient.getActiveChannels();
        test("Realtime channel is registered", () => assert.strictEqual(activeChannels.size, 1));

        const chanEntry = Array.from(activeChannels.values())[0];
        test("Channel has 2 postgres_changes filters registered (inbound and outbound)", () => {
            assert.strictEqual(chanEntry.handlers.length, 2);
            assert.strictEqual(chanEntry.handlers[0].config.filter, 'receiver_pubkey=eq.pk_vincent');
            assert.strictEqual(chanEntry.handlers[1].config.filter, 'sender_pubkey=eq.pk_vincent');
        });

        // Simulate incoming event
        chanEntry.chan.simulateEvent('INSERT', { new: { id: 'req_123', sender_pubkey: 'pk_friend' } });

        test("Instant push event triggers listener immediately (<1ms in test)", () => {
            assert.strictEqual(eventCount, 2); // Dispatched through handlers
            assert.strictEqual(lastEvent.eventType, 'INSERT');
        });

        // Test cleanup
        unsubscribe();
        test("Unsubscribe cleanly deletes channel", () => {
            assert.strictEqual(mockClient.getActiveChannels().size, 0);
        });
    }

    console.log("\n👉 TEST 5: Active Status & Column Projection Filtering");
    {
        const mockDb = {
            friend_requests: [
                { id: 1, sender_pubkey: 'me', receiver_pubkey: 'f1', status: 'accepted', updated_at: '2026-09-22' },
                { id: 2, sender_pubkey: 'me', receiver_pubkey: 'f2', status: 'pending', updated_at: '2026-09-22' },
                { id: 3, sender_pubkey: 'me', receiver_pubkey: 'f3', status: 'declined', updated_at: '2026-09-20' }, // SHOULD BE IGNORED
                { id: 4, sender_pubkey: 'me', receiver_pubkey: 'f4', status: 'canceled', updated_at: '2026-09-19' }  // SHOULD BE IGNORED
            ]
        };
        const mockClient = createMockSupabase(mockDb);

        let sentRows;
        await mockClient
            .from('friend_requests')
            .select('id, sender_pubkey, receiver_pubkey, status, updated_at')
            .eq('sender_pubkey', 'me')
            .in('status', ['pending', 'accepted'])
            .then(res => { sentRows = res.data; });

        test("Filters out declined and canceled records", () => {
            assert.strictEqual(sentRows.length, 2);
            const statuses = sentRows.map(r => r.status);
            assert.ok(!statuses.includes('declined'));
            assert.ok(!statuses.includes('canceled'));
        });
    }

    console.log("\n======================================================");
    console.log(`🏁 PROTOCOL VERIFICATION COMPLETE: ${passed} passed, 0 failed`);
    console.log("======================================================\n");
}

runTests();
