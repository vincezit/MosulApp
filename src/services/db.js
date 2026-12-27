import { Capacitor } from '@capacitor/core';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { IS_DEMO_MODE } from '../utils/demoSandbox.js';
import Dexie from 'dexie';
import { normalizeExerciseName, getExerciseFingerprint } from '../utils/helpers.js';

/**
 * Safely parses a JSON string without throwing on null, undefined, or corrupted payloads.
 */
export function safeParseJSON(raw, fallback = null) {
    if (raw === null || raw === undefined || raw === '') return fallback;
    if (typeof raw !== 'string') return raw;
    try {
        return JSON.parse(raw, (key, value) => {
            if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
                return undefined;
            }
            return value;
        });
    } catch (e) {
        console.warn('DatabaseService: Corrupted JSON encountered, using fallback:', e.message);
        return fallback;
    }
}

function serializeLog(log) {
    return {
        exercise: log.exercise ? String(log.exercise).trim() : null,
        programDay: log.programDay != null ? Number(log.programDay) : null,
        sessionId: log.sessionId != null ? String(log.sessionId) : null,
        timestamp: Number(log.timestamp) || Date.now(),
        sets: typeof log.sets === 'string' ? log.sets : JSON.stringify(log.sets || []),
        notes: log.notes || '',
        type: log.type || 'lift',
        superSetId: log.superSetId || null,
        status: log.status || 'committed',
        isExcluded: log.isExcluded ? 1 : 0
    };
}

function serializeExercise(ex) {
    return {
        name: ex.name,
        category: ex.category || '',
        bodyPart: ex.bodyPart || '',
        data: JSON.stringify(ex)
    };
}

const INSERT_LOG = `INSERT INTO logs (exercise, programDay, sessionId, timestamp, sets, notes, type, superSetId, status, isExcluded)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`;
const INSERT_EXERCISE = 'INSERT OR REPLACE INTO exercises (name, category, bodyPart, data) VALUES (?, ?, ?, ?)';
const INSERT_SETTING = 'INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)';
const TRAINING_TABLES = ['sets', 'logs', 'user_stats', 'settings', 'exercises'];

// ============================================================================
// NATIVE SQLITE ENGINE (iOS / Android)
// ============================================================================
class NativeSqliteService {
    constructor() {
        this.sqlite = null;
        this.db = null;
        this.dbName = 'strength_opti_db';
    }

    async init() {
        console.log(`DatabaseService: Initializing SQLite on Native`);

        if (!this.sqlite) {
            this.sqlite = new SQLiteConnection(CapacitorSQLite);
        }

        console.log("DatabaseService: Checking connections consistency...");
        let useExisting = false;
        try {
            const ret = await this.sqlite.checkConnectionsConsistency();
            if (ret.result) {
                const isConn = (await this.sqlite.isConnection(this.dbName, false)).result;
                useExisting = isConn;
            }
        } catch (e) {
            console.warn("DatabaseService: checkConnectionsConsistency failed, creating new connection.", e.message || e);
        }

        if (useExisting) {
            this.db = await this.sqlite.retrieveConnection(this.dbName, false);
        } else {
            this.db = await this.sqlite.createConnection(this.dbName, false, "no-encryption", 1, false);
        }

        await this.db.open();
        console.log("DatabaseService: DB Opened");
        await this.createTables();
        console.log("DatabaseService: Tables Created");
    }

    async deleteDatabase() {
        try {
            await this.sqlite.closeConnection(this.dbName, false);
            await this.sqlite.deleteConnection(this.dbName, false);
            console.log("DatabaseService: Database deleted");
        } catch (e) {
            console.warn("DatabaseService: Failed to delete database", e);
        }
    }

    async createTables() {
        const schema = `
        CREATE TABLE IF NOT EXISTS logs (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            exercise TEXT, 
            programDay INTEGER,
            sessionId TEXT,
            timestamp INTEGER NOT NULL,
            sets TEXT,
            weight REAL, 
            reps INTEGER,
            notes TEXT,
            type TEXT DEFAULT 'lift',
            superSetId TEXT,
            status TEXT DEFAULT 'committed',
            isExcluded INTEGER DEFAULT 0
        );
        CREATE INDEX IF NOT EXISTS idx_logs_exercise ON logs(exercise);
        CREATE INDEX IF NOT EXISTS idx_logs_timestamp ON logs(timestamp);

        CREATE TABLE IF NOT EXISTS sets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            log_id INTEGER,
            exercise TEXT,
            weight REAL,
            reps INTEGER,
            rpe REAL,
            timestamp INTEGER,
            FOREIGN KEY(log_id) REFERENCES logs(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_sets_exercise ON sets(exercise);
        CREATE INDEX IF NOT EXISTS idx_sets_timestamp ON sets(timestamp);

        CREATE TABLE IF NOT EXISTS user_stats (
            id INTEGER PRIMARY KEY CHECK (id = 1),
            data TEXT,
            last_updated INTEGER
        );

        CREATE TABLE IF NOT EXISTS settings (
            key TEXT PRIMARY KEY,
            value TEXT
        );
        
        CREATE TABLE IF NOT EXISTS exercises (
            name TEXT PRIMARY KEY,
            category TEXT,
            bodyPart TEXT,
            data TEXT
        );
        `;

        await this.db.execute(schema);

        // Migrations
        try { await this.db.execute(`ALTER TABLE logs ADD COLUMN superSetId TEXT;`); } catch (e) { }
        try { await this.db.execute(`ALTER TABLE logs ADD COLUMN status TEXT DEFAULT 'committed';`); } catch (e) { }
        try { await this.db.execute(`ALTER TABLE logs ADD COLUMN isExcluded INTEGER DEFAULT 0;`); } catch (e) { }
        try {
            await this.db.execute(`INSERT INTO logs (timestamp, type) VALUES (${Date.now()}, 'migration_test');`);
            await this.db.execute(`DELETE FROM logs WHERE type = 'migration_test';`);
        } catch (e) {
            const script = `
                CREATE TABLE logs_new (
                    id INTEGER PRIMARY KEY AUTOINCREMENT, exercise TEXT, programDay INTEGER, sessionId TEXT,
                    timestamp INTEGER NOT NULL, sets TEXT, weight REAL, reps INTEGER, notes TEXT,
                    type TEXT DEFAULT 'lift', superSetId TEXT, status TEXT DEFAULT 'committed',
                    isExcluded INTEGER DEFAULT 0
                );
                INSERT INTO logs_new SELECT id, exercise, programDay, sessionId, timestamp, sets, weight, reps, notes, type, superSetId, status, COALESCE(isExcluded, 0) FROM logs;
                DROP TABLE logs;
                ALTER TABLE logs_new RENAME TO logs;
            `;
            await this.db.execute(script);
        }

        try {
            const fatigueRes = await this.db.query(`SELECT value FROM settings WHERE key = 'systemicFatigue'`);
            if (fatigueRes && fatigueRes.values && fatigueRes.values.length > 0) {
                const fVal = safeParseJSON(fatigueRes.values[0].value, null);
                if (fVal && fVal.upper !== undefined) {
                    const newFatigue = { peripheral: {}, cns: 0, axial: 0 };
                    await this.db.run(`UPDATE settings SET value = ? WHERE key = 'systemicFatigue'`, [JSON.stringify(newFatigue)]);
                }
            }
        } catch (e) { }

        // Legacy Exercise Deduplication Migration (v1)
        try {
            await migrateLegacyExerciseDatabase(this);
        } catch (e) {
            console.warn("DatabaseService: migrateLegacyExerciseDatabase error on Native", e);
        }
    }

    async updateLogExerciseName(logId, canonicalName, updatedSets = null) {
        if (!this.db || !logId || !canonicalName) return;
        if (updatedSets !== null) {
            await this.db.run(
                `UPDATE logs SET exercise = ?, sets = ? WHERE id = ?`,
                [canonicalName, JSON.stringify(updatedSets), logId]
            );
        } else {
            await this.db.run(`UPDATE logs SET exercise = ? WHERE id = ?`, [canonicalName, logId]);
        }
        try {
            await this.db.run(`UPDATE sets SET exercise = ? WHERE log_id = ?`, [canonicalName, logId]);
        } catch (e) {}
    }

    _hydrateLogRow(l) {
        const parsedSets = safeParseJSON(l.sets, []);
        return {
            ...l,
            timestamp: Number(l.timestamp) || 0,
            programDay: l.programDay != null ? Number(l.programDay) : l.programDay,
            sets: Array.isArray(parsedSets) ? parsedSets : [],
            superSetId: l.superSetId || null,
            status: l.status || 'committed',
            isExcluded: Boolean(l.isExcluded)
        };
    }

    async getLogs(exerciseName, limit = 100) {
        if (!exerciseName || !this.db) return [];
        const cleanEx = String(exerciseName).trim();
        const query = `SELECT * FROM logs WHERE LOWER(TRIM(exercise)) = LOWER(TRIM(?)) ORDER BY timestamp DESC LIMIT ?`;
        const res = await this.db.query(query, [cleanEx, limit]);
        return (res.values || []).map(l => this._hydrateLogRow(l));
    }

    async resetDatabase() {
        await this.replaceTrainingData({ settings: {}, logs: [], exercises: [] });
    }

    async replaceTrainingData({ settings, logs, exercises }) {
        if (!this.db) throw new Error('Database is unavailable.');
        const statements = TRAINING_TABLES.map(table => ({ statement: `DELETE FROM ${table}`, values: [] }));
        for (const [key, value] of Object.entries(settings)) {
            statements.push({ statement: INSERT_SETTING, values: [key, JSON.stringify(value)] });
        }
        for (const log of logs) {
            statements.push({ statement: INSERT_LOG, values: Object.values(serializeLog(log)) });
        }
        for (const ex of exercises) {
            statements.push({ statement: INSERT_EXERCISE, values: Object.values(serializeExercise(ex)) });
        }
        // The plugin owns the transaction across the entire batch, including deletes.
        const result = await this.db.executeSet(statements, true);
        if (result?.changes?.changes < 0) throw new Error('Database transaction failed.');
    }

    async saveSetting(key, value) {
        if (!this.db) return;
        const strVal = JSON.stringify(value);
        await this.db.run(INSERT_SETTING, [key, strVal]);
    }

    async getSetting(key) {
        if (!this.db) return null;
        const res = await this.db.query(`SELECT value FROM settings WHERE key = ?`, [key]);
        if (res.values && res.values.length > 0) {
            try {
                return JSON.parse(res.values[0].value, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
            } catch (e) {
                console.error(`DatabaseService: JSON parse failed for key ${key}`, e);
                throw new SyntaxError(`Invalid JSON for key ${key}`); // Throw to let loadData catch it as corrupted
            }
        }
        return null;
    }

    async getAllSettings() {
        if (!this.db) return {};
        const res = await this.db.query(`SELECT key, value FROM settings`);
        const map = {};
        for (const row of (res.values || [])) {
            if (!row || !row.key || row.key === '__proto__' || row.key === 'constructor' || row.key === 'prototype') continue;
            try {
                map[row.key] = JSON.parse(row.value, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
            } catch (e) {
                console.warn(`DatabaseService: Corrupted JSON in getAllSettings for key ${row.key}, skipping.`);
            }
        }
        return map;
    }

    async getAllLogs() {
        if (!this.db) return [];
        const res = await this.db.query(`SELECT * FROM logs ORDER BY timestamp DESC`);
        return (res.values || []).map(l => this._hydrateLogRow(l));
    }

    async getExercises() {
        if (!this.db) return [];
        const res = await this.db.query(`SELECT * FROM exercises`);
        return res.values || [];
    }

    async saveExercise(ex) {
        if (!this.db || !ex || !ex.name) return;
        await this.db.run(INSERT_EXERCISE, Object.values(serializeExercise(ex)));
    }

    async getLogsByDateRange(startDate, endDate) {
        if (!this.db) return [];
        const res = await this.db.query(
            `SELECT * FROM logs WHERE timestamp >= ? AND timestamp <= ? ORDER BY timestamp DESC`,
            [Number(startDate) || 0, Number(endDate) || Date.now()]
        );
        return (res.values || []).map(l => this._hydrateLogRow(l));
    }

    async getStats() {
        if (!this.db) return null;
        const res = await this.db.query(`SELECT * FROM user_stats WHERE id = 1`);
        if (res.values && res.values.length > 0) {
            return safeParseJSON(res.values[0].data, null);
        }
        return null;
    }

    async updateStats(stats) {
        if (!this.db) return;
        const dataStr = JSON.stringify(stats);
        await this.db.run(`INSERT OR REPLACE INTO user_stats (id, data, last_updated) VALUES (1, ?, ?)`, [dataStr, Date.now()]);
    }

    async saveLog(log) {
        if (!this.db || !log) return;
        const row = serializeLog(log);
        const cleanExercise = row.exercise;

        if (cleanExercise && log.sessionId && log.programDay != null) {
            try {
                await this.db.run(
                    `DELETE FROM logs WHERE LOWER(TRIM(exercise)) = LOWER(TRIM(?)) AND (programDay = ? OR programDay = ?) AND (sessionId = ? OR sessionId = ?)`,
                    [cleanExercise, Number(log.programDay), String(log.programDay), log.sessionId, String(log.sessionId)]
                );
            } catch (e) { }
        }

        if (log.id) {
            try {
                await this.db.run(`DELETE FROM logs WHERE id = ?`, [log.id]);
            } catch (e) { }
        }

        await this.db.run(INSERT_LOG, Object.values(row));
    }

    async deleteLogById(id) {
        if (!this.db || !id) return;
        try {
            await this.db.run(`DELETE FROM logs WHERE id = ?`, [id]);
        } catch (e) {
            console.error("DatabaseService: Failed to delete log by ID in SQLite", e);
        }
    }

    async deleteLog(timestamp) {
        if (!this.db) return;
        try {
            await this.db.run(`DELETE FROM logs WHERE timestamp = ?`, [Number(timestamp)]);
        } catch (e) {
            console.error("DatabaseService: Failed to delete log in SQLite", e);
        }
    }
}

// ============================================================================
// WEB DEXIE ENGINE (IndexedDB / PWA Fallback)
// ============================================================================
class WebDexieService extends Dexie {
    constructor() {
        super('strength_opti_db');

        // Define exact schema indices to match SQLite structure
        this.version(1).stores({
            logs: '++id, exercise, timestamp, programDay, sessionId, type, status, superSetId',
            sets: '++id, log_id, exercise, timestamp',
            user_stats: 'id',
            settings: 'key',
            exercises: 'name'
        });
    }

    async init() {
        console.log("DatabaseService: Initializing Dexie on Web");
        await this.open();
        console.log("DatabaseService: Dexie DB Opened");

        // Fatigue check migration (same legacy check as Native)
        try {
            const fatigueSetting = await this.settings.get('systemicFatigue');
            if (fatigueSetting && fatigueSetting.value) {
                const fVal = safeParseJSON(fatigueSetting.value, null);
                if (fVal && fVal.upper !== undefined) {
                    await this.settings.put({
                        key: 'systemicFatigue',
                        value: JSON.stringify({ peripheral: {}, cns: 0, axial: 0 })
                    });
                }
            }
        } catch (e) { }

        // Legacy Exercise Deduplication Migration (v1)
        try {
            await migrateLegacyExerciseDatabase(this);
        } catch (e) {
            console.warn("DatabaseService: migrateLegacyExerciseDatabase error on Dexie", e);
        }
    }

    async updateLogExerciseName(logId, canonicalName, updatedSets = null) {
        if (!logId || !canonicalName) return;
        const updateObj = { exercise: canonicalName };
        if (updatedSets !== null) {
            updateObj.sets = Array.isArray(updatedSets) ? JSON.stringify(updatedSets) : updatedSets;
        }
        await this.logs.update(logId, updateObj);
        try {
            await this.sets.where('logId').equals(logId).modify({ exercise: canonicalName });
        } catch (e) {}
    }

    _hydrateLogRow(l) {
        const parsedSets = safeParseJSON(l.sets, []);
        return {
            ...l,
            timestamp: Number(l.timestamp) || 0,
            programDay: l.programDay != null ? Number(l.programDay) : l.programDay,
            sets: Array.isArray(parsedSets) ? parsedSets : [],
            superSetId: l.superSetId || null,
            status: l.status || 'committed',
            isExcluded: Boolean(l.isExcluded)
        };
    }

    async deleteDatabase() {
        await this.delete();
    }

    async resetDatabase() {
        await this.replaceTrainingData({ settings: {}, logs: [], exercises: [] });
    }

    async replaceTrainingData({ settings, logs, exercises }) {
        const tables = TRAINING_TABLES.map(name => this.table(name));
        const rows = Object.entries(settings).map(([key, value]) => ({ key, value: JSON.stringify(value) }));
        await this.transaction('rw', tables, async () => {
            await Promise.all(tables.map(table => table.clear()));
            await this.settings.bulkPut(rows);
            await this.logs.bulkAdd(logs.map(serializeLog));
            await this.exercises.bulkPut(exercises.map(serializeExercise));
        });
    }

    async getLogs(exerciseName, limit = 100) {
        if (!exerciseName) return [];
        const target = String(exerciseName).trim().toLowerCase();
        // Fast index lookup first; fallback to case-insensitive match if needed
        let records = await this.logs.where('exercise').equals(String(exerciseName).trim()).reverse().sortBy('timestamp');
        if (records.length === 0) {
            records = await this.logs.filter(l => (l.exercise || '').trim().toLowerCase() === target).reverse().sortBy('timestamp');
        }
        return records.slice(0, limit).map(l => this._hydrateLogRow(l));
    }

    async saveSetting(key, value) {
        await this.settings.put({ key, value: JSON.stringify(value) });
    }

    async getSetting(key) {
        const record = await this.settings.get(key);
        if (record) {
            try {
                return JSON.parse(record.value, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
            } catch (e) {
                console.error(`DatabaseService: JSON parse failed for key ${key}`, e);
                throw new SyntaxError(`Invalid JSON for key ${key}`);
            }
        }
        return null;
    }

    async getAllSettings() {
        const records = await this.settings.toArray();
        const map = {};
        for (const record of records) {
            if (!record || !record.key || record.key === '__proto__' || record.key === 'constructor' || record.key === 'prototype') continue;
            try {
                map[record.key] = JSON.parse(record.value, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
            } catch (e) {
                console.warn(`DatabaseService: Corrupted JSON in getAllSettings for key ${record.key}, skipping.`);
            }
        }
        return map;
    }

    async getAllLogs() {
        const records = await this.logs.reverse().sortBy('timestamp');
        return records.map(l => this._hydrateLogRow(l));
    }

    async getExercises() {
        return await this.exercises.toArray();
    }

    async saveExercise(ex) {
        if (!ex || !ex.name) return;
        await this.exercises.put(serializeExercise(ex));
    }

    async getLogsByDateRange(startDate, endDate) {
        const start = Number(startDate) || 0;
        const end = Number(endDate) || Date.now();
        const records = await this.logs.where('timestamp').between(start, end, true, true).reverse().sortBy('timestamp');
        return records.map(l => this._hydrateLogRow(l));
    }

    async getStats() {
        const record = await this.user_stats.get(1);
        return record ? safeParseJSON(record.data, null) : null;
    }

    async updateStats(stats) {
        await this.user_stats.put({
            id: 1,
            data: JSON.stringify(stats),
            last_updated: Date.now()
        });
    }

    async saveLog(log) {
        if (!log) return;
        const row = serializeLog(log);
        const cleanExercise = row.exercise;

        if (cleanExercise && log.sessionId && log.programDay != null) {
            try {
                const targetEx = cleanExercise.toLowerCase();
                const existing = await this.logs.filter(l =>
                    (l.exercise || '').trim().toLowerCase() === targetEx &&
                    String(l.programDay) === String(log.programDay) &&
                    String(l.sessionId) === String(log.sessionId)
                ).toArray();

                for (const old of existing) {
                    if (old.id) await this.logs.delete(old.id);
                }
            } catch (e) {
                console.warn("Failed to delete duplicate log in Dexie", e);
            }
        }

        if (log.id) {
            try {
                await this.logs.delete(log.id);
            } catch (e) { }
        }

        await this.logs.add(row);
    }

    async deleteLogById(id) {
        if (!id) return;
        try {
            await this.logs.delete(id);
        } catch (e) {
            console.error("DatabaseService: Failed to delete log by ID in Dexie", e);
        }
    }

    async deleteLog(timestamp) {
        try {
            const existing = await this.logs.where('timestamp').equals(Number(timestamp)).toArray();
            for (const old of existing) {
                await this.logs.delete(old.id);
            }
        } catch (e) {
            console.error("DatabaseService: Failed to delete log in Dexie", e);
        }
    }
}

export { NativeSqliteService, WebDexieService };

// ============================================================================
// DYNAMIC PLATFORM EXPORT
// ============================================================================
// The tour can log and edit sets without opening the installed app's database.
function createDemoDatabase() {
    const settings = new Map();
    const exercises = new Map();
    let logs = [];
    let stats = null;
    let nextId = 1;
    return {
        seed(rows) { logs = structuredClone(rows); },
        async getSetting(key) { return settings.get(key) ?? null; },
        async saveSetting(key, value) { settings.set(key, structuredClone(value)); },
        async getAllSettings() { return Object.fromEntries(settings); },
        async getExercises() { return [...exercises.values()]; },
        async saveExercise(ex) { exercises.set(ex.name, serializeExercise(ex)); },
        async getStats() { return stats; },
        async updateStats(value) { stats = structuredClone(value); },
        async getAllLogs() { return structuredClone(logs).sort((a, b) => b.timestamp - a.timestamp); },
        async getLogsByDateRange(start, end) {
            return (await this.getAllLogs()).filter(row => row.timestamp >= start && row.timestamp <= end);
        },
        async saveLog(log) {
            logs = logs.filter(row => !(log.id && row.id === log.id) &&
                !(log.sessionId && log.sessionId === row.sessionId && log.programDay === row.programDay &&
                  log.exercise === row.exercise));
            logs.push(structuredClone({ ...log, id: log.id ?? nextId++ }));
        },
        async deleteLogById(id) { logs = logs.filter(row => row.id !== id); },
        async deleteLog(timestamp) { logs = logs.filter(row => row.timestamp !== timestamp); }
    };
}

export const dbService = IS_DEMO_MODE ? createDemoDatabase() : Capacitor.getPlatform() === 'web'
    ? new WebDexieService()
    : new NativeSqliteService();

// ============================================================================
// LEGACY EXERCISE DEDUPLICATION MIGRATION ENGINE
// ============================================================================

export const DEDUP_MIGRATION_KEY = 'exercise_db_dedup_v1';

/**
 * Resolves the canonical exercise name for a legacy raw name.
 * If two custom exercises share the same fingerprint (e.g. "Incline DB Press" and "Dumbbell Incline Press"),
 * they resolve to the single canonical normalized title.
 */
export function buildCanonicalResolutionMap(rawNames = []) {
    const fingerprintToCanonical = new Map();
    const rawToCanonical = new Map();

    for (const raw of rawNames) {
        if (!raw || typeof raw !== 'string') continue;
        const norm = normalizeExerciseName(raw);
        const fp = getExerciseFingerprint(norm);
        if (!fp) continue;

        if (!fingerprintToCanonical.has(fp)) {
            fingerprintToCanonical.set(fp, norm);
        }
        rawToCanonical.set(raw, fingerprintToCanonical.get(fp));
    }

    return {
        resolve(name) {
            if (!name || typeof name !== 'string') return name;
            if (rawToCanonical.has(name)) return rawToCanonical.get(name);
            const norm = normalizeExerciseName(name);
            const fp = getExerciseFingerprint(norm);
            if (fp && fingerprintToCanonical.has(fp)) {
                return fingerprintToCanonical.get(fp);
            }
            return norm;
        }
    };
}

/**
 * Consolidates a dictionary keyed by exercise name (e.g., user1RM)
 * preserving the maximum numeric value across duplicate keys.
 */
export function consolidateNumericExerciseMap(mapObj, resolver) {
    if (!mapObj || typeof mapObj !== 'object') return { merged: mapObj, changed: false };
    const merged = {};
    let changed = false;

    for (const [rawKey, val] of Object.entries(mapObj)) {
        const canonicalKey = resolver.resolve(rawKey);
        if (canonicalKey !== rawKey) changed = true;

        const numVal = Number(val) || 0;
        if (merged[canonicalKey] === undefined) {
            merged[canonicalKey] = val;
        } else {
            changed = true;
            const existingNum = Number(merged[canonicalKey]) || 0;
            if (numVal > existingNum) {
                merged[canonicalKey] = val;
            }
        }
    }
    return { merged, changed };
}

/**
 * Consolidates lifetimeStats / PR dictionaries across duplicate exercise keys,
 * preserving the highest 1eRM, maxWeight, maxVolume, and total sets/reps.
 */
export function consolidateLifetimeStats(statsObj, resolver) {
    if (!statsObj || typeof statsObj !== 'object') return { merged: statsObj, changed: false };
    const clone = JSON.parse(JSON.stringify(statsObj));
    let changed = false;

    const mergePRSubMap = (subMap) => {
        if (!subMap || typeof subMap !== 'object' || Array.isArray(subMap)) return subMap;
        const out = {};
        for (const [rawKey, record] of Object.entries(subMap)) {
            const canonicalKey = resolver.resolve(rawKey);
            if (canonicalKey !== rawKey) changed = true;

            if (!out[canonicalKey]) {
                out[canonicalKey] = record;
                continue;
            }
            changed = true;
            const prev = out[canonicalKey];
            if (typeof record === 'number' && typeof prev === 'number') {
                out[canonicalKey] = Math.max(prev, record);
            } else if (record && typeof record === 'object' && prev && typeof prev === 'object') {
                const prevE1RM = Number(prev.e1rm || prev.oneRepMax || prev.best1RM || prev.weight || 0);
                const currE1RM = Number(record.e1rm || record.oneRepMax || record.best1RM || record.weight || 0);
                const bestBase = currE1RM > prevE1RM ? { ...prev, ...record } : { ...record, ...prev };

                if (prev.maxWeight !== undefined || record.maxWeight !== undefined) {
                    bestBase.maxWeight = Math.max(Number(prev.maxWeight || 0), Number(record.maxWeight || 0));
                }
                if (prev.e1rm !== undefined || record.e1rm !== undefined) {
                    bestBase.e1rm = Math.max(Number(prev.e1rm || 0), Number(record.e1rm || 0));
                }
                if (prev.best1RM !== undefined || record.best1RM !== undefined) {
                    bestBase.best1RM = Math.max(Number(prev.best1RM || 0), Number(record.best1RM || 0));
                }
                if (prev.totalSets !== undefined || record.totalSets !== undefined) {
                    bestBase.totalSets = Number(prev.totalSets || 0) + Number(record.totalSets || 0);
                }
                if (prev.totalVolume !== undefined || record.totalVolume !== undefined) {
                    bestBase.totalVolume = Number(prev.totalVolume || 0) + Number(record.totalVolume || 0);
                }
                if (Array.isArray(prev.history) || Array.isArray(record.history)) {
                    bestBase.history = [...(prev.history || []), ...(record.history || [])]
                        .sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
                }
                out[canonicalKey] = bestBase;
            }
        }
        return out;
    };

    // Handle known PR sub-structures or top-level exercise maps
    const prMapKeys = ['exercisePRs', 'prs', 'personalRecords', 'bestLifts', 'liftStats', 'exercises'];
    for (const k of prMapKeys) {
        if (clone[k] && typeof clone[k] === 'object' && !Array.isArray(clone[k])) {
            clone[k] = mergePRSubMap(clone[k]);
        }
    }

    const reservedKeys = new Set([
        'totalVolume', 'totalWorkouts', 'totalSets', 'totalReps', 'streak',
        'lastWorkout', 'powerScore', 'tier', ...prMapKeys
    ]);
    const directEntries = {};
    for (const [k, v] of Object.entries(clone)) {
        if (!reservedKeys.has(k) && v && typeof v === 'object' && !Array.isArray(v)) {
            directEntries[k] = v;
            delete clone[k];
        }
    }
    if (Object.keys(directEntries).length > 0) {
        const mergedDirect = mergePRSubMap(directEntries);
        Object.assign(clone, mergedDirect);
    }

    return { merged: clone, changed };
}

/**
 * Consolidates customExercises / exerciseLibrary objects or arrays without losing
 * user-tuned CNS, axial, or muscle vector metadata.
 */
export function consolidateCustomExercises(customEx, resolver) {
    if (!customEx) return { merged: customEx, changed: false };

    const scoreConfigQuality = (cfg) => {
        if (!cfg || typeof cfg !== 'object') return 0;
        let score = 0;
        if (cfg.muscles && Object.keys(cfg.muscles).length > 0 && !cfg.muscles.unknown) score += 10;
        if (cfg.source === 'community' || cfg.source === 'core') score += 5;
        if (cfg.cns !== undefined && cfg.cns !== 0.5) score += 2;
        if (cfg.axial !== undefined && cfg.axial !== 0) score += 2;
        if (cfg.scalar !== undefined) score += 1;
        return score;
    };

    if (Array.isArray(customEx)) {
        const byCanonical = new Map();
        let changed = false;
        for (const item of customEx) {
            if (!item) continue;
            const rawName = typeof item === 'string' ? item : item.name;
            if (!rawName) continue;
            const canonical = resolver.resolve(rawName);
            if (canonical !== rawName) changed = true;

            const normalizedItem = typeof item === 'string' ? canonical : { ...item, name: canonical };
            if (!byCanonical.has(canonical)) {
                byCanonical.set(canonical, normalizedItem);
            } else {
                changed = true;
                const existing = byCanonical.get(canonical);
                if (typeof existing === 'object' && typeof normalizedItem === 'object') {
                    const winner = scoreConfigQuality(normalizedItem) > scoreConfigQuality(existing)
                        ? { ...existing, ...normalizedItem, name: canonical }
                        : { ...normalizedItem, ...existing, name: canonical };
                    byCanonical.set(canonical, winner);
                }
            }
        }
        return { merged: Array.from(byCanonical.values()), changed };
    }

    if (typeof customEx === 'object') {
        const merged = {};
        let changed = false;
        for (const [rawName, cfg] of Object.entries(customEx)) {
            const canonical = resolver.resolve(rawName);
            if (canonical !== rawName) changed = true;
            if (!merged[canonical]) {
                merged[canonical] = cfg && typeof cfg === 'object' ? { ...cfg } : cfg;
            } else {
                changed = true;
                const existing = merged[canonical];
                merged[canonical] = scoreConfigQuality(cfg) > scoreConfigQuality(existing)
                    ? { ...existing, ...cfg }
                    : { ...cfg, ...existing };
            }
        }
        return { merged, changed };
    }

    return { merged: customEx, changed: false };
}

/**
 * Idempotent Startup Migration: Normalizes and deduplicates all historical logs,
 * sets, user1RM, lifetimeStats, and customExercises across Native SQLite or Dexie/IndexedDB.
 */
export async function migrateLegacyExerciseDatabase(db) {
    try {
        const alreadyRun = await db.getSetting(DEDUP_MIGRATION_KEY);
        if (alreadyRun === 'completed' || alreadyRun === true) {
            return { skipped: true };
        }

        console.log('[DB-MIGRATION] Starting Legacy Exercise Deduplication (v1)...');

        // 1. Gather all distinct exercise names across logs & settings to build unified resolution map
        const allLogs = await db.getAllLogs();
        const user1RM = await db.getSetting('user1RM');
        const lifetimeStats = await db.getSetting('lifetimeStats');
        const customExercises = await db.getSetting('customExercises');
        const exerciseLibrary = await db.getSetting('exerciseLibrary');

        const observedNames = new Set();
        (allLogs || []).forEach(l => {
            if (l?.exercise) observedNames.add(l.exercise);
            if (Array.isArray(l?.sets)) {
                l.sets.forEach(s => { if (s?.exercise) observedNames.add(s.exercise); });
            }
        });
        if (user1RM && typeof user1RM === 'object') {
            Object.keys(user1RM).forEach(k => observedNames.add(k));
        }
        if (customExercises && typeof customExercises === 'object') {
            if (Array.isArray(customExercises)) {
                customExercises.forEach(c => observedNames.add(typeof c === 'string' ? c : c?.name));
            } else {
                Object.keys(customExercises).forEach(k => observedNames.add(k));
            }
        }
        if (exerciseLibrary && typeof exerciseLibrary === 'object') {
            if (Array.isArray(exerciseLibrary)) {
                exerciseLibrary.forEach(c => observedNames.add(typeof c === 'string' ? c : c?.name));
            } else {
                Object.keys(exerciseLibrary).forEach(k => observedNames.add(k));
            }
        }

        const resolver = buildCanonicalResolutionMap(Array.from(observedNames));
        let updatedLogsCount = 0;

        // 2. Migrate historical logs (and embedded sets JSON)
        for (const log of (allLogs || [])) {
            if (!log || !log.exercise) continue;
            const canonicalName = resolver.resolve(log.exercise);
            let setsChanged = false;
            let updatedSets = log.sets;

            if (Array.isArray(log.sets)) {
                updatedSets = log.sets.map(s => {
                    if (s && s.exercise) {
                        const canonSetEx = resolver.resolve(s.exercise);
                        if (canonSetEx !== s.exercise) {
                            setsChanged = true;
                            return { ...s, exercise: canonSetEx };
                        }
                    }
                    return s;
                });
            }

            if (canonicalName !== log.exercise || setsChanged) {
                await db.updateLogExerciseName(log.id, canonicalName, updatedSets);
                updatedLogsCount++;
            }
        }

        // 3. Consolidate user1RM
        if (user1RM && typeof user1RM === 'object') {
            const { merged, changed } = consolidateNumericExerciseMap(user1RM, resolver);
            if (changed) await db.saveSetting('user1RM', merged);
        }

        // 4. Consolidate lifetimeStats
        if (lifetimeStats && typeof lifetimeStats === 'object') {
            const { merged, changed } = consolidateLifetimeStats(lifetimeStats, resolver);
            if (changed) await db.saveSetting('lifetimeStats', merged);
        }

        // 5. Consolidate customExercises & exerciseLibrary
        if (customExercises) {
            const { merged, changed } = consolidateCustomExercises(customExercises, resolver);
            if (changed) await db.saveSetting('customExercises', merged);
        }
        if (exerciseLibrary) {
            const { merged, changed } = consolidateCustomExercises(exerciseLibrary, resolver);
            if (changed) await db.saveSetting('exerciseLibrary', merged);
        }

        // 6. Mark migration complete
        await db.saveSetting(DEDUP_MIGRATION_KEY, 'completed');
        console.log(`[DB-MIGRATION] Legacy Exercise Deduplication complete. Normalized ${updatedLogsCount} historical logs.`);
        return { skipped: false, updatedLogsCount };
    } catch (err) {
        console.error('[DB-MIGRATION] Failed during migrateLegacyExerciseDatabase:', err);
        return { error: err.message };
    }
}
