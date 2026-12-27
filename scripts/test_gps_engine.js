/**
 * Automated Test Suite for GPS Engine, Auto-Pause, Elevation Filtering, and GAP
 * 
 * Verifies mathematical soundness, noise suppression, and sensor fusion correctness.
 */

import {
    calculateDistance,
    GpsQualityGate,
    GpsKalmanFilter,
    AutoPauseTracker,
    HysteresisElevationFilter,
    calculateMinettiGAP,
    interpolateSplit,
    getSportConfig
} from '../src/utils/gpsEngine.js';

import {
    ElevationCache,
    DemAnchorGrid
} from '../src/utils/elevationService.js';

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`  ✅ PASS: ${message}`);
        passCount++;
    } else {
        console.error(`  ❌ FAIL: ${message}`);
        failCount++;
    }
}

console.log('====================================================');
console.log('   PRECISION BIOMECHANICAL GPS & TELEMETRY ENGINE   ');
console.log('====================================================\n');

// -------------------------------------------------------------
// 1. HAVERSINE DISTANCE ACCURACY
// -------------------------------------------------------------
console.log('--- 1. Haversine Distance Accuracy ---');
{
    // Same coordinate must yield 0 distance
    const zeroDist = calculateDistance(48.8566, 2.3522, 48.8566, 2.3522);
    assert(zeroDist === 0, 'Distance between identical coordinates is 0.0 km');

    // Equator 1 degree longitude (~111.32 km)
    const eqDist = calculateDistance(0.0, 0.0, 0.0, 1.0);
    assert(Math.abs(eqDist - 111.19) < 0.5, `Equator 1 deg longitude is ~111.2 km (got ${eqDist.toFixed(2)} km)`);

    // 100m north at equator (100m = 0.1km, 1 deg lat ~ 111.19km -> ~0.000899 deg)
    const hundredMeters = calculateDistance(0.0, 0.0, 0.00089928, 0.0);
    assert(Math.abs(hundredMeters - 0.1) < 0.002, `100m north delta is 0.100 km (got ${hundredMeters.toFixed(3)} km)`);
}

// -------------------------------------------------------------
// 2. GPS QUALITY GATE & TELEPORT REJECTION
// -------------------------------------------------------------
console.log('\n--- 2. GPS Quality Gate & Teleport Rejection ---');
{
    const gate = new GpsQualityGate('run');

    // Inaccurate point (> 25m initially, > 20m settled) must be rejected
    const badAccuracy = gate.isValid({
        coords: { latitude: 52.52, longitude: 13.405, accuracy: 35 },
        timestamp: 1000
    });
    assert(badAccuracy === false, 'Point with 35m accuracy is rejected (> 25m threshold)');

    // Accurate point (<= 20m) must be accepted
    const goodPoint1 = gate.isValid({
        coords: { latitude: 52.52000, longitude: 13.40500, accuracy: 8 },
        timestamp: 1000
    });
    assert(goodPoint1 === true, 'Initial point with 8m accuracy is accepted');

    // Simulate 3 good points to settle fix count
    gate.isValid({ coords: { latitude: 52.52001, longitude: 13.40500, accuracy: 8 }, timestamp: 2000 });
    gate.isValid({ coords: { latitude: 52.52002, longitude: 13.40500, accuracy: 8 }, timestamp: 3000 });

    // Settled gate rejects points > 20m
    const badSettled = gate.isValid({
        coords: { latitude: 52.52003, longitude: 13.40500, accuracy: 22 },
        timestamp: 4000
    });
    assert(badSettled === false, 'Settled fix with 22m accuracy is rejected (> 20m threshold)');

    const lastPos = { lat: 52.52002, lon: 13.40500, timestamp: 3000 };

    // Impossible jump: 500m in 1 second = 500 m/s (running max is 12 m/s)
    // 500m north is approx +0.0045 deg lat
    const teleportPoint = gate.isValid({
        coords: { latitude: 52.52450, longitude: 13.40500, accuracy: 6 },
        timestamp: 4000 // 1 sec later
    }, lastPos);
    assert(teleportPoint === false, 'Impossible teleport (500m in 1s) is rejected');

    // Realistic running stride: 3 meters in 1 second = 3 m/s (~10.8 km/h)
    // 3m north is approx +0.000027 deg lat
    const stridePoint = gate.isValid({
        coords: { latitude: 52.520054, longitude: 13.40500, accuracy: 5 },
        timestamp: 4000
    }, lastPos);
    assert(stridePoint === true, 'Realistic running velocity (3 m/s) is accepted');
}

// -------------------------------------------------------------
// 3. 2D KINEMATIC KALMAN FILTER & STATIONARY WANDER DAMPING
// -------------------------------------------------------------
console.log('\n--- 3. 2D Kinematic Kalman Filter & Stationary Drift ---');
{
    const kalman = new GpsKalmanFilter();
    const baseLat = 40.7128;
    const baseLon = -74.0060;

    // Simulate 300 seconds (5 minutes) of a stationary user with GPS noise
    // Standard deviation ~ 5 meters (~0.000045 deg)
    let accumulatedDistanceWithThreshold = 0;
    let lastAccepted = null;
    let t = 1000000;

    for (let i = 0; i < 300; i++) {
        t += 1000;
        // Pseudo-random Gaussian jitter around stationary spot
        const jitterLat = baseLat + (Math.sin(i * 13) * 0.00004);
        const jitterLon = baseLon + (Math.cos(i * 17) * 0.00004);

        // Filter while stationary / paused
        const smoothed = kalman.filter(jitterLat, jitterLon, 8, t, true);

        if (!lastAccepted) {
            lastAccepted = smoothed;
        } else {
            const dist = calculateDistance(lastAccepted.lat, lastAccepted.lon, smoothed.lat, smoothed.lon);
            // GPS deadband in tracker is 2m (0.002 km)
            if (dist >= 0.002) {
                accumulatedDistanceWithThreshold += dist;
                lastAccepted = smoothed;
            }
        }
    }

    assert(
        accumulatedDistanceWithThreshold < 0.02,
        `5-minute stationary wander produces < 20m drift (got ${(accumulatedDistanceWithThreshold * 1000).toFixed(1)}m)`
    );

    // Verify dynamic movement tracking
    const dynamicKalman = new GpsKalmanFilter();
    let moveTime = 2000000;
    let smoothCoord = null;
    for (let i = 0; i < 10; i++) {
        moveTime += 1000;
        // Moving steadily north at 3 m/s (~0.000027 deg/s)
        const curLat = baseLat + (i * 0.000027);
        smoothCoord = dynamicKalman.filter(curLat, baseLon, 5, moveTime, false);
    }
    assert(smoothCoord !== null && smoothCoord.lat > baseLat, 'Dynamic movement is tracked smoothly northward');
}

// -------------------------------------------------------------
// 4. AUTO-PAUSE STATE MACHINE & MOVING TIME ACCOUNTING
// -------------------------------------------------------------
console.log('\n--- 4. Auto-Pause State Machine & Moving Time ---');
{
    const runTracker = new AutoPauseTracker('run');
    let time = 1000;

    // Start moving at 3.0 m/s (10.8 km/h)
    runTracker.update(3.0, time);
    assert(runTracker.isEffectivelyPaused() === false, 'Moving at 3.0 m/s is active (not paused)');

    // Run for 10 seconds
    for (let i = 0; i < 10; i++) {
        time += 1000;
        runTracker.update(3.0, time);
    }
    assert(runTracker.movingTime === 10, `Moving time is 10s after 10s of running (got ${runTracker.movingTime}s)`);

    // Stop at a traffic light (speed drops to 0.2 m/s)
    // Debounce threshold is 2 ticks for responsive auto-pause
    time += 1000;
    runTracker.update(0.2, time); // tick 1 below threshold
    assert(runTracker.isEffectivelyPaused() === false, '1 tick below threshold still active');

    time += 1000;
    runTracker.update(0.2, time); // tick 2 below threshold -> triggers auto-pause
    assert(runTracker.isEffectivelyPaused() === true, 'Auto-pause triggers after 2 consecutive ticks below threshold');

    // Wait at red light for 30 seconds
    const movingTimeBeforeStop = runTracker.movingTime;
    for (let i = 0; i < 30; i++) {
        time += 1000;
        runTracker.update(0.1, time);
    }

    assert(
        runTracker.movingTime === movingTimeBeforeStop,
        `Moving time stays frozen during 30s pause (${runTracker.movingTime}s vs ${movingTimeBeforeStop}s)`
    );

    // Resume running (speed increases to 2.8 m/s for 3 ticks)
    time += 1000;
    runTracker.update(2.8, time); // tick 1
    time += 1000;
    runTracker.update(2.8, time); // tick 2
    time += 1000;
    runTracker.update(2.8, time); // tick 3 -> resumes
    assert(runTracker.isEffectivelyPaused() === false, 'Auto-resumes after 3 consecutive ticks above resume speed');
    assert(runTracker.movingTime >= movingTimeBeforeStop + 2, 'Resumed tracker credits 2 startup ticks assumed');

    // Test Cycling Config
    const cycleTracker = new AutoPauseTracker('cycle');
    assert(cycleTracker.config.pauseSpeedMs === 1.4, 'Cycling pause threshold is 1.4 m/s (5.04 km/h)');
    assert(cycleTracker.config.defaultSplitKm === 5.0, 'Cycling split interval is 5.0 km');

    // Test Walking Config & Pace Delta Trigger
    const walkTracker = new AutoPauseTracker('walk');
    assert(walkTracker.config.pauseSpeedMs === 0.60, 'Walking pause threshold is 0.60 m/s (~2.16 km/h)');
    assert(walkTracker.config.resumeSpeedMs === 0.85, 'Walking resume threshold is 0.85 m/s (~3.06 km/h)');
    assert(walkTracker.config.pausePaceThreshold === 22.0, 'Walking pause pace threshold is 22.0 min/km');

    // Walk for 5 seconds at 1.4 m/s (pace ~11.9 min/km)
    let walkTime = 50000;
    for (let i = 0; i < 5; i++) {
        walkTime += 1000;
        walkTracker.update(1.4, walkTime);
    }
    assert(walkTracker.isEffectivelyPaused() === false, 'Walking actively at 1.4 m/s is not paused');

    // Sudden halt: speed drops to 0.55 m/s (pace 30.3 min/km -> delta +18.4 min/km)
    walkTime += 1000;
    walkTracker.update(0.55, walkTime); // tick 1
    walkTime += 1000;
    walkTracker.update(0.55, walkTime); // tick 2 -> triggers pause
    assert(walkTracker.isEffectivelyPaused() === true, 'Pace delta & threshold triggers auto-pause on walk');
}

// -------------------------------------------------------------
// 5. HYSTERESIS ELEVATION FILTER (0m FALSE CLIMB ON FLAT GROUND)
// -------------------------------------------------------------
console.log('\n--- 5. Hysteresis Elevation Filter & Grade ---');
{
    const elevFilter = new HysteresisElevationFilter();

    // 1. Simulate 1 km of flat terrain with +/- 1.5m barometer/GPS altitude noise
    let flatGain = 0;
    for (let d = 0; d <= 1.0; d += 0.02) { // every 20m
        const noisyAlt = 100.0 + (Math.sin(d * 50) * 1.5);
        const res = elevFilter.addReading(noisyAlt, d);
        flatGain = res.totalGain;
    }

    assert(
        flatGain === 0,
        `Flat terrain noise (+/-1.5m) produces strictly 0m elevation gain (got ${flatGain}m)`
    );

    // 2. Simulate genuine 50m hill climb over 500m (10% slope)
    const hillFilter = new HysteresisElevationFilter();
    let hillGain = 0;
    let hillGrade = 0;
    for (let d = 0; d <= 0.5; d += 0.025) { // 500m in 25m steps
        const alt = 100.0 + (d / 0.5) * 50.0; // from 100m to 150m
        const res = hillFilter.addReading(alt, d);
        hillGain = res.totalGain;
        hillGrade = res.currentGrade;
    }

    assert(
        Math.abs(hillGain - 50) <= 2.5,
        `50m hill climb registers ~50m gain (got ${hillGain.toFixed(1)}m)`
    );
    assert(
        Math.abs(hillGrade - 0.10) <= 0.02,
        `Grade on 50m / 500m slope is ~10% (got ${(hillGrade * 100).toFixed(1)}%)`
    );

    // 3. Fine-grained micro-climb (stairs / short 15m ramp): 3.5m vertical climb over 15 meters
    const stairsFilter = new HysteresisElevationFilter();
    stairsFilter.addReading(10.0, 0.0);
    stairsFilter.addReading(10.8, 0.003);
    stairsFilter.addReading(11.8, 0.007);
    stairsFilter.addReading(12.7, 0.011);
    const stairsRes = stairsFilter.addReading(13.5, 0.015); // +3.5m over 15m
    assert(
        Math.abs(stairsRes.totalGain - 3.5) < 0.2,
        `Fine-grained 3.5m stairs climb over 15m distance registers immediately with zero lag (+${stairsRes.totalGain}m)`
    );
}

// -------------------------------------------------------------
// 6. MINETTI GRADE ADJUSTED PACE (GAP)
// -------------------------------------------------------------
console.log('\n--- 6. Minetti Grade Adjusted Pace (GAP) ---');
{
    const flatPace = 5.0; // 5:00 min/km

    // 1. Flat ground: GAP equals flat pace
    const gapFlat = calculateMinettiGAP(flatPace, 0.0);
    assert(Math.abs(gapFlat - flatPace) < 0.01, `Flat ground GAP matches pace: ${gapFlat.toFixed(2)} min/km`);

    // 2. Uphill (+8% grade): Running at 6:00 min/km uphill takes equivalent energy to ~4:45 min/km flat
    const uphillPace = 6.0;
    const gapUphill = calculateMinettiGAP(uphillPace, 0.08);
    assert(
        gapUphill < uphillPace,
        `Uphill GAP is faster than actual pace: ${gapUphill.toFixed(2)} min/km vs ${uphillPace} min/km actual`
    );

    // 3. Downhill (-8% grade): Running at 4:30 min/km downhill takes equivalent energy to ~5:15 min/km flat
    const downhillPace = 4.5;
    const gapDownhill = calculateMinettiGAP(downhillPace, -0.08);
    assert(
        gapDownhill > downhillPace,
        `Downhill GAP is slower than actual pace: ${gapDownhill.toFixed(2)} min/km vs ${downhillPace} min/km actual`
    );

    // 4. Extreme grade clamp (sanity boundary)
    const extremeGap = calculateMinettiGAP(5.0, 0.50); // 50% cliff
    assert(extremeGap > 0 && isFinite(extremeGap), 'Extreme grade is safely clamped and finite');
}

// -------------------------------------------------------------
// 7. FRACTIONAL SPLIT BOUNDARY INTERPOLATION
// -------------------------------------------------------------
console.log('\n--- 7. Fractional Split Boundary Interpolation ---');
{
    const prevPt = { distKm: 0.95, timeSec: 285, alt: 100.0, elevGain: 12.0 };
    const currPt = { distKm: 1.05, timeSec: 315, alt: 110.0, elevGain: 16.0 };
    const targetKm = 1.0;

    const split = interpolateSplit(prevPt, currPt, targetKm);

    assert(split.distKm === 1.0, 'Interpolated split distance is exactly target 1.0 km');
    // Fraction is (1.0 - 0.95) / (1.05 - 0.95) = 0.5
    // Time should be exactly 285 + 0.5 * 30 = 300s
    assert(Math.abs(split.timeSec - 300) < 0.1, `Interpolated split time is exactly 300s (got ${split.timeSec}s)`);
    // Alt should be 100 + 0.5 * 10 = 105m
    assert(Math.abs(split.alt - 105.0) < 0.1, `Interpolated split altitude is exactly 105m (got ${split.alt}m)`);
    // ElevGain should be 12 + 0.5 * 4 = 14m
    assert(Math.abs(split.elevGain - 14.0) < 0.1, `Interpolated cumulative elevation gain is 14m (got ${split.elevGain}m)`);
}

// -------------------------------------------------------------
// 8. ELEVATION CACHE & DEM ANCHOR GRID
// -------------------------------------------------------------
console.log('\n--- 8. Elevation Cache & DemAnchorGrid ---');
{
    // Test spatial memory caching
    await ElevationCache.put(52.520, 13.405, 34.5);
    const cachedElev = await ElevationCache.get(52.520, 13.405);
    assert(cachedElev === 34.5, `ElevationCache correctly stores and retrieves 34.5m`);

    // Test bilinear interpolation in DemAnchorGrid
    const gridRows = [];
    // 10x10 grid with elevation equal to (row * 10 + col)
    for (let r = 0; r < 10; r++) {
        for (let c = 0; c < 10; c++) {
            gridRows.push(100 + r * 5 + c * 2);
        }
    }
    const centerLat = 50.0;
    const centerLon = 10.0;
    const grid = new DemAnchorGrid(centerLat, centerLon, gridRows);

    // Center point should match center elevation exactly
    const centerElev = grid.getGridElevation(centerLat, centerLon);
    assert(centerElev !== null && Math.abs(centerElev - 135.0) < 0.01, `Grid center elevation interpolates correctly (${centerElev?.toFixed(1)}m)`);

    // Point outside grid returns null
    const outsideElev = grid.getGridElevation(51.0, 10.0);
    assert(outsideElev === null, 'Point outside anchor grid returns null (safe fallback)');
}

// -------------------------------------------------------------
// 9. FLAT COASTAL / SEA-LEVEL WALK (SUPPRESSES 51m PHANTOM GAIN)
// -------------------------------------------------------------
console.log('\n--- 9. Flat Coastal Walk & DEM Noise Suppression ---');
{
    const coastalFilter = new HysteresisElevationFilter();
    let totalDist = 0;
    // Simulate 300 GPS fixes (15-minute coastal walk next to sea level)
    // Lateral wander causes DEM altitude to oscillate between 2m (sea) and 5m (promenade)
    for (let i = 0; i < 300; i++) {
        totalDist += 0.003; // 3 meters per step
        const noisyCoastAlt = 4.0 + 1.2 * Math.sin(i * 0.15) + (Math.random() * 0.8 - 0.4);
        coastalFilter.addReading(noisyCoastAlt, totalDist);
    }

    assert(
        coastalFilter.totalGain === 0,
        `15-minute coastal walk with cross-track DEM ripples yields strictly 0m false gain (got ${coastalFilter.totalGain}m)`
    );
}

// -------------------------------------------------------------
// 10. BACKGROUND GAP RECONCILIATION (SCREEN LOCK / POCKET)
// -------------------------------------------------------------
console.log('\n--- 10. Background Gap Reconciliation (Screen Lock / Pocket) ---');
{
    const tracker = new AutoPauseTracker('run');
    tracker.update(3.0, 1000); // 1st second moving at 3 m/s

    // Phone put in pocket for 120 seconds, user continues walking at 1.4 m/s (168 meters)
    tracker.reconcileBackgroundGap(120, 1.4);

    assert(
        tracker.isEffectivelyPaused() === false,
        'Active walking (1.4 m/s) in pocket keeps tracker unpaused upon return'
    );
    assert(
        tracker.movingTime === 120,
        `Moving time correctly credits 120s of active walking in pocket (got ${tracker.movingTime}s)`
    );

    // Phone put in pocket for 60 seconds while waiting at a red light (0 m/s implied speed)
    tracker.reconcileBackgroundGap(60, 0.1);

    assert(
        tracker.isEffectivelyPaused() === true,
        'Stationary wait (0.1 m/s) in pocket triggers pause upon return'
    );
    assert(
        tracker.movingTime === 120,
        `Moving time stays frozen at 120s during stationary red light wait in pocket (got ${tracker.movingTime}s)`
    );
}

// -------------------------------------------------------------
// 11. UNDERPASS SPIKE REJECTION (+57m GLITCH FILTERING)
// -------------------------------------------------------------
console.log('\n--- 11. Underpass Spike Rejection (+57m Glitch Filtering) ---');
{
    const underpassFilter = new HysteresisElevationFilter();
    underpassFilter.addReading(100.0, 0.0);
    underpassFilter.addReading(100.2, 0.05);
    underpassFilter.addReading(100.1, 0.10);

    // Enter underpass for 150m, exit with a wild +57m GPS reacquisition spike (157.0m)
    // The filter must clamp the single-reading spike and not commit a 57m climb!
    underpassFilter.addReading(157.0, 0.25);
    // Next reading settles back to normal ground level (100.3m)
    const settledRes = underpassFilter.addReading(100.3, 0.27);

    assert(
        settledRes.totalGain === 0,
        `Underpass +57m GPS reacquisition spike produces strictly 0m false gain (got ${settledRes.totalGain}m)`
    );
}

console.log('\n====================================================');
console.log(`TEST RESULTS: ${passCount} Passed, ${failCount} Failed`);
console.log('====================================================');

if (failCount > 0) {
    process.exit(1);
} else {
    process.exit(0);
}

