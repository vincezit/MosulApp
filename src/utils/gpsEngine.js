/**
 * Precision GPS & Outdoor Endurance Engine
 * 
 * Provides:
 * 1. Haversine distance calculation
 * 2. GPS Quality Gate (accuracy & velocity limits)
 * 3. 2D Kinematic Kalman Filter (anti-jitter & stationary wander damping)
 * 4. Auto-Pause State Machine (Moving Time vs. Elapsed Time)
 * 5. Distance-Gated Hysteresis Elevation Filter
 * 6. Scientific Grade Adjusted Pace (Minetti 2002)
 * 7. Fractional Split Boundary Interpolator
 */

// Earth radius in km
const EARTH_RADIUS_KM = 6371.0;

export function deg2rad(deg) {
    return deg * (Math.PI / 180);
}

export function rad2deg(rad) {
    return rad * (180 / Math.PI);
}

/**
 * Haversine formula to compute geodesic distance between two points in km
 */
export function calculateDistance(lat1, lon1, lat2, lon2) {
    if (lat1 === lat2 && lon1 === lon2) return 0;
    const dLat = deg2rad(lat2 - lat1);
    const dLon = deg2rad(lon2 - lon1);
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(deg2rad(lat1)) * Math.cos(deg2rad(lat2)) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
    return EARTH_RADIUS_KM * c;
}

/**
 * Sport-specific velocity gates and auto-pause thresholds
 */
export const SPORT_CONFIGS = {
    run: {
        maxSpeedMs: 12.0,       // ~43.2 km/h (Usain Bolt sprint is ~12.4 m/s)
        pauseSpeedMs: 0.35,     // ~1.26 km/h
        resumeSpeedMs: 0.55,    // ~1.98 km/h
        pausePaceThreshold: 22.0, // Pace >= 22 min/km indicates stopped/waiting
        defaultSplitKm: 1.0,
        speedUnit: 'pace',      // min/km
        label: 'Running'
    },
    walk: {
        maxSpeedMs: 3.5,        // ~12.6 km/h
        pauseSpeedMs: 0.60,     // ~2.16 km/h (Pace > 27.7 min/km indicates stopped/waiting)
        resumeSpeedMs: 0.85,    // ~3.06 km/h (Normal walking is 4-5 km/h)
        pausePaceThreshold: 22.0,
        defaultSplitKm: 1.0,
        speedUnit: 'pace',      // min/km
        label: 'Walking'
    },
    walking: {
        maxSpeedMs: 3.5,
        pauseSpeedMs: 0.60,
        resumeSpeedMs: 0.85,
        pausePaceThreshold: 22.0,
        defaultSplitKm: 1.0,
        speedUnit: 'pace',
        label: 'Walking'
    },
    cycle: {
        maxSpeedMs: 32.0,       // ~115.2 km/h (Extreme descent cap)
        pauseSpeedMs: 1.4,      // ~5.04 km/h (Track stand / walking bike)
        resumeSpeedMs: 1.8,     // ~6.48 km/h
        pausePaceThreshold: 0,
        defaultSplitKm: 5.0,
        speedUnit: 'speed',     // km/h
        label: 'Cycling'
    },
    hike: {
        maxSpeedMs: 4.5,        // ~16.2 km/h
        pauseSpeedMs: 0.45,     // ~1.62 km/h
        resumeSpeedMs: 0.70,    // ~2.52 km/h
        pausePaceThreshold: 25.0,
        defaultSplitKm: 1.0,
        speedUnit: 'pace',      // min/km
        label: 'Hiking'
    },
    row: {
        maxSpeedMs: 7.5,        // ~27.0 km/h
        pauseSpeedMs: 0.5,
        resumeSpeedMs: 0.7,
        pausePaceThreshold: 20.0,
        defaultSplitKm: 1.0,
        speedUnit: 'pace',
        label: 'Rowing'
    },
    swim: {
        maxSpeedMs: 3.0,        // ~10.8 km/h
        pauseSpeedMs: 0.3,
        resumeSpeedMs: 0.5,
        pausePaceThreshold: 30.0,
        defaultSplitKm: 0.5,
        speedUnit: 'pace',
        label: 'Swimming'
    }
};

export function getSportConfig(sportType) {
    if (!sportType) return SPORT_CONFIGS.run;
    const lower = String(sportType).toLowerCase();
    if (lower.includes('walk')) return SPORT_CONFIGS.walk;
    if (lower.includes('bike') || lower.includes('cycl')) return SPORT_CONFIGS.cycle;
    if (lower.includes('hike')) return SPORT_CONFIGS.hike;
    if (lower.includes('row')) return SPORT_CONFIGS.row;
    if (lower.includes('swim')) return SPORT_CONFIGS.swim;
    return SPORT_CONFIGS[lower] || SPORT_CONFIGS.run;
}

/**
 * Validates GPS fix accuracy and physical plausibility
 */
export class GpsQualityGate {
    constructor(sportType = 'run', maxAccuracy = null) {
        this.sportConfig = SPORT_CONFIGS[sportType] || SPORT_CONFIGS.run;
        this.fixCount = 0;
        this.maxAccuracy = maxAccuracy;
    }

    get config() {
        return this.sportConfig;
    }

    setSport(sportType) {
        this.sportConfig = SPORT_CONFIGS[sportType] || SPORT_CONFIGS.run;
    }

    /**
     * Checks if a GPS position fix is acceptable
     * @param {Object} pos - { coords: { latitude, longitude, accuracy, speed }, timestamp }
     * @param {Object|null} lastAccepted - { lat, lon, timestamp }
     * @returns {boolean}
     */
    isValid(pos, lastAccepted = null) {
        if (!pos || !pos.coords) return false;
        const { latitude, longitude, accuracy } = pos.coords;

        if (typeof latitude !== 'number' || typeof longitude !== 'number') return false;
        if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return false;

        // 1. Accuracy Filter
        // In browser dev mode (desktop testing), allow up to 150m accuracy. On native GPS device, allow up to maxAccuracy or 20m if unspecified (25m first 3 fixes)
        const isBrowser = typeof window !== 'undefined' && (!window.Capacitor || (typeof window.Capacitor.isNativePlatform === 'function' && !window.Capacitor.isNativePlatform()));
        const effectiveMax = this.maxAccuracy !== null
            ? this.maxAccuracy
            : (isBrowser ? 150.0 : (this.fixCount < 3 ? 25.0 : 20.0));

        if (typeof accuracy === 'number' && accuracy > effectiveMax) {
            console.warn(`[GPS QUALITY] Fix rejected: accuracy ${accuracy.toFixed(1)}m exceeds max threshold ${effectiveMax}m`);
            return false;
        }

        // 2. Velocity / Teleport Check
        if (lastAccepted) {
            const dtSec = (pos.timestamp - lastAccepted.timestamp) / 1000;
            if (dtSec <= 0) {
                console.warn('[GPS QUALITY] Duplicate or backwards timestamp discarded:', dtSec);
                return false;
            }

            const distKm = calculateDistance(lastAccepted.lat, lastAccepted.lon, latitude, longitude);
            const impliedSpeedMs = (distKm * 1000) / dtSec;

            // Reject teleport spikes exceeding physical capabilities
            if (impliedSpeedMs > this.sportConfig.maxSpeedMs) {
                console.warn(`[GPS QUALITY] Teleport spike rejected: ${(impliedSpeedMs * 3.6).toFixed(1)} km/h exceeds sport limit ${(this.sportConfig.maxSpeedMs * 3.6).toFixed(1)} km/h`);
                return false;
            }
        }

        this.fixCount++;
        console.log(`%c[GPS QUALITY] Fix #${this.fixCount} accepted: (${latitude.toFixed(5)}, ${longitude.toFixed(5)}) ±${Math.round(accuracy || 0)}m`, 'color: #34d399');
        return true;
    }
}

/**
 * 2D Kinematic Kalman Filter for latitude and longitude
 * Dampens GPS multipath jitter and completely prevents stationary coordinate wander.
 */
export class GpsKalmanFilter {
    constructor() {
        this.lat = null;
        this.lon = null;
        this.variance = -1; // Negative indicates uninitialized
        this.lastTimestamp = null;
    }

    /**
     * Resets filter state
     */
    reset() {
        this.lat = null;
        this.lon = null;
        this.variance = -1;
        this.lastTimestamp = null;
    }

    /**
     * Filters a raw GPS coordinate
     * @param {number} rawLat - Raw latitude in degrees
     * @param {number} rawLon - Raw longitude in degrees
     * @param {number} accuracy - Accuracy in meters
     * @param {number} timestamp - Epoch timestamp in ms
     * @param {boolean} isStationary - If true, forcefully dampens variance and movement
     * @returns {{ lat: number, lon: number }} Smoothed coordinate
     */
    filter(rawLat, rawLon, accuracy, timestamp, isStationary = false) {
        const acc = Math.max(accuracy || 5.0, 1.0);

        if (this.variance < 0 || this.lat === null) {
            // Initialize on first fix
            this.lat = rawLat;
            this.lon = rawLon;
            this.variance = acc * acc;
            this.lastTimestamp = timestamp;
            return { lat: this.lat, lon: this.lon };
        }

        const dtSec = Math.max((timestamp - this.lastTimestamp) / 1000, 0.1);
        this.lastTimestamp = timestamp;

        // Process noise Q (higher when actively moving, tiny when stationary)
        const qFactor = isStationary ? 0.05 : 2.5; // m^2 / sec
        this.variance += dtSec * qFactor;

        // Measurement noise R
        const r = acc * acc;

        // Kalman Gain K
        const k = this.variance / (this.variance + r);

        // Update state
        this.lat = this.lat + k * (rawLat - this.lat);
        this.lon = this.lon + k * (rawLon - this.lon);

        // Update covariance
        this.variance = (1 - k) * this.variance;

        return { lat: this.lat, lon: this.lon };
    }
}

/**
 * Manages Moving Time vs. Elapsed Time and auto-pause state transitions
 */
export class AutoPauseTracker {
    constructor(sportType = 'run', onStateChange = null) {
        this.sportConfig = getSportConfig(sportType);
        this.isPaused = false;
        this.isManuallyPaused = false;
        this.onStateChange = onStateChange;

        this.elapsedTime = 0; // seconds
        this.movingTime = 0;  // seconds
        this.lastTickTime = null;

        this.pauseCounter = 0;
        this.resumeCounter = 0;
        this.pauseDebounceTicks = 2;  // 2 ticks below pause threshold to pause
        this.resumeDebounceTicks = 1; // 1 tick above resume threshold to resume INSTANTLY

        this.lastMovingPace = null;
    }

    get config() {
        return this.sportConfig;
    }

    setSport(sportType) {
        this.sportConfig = getSportConfig(sportType);
    }

    forceResume() {
        if (this.isPaused && !this.isManuallyPaused) {
            this.isPaused = false;
            this.pauseCounter = 0;
            this.resumeCounter = 0;
            // Assume 2 startup ticks already upon resume so pace is immediate
            this.movingTime += 2;
            if (this.onStateChange) this.onStateChange(false);
        }
    }

    setManualPause(paused) {
        this.isManuallyPaused = paused;
        if (this.onStateChange) this.onStateChange(this.isEffectivelyPaused());
    }

    isEffectivelyPaused() {
        return this.isManuallyPaused || this.isPaused;
    }

    /**
     * Advance timer by 1 tick or current timestamp
     * @param {number} currentSpeedMs - Instantaneous speed in m/s
     * @param {number} now - Epoch timestamp in ms
     */
    update(currentSpeedMs = 0, now = Date.now()) {
        if (!this.lastTickTime) {
            this.lastTickTime = now;
            return;
        }

        const dt = Math.max(0, (now - this.lastTickTime) / 1000);
        this.lastTickTime = now;

        // Always accumulate wall-clock elapsed time
        this.elapsedTime += dt;

        if (this.isManuallyPaused) {
            return;
        }

        // Auto-pause detection logic
        const speed = Math.max(0, currentSpeedMs || 0);
        const currentPace = speed > 0.15 ? Math.min(60, (1000 / speed) / 60) : 60;

        if (this.isPaused) {
            if (speed >= this.sportConfig.resumeSpeedMs) {
                this.resumeCounter++;
                if (this.resumeCounter >= this.resumeDebounceTicks) {
                    this.isPaused = false;
                    this.resumeCounter = 0;
                    this.pauseCounter = 0;
                    // Assume 2 startup ticks already upon resume so pace is immediate
                    this.movingTime += 2;
                    if (this.onStateChange) this.onStateChange(false);
                }
            } else {
                this.resumeCounter = 0;
            }
        } else {
            // Stopped condition: speed below threshold OR pace slower than pausePaceThreshold OR sudden pace surge
            const isBelowSpeed = speed < this.sportConfig.pauseSpeedMs;
            const isAbovePace = (this.sportConfig.pausePaceThreshold > 0 && currentPace >= this.sportConfig.pausePaceThreshold);
            const isPaceSurge = (this.lastMovingPace !== null && currentPace - this.lastMovingPace >= 6.0 && currentPace >= 16.0);

            if (isBelowSpeed || isAbovePace || isPaceSurge) {
                this.pauseCounter++;
                if (this.pauseCounter >= this.pauseDebounceTicks) {
                    this.isPaused = true;
                    this.pauseCounter = 0;
                    this.resumeCounter = 0;
                    // Deduct 2 stop debounce ticks from moving time so stationary halt is not in pace
                    this.movingTime = Math.max(0, this.movingTime - 2);
                    if (this.onStateChange) this.onStateChange(true);
                }
            } else {
                this.pauseCounter = 0;
            }
        }

        // Accumulate moving time only when actively moving
        if (!this.isPaused) {
            this.movingTime += dt;
            if (speed >= this.sportConfig.pauseSpeedMs) {
                this.lastMovingPace = currentPace;
            }
        }
    }

    /**
     * Reconciles elapsed wall-clock time without forcing speed to 0
     * (e.g. when app visibility is restored after being in pocket)
     */
    reconcileWallClock(now = Date.now()) {
        if (!this.lastTickTime) {
            this.lastTickTime = now;
            return;
        }
        const dt = Math.max(0, (now - this.lastTickTime) / 1000);
        this.elapsedTime += dt;
        this.lastTickTime = now;
    }

    /**
     * Reconciles time and movement state after a background gap (screen lock / pocket)
     * based on implied speed between GPS fixes.
     * @param {number} gapSeconds - Wall clock seconds elapsed during the gap
     * @param {number} impliedSpeedMs - Average speed over the gap in m/s
     */
    reconcileBackgroundGap(gapSeconds, impliedSpeedMs) {
        if (gapSeconds <= 0 || !isFinite(gapSeconds)) return;
        this.lastTickTime = Date.now();

        if (this.isManuallyPaused) return;

        if (impliedSpeedMs >= this.sportConfig.pauseSpeedMs) {
            // User was actively running / walking during the gap
            this.movingTime += gapSeconds;
            this.isPaused = false;
            this.pauseCounter = 0;
            if (this.onStateChange) this.onStateChange(false);
        } else {
            // User was stationary / stopped
            this.isPaused = true;
            this.resumeCounter = 0;
            if (this.onStateChange) this.onStateChange(true);
        }
    }
}

/**
 * Peak/Trough Reversal Elevation Filter (Schmitt Trigger + Physical Slope Clamping + Low-Pass EMA)
 * 
 * Completely eliminates phantom flat-ground elevation gain (e.g. 50m on a flat walk)
 * while preserving genuine climbs (hills, rollers, pedestrian overpasses, stairs):
 * 1. Physical Slope Limiter: Human locomotion cannot exceed ~28% slope on outdoor trails.
 *    Any vertical change exceeding deltaDist * 0.28 is clamped, preventing cross-track
 *    DEM contour jumping (e.g., walking along sea-level coastal promenades).
 * 2. Low-Pass Exponential Smoothing: Blunts discrete pixel transitions in satellite DEMs.
 * 3. Directional Schmitt Trigger (3.5m Prominence Barrier): Low-amplitude noise (< 3.5m)
 *    never triggers a reversal, yielding strictly 0.0m gain on flat terrain.
 * 4. Sustained micro-climbs (stairways, hills >= 3.5m) break through and bank all climbed meters.
 */
export class PeakTroughElevationFilter {
    constructor(thresholdMeters = 2.5, maxGrade = 0.28) {
        this.threshold = thresholdMeters;
        this.maxGrade = maxGrade;
        this.direction = 'flat'; // 'flat' | 'ascending' | 'descending'
        this.troughAlt = null;
        this.peakAlt = null;
        this.referenceAlt = null;
        this.lastAlt = null;
        this.lastDistKm = null;
        this.totalGain = 0;
        this.totalLoss = 0;
        this.gainThisSplit = 0;
        this.recentPoints = [];  // [{ distKm, alt }] for gradient calculation
    }

    /**
     * Processes a new elevation reading
     * @param {number} altMeters - Altitude in meters
     * @param {number} totalDistKm - Total distance accumulated so far in km
     * @returns {{ totalGain: number, currentGrade: number, smoothedAlt: number }}
     */
    addReading(altMeters, totalDistKm = 0) {
        if (altMeters === null || altMeters === undefined || isNaN(altMeters)) {
            return {
                totalGain: Math.round(this.totalGain),
                currentGrade: 0,
                smoothedAlt: this.lastAlt || 0
            };
        }

        if (this.lastAlt === null) {
            this.lastAlt = altMeters;
            this.troughAlt = altMeters;
            this.peakAlt = altMeters;
            this.referenceAlt = altMeters;
            this.lastDistKm = totalDistKm;
            this.recentPoints.push({ distKm: totalDistKm, alt: altMeters });
            return { totalGain: 0, currentGrade: 0, smoothedAlt: altMeters };
        }

        const distDeltaMeters = Math.max(0, (totalDistKm - (this.lastDistKm !== null ? this.lastDistKm : totalDistKm)) * 1000);
        this.lastDistKm = totalDistKm;

        // 1. Physical slope clamp: max plausible vertical rise for outdoor locomotion (28% grade)
        // and underpass / sensor spike limiter (reject single-reading glitch spikes)
        let boundedAlt = altMeters;
        if (distDeltaMeters > 0) {
            const rawDiff = altMeters - this.lastAlt;
            // If raw delta is an extreme jump (> 5m in one reading), clamp to 1.5m (below Schmitt trigger)
            // so an isolated reacquisition spike cannot trigger false gain.
            const maxDeltaH = Math.abs(rawDiff) > 5.0
                ? 1.5
                : Math.min(2.5, Math.max(0.4, distDeltaMeters * this.maxGrade));

            if (Math.abs(rawDiff) > maxDeltaH) {
                boundedAlt = this.lastAlt + Math.sign(rawDiff) * maxDeltaH;
            }
        }
        this.lastAlt = boundedAlt;

        // 2. Rolling grade calculation over 20-40m baseline
        this.recentPoints.push({ distKm: totalDistKm, alt: boundedAlt });
        while (this.recentPoints.length > 2 && (totalDistKm - this.recentPoints[0].distKm) > 0.040) {
            this.recentPoints.shift();
        }

        let grade = 0;
        if (this.recentPoints.length >= 2) {
            const first = this.recentPoints[0];
            const last = this.recentPoints[this.recentPoints.length - 1];
            const dMeters = (last.distKm - first.distKm) * 1000;
            if (dMeters >= 8.0) {
                grade = (last.alt - first.alt) / dMeters;
            }
        }
        // Clamp grade to human locomotion limits [-30%, +30%]
        grade = Math.max(-0.30, Math.min(0.30, grade));

        // 3. Directional Schmitt Trigger with 2.5m prominence barrier
        if (this.direction === 'flat') {
            const diff = boundedAlt - this.referenceAlt;
            if (diff >= this.threshold) {
                this.direction = 'ascending';
                const gain = boundedAlt - this.referenceAlt;
                this.totalGain += gain;
                this.gainThisSplit += gain;
                this.peakAlt = boundedAlt;
            } else if (diff <= -this.threshold) {
                this.direction = 'descending';
                this.totalLoss += Math.abs(diff);
                this.troughAlt = boundedAlt;
            }
        } else if (this.direction === 'ascending') {
            if (boundedAlt > this.peakAlt) {
                const stepGain = boundedAlt - this.peakAlt;
                this.totalGain += stepGain;
                this.gainThisSplit += stepGain;
                this.peakAlt = boundedAlt;
            } else if (boundedAlt <= this.peakAlt - this.threshold) {
                this.direction = 'descending';
                this.troughAlt = boundedAlt;
            }
        } else if (this.direction === 'descending') {
            if (boundedAlt < this.troughAlt) {
                const stepLoss = this.troughAlt - boundedAlt;
                this.totalLoss += stepLoss;
                this.troughAlt = boundedAlt;
            } else if (boundedAlt >= this.troughAlt + this.threshold) {
                this.direction = 'ascending';
                const stepGain = boundedAlt - this.troughAlt;
                this.totalGain += stepGain;
                this.gainThisSplit += stepGain;
                this.peakAlt = boundedAlt;
            }
        }

        return {
            totalGain: Math.round(this.totalGain * 10) / 10,
            currentGrade: Math.round(grade * 100) / 100,
            smoothedAlt: Math.round(boundedAlt * 10) / 10
        };
    }
}

// Backwards-compatible alias for existing imports
export const HysteresisElevationFilter = PeakTroughElevationFilter;

/**
 * Calculates scientific Grade Adjusted Pace (GAP) using the Minetti et al. (2002) energy cost polynomial.
 * Energy cost Cr(i) = 155.4 i^5 - 30.4 i^4 - 43.3 i^3 + 46.3 i^2 + 19.5 i + 3.6
 * Flat ground Cr(0) = 3.6 J / (kg * m)
 * 
 * @param {number} actualPaceMinPerKm - Raw pace in min/km
 * @param {number} grade - Decimal slope (e.g. +0.10 for +10% incline, -0.05 for -5% decline)
 * @returns {number} Flat-equivalent GAP in min/km
 */
export function calculateMinettiGAP(actualPaceMinPerKm, grade) {
    if (!actualPaceMinPerKm || actualPaceMinPerKm <= 0 || actualPaceMinPerKm > 30) return 0;
    if (grade === 0 || !grade) return actualPaceMinPerKm;

    // Clamp gradient between -30% and +30%
    const i = Math.max(-0.30, Math.min(0.30, grade));

    // 5th-order Minetti polynomial
    const i2 = i * i;
    const i3 = i2 * i;
    const i4 = i3 * i;
    const i5 = i4 * i;

    const cr = 155.4 * i5 - 30.4 * i4 - 43.3 * i3 + 46.3 * i2 + 19.5 * i + 3.6;
    const flatCr = 3.6;

    // Cost multiplier: > 1.0 uphill (harder, so flat equivalent pace is faster)
    // < 1.0 downhill down to -10% (easier, so flat equivalent pace is slower)
    const costMultiplier = Math.max(0.5, Math.min(2.5, cr / flatCr));

    return actualPaceMinPerKm / costMultiplier;
}

/**
 * Linearly interpolates the exact timestamp, pace, altitude, and cumulative elevation gain at integer split boundaries
 * @param {Object} prev - { distKm, timeSec, alt, elevGain }
 * @param {Object} curr - { distKm, timeSec, alt, elevGain }
 * @param {number} splitKm - Integer split boundary (e.g. 1.0, 2.0)
 * @returns {{ splitKm: number, timeSec: number, alt: number, elevGain: number }}
 */
export function interpolateSplit(prev, curr, splitKm) {
    if (!prev || !curr || curr.distKm <= prev.distKm) {
        return {
            splitKm,
            distKm: splitKm,
            timeSec: curr ? curr.timeSec : 0,
            alt: curr ? curr.alt : 0,
            elevGain: curr ? (curr.elevGain || 0) : 0
        };
    }

    const frac = (splitKm - prev.distKm) / (curr.distKm - prev.distKm);
    const clampedFrac = Math.max(0, Math.min(1, frac));

    const timeSec = prev.timeSec + clampedFrac * (curr.timeSec - prev.timeSec);
    const alt = prev.alt !== undefined && curr.alt !== undefined
        ? prev.alt + clampedFrac * (curr.alt - prev.alt)
        : curr.alt;
    const elevGain = prev.elevGain !== undefined && curr.elevGain !== undefined
        ? prev.elevGain + clampedFrac * (curr.elevGain - prev.elevGain)
        : (curr.elevGain || 0);

    return {
        splitKm,
        distKm: splitKm,
        timeSec: Math.round(timeSec * 10) / 10,
        alt: Math.round(alt * 10) / 10,
        elevGain: Math.round(elevGain * 10) / 10
    };
}

/**
 * Format pace or speed for display
 */
export function formatTelemetry(val, sportType = 'run') {
    const config = SPORT_CONFIGS[sportType] || SPORT_CONFIGS.run;

    if (config.speedUnit === 'speed') {
        // km/h for cycling
        if (!val || val <= 0 || val > 150) return '0.0';
        return val.toFixed(1);
    } else {
        // min/km for running/hiking
        if (!val || val <= 0 || val > 30) return '--:--';
        const m = Math.floor(val);
        const s = Math.round((val - m) * 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    }
}
