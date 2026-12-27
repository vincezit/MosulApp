/**
 * backupSecurity.js
 * Security defenses for backup JSON imports:
 * 1. Prototype pollution protection (__proto__, constructor, prototype stripping)
 * 2. Payload size limits
 * 3. Strict schema validation and physiological bounding
 */

export const MAX_BACKUP_BYTES = 50 * 1024 * 1024;
export const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Strips dangerous prototype pollution keys recursively from an object or array.
 */
export function stripDangerousKeys(obj, depth = 0) {
    if (depth > 20) {
        throw new Error('Backup JSON exceeds maximum safe nesting depth.');
    }
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) {
        return obj.map(item => stripDangerousKeys(item, depth + 1));
    }
    const clean = {};
    for (const [k, v] of Object.entries(obj)) {
        if (DANGEROUS_KEYS.has(k)) continue;
        clean[k] = stripDangerousKeys(v, depth + 1);
    }
    return clean;
}

/**
 * Safely parses raw JSON while stripping dangerous keys at every nesting level.
 */
export function safeParseBackupJSON(rawInput) {
    if (typeof rawInput === 'object' && rawInput !== null) {
        return stripDangerousKeys(rawInput);
    }
    if (typeof rawInput !== 'string') {
        throw new Error('Backup payload must be a valid JSON string.');
    }
    if (rawInput.length > MAX_BACKUP_BYTES || new TextEncoder().encode(rawInput).length > MAX_BACKUP_BYTES) {
        throw new Error('Backup file exceeds maximum safe size limit (50MB).');
    }
    return stripDangerousKeys(JSON.parse(rawInput));
}

/**
 * Validates and sanitizes imported backup fields before state hydration and database persistence.
 */
export function validateAndSanitizeBackupData(raw) {
    const data = stripDangerousKeys(raw);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
        throw new Error('Invalid backup structure: root must be a JSON object.');
    }

    const clamp = (val, min, max, def) => {
        const n = Number(val);
        return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : def;
    };

    const sanitizeLogEntry = (l) => {
        if (!l || typeof l !== 'object') return null;
        const cleanEx = typeof l.exercise === 'string' ? l.exercise.trim().slice(0, 120) : 'Unknown Exercise';
        const safeSets = Array.isArray(l.sets)
            ? l.sets.slice(0, 100).map(s => ({
                ...stripDangerousKeys(s),
                weight: clamp(s?.weight, -500, 1500, 0),
                reps: Math.round(clamp(s?.reps, 0, 1000, 0)),
                rpe: s?.rpe != null ? clamp(s.rpe, 1, 10, 8) : undefined
            }))
            : [];
        return {
            ...stripDangerousKeys(l),
            exercise: cleanEx,
            timestamp: clamp(l.timestamp, 0, Date.now() + 86400000 * 365, Date.now()),
            programDay: l.programDay != null ? Math.round(clamp(l.programDay, 1, 365, 1)) : null,
            sets: safeSets,
            notes: typeof l.notes === 'string' ? l.notes.slice(0, 2000) : '',
            type: typeof l.type === 'string' ? l.type.slice(0, 30) : 'lift',
            status: l.status === 'pending' ? 'pending' : 'committed',
            isExcluded: Boolean(l.isExcluded)
        };
    };

    if (data.logs !== undefined) {
        data.logs = Array.isArray(data.logs) ? data.logs.map(sanitizeLogEntry).filter(Boolean) : [];
    }
    if (data.historicalLogs !== undefined) {
        data.historicalLogs = Array.isArray(data.historicalLogs) ? data.historicalLogs.map(sanitizeLogEntry).filter(Boolean) : [];
    }
    if (data.userName !== undefined) {
        data.userName = String(data.userName || 'Lifter').replace(/[\r\n\t<>]/g, '').trim().slice(0, 30) || 'Lifter';
    }
    if (data.userAge !== undefined) {
        data.userAge = Math.round(clamp(data.userAge, 16, 110, 25));
    }
    if (data.userBodyweight !== undefined && data.userBodyweight !== null) {
        data.userBodyweight = Number(clamp(data.userBodyweight, 25, 350, 75).toFixed(1));
    }
    if (data.userSex !== undefined) {
        data.userSex = data.userSex === 'F' ? 'F' : 'M';
    }
    if (data.kBase !== undefined) {
        data.kBase = clamp(data.kBase, 15, 60, 36);
    }
    if (data.peakXP !== undefined) {
        data.peakXP = Math.round(clamp(data.peakXP, 0, 10_000_000, 0));
    }
    if (data.user1RM !== undefined) {
        if (data.user1RM && typeof data.user1RM === 'object' && !Array.isArray(data.user1RM)) {
            const clean1RM = {};
            for (const [k, v] of Object.entries(data.user1RM).slice(0, 200)) {
                if (DANGEROUS_KEYS.has(k)) continue;
                const cleanKey = String(k).trim().slice(0, 80);
                if (!cleanKey || DANGEROUS_KEYS.has(cleanKey)) continue;
                if (v && typeof v === 'object') {
                    clean1RM[cleanKey] = {
                        ...v,
                        weight: clamp(v.weight ?? v.e1rm, 0, 600, 0),
                        e1rm: clamp(v.e1rm ?? v.weight, 0, 600, 0),
                        reps: Math.round(clamp(v.reps, 1, 200, 1))
                    };
                } else {
                    clean1RM[cleanKey] = clamp(v, 0, 600, 0);
                }
            }
            data.user1RM = clean1RM;
        } else {
            data.user1RM = {};
        }
    }
    if (data.friends !== undefined) {
        data.friends = Array.isArray(data.friends)
            ? data.friends.slice(0, 500).filter(f => f && typeof f === 'object' && /^[0-9a-f]{64}$/i.test(String(f.pubkey || '').trim())).map(f => ({
                pubkey: String(f.pubkey).trim().toLowerCase(),
                name: typeof f.name === 'string' ? f.name.replace(/[\r\n\t<>]/g, '').trim().slice(0, 40) : 'Lifter',
                status: f.status === 'pending' ? 'pending' : 'accepted',
                joinedAt: clamp(f.joinedAt, 0, Date.now() + 86400000, Date.now())
            }))
            : [];
    }
    if (data.program !== undefined && (!data.program || typeof data.program !== 'object' || Array.isArray(data.program))) {
        throw new Error('Invalid backup structure: program must be an object.');
    }
    if (data.exerciseLibrary !== undefined) {
        data.exerciseLibrary = Array.isArray(data.exerciseLibrary) ? data.exerciseLibrary.slice(0, 1000) : [];
    }
    // A plaintext backup can only restore portable data, including older full exports.
    delete data.dbConsent;
    delete data.dbConsentVersion;
    delete data.supabaseSession;
    delete data.cryptographicIdentity;
    delete data.nostrKeys;
    delete data.supabaseKeys;

    return data;
}

/**
 * Optional authenticated encryption for backup exports (PBKDF2-SHA256 + AES-256-GCM).
 */
export async function encryptBackupPayload(jsonString, passphrase) {
    if (typeof passphrase !== 'string' || passphrase.length < 8) {
        throw new Error('Passphrase must be at least 8 characters.');
    }
    const cryptoObj = globalThis.crypto;
    if (!cryptoObj?.subtle) throw new Error('WebCrypto subtle API unavailable.');
    const enc = new TextEncoder();
    const salt = cryptoObj.getRandomValues(new Uint8Array(16));
    const iv = cryptoObj.getRandomValues(new Uint8Array(12));
    const keyMaterial = await cryptoObj.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const aesKey = await cryptoObj.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['encrypt']
    );
    const payload = enc.encode(jsonString);
    if (payload.length > MAX_BACKUP_BYTES) throw new Error('Backup exceeds the 50MB limit.');
    const cipherBuf = await cryptoObj.subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, payload);
    const toB64 = (bytes) => {
        if (typeof btoa !== 'function') return Buffer.from(bytes).toString('base64');
        const chunks = [];
        for (let i = 0; i < bytes.length; i += 8192) {
            chunks.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
        }
        return btoa(chunks.join(''));
    };
    return {
        encrypted: true,
        version: 1,
        kdf: 'PBKDF2-SHA256-310000',
        cipher: 'AES-256-GCM',
        salt: toB64(salt),
        iv: toB64(iv),
        ciphertext: toB64(new Uint8Array(cipherBuf))
    };
}

export async function decryptBackupPayload(encryptedObj, passphrase) {
    if (encryptedObj?.encrypted !== true || encryptedObj.version !== 1 ||
        encryptedObj.kdf !== 'PBKDF2-SHA256-310000' || encryptedObj.cipher !== 'AES-256-GCM' ||
        typeof encryptedObj.salt !== 'string' || encryptedObj.salt.length !== 24 ||
        typeof encryptedObj.iv !== 'string' || encryptedObj.iv.length !== 16 ||
        typeof encryptedObj.ciphertext !== 'string' || encryptedObj.ciphertext.length > MAX_BACKUP_BYTES) {
        throw new Error('Invalid encrypted backup envelope.');
    }
    const cryptoObj = globalThis.crypto;
    if (!cryptoObj?.subtle) throw new Error('WebCrypto subtle API unavailable.');
    const fromB64 = (str) => {
        if (typeof atob === 'function') {
            const bin = atob(str);
            const out = new Uint8Array(bin.length);
            for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
            return out;
        }
        return new Uint8Array(Buffer.from(str, 'base64'));
    };
    const enc = new TextEncoder();
    const salt = fromB64(encryptedObj.salt);
    const iv = fromB64(encryptedObj.iv);
    const ciphertext = fromB64(encryptedObj.ciphertext);
    if (salt.length !== 16 || iv.length !== 12 || ciphertext.length < 16) {
        throw new Error('Invalid encrypted backup envelope.');
    }
    const keyMaterial = await cryptoObj.subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
    const aesKey = await cryptoObj.subtle.deriveKey(
        { name: 'PBKDF2', salt, iterations: 310000, hash: 'SHA-256' },
        keyMaterial,
        { name: 'AES-GCM', length: 256 },
        false,
        ['decrypt']
    );
    const plainBuf = await cryptoObj.subtle.decrypt({ name: 'AES-GCM', iv }, aesKey, ciphertext);
    return new TextDecoder("utf-8", { fatal: true }).decode(plainBuf);
}

// Keep persisted settings and credentials in separate schemas. Only these training
// fields may enter the database, even if a backup contains other preference keys.
const TRAINING_SETTINGS = [
    'user1RM', 'mheStates', 'program', 'currentDay', 'trueDay', 'drafts', 'onboardingStep',
    'kBase', 'systemicFatigue', 'userName', 'userRunProfile', 'goalDist', 'allowUltra',
    'peakDate', 'peakType', 'priorities', 'programPhase', 'programFocus', 'expLevel',
    'userBodyweight', 'dailyReadiness', 'fatigueParams', 'biologicalParams', 'fatiguePools',
    'lastFatigueTimestamp', 'fatigueEnabled', 'weightSuggestionsEnabled', 'preferredRestSec',
    'peakXP', 'lifetimeStats', 'lifetimeStatsVersion', 'hasSeenLibrary',
    'sessionId', 'lastAdvanceDate', 'lastRestDayXPDate', 'endurancePhase', 'userAge',
    'userSex', 'custom_templates'
];

const PRIVATE_FIELD = /^(?:cryptographicIdentity|nostrKeys|supabaseKeys|supabaseSession|password|claim_?secret(?:_?hash)?|access_?token|refresh_?token|private_?key|secret_?key|sk|authorization|api_?key|dbConsent(?:Version)?|raid_sharing_consent|hasSocialConsent)$/i;

function portableData(source) {
    const data = {};
    for (const key of [...TRAINING_SETTINGS, 'logs', 'historicalLogs', 'customDbExercises', 'exerciseLibrary']) {
        if (Object.hasOwn(source, key)) data[key] = source[key];
    }
    if (data.customDbExercises) data.customDbExercises = restoreExercises(data);
    return JSON.parse(JSON.stringify(data, (key, value) =>
        PRIVATE_FIELD.test(key) || DANGEROUS_KEYS.has(key) ? undefined : value
    ));
}

function accountKeys(identity) {
    const pk = identity?.pubkey;
    const secret = identity?.supabaseKeys?.password;
    if (typeof pk !== 'string' || !/^[0-9a-f]{64}$/.test(pk) ||
        identity.nostrKeys?.pk !== pk || identity.supabaseKeys?.pk !== pk ||
        typeof secret !== 'string' || !/^[0-9a-f]{32}$/.test(secret)) {
        throw new Error('Account transfer requires a complete, matching identity.');
    }
    return {
        nostrKeys: { pk, sk: 'migrated_to_supabase' },
        supabaseKeys: { pk, password: secret }
    };
}

export async function createBackupJSON(source, transfer = null) {
    const data = portableData(source);
    data.gdprMetadata = { schemaVersion: '2', exportedAt: new Date().toISOString() };
    let json;
    if (transfer) {
        const { passphrase, stored } = transfer;
        if (typeof passphrase !== 'string' || passphrase.length < 12) {
            throw new Error('Use a passphrase of at least 12 characters.');
        }
        const pubkey = stored?.nostrKeys?.pk;
        const keys = accountKeys({
            pubkey,
            nostrKeys: stored?.nostrKeys,
            supabaseKeys: { pk: pubkey, ...stored?.supabaseKeys }
        });
        data.cryptographicIdentity = { pubkey, ...keys };
        json = JSON.stringify(await encryptBackupPayload(JSON.stringify(data), passphrase));
    } else {
        json = JSON.stringify(data, null, 2);
    }
    if (new TextEncoder().encode(json).length > MAX_BACKUP_BYTES) {
        throw new Error('Backup exceeds the 50MB limit.');
    }
    return json;
}

function restoreExercises(data) {
    const rows = data.customDbExercises ?? data.exerciseLibrary?.filter(ex => ex?.source === 'user') ?? [];
    if (!Array.isArray(rows) || rows.length > 1000) throw new Error('Invalid exercise library.');
    return rows.map(row => {
        if (typeof row?.name !== 'string' || !row.name.trim()) throw new Error('Invalid exercise.');
        if (typeof row.data !== 'string') return row;
        const exercise = safeParseBackupJSON(row.data);
        if (!exercise || typeof exercise !== 'object' || Array.isArray(exercise)) {
            throw new Error('Invalid exercise data.');
        }
        return { ...exercise, name: row.name, category: row.category, bodyPart: row.bodyPart };
    });
}

export async function readBackupJSON(json, passphrase) {
    let source = safeParseBackupJSON(json);
    const encrypted = source?.encrypted === true;
    if (encrypted) {
        if (typeof passphrase !== 'string' || passphrase.length < 12) {
            throw new Error('Use a passphrase of at least 12 characters.');
        }
        source = safeParseBackupJSON(await decryptBackupPayload(source, passphrase));
    }
    if (!Array.isArray(source?.logs) ||
        (source.historicalLogs !== undefined && !Array.isArray(source.historicalLogs))) {
        throw new Error('Backup must include a workout history.');
    }
    if (source.customDbExercises != null && !Array.isArray(source.customDbExercises)) {
        throw new Error('Invalid exercise library.');
    }
    const identity = encrypted ? accountKeys(source.cryptographicIdentity) : null;
    if (encrypted && (source.nostrKeys || source.supabaseKeys || source.supabaseSession)) {
        throw new Error('Conflicting account data.');
    }
    const data = validateAndSanitizeBackupData(portableData(source));
    const exercises = restoreExercises(data);
    for (const log of [...source.logs, ...(source.historicalLogs || [])]) {
        if (!log || typeof log !== 'object' || Array.isArray(log) ||
            !Array.isArray(log.sets) || log.sets.some(set => !set || typeof set !== 'object' || Array.isArray(set)) ||
            !Number.isFinite(Number(log.timestamp)) || Number(log.timestamp) <= 0 ||
            (log.exercise != null && typeof log.exercise !== 'string')) {
            throw new Error('Invalid workout history.');
        }
    }
    for (const key of ['user1RM', 'mheStates', 'program', 'drafts', 'lifetimeStats', 'fatigueParams', 'biologicalParams', 'fatiguePools']) {
        const value = source[key];
        if (value != null && (typeof value !== 'object' || Array.isArray(value))) {
            throw new Error('Invalid training settings.');
        }
    }
    const logs = [...data.logs, ...(data.historicalLogs || [])];
    if (logs.length !== source.logs.length + (source.historicalLogs?.length || 0)) {
        throw new Error('Invalid workout history.');
    }
    const settings = {};
    for (const key of TRAINING_SETTINGS) {
        if (data[key] !== undefined) settings[key] = data[key];
    }
    if (settings.onboardingStep == null && settings.program && Object.keys(settings.program).length) {
        settings.onboardingStep = 3;
    }
    return { settings, logs, exercises, identity };
}
