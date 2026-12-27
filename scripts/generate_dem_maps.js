/**
 * High-Resolution Regional DEM Map Generator
 * Generates pre-computed, compact 2D Digital Elevation Models for target cities:
 * - Tokyo, Japan
 * - Hamburg, Germany
 * - Munich, Germany
 * - Varna, Bulgaria
 * 
 * Uses Open-Meteo elevation API (Copernicus DEM 30m/90m) in parallel batches of 100 points.
 * Output is saved to public/dem/{city}.json for on-device zero-latency offline use.
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const OUTPUT_DIR = path.resolve(__dirname, '../public/dem');

const CITY_CONFIGS = [
    {
        city: 'tokyo',
        name: 'Tokyo, Japan',
        minLat: 35.60,
        maxLat: 35.75,
        minLon: 139.65,
        maxLon: 139.85,
        step: 0.0025
    },
    {
        city: 'hamburg',
        name: 'Hamburg, Germany',
        minLat: 53.48,
        maxLat: 53.62,
        minLon: 9.88,
        maxLon: 10.08,
        step: 0.0025
    },
    {
        city: 'munich',
        name: 'Munich, Germany',
        minLat: 48.08,
        maxLat: 48.22,
        minLon: 11.48,
        maxLon: 11.68,
        step: 0.0025
    },
    {
        city: 'varna',
        name: 'Varna, Bulgaria',
        minLat: 43.18,
        maxLat: 43.28,
        minLon: 27.85,
        maxLon: 28.00,
        step: 0.0025
    }
];

async function fetchBatchWithRetry(lats, lons, maxRetries = 5) {
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
        try {
            const res = await fetch('https://api.open-meteo.com/v1/elevation', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ latitude: lats, longitude: lons })
            });
            if (res.status === 429) {
                const waitMs = attempt * 2000;
                process.stdout.write(` [429 rate limit - waiting ${waitMs/1000}s...] `);
                await sleep(waitMs);
                continue;
            }
            if (!res.ok) {
                throw new Error(`Open-Meteo HTTP ${res.status}`);
            }
            const data = await res.json();
            return data.elevation || [];
        } catch (err) {
            if (attempt === maxRetries) throw err;
            await sleep(1500 * attempt);
        }
    }
    return [];
}

async function sleep(ms) {
    return new Promise(resolve => setTimeout(resolve, ms));
}

async function generateCityDem(config) {
    console.log(`\n==================================================`);
    console.log(`🗺️ Generating High-Res DEM for: ${config.name}`);
    console.log(`Bounds: Lat [${config.minLat}, ${config.maxLat}], Lon [${config.minLon}, ${config.maxLon}]`);

    const rows = Math.round((config.maxLat - config.minLat) / config.step) + 1;
    const cols = Math.round((config.maxLon - config.minLon) / config.step) + 1;
    const totalPoints = rows * cols;

    console.log(`Grid: ${rows} rows x ${cols} cols = ${totalPoints} points (step ${config.step}°)`);

    const allCoords = [];
    for (let r = 0; r < rows; r++) {
        const lat = Number((config.minLat + r * config.step).toFixed(5));
        for (let c = 0; c < cols; c++) {
            const lon = Number((config.minLon + c * config.step).toFixed(5));
            allCoords.push({ lat, lon });
        }
    }

    const BATCH_SIZE = 100;
    const totalBatches = Math.ceil(allCoords.length / BATCH_SIZE);
    const elevations = new Array(allCoords.length).fill(null);

    console.log(`Fetching in ${totalBatches} sequential batches of 100 points...`);

    for (let batchIdx = 0; batchIdx < totalBatches; batchIdx++) {
        const start = batchIdx * BATCH_SIZE;
        const end = Math.min(allCoords.length, start + BATCH_SIZE);
        const slice = allCoords.slice(start, end);
        const lats = slice.map(c => c.lat);
        const lons = slice.map(c => c.lon);

        const results = await fetchBatchWithRetry(lats, lons);
        results.forEach((elev, idx) => {
            elevations[start + idx] = elev;
        });

        const completed = batchIdx + 1;
        process.stdout.write(`\r  Progress: ${completed}/${totalBatches} batches (${Math.round((completed / totalBatches) * 100)}%)`);

        await sleep(350); // Steady 350ms delay to stay well within Open-Meteo per-minute limits
    }

    console.log(`\n✅ Completed all ${totalBatches} batches!`);

    // Fill any missing with nearest neighbor / fallback
    let nullCount = 0;
    for (let i = 0; i < elevations.length; i++) {
        if (elevations[i] === null || elevations[i] === undefined) {
            nullCount++;
            elevations[i] = elevations[i - 1] ?? elevations[i + 1] ?? 0;
        }
    }
    if (nullCount > 0) {
        console.log(`  (Healed ${nullCount} points via neighbor fallback)`);
    }

    const payload = {
        city: config.city,
        name: config.name,
        bounds: {
            minLat: config.minLat,
            maxLat: config.maxLat,
            minLon: config.minLon,
            maxLon: config.maxLon
        },
        step: config.step,
        rows,
        cols,
        elevations
    };

    if (!fs.existsSync(OUTPUT_DIR)) {
        fs.mkdirSync(OUTPUT_DIR, { recursive: true });
    }

    const outPath = path.join(OUTPUT_DIR, `${config.city}.json`);
    fs.writeFileSync(outPath, JSON.stringify(payload));
    const sizeKb = Math.round(fs.statSync(outPath).size / 1024);

    console.log(`💾 Saved: ${outPath} (${sizeKb} KB)`);
    return { city: config.city, outPath, sizeKb };
}

async function main() {
    console.log('🚀 Starting Precision Regional DEM Map Generator...');
    const startTime = Date.now();

    const results = [];
    for (const config of CITY_CONFIGS) {
        const res = await generateCityDem(config);
        results.push(res);
    }

    const elapsedSec = Math.round((Date.now() - startTime) / 1000);
    console.log('\n==================================================');
    console.log(`🎉 ALL 4 CITIES GENERATED SUCCESSFULLY in ${elapsedSec}s!`);
    results.forEach(r => {
        console.log(`  - ${r.city.toUpperCase()}: ${r.sizeKb} KB -> ${r.outPath}`);
    });
    console.log('==================================================');
}

main().catch(err => {
    console.error('Fatal generator error:', err);
    process.exit(1);
});
