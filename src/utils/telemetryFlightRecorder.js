/**
 * Telemetry Flight Recorder (Endurance Dev Diagnostic System)
 * 
 * Records high-resolution diagnostic telemetry during active endurance feats:
 * 1. Raw GPS fix arrival times, intervals, and Hz sampling rates
 * 2. Gap distribution (<2s, 2-5s, 5-10s, >10s) to identify Doze mode freezes
 * 3. Screen-off / in-pocket retention (fixes received while backgrounded)
 * 4. GPS accuracy distribution and teleport rejection spikes
 * 5. Auto-pause and auto-resume state transitions
 * 6. Generates a one-tap markdown diagnostic report to paste directly into chat for fixes
 */

export class TelemetryFlightRecorder {
    constructor(sportType = 'run') {
        this.sportType = sportType;
        this.startTime = Date.now();
        this.endTime = null;

        // Counter stats
        this.rawFixCount = 0;
        this.acceptedFixCount = 0;
        this.rejectedQualityCount = 0;
        this.rejectedTeleportCount = 0;
        this.breadcrumbCount = 0;

        // Interval & Gap tracking
        this.lastRawFixTime = null;
        this.fixIntervals = []; // sliding window for instantaneous Hz
        this.maxGapSec = 0;
        this.gapsUnder2s = 0;
        this.gaps2to5s = 0;
        this.gaps5to10s = 0;
        this.gapsOver10s = 0;
        this.significantGaps = []; // list of gaps > 3.0s with timestamp & duration

        // Accuracy & Speed
        this.accuracies = [];
        this.speeds = [];

        // Visibility & Backgrounding
        this.currentVisibility = typeof document !== 'undefined' ? document.visibilityState : 'visible';
        this.screenOffTimeSec = 0;
        this.screenOffStart = null;
        this.fixesWhileScreenOff = 0;
        this.fixesWhileScreenOn = 0;
        this.visibilityTransitions = [];

        // Auto-Pause & Resume Events
        this.pauseEvents = [];

        // Anomaly log
        this.anomalies = [];

        // Comprehensive per-coordinate telemetry point log for deep diagnostics
        this.pointsLog = [];
        this.currentPointRecord = null;
    }

    recordRawFix(position) {
        const now = position?.timestamp || Date.now();
        if (this.rawFixCount === 0) {
            this.initialFixTime = now;
        }
        this.rawFixCount++;

        const isHidden = this.currentVisibility === 'hidden';
        if (isHidden) {
            this.fixesWhileScreenOff++;
        } else {
            this.fixesWhileScreenOn++;
        }

        let deltaTSec = 0;
        if (this.lastRawFixTime) {
            const gapSec = (now - this.lastRawFixTime) / 1000;
            deltaTSec = Math.max(0, Math.round(gapSec * 100) / 100);
            this.fixIntervals.push(gapSec);
            if (this.fixIntervals.length > 60) this.fixIntervals.shift();

            if (gapSec > this.maxGapSec) {
                this.maxGapSec = Math.round(gapSec * 10) / 10;
            }

            if (gapSec <= 2.0) this.gapsUnder2s++;
            else if (gapSec <= 5.0) this.gaps2to5s++;
            else if (gapSec <= 10.0) this.gaps5to10s++;
            else {
                this.gapsOver10s++;
                this.significantGaps.push({
                    timestamp: now,
                    gapSec: Math.round(gapSec * 10) / 10,
                    wasScreenOff: isHidden
                });
            }
        }
        this.lastRawFixTime = now;

        const coords = position?.coords || {};
        const elapsedSec = Math.max(0, Math.round(((now - (this.initialFixTime || this.startTime)) / 1000) * 10) / 10);

        if (typeof coords.accuracy === 'number') {
            this.accuracies.push(coords.accuracy);
            if (this.accuracies.length > 200) this.accuracies.shift();
        }
        if (typeof coords.speed === 'number' && coords.speed >= 0) {
            this.speeds.push(coords.speed);
            if (this.speeds.length > 200) this.speeds.shift();
        }

        // Create fine-grained telemetry record for this fix
        const pointRecord = {
            index: this.rawFixCount,
            timestampIso: new Date(now).toISOString(),
            epochMs: now,
            elapsedSec,
            deltaTSec,
            rawLat: typeof coords.latitude === 'number' ? coords.latitude : null,
            rawLon: typeof coords.longitude === 'number' ? coords.longitude : null,
            accuracyM: typeof coords.accuracy === 'number' ? Math.round(coords.accuracy * 10) / 10 : null,
            rawSpeedKmh: typeof coords.speed === 'number' && coords.speed >= 0 ? Math.round(coords.speed * 3.6 * 10) / 10 : null,
            rawAltitudeM: typeof coords.altitude === 'number' ? Math.round(coords.altitude * 10) / 10 : null,
            filteredLat: null,
            filteredLon: null,
            deltaDM: null,
            cumulativeDistKm: null,
            impliedSpeedKmh: null,
            screenState: this.currentVisibility,
            pauseState: 'active',
            status: 'RAW',
            notes: ''
        };

        if (this.pointsLog.length >= 1000) {
            this.pointsLog.shift();
        }
        this.pointsLog.push(pointRecord);
        this.currentPointRecord = pointRecord;
        return pointRecord;
    }

    recordAccepted(point, details = {}) {
        this.acceptedFixCount++;
        if (this.currentPointRecord) {
            this.currentPointRecord.filteredLat = typeof point?.lat === 'number' ? point.lat : null;
            this.currentPointRecord.filteredLon = typeof point?.lon === 'number' ? point.lon : null;
            this.currentPointRecord.status = details.isBreadcrumb ? 'BREADCRUMB' : 'ACCEPTED';
            if (typeof details.distDeltaKm === 'number') {
                this.currentPointRecord.deltaDM = Math.round(details.distDeltaKm * 1000 * 100) / 100;
            }
            if (typeof details.cumulativeDistKm === 'number') {
                this.currentPointRecord.cumulativeDistKm = Math.round(details.cumulativeDistKm * 1000) / 1000;
            }
            if (typeof details.impliedSpeedMs === 'number') {
                this.currentPointRecord.impliedSpeedKmh = Math.round(details.impliedSpeedMs * 3.6 * 10) / 10;
            }
            if (details.isPaused !== undefined) {
                this.currentPointRecord.pauseState = details.isPaused ? 'paused' : 'active';
            }
        }
    }

    recordBreadcrumb(pt) {
        this.breadcrumbCount++;
        if (this.currentPointRecord) {
            this.currentPointRecord.status = 'BREADCRUMB';
        }
    }

    recordQualityRejection(reason, fix) {
        this.rejectedQualityCount++;
        if (this.currentPointRecord) {
            this.currentPointRecord.status = 'REJECTED_QUALITY';
            this.currentPointRecord.notes = reason || 'Accuracy threshold exceeded';
        }
        this.anomalies.push({
            time: Date.now(),
            type: 'QUALITY_REJECTED',
            reason,
            accuracy: fix?.coords?.accuracy
        });
    }

    recordTeleportRejection(speedKmh) {
        this.rejectedTeleportCount++;
        if (this.currentPointRecord) {
            this.currentPointRecord.status = 'REJECTED_TELEPORT';
            this.currentPointRecord.notes = `Teleport spike: ${Math.round(speedKmh)} km/h`;
        }
        this.anomalies.push({
            time: Date.now(),
            type: 'TELEPORT_SPIKE',
            speedKmh: Math.round(speedKmh)
        });
    }

    recordCountdownAnchor(coords) {
        if (this.currentPointRecord) {
            this.currentPointRecord.status = 'COUNTDOWN_ANCHOR';
            this.currentPointRecord.notes = 'Countdown active';
        }
    }

    recordStationaryPaused() {
        if (this.currentPointRecord) {
            this.currentPointRecord.pauseState = 'paused';
            if (this.currentPointRecord.status === 'ACCEPTED') {
                this.currentPointRecord.status = 'PAUSED_STATIONARY';
            }
        }
    }

    recordPauseEvent(eventType, details = {}) {
        this.pauseEvents.push({
            time: Date.now(),
            type: eventType,
            ...details
        });
    }

    recordVisibility(state) {
        const now = Date.now();
        this.currentVisibility = state;
        this.visibilityTransitions.push({
            time: now,
            state
        });

        if (state === 'hidden') {
            this.screenOffStart = now;
        } else if (state === 'visible' && this.screenOffStart) {
            this.screenOffTimeSec += (now - this.screenOffStart) / 1000;
            this.screenOffStart = null;
        }
    }

    getLiveCadence() {
        if (this.fixIntervals.length === 0) return { hz: 0, lastGapSec: 0 };
        const recent = this.fixIntervals.slice(-10);
        const avg = recent.reduce((a, b) => a + b, 0) / recent.length;
        const lastGap = this.lastRawFixTime ? (Date.now() - this.lastRawFixTime) / 1000 : 0;
        return {
            hz: avg > 0 ? Math.round((1 / avg) * 10) / 10 : 0,
            lastGapSec: Math.round(lastGap * 10) / 10,
            screenOffFixes: this.fixesWhileScreenOff
        };
    }

    generateCSV() {
        return generateCSVFromPoints(this.pointsLog, {
            sport: this.sportType,
            startTime: this.startTime
        });
    }

    generateReport(summaryData = {}) {
        this.endTime = Date.now();
        const totalDurationSec = Math.max(1, (this.endTime - this.startTime) / 1000);
        const avgInterval = this.fixIntervals.length > 0 
            ? (this.fixIntervals.reduce((a, b) => a + b, 0) / this.fixIntervals.length)
            : 0;
        const effectiveHz = avgInterval > 0 ? (1 / avgInterval) : (this.rawFixCount / totalDurationSec);

        const avgAccuracy = this.accuracies.length > 0
            ? (this.accuracies.reduce((a, b) => a + b, 0) / this.accuracies.length)
            : 0;
        const minAccuracy = this.accuracies.length > 0 ? Math.min(...this.accuracies) : 0;
        const maxAccuracy = this.accuracies.length > 0 ? Math.max(...this.accuracies) : 0;

        const maxSpeedMs = this.speeds.length > 0 ? Math.max(...this.speeds) : 0;

        // If run finished while still hidden, count the final hidden duration
        let totalHiddenSec = this.screenOffTimeSec;
        if (this.screenOffStart) {
            totalHiddenSec += (this.endTime - this.screenOffStart) / 1000;
        }

        return {
            metadata: {
                timestamp: new Date().toISOString(),
                platform: typeof navigator !== 'undefined' ? navigator.userAgent : 'unknown',
                sport: this.sportType,
                totalElapsedSec: Math.round(totalDurationSec),
                movingSec: Math.round(summaryData.movingTime || totalDurationSec),
                distanceKm: summaryData.distance || 0,
            },
            gpsPerformance: {
                rawFixesReceived: this.rawFixCount,
                fixesAccepted: this.acceptedFixCount,
                breadcrumbsLogged: this.breadcrumbCount,
                rejectedAccuracy: this.rejectedQualityCount,
                rejectedTeleport: this.rejectedTeleportCount,
                effectiveFrequencyHz: Math.round(effectiveHz * 100) / 100,
                avgIntervalSec: Math.round(avgInterval * 100) / 100,
                maxGapSec: this.maxGapSec,
                gapDistribution: {
                    under2s: this.gapsUnder2s,
                    from2to5s: this.gaps2to5s,
                    from5to10s: this.gaps5to10s,
                    over10s: this.gapsOver10s
                },
                accuracyStats: {
                    minMeters: Math.round(minAccuracy),
                    avgMeters: Math.round(avgAccuracy * 10) / 10,
                    maxMeters: Math.round(maxAccuracy)
                },
                maxSpeedKmh: Math.round(maxSpeedMs * 3.6 * 10) / 10
            },
            backgroundPersistence: {
                screenOffSec: Math.round(totalHiddenSec),
                fixesWhileScreenOn: this.fixesWhileScreenOn,
                fixesWhileScreenOff: this.fixesWhileScreenOff,
                screenOffHealth: totalHiddenSec > 5 
                    ? `${Math.round((this.fixesWhileScreenOff / Math.max(1, totalHiddenSec)) * 100)}% 1Hz retention in pocket`
                    : 'Screen remained on for this session',
                visibilityTransitionsCount: this.visibilityTransitions.length
            },
            stateMachine: {
                totalPauseEvents: this.pauseEvents.length,
                recentEvents: this.pauseEvents.slice(-10),
                recentAnomalies: this.anomalies.slice(-10),
                worstGaps: this.significantGaps.slice(-5)
            },
            pointsLog: this.pointsLog
        };
    }
}

/**
 * Generate CSV from structured points log
 */
export function generateCSVFromPoints(pointsLog = [], metadata = {}) {
    const headers = [
        'point_index',
        'timestamp_iso',
        'epoch_ms',
        'elapsed_sec',
        'delta_t_sec',
        'raw_lat',
        'raw_lon',
        'accuracy_m',
        'raw_speed_kmh',
        'raw_altitude_m',
        'filtered_lat',
        'filtered_lon',
        'delta_d_m',
        'cumulative_dist_km',
        'implied_speed_kmh',
        'screen_state',
        'pause_state',
        'status',
        'notes'
    ];

    const rows = [headers.join(',')];

    for (const pt of pointsLog) {
        const row = [
            pt.index ?? '',
            pt.timestampIso ?? '',
            pt.epochMs ?? '',
            pt.elapsedSec ?? '',
            pt.deltaTSec ?? '',
            typeof pt.rawLat === 'number' ? pt.rawLat.toFixed(7) : '',
            typeof pt.rawLon === 'number' ? pt.rawLon.toFixed(7) : '',
            pt.accuracyM ?? '',
            pt.rawSpeedKmh ?? '',
            pt.rawAltitudeM ?? '',
            typeof pt.filteredLat === 'number' ? pt.filteredLat.toFixed(7) : '',
            typeof pt.filteredLon === 'number' ? pt.filteredLon.toFixed(7) : '',
            pt.deltaDM ?? '',
            pt.cumulativeDistKm ?? '',
            pt.impliedSpeedKmh ?? '',
            pt.screenState ?? '',
            pt.pauseState ?? '',
            `"${(pt.status || '').replace(/"/g, '""')}"`,
            `"${(pt.notes || '').replace(/"/g, '""')}"`
        ];
        rows.push(row.join(','));
    }

    return rows.join('\n');
}

/**
 * Fallback CSV generation for older workouts from route breadcrumbs
 */
export function generateCSVFromRoute(route = [], metadata = {}) {
    const headers = [
        'point_index',
        'time_sec',
        'delta_t_sec',
        'lat',
        'lon',
        'cumulative_dist_km',
        'delta_d_m',
        'speed_kmh',
        'altitude_m'
    ];
    const rows = [headers.join(',')];
    let prevTime = 0;
    let prevDist = 0;

    route.forEach((pt, idx) => {
        const timeSec = typeof pt.time === 'number' ? Math.round(pt.time * 10) / 10 : idx;
        const deltaT = idx > 0 ? Math.max(0, Math.round((timeSec - prevTime) * 10) / 10) : 0;
        const distKm = typeof pt.dist === 'number' ? Math.round(pt.dist * 1000) / 1000 : 0;
        const deltaDM = idx > 0 ? Math.max(0, Math.round((distKm - prevDist) * 1000 * 10) / 10) : 0;
        const speedKmh = typeof pt.speed === 'number' ? Math.round(pt.speed * 3.6 * 10) / 10 : '';
        const alt = typeof pt.altitude === 'number' ? Math.round(pt.altitude * 10) / 10 : 0;

        rows.push([
            idx + 1,
            timeSec,
            deltaT,
            typeof pt.lat === 'number' ? pt.lat.toFixed(7) : '',
            typeof pt.lon === 'number' ? pt.lon.toFixed(7) : '',
            distKm.toFixed(3),
            deltaDM,
            speedKmh,
            alt
        ].join(','));

        prevTime = timeSec;
        prevDist = distKm;
    });

    return rows.join('\n');
}

/**
 * Triggers a browser/WebView file download for CSV content
 */
export function downloadCSVFile(csvContent, filename = 'endurance_telemetry.csv') {
    try {
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.setAttribute('href', url);
        link.setAttribute('download', filename);
        link.style.visibility = 'hidden';
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setTimeout(() => URL.revokeObjectURL(url), 1500);
        return true;
    } catch (err) {
        console.error('Failed to trigger CSV download:', err);
        return false;
    }
}

/**
 * Copies CSV content to clipboard with reliable fallback for older WebViews
 */
export async function copyCSVToClipboard(csvContent) {
    if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(csvContent);
        return true;
    } else {
        const textArea = document.createElement("textarea");
        textArea.value = csvContent;
        textArea.style.position = "fixed";
        textArea.style.left = "-9999px";
        document.body.appendChild(textArea);
        textArea.focus();
        textArea.select();
        const success = document.execCommand("copy");
        document.body.removeChild(textArea);
        return success;
    }
}

/**
 * Format structured flight report into clean, pasteable Markdown
 */
export function formatReportAsMarkdown(report) {
    if (!report) return 'No diagnostic report available.';
    const { metadata, gpsPerformance: gps, backgroundPersistence: bg, stateMachine: sm } = report;

    return `### 🚀 ENDURANCE DIAGNOSTIC FLIGHT REPORT
**Generated**: ${metadata.timestamp}
**Sport**: ${metadata.sport.toUpperCase()} | **Distance**: ${metadata.distanceKm.toFixed(2)} km | **Time**: ${metadata.totalElapsedSec}s (Moving: ${metadata.movingSec}s)

#### 📡 1. GPS SAMPLING & CADENCE
* **Total Raw Fixes**: ${gps.rawFixesReceived} (${gps.breadcrumbsLogged} breadcrumbs logged)
* **Sampling Rate**: **${gps.effectiveFrequencyHz} Hz** (Avg interval: ${gps.avgIntervalSec}s, Max gap: ${gps.maxGapSec}s)
* **Gap Distribution**:
  * <= 2.0s (Optimal 1Hz): ${gps.gapDistribution.under2s}
  * 2.0 - 5.0s: ${gps.gapDistribution.from2to5s}
  * 5.0 - 10.0s: ${gps.gapDistribution.from5to10s}
  * > 10.0s (Freezes/Drops): **${gps.gapDistribution.over10s}**
* **Quality Filter**: ${gps.rejectedAccuracy} rejected for accuracy > 50m, ${gps.rejectedTeleport} teleport spikes
* **Accuracy Range**: ${gps.accuracyStats.minMeters}m min | ${gps.accuracyStats.avgMeters}m avg | ${gps.accuracyStats.maxMeters}m max

#### 🔋 2. POCKET / BACKGROUND PERSISTENCE
* **Screen-Off Duration**: ${bg.screenOffSec}s (${bg.visibilityTransitionsCount} screen on/off transitions)
* **Fixes Screen-On**: ${bg.fixesWhileScreenOn} | **Fixes In-Pocket (Screen-Off)**: ${bg.fixesWhileScreenOff}
* **Doze Immunity Health**: **${bg.screenOffHealth}**

#### ⏱️ 3. AUTO-PAUSE & ANOMALIES
* **Pause/Resume Transitions**: ${sm.totalPauseEvents}
${sm.worstGaps.length > 0 ? `* **Worst Gaps (> 10s)**: ${sm.worstGaps.map(g => `${g.gapSec}s (pocket: ${g.wasScreenOff})`).join(', ')}` : '* **Worst Gaps**: None! Continuous 1Hz stream maintained.'}
${sm.recentAnomalies.length > 0 ? `* **Anomalies**: ${sm.recentAnomalies.length} logged` : '* **Anomalies**: 0 anomalies detected.'}
`;
}
