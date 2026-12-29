import { decodeGymAvatarToken, deserializeGymAvatarState, encodeGymAvatarToken } from './avatar/avatarStore.js';
import { IS_DEMO_MODE } from './demoSandbox.js';
import { createClient } from '@supabase/supabase-js';
import { authStorage, storage } from './storage.js';
import { getSimulatedTierProfiles, saveSimulatedRequest, isSimulatedPubkey, getSimulatedRequests } from './simulatedLifters.js';
import { getCurrentLeagueTier } from './leagueSystem.js';
import { Preferences } from '@capacitor/preferences';
import { CORE_EXERCISES } from './constants.js';
import { normalizeExerciseName, getExerciseFingerprint, isCoreExercise } from './helpers.js';
import { deriveMuscleVectorScalar } from './mhe/scalars.js';
import { prepareCommunityRoute } from './routeCompression.js';

// Replace these with the actual keys provided by the user
const SUPABASE_URL = 'https://uwfiyzkqoevhtrvmuxcf.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_W34yrHmdoKTQhmGqPfSJpA_zJFkhz-O';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, IS_DEMO_MODE ? {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { fetch: async () => { throw new Error('Cloud sync is disabled in the demo'); } }
} : authStorage ? { auth: { storage: authStorage } } : {});

let cachedPubkey = null;
let currentGymId = null;

// ============================================================================
// SECURITY & COMPLIANCE GUARDS: SANITIZATION, RATE LIMITING & STAT VALIDATION
// ============================================================================

const rateLimitBuckets = new Map();

/**
 * Sliding-window client-side rate limiter to prevent endpoint flooding.
 */
export function checkRateLimit(actionKey, cooldownMs = 1500) {
    const now = Date.now();
    const lastTime = rateLimitBuckets.get(actionKey) || 0;
    if (now - lastTime < cooldownMs) {
        return false;
    }
    rateLimitBuckets.set(actionKey, now);
    return true;
}

export function resetRateLimits() {
    rateLimitBuckets.clear();
}

/**
 * Strips PostgREST filter syntax delimiters (, . ( ) % * \ " ') to prevent filter injection
 * in `.or()` and `.ilike()` clauses.
 */
export function sanitizePostgrestFilterTerm(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw
        .replace(/[,().%\\*"'`;<>]/g, '')
        .replace(/[\r\n\t]/g, ' ')
        .trim()
        .slice(0, 64);
}

/**
 * Escapes SQL LIKE/ILIKE wildcards (%, _, \) and bounds length for search inputs.
 */
export function sanitizeLikeTerm(raw) {
    if (!raw || typeof raw !== 'string') return '';
    return raw
        .replace(/[\r\n\t]/g, ' ')
        .trim()
        .slice(0, 64)
        .replace(/[\\%_]/g, ch => `\\${ch}`);
}

/**
 * Strict validator for rank badge IDs (1-3 numeric digits only) to prevent image path traversal.
 */
export function sanitizeLogoId(val) {
    if (val === null || val === undefined) return '';
    const str = String(val).trim();
    return /^\d{1,3}$/.test(str) ? str : '';
}

function safeParseJsonObj(serialized) {
    return JSON.parse(serialized, (key, value) => {
        if (key === '__proto__' || key === 'constructor' || key === 'prototype') return undefined;
        return value;
    });
}

/**
 * Sanitizes and clamps incoming/outgoing `stats_payload` to prevent:
 * 1. Leaderboard spoofing (e.g., 50,000kg lifts, Infinity XP, negative values)
 * 2. Prototype pollution (`__proto__`, `constructor`, `prototype`)
 * 3. Accidental leakage of sensitive raw demographic PII (exact age, raw bodyweight, notes)
 */
export function sanitizeStatsPayload(rawStats) {
    if (!rawStats || typeof rawStats !== 'object' || Array.isArray(rawStats)) {
        return {};
    }

    const clampNum = (val, min, max, fallback = 0) => {
        const n = Number(val);
        if (!Number.isFinite(n)) return fallback;
        return Math.min(max, Math.max(min, n));
    };

    const cleanStr = (val, maxLen = 40, fallback = '') => {
        if (typeof val !== 'string') return fallback;
        return val.replace(/[\r\n\t<>]/g, '').trim().slice(0, maxLen);
    };

    const safe = Object.create(null);

    safe.name = cleanStr(rawStats.name, 30, 'Anonymous Lifter') || 'Anonymous Lifter';
    safe.xp = Math.round(clampNum(rawStats.xp, 0, 10_000_000, 0));
    safe.peakXP = Math.round(clampNum(rawStats.peakXP ?? safe.xp, 0, 10_000_000, safe.xp));
    safe.level = Math.round(clampNum(rawStats.level, 1, 500, 1));
    if (rawStats.relativeStrength && typeof rawStats.relativeStrength === 'object' && !Array.isArray(rawStats.relativeStrength)) {
        const cleanRS = {};
        for (const [k, v] of Object.entries(rawStats.relativeStrength).slice(0, 100)) {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            const cleanKey = cleanStr(k, 60, '');
            if (cleanKey && v && typeof v === 'object') {
                cleanRS[cleanKey] = {
                    ratio: Number(clampNum(v.ratio, 0, 15, 0).toFixed(2)),
                    weight: Number(clampNum(v.weight, 0, 600, 0).toFixed(1)),
                    reps: Math.round(clampNum(v.reps, 1, 200, 1))
                };
            }
        }
        safe.relativeStrength = cleanRS;
    } else {
        safe.relativeStrength = Number(clampNum(rawStats.relativeStrength, 0, 15, 0).toFixed(3));
    }
    safe.powerScore = Math.round(clampNum(rawStats.powerScore, 0, 250_000, 0));
    safe.monthlyPowerScore = Math.round(clampNum(rawStats.monthlyPowerScore, 0, 250_000, 0));
    safe.powerScore30 = Math.round(clampNum(rawStats.powerScore30, 0, 250_000, 0));
    safe.lifetimePowerScore = Math.round(clampNum(rawStats.lifetimePowerScore, 0, 50_000_000, 0));
    safe.totalWorkouts = Math.round(clampNum(rawStats.totalWorkouts, 0, 50_000, 0));
    safe.totalVolume = Math.round(clampNum(rawStats.totalVolume, 0, 500_000_000, 0));
    safe.lifetimeVolume = Math.round(clampNum(rawStats.lifetimeVolume ?? rawStats.totalVolume, 0, 500_000_000, 0));
    safe.tonnage = Math.round(clampNum(rawStats.tonnage ?? rawStats.totalVolume, 0, 500_000_000, 0));
    safe.hardSets = Math.round(clampNum(rawStats.hardSets, 0, 50_000, 0));
    safe.hardSets30 = Math.round(clampNum(rawStats.hardSets30, 0, 50_000, 0));
    safe.endurancePts = Math.round(clampNum(rawStats.endurancePts, 0, 1_000_000, 0));
    safe.lp = Math.round(clampNum(rawStats.lp, 0, 1_000_000, 0));
    safe.streak = Math.round(clampNum(rawStats.streak, 0, 5_000, 0));
    safe.adherence = Math.round(clampNum(rawStats.adherence, 0, 100, 100));
    safe.skippedDays = Math.round(clampNum(rawStats.skippedDays, 0, 365, 0));
    safe.mileage = Number(clampNum(rawStats.mileage, 0, 50_000, 0).toFixed(1));
    if (rawStats.mileages && typeof rawStats.mileages === 'object' && !Array.isArray(rawStats.mileages)) {
        const cleanTopMileages = {};
        for (const mod of ['run', 'cycle', 'swim', 'row', 'hike']) {
            if (rawStats.mileages[mod] !== undefined) {
                cleanTopMileages[mod] = Number(clampNum(rawStats.mileages[mod], 0, 50_000, 0).toFixed(1));
            }
        }
        safe.mileages = cleanTopMileages;
    }
    safe.leagueTier = cleanStr(rawStats.leagueTier || rawStats.competitiveTier, 24, 'Bronze') || 'Bronze';
    safe.competitiveTier = safe.leagueTier;
    safe.prestigeName = cleanStr(rawStats.prestigeName, 24, 'Bronze');
    safe.prestigeTier = Math.round(clampNum(rawStats.prestigeTier, 1, 10, 1));
    safe.prestigeColor = cleanStr(rawStats.prestigeColor, 32, '');
    safe.prestigeBorder = cleanStr(rawStats.prestigeBorder, 32, '');
    safe.logoId = sanitizeLogoId(rawStats.logoId);
    safe.species = cleanStr(rawStats.species, 32, '');
    safe.speciesIcon = cleanStr(rawStats.speciesIcon, 16, '');
    safe.rankName = cleanStr(rawStats.rankName, 32, '');
    safe.raidDamage = Math.round(clampNum(rawStats.raidDamage, 0, 10_000_000, 0));

    // Sanitize 1RM map (cap single lift 1RM at 600kg to block impossible spoofed lifts)
    if (rawStats.user1RM && typeof rawStats.user1RM === 'object' && !Array.isArray(rawStats.user1RM)) {
        const clean1RM = {};
        const entries = Object.entries(rawStats.user1RM).slice(0, 100);
        for (const [k, v] of entries) {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            const cleanKey = cleanStr(k, 60, '');
            if (cleanKey) {
                if (v && typeof v === 'object') {
                    clean1RM[cleanKey] = {
                        e1rm: Number(clampNum(v.e1rm ?? v.weight, 0, 600, 0).toFixed(1)),
                        weight: Number(clampNum(v.weight ?? v.e1rm, 0, 600, 0).toFixed(1)),
                        reps: Math.round(clampNum(v.reps, 1, 200, 1))
                    };
                } else {
                    clean1RM[cleanKey] = Number(clampNum(v, 0, 600, 0).toFixed(1));
                }
            }
        }
        safe.user1RM = clean1RM;
    }

    // Sanitize currentMonth / lastMonth summaries (combat damage, sets, points, volume)
    for (const monthField of ['currentMonth', 'lastMonth']) {
        const mObj = rawStats[monthField];
        if (mObj && typeof mObj === 'object' && !Array.isArray(mObj)) {
            const cleanMileages = {};
            if (mObj.mileages && typeof mObj.mileages === 'object' && !Array.isArray(mObj.mileages)) {
                for (const mod of ['run', 'cycle', 'swim', 'row', 'hike']) {
                    if (mObj.mileages[mod] !== undefined) {
                        cleanMileages[mod] = Number(clampNum(mObj.mileages[mod], 0, 50_000, 0).toFixed(1));
                    }
                }
            }
            safe[monthField] = {
                monthId: cleanStr(mObj.monthId, 10, ''),
                powerScore: Math.round(clampNum(mObj.powerScore, 0, 250_000, 0)),
                workouts: Math.round(clampNum(mObj.workouts, 0, 500, 0)),
                hardSets: Math.round(clampNum(mObj.hardSets, 0, 50_000, 0)),
                endurancePts: Math.round(clampNum(mObj.endurancePts, 0, 1_000_000, 0)),
                tonnage: Math.round(clampNum(mObj.tonnage, 0, 500_000_000, 0)),
                mileage: Number(clampNum(mObj.mileage, 0, 50_000, 0).toFixed(1)),
                mileages: cleanMileages,
                skips: Math.round(clampNum(mObj.skips, 0, 500, 0)),
                adherence: Math.round(clampNum(mObj.adherence, 0, 100, 100)),
                raidVictory: Boolean(mObj.raidVictory)
            };
        }
    }

    const gym = cleanGymSnapshot(rawStats.gym_avatar_state);
    if (gym) safe.gym_avatar_state = gym;

    // GDPR DATA MINIMIZATION: Explicitly ensure sensitive local demographics
    // (raw age, biological sex, raw bodyweight, workout notes, GPS coordinates) are NEVER included
    delete safe.userAge;
    delete safe.age;
    delete safe.userSex;
    delete safe.sex;
    delete safe.userBodyweight;
    delete safe.bodyweight;
    delete safe.logs;
    delete safe.notes;

    return { ...safe };
}


/**
 * Check whether the user has granted social/community sharing consent
 */
let isSessionVerified = false;
let identityInitPromise = null;
let localIdentityPromise = null;
let authListenerBound = false;
let mirrorQueue = Promise.resolve();
let deletionPromise = null;
let publicationQueue = Promise.resolve();
let deletionBlocked = false;

function identityPaused() {
    return deletionBlocked || globalThis.isRestoringBackup || globalThis.isResetting
        || globalThis.window?.isRestoringBackup || globalThis.window?.isResetting;
}

export async function isCloudDeletionPending() {
    return deletionBlocked || (await Preferences.get({ key: 'cloud_deletion_pending' })).value === 'true';
}

export async function hasCommunityOptIn() {
    if (identityPaused()) return false;
    try {
        const [consent, pending, restoring] = await Promise.all([
            Preferences.get({ key: 'raid_sharing_consent' }),
            isCloudDeletionPending(),
            Preferences.get({ key: 'backup_restore_pending' })
        ]);
        return !identityPaused() && consent.value === 'true' && !pending && restoring.value !== 'true';
    } catch {
        return false;
    }
}

// Consent permits the minimal membership request. Training sync additionally
// needs a fresh approval for this session. The server independently enforces it.
let approved = false;
export function setCommunityAccess(enabled) {
    approved = enabled === true;
}

export async function hasSocialConsent() {
    return approved && await hasCommunityOptIn() && approved;
}

export async function requestMembership(signal) {
    if (IS_DEMO_MODE || !await hasCommunityOptIn()) throw new Error('Opt-in required');
    const pubkey = await getIdentity();
    if (!pubkey || !isSessionVerified || signal.aborted || !await hasCommunityOptIn()) {
        throw new Error('Session unavailable');
    }
    const { data, error } = await supabase.rpc('request_community_membership', { p_pubkey: pubkey }).abortSignal(signal);
    if (error || !['pending', 'approved', 'suspended', 'rejected'].includes(data) || !await hasCommunityOptIn()) {
        throw new Error('Membership unavailable');
    }
    return { status: data, pubkey };
}

function bindAuthPersistenceListener() {
    if (authListenerBound) return;
    authListenerBound = true;
    supabase.auth.onAuthStateChange((event, session) => {
        if (identityPaused() || (!session?.refresh_token && event !== 'SIGNED_OUT')) return;
        // Never re-enter the Auth client from its own callback.
        mirrorQueue = mirrorQueue.then(async () => {
            if (!await hasCommunityOptIn()) return;
            const current = await storage.get() || {};
            if (identityPaused()) return;
            if (event === 'SIGNED_OUT') {
                if (!current.supabaseSession) return;
                delete current.supabaseSession;
                isSessionVerified = false;
            } else {
                if (!session.access_token || !current.nostrKeys?.pk) return;
                const subject = session.user?.user_metadata?.pubkey;
                if (subject && subject !== current.nostrKeys.pk) return;
                current.supabaseSession = {
                    access_token: session.access_token, refresh_token: session.refresh_token,
                    user_id: session.user?.id || null
                };
            }
            await storage.set(current);
        }).catch(() => console.warn('[Storage] Could not update the session mirror.'));
    });
}

async function drainIdentityWrites() {
    await Promise.all([localIdentityPromise, identityInitPromise, publicationQueue]);
    await mirrorQueue;
}

async function signOutAndVerify() {
    const current = await supabase.auth.getSession();
    if (current.error) throw current.error;
    if (current.data?.session) {
        const { error } = await supabase.auth.signOut({ scope: 'local' });
        if (error) throw error;
    }
    const check = await supabase.auth.getSession();
    if (check.error || check.data?.session !== null) throw new Error('Session removal could not be verified.');
    clearIdentityCache();
}

export async function prepareIdentityRestore() {
    if (!globalThis.isRestoringBackup && !globalThis.window?.isRestoringBackup) {
        throw new Error('Pause sync before restoring an account.');
    }
    if (await isCloudDeletionPending()) throw new Error('Complete pending account deletion first.');
    await drainIdentityWrites();
    await signOutAndVerify();
    const stored = await storage.get();
    if (stored?.supabaseSession) {
        delete stored.supabaseSession;
        await storage.set(stored);
    }
}

function getYearMonthIds(now = new Date()) {
    const d = now instanceof Date && !isNaN(now.getTime()) ? now : new Date();
    const year = d.getFullYear();
    const monthIdx = d.getMonth(); // 0..11
    const currentMonthId = `${year}-${String(monthIdx + 1).padStart(2, '0')}`;
    const prevMonthId = monthIdx === 0
        ? `${year - 1}-12`
        : `${year}-${String(monthIdx).padStart(2, '0')}`;
    return { currentMonthId, prevMonthId };
}

function extractYearMonthFromTimestamp(ts) {
    if (!ts || ts === 'simulated') return '';
    const d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Rolls over any stale cloud `stats_payload` into the active calendar month (`now`)
 * and reconciles live `league_standings` rows so friends & community lifters NEVER remain
 * stuck on last month's stats when they haven't opened the app since last month.
 */
export function normalizeStatsForCurrentMonth(rawStats, liveStanding = null, updatedAt = null, now = new Date()) {
    if (!rawStats || typeof rawStats !== 'object') return {};
    const { currentMonthId, prevMonthId } = getYearMonthIds(now);
    const nowMs = (now instanceof Date && !isNaN(now.getTime()) ? now : new Date()).getTime();

    const sp = { ...rawStats };
    const rawCurrentMonth = (sp.currentMonth && typeof sp.currentMonth === 'object') ? sp.currentMonth : null;
    const rawLastMonth = (sp.lastMonth && typeof sp.lastMonth === 'object') ? sp.lastMonth : null;

    const payloadMonthId = rawCurrentMonth?.monthId || extractYearMonthFromTimestamp(updatedAt || sp.updatedAt || sp._updated_at);
    const isPayloadFromPriorMonth = Boolean(payloadMonthId && payloadMonthId !== currentMonthId);

    const hasLiveStandingThisMonth = Boolean(liveStanding && liveStanding.month_id === currentMonthId);
    const livePoints = hasLiveStandingThisMonth ? Math.max(0, Math.round(Number(liveStanding.points) || 0)) : 0;
    const liveTier = liveStanding?.league_tier || sp.leagueTier || sp.competitiveTier || 'Bronze';

    const emptyMileages = { run: 0, cycle: 0, swim: 0, row: 0, hike: 0 };

    if (isPayloadFromPriorMonth) {
        // Archive previous calendar month into lastMonth (so MonthlyRecap & settlement remain accurate)
        let nextLastMonth;
        if (payloadMonthId === prevMonthId && rawCurrentMonth) {
            nextLastMonth = {
                ...rawCurrentMonth,
                monthId: prevMonthId
            };
        } else if (rawLastMonth?.monthId === prevMonthId) {
            nextLastMonth = { ...rawLastMonth };
        } else {
            nextLastMonth = {
                monthId: prevMonthId,
                powerScore: hasLiveStandingThisMonth ? Math.max(0, Math.round(Number(liveStanding.prev_month_points) || 0)) : 0,
                workouts: 0,
                hardSets: 0,
                endurancePts: 0,
                tonnage: 0,
                mileage: 0,
                mileages: { ...emptyMileages },
                skips: 0,
                adherence: 100,
                raidVictory: false
            };
        }

        // Check if rolling 30-day window has also completely elapsed
        const updatedMs = updatedAt && updatedAt !== 'simulated'
            ? Date.parse(updatedAt)
            : (Number(sp.updatedAt) || NaN);
        const isOlderThan30Days = Number.isFinite(updatedMs) && (nowMs - updatedMs) > 30 * 86400000;

        const rolled = {
            ...sp,
            leagueTier: liveTier,
            competitiveTier: liveTier,
            powerScore: livePoints,
            monthlyPowerScore: livePoints,
            hardSets: 0,
            endurancePts: 0,
            lp: 100,
            raidDamage: 0,
            currentMonth: {
                monthId: currentMonthId,
                powerScore: livePoints,
                workouts: 0,
                hardSets: 0,
                endurancePts: 0,
                tonnage: 0,
                mileage: 0,
                mileages: { ...emptyMileages },
                skips: 0,
                adherence: 100,
                raidVictory: false
            },
            lastMonth: nextLastMonth,
            _normalizedMonthId: currentMonthId
        };

        if (isOlderThan30Days) {
            rolled.powerScore30 = 0;
            rolled.hardSets30 = 0;
            rolled.tonnage = 0;
            rolled.mileage = 0;
            rolled.mileages = { ...emptyMileages };
            rolled.skippedDays = 0;
            rolled.adherence = 100;
        }

        if (hasLiveStandingThisMonth && liveStanding.updated_at) {
            rolled._standing_updated_at = liveStanding.updated_at;
        }
        return rolled;
    }

    // Payload is already in currentMonthId (or brand-new): reconcile with live league_standings if present
    const payloadScore = Math.max(
        0,
        Math.round(Number(rawCurrentMonth?.powerScore ?? sp.monthlyPowerScore ?? sp.powerScore ?? 0) || 0)
    );
    const mergedScore = hasLiveStandingThisMonth ? Math.max(payloadScore, livePoints) : payloadScore;

    const normalized = {
        ...sp,
        leagueTier: liveTier,
        competitiveTier: liveTier,
        powerScore: mergedScore,
        monthlyPowerScore: mergedScore,
        currentMonth: {
            workouts: 0,
            hardSets: Number(sp.hardSets) || 0,
            endurancePts: Number(sp.endurancePts) || 0,
            tonnage: 0,
            mileage: 0,
            mileages: { ...emptyMileages },
            skips: 0,
            adherence: 100,
            raidVictory: false,
            ...(rawCurrentMonth || {}),
            monthId: currentMonthId,
            powerScore: mergedScore
        },
        _normalizedMonthId: currentMonthId
    };

    if (hasLiveStandingThisMonth && liveStanding.updated_at) {
        normalized._standing_updated_at = liveStanding.updated_at;
    }
    return normalized;
}

// Discovery and rankings must never fall back to unmasked table reads.
async function maskedProfiles(self, { search = null, gymId = null, tier = null, limit = 100 } = {}) {
    const viewer = (self || await getLocalPubkey())?.trim().toLowerCase();
    if (!viewer || !await hasSocialConsent()) return { data: [], error: null };
    const filtered = Boolean(search || gymId || tier);
    const { data, error } = await supabase.rpc(filtered ? 'search_masked_profiles' : 'get_masked_profiles', {
        p_self_pubkey: viewer, p_limit: limit,
        ...(filtered ? { p_search: search, p_gym_id: gymId, p_tier: tier } : {})
    });
    if (error || !await hasSocialConsent()) return { data: [], error };
    return {
        data: (data || []).map(row => ({
            ...row,
            stats_payload: normalizeStatsForCurrentMonth(row.stats_payload, null, row.updated_at)
        })),
        error: null
    };
}

export async function getOwnGym(self) {
    if (!self) return null;
    const { data } = await maskedProfiles(self, { search: self, limit: 1 });
    return data.find(row => row.pubkey === self && row.gym_id && row.is_gym_visible) || null;
}

export async function getLocalPubkey() {
    if (identityPaused()) return null;
    if (cachedPubkey) return cachedPubkey;
    if (!localIdentityPromise) {
        localIdentityPromise = (async () => {
            const stored = await storage.get() || {};
            if (identityPaused()) return null;
            let key = stored.nostrKeys?.pk;
            if (!key) {
                if (stored.supabaseKeys || stored.supabaseSession) throw new Error('Incomplete account credentials.');
                const bytes = window.crypto.getRandomValues(new Uint8Array(32));
                key = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
                await storage.set({ ...stored, nostrKeys: { pk: key, sk: 'migrated_to_supabase' } });
            }
            cachedPubkey = key;
            return key;
        })().finally(() => { localIdentityPromise = null; });
    }
    return localIdentityPromise;
}

export async function getIdentity() {
    const localKey = await getLocalPubkey();
    if (!localKey || identityPaused()) return null;
    // PRIVACY GUARD: If the user has not explicitly consented to community games,
    // do NOT create an invisible session or touch Supabase auth! Return local pubkey only.
    const isConsented = await hasCommunityOptIn();
    if (!isConsented) {
        return cachedPubkey;
    }

    bindAuthPersistenceListener();

    if (isSessionVerified) {
        return cachedPubkey;
    }

    if (identityInitPromise) {
        return identityInitPromise;
    }

    identityInitPromise = (async () => {
        try {
            let latestStored = await storage.get() || {};
            const cleanPubkey = String(cachedPubkey || '').trim().toLowerCase();

            // 2. Ensure Persistent 32-char Cryptographic Device Claim Secret (stored alongside nostrKeys)
            let claimSecret = latestStored?.supabaseKeys?.password;
            if (!claimSecret) {
                const array = new Uint8Array(16);
                window.crypto.getRandomValues(array);
                claimSecret = Array.from(array, byte => byte.toString(16).padStart(2, '0')).join('');
                latestStored = {
                    ...latestStored,
                    supabaseKeys: {
                        ...(latestStored.supabaseKeys || {}),
                        password: claimSecret
                    }
                };
                await storage.set(latestStored);
            }

            let { data: { session } } = await supabase.auth.getSession();

            // 2b. Self-heal evicted WebView localStorage by restoring mirrored session from persistent storage
            if (!session && latestStored?.supabaseSession?.access_token && latestStored?.supabaseSession?.refresh_token) {
                try {
                    const { data: restored, error: restoreErr } = await supabase.auth.setSession({
                        access_token: latestStored.supabaseSession.access_token,
                        refresh_token: latestStored.supabaseSession.refresh_token
                    });
                    if (!restoreErr && restored?.session) {
                        session = restored.session;
                        console.log('[SUPABASE] Restored persistent auth session from storage mirror.');
                    }
                } catch (e) { }
            }

            // 2c. Validate existing session ONLY clearing if server explicitly confirms user/session was deleted (401/403).
            // NEVER call signOut() on transient offline/network fetch errors!
            if (session) {
                const { data: { user }, error: userError } = await supabase.auth.getUser();
                if (userError) {
                    const status = Number(userError.status) || 0;
                    const code = String(userError.code || '').toLowerCase();
                    const msg = String(userError.message || '').toLowerCase();
                    const isExplicitlyDeletedOrInvalid =
                        code === 'user_not_found' ||
                        code === 'session_not_found' ||
                        code === 'bad_jwt' ||
                        ((status === 401 || status === 403) && (msg.includes('user from sub claim in jwt does not exist') || msg.includes('user_not_found') || msg.includes('invalid claim')));

                    if (isExplicitlyDeletedOrInvalid) {
                        console.warn('[SUPABASE] Auth user no longer exists on server. Recreating session...', userError.message);
                        try { await supabase.auth.signOut(); } catch (e) { }
                        session = null;
                    } else {
                        // Offline or transient network error: preserve cached session & auth.uid()!
                        return cachedPubkey;
                    }
                } else if (user) {
                    // Ensure user_metadata carries pubkey & claim_secret so RLS is_pubkey_owner succeeds across UUID rotations
                    const metaPk = String(user.user_metadata?.pubkey || '').trim().toLowerCase();
                    const metaSecret = String(user.user_metadata?.claim_secret || '');
                    if ((metaPk && metaPk !== cleanPubkey) || (metaSecret && metaSecret !== claimSecret)) {
                        throw new Error('Existing session belongs to different account credentials.');
                    }
                    if (!metaPk || !metaSecret) {
                        try {
                            await supabase.auth.updateUser({
                                data: {
                                    ...user.user_metadata,
                                    pubkey: cleanPubkey,
                                    claim_secret: claimSecret
                                }
                            });
                            await supabase.auth.refreshSession();
                            const refreshed = await supabase.auth.getSession();
                            if (refreshed?.data?.session) session = refreshed.data.session;
                        } catch (metaErr) {
                            console.warn('[SUPABASE] Metadata claim sync warning:', metaErr?.message || metaErr);
                        }
                    }
                }
            }

            // 3. Create permanent anonymous session with embedded pubkey & claim_secret if no session exists
            if (!session) {
                if (!await hasCommunityOptIn()) return null;
                const { data: anonData, error: anonError } = await supabase.auth.signInAnonymously({
                    options: {
                        data: {
                            pubkey: cleanPubkey,
                            claim_secret: claimSecret
                        }
                    }
                });
                if (anonError) {
                    console.error('[SUPABASE] Anonymous session creation failed:', anonError);
                    throw anonError;
                }
                session = anonData?.session || null;
            }

            // 4. Mirror active session tokens into persistent storage so WebView localStorage eviction never rotates auth.uid()
            if (!identityPaused() && session?.access_token && session?.refresh_token) {
                try {
                    const cur = await storage.get() || {};
                    await storage.set({
                        ...cur,
                        supabaseSession: {
                            access_token: session.access_token,
                            refresh_token: session.refresh_token,
                            user_id: session.user?.id || null
                        }
                    });
                } catch (e) { }
                isSessionVerified = true;
            }
        } catch (authErr) {
            console.warn('[SUPABASE] Offline / Auth network check failed, using local identity:', authErr?.message || authErr);
        } finally {
            identityInitPromise = null;
        }
        return cachedPubkey;
    })();

    return identityInitPromise;
}

/**
 * Directly syncs the current user's monthly Rival Card score into `public.league_standings`.
 * Decoupled from `profiles.id` so it works immediately on app open and never gets blocked by
 * rotated anonymous auth UUIDs.
 */
export async function syncMyLeagueStanding(stats, explicitPubkey = null) {
    if (!stats || typeof stats !== 'object') return false;
    if (!await hasSocialConsent()) return false;
    try {
        const identityPubkey = await getIdentity();
        const pubkey = (explicitPubkey || (await getLocalPubkey()) || identityPubkey || '').trim().toLowerCase();
        if (!identityPubkey || pubkey !== identityPubkey || !await hasSocialConsent()) return false;

        const now = new Date();
        const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const sanitizedStats = sanitizeStatsPayload({
            ...stats,
            leagueTier: stats?.leagueTier || getCurrentLeagueTier()
        });
        let cleanName = sanitizedStats.name || 'Anonymous Lifter';
        if (cleanName === 'Lifter' || cleanName === 'Anonymous Lifter') {
            try {
                const { data: existingStanding } = await supabase
                    .from('league_standings')
                    .select('user_name')
                    .eq('pubkey', pubkey)
                    .eq('month_id', currentMonthId)
                    .maybeSingle();
                if (existingStanding?.user_name && existingStanding.user_name !== 'Lifter' && existingStanding.user_name !== 'Anonymous Lifter') {
                    cleanName = existingStanding.user_name;
                } else {
                    const { data: existingProf } = await supabase
                        .from('profiles')
                        .select('name')
                        .eq('pubkey', pubkey)
                        .maybeSingle();
                    if (existingProf?.name && existingProf.name !== 'Lifter' && existingProf.name !== 'Anonymous Lifter') {
                        cleanName = existingProf.name;
                    }
                }
            } catch (e) {}
        }
        const rivalCardPoints = Math.round(
            Number(
                sanitizedStats.currentMonth?.monthId === currentMonthId
                    ? (sanitizedStats.currentMonth?.powerScore ?? 0)
                    : (sanitizedStats.monthlyPowerScore ?? sanitizedStats.powerScore ?? 0)
            ) || 0
        );
        const prevMonthScore = Math.round(Number(sanitizedStats.lastMonth?.powerScore ?? 0) || 0);
        const leagueTier = sanitizedStats.leagueTier || 'Bronze';

        if (!await hasSocialConsent()) return false;
        const { error: lsErr } = await supabase.from('league_standings').upsert({
            pubkey,
            month_id: currentMonthId,
            user_name: cleanName,
            league_tier: leagueTier,
            points: rivalCardPoints,
            prev_month_points: prevMonthScore,
            species_icon: sanitizedStats.speciesIcon || '🏋️',
            rank_name: sanitizedStats.rankName || 'Lifter',
            logo_id: String(sanitizedStats.logoId || ''),
            updated_at: new Date().toISOString()
        }, { onConflict: 'pubkey,month_id' });

        if (lsErr && lsErr.code !== 'PGRST205' && !String(lsErr.message || '').includes('league_standings')) {
            console.warn('[SUPABASE] syncMyLeagueStanding warning:', lsErr);
            return false;
        }
        return !lsErr;
    } catch (e) {
        return false;
    }
}

const GYM_REMOVAL_KEY = 'pwa_gym_removal_pending';

export function hasPendingGymRemoval() {
    return localStorage.getItem(GYM_REMOVAL_KEY) === 'true';
}

// Record a privacy change before the first network call. Serialize publications
// so an older workout sync cannot put back a gym after a successful removal.
export async function publishStats(stats, gymDetails = undefined, isGymVisible = undefined) {
    if (identityPaused()) return false;
    try {
        if (gymDetails !== undefined) {
            if (!gymDetails || !isGymVisible) localStorage.setItem(GYM_REMOVAL_KEY, 'true');
            if (gymDetails) {
                localStorage.setItem('pwa_gym_details', JSON.stringify(gymDetails));
                localStorage.setItem('pwa_gym_visible', String(Boolean(isGymVisible)));
                if (isGymVisible) localStorage.removeItem(GYM_REMOVAL_KEY);
            } else {
                localStorage.removeItem('pwa_gym_details');
                localStorage.removeItem('pwa_gym_visible');
            }
        }
        publicationQueue = publicationQueue.then(() => publishCurrentStats(stats)).catch(() => false);
        return await publicationQueue;
    } catch {
        return false;
    }
}

async function publishCurrentStats(stats) {
    if (!await hasSocialConsent()) return false;
    const pubkey = (await getIdentity())?.trim().toLowerCase();
    if (!pubkey || !await hasSocialConsent()) return false;
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || (user.user_metadata?.pubkey && user.user_metadata.pubkey !== pubkey)) return false;

    // Prepare payload & sanitize display name and stats_payload (Anti-spoofing & GDPR minimization)
    let cachedSelfGymAvatar = null;
    try {
        const rawCachedGym = localStorage.getItem('gym_avatar_state_self_v1');
        cachedSelfGymAvatar = readCachedGymAvatarState(pubkey);
        if (!cachedSelfGymAvatar && rawCachedGym && !localStorage.getItem('gym_avatar_state_self_owner')) {
            cachedSelfGymAvatar = cleanGymSnapshot(safeParseJsonObj(rawCachedGym));
        }
    } catch (e) { }
    const sanitizedStats = sanitizeStatsPayload({
        ...stats,
        gym_avatar_state: stats?.gym_avatar_state || cachedSelfGymAvatar || undefined,
        leagueTier: stats?.leagueTier || getCurrentLeagueTier()
    });
    let cleanName = sanitizedStats.name || 'Anonymous Lifter';
    if (cleanName === 'Lifter' || cleanName === 'Anonymous Lifter') {
        const metaName = user?.user_metadata?.name || user?.user_metadata?.display_name || user?.user_metadata?.lifter_name;
        if (metaName && metaName !== 'Lifter' && metaName !== 'Anonymous Lifter') {
            cleanName = metaName;
            sanitizedStats.name = cleanName;
        } else {
            try {
                const { data: existingStanding } = await supabase
                    .from('league_standings')
                    .select('user_name')
                    .eq('pubkey', pubkey)
                    .limit(1)
                    .maybeSingle();
                if (existingStanding?.user_name && existingStanding.user_name !== 'Lifter' && existingStanding.user_name !== 'Anonymous Lifter') {
                    cleanName = existingStanding.user_name;
                    sanitizedStats.name = cleanName;
                } else {
                    const { data: existingProf } = await supabase
                        .from('profiles')
                        .select('name')
                        .eq('pubkey', pubkey)
                        .maybeSingle();
                    if (existingProf?.name && existingProf.name !== 'Lifter' && existingProf.name !== 'Anonymous Lifter') {
                        cleanName = existingProf.name;
                        sanitizedStats.name = cleanName;
                    }
                }
            } catch (e) {}
        }
    }
    const rivalCardPoints = Math.round(
        Number(
            sanitizedStats.currentMonth?.powerScore ??
            sanitizedStats.monthlyPowerScore ??
            sanitizedStats.powerScore ??
            0
        ) || 0
    );
    const leagueTier = sanitizedStats.leagueTier || 'Bronze';

    const payload = {
        id: user.id, // Supabase UUID
        pubkey: pubkey, // Public identifier for friends to add
        name: cleanName,
        stats_payload: sanitizedStats,
        updated_at: new Date().toISOString()
    };

    const removingGym = hasPendingGymRemoval();
    const gym = removingGym ? null : safeParseJsonObj(localStorage.getItem('pwa_gym_details'));
    if (removingGym || gym?.id) {
        const visible = !removingGym && localStorage.getItem('pwa_gym_visible') === 'true';
        payload.gym_id = visible ? gym.id : null;
        payload.gym_name = visible ? gym.name : null;
        payload.is_gym_visible = visible;
    }
    payload.power_score = rivalCardPoints;
    payload.league_tier = leagueTier;
    payload.level = sanitizedStats.level || 1;

    try {
        if (!await hasSocialConsent()) return false;
        // ON CONFLICT would require SELECT on the private gym columns. An
        // owner-scoped UPDATE also handles recovery under a rotated Auth UUID.
        const update = () => supabase.from('profiles').update(payload).eq('pubkey', pubkey).select('pubkey');
        let result = await update();
        if (!result.error && result.data?.length === 0 && await hasSocialConsent()) {
            result = await supabase.from('profiles').insert(payload).select('pubkey');
            if (result.error?.code === '23505' && await hasSocialConsent()) result = await update();
        }
        if (result.error || result.data?.length !== 1 || result.data[0]?.pubkey !== pubkey) return false;
        if (removingGym) {
            localStorage.removeItem(GYM_REMOVAL_KEY);
            window.dispatchEvent?.(new Event('gym-visibility-updated'));
        }
        if ('gym_id' in payload) currentGymId = payload.gym_id;
        if (!await hasSocialConsent()) return false;
        await syncMyLeagueStanding(stats, pubkey);

        // Also update auth user metadata if authenticated (never overwrite with generic defaults)
        if (user && cleanName && cleanName !== 'Anonymous Lifter' && cleanName !== 'Lifter') {
            await supabase.auth.updateUser({
                data: { name: cleanName, display_name: cleanName, lifter_name: cleanName }
            }).catch(e => console.warn("[SUPABASE] auth.updateUser sync warning:", e));
        }

        return true;
    } catch (netErr) {
        console.warn("[SUPABASE] publishStats offline/network exception:", netErr.message || netErr);
        return false;
    }
}

/**
 * Directly update the user's name on Supabase (both auth.users metadata and profiles table)
 * @param {string} newName - The new lifter handle
 * @returns {Promise<{ success: boolean, error?: string }>}
 */
export async function updateCloudProfileName(newName) {
    if (!await hasSocialConsent()) {
        return { success: false, skipped: true };
    }
    if (!newName || typeof newName !== 'string' || !newName.trim()) {
        return { success: false, error: 'Name cannot be empty' };
    }

    const cleanName = newName.replace(/[\r\n\t]/g, ' ').trim().slice(0, 30);
    const myPubkey = await getIdentity();
    if (!myPubkey || !await hasSocialConsent()) return { success: false };

    try {
        const { data: { user } } = await supabase.auth.getUser();

        if (!user || (user.user_metadata?.pubkey && user.user_metadata.pubkey !== myPubkey)) return { success: false };
        // 1. Update Supabase Auth user_metadata (shows in Supabase Dashboard -> Authentication -> Users)
        if (user) {
            try {
                await supabase.auth.updateUser({
                    data: {
                        name: cleanName,
                        display_name: cleanName,
                        lifter_name: cleanName
                    }
                });
                console.log("[SUPABASE] Updated auth user metadata display name to:", cleanName);
            } catch (authErr) {
                console.warn("[SUPABASE] auth.updateUser warning:", authErr);
            }
        }

        // 2. Update Supabase 'profiles' table (both by id and by pubkey)
        const nowIso = new Date().toISOString();
        let profileUpdated = false;

        // Try updating existing row by user.id if user exists
        if (user?.id) {
            const { data, error: idUpdateErr } = await supabase
                .from('profiles')
                .update({
                    name: cleanName,
                    updated_at: nowIso
                })
                .eq('id', user.id)
                .select('id');

            if (!idUpdateErr && data && data.length > 0) {
                profileUpdated = true;
                console.log("[SUPABASE] Updated profiles table by user.id:", user.id, "to", cleanName);
            }
        }

        // Also update by pubkey to ensure consistency across legacy and current profiles
        if (myPubkey) {
            const { data, error: pkUpdateErr } = await supabase
                .from('profiles')
                .update({
                    name: cleanName,
                    updated_at: nowIso
                })
                .eq('pubkey', myPubkey)
                .select('pubkey');

            if (!pkUpdateErr && data && data.length > 0) {
                profileUpdated = true;
                console.log("[SUPABASE] Updated profiles table by pubkey:", myPubkey, "to", cleanName);
            }
        }

        // If row doesn't exist yet in profiles, upsert it
        if (!profileUpdated && user?.id && myPubkey) {
            const { error: upsertErr } = await supabase
                .from('profiles')
                .upsert({
                    id: user.id,
                    pubkey: myPubkey,
                    name: cleanName,
                    updated_at: nowIso
                }, { onConflict: 'id' });

            if (upsertErr) {
                console.warn("[SUPABASE] profiles upsert warning:", upsertErr);
            } else {
                profileUpdated = true;
                console.log("[SUPABASE] Upserted new profile with name:", cleanName);
            }
        }

        return { success: profileUpdated };
    } catch (err) {
        console.error("[SUPABASE] updateCloudProfileName failed:", err);
        return { success: false, error: err.message || err };
    }
}

/**
 * Resolves a lifter's display name prioritizing:
 * 1. Locally saved friend name (if not generic/masked/truncated)
 * 2. Unmasked cloud name from Supabase (if not 'Anonymous Lifter')
 * 3. Fallback to local name if available
 * 4. Fallback to simulated lifter name if known system bot
 * 5. Fallback to 'Anonymous Lifter'
 */
export function clearIdentityCache() {
    approved = false;
    cachedPubkey = null;
    currentGymId = null;
    isSessionVerified = false;
    identityInitPromise = null;
}

/**
 * Resolves a lifter's display name:
 * 1. Current user -> 'You' or their name
 * 2. Friend in local friends roster or acceptedPubkeys -> Friend's real name or local nickname
 * 3. Non-friend in league standings -> 'Anonymous Lifter'
 */
export function resolveLifterName(pubkey, cloudName, localFriends = [], acceptedPubkeys = []) {
    if (!pubkey) return 'Anonymous Lifter';
    const pkLower = pubkey.toLowerCase().trim();

    // Current user safeguard
    if (cachedPubkey && pkLower === cachedPubkey.toLowerCase().trim()) {
        return (cloudName && cloudName.trim() && cloudName !== 'Anonymous Lifter') ? cloudName.trim() : 'You';
    }

    // Simulated lifters: always return their simulated name (or cloudName if present)
    if (isSimulatedPubkey(pubkey)) {
        if (cloudName && cloudName.trim() && cloudName !== 'Anonymous Lifter') {
            return cloudName.trim();
        }
        const sim = getSimulatedTierProfiles().find(s => (s.pubkey || '').toLowerCase() === pkLower);
        if (sim?.name) return sim.name;
    }

    const local = (Array.isArray(localFriends) ? localFriends : []).find(
        f => (f?.pubkey || '').toLowerCase().trim() === pkLower
    );
    const isAccepted = Boolean(
        local ||
        (Array.isArray(acceptedPubkeys) && acceptedPubkeys.some(k => String(k || '').toLowerCase().trim() === pkLower))
    );

    // If NOT added as a friend, always show as Anonymous Lifter in global leaderboards/standings
    if (!isAccepted) {
        return 'Anonymous Lifter';
    }

    const localName = local?.name?.trim();
    const isLocalReal = localName && localName !== 'Anonymous Lifter' && localName !== 'Lifter' && !localName.endsWith('...');
    const isCloudReal = cloudName && cloudName.trim() && cloudName.trim() !== 'Anonymous Lifter' && cloudName.trim() !== 'Lifter' && !cloudName.trim().endsWith('...');

    // 1. Always prefer the friend's chosen cloud name from Supabase when available
    if (isCloudReal) {
        return cloudName.trim();
    }

    // 2. Fallback to locally cached real name if cloud is temporarily 'Lifter' or offline
    if (isLocalReal) {
        return localName;
    }

    // 3. Fallback to any non-anonymous cloud/local name or 'Lifter'
    if (cloudName && cloudName.trim() && cloudName.trim() !== 'Anonymous Lifter') {
        return cloudName.trim();
    }
    if (localName && localName !== 'Anonymous Lifter') {
        return localName;
    }

    return 'Lifter';
}

/**
 * Fetch stats for specific friends based on their pubkeys with delta caching.
 * Only downloads full stats_payload for friends whose updated_at timestamp is newer than cached.
 */
export async function syncFriends(pubkeys, localFriends = [], cachedFriendsStats = {}) {
    if (!await hasSocialConsent()) return {};
    if (!pubkeys || pubkeys.length === 0) return {};

    const rawCache = (cachedFriendsStats && typeof cachedFriendsStats === 'object' && !Array.isArray(cachedFriendsStats))
        ? cachedFriendsStats
        : {};

    const realPubkeys = pubkeys.filter(pk => !isSimulatedPubkey(pk));
    const simPubkeys = pubkeys.filter(pk => isSimulatedPubkey(pk));

    const results = {};

    if (realPubkeys.length > 0) {
        const { currentMonthId } = getYearMonthIds();
        // Step 1: Lightweight probe for metadata and updated_at + current-month league_standings
        const [{ data: metaList, error: metaErr }, { data: standingsList }] = await Promise.all([
            supabase
                .from('profiles')
                .select('pubkey, name, updated_at')
                .in('pubkey', realPubkeys),
            supabase
                .from('league_standings')
                .select('pubkey, month_id, user_name, points, prev_month_points, league_tier, updated_at')
                .in('pubkey', realPubkeys)
                .order('updated_at', { ascending: false })
        ]);

        const standingsNameMap = new Map();
        const currentMonthStandingsMap = new Map();
        (standingsList || []).forEach(s => {
            const pkClean = (s.pubkey || '').trim().toLowerCase();
            if (!pkClean) return;
            if (s.user_name && s.user_name !== 'Lifter' && s.user_name !== 'Anonymous Lifter' && !standingsNameMap.has(pkClean)) {
                standingsNameMap.set(pkClean, s.user_name);
            }
            if (s.month_id === currentMonthId && !currentMonthStandingsMap.has(pkClean)) {
                currentMonthStandingsMap.set(pkClean, s);
            }
        });

        if (metaErr) {
            console.error("[SUPABASE] Sync Friends Probe Error:", metaErr);
        }

        const stalePubkeys = [];
        const metaMap = new Map();

        (metaList || []).forEach(p => {
            const pkClean = (p.pubkey || '').trim().toLowerCase();
            metaMap.set(pkClean, p);
            const cached = rawCache[p.pubkey] || rawCache[pkClean];
            const liveStanding = currentMonthStandingsMap.get(pkClean) || null;
            // Reuse delta cache ONLY if profile timestamp matches, cache is full (not a lightweight stub), AND normalized for currentMonthId
            const hasMonthHardSets = cached?.currentMonth && cached.currentMonth.hardSets !== undefined;
            const isSameMonthCache = cached?._normalizedMonthId === currentMonthId;
            if (cached && !cached._isLightweightStub && cached._updated_at && p.updated_at && cached._updated_at === p.updated_at && hasMonthHardSets && isSameMonthCache) {
                const local = Array.isArray(localFriends)
                    ? localFriends.find(f => (f?.pubkey || '').toLowerCase().trim() === pkClean)
                    : null;
                const localName = local?.name?.trim();
                const standingName = standingsNameMap.get(pkClean);
                const isCloudReal = p.name && p.name !== 'Anonymous Lifter' && p.name !== 'Lifter' && !p.name.endsWith('...');
                const isStandingReal = standingName && standingName !== 'Anonymous Lifter' && standingName !== 'Lifter';
                const isLocalReal = localName && localName !== 'Anonymous Lifter' && localName !== 'Lifter' && !localName.endsWith('...');
                const unmaskedName = isCloudReal
                    ? p.name
                    : (isStandingReal
                        ? standingName
                        : (isLocalReal
                            ? localName
                            : (p.name && p.name !== 'Anonymous Lifter'
                                ? p.name
                                : (cached.name || localName || 'Lifter'))));

                const normalizedCached = normalizeStatsForCurrentMonth(cached, liveStanding, p.updated_at);
                results[p.pubkey] = {
                    ...normalizedCached,
                    name: unmaskedName,
                    _updated_at: p.updated_at
                };
            } else {
                // Stale, month rolled over, or not in cache: mark for full stats fetch
                stalePubkeys.push(p.pubkey);
            }
        });

        // Any requested real pubkey not found in metadata probe also needs to be checked or skipped
        realPubkeys.forEach(pk => {
            const pkClean = (pk || '').trim().toLowerCase();
            if (!metaMap.has(pkClean) && !results[pk]) {
                stalePubkeys.push(pk);
            }
        });

        let offline = Boolean(metaErr && !metaErr.code);
        // Step 2: Fetch full payload ONLY for stale pubkeys
        if (stalePubkeys.length > 0) {
            console.log(`[SUPABASE] Delta fetch: downloading stats_payload for ${stalePubkeys.length}/${realPubkeys.length} friends`);
            const { data: freshProfiles, error: fetchErr } = await supabase
                .from('profiles')
                .select('pubkey, name, stats_payload, updated_at')
                .in('pubkey', stalePubkeys);

            offline = Boolean(fetchErr && !fetchErr.code);
            if (fetchErr) {
                console.error("[SUPABASE] Sync Friends Fetch Error:", fetchErr);
            }

            (freshProfiles || []).forEach(profile => {
                if (profile.stats_payload) {
                    const pkClean = (profile.pubkey || '').toLowerCase().trim();
                    const liveStanding = currentMonthStandingsMap.get(pkClean) || null;
                    const local = Array.isArray(localFriends)
                        ? localFriends.find(f => (f?.pubkey || '').toLowerCase().trim() === pkClean)
                        : null;
                    const localName = local?.name?.trim();
                    const standingName = standingsNameMap.get(pkClean);
                    const isProfReal = profile.name && profile.name !== 'Anonymous Lifter' && profile.name !== 'Lifter' && !profile.name.endsWith('...');
                    const isStandingReal = standingName && standingName !== 'Anonymous Lifter' && standingName !== 'Lifter';
                    const isPayloadReal = profile.stats_payload?.name && profile.stats_payload.name !== 'Anonymous Lifter' && profile.stats_payload.name !== 'Lifter' && !profile.stats_payload.name.endsWith('...');
                    const isLocalReal = localName && localName !== 'Anonymous Lifter' && localName !== 'Lifter' && !localName.endsWith('...');
                    const unmaskedName = isProfReal
                        ? profile.name
                        : (isStandingReal
                            ? standingName
                            : (isPayloadReal
                                ? profile.stats_payload.name
                                : (isLocalReal
                                    ? localName
                                    : (profile.name && profile.name !== 'Anonymous Lifter'
                                        ? profile.name
                                        : (localName || 'Lifter')))));

                    const normalizedFresh = normalizeStatsForCurrentMonth(profile.stats_payload, liveStanding, profile.updated_at);
                    results[profile.pubkey] = {
                        ...normalizedFresh,
                        name: unmaskedName,
                        _updated_at: profile.updated_at
                    };
                }
            });
        }

        // Step 2.5: Resilient Offline / Standings-Only Fallback
        // If network queries failed, user is offline, or friend only has a league_standings row, preserve normalized stats
        realPubkeys.forEach(pk => {
            const pkClean = (pk || '').trim().toLowerCase();
            if (!results[pk] && !results[pkClean]) {
                const liveStanding = currentMonthStandingsMap.get(pkClean) || null;
                const cached = rawCache[pk] || rawCache[pkClean];
                const local = Array.isArray(localFriends)
                    ? localFriends.find(f => (f?.pubkey || '').toLowerCase().trim() === pkClean)
                    : null;
                const localName = local?.name?.trim();
                const standingName = standingsNameMap.get(pkClean);
                const isLocalCustom = localName && localName !== 'Anonymous Lifter' && !localName.endsWith('...');
                if (cached && offline) {
                    const normalizedOffline = normalizeStatsForCurrentMonth(cached, liveStanding, cached._updated_at || null);
                    results[pk] = {
                        ...normalizedOffline,
                        name: isLocalCustom ? localName : (standingName || cached.name || localName || 'Lifter')
                    };
                } else if (liveStanding) {
                    results[pk] = normalizeStatsForCurrentMonth(
                        {
                            name: isLocalCustom ? localName : (standingName || localName || 'Lifter'),
                            leagueTier: liveStanding.league_tier || 'Bronze'
                        },
                        liveStanding,
                        liveStanding.updated_at
                    );
                }
            }
        });
    }

    // Step 3: Populate simulated profiles if requested
    simPubkeys.forEach(pk => {
        const pkLower = (pk || '').toLowerCase().trim();
        if (!results[pk]) {
            const sim = getSimulatedTierProfiles().find(s => (s.pubkey || '').toLowerCase().trim() === pkLower);
            if (sim?.stats) {
                const local = Array.isArray(localFriends)
                    ? localFriends.find(f => (f?.pubkey || '').toLowerCase().trim() === pkLower)
                    : null;
                const localName = local?.name?.trim();
                const isLocalCustom = localName && localName !== 'Anonymous Lifter' && !localName.endsWith('...');
                results[pk] = {
                    ...sim.stats,
                    name: isLocalCustom ? localName : sim.name,
                    _updated_at: 'simulated'
                };
            }
        }
    });

    return results;
}

/**
 * Fetch all users (except self) at the specified Gym who opted in to visibility
 */
export async function getGymClan(gymId, selfPubkey) {
    if (!await hasSocialConsent()) return [];
    if (!gymId) return [];

    if (import.meta.env?.DEV) {
        console.log(`[SUPABASE] Fetching clan members for gym: ${gymId}`);
    }
    const { data, error } = await maskedProfiles(selfPubkey, { gymId, limit: 200 });

    if (error) {
        console.error("[SUPABASE] Gym Clan Fetch Error:", error);
        return [];
    }

    // Filter out self and return formatted list
    return (data || [])
        .filter(p => p.pubkey && p.pubkey !== selfPubkey)
        .map(p => ({
            pubkey: p.pubkey,
            name: p.name || 'Anonymous Lifter',
            powerScore: p.power_score ?? p.stats_payload?.powerScore ?? 0,
            ...(p.stats_payload || {})
        }));
}



/**
 * Search profiles by name or pubkey
 */
export async function searchProfiles(searchTerm, selfPubkey = null, userStats = null) {
    if (!await hasSocialConsent()) return [];
    if (!searchTerm || typeof searchTerm !== 'string' || !searchTerm.trim()) return [];
    if (!checkRateLimit('searchProfiles', 50)) return [];

    const rawTerm = searchTerm.trim().slice(0, 64);
    const safeTerm = sanitizePostgrestFilterTerm(rawTerm);
    if (!safeTerm) return [];

    const myPubkey = selfPubkey || await getLocalPubkey().catch(() => null);
    const lowerTerm = safeTerm.toLowerCase();

    try {
        const { data, error } = await maskedProfiles(myPubkey, { search: safeTerm, limit: 25 });

        if (error) {
            console.error('[SUPABASE] searchProfiles error:', error);
        }

        const myPkClean = (myPubkey || '').trim().toLowerCase();
        const cloudMatches = (data || [])
            .filter(p => (p.pubkey || '').trim().toLowerCase() !== myPkClean && p.name !== 'Deleted Lifter')
            .map(p => {
                const sp = p.stats_payload || {};
                const pTier = p.league_tier || sp.leagueTier || sp.competitiveTier || 'Bronze';
                return {
                    pubkey: p.pubkey,
                    name: p.name || sp.name || 'Anonymous Lifter',
                    tierName: pTier,
                    leagueTier: pTier,
                    score: p.power_score ?? sp.monthlyPowerScore ?? sp.powerScore ?? 0,
                    stats: sp
                };
            });

        // Include simulated profiles matching the search term
        const simMatches = getSimulatedTierProfiles(userStats)
            .filter(p => (p.name || '').toLowerCase().includes(lowerTerm) || (p.pubkey || '').toLowerCase().includes(lowerTerm))
            .map(p => ({
                pubkey: p.pubkey,
                name: p.name,
                tierName: p.tierName || p.leagueTier || 'Bronze',
                leagueTier: p.tierName || p.leagueTier || 'Bronze',
                stats: p.stats
            }));

        // Combine and deduplicate by pubkey
        const combined = [...cloudMatches];
        const seen = new Set(cloudMatches.map(c => (c.pubkey || '').trim().toLowerCase()));
        simMatches.forEach(sm => {
            const smClean = (sm.pubkey || '').trim().toLowerCase();
            if (!seen.has(smClean) && smClean !== myPkClean) {
                combined.push(sm);
                seen.add(smClean);
            }
        });

        // Exact match prioritization: profiles matching search term exactly appear at top
        combined.sort((a, b) => {
            const aExact = (a.name || '').toLowerCase() === lowerTerm ? 1 : 0;
            const bExact = (b.name || '').toLowerCase() === lowerTerm ? 1 : 0;
            return bExact - aExact;
        });

        return combined;
    } catch (err) {
        console.error('[SUPABASE] searchProfiles exception:', err);
        return [];
    }
}

/**
 * Fetch recommended/discoverable profiles for the user when the search bar is empty.
 * Returns active peers from user's division and community members,
 * excluding self and already-connected friends.
 */
export async function getRecommendedProfiles(selfPubkey = null, userStats = null, excludePubkeys = []) {
    if (!await hasSocialConsent()) return [];
    const myPubkey = selfPubkey || await getLocalPubkey().catch(() => null);
    const myPkClean = (myPubkey || '').trim().toLowerCase();
    const excludeSet = new Set((excludePubkeys || []).map(k => (k || '').trim().toLowerCase()));
    if (myPkClean) excludeSet.add(myPkClean);

    const userTier = (userStats?.leagueTier || userStats?.competitiveTier || 'Bronze').toLowerCase();

    try {
        // 1. Fetch recent real cloud profiles using fast lightweight column projection
        const { data, error } = await maskedProfiles(myPubkey, { limit: 50 });

        if (error) {
            console.warn('[SUPABASE] getRecommendedProfiles cloud query warning:', error);
        }

        const cloudProfiles = (data || [])
            .filter(p => {
                if (!p.pubkey || isSimulatedPubkey(p.pubkey) || p.name === 'Deleted Lifter') return false;
                const pk = (p.pubkey || '').trim().toLowerCase();
                return !excludeSet.has(pk);
            })
            .map(p => {
                const sp = p.stats_payload || {};
                const pTier = p.league_tier || sp.leagueTier || sp.competitiveTier || 'Bronze';
                return {
                    pubkey: p.pubkey,
                    name: p.name || sp.name || 'Anonymous Lifter',
                    tierName: pTier,
                    leagueTier: pTier,
                    score: p.power_score ?? sp.monthlyPowerScore ?? sp.powerScore ?? 0,
                    stats: sp,
                    isSim: false
                };
            });

        // 2. Fetch simulated lifters matching user's tier
        const simProfiles = getSimulatedTierProfiles(userStats)
            .filter(s => {
                const pk = (s.pubkey || '').trim().toLowerCase();
                return !excludeSet.has(pk);
            })
            .map(s => ({
                pubkey: s.pubkey,
                name: s.name,
                tierName: s.tierName || s.leagueTier || 'Bronze',
                leagueTier: s.tierName || s.leagueTier || 'Bronze',
                stats: s.stats,
                isSim: true
            }));

        // Prioritize same-division peers first
        const combined = [...cloudProfiles, ...simProfiles];
        combined.sort((a, b) => {
            const aMine = (a.leagueTier || '').toLowerCase() === userTier ? 1 : 0;
            const bMine = (b.leagueTier || '').toLowerCase() === userTier ? 1 : 0;
            return bMine - aMine;
        });

        return combined.slice(0, 10);
    } catch (err) {
        console.error('[SUPABASE] getRecommendedProfiles exception:', err);
        return [];
    }
}

/**
 * Validate pubkey format (hex string)
 */
export function isValidPubkey(key) {
    return typeof key === 'string' && key.length === 64 && /^[0-9a-fA-F]+$/.test(key);
}

/**
 * Fetch lifters belonging to a league tier (Bronze, Silver, Gold, etc.) or all tiers ('all')
 */
export async function getTierLifters(tierName = 'all', selfPubkey = null, limit = 50, userStats = null) {
    if (!await hasSocialConsent()) return [];
    const myPubkey = selfPubkey || await getLocalPubkey().catch(() => null);
    const cleanMyPk = (myPubkey || '').trim().toLowerCase();
    try {
        const { data, error } = await maskedProfiles(myPubkey, { tier: tierName?.toLowerCase() === 'all' ? null : tierName, limit: 200 });

        if (error) {
            console.error('[SUPABASE] getTierLifters error:', error);
            return [];
        }

        const normalizedTier = (tierName || 'all').toLowerCase();
        const isAll = normalizedTier === 'all';

        const cloudLifters = (data || [])
            .filter(p => {
                if (!p.pubkey || (p.pubkey || '').trim().toLowerCase() === cleanMyPk || isSimulatedPubkey(p.pubkey) || p.name === 'Deleted Lifter') return false;
                if (isAll) return true;
                const pTier = (p.league_tier || p.stats_payload?.leagueTier || p.stats_payload?.competitiveTier || 'Bronze').toLowerCase();
                return pTier.includes(normalizedTier) || normalizedTier.includes(pTier);
            })
            .map(p => {
                const sp = p.stats_payload || {};
                const pTier = p.league_tier || sp.leagueTier || sp.competitiveTier || 'Bronze';
                return {
                    pubkey: p.pubkey,
                    name: p.name || sp.name || 'Anonymous Lifter',
                    tierName: pTier,
                    leagueTier: pTier,
                    score: p.power_score ?? sp.monthlyPowerScore ?? sp.powerScore ?? 0,
                    stats: sp
                };
            });

        const simLifters = getSimulatedTierProfiles(userStats)
            .filter(p => isAll || (p.tierName || p.leagueTier || '').toLowerCase() === normalizedTier)
            .map(p => ({
                pubkey: p.pubkey,
                name: p.name,
                tierName: p.tierName || p.leagueTier || 'Bronze',
                leagueTier: p.tierName || p.leagueTier || 'Bronze',
                score: p.score ?? p.stats?.monthlyPowerScore ?? p.stats?.powerScore ?? 0,
                stats: p.stats
            }));

        const combined = [...cloudLifters];
        const seen = new Set(cloudLifters.map(l => (l.pubkey || '').trim().toLowerCase()));
        simLifters.forEach(sl => {
            const slClean = (sl.pubkey || '').trim().toLowerCase();
            if (!seen.has(slClean) && slClean !== cleanMyPk) {
                combined.push(sl);
                seen.add(slClean);
            }
        });

        return combined.slice(0, limit);
    } catch (err) {
        console.error('[SUPABASE] getTierLifters exception:', err);
        return [];
    }
}

/**
 * Fetch all global profiles across all tiers for global ranking.
 * First checks the dedicated `league_standings` table for exact, non-manipulated monthly scores.
 * Gracefully falls back to `profiles` if the dedicated table hasn't been migrated yet.
 */
export async function getGlobalTierProfiles(userStats = null) {
    if (!await hasSocialConsent()) return getSimulatedTierProfiles(userStats);
    try {
        const myPubkey = await getLocalPubkey().catch(() => null);
        const cleanMyPubkey = (myPubkey || '').trim().toLowerCase();
        const { currentMonthId } = getYearMonthIds();

        if (!cleanMyPubkey) return getSimulatedTierProfiles(userStats);
        const [standingsOutcome, profilesOutcome] = await Promise.all([
            supabase.rpc('get_masked_league_standings', {
                p_self_pubkey: cleanMyPubkey, p_month_id: currentMonthId, p_limit: 200
            }),
            maskedProfiles(myPubkey, { limit: 200 })
        ]);
        if (!await hasSocialConsent()) return getSimulatedTierProfiles(userStats);

        const mergedRealByPk = new Map();

        if (!standingsOutcome.error && Array.isArray(standingsOutcome.data)) {
            standingsOutcome.data
                .filter(s => s.pubkey && !isSimulatedPubkey(s.pubkey) && s.pubkey.trim().toLowerCase() !== cleanMyPubkey && s.user_name !== 'Deleted Lifter')
                .forEach(s => {
                    const pkClean = s.pubkey.trim().toLowerCase();
                    const tierName = s.league_tier || 'Bronze';
                    const score = Math.max(0, Math.round(Number(s.points) || 0));
                    mergedRealByPk.set(pkClean, {
                        pubkey: s.pubkey,
                        name: s.user_name || 'Anonymous Lifter',
                        tierName,
                        leagueTier: tierName,
                        score,
                        power_score: score,
                        isSimulated: false,
                        updated_at: s.updated_at,
                        stats: {
                            name: s.user_name,
                            leagueTier: tierName,
                            powerScore: score,
                            monthlyPowerScore: score,
                            speciesIcon: s.species_icon || '🏋️',
                            rankName: s.rank_name || 'Lifter',
                            logoId: sanitizeLogoId(s.logo_id),
                            currentMonth: {
                                monthId: currentMonthId,
                                powerScore: score
                            },
                            lastMonth: {
                                powerScore: Number(s.prev_month_points) || 0
                            },
                            _normalizedMonthId: currentMonthId
                        }
                    });
                });
        }

        if (profilesOutcome.error) {
            console.error('[SUPABASE] getGlobalTierProfiles error:', profilesOutcome.error);
        }

        // Merge authentic human lifters from `profiles` (already normalized so prior-month rows resolve to 0 pts!)
        (profilesOutcome.data || [])
            .filter(p => p.pubkey && !isSimulatedPubkey(p.pubkey) && (p.pubkey || '').trim().toLowerCase() !== cleanMyPubkey && p.name !== 'Deleted Lifter')
            .forEach(p => {
                const pkClean = p.pubkey.trim().toLowerCase();
                if (mergedRealByPk.has(pkClean)) {
                    const existing = mergedRealByPk.get(pkClean);
                    if ((!existing.name || existing.name === 'Anonymous Lifter' || existing.name === 'Lifter') && p.name && p.name !== 'Anonymous Lifter') {
                        existing.name = p.name;
                    }
                    return;
                }
                const sp = p.stats_payload || {};
                const tierName = p.league_tier || sp.leagueTier || sp.competitiveTier || 'Bronze';
                // normalizeLightweightRow already zeroed p.power_score if cmMonthId !== currentMonthId
                const roundedScore = Math.max(0, Math.round(Number(p.power_score ?? 0) || 0));

                mergedRealByPk.set(pkClean, {
                    pubkey: p.pubkey,
                    name: p.name || sp.name || 'Anonymous Lifter',
                    tierName,
                    leagueTier: tierName,
                    score: roundedScore,
                    power_score: roundedScore,
                    isSimulated: false,
                    updated_at: p.updated_at,
                    stats: {
                        ...sp,
                        leagueTier: tierName,
                        powerScore: roundedScore,
                        monthlyPowerScore: roundedScore,
                        currentMonth: {
                            monthId: currentMonthId,
                            powerScore: roundedScore
                        },
                        _normalizedMonthId: currentMonthId
                    }
                });
            });

        const realProfiles = Array.from(mergedRealByPk.values());

        // 2. Merge fresh simulated tier roster & dynamic rivals so leaderboards are vibrant across all tiers
        const simProfiles = getSimulatedTierProfiles(userStats);
        const seenPubkeys = new Set(realProfiles.map(p => (p.pubkey || '').trim().toLowerCase()));
        const combined = [...realProfiles];
        simProfiles.forEach(sp => {
            const spClean = (sp.pubkey || '').trim().toLowerCase();
            if (!seenPubkeys.has(spClean) && spClean !== cleanMyPubkey) {
                combined.push(sp);
                seenPubkeys.add(spClean);
            }
        });

        return combined;
    } catch (err) {
        console.error('[SUPABASE] getGlobalTierProfiles exception:', err);
        return getSimulatedTierProfiles(userStats);
    }
}


// ----------------------------------------------------------------------
// Two-Way Friend Requests & Relationship Management
// ----------------------------------------------------------------------

/**
 * Send a friend request from current user to targetPubkey.
 * If targetPubkey already sent a pending request to current user, automatically accepts it!
 */
export async function sendFriendRequest(targetPubkey, myName = 'Anonymous Lifter') {
    if (!await hasSocialConsent()) return { success: false, error: 'User opted out of social features' };
    const rawMyPubkey = await getIdentity();
    if (!rawMyPubkey || !targetPubkey) {
        return { success: false, error: 'Invalid pubkey' };
    }
    const myPubkey = rawMyPubkey.trim().toLowerCase();
    const cleanTargetPubkey = targetPubkey.trim().toLowerCase();
    if (myPubkey === cleanTargetPubkey) {
        return { success: false, error: 'Cannot add yourself as a friend' };
    }

    // Simulated lifter: seamlessly record request as pending. They will never accept.
    if (isSimulatedPubkey(cleanTargetPubkey)) {
        saveSimulatedRequest(cleanTargetPubkey);
        console.log(`
================================================================================
☣️☣️☣️ [FRIEND-REQUEST-SIMULATED-BOT] ☣️☣️☣️
================================================================================
ACTION:        Request recorded for simulated lifter
TARGET:        ${cleanTargetPubkey}
STATUS:        PENDING
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);
        return { success: true, status: 'pending', simulated: true };
    }

    try {
        // 1. Check if reciprocal request already exists (target requested me)
        const { data: reciprocal, error: recErr } = await supabase
            .from('friend_requests')
            .select('*')
            .eq('sender_pubkey', cleanTargetPubkey)
            .eq('receiver_pubkey', myPubkey)
            .maybeSingle();

        if (recErr) {
            console.error('[SUPABASE] sendFriendRequest reciprocal lookup error:', recErr);
            throw recErr;
        }

        if (reciprocal) {
            if (reciprocal.status === 'accepted') {
                return { success: true, status: 'accepted', existing: true, data: reciprocal };
            }
            if (reciprocal.status === 'pending' || reciprocal.status === 'declined') {
                const { data: acceptedReq, error: accErr } = await supabase
                    .from('friend_requests')
                    .update({ status: 'accepted', updated_at: new Date().toISOString() })
                    .eq('id', reciprocal.id)
                    .select()
                    .single();
                if (accErr) throw accErr;
                return { success: true, status: 'accepted', reciprocal: true, data: acceptedReq };
            }
        }

        // 2. Check if I already sent one
        const { data: existing, error: existErr } = await supabase
            .from('friend_requests')
            .select('*')
            .eq('sender_pubkey', myPubkey)
            .eq('receiver_pubkey', cleanTargetPubkey)
            .maybeSingle();

        if (existErr) {
            console.error('[SUPABASE] sendFriendRequest existing lookup error:', existErr);
            throw existErr;
        }

        if (existing) {
            if (existing.status === 'accepted') {
                if (import.meta.env?.DEV) {
                    console.log(`[FRIEND-REQUEST] Already accepted (${existing.id})`);
                }
                return { success: true, status: 'accepted', existing: true, data: existing };
            }
            if (existing.status === 'declined') {
                const { data: renewed, error: renewErr } = await supabase
                    .from('friend_requests')
                    .update({
                        status: 'pending',
                        sender_name: myName || 'Anonymous Lifter',
                        updated_at: new Date().toISOString()
                    })
                    .eq('id', existing.id)
                    .select()
                    .single();
                if (renewErr) throw renewErr;
                if (import.meta.env?.DEV) {
                    console.log(`[FRIEND-REQUEST] Renewed declined request (${renewed?.id || existing.id})`);
                }
                return { success: true, status: 'pending', data: renewed };
            }
            return { success: true, status: existing.status, existing: true };
        }

        // 3. Insert new pending request
        const { data, error } = await supabase
            .from('friend_requests')
            .insert({
                sender_pubkey: myPubkey,
                receiver_pubkey: cleanTargetPubkey,
                sender_name: myName || 'Anonymous Lifter',
                status: 'pending'
            })
            .select()
            .single();

        if (error) {
            console.error('[SUPABASE] sendFriendRequest insert error:', error);
            throw error;
        }
        if (import.meta.env?.DEV) {
            console.log(`[FRIEND-REQUEST] Dispatched pending request (${data?.id})`);
        }
        return { success: true, status: 'pending', data };
    } catch (err) {
        console.error('[SUPABASE] sendFriendRequest failed:', err.message);
        return { success: false, error: err.message };
    }
}

/**
 * Respond to an inbound friend request (accept or decline).
 */
export async function respondFriendRequest(requestId, accept = true) {
    if (!await hasSocialConsent()) return { success: false, error: 'User opted out of social features' };
    try {
        await getIdentity();
        if (!accept) {
            // Immediately delete declined requests so friend_requests never accumulates dead rows
            const { error: delErr } = await supabase
                .from('friend_requests')
                .delete()
                .eq('id', requestId);
            if (delErr) throw delErr;
            console.log(`
================================================================================
🚫🚫🚫 [FRIEND-REQUEST-DECLINED & PURGED] 🚫🚫🚫
================================================================================
ACTION:        Friend request declined and removed from friend_requests.
REQUEST ID:    ${requestId}
STATUS:        DECLINED (Deleted)
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);
            return { success: true, status: 'declined' };
        }

        const nextStatus = 'accepted';
        const { error } = await supabase
            .from('friend_requests')
            .update({ status: nextStatus, updated_at: new Date().toISOString() })
            .eq('id', requestId);

        if (error) throw error;
        console.log(`
================================================================================
❇️❇️❇️ [FRIEND-REQUEST-ACCEPTED] ❇️❇️❇️
================================================================================
ACTION:        Friend request accepted! Mutual friendship established.
REQUEST ID:    ${requestId}
STATUS:        ACCEPTED (Mutual Buddy Unlocked)
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);
        return { success: true, status: nextStatus };
    } catch (err) {
        console.error('[SUPABASE] respondFriendRequest error:', err.message);
        return { success: false, error: err.message };
    }
}

/**
 * Get all inbound pending friend requests for myPubkey, joined with profile stats.
 */
export async function getPendingFriendRequests(myPubkey) {
    if (!await hasSocialConsent()) return [];
    const resolvedPubkey = myPubkey || await getLocalPubkey().catch(() => null);
    if (!resolvedPubkey) return [];
    const cleanPubkey = resolvedPubkey.trim().toLowerCase();
    try {
        const { data, error } = await supabase
            .from('friend_requests')
            .select('id, sender_pubkey, receiver_pubkey, sender_name, status, created_at')
            .eq('receiver_pubkey', cleanPubkey)
            .eq('status', 'pending');

        if (error) {
            console.warn('[SUPABASE] getPendingFriendRequests query error:', error.message);
            return [];
        }
        if (!data || data.length === 0) return [];

        // A pending request does not grant friend access to private profile stats.
        return data.map(req => {
            const resolvedName = req.sender_name || 'Anonymous Lifter';
            return {
                requestId: req.id,
                pubkey: req.sender_pubkey,
                sender_pubkey: req.sender_pubkey,
                sender_name: resolvedName,
                name: resolvedName,
                createdAt: req.created_at,
                stats: {}
            };
        });
    } catch (err) {
        console.warn('[SUPABASE] getPendingFriendRequests error:', err.message);
        return [];
    }
}

/**
 * Fetch all accepted friend relationships (both directions) and outbound pending.
 */
export async function syncFriendships(myPubkey, localFriends = [], options = {}) {
    const silent = typeof options === 'boolean' ? options : !!options?.silent;
    if (!await hasSocialConsent()) {
        const localAccepted = (localFriends || []).map(f => ({ ...f, status: f.status || 'accepted' }));
        return {
            acceptedPubkeys: localAccepted.map(f => (f.pubkey || '').trim().toLowerCase()),
            pendingOutbound: [],
            pendingInboundCount: 0,
            newlyAcceptedProfiles: [],
            authoritativeFriends: localAccepted,
            fallback: false
        };
    }
    if (!myPubkey) {
        const localAccepted = (localFriends || []).map(f => ({ ...f, status: f.status || 'accepted' }));
        return {
            acceptedPubkeys: localAccepted.map(f => (f.pubkey || '').trim().toLowerCase()),
            pendingOutbound: [],
            pendingInboundCount: 0,
            newlyAcceptedProfiles: [],
            authoritativeFriends: localAccepted,
            fallback: false
        };
    }
    const cleanMyPubkey = myPubkey.trim().toLowerCase();

    try {
        if (!silent) {
            console.log(`[SYNC-FRIENDSHIPS] 🔍 Querying for pubkey: ${cleanMyPubkey.slice(0, 8)}... (localFriends: ${localFriends?.length || 0})`);
        }

        // Query active requests involving me with explicit column selection
        const { data: sent, error: sentErr } = await supabase
            .from('friend_requests')
            .select('id, sender_pubkey, receiver_pubkey, sender_name, status, updated_at')
            .eq('sender_pubkey', cleanMyPubkey)
            .in('status', ['pending', 'accepted']);

        const { data: received, error: recvErr } = await supabase
            .from('friend_requests')
            .select('id, sender_pubkey, receiver_pubkey, sender_name, status, updated_at')
            .eq('receiver_pubkey', cleanMyPubkey)
            .in('status', ['pending', 'accepted']);

        if (sentErr) console.error('[SYNC-FRIENDSHIPS] ❌ sentErr:', sentErr);
        if (recvErr) console.error('[SYNC-FRIENDSHIPS] ❌ recvErr:', recvErr);
        if (!silent && ((sent && sent.length > 0) || (received && received.length > 0))) {
            console.log(`[SYNC-FRIENDSHIPS] 📨 Active requests — Sent: ${sent?.length || 0}, Received: ${received?.length || 0}`);
        }

        if (sentErr || recvErr) {
            console.warn('[SUPABASE] friend_requests table query error:', sentErr || recvErr);
            const locallyAccepted = (localFriends || []).filter(f => f.status === 'accepted').map(f => (f.pubkey || '').toLowerCase());
            const locallyPending = (localFriends || []).filter(f => f.status === 'pending').map(f => (f.pubkey || '').toLowerCase());
            return {
                acceptedPubkeys: locallyAccepted,
                pendingOutbound: locallyPending,
                pendingInboundCount: 0,
                newlyAcceptedProfiles: [],
                authoritativeFriends: (localFriends || []).filter(f => f.status === 'accepted'),
                fallback: true
            };
        }

        const acceptedPubkeys = new Set();
        // Always seed acceptedPubkeys from localFriends so friendships remain persistent after friend_requests rows are cleaned up
        (localFriends || []).forEach(f => {
            if (f?.pubkey && (!f.status || f.status === 'accepted')) {
                const pk = f.pubkey.trim().toLowerCase();
                if (pk && pk !== cleanMyPubkey) acceptedPubkeys.add(pk);
            }
        });

        const pendingOutbound = new Set();
        const pendingInbound = new Set();
        let pendingInboundCount = 0;

        (sent || []).forEach(r => {
            const pk = (r.receiver_pubkey || '').trim().toLowerCase();
            if (!pk || pk === cleanMyPubkey) return;
            if (r.status === 'accepted') {
                acceptedPubkeys.add(pk);
            } else if (r.status === 'pending') {
                pendingOutbound.add(pk);
            }
        });

        (received || []).forEach(r => {
            const pk = (r.sender_pubkey || '').trim().toLowerCase();
            if (!pk || pk === cleanMyPubkey) return;
            if (r.status === 'accepted') {
                acceptedPubkeys.add(pk);
            } else if (r.status === 'pending') {
                pendingInbound.add(pk);
                pendingInboundCount++;
            }
        });

        // EDGE CASE: Mutual simultaneous pending requests
        // If both A requested B and B requested A concurrently, both users want friendship.
        // Only update the row where WE are receiver_pubkey (RLS enforces receiver-only acceptance).
        for (const pk of Array.from(pendingOutbound)) {
            if (pendingInbound.has(pk) && isValidPubkey(cleanMyPubkey) && isValidPubkey(pk)) {
                acceptedPubkeys.add(pk);
                pendingOutbound.delete(pk);
                pendingInbound.delete(pk);
                pendingInboundCount = Math.max(0, pendingInboundCount - 1);
                supabase
                    .from('friend_requests')
                    .update({ status: 'accepted', updated_at: new Date().toISOString() })
                    .eq('sender_pubkey', pk)
                    .eq('receiver_pubkey', cleanMyPubkey)
                    .then(() => { }).catch(() => { });
            }
        }

        // Track simulated requests in pendingOutbound
        const simRequests = getSimulatedRequests();
        Object.entries(simRequests).forEach(([pk, st]) => {
            if (st === 'pending') {
                pendingOutbound.add((pk || '').trim().toLowerCase());
            }
        });

        // Ensure simulated lifters are NEVER in acceptedPubkeys
        const safeAccepted = Array.from(acceptedPubkeys).filter(pk => !isSimulatedPubkey(pk));

        // Build Authoritative Friends Roster directly from the server's accepted relationships
        let authoritativeFriends = [];
        if (safeAccepted.length > 0) {
            const profMap = new Map();
            try {
                const { data: profs } = await supabase
                    .from('profiles')
                    .select('pubkey, name, stats_payload')
                    .in('pubkey', safeAccepted);
                (profs || []).forEach(p => {
                    if (p?.pubkey) profMap.set(p.pubkey.trim().toLowerCase(), p);
                });
            } catch (pErr) {
                console.warn('[SUPABASE] Failed to fetch accepted profiles:', pErr);
            }

            const reqNameMap = new Map();
            (received || []).forEach(r => {
                const pk = (r.sender_pubkey || '').trim().toLowerCase();
                if (pk && r.sender_name) reqNameMap.set(pk, r.sender_name);
            });

            authoritativeFriends = safeAccepted.map(pk => {
                const p = profMap.get(pk);
                const existingLocal = (localFriends || []).find(f => (f?.pubkey || '').trim().toLowerCase() === pk);
                const isProfReal = p?.name && p.name !== 'Anonymous Lifter' && p.name !== 'Lifter' && !p.name.endsWith('...');
                const isPayloadReal = p?.stats_payload?.name && p.stats_payload.name !== 'Anonymous Lifter' && p.stats_payload.name !== 'Lifter' && !p.stats_payload.name.endsWith('...');
                const fallbackReqName = reqNameMap.get(pk);
                const isReqReal = fallbackReqName && fallbackReqName !== 'Anonymous Lifter' && fallbackReqName !== 'Lifter' && !fallbackReqName.endsWith('...');
                const isLocalReal = existingLocal?.name && existingLocal.name !== 'Anonymous Lifter' && existingLocal.name !== 'Lifter' && !existingLocal.name.endsWith('...');
                const name = isProfReal
                    ? p.name
                    : (isPayloadReal
                        ? p.stats_payload.name
                        : (isReqReal
                            ? fallbackReqName
                            : (isLocalReal
                                ? existingLocal.name
                                : (p?.name && p.name !== 'Anonymous Lifter'
                                    ? p.name
                                    : (existingLocal?.name || (pk.slice(0, 8) + '...'))))));

                return {
                    pubkey: p?.pubkey || pk,
                    name,
                    joinedAt: existingLocal?.joinedAt || Date.now(),
                    status: 'accepted'
                };
            });
        }

        const newlyAcceptedProfiles = authoritativeFriends.filter(
            af => !(localFriends || []).some(f => (f?.pubkey || '').trim().toLowerCase() === af.pubkey.toLowerCase() && f.status === 'accepted')
        );

        if (newlyAcceptedProfiles.length > 0) {
            console.log(`
================================================================================
❇️❇️❇️ [FRIEND-ACCEPTANCE-DETECTED: SERVER HANDSHAKE] ❇️❇️❇️
================================================================================
ACTION:        Server confirmed accepted relationship for sender!
NEW BUDDIES (${newlyAcceptedProfiles.length}):
${newlyAcceptedProfiles.map((p, i) => `  [${i + 1}] ${p.name || 'Lifter'} (${p.pubkey})`).join('\n')}
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);
        }

        // Preserve 'accepted' rows in friend_requests permanently as the authoritative server-side
        // friendship graph (only deleted when explicitly declined or unfriended via removeFriendship).
        return {
            acceptedPubkeys: safeAccepted,
            pendingOutbound: Array.from(pendingOutbound),
            pendingInboundCount,
            newlyAcceptedProfiles,
            authoritativeFriends,
            fallback: false
        };
    } catch (err) {
        console.warn('[SUPABASE] syncFriendships exception:', err);
        const locallyAccepted = (localFriends || []).map(f => ({ ...f, status: f.status || 'accepted' }));
        return {
            acceptedPubkeys: locallyAccepted.filter(f => !isSimulatedPubkey(f.pubkey)).map(f => (f.pubkey || '').toLowerCase()),
            pendingOutbound: (localFriends || []).filter(f => f.status === 'pending').map(f => (f.pubkey || '').toLowerCase()),
            pendingInboundCount: 0,
            newlyAcceptedProfiles: [],
            authoritativeFriends: locallyAccepted,
            fallback: true
        };
    }
}

/**
 * Remove a friendship in both directions.
 */
export async function removeFriendship(myPubkey, friendPubkey) {
    if (!await hasSocialConsent()) return false;
    if (!myPubkey || !friendPubkey) return false;
    const cleanMyPubkey = String(myPubkey).trim().toLowerCase();
    const cleanFriendPubkey = String(friendPubkey).trim().toLowerCase();
    if (!isValidPubkey(cleanMyPubkey) || !isValidPubkey(cleanFriendPubkey)) {
        console.warn('[SUPABASE] removeFriendship blocked: invalid pubkey format');
        return false;
    }
    try {
        await getIdentity();
        const { error } = await supabase
            .from('friend_requests')
            .delete()
            .or(`and(sender_pubkey.eq.${cleanMyPubkey},receiver_pubkey.eq.${cleanFriendPubkey}),and(sender_pubkey.eq.${cleanFriendPubkey},receiver_pubkey.eq.${cleanMyPubkey})`);
        if (error) {
            console.warn('[SUPABASE] removeFriendship error:', error);
            return false;
        }
        return true;
    } catch (err) {
        console.warn('[SUPABASE] removeFriendship error:', err);
        return false;
    }
}

/**
 * Subscribe to real-time changes on friend_requests table for the current user.
 * Provides instant (<150ms) push notifications when a friend request is sent or accepted.
 * Returns an unsubscribe teardown callback.
 */
export function subscribeFriendRequests(myPubkey, onEvent) {
    if (!myPubkey) return () => { };
    const cleanPk = myPubkey.trim().toLowerCase();
    const channelName = `friend-requests-${cleanPk.slice(0, 8)}-${Date.now()}`;
    let cancelled = false;
    let channel = null;

    hasSocialConsent().then((consented) => {
        if (!consented || cancelled) return;
        try {
            if (import.meta.env?.DEV) {
                console.log(`[SUPABASE REALTIME] 📡 Setting up subscription on friend_requests for ${cleanPk.slice(0, 8)}...`);
            }
            const handleEvent = (payload) => {
                const row = payload.new || payload.old || {};
                const sender = (row.sender_pubkey || '').trim().toLowerCase();
                const receiver = (row.receiver_pubkey || '').trim().toLowerCase();

                if (!sender && !receiver || sender === cleanPk || receiver === cleanPk) {
                    if (import.meta.env?.DEV) {
                        console.log(`[SUPABASE REALTIME] friend_requests ${payload.eventType}: ${row.status || 'UPDATED'}`);
                    }
                    if (typeof onEvent === 'function') onEvent(payload);
                }
            };

            channel = supabase.channel(channelName)
                .on(
                    'postgres_changes',
                    {
                        event: '*',
                        schema: 'public',
                        table: 'friend_requests'
                    },
                    handleEvent
                )
                .subscribe((status, err) => {
                    if (err) {
                        console.warn('[SUPABASE REALTIME] ❌ Subscription error:', err);
                    } else if (import.meta.env?.DEV && status === 'SUBSCRIBED') {
                        console.log(`[SUPABASE REALTIME] 🟢 Connected to friend_requests channel for ${cleanPk.slice(0, 8)}`);
                    }
                });
        } catch (err) {
            console.warn('[SUPABASE REALTIME] Failed to initialize subscription:', err);
        }
    }).catch(() => { });

    return () => {
        cancelled = true;
        try {
            if (channel) {
                supabase.removeChannel(channel);
            }
        } catch (e) {
            console.warn('[SUPABASE REALTIME] removeChannel cleanup error:', e);
        }
    };
}

// ----------------------------------------------------------------------
// OpenStreetMap (Overpass API) Gym Search
// ----------------------------------------------------------------------
export async function searchNearbyGyms(lat, lon, radius = 2000) {
    if (!checkRateLimit('searchNearbyGyms', 2000)) {
        throw new Error("Please wait a moment before searching nearby gyms again.");
    }
    const numLat = Number(lat);
    const numLon = Number(lon);
    if (!Number.isFinite(numLat) || !Number.isFinite(numLon) || numLat < -90 || numLat > 90 || numLon < -180 || numLon > 180) {
        throw new Error("Invalid coordinates provided for gym search.");
    }
    const cleanRadius = Math.round(Math.min(Math.max(Number(radius) || 2000, 200), 25000));
    const fixedLat = Number(numLat.toFixed(3));
    const fixedLon = Number(numLon.toFixed(3));

    // Queries Overpass API for amenities like gym or fitness centre within radius
    const overpassQuery = `
        [out:json][timeout:10];
        (
            node["leisure"="fitness_centre"](around:${cleanRadius},${fixedLat},${fixedLon});
            way["leisure"="fitness_centre"](around:${cleanRadius},${fixedLat},${fixedLon});
            node["amenity"="gym"](around:${cleanRadius},${fixedLat},${fixedLon});
            way["amenity"="gym"](around:${cleanRadius},${fixedLat},${fixedLon});
        );
        out center;
    `;

    const servers = [
        'https://overpass.kumi.systems/api/interpreter',
        'https://overpass-api.de/api/interpreter'
    ];

    let data = null;
    let lastError = null;

    for (const server of servers) {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), 8000) : null;
        try {
            const response = await fetch(server, {
                method: 'POST',
                body: overpassQuery,
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                ...(controller ? { signal: controller.signal } : {})
            });
            if (!response.ok) throw new Error(`HTTP ${response.status}`);

            const jsonText = await response.text();
            if (!jsonText.trim().startsWith('{')) throw new Error("Invalid JSON (Server busy)");

            data = JSON.parse(jsonText);
            if (data && data.elements) break; // Success!
        } catch (e) {
            console.warn(`[OSM] Overpass server ${server} failed:`, e.message);
            lastError = e;
        } finally {
            if (timer) clearTimeout(timer);
        }
    }

    if (!data || !data.elements) {
        throw new Error("All Overpass servers failed or returned invalid data: " + (lastError?.message || 'Unknown'));
    }

    // Format results
    const gyms = data.elements.map(el => {
        // Overpass ways have center lat/lon
        const elLat = el.lat || el.center?.lat;
        const elLon = el.lon || el.center?.lon;

        return {
            id: `osm_${el.type}_${el.id}`,
            name: el.tags?.name || 'Unnamed Gym',
            lat: elLat,
            lon: elLon,
            distance: calculateDistance(numLat, numLon, elLat, elLon) // Distance in meters
        };
    }).filter(g => g.name !== 'Unnamed Gym'); // Filter out nameless gyms to keep list clean

    // Sort by closest distance
    return gyms.sort((a, b) => a.distance - b.distance);
}

// Haversine formula
function calculateDistance(lat1, lon1, lat2, lon2) {
    const R = 6371e3; // Earth radius in meters
    const φ1 = lat1 * Math.PI / 180;
    const φ2 = lat2 * Math.PI / 180;
    const Δφ = (lat2 - lat1) * Math.PI / 180;
    const Δλ = (lon2 - lon1) * Math.PI / 180;

    const a = Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
        Math.cos(φ1) * Math.cos(φ2) *
        Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));

    return Math.round(R * c); // Distance in meters
}

// Opt-out stops further publishing immediately. Keep the existing identity
// until the database transaction has explicitly confirmed deletion.
export function deleteCloudAccount() {
    if (globalThis.isRestoringBackup || globalThis.window?.isRestoringBackup) return Promise.resolve(false);
    if (!deletionPromise) {
        approved = false;
        deletionBlocked = true;
        deletionPromise = completeCloudDeletion().finally(() => { deletionPromise = null; });
    }
    return deletionPromise;
}

async function deletionSession(stored, pubkey) {
    const current = await supabase.auth.getSession();
    if (current.error) throw current.error;
    if (current.data?.session) return current.data.session;
    const mirror = stored?.supabaseSession;
    if (mirror?.access_token && mirror.refresh_token) {
        const result = await supabase.auth.setSession({
            access_token: mirror.access_token, refresh_token: mirror.refresh_token
        });
        if (result.data?.session && !result.error) return result.data.session;
        if (result.error && ![400, 401, 403, 404].includes(result.error.status)) throw result.error;
    }
    const claim = stored?.supabaseKeys?.password;
    if (!pubkey || !claim) return null;
    // Use only existing recovery material. Never enable sharing, regenerate
    // credentials, or publish a profile while retrying a deletion.
    const { data, error } = await supabase.auth.signInAnonymously({
        options: { data: { pubkey, claim_secret: claim } }
    });
    if (error || !data?.session) throw new Error('Account recovery failed.');
    return data.session;
}

async function completeCloudDeletion() {
    try {
        if ((await Preferences.get({ key: 'backup_restore_pending' })).value === 'true') return false;
        const priorConsent = (await Preferences.get({ key: 'raid_sharing_consent' })).value === 'true';
        const retry = (await Preferences.get({ key: 'cloud_deletion_pending' })).value === 'true';
        if (!retry) await Preferences.remove({ key: 'cloud_deletion_confirmed' });
        await Preferences.set({ key: 'cloud_deletion_pending', value: 'true' });
        await Preferences.set({ key: 'raid_sharing_consent', value: 'false' });
        await drainIdentityWrites();
        const stored = await storage.get();
        const pubkey = (stored?.nostrKeys?.pk || stored?.supabaseKeys?.pk || cachedPubkey)?.trim().toLowerCase() || null;
        const confirmed = retry && (await Preferences.get({ key: 'cloud_deletion_confirmed' })).value === 'true';
        if (!confirmed) {
            if (pubkey && !isValidPubkey(pubkey)) return false;
            const session = await deletionSession(stored, pubkey);
            if (session) {
                if (pubkey && session.user?.user_metadata?.pubkey && session.user.user_metadata.pubkey !== pubkey) return false;
                const { data, error } = await supabase.rpc('delete_my_cloud_account', { p_pubkey: pubkey });
                if (error || data !== true) return false;
            } else if (retry || priorConsent || stored?.supabaseSession || stored?.supabaseKeys) {
                return false;
            }
            // A local-only installation needs no online deletion. If cleanup
            // fails after server confirmation, retry just the local cleanup.
            await Preferences.set({ key: 'cloud_deletion_confirmed', value: 'true' });
        }
        await signOutAndVerify();
        if (stored) {
            delete stored.supabaseKeys;
            delete stored.supabaseSession;
            delete stored.nostrKeys;
            if (Object.keys(stored).length) await storage.set(stored);
            else await storage.remove();
        }

        const keysToClear = [
            GYM_REMOVAL_KEY,
            'pwa_gym_details',
            'pwa_gym_visible',
            'pwa_upgrade_attempted',
            'pwa_friends_backup',
            'pwa_community_exercise_proposals',
            'pwa_my_exercise_proposals',
            'pwa_community_certified_cache',
            'pwa_community_routes_local',
            'pwa_route_efforts_local',
            'gym_avatar_state_self_v1',
            'gym_avatar_state_self_owner',
            'pwa_waiver_accepted_at'
        ];
        keysToClear.forEach(k => {
            try { localStorage.removeItem(k); } catch (e) { }
        });
        try {
            for (let i = localStorage.length - 1; i >= 0; i--) {
                const k = localStorage.key(i);
                if (k && (k.startsWith('gym_avatar_state_cache_v1:') || k.startsWith('strengthopti_gym_last_synced_g2'))) {
                    localStorage.removeItem(k);
                }
            }
        } catch (e) { }
        try {
            if (typeof indexedDB !== 'undefined' && typeof indexedDB.deleteDatabase === 'function') {
                indexedDB.deleteDatabase('gym_metrics');
                indexedDB.deleteDatabase('elevation_cache_db');
            }
        } catch (e) { }

        await Preferences.remove({ key: 'cloud_deletion_pending' });
        await Preferences.remove({ key: 'cloud_deletion_confirmed' });
        deletionBlocked = false;
        return true;
    } catch {
        console.warn('[Account] Deletion incomplete. Retry from Settings.');
        return false;
    }
}

/**
 * -------------------------------------------------------------
 * COMMUNITY EXERCISE JURY & CLOUD DATABASE
 * -------------------------------------------------------------
 */

const LOCAL_PROPOSALS_KEY = 'pwa_community_exercise_proposals';
const MY_PROPOSALS_KEY = 'pwa_my_exercise_proposals';

function getMyProposalIds() {
    try {
        const raw = localStorage.getItem(MY_PROPOSALS_KEY);
        if (raw) {
            const list = JSON.parse(raw);
            if (Array.isArray(list)) return list;
        }
    } catch (e) { }
    return [];
}

function saveMyProposalId(id) {
    if (!id) return;
    try {
        const list = getMyProposalIds();
        if (!list.includes(id)) {
            list.unshift(id);
            localStorage.setItem(MY_PROPOSALS_KEY, JSON.stringify(list));
        }
    } catch (e) { }
}

function removeMyProposalId(id) {
    if (!id) return;
    try {
        const list = getMyProposalIds().filter(itemId => itemId !== id);
        localStorage.setItem(MY_PROPOSALS_KEY, JSON.stringify(list));
    } catch (e) { }
}

function getLocalProposals() {
    try {
        const raw = localStorage.getItem(LOCAL_PROPOSALS_KEY);
        if (raw) {
            const list = JSON.parse(raw);
            if (Array.isArray(list)) {
                // Purge any legacy mock seed proposals from development or mistakenly submitted core exercises
                const clean = list.filter(p => !p.id?.startsWith('seed-ex-') && !isCoreExercise(p.name));
                if (clean.length !== list.length) {
                    saveLocalProposals(clean);
                }
                return clean;
            }
        }
    } catch (e) { }
    return [];
}

function saveLocalProposals(proposals) {
    try {
        localStorage.setItem(LOCAL_PROPOSALS_KEY, JSON.stringify(proposals));
    } catch (e) { }
}

/**
 * Submit a custom exercise for community peer review.
 * Enforces anti-duplicate checks:
 * 1. Rejects built-in Core Exercises.
 * 2. Case-insensitive canonical matching.
 * 3. Vote consolidation: if proposal already pending, increments approvals instead of creating duplicate!
 */
export async function submitCommunityExercise(proposal) {
    if (!proposal || !proposal.name) return null;
    const cleanName = normalizeExerciseName(proposal.name);
    if (!cleanName) return null;

    // 0. Require at least one valid target muscle
    const hasValidMuscle = Object.entries(proposal.muscles || {}).some(
        ([k, v]) => k !== 'unknown' && Number(v) > 0
    );
    if (!hasValidMuscle) {
        return { error: 'no_muscles_selected', name: cleanName, message: 'At least one target muscle must be selected' };
    }

    // 1. Guard against submitting built-in core exercises
    if (isCoreExercise(cleanName) || isCoreExercise(proposal.name)) {
        return { error: 'core_exercise', name: cleanName, message: 'Already a built-in core exercise' };
    }

    const targetFingerprint = getExerciseFingerprint(cleanName);
    const pubkey = await getIdentity();
    const cleanPubkey = (pubkey || '').trim().toLowerCase();
    const localList = getLocalProposals();

    // 2. Check if this exercise already exists locally or in Supabase cloud (by name or canonical fingerprint)
    let existing = localList.find(p =>
        (p.name && p.name.toLowerCase().trim() === cleanName.toLowerCase().trim()) ||
        (p.name && getExerciseFingerprint(p.name) === targetFingerprint)
    );

    if (!existing && await hasSocialConsent()) {
        try {
            const safeLikeName = sanitizeLikeTerm(cleanName);
            const { data } = await supabase
                .from('community_exercises')
                .select('*')
                .ilike('name', safeLikeName)
                .limit(1)
                .maybeSingle();
            if (data) {
                existing = data;
                localList.push(existing);
            } else {
                const { data: allActive } = await supabase
                    .from('community_exercises')
                    .select('*')
                    .in('status', ['pending', 'certified'])
                    .limit(500);
                if (allActive) {
                    const fpMatch = allActive.find(p => p.name && getExerciseFingerprint(p.name) === targetFingerprint);
                    if (fpMatch) {
                        existing = fpMatch;
                        localList.push(existing);
                    }
                }
            }
        } catch (e) {
            console.warn('[SUPABASE] Duplicate pre-check error:', e);
        }
    }

    // 3. Duplicate Handling / Vote Consolidation
    if (existing) {
        saveMyProposalId(existing.id);
        if (existing.status === 'certified') {
            return { ...existing, alreadyCertified: true };
        }

        // If pending, consolidate into an approval vote instead of duplicating!
        if (existing.status === 'pending') {
            if (existing.jury_history_incomplete) return { error: 'jury_history_incomplete' };
            if (cleanPubkey && !existing.voters?.some(v => v.toLowerCase().trim() === cleanPubkey)) {
                saveLocalProposals(localList);
                const result = await voteCommunityExercise(existing.id, 'approve', cleanPubkey);
                if (!result || result.error) return result;
                return { ...result, voteConsolidated: true };
            }
            return { ...existing, voteConsolidated: true };
        }
    }

    // 4. Create new proposal if no existing match
    const rawCns = Number(proposal.cns);
    const rawAxial = Number(proposal.axial);
    const rawScalar = Number(proposal.scalar);
    const safeCNS = Number.isFinite(rawCns) ? Math.min(1.0, Math.max(0.1, rawCns)) : 0.5;
    const safeAxial = Number.isFinite(rawAxial) ? Math.min(1.0, Math.max(0.0, rawAxial)) : 0.0;
    const safeScalar = Number.isFinite(rawScalar) ? Math.min(3.0, Math.max(0.2, rawScalar)) : 0.5;

    const newProposal = {
        id: 'prop-' + Date.now() + '-' + Math.random().toString(36).slice(2, 7),
        name: cleanName,
        category: proposal.category || 'strength',
        equipment: proposal.equipment || 'barbell',
        muscles: proposal.muscles || {},
        cns: safeCNS,
        axial: safeAxial,
        scalar: safeScalar,
        submitted_by: cleanPubkey || 'anonymous',
        status: 'pending',
        approvals: 1, // Submitter auto-votes
        rejections: 0,
        voters: cleanPubkey ? [cleanPubkey] : [],
        voter_calibrations: [{
            voter: cleanPubkey || 'author',
            cns: safeCNS,
            axial: safeAxial,
            scalar: safeScalar,
            muscles: proposal.muscles || {}
        }],
        created_at: new Date().toISOString()
    };

    saveMyProposalId(newProposal.id);
    localList.unshift(newProposal);
    saveLocalProposals(localList);

    if (await hasSocialConsent()) {
        try {
            await supabase.from('community_exercises').insert({
                id: newProposal.id,
                name: newProposal.name,
                category: newProposal.category,
                equipment: newProposal.equipment,
                muscles: newProposal.muscles,
                cns: newProposal.cns,
                axial: newProposal.axial,
                scalar: newProposal.scalar,
                submitted_by: newProposal.submitted_by,
                status: 'pending',
                approvals: 1,
                rejections: 0,
                voters: newProposal.voters,
                voter_calibrations: newProposal.voter_calibrations
            });
        } catch (e) {
            console.warn("[SUPABASE] Cloud exercise proposal sync warning:", e);
        }
    }

    return newProposal;
}

/**
 * Get proposals authored by the current lifter (for viewing progress and editing)
 */
export async function getMyCommunityExercises() {
    const pubkey = await getIdentity();
    const myIds = new Set(getMyProposalIds());
    let cloudMyProposals = [];

    if (await hasSocialConsent()) {
        try {
            let query = supabase.from('community_exercises').select('*');
            if (pubkey) {
                query = query.eq('submitted_by', pubkey);
            }
            const { data, error } = await query.order('created_at', { ascending: false });
            if (!error && Array.isArray(data)) {
                cloudMyProposals = data;
                cloudMyProposals.forEach(p => saveMyProposalId(p.id));
            }
        } catch (e) {
            console.warn('[SUPABASE] Cloud my proposals fetch warning:', e);
        }
    }

    const localList = getLocalProposals();
    const map = new Map();

    cloudMyProposals.forEach(p => {
        if (p.id) map.set(p.id, p);
    });

    localList.forEach(p => {
        const isMine = (pubkey && p.submitted_by === pubkey) || myIds.has(p.id);
        if (isMine && p.id) {
            if (!map.has(p.id)) {
                map.set(p.id, p);
            } else {
                if (!map.get(p.id).jury_history_incomplete) map.set(p.id, { ...map.get(p.id), ...p });
            }
        }
    });

    return Array.from(map.values())
        .filter(p => !isCoreExercise(p.name))
        .sort((a, b) => {
            const tA = new Date(a.created_at || 0).getTime();
            const tB = new Date(b.created_at || 0).getTime();
            return tB - tA;
        });
}

/**
 * Update an existing community exercise proposal (author edits)
 */
export async function updateCommunityExercise(proposalId, updatedData) {
    if (!proposalId || !updatedData) return null;
    await getIdentity();
    const localList = getLocalProposals();
    const index = localList.findIndex(p => p.id === proposalId);

    if (localList[index]?.jury_history_incomplete) return { error: 'jury_history_incomplete' };
    // GUARD: Certified exercises cannot be modified once approved by community
    if (index >= 0 && localList[index].status === 'certified') {
        console.warn('[SUPABASE] Blocked attempt to update certified community exercise:', proposalId);
        return { error: 'already_certified', message: 'Approved community exercises cannot be modified.' };
    }

    const cleanName = updatedData.name ? normalizeExerciseName(updatedData.name) : undefined;
    const cleanMuscles = updatedData.muscles || (index >= 0 ? localList[index].muscles : {});
    const cleanCns = updatedData.cns !== undefined ? Number(updatedData.cns) : (index >= 0 ? localList[index].cns : 0.5);
    const cleanAxial = updatedData.axial !== undefined ? Number(updatedData.axial) : (index >= 0 ? localList[index].axial : 0.0);
    const cleanScalar = updatedData.scalar !== undefined ? Number(updatedData.scalar) : (index >= 0 ? localList[index].scalar : 0.5);

    let updatedProposal = null;

    if (index >= 0) {
        localList[index] = {
            ...localList[index],
            ...(cleanName ? { name: cleanName } : {}),
            category: updatedData.category || localList[index].category || 'strength',
            equipment: updatedData.equipment || localList[index].equipment || 'barbell',
            muscles: cleanMuscles,
            cns: cleanCns,
            axial: cleanAxial,
            scalar: cleanScalar,
            updated_at: new Date().toISOString()
        };
        if (Array.isArray(localList[index].voter_calibrations) && localList[index].voter_calibrations.length > 0) {
            localList[index].voter_calibrations[0] = {
                voter: localList[index].submitted_by || 'author',
                cns: cleanCns,
                axial: cleanAxial,
                scalar: cleanScalar,
                muscles: cleanMuscles
            };
        }
        updatedProposal = localList[index];
        saveLocalProposals(localList);
    }

    if (await hasSocialConsent()) {
        try {
            // Guard on cloud: verify not certified
            const { data: cloudItem } = await supabase
                .from('community_exercises')
                .select('status')
                .eq('id', proposalId)
                .maybeSingle();
            if (cloudItem && cloudItem.status === 'certified') {
                console.warn('[SUPABASE] Blocked attempt to update cloud certified exercise:', proposalId);
                return { error: 'already_certified', message: 'Approved community exercises cannot be modified.' };
            }

            const payload = {
                ...(cleanName ? { name: cleanName } : {}),
                category: updatedData.category || 'strength',
                equipment: updatedData.equipment || 'barbell',
                muscles: cleanMuscles,
                cns: cleanCns,
                axial: cleanAxial,
                scalar: cleanScalar
            };
            const { data, error } = await supabase
                .from('community_exercises')
                .update(payload)
                .eq('id', proposalId)
                .select()
                .maybeSingle();

            if (!error && data) {
                updatedProposal = { ...(updatedProposal || {}), ...data };
                if (index >= 0) {
                    localList[index] = updatedProposal;
                    saveLocalProposals(localList);
                }
            }
        } catch (e) {
            console.warn('[SUPABASE] Cloud update exercise error:', e);
        }
    }

    return updatedProposal;
}

/**
 * Withdraw / delete an authored community exercise proposal
 */
export async function deleteCommunityExercise(proposalId) {
    if (!proposalId) return false;
    const pubkey = await getIdentity();
    const localList = getLocalProposals();
    const target = localList.find(p => p.id === proposalId);

    // GUARD: Certified exercises cannot be deleted/withdrawn once approved by community
    if (target && target.status === 'certified') {
        console.warn('[SUPABASE] Blocked attempt to delete certified community exercise:', proposalId);
        return false;
    }

    const updatedList = localList.filter(p => p.id !== proposalId);
    saveLocalProposals(updatedList);
    removeMyProposalId(proposalId);

    if (await hasSocialConsent()) {
        try {
            // Also ensure cloud item is not certified before deleting
            const { data: cloudItem } = await supabase
                .from('community_exercises')
                .select('status')
                .eq('id', proposalId)
                .maybeSingle();
            if (cloudItem && cloudItem.status === 'certified') {
                console.warn('[SUPABASE] Blocked attempt to delete cloud certified exercise:', proposalId);
                return false;
            }

            let query = supabase.from('community_exercises').delete().eq('id', proposalId);
            if (pubkey) {
                query = query.eq('submitted_by', pubkey);
            }
            await query;
        } catch (e) {
            console.warn('[SUPABASE] Cloud delete exercise error:', e);
        }
    }
    return true;
}

/**
 * Get pending exercise proposals for peer review
 */
export async function getPendingCommunityExercises(limit = 10) {
    const pubkey = await getIdentity();
    let proposals = [];

    // Try cloud first if opted in
    if (await hasSocialConsent()) {
        try {
            const { data, error } = await supabase
                .from('community_exercises')
                .select('*')
                .eq('status', 'pending')
                .order('created_at', { ascending: false })
                .limit(limit * 2);
            if (!error && Array.isArray(data) && data.length > 0) {
                proposals = data;
            }
        } catch (e) { }
    }

    // Merge with local storage
    const local = getLocalProposals();
    const map = new Map();
    [...proposals, ...local].forEach(p => {
        const key = (p.name || '').toLowerCase().trim();
        if (key && !map.has(key)) {
            map.set(key, p);
        }
    });

    return Array.from(map.values())
        .filter(p => p.status === 'pending' && !p.jury_history_incomplete && (!pubkey || !p.voters?.includes(pubkey)) && !isCoreExercise(p.name))
        .slice(0, limit);
}

/**
 * Calculate the mathematical median of an array of numbers
 */
export function calculateMedian(numbers) {
    if (!numbers || numbers.length === 0) return 0;
    const sorted = numbers.map(Number).filter(n => !isNaN(n)).sort((a, b) => a - b);
    if (sorted.length === 0) return 0;
    const mid = Math.floor(sorted.length / 2);
    if (sorted.length % 2 === 1) {
        return Math.round(sorted[mid] * 100) / 100;
    } else {
        return Math.round(((sorted[mid - 1] + sorted[mid]) / 2) * 100) / 100;
    }
}

/**
 * Derives consensus exercise parameters across all approving peer calibrations using mathematical median.
 * Neutralizes individual submission biases and extreme outlier values (e.g. 2.0x axial on machine lateral raises).
 *
 * @param {Object} proposal - Base proposal object
 * @param {Array} voterCalibrations - Array of calibration payloads from approving peers
 * @returns {Object} Certified parameters { cns, axial, scalar, muscles }
 */
export function calculateMedianExerciseParams(proposal, voterCalibrations = []) {
    let list = Array.isArray(voterCalibrations) && voterCalibrations.length > 0
        ? [...voterCalibrations]
        : [];

    // Fallback: If no calibrations were stored yet, seed with base proposal parameters
    if (list.length === 0) {
        list.push({
            cns: Number(proposal?.cns) || 0.5,
            axial: Number(proposal?.axial) || 0.0,
            scalar: Number(proposal?.scalar) || 0.5,
            muscles: proposal?.muscles || {}
        });
    }

    const cnsList = list.map(c => Number(c.cns !== undefined ? c.cns : proposal?.cns) || 0);
    const axialList = list.map(c => Number(c.axial !== undefined ? c.axial : proposal?.axial) || 0);
    const scalarList = list.map(c => Number(c.scalar !== undefined ? c.scalar : proposal?.scalar) || 0);

    const medianCns = calculateMedian(cnsList);
    const medianAxial = calculateMedian(axialList);
    let medianScalar = calculateMedian(scalarList);

    // 1. Normalize each voter calibration relative to their own highest focus muscle (peak = 100)
    // This calibrates all reviewers onto an identical baseline regardless of input scale
    const normalizedCalibrations = list.map(c => {
        const mObj = c.muscles || {};
        const entries = Object.entries(mObj).filter(([, v]) => Number(v) > 0);
        if (entries.length === 0) return {};
        const maxVal = Math.max(...entries.map(([, v]) => Number(v)));
        if (maxVal <= 0) return {};
        const norm = {};
        entries.forEach(([k, v]) => {
            norm[k] = (Number(v) / maxVal) * 100;
        });
        return norm;
    });

    // 2. Collect all distinct muscle keys (no taxonomy grouping, preserve exact anatomical keys)
    const muscleKeys = new Set();
    normalizedCalibrations.forEach(c => {
        Object.keys(c).forEach(k => muscleKeys.add(k));
    });

    // 3. Compute mathematical median across all peer calibrations for each muscle
    const rawMedians = {};
    muscleKeys.forEach(m => {
        const ratings = normalizedCalibrations.map(c => Number(c[m]) || 0);
        const med = calculateMedian(ratings);
        rawMedians[m] = med;
    });

    // 4. Find the highest focus muscle across consensus medians
    const maxConsensus = Math.max(0, ...Object.values(rawMedians));

    // 5. Normalize on the basis of ratio to highest focus muscle with noise rejection
    const medianMuscles = {};
    if (maxConsensus > 0) {
        Object.entries(rawMedians).forEach(([m, val]) => {
            const ratio = val / maxConsensus;
            // NOISE REJECTION:
            // 1. Absolute noise cutoff: median must be >= 5 (suppresses single-voter anomalies)
            // 2. Relative noise cutoff: ratio to highest focus must be >= 10% (0.10)
            if (val >= 5 && ratio >= 0.10) {
                // Peak focus muscle is 100, synergists are expressed as exact ratio percentage to peak
                medianMuscles[m] = Math.round(ratio * 100);
            }
        });
    }

    // If scalar was not manually pinned or we want to ensure biomechanical validity
    if (!medianScalar || medianScalar <= 0) {
        try {
            medianScalar = deriveMuscleVectorScalar(medianMuscles, medianCns);
        } catch (e) {
            medianScalar = 0.5;
        }
    }

    return {
        cns: medianCns,
        axial: medianAxial,
        scalar: medianScalar,
        muscles: medianMuscles
    };
}

/**
 * Vote on a community exercise proposal (supports both local and cloud items)
 * When approving, allows peer reviewers to submit calibrated parameters (CNS, Axial, Muscles).
 * Certified values resolve to the mathematical median of approving voters upon reaching threshold.
 */
export async function voteCommunityExercise(exerciseId, vote = 'approve', voterPubkey = null, calibrationData = null) {
    const pubkey = voterPubkey || await getIdentity();
    const localList = getLocalProposals();
    let prop = localList.find(p => p.id === exerciseId);

    // If not found in local cache, fetch directly from Supabase
    if (!prop && await hasSocialConsent()) {
        try {
            const { data } = await supabase
                .from('community_exercises')
                .select('*')
                .eq('id', exerciseId)
                .maybeSingle();
            if (data) {
                prop = data;
                localList.push(prop);
            }
        } catch (e) {
            console.warn('[SUPABASE] Could not fetch exercise to vote:', e);
        }
    }

    if (!prop) return null;
    if (prop.jury_history_incomplete) return { error: 'jury_history_incomplete' };

    const cleanPubkey = (pubkey || '').trim().toLowerCase();
    const cleanSubmitter = (prop.submitted_by || '').trim().toLowerCase();
    if (cleanPubkey && cleanSubmitter && cleanPubkey === cleanSubmitter) {
        return { ...prop, error: 'author_cannot_vote' };
    }

    if (!prop.voters) prop.voters = [];
    const voterList = prop.voters.map(v => (v || '').trim().toLowerCase());
    if (cleanPubkey && voterList.includes(cleanPubkey)) {
        return prop; // Already voted
    }

    if (cleanPubkey) prop.voters.push(cleanPubkey);

    // Ensure voter calibrations array is initialized with author's baseline
    if (!Array.isArray(prop.voter_calibrations)) {
        prop.voter_calibrations = [{
            voter: prop.submitted_by || 'author',
            cns: Number(prop.cns) || 0.5,
            axial: Number(prop.axial) || 0.0,
            scalar: Number(prop.scalar) || 0.5,
            muscles: prop.muscles ? { ...prop.muscles } : {}
        }];
    }

    if (vote === 'approve') {
        prop.approvals = (prop.approvals || 0) + 1;
        const rawCns = calibrationData?.cns !== undefined ? Number(calibrationData.cns) : Number(prop.cns);
        const safeCns = Number.isFinite(rawCns) ? Math.min(1.0, Math.max(0.1, rawCns)) : 0.5;

        const rawAxial = calibrationData?.axial !== undefined ? Number(calibrationData.axial) : Number(prop.axial);
        const safeAxial = Number.isFinite(rawAxial) ? Math.min(1.0, Math.max(0.0, rawAxial)) : 0.0;

        const rawScalar = calibrationData?.scalar !== undefined ? Number(calibrationData.scalar) : Number(prop.scalar);
        const safeScalar = Number.isFinite(rawScalar) ? Math.min(3.0, Math.max(0.2, rawScalar)) : 0.5;

        const voterCalib = {
            voter: cleanPubkey || 'peer',
            cns: safeCns,
            axial: safeAxial,
            scalar: safeScalar,
            muscles: calibrationData?.muscles && typeof calibrationData.muscles === 'object'
                ? { ...calibrationData.muscles }
                : (prop.muscles ? { ...prop.muscles } : {})
        };
        prop.voter_calibrations.push(voterCalib);

        // Update running consensus median on every approval so multi-device votes retain calibrated values
        const runningParams = calculateMedianExerciseParams(prop, prop.voter_calibrations);
        prop.cns = runningParams.cns;
        prop.axial = runningParams.axial;
        prop.scalar = runningParams.scalar;
        prop.muscles = runningParams.muscles;
    } else {
        prop.rejections = (prop.rejections || 0) + 1;
    }

    // Certification threshold: 3 approvals and >= 75% approval ratio
    const totalVotes = (prop.approvals || 0) + (prop.rejections || 0);
    if (prop.approvals >= 3 && (prop.approvals / totalVotes) >= 0.75) {
        prop.status = 'certified';
        // Compute consensus values from mathematical median of all approving voters
        const certifiedParams = calculateMedianExerciseParams(prop, prop.voter_calibrations);
        prop.cns = certifiedParams.cns;
        prop.axial = certifiedParams.axial;
        prop.scalar = certifiedParams.scalar;
        prop.muscles = certifiedParams.muscles;
    } else if (prop.rejections >= 3 && (prop.rejections / totalVotes) > 0.5) {
        prop.status = 'rejected';
    }

    // A cached proposal may predate the migration. Persist a cloud vote only
    // after the server accepts it, including votes from duplicate submissions.
    if (await hasSocialConsent()) {
        const sample = vote === 'approve' ? prop.voter_calibrations.at(-1) : null;
        try {
            const { data, error } = await supabase.rpc('cast_exercise_jury_vote', {
                p_exercise_id: exerciseId, p_vote: vote === 'approve' ? 'approve' : 'reject',
                p_cns: sample?.cns ?? null, p_axial: sample?.axial ?? null,
                p_scalar: sample?.scalar ?? null, p_muscles: sample?.muscles ?? null
            });
            if (error || !data) return { error: 'vote_failed' };
            if (data.error) return data;
            Object.assign(prop, data);
        } catch {
            return { error: 'vote_failed' };
        }
    }
    saveLocalProposals(localList);

    return prop;
}

const CERTIFIED_CACHE_KEY = 'pwa_community_certified_cache';

/**
 * Checks whether an exercise proposal has officially passed peer review.
 * Requires:
 * 1. Status marked as 'certified'
 * 2. At least 3 independent approvals
 * 3. At least 75% positive approval ratio
 * 4. Not synthetic seeds or built-in core exercises
 */
export function isCertifiedAndPassedReview(p) {
    if (!p || typeof p !== 'object') return false;
    if (p.status !== 'certified') return false;
    const approvals = Number(p.approvals || 0);
    const rejections = Number(p.rejections || 0);
    const totalVotes = approvals + rejections;
    if (approvals < 3) return false;
    if (totalVotes > 0 && (approvals / totalVotes) < 0.75) return false;
    if (p.id && String(p.id).startsWith('seed-ex-')) return false;
    if (isCoreExercise(p.name)) return false;
    return true;
}

/**
 * Get all certified community exercises (with offline local-first fallback)
 */
export async function getCertifiedCommunityExercises() {
    let cloudCertified = [];
    if (await hasSocialConsent()) {
        try {
            const { data, error } = await supabase
                .from('community_exercises')
                .select('*')
                .eq('status', 'certified')
                .gte('approvals', 3)
                .order('created_at', { ascending: false })
                .limit(500);
            if (!error && Array.isArray(data)) {
                cloudCertified = data.filter(isCertifiedAndPassedReview);
            }
        } catch (e) {
            console.warn('[SUPABASE] Cloud certified fetch warning:', e);
        }
    }

    const local = getLocalProposals().filter(isCertifiedAndPassedReview);
    let cached = [];
    try {
        const stored = localStorage.getItem(CERTIFIED_CACHE_KEY);
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed)) {
                cached = parsed.filter(isCertifiedAndPassedReview);
            }
        }
    } catch (e) { }

    const map = new Map();
    [...cloudCertified, ...local, ...cached].forEach(p => {
        if (isCertifiedAndPassedReview(p)) {
            const key = (p.name || '').toLowerCase().trim();
            if (key && !map.has(key)) {
                map.set(key, p);
            }
        }
    });

    const combined = Array.from(map.values());

    // Update offline cache
    try {
        localStorage.setItem(CERTIFIED_CACHE_KEY, JSON.stringify(combined));
    } catch (e) { }

    return combined;
}

// =============================================================
// COMMUNITY ROUTES & EFFORTS (GPS Custom Routing & PR Leaderboards)
// =============================================================

export const COMMUNITY_ROUTES_LOCAL_KEY = 'pwa_community_routes_local';
export const ROUTE_EFFORTS_LOCAL_KEY = 'pwa_route_efforts_local';

export const SEED_COMMUNITY_ROUTES = [
    {
        id: 'seed-route-hamburg-alster',
        creator_id: 'community_hamburg',
        name: 'Außenalster 4.2k Water Loop',
        city: 'Hamburg',
        distance_meters: 4168,
        elevation_gain_meters: 16,
        encoded_polyline: 'g||eIoha|@gEHeDT_Ej@yCp@qCz@aDxA{BrAaCpB}AfBoAnB_ArBu@nCYzBGvCPtC^xBd@~Ap@|A`CnDlChCbEhC~EnBrFpAbGp@hGNhGObGq@rFqA~EoBbEiClCiC`CoDp@}Ad@_B^yBPuCGwCY{Bu@oC_AsBoAoB}AgBkB_BwBuAcCmAkDmAwD{@_De@eE[eDI',
        start_lat: 53.5650,
        start_lng: 10.0060,
        end_lat: 53.5649,
        end_lng: 10.0059,
        created_at: '2026-09-01T10:00:00Z',
        is_sample: true,
        description: 'Built-in DEM benchmark template (Hamburg Alster)'
    },
    {
        id: 'seed-route-tokyo-palace',
        creator_id: 'community_tokyo',
        name: 'Imperial Palace 4.2k Loop',
        city: 'Tokyo',
        distance_meters: 4162,
        elevation_gain_meters: 22,
        encoded_polyline: 'gvxxEon_tYeGTaFt@sErAaBt@sBlAiBtAmAjA_CfDs@xAk@|Ai@vBS`BMbBAdBFbBN`BZ`Bl@vBfBrDhC`DdBxAvA`AbEnBpFxAjC^pCRpCDpCEpCSfDg@fCo@`C{@vBeAnBqAdByAxAcBjAiB~@oBx@oC^yBP{B?}BM}Bc@qCm@wB}@qBiAkBwAcBaB}AmBqAwBiA_C{@eCq@kCe@oCYmDK',
        start_lat: 35.6850,
        start_lng: 139.7580,
        end_lat: 35.6849,
        end_lng: 139.7579,
        created_at: '2026-09-01T10:00:00Z',
        is_sample: true,
        description: 'Built-in DEM benchmark template (Tokyo Imperial Palace park)'
    },
    {
        id: 'seed-route-munich-garden',
        creator_id: 'community_munich',
        name: 'Englischer Garten 4.5k Trail',
        city: 'Munich',
        distance_meters: 4516,
        elevation_gain_meters: 14,
        encoded_polyline: 'wg|dHwsweA{KXaJdAeDn@yDfAmCdA}BjAqBrA_BxAmA~AeAvBc@dBQfB@fBTfB\\pAv@bB`CvCjDhCpEtBrFbBnHpA`Hj@pIPpIQ`Hk@nHqArFcBpEuBjDiC`CwCv@cB\\qATgB@gBQgBc@eBeAwBmA_B_ByAqBsA}BkAmCeAyDgAeDo@aJeAuJY',
        start_lat: 48.1550,
        start_lng: 11.5950,
        end_lat: 48.1549,
        end_lng: 11.5949,
        created_at: '2026-09-01T10:00:00Z',
        is_sample: true,
        description: 'Built-in DEM benchmark template (Munich English Garden)'
    },
    {
        id: 'seed-route-varna-garden',
        creator_id: 'community_varna',
        name: 'Sea Garden 4.2k Promenade',
        city: 'Varna',
        distance_meters: 4190,
        elevation_gain_meters: 28,
        encoded_polyline: 'omvfGoaniDgEFeDP_Eb@yCh@qCr@aDhAqCtAkBnAoBfBkA|A{@~Aq@xBW|BAfBRzBb@dBh@nAr@lArB~BdD`CdEnB`FxAvF`AbF`@hGLhGMbFa@vFaA`FyAdEoBdDaCrB_Cr@mAh@oAb@eBR{BAgBW}Bq@yB{@_BkA}AoBgBkBoAwBgA_DkAoCu@wDs@_D]eEWeDG',
        start_lat: 43.2100,
        start_lng: 27.9300,
        end_lat: 43.2099,
        end_lng: 27.9299,
        created_at: '2026-09-01T10:00:00Z',
        is_sample: true,
        description: 'Built-in DEM benchmark template (Varna Sea Garden)'
    }
];

/**
 * Get all cached community routes stored locally
 */
export function getLocalCommunityRoutes() {
    let custom = [];
    try {
        const raw = localStorage.getItem(COMMUNITY_ROUTES_LOCAL_KEY);
        if (raw) custom = JSON.parse(raw);
    } catch (e) {
        custom = [];
    }

    const map = new Map();
    // Custom user-saved routes take priority
    custom.forEach(r => {
        if (r && r.id) map.set(r.id, r);
    });
    // Add default seed routes if not already overridden
    SEED_COMMUNITY_ROUTES.forEach(r => {
        if (!map.has(r.id)) map.set(r.id, r);
    });

    return Array.from(map.values());
}

/**
 * Upsert a community route in local offline storage
 */
export function saveLocalCommunityRoute(route) {
    if (!route || !route.id) return;
    try {
        let custom = [];
        const raw = localStorage.getItem(COMMUNITY_ROUTES_LOCAL_KEY);
        if (raw) custom = JSON.parse(raw);
        const existingIdx = custom.findIndex(r => r.id === route.id);
        if (existingIdx >= 0) {
            custom[existingIdx] = route;
        } else {
            custom.unshift(route);
        }
        localStorage.setItem(COMMUNITY_ROUTES_LOCAL_KEY, JSON.stringify(custom));
    } catch (e) {
        console.warn('[STORAGE] Failed to cache local community route:', e);
    }
}

/**
 * Save a new community route with offline-first local persistence
 * @param {Object} routePayload - Route details
 * @returns {Promise<{ success: boolean, route: Object, cloudSynced: boolean, cloudError?: any }>}
 */
export async function saveCommunityRoute(routePayload) {
    if (!routePayload) throw new Error('routePayload is required');

    const geometry = prepareCommunityRoute(routePayload.points);
    const consented = await hasSocialConsent();
    let creatorId = routePayload.creator_id;
    if (!creatorId && consented) {
        try {
            creatorId = await getIdentity();
        } catch (e) {
            creatorId = 'runner_' + Math.random().toString(36).substring(2, 9);
        }
    }

    const routeId = routePayload.id || (
        typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : 'route-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7)
    );

    const record = {
        id: routeId,
        creator_id: creatorId || 'local',
        name: (routePayload.name || 'Custom Route').trim().slice(0, 120),
        city: routePayload.city ? routePayload.city.trim().slice(0, 80) : null,
        ...geometry,
        elevation_gain_meters: Math.round(Number(routePayload.elevation_gain_meters || 0)),
        created_at: routePayload.created_at || new Date().toISOString()
    };

    // 1. Always persist to offline-first cache
    saveLocalCommunityRoute(record);

    // 2. If consented, synchronize with Supabase cloud
    let cloudSynced = false;
    let cloudError = null;
    if (consented && await hasSocialConsent()) {
        try {
            const { error } = await supabase
                .from('community_routes')
                .insert([record]);
            if (error) {
                console.warn('[SUPABASE] Failed to upload community route:', error.message);
                cloudError = error;
            } else {
                cloudSynced = true;
            }
        } catch (e) {
            console.warn('[SUPABASE] Network exception saving community route:', e);
            cloudError = e;
        }
    }

    return {
        success: true,
        route: record,
        cloudSynced,
        cloudError
    };
}

/**
 * Fetch nearby community routes within radiusKm of GPS coordinates
 * @param {Object} query - { lat, lng, radiusKm, limit }
 * @returns {Promise<Array>} List of nearby routes with distanceToStartKm
 */
export async function getNearbyCommunityRoutes({
    lat,
    lng,
    radiusKm = 5,
    limit = 30,
    searchTerm = '',
    includeAll = false
} = {}) {
    let cloudRoutes = [];
    if (await hasSocialConsent()) {
        try {
            let query = supabase.from('community_routes').select('*');
            if (searchTerm && searchTerm.trim()) {
                const safeTerm = sanitizeLikeTerm(searchTerm);
                if (safeTerm) {
                    query = query.ilike('name', `%${safeTerm}%`);
                }
            } else if (!includeAll && typeof lat === 'number' && typeof lng === 'number') {
                const latDelta = radiusKm / 111.0;
                const cosLat = Math.cos(lat * (Math.PI / 180));
                const lngDelta = radiusKm / (111.0 * (cosLat === 0 ? 1 : Math.abs(cosLat)));
                query = query
                    .gte('start_lat', lat - latDelta)
                    .lte('start_lat', lat + latDelta)
                    .gte('start_lng', lng - lngDelta)
                    .lte('start_lng', lng + lngDelta);
            }
            const { data, error } = await query.limit(50);
            if (!error && Array.isArray(data)) {
                cloudRoutes = data;
            }
        } catch (e) {
            console.warn('[SUPABASE] Nearby routes fetch warning:', e);
        }
    }

    // Merge with local routes (user-created local routes take priority)
    const local = getLocalCommunityRoutes();
    const map = new Map();
    local.forEach(r => {
        if (r && r.id) map.set(r.id, r);
    });
    cloudRoutes.forEach(r => {
        if (r && r.id && !map.has(r.id)) {
            map.set(r.id, r);
        }
    });

    let allRoutes = Array.from(map.values());

    // Search term filtering (name or city)
    if (searchTerm && searchTerm.trim()) {
        const term = searchTerm.trim().toLowerCase();
        allRoutes = allRoutes.filter(r =>
            (r.name && r.name.toLowerCase().includes(term)) ||
            (r.city && r.city.toLowerCase().includes(term))
        );
    }

    if (typeof lat === 'number' && typeof lng === 'number') {
        allRoutes.forEach(r => {
            // Internal calculateDistance returns meters, convert to km
            r.distanceToStartKm = calculateDistance(lat, lng, r.start_lat, r.start_lng) / 1000;
        });

        if (!includeAll && (!searchTerm || !searchTerm.trim())) {
            return allRoutes
                .filter(r => r.distanceToStartKm <= radiusKm)
                .sort((a, b) => a.distanceToStartKm - b.distanceToStartKm)
                .slice(0, limit);
        }

        return allRoutes
            .sort((a, b) => (a.distanceToStartKm ?? 9999) - (b.distanceToStartKm ?? 9999))
            .slice(0, limit);
    }

    return allRoutes.slice(0, limit);
}

/**
 * Get route by ID with local cache fallback
 */
export async function getCommunityRouteById(routeId) {
    if (!routeId) return null;

    const local = getLocalCommunityRoutes().find(r => r.id === routeId);

    if (await hasSocialConsent()) {
        try {
            const { data, error } = await supabase
                .from('community_routes')
                .select('*')
                .eq('id', routeId)
                .single();
            if (!error && data) {
                saveLocalCommunityRoute(data);
                return data;
            }
        } catch (e) { }
    }

    return local || null;
}

/**
 * Record a route effort (for PR and Community CR Leaderboards)
 */
export async function recordRouteEffort(effortPayload) {
    if (!effortPayload || (!effortPayload.route_id && !effortPayload.routeId)) {
        throw new Error('route_id is required to record effort');
    }

    const targetRouteId = effortPayload.route_id || effortPayload.routeId;
    let userId = effortPayload.user_id || effortPayload.userId;
    if (!userId) {
        try {
            userId = await getIdentity();
        } catch (e) {
            userId = 'runner_' + Math.random().toString(36).substring(2, 9);
        }
    }

    const effortId = effortPayload.id || (
        typeof crypto !== 'undefined' && crypto.randomUUID
            ? crypto.randomUUID()
            : 'effort-' + Date.now() + '-' + Math.random().toString(36).substring(2, 7)
    );

    const record = {
        id: effortId,
        route_id: targetRouteId,
        user_id: userId,
        elapsed_seconds: Math.round(Number(effortPayload.elapsed_seconds ?? effortPayload.elapsedTimeSeconds ?? 0)),
        moving_seconds: Math.round(Number(effortPayload.moving_seconds ?? effortPayload.movingTimeSeconds ?? 0)),
        avg_pace_seconds: Number(((effortPayload.avg_pace_seconds ?? effortPayload.avgPaceSeconds) || 0).toFixed(2)),
        completed_at: effortPayload.completed_at || effortPayload.completedAt || new Date().toISOString()
    };

    // Save locally
    try {
        const raw = localStorage.getItem(ROUTE_EFFORTS_LOCAL_KEY);
        const list = raw ? JSON.parse(raw) : [];
        list.unshift(record);
        localStorage.setItem(ROUTE_EFFORTS_LOCAL_KEY, JSON.stringify(list));
    } catch (e) { }

    let cloudSynced = false;
    let cloudError = null;
    if (await hasSocialConsent()) {
        try {
            const { error } = await supabase
                .from('route_efforts')
                .insert([record]);
            if (error) {
                cloudError = error;
            } else {
                cloudSynced = true;
            }
        } catch (e) {
            cloudError = e;
        }
    }

    return { success: true, effort: record, cloudSynced, cloudError };
}

const SEED_ROUTE_EFFORTS = {
    'seed-route-hamburg-alster': [
        { id: 'seed-effort-h-1', route_id: 'seed-route-hamburg-alster', user_id: 'VikingLifter', moving_seconds: 1125, elapsed_seconds: 1140, avg_pace_seconds: 270, completed_at: '2026-09-15T08:30:00Z' },
        { id: 'seed-effort-h-2', route_id: 'seed-route-hamburg-alster', user_id: 'KettlebellKai', moving_seconds: 1248, elapsed_seconds: 1260, avg_pace_seconds: 299, completed_at: '2026-09-18T17:15:00Z' }
    ],
    'seed-route-tokyo-palace': [
        { id: 'seed-effort-t-1', route_id: 'seed-route-tokyo-palace', user_id: 'TokyoStride', moving_seconds: 1090, elapsed_seconds: 1110, avg_pace_seconds: 262, completed_at: '2026-09-12T07:00:00Z' },
        { id: 'seed-effort-t-2', route_id: 'seed-route-tokyo-palace', user_id: 'BenchBrah', moving_seconds: 1290, elapsed_seconds: 1310, avg_pace_seconds: 310, completed_at: '2026-09-20T19:30:00Z' }
    ],
    'seed-route-munich-garden': [
        { id: 'seed-effort-m-1', route_id: 'seed-route-munich-garden', user_id: 'BavarianPacer', moving_seconds: 1220, elapsed_seconds: 1240, avg_pace_seconds: 270, completed_at: '2026-09-10T10:00:00Z' }
    ],
    'seed-route-varna-garden': [
        { id: 'seed-effort-v-1', route_id: 'seed-route-varna-garden', user_id: 'BlackSeaRunner', moving_seconds: 1150, elapsed_seconds: 1170, avg_pace_seconds: 274, completed_at: '2026-09-14T18:00:00Z' }
    ]
};

/**
 * Fetch leaderboard for a route, sorted by fastest moving time
 */
export async function getRouteLeaderboard(routeId, limit = 20) {
    if (!routeId) return [];

    let cloudEfforts = [];
    if (await hasSocialConsent()) {
        try {
            const { data, error } = await supabase
                .from('route_efforts')
                .select('*')
                .eq('route_id', routeId)
                .order('moving_seconds', { ascending: true })
                .limit(limit);

            if (!error && Array.isArray(data)) {
                cloudEfforts = data;
            }
        } catch (e) {
            console.warn('[SUPABASE] Fetch route leaderboard warning:', e);
        }
    }

    // Merge with local efforts
    let localEfforts = [];
    try {
        const raw = localStorage.getItem(ROUTE_EFFORTS_LOCAL_KEY);
        if (raw) {
            localEfforts = JSON.parse(raw).filter(e => e.route_id === routeId);
        }
    } catch (e) { }

    const seedList = SEED_ROUTE_EFFORTS[routeId] || [];

    const map = new Map();
    [...cloudEfforts, ...localEfforts, ...seedList].forEach(e => {
        if (e && e.id && !map.has(e.id)) {
            map.set(e.id, e);
        }
    });

    return Array.from(map.values())
        .sort((a, b) => a.moving_seconds - b.moving_seconds)
        .slice(0, limit);
}

// ============================================================================
// 3D GYM AVATAR STATE SYNC (Dedicated column with stats_payload JSONB fallback)
// ============================================================================

// Keep the same payload cap on storage, dedicated column and stats paths.
// Re-encode legacy objects through the public fields to exclude arbitrary nested data.
function cleanGymSnapshot(value) {
    try {
        if (!value || JSON.stringify(value).length > 8192) return null;
        if (typeof value === 'string') return decodeGymAvatarToken(value) ? value : null;
        if (typeof value.d === 'string') return decodeGymAvatarToken(value.d) ? { d: value.d } : null;
        if (Array.isArray(value) || !['v','hc','us','pm','headConfig','gender','upperStep','provenMaxes'].some(k => Object.hasOwn(value, k))) return null;
        const decoded = deserializeGymAvatarState(value);
        return decoded && encodeGymAvatarToken(decoded);
    } catch { return null; }
}

const gymReads = new Map();
const GYM_AVATAR_LOCAL_PREFIX = 'gym_avatar_state_cache_v1:';
const GYM_AVATAR_SELF_KEY = 'gym_avatar_state_self_v1';
let hasGymAvatarCol = null; // null = unknown, true = profiles.gym_avatar_state exists, false = use stats_payload.gym_avatar_state

function isUuidLike(val) {
    return typeof val === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val.trim());
}

function readCachedGymAvatarState(idKey) {
    if (!idKey) return null;
    try {
        const raw = localStorage.getItem(`${GYM_AVATAR_LOCAL_PREFIX}${String(idKey).trim().toLowerCase()}`);
        if (!raw) return null;
        const parsed = JSON.parse(raw);
        return cleanGymSnapshot(parsed);
    } catch (e) {
        return null;
    }
}

function writeCachedGymAvatarState(idKey, stateObj, isSelf = false) {
    if (!stateObj || (typeof stateObj !== 'object' && typeof stateObj !== 'string')) return;
    try {
        const serialized = JSON.stringify(stateObj);
        if (idKey) {
            localStorage.setItem(`${GYM_AVATAR_LOCAL_PREFIX}${String(idKey).trim().toLowerCase()}`, serialized);
        }
        if (isSelf) {
            localStorage.setItem('gym_avatar_state_self_owner', idKey);
            localStorage.setItem(GYM_AVATAR_SELF_KEY, serialized);
        }
    } catch (e) { }
}

/**
 * Save compact 3D gym avatar state (face, skin, gender, hypertrophy steps, proven maxes)
 * to Supabase `profiles` (preferring `gym_avatar_state` column, falling back to `stats_payload.gym_avatar_state`)
 * with localStorage cache fallback. Fails gracefully without throwing.
 */
export async function saveGymAvatarState(userId, serializedState) {
    const cleanState = cleanGymSnapshot(serializedState);
    if (!cleanState) return null;

    const resolvedId = (userId && typeof userId === 'string' && userId.trim())
        ? userId.trim()
        : ((await getLocalPubkey().catch(() => null)) || 'self');

    // Always cache locally first so offline / immediate reads succeed
    writeCachedGymAvatarState(resolvedId, cleanState, true);

    try {
        if (!await hasSocialConsent() || globalThis.navigator?.onLine === false) return null;
        const pubkey = await getIdentity();
        if (!pubkey || pubkey === 'error_loading_identity') return null;
        const matchCol = isUuidLike(resolvedId) ? 'id' : 'pubkey';
        const matchVal = matchCol === 'id' ? resolvedId : pubkey;
        if (matchCol === 'pubkey' && resolvedId !== 'self' && resolvedId !== pubkey) return null;
        const now = new Date().toISOString();
        const write = fields => supabase.from('profiles')
            .update({ ...fields, updated_at: now }).eq(matchCol, matchVal);
        if (hasGymAvatarCol !== false) {
            const { data, error } = await write({ gym_avatar_state: cleanState }).select('pubkey').maybeSingle();
            if (!error) {
                hasGymAvatarCol = true;
                return data ? cleanState : null;
            }
            if (!['PGRST204', '42703'].includes(error.code)) return null;
            hasGymAvatarCol = false;
        }
        // Compare updated_at to avoid overwriting a concurrent stats publish.
        const { data: row, error } = await supabase.from('profiles')
            .select('stats_payload, updated_at').eq(matchCol, matchVal).maybeSingle();
        if (error || !row) return null;
        const query = write({ stats_payload: { ...row.stats_payload, gym_avatar_state: cleanState } });
        const guarded = row.updated_at ? query.eq('updated_at', row.updated_at) : query.is('updated_at', null);
        const result = await guarded.select('pubkey').maybeSingle();
        return !result.error && result.data ? cleanState : null;
    } catch { return null; }
}

/**
 * Fetch a friend's synced 3D gym avatar state from Supabase `profiles`
 * (checking `gym_avatar_state` column or `stats_payload.gym_avatar_state`),
 * falling back to localStorage cache or `null`. Never throws.
 */
export async function fetchFriendGymState(friendUserId) {
    if (!friendUserId || typeof friendUserId !== 'string') return null;
    const cleanId = friendUserId.trim();
    if (!cleanId) return null;

    // Simulated lifters have no cloud profile row; return cache or null immediately
    if (isSimulatedPubkey(cleanId)) {
        return readCachedGymAvatarState(cleanId);
    }

    const key = cleanId.toLowerCase();
    const request = {};
    gymReads.set(key, request);
    try {
        if (!await hasSocialConsent()) return null;

        const matchCol = isUuidLike(cleanId) ? 'id' : 'pubkey';
        let rowData = null;

        if (hasGymAvatarCol !== false) {
            const { data, error } = await supabase
                .from('profiles')
                .select('gym_avatar_state, stats_payload')
                .eq(matchCol, cleanId)
                .maybeSingle();

            if (!error) {
                hasGymAvatarCol = true;
                rowData = data;
            } else {
                const errMsg = String(error?.message || error?.details || '');
                if (error?.code === 'PGRST204' || error?.code === '42703' || errMsg.includes('gym_avatar_state')) {
                    hasGymAvatarCol = false;
                } else {
                    return !error.code && await hasSocialConsent() ? readCachedGymAvatarState(cleanId) : null;
                }
            }
        }

        if (!rowData && hasGymAvatarCol === false) {
            const { data, error } = await supabase
                .from('profiles')
                .select('stats_payload')
                .eq(matchCol, cleanId)
                .maybeSingle();

            if (!error) {
                rowData = data;
            }
        }

        if (!await hasSocialConsent() || gymReads.get(key) !== request) return null;
        const state = cleanGymSnapshot(rowData?.gym_avatar_state) || cleanGymSnapshot(rowData?.stats_payload?.gym_avatar_state);
        if (state && (typeof state === 'object' || (typeof state === 'string' && state.trim().length > 0))) {
            writeCachedGymAvatarState(cleanId, state, false);
            return state;
        }
        localStorage.removeItem(GYM_AVATAR_LOCAL_PREFIX + key);
        return null;
    } catch (e) {
        return await hasSocialConsent() ? readCachedGymAvatarState(cleanId) : null;
    } finally {
        if (gymReads.get(key) === request) gymReads.delete(key);
    }
}
