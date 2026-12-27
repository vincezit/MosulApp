import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Geolocation } from '@capacitor/geolocation';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Icons } from './Icons';
import { AppModal } from './ui/AppModal';
import {
    calculateDistance,
    GpsQualityGate,
    GpsKalmanFilter,
    AutoPauseTracker,
    interpolateSplit,
    SPORT_CONFIGS,
    getSportConfig,
    HysteresisElevationFilter
} from '../utils/gpsEngine';
import {
    TelemetryFlightRecorder,
    formatReportAsMarkdown,
    downloadCSVFile,
    copyCSVToClipboard
} from '../utils/telemetryFlightRecorder';
import { backgroundRunner } from '../utils/backgroundRunner';
import { alignTrackElevation } from '../utils/elevationService';
import { MapContainer, TileLayer, Polyline, CircleMarker, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import {
    decodePolyline,
    pointToPolylineDistance,
    isWithinGate,
    interpolatePositionAtDistance
} from '../utils/routeCompression';
import {
    getNearbyCommunityRoutes,
    recordRouteEffort,
    getRouteLeaderboard,
    getIdentity
} from '../utils/supabase';

function MapFollower({ center }) {
    const map = useMap();
    useEffect(() => {
        if (center && typeof center[0] === 'number' && typeof center[1] === 'number') {
            try {
                map.panTo(center, { animate: true, duration: 0.6 });
            } catch (e) {}
        }
    }, [center, map]);
    return null;
}

function MapZoomControls() {
    const map = useMap();
    return (
        <div className="leaflet-top leaflet-right !top-3 !right-3 z-[1000] flex flex-col gap-1.5 pointer-events-auto">
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); map.zoomIn(); }}
                className="w-8 h-8 rounded-xl bg-slate-900/90 border border-slate-700/80 text-white font-bold text-lg flex items-center justify-center shadow-lg active:scale-95 transition-transform"
                title="Zoom in"
                aria-label="Zoom in"
            >
                +
            </button>
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); map.zoomOut(); }}
                className="w-8 h-8 rounded-xl bg-slate-900/90 border border-slate-700/80 text-white font-bold text-lg flex items-center justify-center shadow-lg active:scale-95 transition-transform"
                title="Zoom out"
                aria-label="Zoom out"
            >
                −
            </button>
        </div>
    );
}

function LiveRouteMap({
    userLatLng,
    trackPoints = [],
    selectedRoute = null,
    routePolyline = [],
    ghostPosition = null,
    isOffRoute = false,
    offRouteDeviation = 0,
    ghostDelta = 0,
    ghostPaceMinKm = 5.0,
    routeGateStatus = 'idle',
    routeProgressPct = 0,
    distance = 0,
    currentPace = 0,
    currentSpeed = 0,
    movingTime = 0,
    speedUnit = 'pace',
    formatPaceString,
    formatTimerString
}) {
    const userCenter = userLatLng || (routePolyline[0] ? [routePolyline[0].lat, routePolyline[0].lng] : [53.550, 9.990]);

    const breadcrumbPositions = trackPoints
        .filter(p => typeof p.lat === 'number' && typeof (p.lon ?? p.lng) === 'number')
        .map(p => [p.lat, p.lon ?? p.lng]);

    const ghostRoutePositions = routePolyline.map(p => [p.lat, p.lng]);

    return (
        <div className="relative w-full h-[62vh] rounded-3xl overflow-hidden border border-slate-800 bg-slate-900 shadow-2xl isolate z-0">
            <MapContainer
                center={userCenter}
                zoom={16}
                minZoom={10}
                maxZoom={19}
                style={{ width: '100%', height: '100%', backgroundColor: '#090d16' }}
                attributionControl={false}
                zoomControl={false}
                scrollWheelZoom={true}
                touchZoom={true}
            >
                <TileLayer
                    url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
                    maxZoom={19}
                    maxNativeZoom={16}
                    attribution='Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
                />
                <MapZoomControls />

                {/* Ghost Route Polyline */}
                {ghostRoutePositions.length > 1 && (
                    <Polyline
                        positions={ghostRoutePositions}
                        pathOptions={{
                            color: '#c084fc',
                            weight: 5,
                            opacity: 0.85,
                            dashArray: '6, 6',
                            lineJoin: 'round',
                            lineCap: 'round'
                        }}
                    />
                )}

                {/* Start Gate Marker (Radius 25m) */}
                {selectedRoute && (
                    <CircleMarker
                        center={[selectedRoute.start_lat, selectedRoute.start_lng]}
                        radius={10}
                        pathOptions={{ color: '#22c55e', fillColor: '#10b981', fillOpacity: 0.85, weight: 2 }}
                    />
                )}

                {/* Finish Gate Marker (Radius 25m) */}
                {selectedRoute && (
                    <CircleMarker
                        center={[selectedRoute.end_lat, selectedRoute.end_lng]}
                        radius={10}
                        pathOptions={{ color: '#f43f5e', fillColor: '#ef4444', fillOpacity: 0.85, weight: 2 }}
                    />
                )}

                {/* Virtual Ghost Pacer Marker */}
                {ghostPosition && (
                    <CircleMarker
                        center={[ghostPosition.lat, ghostPosition.lng]}
                        radius={9}
                        pathOptions={{ color: '#e879f9', fillColor: '#a855f7', fillOpacity: 1, weight: 2.5 }}
                    />
                )}

                {/* Live Breadcrumb Track */}
                {breadcrumbPositions.length > 1 && (
                    <Polyline
                        positions={breadcrumbPositions}
                        pathOptions={{
                            color: '#38bdf8',
                            weight: 5,
                            opacity: 0.95,
                            lineJoin: 'round',
                            lineCap: 'round'
                        }}
                    />
                )}

                {/* Current Runner Location */}
                {userLatLng && (
                    <>
                        <CircleMarker
                            center={userLatLng}
                            radius={14}
                            pathOptions={{ color: '#60a5fa', fillColor: '#3b82f6', fillOpacity: 0.25, weight: 1 }}
                        />
                        <CircleMarker
                            center={userLatLng}
                            radius={7}
                            pathOptions={{ color: '#ffffff', fillColor: '#2563eb', fillOpacity: 1, weight: 2.5 }}
                        />
                    </>
                )}

                <MapFollower center={userLatLng} />
            </MapContainer>

            {/* Overlays: Off-Route Warning Alert Banner */}
            {isOffRoute && (
                <div className="absolute top-3 left-3 right-3 z-[400] bg-red-600/95 border border-red-400 text-white p-2.5 rounded-2xl shadow-2xl flex items-center justify-between font-mono animate-bounce">
                    <div className="flex items-center gap-2">
                        <Icons.Alert size={18} className="text-white shrink-0" />
                        <span className="text-xs font-bold uppercase tracking-wider">
                            Off Route: +{offRouteDeviation}m
                        </span>
                    </div>
                    <span className="text-[10px] bg-red-900/80 px-2.5 py-0.5 rounded-full font-bold">
                        Return to Path
                    </span>
                </div>
            )}

            {/* Floating Top Route HUD */}
            {selectedRoute && !isOffRoute && (
                <div className="absolute top-3 left-3 right-3 z-[400] flex items-center justify-between gap-2 pointer-events-none">
                    <div className="bg-slate-950/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-purple-500/40 text-[11px] font-mono text-purple-300 shadow-xl flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-purple-400 animate-pulse"></span>
                        <span>
                            Ghost: {ghostDelta >= 0 ? `+${ghostDelta}m Ahead` : `${ghostDelta}m Behind`}
                        </span>
                        <span className="text-slate-500">•</span>
                        <span className="text-slate-400">{formatPaceString(ghostPaceMinKm)}/km</span>
                    </div>
                    <div className="bg-slate-950/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800 text-[11px] font-mono text-slate-300 shadow-xl">
                        {routeGateStatus === 'active' ? (
                            <span className="text-emerald-400 font-bold">{routeProgressPct}% • Timing Live</span>
                        ) : routeGateStatus === 'completed' ? (
                            <span className="text-purple-400 font-bold">🏆 Finished</span>
                        ) : (
                            <span className="text-amber-400">Enter Start Gate</span>
                        )}
                    </div>
                </div>
            )}

            {/* Floating Bottom Mini Dashboard */}
            <div className="absolute bottom-3 left-3 right-3 z-[400] bg-slate-950/90 backdrop-blur-md border border-slate-800 rounded-2xl p-3 shadow-2xl grid grid-cols-3 gap-2 text-center font-mono">
                <div>
                    <div className="text-lg font-black text-white">{distance.toFixed(2)}</div>
                    <div className="text-[9px] text-blue-400 uppercase font-sans">Distance (km)</div>
                </div>
                <div>
                    <div className="text-lg font-black text-emerald-400">
                        {speedUnit === 'speed' ? currentSpeed.toFixed(1) : formatPaceString(currentPace)}
                    </div>
                    <div className="text-[9px] text-slate-500 uppercase font-sans">
                        {speedUnit === 'speed' ? 'km/h' : 'Pace (/km)'}
                    </div>
                </div>
                <div>
                    <div className="text-lg font-black text-white">{formatTimerString(movingTime)}</div>
                    <div className="text-[9px] text-slate-500 uppercase font-sans">Moving Time</div>
                </div>
            </div>
        </div>
    );
}

export function RunTracker({ onFinish, onCancel, sportType = 'run', exerciseName = 'Outdoor Run' }) {
    const resolvedSport = (sportType && sportType !== 'run') ? sportType : (exerciseName || sportType || 'run');
    const config = getSportConfig(resolvedSport);
    const splitInterval = config.defaultSplitKm;

    // Countdown & Calibration States
    const [countdown, setCountdown] = useState(5); // 5, 4, 3, 2, 1, 0 ('GO!'), null (running)
    const [isGridCalibrated, setIsGridCalibrated] = useState(false);
    const [calibrationStatus, setCalibrationStatus] = useState('Acquiring satellite constellation...');
    const [onlineElevation, setOnlineElevation] = useState(false);
    const [anchorElevation, setAnchorElevation] = useState(null);
    const [gpsAccuracy, setGpsAccuracy] = useState(null);

    // Active Tracking States
    const [elapsed, setElapsed] = useState(0);         // Total wall-clock seconds
    const [movingTime, setMovingTime] = useState(0);   // Active movement seconds
    const [distance, setDistance] = useState(0);       // Total distance in km
    const [currentPace, setCurrentPace] = useState(0); // min/km
    const [currentSpeed, setCurrentSpeed] = useState(0); // km/h
    const [currentGrade, setCurrentGrade] = useState(0); // %
    const [elevationGain, setElevationGain] = useState(0); // m
    const [avgGap, setAvgGap] = useState(0);           // min/km
    const [splits, setSplits] = useState([]);
    const [splitMessage, setSplitMessage] = useState(null);
    const [isAutoPaused, setIsAutoPaused] = useState(false);
    const [isManuallyPaused, setIsManuallyPaused] = useState(false);
    const [isFinishing, setIsFinishing] = useState(false);
    const [altitudeHistory, setAltitudeHistory] = useState([]);
    const [modalConfig, setModalConfig] = useState(null);

    // Route Explorer & Ghost Guide states
    const [nearbyRoutes, setNearbyRoutes] = useState([]);
    const [selectedRoute, setSelectedRoute] = useState(null);
    const [showRouteExplorer, setShowRouteExplorer] = useState(false);
    const [routeSearchQuery, setRouteSearchQuery] = useState('');
    const [routeScope, setRouteScope] = useState('all'); // 'all' | 'nearby'
    const [isLoadingRoutes, setIsLoadingRoutes] = useState(false);
    const [userPubkey, setUserPubkey] = useState(null);
    const [viewMode, setViewMode] = useState('stats'); // 'stats' | 'map'
    const [ghostPaceMinKm, setGhostPaceMinKm] = useState(5.0); // min/km target
    const [ghostDelta, setGhostDelta] = useState(0); // meters (+ ahead, - behind)
    const [ghostPosition, setGhostPosition] = useState(null);
    const [isOffRoute, setIsOffRoute] = useState(false);
    const [offRouteDeviation, setOffRouteDeviation] = useState(0);
    const [routeGateStatus, setRouteGateStatus] = useState('idle'); // 'approaching_start' | 'active' | 'completed'
    const [routeProgressPct, setRouteProgressPct] = useState(0);
    const [userLatLng, setUserLatLng] = useState(null);

    const startGateCrossedRef = useRef(false);
    const finishGateCrossedRef = useRef(false);
    const offRouteStartTimeRef = useRef(null);
    const selectedRouteRef = useRef(null);
    const routePolylineRef = useRef([]);
    const ghostPaceMinKmRef = useRef(5.0);
    const isBrowsingRoutesRef = useRef(false);

    // Engine instances (allow up to 50m GPS accuracy for real-world mobile environments & underpasses)
    const qualityGateRef = useRef(new GpsQualityGate(resolvedSport, 50.0));
    const kalmanFilterRef = useRef(new GpsKalmanFilter());
    const flightRecorderRef = useRef(new TelemetryFlightRecorder(resolvedSport));
    const lastCruisingSpeedRef = useRef(3.0);
    const autoPauseTrackerRef = useRef(new AutoPauseTracker(resolvedSport, (paused) => {
        setIsAutoPaused(paused);
        if (paused) {
            // Deduct the 2 stop debounce ticks from React movingTime state so stationary halt is not in pace
            setMovingTime(prev => Math.max(0, prev - 2));
        } else {
            // Assume 2 startup ticks already upon resume
            setMovingTime(prev => prev + 2);
        }
        if (flightRecorderRef.current) {
            flightRecorderRef.current.recordPauseEvent(paused ? 'auto_paused' : 'auto_resumed');
        }
    }));
    const trackPointsRef = useRef([]);

    // Live Dev Diagnostic State
    const [showLiveDiag, setShowLiveDiag] = useState(false);
    const [liveCopied, setLiveCopied] = useState(false);
    const [liveCsvCopied, setLiveCsvCopied] = useState(false);

    // Keep selectedRouteRef and routePolylineRef synced
    const handleSelectRoute = (route) => {
        setSelectedRoute(route);
        selectedRouteRef.current = route;
        if (route && route.encoded_polyline) {
            const decoded = decodePolyline(route.encoded_polyline).map(([lat, lng]) => ({ lat, lng }));
            routePolylineRef.current = decoded;
            setRouteGateStatus('approaching_start');
        } else {
            routePolylineRef.current = [];
            setRouteGateStatus('idle');
            setGhostPosition(null);
            setGhostDelta(0);
        }
    };

    const handleSetGhostPace = (pace) => {
        setGhostPaceMinKm(pace);
        ghostPaceMinKmRef.current = pace;
    };

    // Route Explorer Data Fetcher with Search & Radius Scope
    const refreshCommunityRoutes = async (searchTerm = routeSearchQuery, scope = routeScope, overrideLat = null, overrideLng = null) => {
        setIsLoadingRoutes(true);
        try {
            const currentLat = overrideLat !== null ? overrideLat : (userLatLng ? userLatLng[0] : null);
            const currentLng = overrideLng !== null ? overrideLng : (userLatLng ? userLatLng[1] : null);

            const routes = await getNearbyCommunityRoutes({
                lat: typeof currentLat === 'number' ? currentLat : undefined,
                lng: typeof currentLng === 'number' ? currentLng : undefined,
                radiusKm: scope === 'nearby' ? 5.0 : 100000,
                includeAll: scope === 'all' || scope === 'my_routes' || scope === 'samples',
                searchTerm: searchTerm,
                limit: 50
            });

            if (Array.isArray(routes)) {
                setNearbyRoutes(routes);
            }
        } catch (err) {
            console.warn('[ROUTE EXPLORER] Refresh error:', err);
        } finally {
            setIsLoadingRoutes(false);
        }
    };

    const filteredRoutes = useMemo(() => {
        return nearbyRoutes.filter(route => {
            const isSeed = route.id?.startsWith('seed-') || route.is_sample;
            const isMine = (userPubkey && route.creator_id === userPubkey) || (!isSeed);
            if (routeScope === 'my_routes') return isMine && !isSeed;
            if (routeScope === 'samples') return isSeed;
            if (routeScope === 'nearby') return route.distanceToStartKm !== undefined && route.distanceToStartKm <= 5.0;
            return true;
        });
    }, [nearbyRoutes, routeScope, userPubkey]);

    // Re-fetch community routes whenever the Explorer opens or scope changes
    useEffect(() => {
        if (showRouteExplorer) {
            refreshCommunityRoutes(routeSearchQuery, routeScope);
            getIdentity().then(pk => { if (pk) setUserPubkey(pk); }).catch(() => {});
        }
    }, [showRouteExplorer, routeScope]);

    // GPS & Split Refs
    const countdownRef = useRef(5);
    const watchIdRef = useRef(null);
    const lastAcceptedPosRef = useRef(null);
    const lastFilteredPosRef = useRef(null);
    const lastBreadcrumbPosRef = useRef(null);
    const lastSplitPointRef = useRef({ distKm: 0, timeSec: 0, alt: 0, elevGain: 0 });
    const speedBufferRef = useRef([]);

    // Prevent screen sleep & activate PWA background runner
    useEffect(() => {
        const keepOn = async () => {
            try { await KeepAwake.keepAwake(); } catch (e) { console.error("KeepAwake failed", e); }
        };
        keepOn();

        // PWA Background Runner (Screen WakeLock + Native Foreground Service)
        backgroundRunner.start().catch((e) => console.warn("backgroundRunner start error:", e));

        const handleVisibilityChange = () => {
            if (flightRecorderRef.current && typeof document !== 'undefined') {
                flightRecorderRef.current.recordVisibility(document.visibilityState);
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        const unregisterVisibility = backgroundRunner.onVisibilityRestored(() => {
            console.log('[RUN TRACKER] 📱 Screen visibility restored - reconciling timer and state');
            if (autoPauseTrackerRef.current) {
                const now = Date.now();
                autoPauseTrackerRef.current.reconcileWallClock(now);
                setElapsed(Math.round(autoPauseTrackerRef.current.elapsedTime));
                setMovingTime(Math.round(autoPauseTrackerRef.current.movingTime));
            }
        });

        // 1. Initial Calibration: Lock initial GPS fix at 1Hz
        const calibrateTerrainAndGps = async () => {
            console.log('%c[RUN TRACKER] ⏳ 5-Second Countdown Started. Locking 1Hz GPS Fix...', 'color: #38bdf8; font-weight: bold; font-size: 13px');
            try {
                const perm = await Geolocation.checkPermissions();
                if (perm.location !== 'granted') {
                    const req = await Geolocation.requestPermissions();
                    if (req.location !== 'granted') {
                        setModalConfig({
                            title: "LOCATION PERMISSION REQUIRED",
                            description: "Location permission is required to accurately track distance, speed, and splits.",
                            type: "warning",
                            confirmText: "OK",
                            cancelText: null,
                            onConfirm: () => setModalConfig(null)
                        });
                        return;
                    }
                }

                setCalibrationStatus('Locking GPS coordinates...');
                const pos = await Geolocation.getCurrentPosition({
                    enableHighAccuracy: true,
                    timeout: 8000
                });

                if (pos && pos.coords) {
                    const { latitude, longitude, accuracy } = pos.coords;
                    setGpsAccuracy(Math.round(accuracy || 0));
                    setUserLatLng([latitude, longitude]);
                    console.log(`%c[RUN TRACKER] 📍 Initial GPS fix acquired: (${latitude.toFixed(5)}, ${longitude.toFixed(5)}) ±${Math.round(accuracy || 0)}m`, 'color: #34d399; font-weight: bold');
                    setIsGridCalibrated(true);
                    setCalibrationStatus('1Hz GPS Locked');
                    setAnchorElevation(0);
                    setAltitudeHistory([{ dist: 0, alt: 0 }]);

                    // Load community routes for navigation explorer
                    refreshCommunityRoutes('', 'all', latitude, longitude);
                }
            } catch (err) {
                console.warn('[RUN TRACKER] Initial position fetch fallback:', err.message);
                setCalibrationStatus('1Hz GPS Ready');
                refreshCommunityRoutes('', 'all');
            }
        };

        calibrateTerrainAndGps();

        // 2. Countdown Interval (5 -> 4 -> 3 -> 2 -> 1 -> GO! -> Start)
        const cdInterval = setInterval(() => {
            if (countdownRef.current === null) {
                clearInterval(cdInterval);
                return;
            }

            // Hold countdown if runner is exploring routes
            if (isBrowsingRoutesRef.current) {
                return;
            }

            if (countdownRef.current > 1) {
                countdownRef.current -= 1;
                setCountdown(countdownRef.current);
                console.log(`%c[COUNTDOWN] ${countdownRef.current}...`, 'color: #38bdf8; font-size: 16px; font-weight: bold');
            } else if (countdownRef.current === 1) {
                countdownRef.current = 0;
                setCountdown(0);
                console.log('%c[COUNTDOWN] 🚀 GO!', 'color: #10b981; font-size: 22px; font-weight: 900');
            } else {
                countdownRef.current = null;
                setCountdown(null);
                clearInterval(cdInterval);
                console.log('%c[RUN TRACKER] 🏃 ACTIVITY ACTIVE - Recording 1Hz distance and pace!', 'color: #22c55e; font-size: 14px; font-weight: bold');
            }
        }, 1000);

        // 3. Activity Timer Interval (runs only after countdown finishes)
        const timerInterval = setInterval(() => {
            if (countdownRef.current !== null) {
                return; // Hold timers at 0 during countdown
            }

            if (autoPauseTrackerRef.current) {
                const isPaused = autoPauseTrackerRef.current.isEffectivelyPaused();
                setElapsed(prev => prev + 1);
                if (!isPaused) {
                    setMovingTime(prev => prev + 1);
                }
            }
        }, 1000);

        // 4. GPS Position Watcher (Native 1Hz high-frequency sampling)
        const startTracking = async () => {
            try {
                watchIdRef.current = await Geolocation.watchPosition({
                    enableHighAccuracy: true,
                    timeout: 5000,
                    maximumAge: 0,
                    interval: 1000,
                    minimumUpdateInterval: 1000
                }, (position, err) => {
                    if (err || !position || !position.coords) return;

                    // Log raw GPS fix into dev flight recorder
                    if (flightRecorderRef.current) {
                        flightRecorderRef.current.recordRawFix(position);
                    }

                    const coords = position.coords;
                    const timestamp = position.timestamp || Date.now();
                    setGpsAccuracy(Math.round(coords.accuracy || 0));

                    // 1. GPS Quality Gate (accuracy & teleport check)
                    if (!qualityGateRef.current.isValid(position, lastAcceptedPosRef.current)) {
                        if (flightRecorderRef.current) {
                            flightRecorderRef.current.recordQualityRejection('ACCURACY_OR_TELEPORT', position);
                        }
                        return;
                    }

                    // While countdown is active, register anchor position but do not accumulate distance
                    if (countdownRef.current !== null) {
                        if (flightRecorderRef.current) {
                            flightRecorderRef.current.recordCountdownAnchor(coords);
                        }
                        lastAcceptedPosRef.current = {
                            lat: coords.latitude,
                            lon: coords.longitude,
                            timestamp
                        };
                        lastFilteredPosRef.current = {
                            lat: coords.latitude,
                            lon: coords.longitude,
                            timestamp
                        };
                        lastBreadcrumbPosRef.current = {
                            lat: coords.latitude,
                            lon: coords.longitude,
                            timestamp
                        };
                        return;
                    }

                    // 1. Calculate physical displacement and implied speed from last position
                    const prevPos = lastAcceptedPosRef.current;
                    const gapSec = prevPos ? Math.max(0.1, (timestamp - prevPos.timestamp) / 1000) : 1;
                    let distFromPrevKm = 0;
                    if (prevPos) {
                        distFromPrevKm = calculateDistance(prevPos.lat, prevPos.lon, coords.latitude, coords.longitude);
                    }
                    const impliedSpeedMs = (distFromPrevKm * 1000) / gapSec;

                    // Background gap reconciliation (pocket / screen lock)
                    if (prevPos && gapSec > 4) {
                        autoPauseTrackerRef.current.reconcileBackgroundGap(gapSec, impliedSpeedMs);
                    }

                    lastAcceptedPosRef.current = {
                        lat: coords.latitude,
                        lon: coords.longitude,
                        timestamp
                    };

                    // Physical movement recognition:
                    const hasHardwareSpeed = typeof coords.speed === 'number' && !isNaN(coords.speed) && coords.speed >= 0;
                    const rawChipSpeed = hasHardwareSpeed ? coords.speed : 0;

                    // Only trigger force resume if Doppler chip confirms movement OR displacement is >= 3.5m with speed >= resumeSpeedMs
                    // (prevents stationary GPS coordinate wobble of 1-2m from repeatedly breaking pause)
                    const isPhysicallyMoving = (hasHardwareSpeed && rawChipSpeed >= config.resumeSpeedMs) ||
                                               (distFromPrevKm >= 0.0035 && impliedSpeedMs >= config.resumeSpeedMs);
                    if (isPhysicallyMoving && autoPauseTrackerRef.current && autoPauseTrackerRef.current.isEffectivelyPaused()) {
                        autoPauseTrackerRef.current.forceResume();
                        if (flightRecorderRef.current) {
                            flightRecorderRef.current.recordPauseEvent('force_resumed', { distFromPrevKm, impliedSpeedMs, rawChipSpeed });
                        }
                    }

                    // 2. Speed Calculation & Movement Classification
                    // If hardware Doppler chip confirms near-zero velocity (< pauseSpeedMs) and displacement is small (< 3.0m),
                    // trust the Doppler sensor directly to avoid stationary GPS coordinate wobble inflating speed.
                    let effectiveSpeed = 0;
                    if (hasHardwareSpeed) {
                        if (rawChipSpeed < config.pauseSpeedMs && distFromPrevKm < 0.0030) {
                            effectiveSpeed = rawChipSpeed;
                        } else if (rawChipSpeed >= config.pauseSpeedMs) {
                            effectiveSpeed = rawChipSpeed;
                        } else {
                            effectiveSpeed = Math.min(rawChipSpeed, impliedSpeedMs);
                        }
                    } else {
                        // Fallback when hardware speed is not available (desktop/simulator)
                        effectiveSpeed = distFromPrevKm >= 0.0015 ? impliedSpeedMs : 0;
                    }

                    // Instant Deceleration & Stop Buffer Flushing + Smooth Resumption:
                    // When stopping, flush buffer to stopping speed and suppress 20:00+ min/km spikes.
                    // When resuming, assume 2 startup ticks at cruising speed so pace doesn't jump through slow values.
                    const instPace = effectiveSpeed > 0.15 ? (1000 / effectiveSpeed) / 60 : 60;
                    const pauseThresholdPace = config.pausePaceThreshold || 22.0;

                    const currentlyPaused = autoPauseTrackerRef.current ? autoPauseTrackerRef.current.isEffectivelyPaused() : false;
                    const isStopping = effectiveSpeed < config.pauseSpeedMs ||
                                       instPace >= pauseThresholdPace ||
                                       (autoPauseTrackerRef.current && autoPauseTrackerRef.current.pauseCounter > 0);

                    if (currentlyPaused && effectiveSpeed >= config.resumeSpeedMs) {
                        // Resumed from pause: assume 2 ticks already at steady running speed
                        const targetResumeSpeed = Math.max(effectiveSpeed, lastCruisingSpeedRef.current || effectiveSpeed);
                        speedBufferRef.current = [targetResumeSpeed, targetResumeSpeed, effectiveSpeed];
                    } else if (isStopping) {
                        speedBufferRef.current = [effectiveSpeed];
                    } else {
                        if (speedBufferRef.current.length === 0 && effectiveSpeed >= config.pauseSpeedMs) {
                            speedBufferRef.current = [effectiveSpeed, effectiveSpeed];
                        }
                        speedBufferRef.current.push(effectiveSpeed);
                        if (speedBufferRef.current.length > 3) speedBufferRef.current.shift();
                        // Record cruising speed while actively running
                        if (effectiveSpeed >= config.pauseSpeedMs && instPace < pauseThresholdPace) {
                            lastCruisingSpeedRef.current = effectiveSpeed;
                        }
                    }
                    const avgSpeed = speedBufferRef.current.reduce((a, b) => a + b, 0) / speedBufferRef.current.length;

                    autoPauseTrackerRef.current.update(avgSpeed, timestamp);
                    const isPaused = autoPauseTrackerRef.current.isEffectivelyPaused();

                    // Update live speed and pace display every second (responsive to pace delta & auto-pause)
                    let livePace = 0;
                    let liveSpeed = 0;
                    // Suppress jumpy pace spike during stopping deceleration (when pauseCounter > 0)
                    const isDecelerating = autoPauseTrackerRef.current && autoPauseTrackerRef.current.pauseCounter > 0;
                    if (!isPaused && !isDecelerating && avgSpeed >= config.pauseSpeedMs) {
                        const calculatedPace = (1000 / avgSpeed) / 60; // min/km
                        if (calculatedPace < pauseThresholdPace) {
                            livePace = calculatedPace;
                            liveSpeed = avgSpeed * 3.6; // km/h
                        }
                    }

                    setCurrentSpeed(liveSpeed);
                    setCurrentPace(livePace);
                    if (livePace > 0) {
                        setAvgGap(livePace);
                    }

                    // 3. 2D Kinematic Kalman Filter
                    const smoothed = kalmanFilterRef.current.filter(
                        coords.latitude,
                        coords.longitude,
                        coords.accuracy,
                        timestamp,
                        isPaused
                    );
                    if (flightRecorderRef.current) {
                        flightRecorderRef.current.recordAccepted(smoothed, {
                            distDeltaKm: distFromPrevKm,
                            cumulativeDistKm: distance,
                            impliedSpeedMs,
                            isPaused
                        });
                    }

                    // 4. High-Resolution Route Breadcrumb Polyline Recording (Native 1Hz)
                    // Every point moved >= 0.8m or every 1s while moving is recorded into trackPointsRef.
                    if (!lastBreadcrumbPosRef.current) {
                        lastBreadcrumbPosRef.current = { lat: smoothed.lat, lon: smoothed.lon, timestamp };
                        trackPointsRef.current.push({
                            lat: smoothed.lat,
                            lon: smoothed.lon,
                            dist: distance,
                            altitude: Number.isFinite(coords.altitude) ? coords.altitude : null,
                            time: autoPauseTrackerRef.current.movingTime,
                            speed: effectiveSpeed
                        });
                        if (flightRecorderRef.current) {
                            flightRecorderRef.current.recordBreadcrumb(lastBreadcrumbPosRef.current);
                        }
                    } else {
                        const bDistKm = calculateDistance(
                            lastBreadcrumbPosRef.current.lat,
                            lastBreadcrumbPosRef.current.lon,
                            smoothed.lat,
                            smoothed.lon
                        );
                        const bTimeSec = (timestamp - (lastBreadcrumbPosRef.current.timestamp || timestamp)) / 1000;
                        if (bDistKm >= 0.0008 || (bTimeSec >= 1.0 && !isPaused)) {
                            lastBreadcrumbPosRef.current = { lat: smoothed.lat, lon: smoothed.lon, timestamp };
                            trackPointsRef.current.push({
                                lat: smoothed.lat,
                                lon: smoothed.lon,
                                dist: distance,
                                altitude: Number.isFinite(coords.altitude) ? coords.altitude : null,
                                time: autoPauseTrackerRef.current.movingTime,
                                speed: effectiveSpeed
                            });
                            if (flightRecorderRef.current) {
                                flightRecorderRef.current.recordBreadcrumb(lastBreadcrumbPosRef.current);
                            }
                        }
                    }

                    // If paused, damp movement completely for distance accumulation
                    if (isPaused) {
                        if (flightRecorderRef.current) {
                            flightRecorderRef.current.recordStationaryPaused();
                        }
                        return;
                    }

                    // 5. Distance Accumulation
                    if (!lastFilteredPosRef.current) {
                        lastFilteredPosRef.current = { ...smoothed, timestamp };
                        lastSplitPointRef.current = { distKm: 0, timeSec: 0, alt: 0, elevGain: 0 };
                        return;
                    }

                    const distDelta = calculateDistance(
                        lastFilteredPosRef.current.lat,
                        lastFilteredPosRef.current.lon,
                        smoothed.lat,
                        smoothed.lon
                    );

                    // Discard sub-0.8m sensor jitter for distance accumulation
                    if (distDelta < 0.0008) {
                        return;
                    }

                    lastFilteredPosRef.current = { ...smoothed, timestamp };

                    // 6. Elevation & Grade Adjusted Pace (Disregarded per user instruction)
                    setDistance(prevDist => {
                        const newDist = prevDist + distDelta;

                        // Freeze elevation gain and grade strictly to 0
                        setElevationGain(0);
                        setCurrentGrade(0);
                        setAnchorElevation(0);

                        // Update latest track point distance
                        if (trackPointsRef.current.length > 0) {
                            const lastPt = trackPointsRef.current[trackPointsRef.current.length - 1];
                            lastPt.dist = newDist;
                        }

                        // 7. Route Navigation, Ghost Pacer & Gate Matching Tick
                        const curLat = smoothed.lat;
                        const curLon = smoothed.lon;
                        setUserLatLng([curLat, curLon]);

                        if (selectedRouteRef.current && routePolylineRef.current.length >= 2) {
                            // Gate Crossing Evaluation (25m radius)
                            if (!startGateCrossedRef.current) {
                                const inStart = isWithinGate(
                                    curLat, curLon,
                                    selectedRouteRef.current.start_lat, selectedRouteRef.current.start_lng,
                                    25.0
                                );
                                if (inStart) {
                                    startGateCrossedRef.current = true;
                                    setRouteGateStatus('active');
                                    console.log('%c[ROUTE GUIDE] 🏁 Entered start gate! Route timing active.', 'color: #10b981; font-weight: bold');
                                }
                            } else if (!finishGateCrossedRef.current) {
                                const minCompletionDistKm = ((selectedRouteRef.current.distance_meters || 1000) * 0.85) / 1000;
                                if (newDist >= minCompletionDistKm) {
                                    const inFinish = isWithinGate(
                                        curLat, curLon,
                                        selectedRouteRef.current.end_lat, selectedRouteRef.current.end_lng,
                                        25.0
                                    );
                                    if (inFinish) {
                                        finishGateCrossedRef.current = true;
                                        setRouteGateStatus('completed');
                                        console.log('%c[ROUTE GUIDE] 🏆 Crossed finish gate! Route completed.', 'color: #a855f7; font-weight: bold');
                                    }
                                }
                            }

                            // Off-Route Detection (> 35m for > 10s)
                            const { distance: distToRoute } = pointToPolylineDistance({ lat: curLat, lng: curLon }, routePolylineRef.current);
                            if (distToRoute > 35.0) {
                                if (offRouteStartTimeRef.current === null) {
                                    offRouteStartTimeRef.current = Date.now();
                                } else if (Date.now() - offRouteStartTimeRef.current >= 10000) {
                                    setIsOffRoute(true);
                                    setOffRouteDeviation(Math.round(distToRoute));
                                }
                            } else {
                                offRouteStartTimeRef.current = null;
                                setIsOffRoute(false);
                            }

                            // Virtual Ghost Pacer Calculation
                            const ghostSpeedMps = 1000 / (ghostPaceMinKmRef.current * 60);
                            const ghostDistM = autoPauseTrackerRef.current.movingTime * ghostSpeedMps;
                            const ghostPt = interpolatePositionAtDistance(routePolylineRef.current, ghostDistM);
                            setGhostPosition(ghostPt);

                            const runnerDistM = newDist * 1000;
                            setGhostDelta(Math.round(runnerDistM - ghostDistM));

                            const progPct = Math.min(100, Math.round((runnerDistM / (selectedRouteRef.current.distance_meters || 1)) * 100));
                            setRouteProgressPct(progPct);
                        }

                        // 8. Split Detection with Fractional Interpolation
                        const currentSplitIndex = Math.floor(newDist / splitInterval);
                        const prevSplitIndex = Math.floor(prevDist / splitInterval);

                        if (currentSplitIndex > prevSplitIndex && currentSplitIndex > 0) {
                            const targetSplitKm = currentSplitIndex * splitInterval;
                            const prevPoint = lastSplitPointRef.current;
                            const currPoint = {
                                distKm: newDist,
                                timeSec: autoPauseTrackerRef.current.movingTime,
                                alt: 0,
                                elevGain: 0
                            };

                            const interpolated = interpolateSplit(prevPoint, currPoint, targetSplitKm);
                            const splitDuration = Math.max(1, interpolated.timeSec - prevPoint.timeSec);
                            const splitDist = targetSplitKm - prevPoint.distKm;
                            const splitPace = splitDist > 0 ? (splitDuration / 60) / splitDist : 0;
                            const splitSpeed = splitDuration > 0 ? (splitDist / (splitDuration / 3600)) : 0;

                            const newSplit = {
                                km: targetSplitKm,
                                duration: splitDuration,
                                pace: splitPace,
                                speed: splitSpeed,
                                elevDiff: 0,
                                elevGain: 0
                            };

                            setSplits(curr => [...curr, newSplit]);

                            // Toast notification
                            const displayMetric = config.speedUnit === 'speed'
                                ? `${splitSpeed.toFixed(1)} km/h`
                                : formatPaceString(splitPace);
                            setSplitMessage(`${targetSplitKm}k Split: ${displayMetric}`);
                            setTimeout(() => setSplitMessage(null), 4000);

                            lastSplitPointRef.current = {
                                distKm: targetSplitKm,
                                timeSec: interpolated.timeSec,
                                alt: 0,
                                elevGain: 0
                            };

                            console.log(`%c[SPLIT] Reached ${targetSplitKm}k split! Metric: ${displayMetric}`, 'color: #38bdf8; font-weight: bold');
                        }

                        return newDist;
                    });
                });
            } catch (err) {
                console.error("GPS Watch error", err);
            }
        };

        startTracking();

        return () => {
            clearInterval(cdInterval);
            clearInterval(timerInterval);
            if (watchIdRef.current !== null) {
                Geolocation.clearWatch({ id: watchIdRef.current }).catch(() => {});
            }
            KeepAwake.allowSleep().catch(() => {});
            if (typeof document !== 'undefined') {
                document.removeEventListener('visibilitychange', handleVisibilityChange);
            }
            unregisterVisibility();
            backgroundRunner.stop();
        };
    }, []);

    const skipCountdown = () => {
        countdownRef.current = null;
        setCountdown(null);
        console.log('%c[RUN TRACKER] ⏩ Countdown skipped by user. Starting tracking immediately!', 'color: #f59e0b; font-weight: bold');
    };

    const formatPaceString = (p) => {
        if (!p || p === 0 || !isFinite(p)) return "--:--";
        const mins = Math.floor(p);
        const secs = Math.round((p - mins) * 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const formatTimerString = (totalSecs) => {
        const h = Math.floor(totalSecs / 3600);
        const m = Math.floor((totalSecs % 3600) / 60);
        const s = totalSecs % 60;
        if (h > 0) {
            return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
        }
        return `${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
    };

    const handleToggleManualPause = () => {
        const next = !isManuallyPaused;
        setIsManuallyPaused(next);
        if (autoPauseTrackerRef.current) {
            autoPauseTrackerRef.current.setManualPause(next);
        }
        if (flightRecorderRef.current) {
            flightRecorderRef.current.recordPauseEvent(next ? 'manual_paused' : 'manual_resumed');
        }
        console.log(`[ACTIVITY] ${next ? 'Paused manually' : 'Resumed manually'}`);
    };

    const handleFinish = async () => {
        if (isFinishing) return;
        setIsFinishing(true);

        const movingSec = movingTime > 0 ? movingTime : elapsed;
        const totalDist = distance;

        console.log(`%c[RUN TRACKER] Finishing activity... Total Distance: ${totalDist.toFixed(2)}km, Moving Time: ${movingSec}s, Points: ${trackPointsRef.current.length}`, 'color: #38bdf8; font-weight: bold');

        // 1. Authoritative Digital Elevation Model (DEM) reconciliation
        let finalSplits = [...splits];
        let finalElevationGain = 0;
        let finalAvgGap = avgGap;
        let finalRoute = trackPointsRef.current || [];

        if (finalRoute.length > 0) {
            try {
                const aligned = await alignTrackElevation(finalRoute, { onlineElevation });
                if (aligned && aligned.length > 0) {
                    finalRoute = aligned;

                    // Compute cumulative climb using 2.5m deadband Schmitt trigger
                    const elevFilter = new HysteresisElevationFilter(2.5);
                    let computedGain = 0;
                    aligned.forEach((pt) => {
                        const res = elevFilter.addReading(pt.elevation, pt.dist || 0);
                        computedGain = res.totalGain;
                    });
                    finalElevationGain = Math.round(computedGain);

                    // Reconcile split elevation gains
                    if (finalSplits.length > 0) {
                        let prevSplitGain = 0;
                        finalSplits = finalSplits.map((s, idx) => {
                            const splitEndDist = s.km || (idx + 1);
                            const ptsInSplit = aligned.filter(pt => (pt.dist || 0) <= splitEndDist);
                            const sf = new HysteresisElevationFilter(2.0);
                            let sg = 0;
                            ptsInSplit.forEach(p => {
                                const r = sf.addReading(p.elevation, p.dist || 0);
                                sg = r.totalGain;
                            });
                            const splitGain = Math.max(0, Math.round(sg - prevSplitGain));
                            prevSplitGain = sg;
                            return {
                                ...s,
                                elevGain: splitGain
                            };
                        });
                    }
                }
            } catch (err) {
                console.warn('[RUN TRACKER] DEM elevation alignment error:', err);
            }
        }

        // Add final partial split if needed
        if (finalSplits.length === 0 && totalDist > 0) {
            finalSplits.push({
                km: Math.round(totalDist * 100) / 100,
                duration: movingSec,
                pace: totalDist > 0 ? (movingSec / 60) / totalDist : 0,
                speed: movingSec > 0 ? totalDist / (movingSec / 3600) : 0,
                elevDiff: 0,
                elevGain: finalElevationGain
            });
        } else if (totalDist > (finalSplits[finalSplits.length - 1]?.km || 0)) {
            const lastKm = finalSplits[finalSplits.length - 1]?.km || 0;
            const remainingDist = totalDist - lastKm;
            const lastTime = finalSplits.reduce((acc, s) => acc + s.duration, 0);
            const remainingDuration = Math.max(1, movingSec - lastTime);
            const accumulatedSplitGains = finalSplits.reduce((acc, s) => acc + (s.elevGain || 0), 0);
            const remainingGain = Math.max(0, finalElevationGain - accumulatedSplitGains);

            finalSplits.push({
                km: Math.round(totalDist * 100) / 100,
                duration: remainingDuration,
                pace: remainingDist > 0 ? (remainingDuration / 60) / remainingDist : 0,
                speed: remainingDuration > 0 ? remainingDist / (remainingDuration / 3600) : 0,
                elevDiff: 0,
                elevGain: remainingGain
            });
        }

        const avgPaceVal = totalDist > 0 && movingSec > 0 ? (movingSec / 60) / totalDist : 0;
        const avgSpeedVal = movingSec > 0 ? totalDist / (movingSec / 3600) : 0;

        backgroundRunner.stop();

        const telemetryReport = flightRecorderRef.current.generateReport({
            distance: totalDist,
            movingTime: movingSec
        });
        console.log('%c[FLIGHT RECORDER] 🛫 Dev Diagnostic Flight Report:', 'color: #38bdf8; font-weight: bold', telemetryReport);

        // Route Effort & PR/CR Recording
        let followedRouteInfo = null;
        if (selectedRouteRef.current) {
            const isCompleted = finishGateCrossedRef.current ||
                (startGateCrossedRef.current && totalDist * 1000 >= (selectedRouteRef.current.distance_meters || 1000) * 0.85);

            if (isCompleted) {
                try {
                    const effortRes = await recordRouteEffort({
                        route_id: selectedRouteRef.current.id,
                        moving_seconds: movingSec,
                        elapsed_seconds: elapsed,
                        avg_pace_seconds: avgPaceVal * 60
                    });

                    const leaderboard = await getRouteLeaderboard(selectedRouteRef.current.id);
                    const myEffortIdx = leaderboard.findIndex(e => e.id === effortRes.effort?.id || e.moving_seconds === Math.round(movingSec));
                    const myRank = myEffortIdx >= 0 ? myEffortIdx + 1 : 1;

                    followedRouteInfo = {
                        route: selectedRouteRef.current,
                        completed: true,
                        isNewCR: myRank === 1,
                        isNewPR: true,
                        rank: myRank,
                        leaderboard
                    };
                } catch (e) {
                    console.warn('[ROUTE EFFORT RECORD ERROR]', e);
                }
            } else {
                followedRouteInfo = {
                    route: selectedRouteRef.current,
                    completed: false
                };
            }
        }

        onFinish({
            sportType,
            exercise: exerciseName,
            distance: Math.round(totalDist * 100) / 100,
            duration: Math.round(movingSec / 60 * 10) / 10,       // moving minutes for standard schema
            durationSeconds: Math.round(movingSec),              // moving seconds
            movingTime: Math.round(movingSec),
            elapsedTime: Math.round(elapsed),
            pace: config.speedUnit === 'speed' ? avgSpeedVal : avgPaceVal,
            avgPace: avgPaceVal,
            avgSpeed: avgSpeedVal,
            elevationGain: Math.round(finalElevationGain),
            avgGap: finalAvgGap,
            splits: finalSplits,
            route: finalRoute,
            telemetryReport,
            followedRoute: followedRouteInfo?.route || null,
            routeCompleted: followedRouteInfo?.completed || false,
            isNewCR: followedRouteInfo?.isNewCR || false,
            isNewPR: followedRouteInfo?.isNewPR || false,
            effortRank: followedRouteInfo?.rank || null,
            leaderboard: followedRouteInfo?.leaderboard || []
        });
    };

    const handleCancel = () => {
        backgroundRunner.stop();
        onCancel();
    };

    const isEffectivelyPaused = isManuallyPaused || isAutoPaused;

    return (
        <div className="fixed inset-0 z-50 bg-slate-950 flex flex-col justify-between select-none safe-area-top safe-area-bottom animate-fade-in">
            {/* 5...4...3...2...1 BIG COUNTDOWN & TERRAIN CALIBRATION OVERLAY */}
            {countdown !== null && (
                <div className="fixed inset-0 z-[70] bg-slate-950/95 backdrop-blur-xl flex flex-col justify-between items-center p-8 select-none animate-fade-in">
                    {/* Header info */}
                    <div className="text-center pt-8">
                        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-500/10 border border-blue-500/30 text-blue-400 text-xs font-bold uppercase tracking-wider mb-2">
                            <span>{sportType === 'cycle' ? '🚲' : sportType === 'hike' ? '🥾' : '🏃'}</span>
                            <span>{exerciseName}</span>
                        </div>
                        <div className="text-xs text-slate-400 font-semibold tracking-wide">
                            GPS Constellation Lock & 1Hz Engine Calibration
                        </div>
                    </div>

                    {/* Big Countdown Number / GO */}
                    <div className="flex flex-col items-center justify-center my-auto">
                        <div
                            key={countdown}
                            className={`font-mono font-black tracking-tighter drop-shadow-[0_0_35px_rgba(59,130,246,0.6)] ${
                                countdown === 0
                                    ? 'text-7xl sm:text-8xl text-emerald-400 animate-bounce'
                                    : 'text-8xl sm:text-9xl text-transparent bg-clip-text bg-gradient-to-b from-white via-blue-100 to-blue-500 scale-100 animate-pulse'
                            }`}
                        >
                            {countdown === 0 ? 'GO!' : countdown}
                        </div>

                        {/* Calibration Status Badge */}
                        <div className="mt-8 bg-slate-900/90 border border-slate-800 rounded-2xl p-4 w-72 shadow-2xl">
                            <div className="flex items-center justify-center gap-2 text-xs font-bold mb-1">
                                {isGridCalibrated ? (
                                    <>
                                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
                                        <span className="text-emerald-400">1Hz Native GNSS Locked</span>
                                    </>
                                ) : (
                                    <>
                                        <span className="w-2 h-2 rounded-full bg-amber-400 animate-ping"></span>
                                        <span className="text-amber-300">Locking 1Hz GPS Fix...</span>
                                    </>
                                )}
                            </div>
                            <div className="text-[11px] text-slate-400 font-mono text-center">
                                {calibrationStatus}
                            </div>
                            <div className="flex items-center justify-between text-[10px] text-slate-500 font-mono mt-3 pt-2 border-t border-slate-800/80">
                                <span>Precision: {gpsAccuracy !== null ? `±${gpsAccuracy}m` : 'Locating...'}</span>
                                <span className="text-emerald-400">Rate: 1.0 Hz</span>
                            </div>
                        </div>

                        {/* 🗺️ Route Explorer Trigger Pill */}
                        <div className="mt-4 flex flex-col items-center gap-1.5 w-72">
                            <button
                                onClick={() => {
                                    isBrowsingRoutesRef.current = true;
                                    setShowRouteExplorer(true);
                                }}
                                className="w-full py-2.5 rounded-xl bg-purple-950/70 hover:bg-purple-900/80 border border-purple-500/50 text-purple-300 hover:text-white text-xs font-bold font-mono flex items-center justify-center gap-2 transition-all shadow-lg active:scale-95"
                            >
                                <Icons.Route size={15} className="text-purple-400" />
                                <span className="truncate">
                                    {selectedRoute ? `🎯 ${selectedRoute.name}` : `🗺️ Browse Nearby Routes (${nearbyRoutes.length})`}
                                </span>
                            </button>
                            {selectedRoute && (
                                <div className="text-[10px] text-purple-400/90 font-mono flex items-center gap-2">
                                    <span>{(selectedRoute.distance_meters / 1000).toFixed(2)} km</span>
                                    <span>•</span>
                                    <span>Ghost: {formatPaceString(ghostPaceMinKm)}/km</span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Skip button */}
                    <div className="pb-8 w-full max-w-xs">
                        <button
                            onClick={skipCountdown}
                            className="w-full py-3 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 hover:text-white border border-slate-800 text-xs font-bold uppercase tracking-wider transition-all active:scale-95 shadow-md"
                        >
                            Skip Countdown →
                        </button>
                    </div>
                </div>
            )}

            {/* Split Toast Notification */}
            {splitMessage && (
                <div className="fixed top-12 left-1/2 -translate-x-1/2 z-40 bg-blue-600/95 text-white px-6 py-3 rounded-full font-bold shadow-2xl border border-blue-400 animate-bounce flex items-center gap-2">
                    <Icons.Zap size={16} />
                    <span>{splitMessage}</span>
                </div>
            )}

            {/* Header: Sport Type & View Toggle */}
            <div className="flex justify-between items-center px-6 pt-4">
                <div className="flex items-center gap-2">
                    <span className="text-xs font-bold uppercase tracking-widest text-slate-400">
                        {sportType === 'cycle' ? 'Cycling' : sportType === 'hike' ? 'Hiking' : 'Running'}
                    </span>
                    {isEffectivelyPaused && (
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase tracking-wider ${
                            isManuallyPaused ? 'bg-amber-500/20 text-amber-400 border border-amber-500/30' : 'bg-blue-500/20 text-blue-400 border border-blue-500/30 animate-pulse'
                        }`}>
                            {isManuallyPaused ? 'Paused' : 'Auto-Paused'}
                        </span>
                    )}
                </div>

                {/* View Mode Switcher: [ 📊 Stats | 🗺️ Live Map ] */}
                <div className="bg-slate-900/90 border border-slate-800 p-0.5 rounded-xl flex items-center gap-1 shadow-lg backdrop-blur-md">
                    <button
                        onClick={() => setViewMode('stats')}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider flex items-center gap-1 transition-all ${
                            viewMode === 'stats'
                                ? 'bg-blue-600 text-white shadow-md'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Icons.Activity size={12} />
                        <span>Stats</span>
                    </button>
                    <button
                        onClick={() => setViewMode('map')}
                        className={`px-3 py-1 rounded-lg text-[11px] font-bold uppercase tracking-wider flex items-center gap-1.5 transition-all ${
                            viewMode === 'map'
                                ? 'bg-purple-600 text-white shadow-md'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <Icons.Route size={12} />
                        <span>{selectedRoute ? 'Guide' : 'Map'}</span>
                        {selectedRoute && (
                            <span className="w-1.5 h-1.5 rounded-full bg-purple-400 animate-pulse"></span>
                        )}
                    </button>
                </div>

                <div className="flex items-center gap-2">
                    {anchorElevation !== null && (
                        <span className="text-[10px] font-mono text-amber-400/90 bg-amber-950/40 border border-amber-800/40 px-2 py-0.5 rounded">
                            {anchorElevation}m
                        </span>
                    )}
                    <span className="text-[10px] font-mono text-slate-500">
                        GPS ±{gpsAccuracy || 10}m
                    </span>
                </div>
            </div>

            {/* Main Center Area: Either Live Map or Stats Dashboard */}
            {viewMode === 'map' ? (
                <div className="flex-1 flex flex-col justify-center px-4 py-2">
                    <LiveRouteMap
                        userLatLng={userLatLng}
                        trackPoints={trackPointsRef.current}
                        selectedRoute={selectedRoute}
                        routePolyline={routePolylineRef.current}
                        ghostPosition={ghostPosition}
                        isOffRoute={isOffRoute}
                        offRouteDeviation={offRouteDeviation}
                        ghostDelta={ghostDelta}
                        ghostPaceMinKm={ghostPaceMinKm}
                        routeGateStatus={routeGateStatus}
                        routeProgressPct={routeProgressPct}
                        distance={distance}
                        currentPace={currentPace}
                        currentSpeed={currentSpeed}
                        movingTime={movingTime}
                        speedUnit={config.speedUnit}
                        formatPaceString={formatPaceString}
                        formatTimerString={formatTimerString}
                    />
                </div>
            ) : (
                /* Main Center Metrics (Stats Mode) */
                <div className="flex-1 flex flex-col justify-center items-center px-4 space-y-4 min-h-0 overflow-y-auto">
                    {/* Ghost Route Guide HUD Card (Stats Mode) */}
                    {selectedRoute && (
                        <div className="w-full max-w-sm mx-auto animate-fade-in">
                            <div className={`p-3 rounded-2xl border transition-all ${
                                isOffRoute
                                    ? 'bg-red-950/70 border-red-500/60 animate-bounce'
                                    : 'bg-purple-950/40 border-purple-500/40 shadow-lg'
                            }`}>
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="p-1.5 rounded-lg bg-purple-500/20 text-purple-300 border border-purple-500/30">
                                            <Icons.Route size={14} />
                                        </span>
                                        <div>
                                            <div className="text-xs font-bold text-white flex items-center gap-1.5">
                                                <span className="truncate max-w-[170px]">{selectedRoute.name}</span>
                                                {routeGateStatus === 'completed' && (
                                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/20 text-emerald-300 font-bold">Done 🏆</span>
                                                )}
                                            </div>
                                            <div className="text-[10px] text-slate-400 font-mono">
                                                {isOffRoute ? (
                                                    <span className="text-red-400 font-bold">⚠️ Off route: +{offRouteDeviation}m</span>
                                                ) : routeGateStatus === 'active' ? (
                                                    <span className="text-emerald-400">Timing Live • {routeProgressPct}%</span>
                                                ) : routeGateStatus === 'completed' ? (
                                                    <span className="text-purple-300 font-bold">Route Completed!</span>
                                                ) : (
                                                    <span className="text-amber-300">Enter start gate (&le;25m)</span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="text-right font-mono">
                                        <div className={`text-xs font-bold ${ghostDelta >= 0 ? 'text-emerald-400' : 'text-purple-400'}`}>
                                            {ghostDelta >= 0 ? `+${ghostDelta}m` : `${ghostDelta}m`}
                                        </div>
                                        <div className="text-[9px] text-slate-500 uppercase">vs Ghost 👻</div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {/* Distance Hero */}
                    <div className="text-center">
                        <div className="text-7xl sm:text-8xl font-black font-mono tracking-tighter text-white">
                            {distance.toFixed(2)}
                        </div>
                        <div className="text-sm font-bold text-blue-400 uppercase tracking-widest -mt-1">
                            Kilometers
                        </div>
                    </div>

                    {/* Primary Dual Metrics: Pace/Speed + Moving Time */}
                    <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
                        {/* Live Speed / Pace */}
                        <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 text-center">
                            <div className="text-3xl font-extrabold font-mono text-green-400">
                                {config.speedUnit === 'speed'
                                    ? currentSpeed.toFixed(1)
                                    : formatPaceString(currentPace)
                                }
                            </div>
                            <div className="text-[10px] text-slate-500 uppercase tracking-widest mt-1">
                                {config.speedUnit === 'speed' ? 'Current Speed (km/h)' : 'Current Pace (/km)'}
                            </div>
                        </div>

                        {/* Moving Time */}
                        <div className="bg-slate-900/50 p-4 rounded-2xl border border-slate-800 text-center">
                            <div className="text-3xl font-extrabold font-mono text-white">
                                {formatTimerString(movingTime)}
                            </div>
                            <div className="text-[10px] text-slate-500 uppercase tracking-widest mt-1">
                                Moving Time
                            </div>
                        </div>
                    </div>

                    {/* Secondary Metrics: Average Pace & GPS Precision */}
                    <div className="grid grid-cols-2 gap-4 w-full max-w-sm">
                        {/* Average Pace / Speed */}
                        <div className="bg-slate-900/50 p-3 rounded-2xl border border-slate-800 text-center">
                            <div className="text-xl font-bold text-amber-400 mb-0.5 font-mono">
                                {config.speedUnit === 'speed'
                                    ? (movingTime > 0 ? (distance / (movingTime / 3600)).toFixed(1) : '0.0')
                                    : (distance > 0 && movingTime > 0 ? formatPaceString((movingTime / 60) / distance) : '--:--')
                                }
                            </div>
                            <div className="text-[9px] text-slate-500 uppercase tracking-widest">
                                {config.speedUnit === 'speed' ? 'Avg Speed (km/h)' : 'Avg Pace (/km)'}
                            </div>
                        </div>

                        {/* GPS Hardware Precision */}
                        <div className="bg-slate-900/50 p-3 rounded-2xl border border-slate-800 text-center">
                            <div className="text-xl font-bold text-cyan-400 mb-0.5 font-mono flex items-center justify-center gap-1.5">
                                <span className="w-2 h-2 rounded-full bg-cyan-400 animate-pulse"></span>
                                <span>±{gpsAccuracy}m</span>
                            </div>
                            <div className="text-[9px] text-slate-500 uppercase tracking-widest">GPS Precision</div>
                        </div>
                    </div>

                    <label className="flex items-start gap-2 text-xs text-slate-300 px-6">
                        <input
                            type="checkbox"
                            checked={onlineElevation}
                            disabled={isFinishing}
                            onChange={event => setOnlineElevation(event.target.checked)}
                            className="mt-0.5 accent-blue-500"
                        />
                        <span>
                            Use online elevation for this activity. If local terrain is unavailable,
                            send rounded GPS samples to Open-Meteo when you finish. Samples within
                            400 m of the start or finish are excluded.
                        </span>
                    </label>

                    {/* 1Hz High-Precision Tracking Engine Banner */}
                    <div className="w-full px-6 space-y-2">
                        <div
                            onClick={() => setShowLiveDiag(prev => !prev)}
                            className="w-full bg-slate-900/40 p-3 rounded-xl border border-slate-800/80 flex items-center justify-between cursor-pointer hover:bg-slate-900/70 transition-colors"
                        >
                            <div className="flex items-center gap-2.5">
                                <div className="w-2.5 h-2.5 rounded-full bg-emerald-400 animate-pulse"></div>
                                <div>
                                    <div className="text-xs font-bold text-slate-200 font-mono flex items-center gap-1.5">
                                        <span>1Hz Kinematic Engine</span>
                                        <span className="text-[10px] text-emerald-400 font-semibold uppercase tracking-wider bg-emerald-950/60 px-1.5 py-0.5 rounded border border-emerald-800/50">Active</span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 font-mono">
                                        {showLiveDiag ? '▲ Hide Live Diagnostics' : '▼ Tap for Live Dev Diagnostics'}
                                    </div>
                                </div>
                            </div>
                            <div className="text-right font-mono">
                                <div className="text-xs font-bold text-cyan-400">{trackPointsRef.current.length}</div>
                                <div className="text-[9px] text-slate-500 uppercase">Points</div>
                            </div>
                        </div>

                        {showLiveDiag && flightRecorderRef.current && (
                            <div className="bg-slate-950/95 p-3 rounded-xl border border-cyan-500/40 text-[10px] font-mono text-slate-300 space-y-2 shadow-2xl animate-fade-in">
                                <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
                                    <span className="font-bold text-cyan-400">Live Cadence & Pocket Retention</span>
                                    <span className="text-slate-400">{flightRecorderRef.current.getLiveCadence().hz} Hz</span>
                                </div>
                                <div className="grid grid-cols-2 gap-2 text-[10px]">
                                    <div>Raw Fixes: <span className="text-white font-bold">{flightRecorderRef.current.rawFixCount}</span></div>
                                    <div>Pocket Fixes: <span className="text-emerald-400 font-bold">{flightRecorderRef.current.fixesWhileScreenOff}</span></div>
                                    <div>Max Gap: <span className={flightRecorderRef.current.maxGapSec > 5 ? 'text-red-400 font-bold' : 'text-amber-300'}>{flightRecorderRef.current.maxGapSec}s</span></div>
                                    <div>Screen-Off Time: <span className="text-slate-300">{Math.round(flightRecorderRef.current.screenOffTimeSec)}s</span></div>
                                </div>
                                {/* Live Action Buttons */}
                                <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800/80">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            const csv = flightRecorderRef.current.generateCSV();
                                            const dateStr = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
                                            downloadCSVFile(csv, `live_telemetry_${sportType}_${dateStr}.csv`);
                                        }}
                                        className="py-1.5 px-2 rounded-lg bg-emerald-950/60 hover:bg-emerald-900/60 text-emerald-300 border border-emerald-800/80 text-[10px] font-bold uppercase tracking-wider text-center"
                                    >
                                        📥 Download CSV
                                    </button>
                                    <button
                                        onClick={async (e) => {
                                            e.stopPropagation();
                                            const csv = flightRecorderRef.current.generateCSV();
                                            const success = await copyCSVToClipboard(csv);
                                            if (success) {
                                                setLiveCsvCopied(true);
                                                setTimeout(() => setLiveCsvCopied(false), 3000);
                                            }
                                        }}
                                        className="py-1.5 px-2 rounded-lg bg-cyan-950/60 hover:bg-cyan-900/60 text-cyan-300 border border-cyan-800/80 text-[10px] font-bold uppercase tracking-wider text-center"
                                    >
                                        {liveCsvCopied ? '✅ Copied CSV!' : '📋 Copy CSV'}
                                    </button>
                                </div>
                                <button
                                    onClick={async (e) => {
                                        e.stopPropagation();
                                        const interimReport = flightRecorderRef.current.generateReport({ distance, movingTime });
                                        const text = formatReportAsMarkdown(interimReport);
                                        const success = await copyCSVToClipboard(text);
                                        if (success) {
                                            setLiveCopied(true);
                                            setTimeout(() => setLiveCopied(false), 3000);
                                        }
                                    }}
                                    className="w-full py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 border border-slate-700/80 text-[10px] font-bold uppercase tracking-wider text-center"
                                >
                                    {liveCopied ? '✅ Copied Summary to Clipboard!' : '📋 Copy Diagnostic Summary'}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* Bottom Actions: Pause / Resume, Cancel, Finish */}
            <div className="w-full max-w-sm mx-auto px-6 pb-6 space-y-3">
                <button
                    onClick={handleToggleManualPause}
                    className={`w-full py-3 rounded-xl font-bold uppercase tracking-wider text-xs flex items-center justify-center gap-2 transition-colors border ${
                        isManuallyPaused
                            ? 'bg-emerald-600/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-600/30'
                            : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-800'
                    }`}
                >
                    {isManuallyPaused ? <Icons.Play size={14} /> : <Icons.Pause size={14} />}
                    {isManuallyPaused ? 'Resume Activity' : 'Pause Activity'}
                </button>

                <div className="flex gap-3">
                    <button
                        onClick={handleCancel}
                        className="flex-1 bg-slate-900 border border-slate-800 text-slate-400 py-3.5 rounded-xl font-bold uppercase tracking-wider hover:bg-slate-800 text-xs"
                    >
                        Cancel
                    </button>
                    <button
                        onClick={handleFinish}
                        disabled={isFinishing}
                        className="flex-[2] bg-blue-600 hover:bg-blue-500 text-white py-3.5 rounded-xl font-bold uppercase tracking-wider text-xs shadow-lg shadow-blue-900/30 transition-all flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                        {isFinishing ? <Icons.Spinner className="animate-spin" size={14} /> : <Icons.Check size={14} />}
                        {isFinishing ? 'Saving...' : 'Finish Activity'}
                    </button>
                </div>
            </div>

            {modalConfig && (
                <AppModal
                    isOpen={!!modalConfig}
                    title={modalConfig.title}
                    description={modalConfig.description}
                    type={modalConfig.type || 'info'}
                    details={modalConfig.details}
                    confirmText={modalConfig.confirmText}
                    cancelText={modalConfig.cancelText}
                    onConfirm={modalConfig.onConfirm}
                    onCancel={() => {
                        if (modalConfig.onCancel) modalConfig.onCancel();
                        setModalConfig(null);
                    }}
                />
            )}

            {/* 🗺️ Community Route Explorer Modal */}
            {showRouteExplorer && (
                <div className="fixed inset-0 z-[9999] bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
                    <div className="max-w-md w-full max-h-[85vh] bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col space-y-3.5 animate-scale-in overflow-hidden">
                        {/* Header */}
                        <div className="flex items-start justify-between shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="p-3 rounded-2xl bg-purple-500/20 text-purple-300 border border-purple-500/30 shadow-lg shadow-purple-500/10">
                                    <Icons.Route size={22} className="text-purple-400" />
                                </div>
                                <div>
                                    <h3 className="text-base font-bold text-white tracking-tight">Community Route Explorer</h3>
                                    <p className="text-xs text-slate-400">
                                        {routeScope === 'nearby' ? 'Routes within 5 km' : 'All Community Routes'} • Ghost Pacer Navigation
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => {
                                    isBrowsingRoutesRef.current = false;
                                    setShowRouteExplorer(false);
                                }}
                                className="p-2 rounded-full bg-slate-800/80 text-slate-400 hover:text-white transition-colors"
                            >
                                <Icons.X size={16} />
                            </button>
                        </div>

                        {/* Search Bar Input */}
                        <div className="relative shrink-0">
                            <input
                                type="text"
                                value={routeSearchQuery}
                                onChange={(e) => {
                                    const q = e.target.value;
                                    setRouteSearchQuery(q);
                                    refreshCommunityRoutes(q, routeScope);
                                }}
                                placeholder="Search routes by name or city..."
                                className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-9 pr-8 py-2.5 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-purple-500/60 transition-colors"
                            />
                            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 pointer-events-none">
                                <Icons.Search size={14} />
                            </div>
                            {routeSearchQuery && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setRouteSearchQuery('');
                                        refreshCommunityRoutes('', routeScope);
                                    }}
                                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 p-1"
                                >
                                    <Icons.X size={12} />
                                </button>
                            )}
                        </div>

                        {/* Scope Toggle: All, Nearby (5km), My Routes, Built-in Samples */}
                        <div className="grid grid-cols-4 gap-1 shrink-0">
                            {[
                                { id: 'all', label: '🌍 All' },
                                { id: 'nearby', label: '📍 Nearby' },
                                { id: 'my_routes', label: '⭐ Mine' },
                                { id: 'samples', label: '🗺️ Samples' }
                            ].map(tab => (
                                <button
                                    key={tab.id}
                                    type="button"
                                    onClick={() => {
                                        setRouteScope(tab.id);
                                        refreshCommunityRoutes(routeSearchQuery, tab.id);
                                    }}
                                    className={`py-1.5 px-1 rounded-xl text-[10px] font-bold border transition-all flex items-center justify-center ${
                                        routeScope === tab.id
                                            ? 'bg-purple-600/30 border-purple-500 text-purple-300 shadow-md shadow-purple-500/20'
                                            : 'bg-slate-950/70 border-slate-800 text-slate-400 hover:text-slate-200'
                                    }`}
                                >
                                    <span>{tab.label}</span>
                                </button>
                            ))}
                        </div>

                        {/* Target Ghost Pace Stepper */}
                        <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 space-y-2 font-mono shrink-0">
                            <div className="flex items-center justify-between text-xs">
                                <span className="font-semibold text-slate-300 font-sans">Target Ghost Pace:</span>
                                <span className="font-bold text-purple-400 text-sm">{formatPaceString(ghostPaceMinKm)}/km</span>
                            </div>
                            <div className="grid grid-cols-4 gap-1.5">
                                {[4.5, 5.0, 5.5, 6.0].map(p => (
                                    <button
                                        key={p}
                                        type="button"
                                        onClick={() => handleSetGhostPace(p)}
                                        className={`py-1.5 rounded-xl text-[11px] font-bold border transition-all ${
                                            ghostPaceMinKm === p
                                                ? 'bg-purple-600/30 border-purple-500 text-purple-300 shadow-md shadow-purple-500/20'
                                                : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-slate-200'
                                        }`}
                                    >
                                        {formatPaceString(p)}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Routes List */}
                        <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[140px]">
                            {isLoadingRoutes ? (
                                <div className="py-8 text-center text-purple-400 text-xs flex items-center justify-center gap-2">
                                    <Icons.Spinner className="animate-spin text-purple-400" size={16} />
                                    <span>Loading community routes...</span>
                                </div>
                            ) : filteredRoutes.length === 0 ? (
                                <div className="text-center py-8 text-slate-400 text-xs space-y-2">
                                    {routeSearchQuery ? (
                                        <>
                                            <p>No routes found matching &quot;{routeSearchQuery}&quot;.</p>
                                            <p className="text-[11px] text-slate-500">
                                                Try searching for another keyword or switch tabs above.
                                            </p>
                                        </>
                                    ) : routeScope === 'my_routes' ? (
                                        <>
                                            <p>No custom routes saved yet.</p>
                                            <p className="text-[11px] text-slate-500">
                                                Record a run and save it in the post-run summary to establish your own routes!
                                            </p>
                                        </>
                                    ) : routeScope === 'samples' ? (
                                        <>
                                            <p>No sample templates found.</p>
                                        </>
                                    ) : (
                                        <>
                                            <p>{routeScope === 'nearby' ? 'No community routes found within 5 km of your GPS location.' : 'No community routes available.'}</p>
                                            <p className="text-[11px] text-slate-500">
                                                {routeScope === 'nearby'
                                                    ? 'Switch to "🌍 All" or "🗺️ Samples" above to preview available tracks!'
                                                    : 'Run anywhere and save your track in the post-run summary to establish the first route!'}
                                            </p>
                                        </>
                                    )}
                                </div>
                            ) : (
                                filteredRoutes.map(route => {
                                    const isSelected = selectedRoute?.id === route.id;
                                    const isSeed = route.id?.startsWith('seed-') || route.is_sample;
                                    const isMine = (userPubkey && route.creator_id === userPubkey) || (!isSeed);
                                    return (
                                        <div
                                            key={route.id}
                                            onClick={() => {
                                                handleSelectRoute(route);
                                                isBrowsingRoutesRef.current = false;
                                                setShowRouteExplorer(false);
                                            }}
                                            className={`p-3.5 rounded-2xl border cursor-pointer transition-all ${
                                                isSelected
                                                    ? 'bg-purple-950/60 border-purple-500/80 shadow-lg shadow-purple-500/10'
                                                    : 'bg-slate-950/60 hover:bg-slate-950 border-slate-800/80 hover:border-slate-700'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between mb-1">
                                                <div className="text-xs font-bold text-white tracking-tight flex items-center gap-1.5 flex-wrap">
                                                    <span>{route.name}</span>
                                                    {isSeed ? (
                                                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-slate-800/90 text-slate-300 border border-slate-700/80 font-mono">
                                                            🗺️ Built-in Sample
                                                        </span>
                                                    ) : isMine ? (
                                                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-mono">
                                                            ⭐ My Route
                                                        </span>
                                                    ) : null}
                                                    {isSelected && (
                                                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-purple-500/30 text-purple-300 font-mono">
                                                            Active
                                                        </span>
                                                    )}
                                                </div>
                                                {route.distanceToStartKm !== undefined && (
                                                    <span className="text-[10px] font-mono text-purple-400 bg-purple-950/80 border border-purple-800/60 px-2 py-0.5 rounded-full shrink-0">
                                                        {route.distanceToStartKm < 1
                                                            ? `${Math.round(route.distanceToStartKm * 1000)}m to start`
                                                            : `${route.distanceToStartKm.toFixed(1)} km to start`}
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-3 text-[11px] text-slate-400 font-mono">
                                                <span>{(route.distance_meters / 1000).toFixed(2)} km</span>
                                                <span>•</span>
                                                <span>+{route.elevation_gain_meters || 0}m climb</span>
                                                {route.city && (
                                                    <>
                                                        <span>•</span>
                                                        <span className="text-slate-300 font-sans">{route.city}</span>
                                                    </>
                                                )}
                                            </div>
                                            {isSeed && (
                                                <div className="text-[10px] text-slate-500 mt-1 italic">
                                                    Offline DEM benchmark template
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* Bottom Actions */}
                        <div className="pt-2 border-t border-slate-800 flex items-center gap-2 shrink-0">
                            {selectedRoute && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        handleSelectRoute(null);
                                        isBrowsingRoutesRef.current = false;
                                        setShowRouteExplorer(false);
                                    }}
                                    className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-400 hover:text-white text-xs font-bold uppercase tracking-wider transition-colors"
                                >
                                    Free Run
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => {
                                    isBrowsingRoutesRef.current = false;
                                    setShowRouteExplorer(false);
                                }}
                                className="flex-1 py-2.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold uppercase tracking-wider transition-colors shadow-lg shadow-purple-600/20"
                            >
                                {selectedRoute ? 'Confirm & Close' : 'Close Explorer'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
