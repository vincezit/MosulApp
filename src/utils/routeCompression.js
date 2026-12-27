/**
 * Route Compression & Google Polyline Engine
 * 
 * Implements:
 * 1. Douglas-Peucker Polyline Simplification (Iterative Stack-based, Zero Recursion Limit)
 * 2. Official Google Polyline Algorithm (1e5 precision ~1.1m resolution, ~1.5 KB payload)
 * 3. Polyline Decoding back to coordinate arrays
 * 4. Adaptive Compression targeting 300 - 500 points
 */

const EARTH_RADIUS_METERS = 6371000.0;

/**
 * Normalizes input point into { lat, lng }
 */
export function normalizePoint(pt) {
    if (!pt) return null;
    if (Array.isArray(pt)) {
        return { lat: Number(pt[0]), lng: Number(pt[1]) };
    }
    const lat = typeof pt.lat === 'number' ? pt.lat : Number(pt.lat);
    const lng = typeof pt.lng === 'number' ? pt.lng : typeof pt.lon === 'number' ? pt.lon : Number(pt.lon ?? pt.lng);
    if (isNaN(lat) || isNaN(lng)) return null;
    return { lat, lng };
}

/**
 * Computes shortest perpendicular distance from point p to line segment (a -> b) in meters
 */
export function pointToSegmentDistanceMeters(p, a, b) {
    const lat1 = a.lat;
    const lng1 = a.lng;
    const lat2 = b.lat;
    const lng2 = b.lng;
    const pLat = p.lat;
    const pLng = p.lng;

    const midLat = ((lat1 + lat2) / 2) * (Math.PI / 180);
    const cosLat = Math.cos(midLat);
    const mPerDegLat = 111132.95;
    const mPerDegLon = 111412.84 * cosLat;

    const x = (pLng - lng1) * mPerDegLon;
    const y = (pLat - lat1) * mPerDegLat;
    const dx = (lng2 - lng1) * mPerDegLon;
    const dy = (lat2 - lat1) * mPerDegLat;

    const lenSq = dx * dx + dy * dy;
    if (lenSq === 0) {
        return Math.sqrt(x * x + y * y);
    }

    const t = Math.max(0, Math.min(1, (x * dx + y * dy) / lenSq));
    const projX = t * dx;
    const projY = t * dy;

    return Math.sqrt((x - projX) ** 2 + (y - projY) ** 2);
}

/**
 * Douglas-Peucker simplification using an iterative stack (safe for 50,000+ points)
 * @param {Array} points - Array of points ({ lat, lng } or { lat, lon } or [lat, lng])
 * @param {number} epsilonMeters - Tolerance threshold in meters
 * @returns {Array} Simplified points [{ lat, lng }]
 */
export function douglasPeucker(points, epsilonMeters = 2.5) {
    if (!points || !Array.isArray(points)) return [];
    
    // Normalize coordinates and filter invalid points
    const validPts = [];
    for (let i = 0; i < points.length; i++) {
        const norm = normalizePoint(points[i]);
        if (norm) validPts.push(norm);
    }

    if (validPts.length <= 2) {
        return validPts;
    }

    const n = validPts.length;
    const keep = new Uint8Array(n);
    keep[0] = 1;
    keep[n - 1] = 1;

    // Stack stores [startIndex, endIndex]
    const stack = [[0, n - 1]];

    while (stack.length > 0) {
        const [start, end] = stack.pop();
        if (end <= start + 1) continue;

        let maxDist = 0;
        let maxIndex = start;
        const pStart = validPts[start];
        const pEnd = validPts[end];

        for (let i = start + 1; i < end; i++) {
            const dist = pointToSegmentDistanceMeters(validPts[i], pStart, pEnd);
            if (dist > maxDist) {
                maxDist = dist;
                maxIndex = i;
            }
        }

        if (maxDist > epsilonMeters) {
            keep[maxIndex] = 1;
            stack.push([start, maxIndex]);
            stack.push([maxIndex, end]);
        }
    }

    const result = [];
    for (let i = 0; i < n; i++) {
        if (keep[i]) {
            result.push(validPts[i]);
        }
    }
    return result;
}

/**
 * Encodes a signed number according to Google Encoded Polyline specification
 */
function encodeNumber(num) {
    let s = num < 0 ? ~(num << 1) : (num << 1);
    let chunks = '';
    while (s >= 0x20) {
        chunks += String.fromCharCode((0x20 | (s & 0x1f)) + 63);
        s >>= 5;
    }
    chunks += String.fromCharCode(s + 63);
    return chunks;
}

/**
 * Encodes an array of coordinates into a Google Polyline string (1e5 precision)
 * @param {Array} points - Array of { lat, lng } or [lat, lng]
 * @returns {string} Encoded ASCII polyline string
 */
export function encodePolyline(points) {
    if (!points || !Array.isArray(points) || points.length === 0) return '';

    let result = '';
    let prevLat = 0;
    let prevLng = 0;

    for (let i = 0; i < points.length; i++) {
        const pt = normalizePoint(points[i]);
        if (!pt) continue;

        const ilat = Math.round(pt.lat * 1e5);
        const ilng = Math.round(pt.lng * 1e5);

        result += encodeNumber(ilat - prevLat);
        result += encodeNumber(ilng - prevLng);

        prevLat = ilat;
        prevLng = ilng;
    }

    return result;
}

/**
 * Decodes a Google Polyline string into an array of [lat, lng] coordinates
 * @param {string} str - Encoded polyline string
 * @returns {Array<[number, number]>} Decoded coordinates
 */
export function decodePolyline(str) {
    if (!str || typeof str !== 'string' || str.length > 32768) return [];

    let index = 0;
    let lat = 0;
    let lng = 0;
    const coordinates = [];
    const MAX_POINTS = 5000;

    while (index < str.length && coordinates.length < MAX_POINTS) {
        let b;
        let shift = 0;
        let result = 0;
        do {
            b = str.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
        } while (b >= 0x20 && index < str.length);
        const dlat = ((result & 1) ? ~(result >> 1) : (result >> 1));
        lat += dlat;

        if (index >= str.length) break;

        shift = 0;
        result = 0;
        do {
            b = str.charCodeAt(index++) - 63;
            result |= (b & 0x1f) << shift;
            shift += 5;
        } while (b >= 0x20 && index < str.length);
        const dlng = ((result & 1) ? ~(result >> 1) : (result >> 1));
        lng += dlng;

        coordinates.push([lat / 1e5, lng / 1e5]);
    }

    return coordinates;
}

/**
 * Trims start and end privacy zones from a GPS track before public sharing
 * so home/work start & finish addresses are never exposed.
 * @param {Array} routePoints - Array of {lat, lng} or [lat, lng]
 * @param {Object} options - { startMeters = 250, endMeters = 250, randomize = false }
 * @returns {Array|null} Trimmed points, or null if route is too short to trim safely
 */
export function trimRoutePrivacyZones(routePoints, options = {}) {
    if (!Array.isArray(routePoints) || routePoints.length < 4) return null;

    const normalized = Array.from(routePoints, pt => {
        const lat = Array.isArray(pt) ? pt[0] : pt?.lat;
        const lng = Array.isArray(pt) ? pt[1] : pt?.lng ?? pt?.lon;
        return { lat, lng };
    });
    if (normalized.some(pt => !Number.isFinite(pt.lat) || Math.abs(pt.lat) > 90 ||
        !Number.isFinite(pt.lng) || Math.abs(pt.lng) > 180)) return null;

    const randBuf = () => 200 + Math.floor(Math.random() * 201); // 200m - 400m
    const startBuffer = options.randomize ? randBuf() : (Number(options.startMeters) || 250);
    const endBuffer = options.randomize ? randBuf() : (Number(options.endMeters) || 250);

    // Build cumulative distances
    const cumDist = [0];
    for (let i = 1; i < normalized.length; i++) {
        const p1 = normalized[i - 1];
        const p2 = normalized[i];
        const dLat = (p2.lat - p1.lat) * (Math.PI / 180);
        const dLon = (p2.lng - p1.lng) * (Math.PI / 180);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(p1.lat * (Math.PI / 180)) * Math.cos(p2.lat * (Math.PI / 180)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
        cumDist.push(cumDist[i - 1] + EARTH_RADIUS_METERS * c);
    }

    const totalDist = cumDist[cumDist.length - 1];
    if (totalDist < startBuffer + endBuffer + 150) {
        return null;
    }

    const startIdx = cumDist.findIndex(distance => distance >= startBuffer);
    let endIdx = normalized.length - 1;
    while (endIdx > startIdx && totalDist - cumDist[endIdx] < endBuffer) endIdx--;
    if (endIdx <= startIdx || cumDist[endIdx] - cumDist[startIdx] < 150) return null;

    // A loop may pass through either private area again. Keep one continuous
    // stretch, never connect separate stretches across a private area.
    const start = normalized[0];
    const end = normalized[normalized.length - 1];
    let bestStart = startIdx;
    let bestEnd = startIdx;
    let currentStart = startIdx;
    for (let i = startIdx; i <= endIdx; i++) {
        const pt = normalized[i];
        if (calculatePolylineDistanceMeters([start, pt]) < startBuffer ||
            calculatePolylineDistanceMeters([end, pt]) < endBuffer) {
            currentStart = i + 1;
            continue;
        }
        if (cumDist[i] - cumDist[currentStart] > cumDist[bestEnd] - cumDist[bestStart]) {
            bestStart = currentStart;
            bestEnd = i;
        }
    }
    return cumDist[bestEnd] - cumDist[bestStart] >= 150
        ? normalized.slice(bestStart, bestEnd + 1)
        : null;
}

/** Only raw track samples can establish the original privacy zones. */
export function prepareCommunityRoute(points) {
    const startMeters = 200 + Math.floor(Math.random() * 201);
    const endMeters = 200 + Math.floor(Math.random() * 201);
    // Give rounding to five decimal places room without reducing either buffer.
    const trimmed = trimRoutePrivacyZones(points, { startMeters: startMeters + 1, endMeters: endMeters + 1 });
    const error = 'This route cannot be shared safely. Choose a longer route with more GPS samples.';
    if (!trimmed) throw new Error(error);

    const compressed = compressRoute(trimmed);
    const encoded = compressed.encodedPolyline;
    const decoded = decodePolyline(encoded).map(normalizePoint);
    const distance = calculatePolylineDistanceMeters(decoded);
    if (decoded.length < 2 || decoded.length !== compressed.points.length || distance < 150) throw new Error(error);

    // Check the actual transmitted coordinates, including rounded points
    // and shortcuts introduced by simplification.
    for (const [endpoint, buffer] of [[points[0], startMeters], [points.at(-1), endMeters]]) {
        const center = normalizePoint(endpoint);
        if (decoded.some(pt => calculatePolylineDistanceMeters([center, pt]) < buffer) ||
            pointToPolylineDistance(center, decoded).distance < buffer) throw new Error(error);
    }
    return {
        encoded_polyline: encoded,
        start_lat: decoded[0].lat,
        start_lng: decoded[0].lng,
        end_lat: decoded.at(-1).lat,
        end_lng: decoded.at(-1).lng,
        distance_meters: Math.round(distance)
    };
}

/**
 * Computes total polyline geodesic distance in meters
 */
export function calculatePolylineDistanceMeters(points) {
    if (!points || points.length < 2) return 0;
    let totalMeters = 0;
    for (let i = 1; i < points.length; i++) {
        const p1 = normalizePoint(points[i - 1]);
        const p2 = normalizePoint(points[i]);
        if (!p1 || !p2) continue;

        const dLat = (p2.lat - p1.lat) * (Math.PI / 180);
        const dLon = (p2.lng - p1.lng) * (Math.PI / 180);
        const a =
            Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(p1.lat * (Math.PI / 180)) * Math.cos(p2.lat * (Math.PI / 180)) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
        const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
        totalMeters += EARTH_RADIUS_METERS * c;
    }
    return Math.round(totalMeters);
}

/**
 * Adaptive Route Compression Pipeline
 * Simplifies GPS track to optimal target ~300 - 500 points and encodes to ~1.5 KB
 * 
 * @param {Array} routePoints - Raw 1Hz GPS track
 * @param {Object} options - Tuning parameters
 * @returns {Object} Comprehensive compression result
 */
export function compressRoute(routePoints, options = {}) {
    const {
        maxPoints = 500,
        targetPoints = 350,
        initialEpsilon = 2.5,  // meters
        maxEpsilon = 20.0
    } = options;

    if (!routePoints || !Array.isArray(routePoints) || routePoints.length === 0) {
        return {
            points: [],
            encodedPolyline: '',
            originalCount: 0,
            compressedCount: 0,
            byteSize: 0,
            sizeKb: 0,
            compressionRatio: 0,
            startLat: 0,
            startLng: 0,
            endLat: 0,
            endLng: 0
        };
    }

    const normalized = [];
    for (let i = 0; i < routePoints.length; i++) {
        const pt = normalizePoint(routePoints[i]);
        if (pt) normalized.push(pt);
    }

    if (normalized.length <= 2) {
        const encoded = encodePolyline(normalized);
        const start = normalized[0] || { lat: 0, lng: 0 };
        const end = normalized[normalized.length - 1] || start;
        return {
            points: normalized,
            encodedPolyline: encoded,
            originalCount: normalized.length,
            compressedCount: normalized.length,
            byteSize: encoded.length,
            sizeKb: Number((encoded.length / 1024).toFixed(2)),
            compressionRatio: 0,
            startLat: start.lat,
            startLng: start.lng,
            endLat: end.lat,
            endLng: end.lng
        };
    }

    // Adaptively tune epsilon if point count is larger than maxPoints
    let currentEpsilon = initialEpsilon;
    let simplified = douglasPeucker(normalized, currentEpsilon);

    // If still exceeds maxPoints, iteratively relax tolerance until it fits ~300-500 points
    let iterations = 0;
    while (simplified.length > maxPoints && currentEpsilon < maxEpsilon && iterations < 8) {
        currentEpsilon = Math.min(maxEpsilon, currentEpsilon * 1.5);
        simplified = douglasPeucker(normalized, currentEpsilon);
        iterations++;
    }

    const encoded = encodePolyline(simplified);
    const start = simplified[0];
    const end = simplified[simplified.length - 1];
    const origCount = normalized.length;
    const compCount = simplified.length;
    const ratio = origCount > 0 ? Number(((origCount - compCount) / origCount * 100).toFixed(1)) : 0;

    return {
        points: simplified,
        encodedPolyline: encoded,
        originalCount: origCount,
        compressedCount: compCount,
        byteSize: encoded.length,
        sizeKb: Number((encoded.length / 1024).toFixed(2)),
        compressionRatio: ratio,
        startLat: start.lat,
        startLng: start.lng,
        endLat: end.lat,
        endLng: end.lng,
        appliedEpsilon: Number(currentEpsilon.toFixed(2))
    };
}

/**
 * Computes minimum perpendicular distance from point to polyline in meters
 * @param {Object} point - { lat, lng } or { lat, lon }
 * @param {Array} polyline - Array of { lat, lng } points
 * @returns {{ distance: number, closestSegment: number }}
 */
export function pointToPolylineDistance(point, polyline) {
    const pt = normalizePoint(point);
    if (!pt || !polyline || polyline.length < 2) {
        return { distance: Infinity, closestSegment: -1 };
    }

    let minDistance = Infinity;
    let closestSegment = 0;

    for (let i = 0; i < polyline.length - 1; i++) {
        const p1 = normalizePoint(polyline[i]);
        const p2 = normalizePoint(polyline[i + 1]);
        if (!p1 || !p2) continue;

        const d = pointToSegmentDistanceMeters(pt, p1, p2);
        if (d < minDistance) {
            minDistance = d;
            closestSegment = i;
        }
    }

    return { distance: minDistance, closestSegment };
}

/**
 * Checks if user is within radiusMeters of a target coordinate gate
 */
export function isWithinGate(userLat, userLng, gateLat, gateLng, radiusMeters = 25.0) {
    if (typeof userLat !== 'number' || typeof userLng !== 'number' ||
        typeof gateLat !== 'number' || typeof gateLng !== 'number') {
        return false;
    }
    const midLat = ((userLat + gateLat) / 2) * (Math.PI / 180);
    const mPerDegLat = 111132.95;
    const mPerDegLon = 111412.84 * Math.cos(midLat);
    const dx = (userLng - gateLng) * mPerDegLon;
    const dy = (userLat - gateLat) * mPerDegLat;
    const dist = Math.sqrt(dx * dx + dy * dy);
    return dist <= radiusMeters;
}

/**
 * Computes coordinate (lat, lng) along polyline at distanceMeters from start
 */
export function interpolatePositionAtDistance(polyline, distanceMeters) {
    if (!polyline || !Array.isArray(polyline) || polyline.length === 0) return null;
    const first = normalizePoint(polyline[0]);
    if (polyline.length === 1 || distanceMeters <= 0) return first;

    let accumulated = 0;
    for (let i = 0; i < polyline.length - 1; i++) {
        const p1 = normalizePoint(polyline[i]);
        const p2 = normalizePoint(polyline[i + 1]);
        if (!p1 || !p2) continue;

        const midLat = ((p1.lat + p2.lat) / 2) * (Math.PI / 180);
        const mPerDegLat = 111132.95;
        const mPerDegLon = 111412.84 * Math.cos(midLat);
        const dx = (p2.lng - p1.lng) * mPerDegLon;
        const dy = (p2.lat - p1.lat) * mPerDegLat;
        const segDist = Math.sqrt(dx * dx + dy * dy);

        if (accumulated + segDist >= distanceMeters) {
            const remain = distanceMeters - accumulated;
            const fraction = segDist > 0 ? remain / segDist : 0;
            return {
                lat: p1.lat + (p2.lat - p1.lat) * fraction,
                lng: p1.lng + (p2.lng - p1.lng) * fraction
            };
        }
        accumulated += segDist;
    }

    return normalizePoint(polyline[polyline.length - 1]);
}

