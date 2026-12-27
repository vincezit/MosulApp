import { calculatePolylineDistanceMeters } from './routeCompression.js';
import { publicUrl } from './publicUrl.js';

/**
 * Elevation Service & Spatial Cache
 * Provides high-precision Digital Elevation Model (DEM) data via Open-Meteo Elevation API
 * with zero-cost, on-device IndexedDB caching and 30-day LRU pruning.
 */

/**
 * Authoritative Regional High-Resolution DEM Zones
 * Covers Tokyo, Hamburg, Munich, and Varna
 */
export const REGIONAL_ZONES = {
    tokyo: {
        id: 'tokyo',
        name: 'Tokyo',
        country: 'Japan',
        minLat: 35.50, maxLat: 35.85,
        minLon: 139.55, maxLon: 139.95,
        baseElevation: 40.0
    },
    hamburg: {
        id: 'hamburg',
        name: 'Hamburg',
        country: 'Germany',
        minLat: 53.35, maxLat: 53.75,
        minLon: 9.75, maxLon: 10.25,
        baseElevation: 12.0
    },
    munich: {
        id: 'munich',
        name: 'Munich',
        country: 'Germany',
        minLat: 48.00, maxLat: 48.30,
        minLon: 11.35, maxLon: 11.75,
        baseElevation: 520.0
    },
    varna: {
        id: 'varna',
        name: 'Varna',
        country: 'Bulgaria',
        minLat: 43.10, maxLat: 43.35,
        minLon: 27.75, maxLon: 28.05,
        baseElevation: 35.0
    }
};

export function detectRegionalZone(lat, lon) {
    if (typeof lat !== 'number' || typeof lon !== 'number' || isNaN(lat) || isNaN(lon)) return null;
    for (const zone of Object.values(REGIONAL_ZONES)) {
        if (lat >= zone.minLat && lat <= zone.maxLat && lon >= zone.minLon && lon <= zone.maxLon) {
            return zone;
        }
    }
    return null;
}

/**
 * 2D Bilinear Interpolation Grid for Regional DEM Maps
 */
export class CityDemGrid {
    constructor(data) {
        this.city = data.city;
        this.name = data.name;
        this.bounds = data.bounds;
        this.step = data.step;
        this.rows = data.rows;
        this.cols = data.cols;
        this.elevations = data.elevations;
    }

    contains(lat, lon) {
        return lat >= this.bounds.minLat && lat <= this.bounds.maxLat &&
               lon >= this.bounds.minLon && lon <= this.bounds.maxLon;
    }

    getElevation(lat, lon) {
        if (!this.contains(lat, lon)) return null;

        const rowExact = (lat - this.bounds.minLat) / this.step;
        const colExact = (lon - this.bounds.minLon) / this.step;

        const r0 = Math.min(this.rows - 1, Math.max(0, Math.floor(rowExact)));
        const r1 = Math.min(this.rows - 1, r0 + 1);
        const c0 = Math.min(this.cols - 1, Math.max(0, Math.floor(colExact)));
        const c1 = Math.min(this.cols - 1, c0 + 1);

        const fr = rowExact - r0;
        const fc = colExact - c0;

        const v00 = this.elevations[r0 * this.cols + c0] ?? 0;
        const v01 = this.elevations[r0 * this.cols + c1] ?? 0;
        const v10 = this.elevations[r1 * this.cols + c0] ?? 0;
        const v11 = this.elevations[r1 * this.cols + c1] ?? 0;

        const top = (1 - fc) * v00 + fc * v01;
        const bottom = (1 - fc) * v10 + fc * v11;
        const result = (1 - fr) * top + fr * bottom;

        return Math.round(result * 10) / 10;
    }
}

// In-memory cache for loaded city grids
const cityGridCache = new Map();

/**
 * Loads a city DEM grid from the local bundle
 * @param {string} cityId - 'tokyo' | 'hamburg' | 'munich' | 'varna'
 * @returns {Promise<CityDemGrid|null>}
 */
export async function loadCityDem(cityId) {
    if (!cityId || typeof cityId !== 'string') return null;
    const key = cityId.toLowerCase().trim();
    if (!Object.prototype.hasOwnProperty.call(REGIONAL_ZONES, key)) return null;
    if (cityGridCache.has(key)) return cityGridCache.get(key);

    // Try local bundled assets /dem/{city}.json
    try {
        const localRes = await fetch(publicUrl(`dem/${key}.json`));
        if (localRes.ok) {
            const data = await localRes.json();
            const grid = new CityDemGrid(data);
            cityGridCache.set(key, grid);
            return grid;
        }
    } catch {
        // A missing bundled grid must never trigger a network fallback.
    }
    return null;
}

const CACHE_DB_NAME = 'elevation_cache_db';
const CACHE_STORE_NAME = 'elevation_points';
const MAX_CACHE_ENTRIES = 50000; // ~5MB max storage
const EXPIRY_MS = 30 * 24 * 60 * 60 * 1000; // 30 days

// In-memory fallback for environments without IndexedDB (e.g. Node.js tests)
const memoryCache = new Map();

function getCoordKey(lat, lon) {
    return `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
}

let dbPromise = null;

function getDb() {
    if (typeof indexedDB === 'undefined') return Promise.resolve(null);
    if (!dbPromise) {
        dbPromise = new Promise((resolve) => {
            try {
                const req = indexedDB.open(CACHE_DB_NAME, 1);
                req.onupgradeneeded = (e) => {
                    const db = e.target.result;
                    if (!db.objectStoreNames.contains(CACHE_STORE_NAME)) {
                        const store = db.createObjectStore(CACHE_STORE_NAME, { keyPath: 'key' });
                        store.createIndex('timestamp', 'timestamp', { unique: false });
                    }
                };
                req.onsuccess = (e) => resolve(e.target.result);
                req.onerror = () => resolve(null);
            } catch (err) {
                resolve(null);
            }
        });
    }
    return dbPromise;
}

export class ElevationCache {
    static async get(lat, lon) {
        const key = getCoordKey(lat, lon);
        const db = await getDb();
        if (!db) {
            const item = memoryCache.get(key);
            if (item && Date.now() - item.timestamp < EXPIRY_MS) return item.elevation;
            return null;
        }

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(CACHE_STORE_NAME, 'readonly');
                const store = tx.objectStore(CACHE_STORE_NAME);
                const req = store.get(key);
                req.onsuccess = () => {
                    const res = req.result;
                    if (res && Date.now() - res.timestamp < EXPIRY_MS) {
                        resolve(res.elevation);
                    } else {
                        resolve(null);
                    }
                };
                req.onerror = () => resolve(null);
            } catch (e) {
                resolve(null);
            }
        });
    }

    static async setMany(entries) {
        // entries: [{ lat, lon, elevation }]
        const now = Date.now();
        const db = await getDb();

        if (!db) {
            entries.forEach(e => {
                memoryCache.set(getCoordKey(e.lat, e.lon), { elevation: e.elevation, timestamp: now });
            });
            this.pruneMemoryCache();
            return;
        }

        return new Promise((resolve) => {
            try {
                const tx = db.transaction(CACHE_STORE_NAME, 'readwrite');
                const store = tx.objectStore(CACHE_STORE_NAME);
                entries.forEach(e => {
                    store.put({
                        key: getCoordKey(e.lat, e.lon),
                        elevation: e.elevation,
                        timestamp: now
                    });
                });
                tx.oncomplete = () => {
                    this.pruneDb(db);
                    resolve(true);
                };
                tx.onerror = () => resolve(false);
            } catch (err) {
                resolve(false);
            }
        });
    }

    static async set(lat, lon, elevation) {
        return this.setMany([{ lat, lon, elevation }]);
    }

    static async put(lat, lon, elevation) {
        return this.set(lat, lon, elevation);
    }

    static pruneMemoryCache() {
        const now = Date.now();
        for (const [key, val] of memoryCache.entries()) {
            if (now - val.timestamp > EXPIRY_MS) {
                memoryCache.delete(key);
            }
        }
        if (memoryCache.size > MAX_CACHE_ENTRIES) {
            const excess = memoryCache.size - MAX_CACHE_ENTRIES;
            const iter = memoryCache.keys();
            for (let i = 0; i < excess; i++) {
                memoryCache.delete(iter.next().value);
            }
        }
    }

    static async pruneDb(db) {
        try {
            const tx = db.transaction(CACHE_STORE_NAME, 'readwrite');
            const store = tx.objectStore(CACHE_STORE_NAME);
            const cutoff = Date.now() - EXPIRY_MS;
            const index = store.index('timestamp');
            const range = IDBKeyRange.upperBound(cutoff);

            index.openCursor(range).onsuccess = (event) => {
                const cursor = event.target.result;
                if (cursor) {
                    cursor.delete();
                    cursor.continue();
                }
            };
        } catch (e) {
            // Non-critical background maintenance
        }
    }

    static clearMemory() {
        memoryCache.clear();
    }
}

/**
 * Fetch elevation for up to 100 coordinates from Open-Meteo in 1 call
 * @param {Array<{lat: number, lon: number}>} coords
 * @returns {Promise<Array<number|null>>}
 */
async function fetchElevationsBatch(coords) {
    if (!coords || coords.length === 0) return [];
    if (coords.length > 100) {
        coords = coords.slice(0, 100); // Strict enforcement of Open-Meteo batch limit
    }

    const lats = coords.map(c => Number(c.lat));
    const lons = coords.map(c => Number(c.lon));

    console.log(`%c[TERRAIN DEM API] 🌐 Dispatching batch fetch to Open-Meteo (${coords.length} coordinates)...`, 'color: #f59e0b; font-weight: bold');

    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timeoutId = controller ? setTimeout(() => controller.abort(), 8000) : null;
    try {
        const startTime = performance.now();
        const res = await fetch('https://api.open-meteo.com/v1/elevation', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ latitude: lats, longitude: lons }),
            ...(controller ? { signal: controller.signal } : {})
        });

        if (!res.ok) throw new Error(`Open-Meteo returned HTTP ${res.status}`);
        const data = await res.json();
        const duration = Math.round(performance.now() - startTime);

        if (data && Array.isArray(data.elevation)) {
            if (import.meta.env?.DEV) {
                console.log(`%c[TERRAIN DEM API] ✅ 200 OK (${duration}ms): Received ${data.elevation.length} DEM elevation points!`, 'color: #10b981; font-weight: bold');
            }
            return data.elevation.map(v => {
                const n = Number(v);
                return Number.isFinite(n) && n >= -500 && n <= 9000 ? n : null;
            });
        }
        return coords.map(() => null);
    } catch (err) {
        console.warn('%c[TERRAIN DEM API] ⚠️ Batch fetch failed (using fallback): ' + err.message, 'color: #ef4444');
        return coords.map(() => null);
    } finally {
        if (timeoutId) clearTimeout(timeoutId);
    }
}

/**
 * Builds a 10x10 anchor grid from the local cache.
 * Grid spacing is 0.001 deg (~100m), covering ~1km x 1km (100 points).
 */
export async function fetchAnchorGrid(centerLat, centerLon) {
    const step = 0.001; // ~100 meters

    const gridCoords = [];
    for (let i = -5; i < 5; i++) {
        for (let j = -5; j < 5; j++) {
            gridCoords.push({
                lat: Number((centerLat + i * step).toFixed(4)),
                lon: Number((centerLon + j * step).toFixed(4))
            });
        }
    }

    const results = await Promise.all(gridCoords.map(pt => ElevationCache.get(pt.lat, pt.lon)));
    const grid = new DemAnchorGrid(centerLat, centerLon, results);
    return grid;
}

export class DemAnchorGrid {
    constructor(centerLat, centerLon, results) {
        this.centerLat = centerLat;
        this.centerLon = centerLon;
        this.results = results;
        this.step = 0.001;
        this.minLat = centerLat - 5 * this.step;
        this.maxLat = centerLat + 4 * this.step;
        this.minLon = centerLon - 5 * this.step;
        this.maxLon = centerLon + 4 * this.step;
        this.bounds = {
            minLat: this.minLat,
            maxLat: this.maxLat,
            minLon: this.minLon,
            maxLon: this.maxLon
        };
    }

    getGridElevation(lat, lon) {
        if (lat < this.minLat || lat > this.maxLat || lon < this.minLon || lon > this.maxLon) return null;
        const normX = (lon - this.minLon) / (this.step * 9);
        const normY = (lat - this.minLat) / (this.step * 9);
        if (normX < 0 || normX > 1 || normY < 0 || normY > 1) return null;

        const col = Math.min(8, Math.floor(normX * 9));
        const row = Math.min(8, Math.floor(normY * 9));
        const fx = (normX * 9) - col;
        const fy = (normY * 9) - row;

        const idx00 = row * 10 + col;
        const idx10 = row * 10 + (col + 1);
        const idx01 = (row + 1) * 10 + col;
        const idx11 = (row + 1) * 10 + (col + 1);

        const v00 = this.results[idx00];
        const v10 = this.results[idx10];
        const v01 = this.results[idx01];
        const v11 = this.results[idx11];

        if (v00 === null || v10 === null || v01 === null || v11 === null) {
            return v00 ?? v10 ?? v01 ?? v11;
        }

        return (1 - fx) * (1 - fy) * v00 +
               fx * (1 - fy) * v10 +
               (1 - fx) * fy * v01 +
               fx * fy * v11;
    }
}

/**
 * Aligns track points with authoritative DEM terrain elevations.
 * Downsamples track points to ~100m intervals to fit in 1 single API call for missing segments.
 * 
 * @param {Array<{lat: number, lon: number, dist: number, altitude?: number}>} trackPoints
 * @returns {Promise<Array<{lat: number, lon: number, dist: number, elevation: number}>>}
 */
export async function alignTrackElevation(trackPoints, { onlineElevation = false } = {}) {
    if (!trackPoints || trackPoints.length === 0) return [];
    if (trackPoints.length === 1) {
        const alt = trackPoints[0].altitude ?? 0;
        return [{ ...trackPoints[0], elevation: alt }];
    }

    // 0. Check if track is within a pre-cached regional DEM zone (Tokyo, Hamburg, Munich, Varna)
    const firstPt = trackPoints[0];
    const zone = detectRegionalZone(firstPt.lat, firstPt.lon);
    if (zone) {
        try {
            const cityGrid = await loadCityDem(zone.id);
            if (cityGrid) {
                console.log(`%c[DEM GRID] 🎯 Aligning route with pre-cached high-resolution DEM grid for ${zone.name}!`, 'color: #10b981; font-weight: bold');
                return trackPoints.map(pt => ({
                    ...pt,
                    elevation: cityGrid.getElevation(pt.lat, pt.lon) ?? pt.altitude ?? zone.baseElevation
                }));
            }
        } catch (e) {
            // Use recorded altitude unless the runner opted in to online elevation.
        }
    }

    const recorded = trackPoints.map(pt => ({
        ...pt,
        elevation: Number.isFinite(pt.altitude) ? pt.altitude : (zone?.baseElevation ?? 0)
    }));
    if (onlineElevation !== true || trackPoints.length < 3) return recorded;
    if (trackPoints.some(pt => !Number.isFinite(pt.lat) || Math.abs(pt.lat) > 90 ||
        !Number.isFinite(pt.lon) || Math.abs(pt.lon) > 180)) return recorded;

    // 1. Pick sample points along the path spaced roughly 100m apart (max 100 points)
    const samples = [];
    const sampleIndices = [];
    let lastDist = -Infinity;

    trackPoints.forEach((pt, idx) => {
        const d = pt.dist || 0;
        if (d - lastDist >= 0.08 || idx === 0 || idx === trackPoints.length - 1) {
            samples.push(pt);
            sampleIndices.push(idx);
            lastDist = d;
        }
    });

    // If still > 100 points, stride down to 100
    let finalSamples = samples;
    let finalIndices = sampleIndices;
    if (samples.length > 100) {
        finalSamples = [];
        finalIndices = [];
        const step = (samples.length - 1) / 99;
        for (let i = 0; i < 100; i++) {
            const idx = Math.round(i * step);
            finalSamples.push(samples[idx]);
            finalIndices.push(sampleIndices[idx]);
        }
    }

    // Round first, then exclude both endpoint zones, including later visits.
    const sampleElevations = finalIndices.map(idx => recorded[idx].elevation);
    const missingCoords = [];
    const missingSampleIdx = [];
    for (let i = 1; i < finalSamples.length - 1; i++) {
        const pt = finalSamples[i];
        const coord = { lat: Number(pt.lat.toFixed(3)), lon: Number(pt.lon.toFixed(3)) };
        if ([firstPt, trackPoints.at(-1)].some(endpoint =>
            calculatePolylineDistanceMeters([endpoint, coord]) < 400)) continue;

        const cached = await ElevationCache.get(coord.lat, coord.lon);
        if (cached != null) {
            sampleElevations[i] = cached;
        } else {
            missingCoords.push(coord);
            missingSampleIdx.push(i);
        }
    }

    if (missingCoords.length > 0) {
        const fetched = await fetchElevationsBatch(missingCoords);
        const toCache = [];
        fetched.forEach((elevation, idx) => {
            if (elevation == null || idx >= missingCoords.length) return;
            sampleElevations[missingSampleIdx[idx]] = elevation;
            toCache.push({ ...missingCoords[idx], elevation });
        });
        if (toCache.length) ElevationCache.setMany(toCache).catch(() => {});
    }

    // Linearly interpolate elevation across all original track points
    const aligned = [];
    let samplePtr = 0;

    trackPoints.forEach((pt, idx) => {
        while (samplePtr < finalIndices.length - 1 && idx > finalIndices[samplePtr + 1]) {
            samplePtr++;
        }

        const idxA = finalIndices[samplePtr];
        const idxB = finalIndices[Math.min(samplePtr + 1, finalIndices.length - 1)];
        const elevA = sampleElevations[samplePtr];
        const elevB = sampleElevations[Math.min(samplePtr + 1, sampleElevations.length - 1)];

        let elev = elevA;
        if (idxB > idxA) {
            const fraction = (idx - idxA) / (idxB - idxA);
            elev = elevA + fraction * (elevB - elevA);
        }

        aligned.push({
            ...pt,
            elevation: Math.round(elev * 10) / 10
        });
    });

    return aligned;
}
