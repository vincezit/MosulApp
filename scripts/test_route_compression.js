/**
 * Test Suite: Custom User Routing, Douglas-Peucker Simplification & Community Routes
 */

import strict from 'node:assert/strict';
import { Preferences } from '@capacitor/preferences';
import {
    douglasPeucker,
    encodePolyline,
    decodePolyline,
    compressRoute,
    calculatePolylineDistanceMeters,
    pointToPolylineDistance,
    isWithinGate,
    interpolatePositionAtDistance
} from '../src/utils/routeCompression.js';
import {
    supabase,
    saveCommunityRoute,
    getLocalCommunityRoutes,
    getNearbyCommunityRoutes,
    recordRouteEffort,
    getRouteLeaderboard,
    setCommunityAccess
} from '../src/utils/supabase.js';
import { detectRegionalZone, alignTrackElevation, ElevationCache } from '../src/utils/elevationService.js';

// Mock localStorage and window for Node environment
const store = {};
global.window = global;
global.localStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); }
};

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

async function runTests() {
    console.log('\n====================================================');
    console.log('   CUSTOM ROUTING & COMMUNITY GPS ENGINE TEST SUITE   ');
    console.log('====================================================\n');

    // --- 1. Google Polyline Standard Vectors & Roundtrip ---
    console.log('--- 1. Google Polyline Algorithm & Standard Vectors ---');
    const standardVectors = [
        [38.5, -120.2],
        [40.7, -120.95],
        [43.252, -126.453]
    ];
    const encodedStandard = encodePolyline(standardVectors);
    assert(encodedStandard === '_p~iF~ps|U_ulLnnqC_mqNvxq`@',
        'Matches official Google polyline standard test vector string');

    const decodedStandard = decodePolyline(encodedStandard);
    assert(decodedStandard.length === 3, 'Decoded vector has exactly 3 coordinates');
    assert(Math.abs(decodedStandard[0][0] - 38.5) < 1e-5 && Math.abs(decodedStandard[0][1] - (-120.2)) < 1e-5,
        'Decoded point #1 matches original within 1e-5 precision (~1.1m)');
    assert(Math.abs(decodedStandard[2][0] - 43.252) < 1e-5 && Math.abs(decodedStandard[2][1] - (-126.453)) < 1e-5,
        'Decoded point #3 matches original within 1e-5 precision');

    // --- 2. Douglas-Peucker Polyline Simplification ---
    console.log('\n--- 2. Douglas-Peucker Simplification & Geometry Preservation ---');
    // Straight line of 200 points
    const straightLine = Array.from({ length: 200 }, (_, i) => ({
        lat: 53.5500 + i * 0.00005,
        lon: 9.9900
    }));
    const simplifiedStraight = douglasPeucker(straightLine, 2.5);
    assert(simplifiedStraight.length === 2,
        `Collinear line of 200 points collapses strictly to 2 endpoints (got ${simplifiedStraight.length})`);
    assert(Math.abs(simplifiedStraight[0].lat - 53.5500) < 1e-5, 'Start point is preserved');
    assert(Math.abs(simplifiedStraight[1].lat - straightLine[199].lat) < 1e-5, 'End point is preserved');

    // Route with sharp 90-degree corner
    const cornerTrack = [
        { lat: 53.550, lon: 9.990 },
        { lat: 53.551, lon: 9.990 },
        { lat: 53.552, lon: 9.990 }, // corner vertex
        { lat: 53.552, lon: 9.991 },
        { lat: 53.552, lon: 9.992 }
    ];
    const simplifiedCorner = douglasPeucker(cornerTrack, 2.5);
    assert(simplifiedCorner.length === 3,
        `Sharp 90-degree turn preserves exactly start, corner vertex, and finish (got ${simplifiedCorner.length})`);
    assert(Math.abs(simplifiedCorner[1].lat - 53.552) < 1e-5 && Math.abs(simplifiedCorner[1].lng - 9.990) < 1e-5,
        'Corner turn vertex is accurately preserved');

    // --- 3. 5K GPS Run Track Compression & Payload Target ---
    console.log('\n--- 3. 5K GPS Run Compression (~300-500 pts, ~1.5 KB Target) ---');
    // Simulate 3,600 raw 1Hz points (~4.5 km winding urban route in Hamburg)
    const rawTrack5k = [];
    let curLat = 53.5500;
    let curLng = 9.9900;
    for (let i = 0; i < 3600; i++) {
        const bearing = Math.sin(i / 150) * 2.0 + (i / 400);
        curLat += Math.cos(bearing) * 0.000011;
        curLng += Math.sin(bearing) * 0.000017;
        rawTrack5k.push({ lat: curLat, lon: curLng });
    }

    const compressed = compressRoute(rawTrack5k, { targetPoints: 350, maxPoints: 500, initialEpsilon: 2.5 });
    assert(compressed.originalCount === 3600, 'Original count is 3,600 GPS points');
    assert(compressed.compressedCount >= 50 && compressed.compressedCount <= 500,
        `Compressed count is within target 50-500 points (got ${compressed.compressedCount} pts)`);
    assert(compressed.byteSize <= 2048,
        `Compressed polyline string size is under 2.0 KB target (got ${compressed.sizeKb} KB, ${compressed.byteSize} bytes)`);
    assert(compressed.compressionRatio > 80.0,
        `Compression ratio is over 80% bandwidth/storage reduction (got ${compressed.compressionRatio}%)`);

    // Verify distance along compressed polyline matches original within 2%
    const rawDist = calculatePolylineDistanceMeters(rawTrack5k);
    const compDist = calculatePolylineDistanceMeters(compressed.points);
    const distDiffPct = Math.abs(compDist - rawDist) / rawDist * 100;
    assert(distDiffPct < 2.0,
        `Polyline distance preserved within 2% tolerance (raw: ${rawDist}m, comp: ${compDist}m, delta: ${distDiffPct.toFixed(2)}%)`);

    // --- 4. Regional Zone & City Detection ---
    console.log('\n--- 4. Regional Zone & City Auto-Detection ---');
    const hamburgZone = detectRegionalZone(53.55, 9.99);
    assert(hamburgZone && hamburgZone.name === 'Hamburg', 'Correctly detects Hamburg city zone (53.55, 9.99)');

    const tokyoZone = detectRegionalZone(35.68, 139.75);
    assert(tokyoZone && tokyoZone.name === 'Tokyo', 'Correctly detects Tokyo city zone (35.68, 139.75)');

    const munichZone = detectRegionalZone(48.14, 11.58);
    assert(munichZone && munichZone.name === 'Munich', 'Correctly detects Munich city zone (48.14, 11.58)');

    const varnaZone = detectRegionalZone(43.21, 27.91);
    assert(varnaZone && varnaZone.name === 'Varna', 'Correctly detects Varna city zone (43.21, 27.91)');

    const parisZone = detectRegionalZone(48.8566, 2.3522);
    assert(parisZone === null, 'Returns null for regions outside bundled DEM zones');

    // --- 5. Supabase & Local Community Route Client Helper ---
    console.log('\n--- 5. Supabase Client & Offline-First Community Routes ---');
    const routePayload = {
        name: 'Alster Lake 5.2k Outer Loop',
        city: 'Hamburg',
        distance_meters: 5210,
        elevation_gain_meters: 18,
        points: Array.from({ length: 41 }, (_, i) => ({ lat: 53.55 + i * 0.00045, lon: 9.99 })),
        encoded_polyline: compressed.encodedPolyline,
        start_lat: 53.5500,
        start_lng: 9.9900,
        end_lat: 53.5505,
        end_lng: 9.9902
    };

    const savedResult = await saveCommunityRoute(routePayload);
    assert(savedResult.success === true, 'Successfully saved community route');
    assert(savedResult.route.id !== undefined, 'Route assigned valid ID');
    assert(savedResult.route.name === 'Alster Lake 5.2k Outer Loop', 'Route name is preserved');
    assert(savedResult.route.distance_meters > 1000 && savedResult.route.distance_meters < 1700, 'Distance is derived from the sanitized track');
    assert(savedResult.route.elevation_gain_meters === 18, 'Elevation gain in meters preserved');

    const localRoutes = getLocalCommunityRoutes();
    assert(localRoutes.length >= 1, `Local routes list contains saved route (count: ${localRoutes.length})`);
    const imperialPalace = localRoutes.find(r => r.id === 'seed-route-tokyo-palace');
    assert(imperialPalace && imperialPalace.is_sample === true, 'Built-in Imperial Palace route is tagged as sample template');

    // Nearby route search within 5 km
    const nearbyHamburg = await getNearbyCommunityRoutes({
        lat: 53.5520,
        lng: 9.9910,
        radiusKm: 5.0
    });
    assert(nearbyHamburg.length >= 1, 'Finds route within 5 km of Hamburg coordinate');
    assert(nearbyHamburg[0].distanceToStartKm < 1.0,
        `Calculates distance to start gate correctly (~${nearbyHamburg[0].distanceToStartKm.toFixed(3)} km)`);

    // Far away query (Berlin, 250 km away)
    const nearbyBerlin = await getNearbyCommunityRoutes({
        lat: 52.5200,
        lng: 13.4050,
        radiusKm: 5.0
    });
    assert(nearbyBerlin.length === 0, 'Rejects route outside 5 km radius');

    // --- 6. Route Efforts & Leaderboards (CR & PR) ---
    console.log('\n--- 6. Route Efforts & PR/CR Leaderboards ---');
    const effort1 = await recordRouteEffort({
        route_id: savedResult.route.id,
        user_id: 'runner_alice',
        elapsed_seconds: 1450,
        moving_seconds: 1420,
        avg_pace_seconds: 272.55 // ~4:32/km
    });
    assert(effort1.success === true, 'Recorded effort for Alice');

    const effort2 = await recordRouteEffort({
        route_id: savedResult.route.id,
        user_id: 'runner_bob',
        elapsed_seconds: 1380,
        moving_seconds: 1360,
        avg_pace_seconds: 261.03 // ~4:21/km (faster!)
    });
    assert(effort2.success === true, 'Recorded effort for Bob');

    const leaderboard = await getRouteLeaderboard(savedResult.route.id);
    assert(leaderboard.length === 2, 'Leaderboard contains both efforts');
    assert(leaderboard[0].user_id === 'runner_bob', 'Course Record (CR) leader is Bob (1360s < 1420s)');
    assert(leaderboard[1].user_id === 'runner_alice', 'Second place is Alice');

    // --- 7. Navigation Engine: Off-Route Detection, Gates & Ghost Pacer Interpolation ---
    console.log('\n--- 7. Navigation Engine: Off-Route Detection, Gates & Ghost Pacer ---');

    // Reference polyline: North-South path from 53.5500 to 53.5600 at lon 9.9900 (~1,111m)
    const testRoutePolyline = [
        { lat: 53.5500, lng: 9.9900 },
        { lat: 53.5550, lng: 9.9900 },
        { lat: 53.5600, lng: 9.9900 }
    ];

    // Off-route distance checks
    const onRoutePoint = { lat: 53.5525, lon: 9.9900 };
    const onRouteDev = pointToPolylineDistance(onRoutePoint, testRoutePolyline);
    assert(onRouteDev.distance < 0.1, `Point directly on polyline yields ~0m deviation (got ${onRouteDev.distance.toFixed(2)}m)`);

    // Shift point 20m East: at 53.55 deg lat, 1 deg lon is ~66,350m -> 20m is ~0.0003014 deg
    const dev20mPoint = { lat: 53.5525, lon: 9.9900 + (20 / (111412.84 * Math.cos(53.5525 * Math.PI / 180))) };
    const dev20mResult = pointToPolylineDistance(dev20mPoint, testRoutePolyline);
    assert(Math.abs(dev20mResult.distance - 20) < 0.5, `Point 20m off path returns ~20m deviation (got ${dev20mResult.distance.toFixed(1)}m)`);
    assert(dev20mResult.distance <= 35, '20m deviation is safely below 35m off-route threshold');

    // Shift point 50m East (well above 35m off-route threshold)
    const dev50mPoint = { lat: 53.5525, lon: 9.9900 + (50 / (111412.84 * Math.cos(53.5525 * Math.PI / 180))) };
    const dev50mResult = pointToPolylineDistance(dev50mPoint, testRoutePolyline);
    assert(Math.abs(dev50mResult.distance - 50) < 0.5, `Point 50m off path returns ~50m deviation (got ${dev50mResult.distance.toFixed(1)}m)`);
    assert(dev50mResult.distance > 35, '50m deviation accurately triggers >35m off-route condition');

    // Edge case: Empty / null polyline
    const nullPolylineResult = pointToPolylineDistance(onRoutePoint, []);
    assert(nullPolylineResult.distance === Infinity, 'Empty polyline returns Infinity deviation safely');

    // Start/Finish Gate Detection (~25m radius)
    const gateLat = 53.5500;
    const gateLng = 9.9900;
    assert(isWithinGate(gateLat, gateLng, gateLat, gateLng, 25.0) === true, 'Exact gate coordinate is within gate');

    // Point 15m away from gate
    const gate15mLat = gateLat + (15 / 111132.95);
    assert(isWithinGate(gate15mLat, gateLng, gateLat, gateLng, 25.0) === true, 'Runner at 15m is within 25m gate radius');

    // Point 24m away from gate
    const gate24mLat = gateLat + (24 / 111132.95);
    assert(isWithinGate(gate24mLat, gateLng, gateLat, gateLng, 25.0) === true, 'Runner at 24m is within 25m gate radius');

    // Point 35m away from gate
    const gate35mLat = gateLat + (35 / 111132.95);
    assert(isWithinGate(gate35mLat, gateLng, gateLat, gateLng, 25.0) === false, 'Runner at 35m is outside 25m gate radius');

    // Custom 50m radius parameter
    assert(isWithinGate(gate35mLat, gateLng, gateLat, gateLng, 50.0) === true, 'Runner at 35m is inside custom 50m gate radius');

    // Ghost Pacer Position Interpolation
    const totalRouteDist = calculatePolylineDistanceMeters(testRoutePolyline);
    assert(totalRouteDist > 1000 && totalRouteDist < 1200, `Total route distance is ~1,111m (got ${totalRouteDist.toFixed(1)}m)`);

    // At 0m: Ghost is at start
    const ghostAt0 = interpolatePositionAtDistance(testRoutePolyline, 0);
    assert(Math.abs(ghostAt0.lat - 53.5500) < 1e-5 && Math.abs(ghostAt0.lng - 9.9900) < 1e-5, 'Ghost at 0m matches route start');

    // At midpoint (50% distance)
    const ghostAtMid = interpolatePositionAtDistance(testRoutePolyline, totalRouteDist / 2);
    assert(Math.abs(ghostAtMid.lat - 53.5550) < 1e-4 && Math.abs(ghostAtMid.lng - 9.9900) < 1e-4, 'Ghost at midpoint matches polyline center coordinate');

    // At full distance
    const ghostAtFinish = interpolatePositionAtDistance(testRoutePolyline, totalRouteDist);
    assert(Math.abs(ghostAtFinish.lat - 53.5600) < 1e-5 && Math.abs(ghostAtFinish.lng - 9.9900) < 1e-5, 'Ghost at full distance matches finish gate');

    // Beyond full distance (clamped to finish without overflow/NaN)
    const ghostBeyond = interpolatePositionAtDistance(testRoutePolyline, totalRouteDist + 500);
    assert(Math.abs(ghostBeyond.lat - 53.5600) < 1e-5 && Math.abs(ghostBeyond.lng - 9.9900) < 1e-5, 'Ghost beyond full distance clamps safely to finish');

    // Exercise the upload boundary with mocked consent and a local-only insert.
    const originalFrom = supabase.from;
    const originalRandom = Math.random;
    const uploads = [];
    try {
        await Preferences.set({ key: 'raid_sharing_consent', value: 'true' });
        setCommunityAccess(true);
        Math.random = () => 0.5;
        supabase.from = table => ({
            insert: async rows => {
                strict.equal(table, 'community_routes');
                uploads.push(...rows);
                return { error: null };
            }
        });
        const straight = routePayload.points;
        const switchbacks = straight.map((pt, i) => ({ ...pt, lon: pt.lon + (i % 2) * 0.0004 }));
        const loop = [...straight, ...straight.slice(0, -1).reverse(), ...straight.slice(1)];
        for (const points of [straight, switchbacks, loop]) {
            const result = await saveCommunityRoute({ ...routePayload, creator_id: 'test-runner', points });
            const record = uploads.at(-1);
            const line = decodePolyline(record.encoded_polyline);
            strict.deepEqual(line[0], [record.start_lat, record.start_lng]);
            strict.deepEqual(line.at(-1), [record.end_lat, record.end_lng]);
            strict.equal(record.distance_meters, Math.round(calculatePolylineDistanceMeters(line)));
            strict.equal(result.cloudSynced, true);
            strict.ok(!('points' in record));
            for (const endpoint of [points[0], points.at(-1)]) {
                strict.ok(pointToPolylineDistance(endpoint, line).distance >= 300);
            }
        }
        assert(uploads.length === 3 && decodePolyline(uploads[0].encoded_polyline).length === 2,
            'Straight, switchback and revisiting tracks are trimmed before compression');

        for (const points of [undefined, straight.slice(0, 3), straight.slice(0, 6),
            [...straight, { lat: NaN, lon: 9.99 }], [...straight, { lat: 91, lon: 9.99 }]]) {
            await strict.rejects(saveCommunityRoute({ ...routePayload, points, creator_id: 'test-runner' }));
        }
        await Preferences.set({ key: 'raid_sharing_consent', value: 'false' });
        const local = await saveCommunityRoute({ ...routePayload, creator_id: 'test-runner' });
        assert(!local.cloudSynced && uploads.length === 3, 'Invalid tracks and disabled sharing never upload');
    } finally {
        supabase.from = originalFrom;
        await Preferences.remove({ key: 'raid_sharing_consent' });
        Math.random = originalRandom;
    }

    const originalFetch = globalThis.fetch;
    const calls = [];
    try {
        globalThis.fetch = async (url, options) => {
            calls.push({ url, options });
            if (url.startsWith('/dem/')) throw new Error('Missing local grid');
            const { latitude } = JSON.parse(options.body);
            return { ok: true, json: async () => ({ elevation: latitude.map(() => 42) }) };
        };
        ElevationCache.clearMemory();
        const track = routePayload.points.map((pt, i) => ({ ...pt, dist: i * 0.1, altitude: 20 + i }));
        const regional = await alignTrackElevation(track);
        const remote = track.map(pt => ({ ...pt, lat: pt.lat + 10.000123 }));
        const recorded = await alignTrackElevation(remote);
        assert(calls.length === 1 && calls[0].url.startsWith('/dem/') &&
            regional.every(pt => pt.elevation === pt.altitude) && recorded.every(pt => pt.elevation === pt.altitude),
            'Missing local terrain and cold caches use recorded altitude without external requests');

        await alignTrackElevation(remote, { onlineElevation: true });
        const request = calls[1];
        strict.equal(request.url, 'https://api.open-meteo.com/v1/elevation');
        const { latitude, longitude } = JSON.parse(request.options.body);
        strict.ok(latitude.length > 0);
        for (const [i, lat] of latitude.entries()) {
            const lon = longitude[i];
            strict.equal(lat, Number(lat.toFixed(3)));
            strict.equal(lon, Number(lon.toFixed(3)));
            for (const endpoint of [remote[0], remote.at(-1)]) {
                strict.ok(calculatePolylineDistanceMeters([endpoint, { lat, lon }]) >= 400);
            }
        }
        await alignTrackElevation(remote.slice(0, 5), { onlineElevation: true });
        assert(calls.length === 2, 'Online elevation sends only rounded samples outside both endpoint zones');
    } finally {
        globalThis.fetch = originalFetch;
        ElevationCache.clearMemory();
    }

    // Summary
    console.log('\n====================================================');
    console.log(`TEST RESULTS: ${passed} Passed, ${failed} Failed`);
    console.log('====================================================\n');

    if (failed > 0) {
        process.exit(1);
    }
}

runTests().catch(err => {
    console.error('Test run error:', err);
    process.exit(1);
});
