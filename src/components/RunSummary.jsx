import React, { useMemo, useEffect, useState } from 'react';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { MapContainer, TileLayer, Polyline, CircleMarker, useMap } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { Icons } from './Icons';
import { formatDisplayDate } from '../utils/helpers';
import {
    formatReportAsMarkdown,
    generateCSVFromPoints,
    generateCSVFromRoute,
    downloadCSVFile,
    copyCSVToClipboard
} from '../utils/telemetryFlightRecorder';
import { decodePolyline } from '../utils/routeCompression';
import { saveCommunityRoute, getRouteLeaderboard, recordRouteEffort, getIdentity } from '../utils/supabase';
import { detectRegionalZone } from '../utils/elevationService';

function FitBounds({ positions }) {
    const map = useMap();
    useEffect(() => {
        if (positions && positions.length > 1) {
            try {
                const bounds = L.latLngBounds(positions);
                map.fitBounds(bounds, { padding: [28, 28] });
            } catch (e) {
                // Ignore bounds calculation edge case
            }
        }
    }, [map, positions]);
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

function RouteMap({ route, targetRoute = null }) {
    const positions = useMemo(() => {
        if (!route || !Array.isArray(route)) return [];
        return route
            .filter(pt => {
                const lng = pt.lon ?? pt.lng;
                return typeof pt.lat === 'number' && typeof lng === 'number' && !isNaN(pt.lat) && !isNaN(lng);
            })
            .map(pt => [pt.lat, pt.lon ?? pt.lng]);
    }, [route]);

    const targetPositions = useMemo(() => {
        if (!targetRoute?.encoded_polyline) return [];
        try {
            const decoded = decodePolyline(targetRoute.encoded_polyline);
            return decoded.map(p => [p.lat, p.lng]);
        } catch (e) {
            return [];
        }
    }, [targetRoute]);

    const allPositions = useMemo(() => {
        return [...positions, ...targetPositions];
    }, [positions, targetPositions]);

    if (positions.length < 2 && targetPositions.length < 2) {
        return null;
    }

    const startPos = positions[0] || targetPositions[0];
    const endPos = positions[positions.length - 1] || targetPositions[targetPositions.length - 1];

    return (
        <div className="relative w-full h-64 rounded-2xl overflow-hidden border border-slate-800 bg-slate-900 shadow-xl isolate z-0">
            <MapContainer
                center={startPos}
                zoom={14}
                minZoom={10}
                maxZoom={19}
                style={{ width: '100%', height: '100%', backgroundColor: '#090d16' }}
                attributionControl={false}
                zoomControl={false}
                dragging={true}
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
                {targetPositions.length > 1 && (
                    <Polyline
                        positions={targetPositions}
                        pathOptions={{
                            color: '#a855f7',
                            weight: 3.5,
                            opacity: 0.75,
                            dashArray: '6, 8',
                            lineJoin: 'round',
                            lineCap: 'round'
                        }}
                    />
                )}
                {positions.length > 1 && (
                    <Polyline
                        positions={positions}
                        pathOptions={{
                            color: '#38bdf8',
                            weight: 4,
                            opacity: 0.95,
                            lineJoin: 'round',
                            lineCap: 'round'
                        }}
                    />
                )}
                <CircleMarker
                    center={startPos}
                    radius={6}
                    pathOptions={{ color: '#22c55e', fillColor: '#10b981', fillOpacity: 1, weight: 2 }}
                />
                <CircleMarker
                    center={endPos}
                    radius={6}
                    pathOptions={{ color: '#ef4444', fillColor: '#dc2626', fillOpacity: 1, weight: 2 }}
                />
                <FitBounds positions={allPositions} />
            </MapContainer>

            {/* Map Overlay Badges */}
            <div className="absolute top-3 left-3 z-[400] flex items-center gap-2 bg-slate-950/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800 text-[10px] font-mono text-slate-300 shadow-md">
                <span className="w-2 h-2 rounded-full bg-emerald-400"></span>
                <span>Start</span>
                <span className="text-slate-500">•</span>
                <span className="w-2 h-2 rounded-full bg-red-400"></span>
                <span>Finish</span>
                {targetPositions.length > 1 && (
                    <>
                        <span className="text-slate-500">•</span>
                        <span className="w-2 h-2 rounded-full bg-purple-400"></span>
                        <span className="text-purple-300 font-semibold">Ghost Target</span>
                    </>
                )}
            </div>

            <div className="absolute bottom-3 right-3 z-[400] bg-slate-950/85 backdrop-blur-md px-3 py-1.5 rounded-full border border-slate-800 text-[10px] font-mono text-cyan-400 font-semibold shadow-md">
                {positions.length} GPS Points
            </div>
        </div>
    );
}

function RouteLeaderboardModal({ route, currentMovingSecs = null, onClose }) {
    const [leaderboard, setLeaderboard] = useState([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let isMounted = true;
        async function fetchBoard() {
            if (!route?.id) return;
            setLoading(true);
            try {
                const data = await getRouteLeaderboard(route.id, 25);
                if (isMounted) setLeaderboard(data);
            } catch (err) {
                console.error('[LEADERBOARD FETCH ERROR]', err);
            } finally {
                if (isMounted) setLoading(false);
            }
        }
        fetchBoard();
        return () => { isMounted = false; };
    }, [route?.id]);

    const formatTimeSecs = (secs) => {
        if (!secs || secs <= 0) return '--:--';
        const h = Math.floor(secs / 3600);
        const m = Math.floor((secs % 3600) / 60);
        const s = Math.floor(secs % 60);
        if (h > 0) return `${h}h ${m}m ${s.toString().padStart(2, '0')}s`;
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const formatPaceSecs = (paceSecs) => {
        if (!paceSecs || paceSecs <= 0) return '--:--';
        const m = Math.floor(paceSecs / 60);
        const s = Math.round(paceSecs % 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const crHolder = leaderboard.length > 0 ? leaderboard[0] : null;

    return (
        <div className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
            <div className="max-w-md w-full bg-slate-900 border border-slate-800 rounded-3xl p-6 shadow-2xl space-y-5 animate-scale-in max-h-[90vh] flex flex-col">
                {/* Header */}
                <div className="flex items-start justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-3 rounded-2xl bg-gradient-to-br from-yellow-500/20 to-amber-500/10 text-amber-400 border border-amber-500/30 shadow-lg shadow-amber-500/10">
                            <Icons.Trophy size={24} className="fill-current text-amber-400" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-white tracking-tight">Community Leaderboard</h3>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className="text-xs text-slate-300 font-semibold">{route?.name || 'Community Route'}</span>
                                {route?.city && (
                                    <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-800 text-cyan-300 border border-slate-700">
                                        {route.city}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 rounded-full bg-slate-800/80 text-slate-400 hover:text-white transition-colors"
                    >
                        <Icons.X size={16} />
                    </button>
                </div>

                {/* Route Summary Stats Pill */}
                <div className="grid grid-cols-3 gap-2 text-center font-mono text-xs bg-slate-950/70 p-2.5 rounded-2xl border border-slate-800/80 shrink-0">
                    <div>
                        <div className="text-[9px] text-slate-500 uppercase font-sans">Distance</div>
                        <div className="text-white font-bold">{route?.distance_meters ? (route.distance_meters / 1000).toFixed(1) : 0} km</div>
                    </div>
                    <div>
                        <div className="text-[9px] text-slate-500 uppercase font-sans">Elevation</div>
                        <div className="text-amber-400 font-bold">+{route?.elevation_gain_meters || 0} m</div>
                    </div>
                    <div>
                        <div className="text-[9px] text-slate-500 uppercase font-sans">Athletes</div>
                        <div className="text-cyan-400 font-bold">{leaderboard.length}</div>
                    </div>
                </div>

                {/* Featured Course Record Card */}
                {crHolder && (
                    <div className="bg-gradient-to-r from-yellow-950/40 via-amber-950/30 to-slate-950/60 border border-yellow-500/40 rounded-2xl p-3.5 shadow-lg shrink-0">
                        <div className="flex items-center justify-between text-[11px] mb-1.5">
                            <span className="text-yellow-400 font-bold uppercase tracking-wider flex items-center gap-1.5">
                                <span>👑</span>
                                <span>Course Record (CR)</span>
                            </span>
                            <span className="text-[10px] font-mono text-yellow-300/80">All-Time Fastest</span>
                        </div>
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <div className="w-7 h-7 rounded-lg bg-yellow-500/20 text-yellow-300 font-black text-xs flex items-center justify-center border border-yellow-500/30">
                                    1
                                </div>
                                <div>
                                    <div className="text-sm font-extrabold text-white">
                                        {crHolder.user_id && crHolder.user_id.length > 16 && /^[0-9a-fA-F]+$/.test(crHolder.user_id)
                                            ? `Runner_${crHolder.user_id.slice(0, 6)}`
                                            : (crHolder.user_id || 'Athlete')}
                                    </div>
                                    <div className="text-[10px] text-slate-400 font-mono">
                                        Pace {formatPaceSecs(crHolder.avg_pace_seconds)}/km
                                    </div>
                                </div>
                            </div>
                            <div className="text-right">
                                <div className="text-base font-black font-mono text-yellow-400">
                                    {formatTimeSecs(crHolder.moving_seconds)}
                                </div>
                                <div className="text-[9px] text-slate-500 font-mono">
                                    {crHolder.completed_at ? formatDisplayDate(crHolder.completed_at) : 'Recorded'}
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* Leaderboard Scrollable Table */}
                <div className="flex-1 overflow-y-auto space-y-2 pr-1 min-h-[160px]">
                    {loading ? (
                        <div className="py-12 text-center text-slate-500 text-xs font-mono flex items-center justify-center gap-2">
                            <Icons.Spinner className="animate-spin text-amber-400" size={16} />
                            <span>Loading rankings...</span>
                        </div>
                    ) : leaderboard.length === 0 ? (
                        <div className="py-12 text-center text-slate-500 text-xs">
                            No recorded efforts yet. Be the first to set the Course Record!
                        </div>
                    ) : (
                        leaderboard.map((effort, idx) => {
                            const rank = idx + 1;
                            const isCurrent = currentMovingSecs && Math.abs(effort.moving_seconds - currentMovingSecs) < 2;
                            return (
                                <div
                                    key={effort.id || idx}
                                    className={`flex items-center justify-between p-3 rounded-2xl border transition-all ${
                                        isCurrent
                                            ? 'bg-emerald-950/40 border-emerald-500/60 ring-1 ring-emerald-500/40 shadow-emerald-500/10'
                                            : rank === 1
                                            ? 'bg-yellow-950/20 border-yellow-500/30'
                                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                                    }`}
                                >
                                    <div className="flex items-center gap-3">
                                        <div className={`w-7 h-7 rounded-xl flex items-center justify-center text-xs font-black shadow-sm ${
                                            rank === 1
                                                ? 'bg-gradient-to-br from-yellow-400 to-amber-500 text-slate-950'
                                                : rank === 2
                                                ? 'bg-gradient-to-br from-slate-200 to-slate-400 text-slate-950'
                                                : rank === 3
                                                ? 'bg-gradient-to-br from-amber-600 to-yellow-800 text-white'
                                                : 'bg-slate-800 text-slate-400 border border-slate-700 font-mono'
                                        }`}>
                                            {rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : rank}
                                        </div>
                                        <div>
                                            <div className="flex items-center gap-1.5">
                                                <span className={`text-xs font-bold ${isCurrent ? 'text-emerald-300' : 'text-slate-200'}`}>
                                                    {effort.user_id && effort.user_id.length > 16 && /^[0-9a-fA-F]+$/.test(effort.user_id)
                                                        ? `Runner_${effort.user_id.slice(0, 6)}`
                                                        : (effort.user_id || 'Athlete')}
                                                </span>
                                                {isCurrent && (
                                                    <span className="text-[9px] font-mono font-bold px-1.5 py-0.5 bg-emerald-500/20 text-emerald-400 border border-emerald-500/40 rounded">
                                                        YOU
                                                    </span>
                                                )}
                                            </div>
                                            <div className="text-[10px] text-slate-400 font-mono">
                                                Pace {formatPaceSecs(effort.avg_pace_seconds)}/km
                                            </div>
                                        </div>
                                    </div>

                                    <div className="text-right">
                                        <div className="text-sm font-extrabold font-mono text-white">
                                            {formatTimeSecs(effort.moving_seconds)}
                                        </div>
                                        <div className="text-[9px] text-slate-500 font-mono">
                                            {effort.completed_at ? new Date(effort.completed_at).toLocaleDateString() : 'Recorded'}
                                        </div>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* Footer */}
                <div className="pt-2 border-t border-slate-800/80">
                    <button
                        onClick={onClose}
                        className="w-full py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold uppercase tracking-wider transition-colors"
                    >
                        Close Leaderboard
                    </button>
                </div>
            </div>
        </div>
    );
}

export function RunSummary({ runData, onClose }) {
    // Safely extract sport type & identity
    const sportType = runData?.sportType || runData?.type || runData?.sets?.[0]?.type || 'run';
    const exerciseName = runData?.exercise || runData?.name || (sportType === 'cycle' ? 'Outdoor Cycling' : 'Outdoor Run');
    const isCycling = ['cycle', 'cycling', 'bike'].includes(sportType);
    const isHike = ['hike', 'hiking', 'walk'].includes(sportType);

    // Primary quantitative metrics
    const distanceVal = Number(runData?.distance ?? runData?.sets?.[0]?.distance ?? runData?.sets?.[0]?.weight ?? 0);
    const rawDur = runData?.durationSeconds ?? runData?.duration ?? runData?.sets?.[0]?.duration ?? (runData?.sets?.[0]?.reps ? runData.sets[0].reps * 60 : 0);
    const movingSecs = Number(runData?.movingTime ?? (rawDur > 360 || runData?.durationSeconds ? rawDur : rawDur * 60)) || 0;
    const elapsedSecs = Number(runData?.elapsedTime ?? runData?.durationSeconds ?? movingSecs) || movingSecs;
    const pauseSecs = Math.max(0, elapsedSecs - movingSecs);

    const paceVal = Number(runData?.avgPace ?? runData?.pace ?? runData?.sets?.[0]?.pace ?? 0);
    let speedVal = Number(runData?.avgSpeed ?? runData?.speed ?? (isCycling ? runData?.pace : 0) ?? 0);
    if ((!speedVal || speedVal === 0) && distanceVal > 0 && movingSecs > 0) {
        speedVal = distanceVal / (movingSecs / 3600);
    }

    const elevationGain = Math.round(Number(runData?.elevationGain ?? runData?.sets?.[0]?.elevationGain ?? 0));
    const avgGap = Number(runData?.avgGap ?? runData?.sets?.[0]?.avgGap ?? 0);
    const splitsList = runData?.splits || runData?.sets?.[0]?.splits || [];
    const routeData = runData?.route || runData?.sets?.[0]?.route || [];
    const telemetryReport = runData?.telemetryReport || runData?.sets?.[0]?.telemetryReport;

    const formattedPace = (p) => {
        if (!p || p <= 0 || !isFinite(p)) return "--:--";
        const m = Math.floor(p);
        const s = Math.round((p - m) * 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const formatTime = (secs) => {
        if (!secs || secs <= 0) return "0m 00s";
        const h = Math.floor(secs / 3600);
        const m = Math.floor((secs % 3600) / 60);
        const s = Math.floor(secs % 60);
        if (h > 0) return `${h}h ${m}m ${s.toString().padStart(2, '0')}s`;
        return `${m}m ${s.toString().padStart(2, '0')}s`;
    };

    const [copiedReport, setCopiedReport] = useState(false);
    const [copiedCSV, setCopiedCSV] = useState(false);
    const [downloadedCSV, setDownloadedCSV] = useState(false);
    const [showDevDetails, setShowDevDetails] = useState(false);

    const detectedZone = useMemo(() => {
        if (!routeData || routeData.length === 0) return null;
        const startPt = routeData[0];
        const lat = startPt?.lat;
        const lon = startPt?.lon ?? startPt?.lng;
        return (typeof lat === 'number' && typeof lon === 'number') ? detectRegionalZone(lat, lon) : null;
    }, [routeData]);

    const defaultRouteName = useMemo(() => {
        const cityPrefix = detectedZone?.name ? `${detectedZone.name} ` : '';
        const distKmStr = distanceVal > 0 ? `${distanceVal.toFixed(1)}k ` : '';
        const sportLabel = isCycling ? 'Ride' : isHike ? 'Hike' : 'Route';
        return `${cityPrefix}${distKmStr}${sportLabel}`.trim() || 'Custom Route';
    }, [detectedZone, distanceVal, isCycling, isHike]);

    const [showSaveRouteModal, setShowSaveRouteModal] = useState(false);
    const [routeName, setRouteName] = useState('');
    const [routeCity, setRouteCity] = useState('');
    const [isSavingRoute, setIsSavingRoute] = useState(false);
    const [routeSavedSuccess, setRouteSavedSuccess] = useState(null);
    const [saveRouteError, setSaveRouteError] = useState(null);

    // Phase 3: Followed Route, Course Record (CR), Personal Record (PR), & Leaderboard
    const followedRoute = runData?.followedRoute || null;
    const routeCompleted = !!runData?.routeCompleted;
    const isNewCR = !!runData?.isNewCR;
    const isNewPR = !!runData?.isNewPR;
    const effortRank = runData?.effortRank || null;

    const [showLeaderboardModal, setShowLeaderboardModal] = useState(false);
    const [selectedLeaderboardRoute, setSelectedLeaderboardRoute] = useState(followedRoute);

    const handleOpenLeaderboard = (routeToView = null) => {
        setSelectedLeaderboardRoute(routeToView || followedRoute || routeSavedSuccess);
        setShowLeaderboardModal(true);
    };

    const handleOpenSaveRouteModal = () => {
        setRouteName(defaultRouteName);
        setRouteCity(detectedZone?.name || '');
        setSaveRouteError(null);
        setShowSaveRouteModal(true);
    };

    const handleSaveRoute = async () => {
        if (!routeName.trim()) {
            setSaveRouteError('Please enter a route name');
            return;
        }
        setIsSavingRoute(true);
        setSaveRouteError(null);

        try {
            const payload = {
                name: routeName.trim(),
                city: routeCity.trim() || (detectedZone?.name || null),
                elevation_gain_meters: elevationGain,
                points: routeData
            };

            const result = await saveCommunityRoute(payload);
            
            // Record creator's run as inaugural Course Record (CR) effort
            if (result?.cloudSynced && result.route?.id) {
                try {
                    let userHandle = 'Runner (You)';
                    try {
                        const myKey = await getIdentity();
                        if (myKey) {
                            userHandle = myKey.trim().toLowerCase();
                        }
                    } catch (e) {}

                    await recordRouteEffort({
                        route_id: result.route.id,
                        user_id: userHandle,
                        moving_seconds: Math.round(movingSecs),
                        elapsed_seconds: Math.round(elapsedSecs),
                        avg_pace_seconds: Number(paceVal.toFixed(2)),
                        completed_at: new Date().toISOString()
                    });
                } catch (effortErr) {
                    console.warn('[INAUGURAL EFFORT WARN]', effortErr);
                }
            }

            setRouteSavedSuccess(result.route);
            setShowSaveRouteModal(false);
        } catch (err) {
            console.error('[SAVE ROUTE ERROR]', err);
            setSaveRouteError(err?.message || 'Failed to save route to community');
        } finally {
            setIsSavingRoute(false);
        }
    };

    const getFullCSV = () => {
        if (telemetryReport?.pointsLog && telemetryReport.pointsLog.length > 0) {
            return generateCSVFromPoints(telemetryReport.pointsLog, {
                sport: sportType,
                date: runData?.date
            });
        }
        return generateCSVFromRoute(routeData, {
            sport: sportType,
            date: runData?.date
        });
    };

    const handleDownloadCSV = () => {
        const csv = getFullCSV();
        const dateStr = (runData?.date || new Date().toISOString()).replace(/[:.]/g, '-').slice(0, 19);
        const filename = `telemetry_${sportType}_${dateStr}.csv`;
        const success = downloadCSVFile(csv, filename);
        if (success) {
            setDownloadedCSV(true);
            setTimeout(() => setDownloadedCSV(false), 3000);
        }
    };

    const handleCopyCSV = async () => {
        const csv = getFullCSV();
        const success = await copyCSVToClipboard(csv);
        if (success) {
            setCopiedCSV(true);
            setTimeout(() => setCopiedCSV(false), 3500);
        }
    };

    const handleCopyDiagnostics = async () => {
        let reportText = '';
        if (telemetryReport) {
            reportText = formatReportAsMarkdown(telemetryReport);
        } else {
            const rawPts = routeData.length;
            const effectiveHz = movingSecs > 0 ? (rawPts / movingSecs).toFixed(2) : 0;
            reportText = `### 🚀 ENDURANCE DIAGNOSTIC REPORT (Fallback)
* **Sport**: ${sportType.toUpperCase()}
* **Distance**: ${distanceVal.toFixed(2)} km | **Moving Time**: ${movingSecs}s | **Elapsed**: ${elapsedSecs}s
* **Total Route Points**: ${rawPts}
* **Effective Frequency**: ${effectiveHz} Hz
* **Avg Pace**: ${formattedPace(paceVal)} /km
* **Avg Speed**: ${speedVal.toFixed(1)} km/h
* **Elevation Gain**: +${elevationGain}m
* **Splits Count**: ${splitsList.length}
`;
        }

        const success = await copyCSVToClipboard(reportText);
        if (success) {
            setCopiedReport(true);
            setTimeout(() => setCopiedReport(false), 3500);
        }
    };

    // Chart data for pace/speed progression
    const chartData = useMemo(() => {
        if (!splitsList || splitsList.length === 0) return [];
        return splitsList.map((s, idx) => ({
            km: s.km || (idx + 1),
            value: isCycling ? Number((s.speed || (s.pace > 0 ? 60 / s.pace : 0)).toFixed(1)) : Number(s.pace.toFixed(2)),
            display: isCycling
                ? `${(s.speed || (s.pace > 0 ? 60 / s.pace : 0)).toFixed(1)} km/h`
                : `${formattedPace(s.pace)}/km`,
            elevGain: s.elevGain ?? (s.elevDiff > 0 ? s.elevDiff : 0)
        }));
    }, [splitsList, isCycling]);

    // Continuous elevation profile from route coordinates
    const elevationChartData = useMemo(() => {
        if (!routeData || routeData.length < 5) return [];
        const validPts = routeData.filter(
            p => typeof p.elevation === 'number' || (typeof p.altitude === 'number' && p.altitude > 0)
        );
        if (validPts.length < 3) return [];

        const step = Math.max(1, Math.floor(validPts.length / 50));
        const pts = [];
        for (let i = 0; i < validPts.length; i += step) {
            const p = validPts[i];
            const elev = typeof p.elevation === 'number' ? p.elevation : p.altitude;
            pts.push({
                dist: Number((p.dist || 0).toFixed(2)),
                elevation: Math.round(elev)
            });
        }
        const lastP = validPts[validPts.length - 1];
        if (pts.length > 0 && pts[pts.length - 1].dist !== Number((lastP.dist || 0).toFixed(2))) {
            const lastElev = typeof lastP.elevation === 'number' ? lastP.elevation : lastP.altitude;
            pts.push({
                dist: Number((lastP.dist || 0).toFixed(2)),
                elevation: Math.round(lastElev)
            });
        }
        return pts;
    }, [routeData]);

    return (
        <div className="fixed inset-0 z-[60] bg-slate-950 flex flex-col pt-12 safe-area-top animate-slide-up overflow-y-auto">
            {/* Header */}
            <header className="px-6 flex justify-between items-center mb-6">
                <div>
                    <div className="flex items-center gap-2">
                        <span className="p-1.5 rounded-lg bg-blue-500/20 text-blue-400 border border-blue-500/30">
                            {isCycling ? <Icons.Cycle size={16} /> : isHike ? <Icons.Mountain size={16} /> : <Icons.Run size={16} />}
                        </span>
                        <h2 className="text-xl font-bold text-white tracking-tight">{exerciseName}</h2>
                    </div>
                    <p className="text-xs text-slate-400 mt-1">Activity Completed • Biomechanical GPS Engine</p>
                </div>
                <button
                    onClick={onClose}
                    className="p-2.5 rounded-full bg-slate-900 border border-slate-800 text-slate-400 hover:text-white transition-colors"
                >
                    <Icons.X size={18} />
                </button>
            </header>

            <div className="px-6 space-y-6 pb-14">
                {/* Interactive Route Map */}
                <RouteMap route={routeData} targetRoute={followedRoute} />

                {/* 🏆 Followed Route & CR/PR Achievement Banner */}
                {followedRoute && (
                    <div className={`p-4 rounded-2xl border shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 animate-fade-in ${
                        isNewCR
                            ? 'bg-gradient-to-r from-yellow-950/60 via-amber-950/40 to-slate-900 border-yellow-500/60 shadow-yellow-500/10'
                            : isNewPR
                            ? 'bg-gradient-to-r from-emerald-950/60 via-slate-900 to-slate-900 border-emerald-500/60 shadow-emerald-500/10'
                            : 'bg-gradient-to-r from-purple-950/60 via-slate-900 to-slate-900 border-purple-500/40 shadow-purple-500/10'
                    }`}>
                        <div className="flex items-center gap-3">
                            <div className={`p-3 rounded-2xl border shadow-inner ${
                                isNewCR
                                    ? 'bg-yellow-500/20 text-yellow-400 border-yellow-500/40 animate-pulse'
                                    : isNewPR
                                    ? 'bg-emerald-500/20 text-emerald-400 border-emerald-500/40'
                                    : 'bg-purple-500/20 text-purple-400 border-purple-500/40'
                            }`}>
                                {isNewCR ? (
                                    <Icons.Trophy size={22} className="text-yellow-400 fill-current" />
                                ) : isNewPR ? (
                                    <Icons.Star size={22} className="text-emerald-400 fill-current" />
                                ) : (
                                    <Icons.Route size={22} className="text-purple-400" />
                                )}
                            </div>
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-sm font-extrabold text-white">
                                        {isNewCR
                                            ? '🥇 NEW COURSE RECORD (CR)!'
                                            : isNewPR
                                            ? '⭐ PERSONAL RECORD (PR)!'
                                            : routeCompleted
                                            ? '🏁 ROUTE COMPLETED'
                                            : '📍 COMMUNITY ROUTE'}
                                    </span>
                                    {effortRank && (
                                        <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 border border-slate-700">
                                            Rank #{effortRank}
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-300 mt-0.5 font-medium">
                                    {followedRoute.name} {followedRoute.city ? `(${followedRoute.city})` : ''}
                                </p>
                                <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-2 font-mono">
                                    <span>{(followedRoute.distance_meters / 1000).toFixed(1)} km</span>
                                    <span>•</span>
                                    <span>+{followedRoute.elevation_gain_meters || 0}m climb</span>
                                    {routeCompleted && (
                                        <>
                                            <span>•</span>
                                            <span className="text-emerald-400 font-sans font-semibold">Gates Cleared</span>
                                        </>
                                    )}
                                </div>
                            </div>
                        </div>

                        <button
                            onClick={() => handleOpenLeaderboard(followedRoute)}
                            className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20 active:scale-95 transition-all shrink-0"
                        >
                            <Icons.Trophy size={14} className="fill-current text-slate-950" />
                            <span>Leaderboard</span>
                        </button>
                    </div>
                )}

                {/* ⭐ Save as Community Route Action Banner (for Custom Non-Followed Runs or Newly Saved) */}
                {(!followedRoute && routeData && routeData.length >= 2) && (
                    <div className="bg-gradient-to-r from-amber-950/40 via-slate-900 to-indigo-950/30 border border-amber-500/30 rounded-2xl p-4 shadow-xl flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3.5 animate-fade-in overflow-hidden w-full">
                        <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                            <div className="p-2.5 rounded-xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-inner shrink-0 mt-0.5 sm:mt-0">
                                <Icons.Star size={20} className={routeSavedSuccess ? "fill-current text-amber-400" : "text-amber-400"} />
                            </div>
                            <div className="min-w-0 flex-1">
                                <div className="text-sm font-bold text-white flex items-center gap-2 flex-wrap">
                                    <span>Community Custom Route</span>
                                    {routeSavedSuccess ? (
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-semibold font-mono">
                                            ✓ Saved
                                        </span>
                                    ) : (
                                        <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-semibold font-mono">
                                            ~1.5 KB
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-400 mt-1 break-words line-clamp-2 sm:line-clamp-none">
                                    {routeSavedSuccess
                                        ? `Saved as "${routeSavedSuccess.name}" • Ready for Ghost Navigation`
                                        : 'Hide the start and finish before sharing a route'}
                                </p>
                            </div>
                        </div>
                        {routeSavedSuccess ? (
                            <button
                                onClick={() => handleOpenLeaderboard(routeSavedSuccess)}
                                className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95 shrink-0 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black shadow-amber-500/20"
                            >
                                <Icons.Trophy size={14} className="fill-current text-slate-950" />
                                <span>Leaderboard</span>
                            </button>
                        ) : (
                            <button
                                onClick={handleOpenSaveRouteModal}
                                className="w-full sm:w-auto px-4 py-2.5 rounded-xl text-xs font-bold uppercase tracking-wider flex items-center justify-center gap-1.5 transition-all shadow-md active:scale-95 shrink-0 bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 font-black shadow-amber-500/20"
                            >
                                <Icons.Star size={14} className="text-slate-950 fill-current" />
                                <span>⭐ Save as Route</span>
                            </button>
                        )}
                    </div>
                )}

                {/* Hero Stat Matrix */}
                <div className="grid grid-cols-2 gap-3">
                    {/* Distance Card */}
                    <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800/80 shadow-lg relative overflow-hidden">
                        <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-1 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                            Distance
                        </div>
                        <div className="text-3xl font-extrabold text-white tracking-tight">
                            {distanceVal.toFixed(2)}
                            <span className="text-sm font-semibold text-blue-400 ml-1">km</span>
                        </div>
                    </div>

                    {/* Primary Speed/Pace Card */}
                    <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800/80 shadow-lg relative overflow-hidden">
                        <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-1 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                            {isCycling ? 'Avg Speed' : 'Avg Pace'}
                        </div>
                        <div className="text-3xl font-extrabold text-emerald-400 tracking-tight">
                            {isCycling ? speedVal.toFixed(1) : formattedPace(paceVal)}
                            <span className="text-xs font-semibold text-slate-400 ml-1">
                                {isCycling ? 'km/h' : '/km'}
                            </span>
                        </div>
                    </div>

                    {/* Elevation Gain Card */}
                    <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800/80 shadow-lg">
                        <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-1 flex items-center gap-1.5">
                            <Icons.Mountain size={13} className="text-amber-400" />
                            Elevation Gain
                        </div>
                        <div className="text-3xl font-extrabold text-amber-300 tracking-tight">
                            +{elevationGain}
                            <span className="text-sm font-semibold text-slate-400 ml-1">m</span>
                        </div>
                    </div>

                    {/* GAP or Max Speed Card */}
                    <div className="bg-slate-900/60 p-4 rounded-2xl border border-slate-800/80 shadow-lg">
                        <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider mb-1 flex items-center gap-1.5">
                            <span className="w-1.5 h-1.5 rounded-full bg-indigo-400"></span>
                            {isCycling ? 'Elapsed Time' : 'Avg GAP'}
                        </div>
                        <div className="text-3xl font-extrabold text-indigo-300 tracking-tight">
                            {isCycling ? (
                                <span className="text-xl font-bold font-mono text-slate-300">{formatTime(elapsedSecs)}</span>
                            ) : avgGap > 0 ? (
                                <>
                                    {formattedPace(avgGap)}
                                    <span className="text-xs font-semibold text-slate-400 ml-1">/km</span>
                                </>
                            ) : (
                                <>
                                    {formattedPace(paceVal)}
                                    <span className="text-xs font-semibold text-slate-400 ml-1">/km</span>
                                </>
                            )}
                        </div>
                    </div>

                    {/* Time Breakdown Card (Moving Time vs Total Time) */}
                    <div className="col-span-2 bg-slate-900/80 p-4 rounded-2xl border border-slate-800/90 flex items-center justify-between shadow-inner">
                        <div>
                            <div className="text-[11px] text-slate-400 font-semibold uppercase tracking-wider">Moving Time</div>
                            <div className="text-2xl font-bold font-mono text-white mt-0.5">{formatTime(movingSecs)}</div>
                        </div>
                        {pauseSecs > 10 && (
                            <div className="text-right pl-4 border-l border-slate-800">
                                <div className="text-[10px] text-amber-400/90 font-medium">Auto-Paused</div>
                                <div className="text-sm font-mono text-slate-300 font-semibold mt-0.5">{formatTime(pauseSecs)}</div>
                                <div className="text-[10px] text-slate-500">Total: {formatTime(elapsedSecs)}</div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Performance Trend Chart */}
                {chartData.length > 1 && (
                    <div className="bg-slate-900/40 p-4 rounded-2xl border border-slate-800">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider">
                                {isCycling ? 'Speed Progression' : 'Pace Breakdown'}
                            </h3>
                            <span className="text-[10px] font-mono text-slate-400">
                                {isCycling ? 'km/h per split' : 'min/km per split'}
                            </span>
                        </div>
                        <div className="h-44 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorMetric" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor={isCycling ? "#10b981" : "#3b82f6"} stopOpacity={0.4} />
                                            <stop offset="95%" stopColor={isCycling ? "#10b981" : "#3b82f6"} stopOpacity={0.0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                    <XAxis
                                        dataKey="km"
                                        stroke="#475569"
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fontSize: 10, fill: '#64748b' }}
                                        tickFormatter={(val) => `${val}k`}
                                    />
                                    <YAxis
                                        hide
                                        reversed={!isCycling}
                                        domain={['dataMin - 0.5', 'dataMax + 0.5']}
                                    />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#090d16', borderColor: '#1e293b', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}
                                        itemStyle={{ color: isCycling ? '#34d399' : '#60a5fa', fontWeight: 'bold' }}
                                        labelStyle={{ color: '#94a3b8', fontSize: '11px', marginBottom: '2px' }}
                                        formatter={(val, name, item) => [item.payload.display, isCycling ? 'Speed' : 'Pace']}
                                        labelFormatter={(label) => `Split ${label} km`}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="value"
                                        stroke={isCycling ? "#10b981" : "#3b82f6"}
                                        strokeWidth={3}
                                        fillOpacity={1}
                                        fill="url(#colorMetric)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                )}

                {/* Elevation Profile Chart */}
                {elevationChartData.length > 2 && (
                    <div className="bg-slate-900/40 p-4 rounded-2xl border border-slate-800">
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider flex items-center gap-1.5">
                                <Icons.Mountain size={14} className="text-amber-400" />
                                Elevation Profile
                            </h3>
                            <span className="text-[10px] font-mono text-amber-400 font-semibold">
                                +{elevationGain}m Gain
                            </span>
                        </div>
                        <div className="h-36 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={elevationChartData} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorElevProfile" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.4} />
                                            <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.0} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                    <XAxis
                                        dataKey="dist"
                                        stroke="#475569"
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fontSize: 10, fill: '#64748b' }}
                                        tickFormatter={(val) => `${val}k`}
                                    />
                                    <YAxis
                                        stroke="#475569"
                                        tickLine={false}
                                        axisLine={false}
                                        tick={{ fontSize: 9, fill: '#64748b' }}
                                        domain={['dataMin - 2', 'dataMax + 2']}
                                        unit="m"
                                    />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: '#090d16', borderColor: '#1e293b', borderRadius: '12px', boxShadow: '0 10px 25px rgba(0,0,0,0.5)' }}
                                        itemStyle={{ color: '#fbbf24', fontWeight: 'bold' }}
                                        labelStyle={{ color: '#94a3b8', fontSize: '11px', marginBottom: '2px' }}
                                        formatter={(val) => [`${val} m`, 'Elevation']}
                                        labelFormatter={(label) => `Distance ${label} km`}
                                    />
                                    <Area
                                        type="monotone"
                                        dataKey="elevation"
                                        stroke="#f59e0b"
                                        strokeWidth={2.5}
                                        fillOpacity={1}
                                        fill="url(#colorElevProfile)"
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                )}

                {/* Splits Table */}
                {splitsList && splitsList.length > 0 && (
                    <div className="space-y-3">
                        <div className="flex items-center justify-between px-1">
                            <h3 className="text-slate-300 text-xs font-bold uppercase tracking-wider">Kilometer Splits</h3>
                            <span className="text-[10px] text-slate-500 uppercase font-mono">{splitsList.length} Splits</span>
                        </div>
                        <div className="bg-slate-900/70 rounded-2xl overflow-hidden border border-slate-800 divide-y divide-slate-800/80">
                            {splitsList.map((split, i) => {
                                const splitDist = split.km || (i + 1);
                                const splitPace = split.pace || 0;
                                const splitSpeed = split.speed || (splitPace > 0 ? 60 / splitPace : 0);
                                const elevGain = split.elevGain ?? (split.elevDiff > 0 ? split.elevDiff : 0);

                                return (
                                    <div
                                        key={i}
                                        className="flex justify-between items-center px-4 py-3.5 hover:bg-slate-800/40 transition-colors"
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className="w-7 h-7 rounded-lg bg-slate-800 border border-slate-700/60 text-slate-300 flex items-center justify-center text-xs font-mono font-bold shadow-sm">
                                                {splitDist}
                                            </div>
                                            <div>
                                                <span className="text-sm font-semibold text-slate-200">
                                                    Split {splitDist}k
                                                </span>
                                                <div className="text-[11px] text-slate-500 font-mono">
                                                    {formatTime(split.duration)}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-4">
                                            <div className="text-right">
                                                <div className={`text-xs font-mono font-medium ${elevGain > 0 ? 'text-amber-400' : 'text-slate-400'}`}>
                                                    +{elevGain}m
                                                </div>
                                                <div className="text-[9px] text-slate-500 uppercase tracking-tight">
                                                    gain
                                                </div>
                                            </div>
                                            <div className="text-right min-w-[60px]">
                                                <div className="font-mono font-bold text-sm text-emerald-400">
                                                    {isCycling ? `${splitSpeed.toFixed(1)} km/h` : formattedPace(splitPace)}
                                                </div>
                                                <div className="text-[10px] text-slate-500 uppercase tracking-tight">
                                                    {isCycling ? 'speed' : 'pace'}
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {/* 🛠️ Dev Diagnostic Flight Report Panel */}
                <div className="bg-slate-900/90 border border-cyan-500/40 rounded-2xl p-4 shadow-xl space-y-3 mt-2">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <span className="w-2.5 h-2.5 rounded-full bg-cyan-400 animate-pulse"></span>
                            <span className="text-xs font-bold text-slate-100 uppercase tracking-wider font-mono">
                                🛠️ Dev Flight Telemetry
                            </span>
                        </div>
                        <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-950/80 border border-cyan-800/60 text-cyan-300 font-semibold">
                            {telemetryReport ? `${telemetryReport.gpsPerformance.effectiveFrequencyHz} Hz Native` : `${routeData.length} pts`}
                        </span>
                    </div>

                    {/* Quick Metric Pills */}
                    <div className="grid grid-cols-4 gap-2 text-center font-mono">
                        <div className="bg-slate-950/80 p-2 rounded-xl border border-slate-800">
                            <div className="text-xs font-bold text-cyan-400">
                                {telemetryReport ? `${telemetryReport.gpsPerformance.effectiveFrequencyHz}Hz` : `${movingSecs > 0 ? (routeData.length / movingSecs).toFixed(1) : 0}Hz`}
                            </div>
                            <div className="text-[8px] text-slate-500 uppercase tracking-tight">Rate</div>
                        </div>
                        <div className="bg-slate-950/80 p-2 rounded-xl border border-slate-800">
                            <div className="text-xs font-bold text-white">
                                {telemetryReport ? `${telemetryReport.gpsPerformance.rawFixesReceived}` : `${routeData.length}`}
                            </div>
                            <div className="text-[8px] text-slate-500 uppercase tracking-tight">Fixes</div>
                        </div>
                        <div className="bg-slate-950/80 p-2 rounded-xl border border-slate-800">
                            <div className={`text-xs font-bold ${telemetryReport?.gpsPerformance?.maxGapSec > 5 ? 'text-amber-400' : 'text-emerald-400'}`}>
                                {telemetryReport ? `${telemetryReport.gpsPerformance.maxGapSec}s` : '<2s'}
                            </div>
                            <div className="text-[8px] text-slate-500 uppercase tracking-tight">Max Gap</div>
                        </div>
                        <div className="bg-slate-950/80 p-2 rounded-xl border border-slate-800">
                            <div className="text-xs font-bold text-emerald-400">
                                {telemetryReport ? `${telemetryReport.backgroundPersistence.fixesWhileScreenOff}` : 'N/A'}
                            </div>
                            <div className="text-[8px] text-slate-500 uppercase tracking-tight">Pocket</div>
                        </div>
                    </div>

                    {/* Toggle breakdown details */}
                    {telemetryReport && (
                        <div>
                            <button
                                onClick={() => setShowDevDetails(prev => !prev)}
                                className="text-[11px] text-cyan-400/90 hover:text-cyan-300 font-mono flex items-center justify-between w-full py-1"
                            >
                                <span>{showDevDetails ? '▲ Hide Gap Breakdown' : '▼ View Gap & Pocket Breakdown'}</span>
                                <span className="text-slate-500 text-[10px]">
                                    {telemetryReport.backgroundPersistence.screenOffSec}s screen off
                                </span>
                            </button>

                            {showDevDetails && (
                                <div className="mt-2 p-2.5 rounded-xl bg-slate-950/90 border border-slate-800 text-[10px] font-mono text-slate-300 space-y-1.5 animate-fade-in">
                                    <div className="flex justify-between border-b border-slate-800/80 pb-1">
                                        <span className="text-slate-400">Gap Distribution (Intervals):</span>
                                    </div>
                                    <div className="grid grid-cols-2 gap-1 text-[9px] pl-1">
                                        <div>&le; 2.0s (1Hz cadence): <span className="text-emerald-400 font-bold">{telemetryReport.gpsPerformance.gapDistribution.under2s}</span></div>
                                        <div>2 - 5s (Mild jitter): <span className="text-slate-300 font-bold">{telemetryReport.gpsPerformance.gapDistribution.from2to5s}</span></div>
                                        <div>5 - 10s (Degraded): <span className="text-amber-400 font-bold">{telemetryReport.gpsPerformance.gapDistribution.from5to10s}</span></div>
                                        <div>&gt; 10s (Doze freeze): <span className="text-red-400 font-bold">{telemetryReport.gpsPerformance.gapDistribution.over10s}</span></div>
                                    </div>

                                    <div className="flex justify-between border-b border-slate-800/80 pt-1.5 pb-1">
                                        <span className="text-slate-400">Pocket & Background Doze:</span>
                                    </div>
                                    <div className="text-[9px] pl-1 space-y-0.5">
                                        <div>Screen-Off Time: <span className="text-white">{telemetryReport.backgroundPersistence.screenOffSec}s</span> ({telemetryReport.backgroundPersistence.visibilityTransitionsCount} transitions)</div>
                                        <div>In-Pocket Health: <span className="text-cyan-300 font-semibold">{telemetryReport.backgroundPersistence.screenOffHealth}</span></div>
                                        <div>Rejections: <span className="text-slate-400">{telemetryReport.gpsPerformance.rejectedAccuracy} bad accuracy | {telemetryReport.gpsPerformance.rejectedTeleport} teleport</span></div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* CSV & Telemetry Diagnostic Export Actions */}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                        <button
                            onClick={handleDownloadCSV}
                            className={`py-2.5 px-3 rounded-xl text-xs font-bold uppercase tracking-wider font-mono flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] border ${
                                downloadedCSV
                                    ? 'bg-emerald-600/30 border-emerald-500/60 text-emerald-300'
                                    : 'bg-emerald-950/70 hover:bg-emerald-900/70 border-emerald-700/60 text-emerald-300 shadow-lg shadow-emerald-500/10'
                            }`}
                        >
                            <span>{downloadedCSV ? '✅ Downloaded!' : '📥 Download CSV'}</span>
                        </button>

                        <button
                            onClick={handleCopyCSV}
                            className={`py-2.5 px-3 rounded-xl text-xs font-bold uppercase tracking-wider font-mono flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] border ${
                                copiedCSV
                                    ? 'bg-cyan-600/30 border-cyan-500/60 text-cyan-300'
                                    : 'bg-cyan-950/70 hover:bg-cyan-900/70 border-cyan-700/60 text-cyan-300 shadow-lg shadow-cyan-500/10'
                            }`}
                        >
                            <span>{copiedCSV ? '✅ Copied CSV!' : '📋 Copy CSV'}</span>
                        </button>
                    </div>

                    <button
                        onClick={handleCopyDiagnostics}
                        className={`w-full py-2 rounded-xl text-[11px] font-bold uppercase tracking-wider font-mono flex items-center justify-center gap-2 transition-all active:scale-[0.98] border ${
                            copiedReport
                                ? 'bg-slate-800 border-slate-700 text-slate-200 shadow-lg'
                                : 'bg-slate-950/80 hover:bg-slate-900 border-slate-800 text-slate-400'
                        }`}
                    >
                        <span>{copiedReport ? '✅ Copied Summary!' : '📋 Copy Markdown Flight Summary'}</span>
                    </button>

                    {copiedCSV && (
                        <div className="text-center text-[10px] text-cyan-400 font-mono animate-fade-in">
                            Full coordinate CSV copied to clipboard! Paste directly into chat or Excel.
                        </div>
                    )}
                    {downloadedCSV && (
                        <div className="text-center text-[10px] text-emerald-400 font-mono animate-fade-in">
                            CSV file downloaded to device with all coordinates & telemetry metadata.
                        </div>
                    )}
                    {copiedReport && (
                        <div className="text-center text-[10px] text-emerald-400 font-mono animate-fade-in">
                            Flight summary copied to clipboard! Paste directly into chat.
                        </div>
                    )}
                </div>

                {/* Bottom Actions: Save as Route + Leaderboard + Close Summary */}
                <div className="space-y-2.5 pt-2">
                    {routeData && routeData.length >= 2 && !routeSavedSuccess && !followedRoute && (
                        <button
                            onClick={handleOpenSaveRouteModal}
                            className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 py-3.5 rounded-2xl font-black uppercase tracking-wider text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
                        >
                            <Icons.Star size={16} className="fill-current text-slate-950" />
                            <span>⭐ Save as Route (~1.5 KB Polyline)</span>
                        </button>
                    )}

                    {(followedRoute || routeSavedSuccess) && (
                        <button
                            onClick={() => handleOpenLeaderboard(followedRoute || routeSavedSuccess)}
                            className="w-full bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 py-3.5 rounded-2xl font-black uppercase tracking-wider text-sm shadow-lg shadow-amber-500/20 flex items-center justify-center gap-2 active:scale-[0.99] transition-all"
                        >
                            <Icons.Trophy size={16} className="fill-current text-slate-950" />
                            <span>🏆 View Community Leaderboard</span>
                        </button>
                    )}

                    <button
                        onClick={onClose}
                        className="w-full bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white py-3.5 rounded-2xl font-bold uppercase tracking-wider text-sm shadow-lg shadow-blue-500/20 active:scale-[0.99] transition-all"
                    >
                        Close Summary
                    </button>
                </div>
            </div>

            {/* ⭐ Save as Community Route Modal */}
            {showSaveRouteModal && (
                <div className="fixed inset-0 z-[9999] bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4 animate-fade-in">
                    <div className="max-w-md w-full max-h-[90vh] bg-slate-900 border border-slate-800 rounded-3xl p-5 sm:p-6 shadow-2xl flex flex-col space-y-4 animate-scale-in overflow-hidden">
                        {/* Modal Header */}
                        <div className="flex items-start justify-between shrink-0">
                            <div className="flex items-center gap-3">
                                <div className="p-3 rounded-2xl bg-amber-500/20 text-amber-400 border border-amber-500/30 shadow-lg shadow-amber-500/10">
                                    <Icons.Star size={24} className="fill-current text-amber-400" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-white tracking-tight">Save as Community Route</h3>
                                    <p className="text-xs text-slate-400 mt-0.5">Compress GPS track for Ghost Pacing & PRs</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowSaveRouteModal(false)}
                                className="p-2 rounded-full bg-slate-800/80 text-slate-400 hover:text-white transition-colors"
                            >
                                <Icons.X size={16} />
                            </button>
                        </div>

                        {/* Scrollable Form Body so Map & Keyboard never cover inputs */}
                        <div className="flex-1 overflow-y-auto space-y-4 pr-1 min-h-0">
                            <p className="text-xs text-slate-300">
                                We remove 200–400 m around each endpoint before compressing the GPS track.
                                The shared route may be shorter than your run. Routes that cannot be trimmed safely are rejected.
                            </p>

                            {/* Inputs */}
                            <div className="space-y-3.5">
                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5">
                                        Route Name
                                    </label>
                                    <input
                                        type="text"
                                        value={routeName}
                                        onChange={(e) => setRouteName(e.target.value)}
                                        placeholder="e.g. Hamburg Alster 5.2k Loop"
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-amber-500/60 transition-colors"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-semibold text-slate-300 uppercase tracking-wider mb-1.5 flex items-center justify-between">
                                        <span>City / Region</span>
                                        {detectedZone && (
                                            <span className="text-[10px] text-cyan-400 font-mono font-normal">
                                                Auto-detected: {detectedZone.name}
                                            </span>
                                        )}
                                    </label>
                                    <input
                                        type="text"
                                        value={routeCity}
                                        onChange={(e) => setRouteCity(e.target.value)}
                                        placeholder="e.g. Hamburg, Tokyo, Munich, Varna"
                                        className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3.5 py-2.5 text-sm text-white placeholder-slate-600 focus:outline-none focus:border-amber-500/60 transition-colors"
                                    />

                                    {/* Quick City Chips */}
                                    <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                                        {['Tokyo', 'Hamburg', 'Munich', 'Varna'].map(city => (
                                            <button
                                                key={city}
                                                type="button"
                                                onClick={() => setRouteCity(city)}
                                                className={`text-[10px] px-2.5 py-1 rounded-lg border transition-all ${
                                                    routeCity === city
                                                        ? 'bg-amber-500/20 text-amber-300 border-amber-500/50 font-semibold'
                                                        : 'bg-slate-950/60 text-slate-400 border-slate-800 hover:text-slate-200'
                                                }`}
                                            >
                                                {city}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>

                            {saveRouteError && (
                                <div className="p-3 rounded-xl bg-red-950/50 border border-red-500/40 text-red-300 text-xs flex items-center gap-2">
                                    <Icons.Alert size={14} className="text-red-400 shrink-0" />
                                    <span>{saveRouteError}</span>
                                </div>
                            )}
                        </div>

                        {/* Pinned Bottom Actions */}
                        <div className="flex items-center gap-2.5 pt-2 border-t border-slate-800/80 shrink-0">
                            <button
                                type="button"
                                onClick={() => setShowSaveRouteModal(false)}
                                disabled={isSavingRoute}
                                className="flex-1 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold uppercase tracking-wider transition-colors"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleSaveRoute}
                                disabled={isSavingRoute}
                                className="flex-1 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-yellow-500 hover:from-amber-400 hover:to-yellow-400 text-slate-950 text-xs font-black uppercase tracking-wider shadow-lg shadow-amber-500/20 flex items-center justify-center gap-1.5 transition-all active:scale-[0.98] disabled:opacity-50"
                            >
                                {isSavingRoute ? (
                                    <>
                                        <Icons.Spinner className="animate-spin text-slate-950" size={14} />
                                        <span>Publishing...</span>
                                    </>
                                ) : (
                                    <>
                                        <Icons.Star size={14} className="fill-current text-slate-950" />
                                        <span>Publish Route</span>
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 🏆 Community Route Leaderboard Modal */}
            {showLeaderboardModal && (
                <RouteLeaderboardModal
                    route={selectedLeaderboardRoute || followedRoute || routeSavedSuccess}
                    currentMovingSecs={movingSecs}
                    onClose={() => setShowLeaderboardModal(false)}
                />
            )}
        </div>
    );
}
