import React, { useEffect, useState, useMemo } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Circle, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { searchNearbyGyms } from '../../utils/supabase';
import { Icons } from '../Icons';

// Fix Leaflet's default icon path issues with bundlers
import icon from 'leaflet/dist/images/marker-icon.png';
import iconShadow from 'leaflet/dist/images/marker-shadow.png';

let DefaultIcon = L.icon({
    iconUrl: icon,
    shadowUrl: iconShadow,
    iconSize: [25, 41],
    iconAnchor: [12, 41]
});

L.Marker.prototype.options.icon = DefaultIcon;

// Custom animated icon for active search center
const searchCenterIcon = L.divIcon({
    className: 'custom-center-marker-icon',
    html: `
        <div class="relative flex items-center justify-center w-8 h-8">
            <div class="absolute w-8 h-8 bg-blue-500/30 rounded-full animate-ping"></div>
            <div class="absolute w-6 h-6 bg-blue-500/40 rounded-full"></div>
            <div class="relative w-4 h-4 bg-blue-500 border-2 border-white rounded-full shadow-lg shadow-blue-500/50 flex items-center justify-center">
                <div class="w-1.5 h-1.5 bg-white rounded-full"></div>
            </div>
        </div>
    `,
    iconSize: [32, 32],
    iconAnchor: [16, 16],
    popupAnchor: [0, -16]
});

// Subtle marker for user original GPS position when map is panned away
const userHomeIcon = L.divIcon({
    className: 'custom-center-marker-icon',
    html: `
        <div class="relative flex items-center justify-center w-6 h-6 opacity-80">
            <div class="w-3.5 h-3.5 bg-indigo-500 border-2 border-white rounded-full shadow-md"></div>
        </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
    popupAnchor: [0, -12]
});

// MapEvents tracks center & zoom changes on pan/zoom
function MapEvents({ onCenterChanged, setMapInstance }) {
    const map = useMapEvents({
        moveend: () => {
            const center = map.getCenter();
            onCenterChanged(center.lat, center.lng);
        },
        zoomend: () => {
            const center = map.getCenter();
            onCenterChanged(center.lat, center.lng);
        }
    });

    useEffect(() => {
        if (setMapInstance) setMapInstance(map);
        const timer = setTimeout(() => {
            map.invalidateSize();
        }, 250);
        return () => clearTimeout(timer);
    }, [map, setMapInstance]);

    return null;
}

export function GymMap({ initialLat, initialLon, onSelectGym }) {
    const [gyms, setGyms] = useState([]);
    const [loading, setLoading] = useState(false);
    const [mapInstance, setMapInstance] = useState(null);

    // Scanned Center & Radius: where the active search was executed
    const [scannedCenter, setScannedCenter] = useState({ lat: initialLat, lon: initialLon });
    const [scannedRadius, setScannedRadius] = useState(4000);

    // Live viewport center: updates as user pans or zooms
    const [currentCenter, setCurrentCenter] = useState({ lat: initialLat, lon: initialLon });
    const [hasMoved, setHasMoved] = useState(false);
    const [errorMessage, setErrorMessage] = useState(null);

    const fetchGyms = async (lat, lon, radius = 4000) => {
        if (loading) return;
        setLoading(true);
        setErrorMessage(null);
        try {
            const results = await searchNearbyGyms(lat, lon, radius);

            // Merge new results avoiding duplicates
            setGyms(prev => {
                const combined = [...prev, ...results];
                const unique = Array.from(new Set(combined.map(g => g.id)))
                                   .map(id => combined.find(g => g.id === id));
                return unique;
            });
            setHasMoved(false);
        } catch (err) {
            console.warn("GymMap search error:", err);
            setErrorMessage("Overpass server busy. Please wait a few seconds and tap Rescan.");
        }
        setLoading(false);
    };

    // Initial search once on mount using user location
    useEffect(() => {
        if (initialLat && initialLon) {
            fetchGyms(initialLat, initialLon, 4000);
        }
    }, [initialLat, initialLon]);

    const handleCenterChanged = (lat, lng) => {
        setCurrentCenter({ lat, lon: lng });
        // Check if moved significantly (> 250m) from last scanned center
        const latDiff = Math.abs(lat - scannedCenter.lat);
        const lonDiff = Math.abs(lng - scannedCenter.lon);
        if (latDiff > 0.002 || lonDiff > 0.002) {
            setHasMoved(true);
        }
    };

    const handleManualRescan = () => {
        let targetCenter = currentCenter;
        let targetRadius = scannedRadius;

        if (mapInstance) {
            const center = mapInstance.getCenter();
            targetCenter = { lat: center.lat, lon: center.lng };
            const bounds = mapInstance.getBounds();
            const corner = bounds.getNorthEast();
            // Calculate distance from center to corner of visible viewport, clamped between 1km and 12km
            const calcRadius = Math.min(12000, Math.max(1000, Math.round(center.distanceTo(corner))));
            targetRadius = calcRadius;
        }

        setScannedCenter(targetCenter);
        setScannedRadius(targetRadius);
        fetchGyms(targetCenter.lat, targetCenter.lon, targetRadius);
    };

    const isInitialLocation = useMemo(() => {
        return Math.abs(scannedCenter.lat - initialLat) < 0.001 && Math.abs(scannedCenter.lon - initialLon) < 0.001;
    }, [scannedCenter, initialLat, initialLon]);

    if (!initialLat || !initialLon) return null;

    return (
        <div className="relative w-full h-[420px] rounded-xl overflow-hidden border border-white/10 shadow-2xl z-0">
            {/* Top Floating Control Bar */}
            <div className="absolute top-3 left-1/2 -translate-x-1/2 z-[1000] flex flex-col items-center gap-1.5 pointer-events-none">
                {/* Rescan Button */}
                <button
                    onClick={handleManualRescan}
                    disabled={loading}
                    className={`pointer-events-auto px-4 py-2 rounded-full font-bold text-xs uppercase tracking-wider flex items-center gap-2 shadow-xl backdrop-blur-md transition-all active:scale-95 ${
                        hasMoved
                            ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-500/40 border border-blue-400 animate-pulse'
                            : 'bg-slate-900/90 hover:bg-slate-800 text-slate-200 border border-white/20'
                    }`}
                >
                    {loading ? (
                        <>
                            <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                            <span>Scanning...</span>
                        </>
                    ) : (
                        <>
                            <Icons.Search size={13} className={hasMoved ? 'text-white' : 'text-blue-400'} />
                            <span>{hasMoved ? '🔍 Rescan This Area' : '🔄 Rescan Area'}</span>
                        </>
                    )}
                </button>

                {/* Gym count or Error badge */}
                {errorMessage ? (
                    <div className="bg-red-950/90 border border-red-500/40 text-red-300 text-[10px] font-semibold px-3 py-1 rounded-full shadow-lg pointer-events-auto">
                        {errorMessage}
                    </div>
                ) : gyms.length > 0 ? (
                    <div className="bg-slate-900/80 border border-white/10 text-slate-300 text-[10px] font-semibold px-3 py-0.5 rounded-full shadow">
                        📍 {gyms.length} {gyms.length === 1 ? 'gym' : 'gyms'} found • {(scannedRadius / 1000).toFixed(1)}km radius
                    </div>
                ) : null}
            </div>

            <MapContainer 
                center={[initialLat, initialLon]} 
                zoom={14} 
                style={{ height: '100%', width: '100%', backgroundColor: '#0f172a' }}
                zoomControl={true}
            >
                <TileLayer
                    url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
                    maxZoom={19}
                    maxNativeZoom={16}
                    attribution='Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
                />
                <MapEvents onCenterChanged={handleCenterChanged} setMapInstance={setMapInstance} />

                {/* Search Radius Circle */}
                <Circle 
                    center={[scannedCenter.lat, scannedCenter.lon]} 
                    radius={scannedRadius} 
                    pathOptions={{ 
                        color: '#3b82f6', 
                        fillColor: '#3b82f6', 
                        fillOpacity: 0.07, 
                        weight: 1.5, 
                        dashArray: '5, 8' 
                    }} 
                />

                {/* Active Search Center Marker */}
                <Marker position={[scannedCenter.lat, scannedCenter.lon]} icon={searchCenterIcon}>
                    <Popup className="gym-popup">
                        <div className="text-center p-1">
                            <div className="text-xs font-bold text-blue-400">
                                {isInitialLocation ? "📍 Your Location" : "🎯 Search Center"}
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                                Scan Radius: {(scannedRadius / 1000).toFixed(1)} km
                            </div>
                        </div>
                    </Popup>
                </Marker>

                {/* Original GPS Location Marker (if user moved map away) */}
                {!isInitialLocation && (
                    <Marker position={[initialLat, initialLon]} icon={userHomeIcon}>
                        <Popup className="gym-popup">
                            <div className="text-center p-1 text-xs font-bold text-indigo-300">
                                📍 Your GPS Location
                            </div>
                        </Popup>
                    </Marker>
                )}

                {/* Gym Markers */}
                {gyms.map(gym => (
                    <Marker key={gym.id} position={[gym.lat, gym.lon]}>
                        <Popup className="gym-popup">
                            <div className="text-center min-w-[150px]">
                                <h3 className="font-bold text-slate-800 text-sm mb-1">{gym.name}</h3>
                                <p className="text-[10px] text-slate-500 mb-3">{gym.distance}m away</p>
                                <button 
                                    onClick={() => onSelectGym(gym)}
                                    className="w-full bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold py-2 rounded-lg transition-colors"
                                >
                                    Join Clan
                                </button>
                            </div>
                        </Popup>
                    </Marker>
                ))}
            </MapContainer>
        </div>
    );
}
