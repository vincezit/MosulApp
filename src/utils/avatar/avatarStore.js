import { FACE_DETAILS } from './faceControls.js';
import { EXPRESSIONS, expressionIndex } from './expressions.js';
import { regionalScores } from './adaptivePhysique.js';
import { MUSCLES, validScores } from './muscleScores.js';
/**
 * avatarStore.js
 * State management and localStorage persistence for user avatar customizations.
 */

import { DEFAULT_AVATAR_CONFIG } from './avatarConstants.js';
import { publicUrl } from '../publicUrl.js';

const AVATAR_STORAGE_KEY = 'pwa_user_avatar';
const GYM_AVATAR_STORAGE_KEY = 'strengthopti_gym_avatar_v1';
const GYM_LAST_SYNCED_TOKEN_KEY = 'strengthopti_gym_last_synced_g2';

const HAIR_STYLE_TABLE = [
    'none', 'short01', 'short02', 'short03', 'short04',
    'bob01', 'bob02', 'ponytail01', 'braid01', 'long01', 'afro01',
];
const HAIR_COLOR_TABLE = [
    '#1a1a1c', '#38251a', '#633c24', '#8c3b22', '#c8a25a', '#dcd6c8', '#9aa0a8',
];
const EYE_COLOR_TABLE = [
    '#ffffff', '#f2e4cc', '#d4e8ff', '#d4f0dc', '#ffe3bd',
];
const LEAGUE_TIER_TABLE = [
    { name: 'Bronze', hex: '#d97706' },
    { name: 'Silver', hex: '#94a3b8' },
    { name: 'Gold', hex: '#eab308' },
    { name: 'Platinum', hex: '#22d3ee' },
    { name: 'Diamond', hex: '#e879f9' },
];

function bytesToBase64Url(bytes) {
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    const b64 = typeof btoa === 'function'
        ? btoa(bin)
        : globalThis.Buffer.from(bytes).toString('base64');
    return b64.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str) {
    const pad = str.length % 4 === 0 ? '' : '='.repeat(4 - (str.length % 4));
    const b64 = str.replace(/-/g, '+').replace(/_/g, '/') + pad;
    if (typeof atob === 'function') {
        const bin = atob(b64);
        const out = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
        return out;
    }
    return new Uint8Array(globalThis.Buffer.from(b64, 'base64'));
}

function deriveImbalanceLabel(u, l) {
    if (u <= 1 && l <= 1) return 'Starter Physique';
    const diff = u - l;
    if (diff >= 3) return 'Skip-Leg-Day Alert';
    if (diff === 2) return 'Upper Dominant';
    if (diff <= -3) return 'Leg Specialist';
    if (diff === -2) return 'Lower Dominant';
    return 'Balanced Physique';
}

/**
 * Default 3D head configuration — mirrors DEFAULT_HEAD_CONFIG from src/avatar/headBuilderLoader.js
 * kept here as plain data so avatarStore/gymStatsEngine never pull Three.js into the main bundle.
 */
export const DEFAULT_GYM_HEAD_CONFIG = {
    enabled: true,
    hairStyle: 'short02',
    hairColor: '#38251a',
    eyeColor: '#ffffff',
    morphs: {
        masculine: 0.55,
        feminine: 0.0,
        head_square: 0.2,
        head_round: 0.0,
        jaw_wide: 0.25,
        chin_strong: 0.2,
        cheekbones: 0.25,
        nose_wide: 0.0,
        nose_long: 0.0,
        eye_size: 0.0,
        mouth_wide: 0.0,
        lips_full: 0.0,
    },
};

export const DEFAULT_GYM_AVATAR_STATE = {
    gender: 'male',
    skinTone: 0.36,
    headConfig: DEFAULT_GYM_HEAD_CONFIG,
};

const LEGACY_SKIN_TONE_MAP = {
    pale: 0.10,
    light: 0.24,
    tanned: 0.42,
    olive: 0.56,
    brown: 0.74,
    dark: 0.90,
};

const MORPH_KEYS = Object.keys(DEFAULT_GYM_HEAD_CONFIG.morphs);
const FACE_BYTES = 2 + FACE_DETAILS.length;
const PROFILE_LENGTHS = [36, 38 + MUSCLES.length, 38 + 2 * MUSCLES.length];

function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

export function normalizeGender(gender) {
    if (typeof gender === 'string') {
        const g = gender.trim().toLowerCase();
        if (g === 'female' || g === 'feminine' || g === 'f' || g === 'woman') {
            return 'female';
        }
    }
    return 'male';
}

export function normalizeSkinTone(skinTone) {
    if (typeof skinTone === 'number' && Number.isFinite(skinTone)) {
        return Math.round(clamp(skinTone, 0, 1) * 1000) / 1000;
    }
    if (typeof skinTone === 'string') {
        const trimmed = skinTone.trim().toLowerCase();
        if (LEGACY_SKIN_TONE_MAP[trimmed] !== undefined) {
            return LEGACY_SKIN_TONE_MAP[trimmed];
        }
        const parsed = Number(trimmed);
        if (Number.isFinite(parsed)) {
            return Math.round(clamp(parsed, 0, 1) * 1000) / 1000;
        }
    }
    return DEFAULT_GYM_AVATAR_STATE.skinTone;
}

export function normalizeHeadConfig(headConfig) {
    const src = headConfig && typeof headConfig === 'object' ? headConfig : {};
    const srcMorphs = src.morphs && typeof src.morphs === 'object' ? src.morphs : {};
    const morphs = {};
    for (const { key, min, max } of FACE_DETAILS) {
        const value = Number(srcMorphs[key]);
        if (Number.isFinite(value) && value) morphs[key] = Math.round(clamp(value, min, max) * 100) / 100;
    }
    for (const key of MORPH_KEYS) {
        const raw = srcMorphs[key];
        const fallback = DEFAULT_GYM_HEAD_CONFIG.morphs[key];
        const num = Number.isFinite(Number(raw)) ? Number(raw) : fallback;
        morphs[key] = Math.round(clamp(num, -0.4, 1.0) * 100) / 100;
    }
    const rawHairStyle = typeof src.hairStyle === 'string' ? src.hairStyle.trim() : '';
    const safeHairStyle = HAIR_STYLE_TABLE.includes(rawHairStyle) ? rawHairStyle : DEFAULT_GYM_HEAD_CONFIG.hairStyle;
    const rawHairColor = typeof src.hairColor === 'string' ? src.hairColor.trim() : '';
    const safeHairColor = /^#[0-9a-f]{6}$/i.test(rawHairColor) ? rawHairColor : DEFAULT_GYM_HEAD_CONFIG.hairColor;
    const rawEyeColor = typeof src.eyeColor === 'string' ? src.eyeColor.trim() : '';
    const safeEyeColor = /^#[0-9a-f]{6}$/i.test(rawEyeColor) ? rawEyeColor : DEFAULT_GYM_HEAD_CONFIG.eyeColor;

    return {
        enabled: src.enabled !== false,
        expression: EXPRESSIONS[expressionIndex(src.expression)],
        hairStyle: safeHairStyle,
        hairColor: safeHairColor,
        eyeColor: safeEyeColor,
        morphs,
    };
}

/**
 * Load persisted 3D Gym avatar state ({ gender, skinTone, headConfig })
 */
export function getSavedGymAvatarState() {
    try {
        if (typeof localStorage !== 'undefined') {
            const raw = localStorage.getItem(GYM_AVATAR_STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                return {
                    gender: normalizeGender(parsed?.gender),
                    skinTone: normalizeSkinTone(parsed?.skinTone),
                    headConfig: normalizeHeadConfig(parsed?.headConfig),
                };
            }
            // Fallback: seed gender & skinTone from legacy avatar config if present
            const legacyRaw = localStorage.getItem(AVATAR_STORAGE_KEY);
            if (legacyRaw) {
                const legacy = JSON.parse(legacyRaw);
                const gender = normalizeGender(legacy?.gender);
                const headConfig = normalizeHeadConfig(
                    gender === 'female'
                        ? {
                            ...DEFAULT_GYM_HEAD_CONFIG,
                            hairStyle: 'ponytail01',
                            morphs: {
                                ...DEFAULT_GYM_HEAD_CONFIG.morphs,
                                masculine: 0.0,
                                feminine: 0.65,
                                head_square: 0.0,
                                head_round: 0.15,
                                jaw_wide: -0.1,
                                chin_strong: 0.0,
                                cheekbones: 0.35,
                            },
                        }
                        : DEFAULT_GYM_HEAD_CONFIG
                );
                return {
                    gender,
                    skinTone: normalizeSkinTone(legacy?.skinTone),
                    headConfig,
                };
            }
        }
    } catch (e) {
        console.warn('Failed to load 3D gym avatar state from localStorage', e);
    }
    return {
        gender: DEFAULT_GYM_AVATAR_STATE.gender,
        skinTone: DEFAULT_GYM_AVATAR_STATE.skinTone,
        headConfig: normalizeHeadConfig(DEFAULT_GYM_HEAD_CONFIG),
    };
}

/**
 * Persist 3D Gym avatar state ({ gender, skinTone, headConfig }) to localStorage
 */
export function saveGymAvatarState(state) {
    const normalized = {
        gender: normalizeGender(state?.gender),
        skinTone: normalizeSkinTone(state?.skinTone),
        headConfig: normalizeHeadConfig(state?.headConfig),
    };
    try {
        if (typeof localStorage !== 'undefined') {
            localStorage.setItem(GYM_AVATAR_STORAGE_KEY, JSON.stringify(normalized));
        }
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('strengthopti:gym_avatar_updated', { detail: normalized }));
        }
    } catch (e) {
        console.error('Failed to save 3D gym avatar state', e);
    }
    return normalized;
}

/**
 * Bit-packed v2 encoder for Supabase sync of a full GymProfileData object.
 * Compresses gender, skin tone, hairstyle, hair/eye colors, 12 facial morphs,
 * upper/lower physique steps, 4 proven maxes (0.5 kg precision), rank ID,
 * league tier & standing, and 8-value hypertrophy breakdown into 36 bytes
 * plus optional muscle scores (M1) or scores and current condition (M2)
 * and an optional face suffix for extra sliders.
 */
export function encodeGymAvatarToken(gymProfile) {
    if (!gymProfile || typeof gymProfile !== 'object') return null;

    const headConfig = normalizeHeadConfig(gymProfile.headConfig);
    const scores = gymProfile.hypertrophy?.muscleScores;
    if (scores != null && !validScores(scores)) return null;
    const condition = gymProfile.hypertrophy?.muscleCondition;
    if (condition != null && (!scores || !validScores(condition))) return null;
    const version = condition ? 2 : 1;
    const size = PROFILE_LENGTHS[scores ? version : 0];
    const hasFace = FACE_DETAILS.some(({ key }) => headConfig.morphs[key]);
    const bytes = new Uint8Array(size + (hasFace ? FACE_BYTES : 0));
    if (hasFace) {
        bytes.set([0x46, 0], size);
        FACE_DETAILS.forEach(({ key }, i) => {
            bytes[size + 2 + i] = 100 + Math.round((headConfig.morphs[key] || 0) * 100);
        });
    }
    if (scores) {
        bytes.set([0x4d, version], 36);
        MUSCLES.forEach((key, i) => {
            bytes[38 + i] = Math.round(scores[key] * 255 / 100);
            if (condition) bytes[38 + MUSCLES.length + i] = Math.round(condition[key] * 255 / 100);
        });
    }
    const isFemale = normalizeGender(gymProfile.gender) === 'female';
    const hsIdx = Math.max(0, HAIR_STYLE_TABLE.indexOf(headConfig.hairStyle));
    const hcIdx = Math.max(0, HAIR_COLOR_TABLE.indexOf((headConfig.hairColor || '').toLowerCase()));
    const ecIdx = Math.max(0, EYE_COLOR_TABLE.indexOf((headConfig.eyeColor || '').toLowerCase()));

    bytes[0] = 2;
    bytes[1] = (isFemale ? 1 : 0) | ((headConfig.enabled ? 1 : 0) << 1) | ((hsIdx & 0x0f) << 2);
    // Use the two reserved high bits. Neutral preserves the exact legacy token.
    bytes[1] |= expressionIndex(headConfig.expression) << 6;
    bytes[2] = (hcIdx & 0x0f) | ((ecIdx & 0x0f) << 4);
    bytes[3] = Math.round(normalizeSkinTone(gymProfile.skinTone) * 255);

    for (let i = 0; i < MORPH_KEYS.length && i < 12; i++) {
        const val = clamp(Number(headConfig.morphs[MORPH_KEYS[i]]) || 0, -0.4, 1.0);
        bytes[4 + i] = Math.round(((val + 0.4) / 1.4) * 255);
    }

    const us = clamp(Math.round(Number(gymProfile.upperStep) || 1), 1, 10);
    const ls = clamp(Math.round(Number(gymProfile.lowerStep) || 1), 1, 10);
    bytes[16] = ((us & 0x0f) << 4) | (ls & 0x0f);

    const pm = gymProfile.provenMaxes || {};
    const writeKgHalf = (offset, kg) => {
        const enc = clamp(Math.round((Number(kg) || 0) * 2), 0, 65535);
        bytes[offset] = (enc >> 8) & 0xff;
        bytes[offset + 1] = enc & 0xff;
    };
    writeKgHalf(17, pm.squatKg);
    writeKgHalf(19, pm.benchKg);
    writeKgHalf(21, pm.deadliftKg);
    writeKgHalf(23, pm.maxDumbbellKg);

    const rk = gymProfile.rank || {};
    bytes[25] = clamp(Math.round(Number(rk.id) || 1), 1, 255);

    const lg = gymProfile.league || {};
    const tierLower = String(lg.tierName || 'bronze').trim().toLowerCase();
    const tierIdx = Math.max(0, LEAGUE_TIER_TABLE.findIndex((t) => t.name.toLowerCase() === tierLower));
    bytes[26] = tierIdx;
    bytes[27] = clamp(Math.round(Number(lg.standing) || 1), 1, 255);

    const hy = gymProfile.hypertrophy || {};
    const ub = hy.upperBreakdown || {};
    const lb = hy.lowerBreakdown || {};
    bytes[28] = clamp(Math.round(Number(ub.volume) || 0), 0, 100);
    bytes[29] = clamp(Math.round(Number(ub.strength) || 0), 0, 100);
    bytes[30] = clamp(Math.round(Number(ub.consistency) || 0), 0, 100);
    bytes[31] = clamp(Math.round(Number(ub.activeWeeks) || 0), 0, 255);
    bytes[32] = clamp(Math.round(Number(lb.volume) || 0), 0, 100);
    bytes[33] = clamp(Math.round(Number(lb.strength) || 0), 0, 100);
    bytes[34] = clamp(Math.round(Number(lb.consistency) || 0), 0, 100);
    bytes[35] = clamp(Math.round(Number(lb.activeWeeks) || 0), 0, 255);

    return `g2:${bytesToBase64Url(bytes)}`;
}

export function decodeGymAvatarToken(token) {
    if (typeof token !== 'string' || !token.startsWith('g2:')) return null;
    try {
        let bytes = base64UrlToBytes(token.slice(3));
        if (bytesToBase64Url(bytes) !== token.slice(3)) return null;
        const faceStart = bytes.length - FACE_BYTES;
        const details = {};
        if (PROFILE_LENGTHS.includes(faceStart)) {
            // Earlier trial profiles used the reserved byte for a face index.
            // Keep their slider edits, ignoring the retired base shape.
            if (bytes[faceStart] !== 0x46 || bytes[faceStart + 1] > 8) return null;
            for (const [i, { key, min, max }] of FACE_DETAILS.entries()) {
                const value = (bytes[faceStart + 2 + i] - 100) / 100;
                if (value < min || value > max) return null;
                if (value) details[key] = value;
            }
            bytes = bytes.subarray(0, faceStart);
        }
        const conditioned = bytes.length === 38 + 2 * MUSCLES.length;
        const extended = conditioned || bytes.length === 38 + MUSCLES.length;
        if ((!extended && bytes.length !== 36) || bytes[0] !== 2 ||
            (extended && (bytes[36] !== 0x4d || bytes[37] !== (conditioned ? 2 : 1)))) return null;

        const gender = (bytes[1] & 1) ? 'female' : 'male';
        const enabled = Boolean((bytes[1] >> 1) & 1);
        const hsIdx = (bytes[1] >> 2) & 0x0f;
        const hcIdx = bytes[2] & 0x0f;
        const ecIdx = (bytes[2] >> 4) & 0x0f;
        const skinTone = Math.round((bytes[3] / 255) * 1000) / 1000;

        if (hsIdx >= HAIR_STYLE_TABLE.length || hcIdx >= HAIR_COLOR_TABLE.length ||
            ecIdx >= EYE_COLOR_TABLE.length || bytes[26] >= LEAGUE_TIER_TABLE.length ||
            [bytes[16] >> 4, bytes[16] & 15].some(step => step < 1 || step > 10) ||
            [28,29,30,32,33,34].some(i => bytes[i] > 100)) return null;
        const morphs = {};
        for (let i = 0; i < MORPH_KEYS.length && i < 12; i++) {
            morphs[MORPH_KEYS[i]] = Math.round(((bytes[4 + i] / 255) * 1.4 - 0.4) * 100) / 100;
        }

        const headConfig = normalizeHeadConfig({
            enabled,
            expression: EXPRESSIONS[bytes[1] >> 6],
            hairStyle: HAIR_STYLE_TABLE[hsIdx] || DEFAULT_GYM_HEAD_CONFIG.hairStyle,
            hairColor: HAIR_COLOR_TABLE[hcIdx] || DEFAULT_GYM_HEAD_CONFIG.hairColor,
            eyeColor: EYE_COLOR_TABLE[ecIdx] || DEFAULT_GYM_HEAD_CONFIG.eyeColor,
            morphs: { ...morphs, ...details },
        });

        const upperStep = clamp((bytes[16] >> 4) & 0x0f, 1, 10);
        const lowerStep = clamp(bytes[16] & 0x0f, 1, 10);

        const readKgHalf = (offset) => ((bytes[offset] << 8) | bytes[offset + 1]) / 2;
        const provenMaxes = {
            squatKg: readKgHalf(17),
            benchKg: readKgHalf(19),
            deadliftKg: readKgHalf(21),
            maxDumbbellKg: readKgHalf(23),
        };

        const rankId = Math.max(1, bytes[25]);
        const tierEntry = LEAGUE_TIER_TABLE[bytes[26]] || LEAGUE_TIER_TABLE[0];
        const standing = Math.max(1, bytes[27]);

        const readScores = offset => Object.fromEntries(MUSCLES.map((k,i)=>[k, bytes[offset+i]*100/255]));
        const muscleScores = extended ? readScores(38) : undefined;
        const ub = { volume: bytes[28], strength: bytes[29], consistency: bytes[30], activeWeeks: bytes[31] };
        const lb = { volume: bytes[32], strength: bytes[33], consistency: bytes[34], activeWeeks: bytes[35] };
        const upperScore = Math.round((ub.volume * 0.45 + ub.strength * 0.35 + ub.consistency * 0.20) * 10) / 10;
        const lowerScore = Math.round((lb.volume * 0.45 + lb.strength * 0.35 + lb.consistency * 0.20) * 10) / 10;

        return {
            gender,
            skinTone,
            headConfig,
            upperStep,
            lowerStep,
            hypertrophy: {
                ...(extended && { muscleScores }),
                ...(conditioned ? { ...regionalScores(muscleScores), muscleCondition: readScores(38 + MUSCLES.length) }
                    : {upperScore, lowerScore}),
                upperBreakdown: ub,
                lowerBreakdown: lb,
                imbalanceLabel: deriveImbalanceLabel(upperStep, lowerStep),
            },
            provenMaxes,
            rank: {
                id: rankId,
                name: '',
                imageUrl: publicUrl(`ranks/${rankId}.webp`),
            },
            league: {
                tierName: tierEntry.name,
                standing,
                colorHex: tierEntry.hex,
            },
        };
    } catch {
        return null;
    }
}

export function getLastSyncedGymToken(id = 'self') {
    try {
        return typeof localStorage !== 'undefined'
            ? localStorage.getItem(GYM_LAST_SYNCED_TOKEN_KEY + '/' + id)
            : null;
    } catch {
        return null;
    }
}

export function setLastSyncedGymToken(token, id = 'self') {
    try {
        if (typeof localStorage !== 'undefined' && typeof token === 'string') {
            localStorage.setItem(GYM_LAST_SYNCED_TOKEN_KEY + '/' + id, token);
        }
    } catch {
        // ignore storage quota errors
    }
}

/**
 * Compact serializer for Supabase sync of a full GymProfileData object.
 * All forms retain the 36-byte g2 prefix. Strict older readers may reject new extensions.
 */
export function serializeGymAvatarState(gymProfile) {
    return encodeGymAvatarToken(gymProfile);
}

/**
 * Unpacks a Supabase `gym_avatar_state` payload (`g2:...` token, v1 JSON, or expanded object)
 * into normalized GymProfileData partial fields.
 */
export function deserializeGymAvatarState(payload) {
    if (!payload) return null;
    if (typeof payload === 'string' && payload.startsWith('g2:')) {
        return decodeGymAvatarToken(payload);
    }
    let obj = payload;
    if (typeof payload === 'string') {
        try {
            obj = JSON.parse(payload, (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v));
        } catch {
            return null;
        }
    }
    if (typeof obj === 'string' && obj.startsWith('g2:')) {
        return decodeGymAvatarToken(obj);
    }
    if (obj && typeof obj === 'object' && typeof obj.d === 'string' && obj.d.startsWith('g2:')) {
        return decodeGymAvatarToken(obj.d);
    }
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    if (obj.v != null && obj.v !== 1) return null;
    if (obj.hypertrophy?.muscleScores != null && !validScores(obj.hypertrophy.muscleScores)) return null;

    if (obj.hypertrophy?.muscleCondition != null &&
        (!validScores(obj.hypertrophy.muscleScores) || !validScores(obj.hypertrophy.muscleCondition))) return null;

    // Compact v1 format
    if (obj.v === 1 || obj.hc || obj.us !== undefined || obj.pm) {
        const hc = obj.hc || {};
        const rawMorphs = hc.m && typeof hc.m === 'object' ? hc.m : {};
        const fullMorphs = {};
        for (const key of MORPH_KEYS) {
            fullMorphs[key] = rawMorphs[key] !== undefined ? Number(rawMorphs[key]) : 0;
        }
        const headConfig = normalizeHeadConfig({
            enabled: hc.en !== false,
            hairStyle: hc.hs,
            hairColor: hc.hcol,
            eyeColor: hc.ecol,
            morphs: fullMorphs,
        });

        const hy = obj.hy || null;
        const pm = obj.pm || null;
        const rk = obj.rk || null;
        const lg = obj.lg || null;

        return {
            gender: normalizeGender(obj.g ?? obj.gender),
            skinTone: normalizeSkinTone(obj.st ?? obj.skinTone),
            headConfig,
            upperStep: obj.us !== undefined ? clamp(Math.round(Number(obj.us) || 1), 1, 10) : undefined,
            lowerStep: obj.ls !== undefined ? clamp(Math.round(Number(obj.ls) || 1), 1, 10) : undefined,
            hypertrophy: hy ? {
                upperScore: Number(hy.u) || 0,
                lowerScore: Number(hy.l) || 0,
                upperBreakdown: {
                    volume: Number(hy.ub?.v) || 0,
                    strength: Number(hy.ub?.s) || 0,
                    consistency: Number(hy.ub?.c) || 0,
                    activeWeeks: Number(hy.ub?.w) || 0,
                },
                lowerBreakdown: {
                    volume: Number(hy.lb?.v) || 0,
                    strength: Number(hy.lb?.s) || 0,
                    consistency: Number(hy.lb?.c) || 0,
                    activeWeeks: Number(hy.lb?.w) || 0,
                },
                imbalanceLabel: hy.imb || 'Balanced Physique',
            } : undefined,
            provenMaxes: pm ? {
                squatKg: Number(pm.sq) || 0,
                benchKg: Number(pm.bp) || 0,
                deadliftKg: Number(pm.dl) || 0,
                maxDumbbellKg: Number(pm.db) || 0,
            } : undefined,
            rank: rk ? (() => {
                const safeRankId = clamp(Math.round(Number(rk.id) || 1), 1, 255);
                return {
                    id: safeRankId,
                    name: typeof rk.n === 'string' ? rk.n.slice(0, 40) : 'Dormant Virus',
                    imageUrl: publicUrl(`ranks/${safeRankId}.webp`),
                };
            })() : undefined,
            league: lg ? {
                tierName: lg.t || 'Bronze',
                standing: Math.max(1, Math.round(Number(lg.s) || 1)),
                colorHex: lg.c || '#d97706',
            } : undefined,
        };
    }

    // Already-expanded format
    const safeExpandedRank = obj.rank && typeof obj.rank === 'object' ? (() => {
        const safeRankId = clamp(Math.round(Number(obj.rank.id) || 1), 1, 255);
        return {
            id: safeRankId,
            name: typeof obj.rank.name === 'string' ? obj.rank.name.slice(0, 40) : 'Dormant Virus',
            imageUrl: publicUrl(`ranks/${safeRankId}.webp`),
        };
    })() : undefined;

    return {
        gender: normalizeGender(obj.gender),
        skinTone: normalizeSkinTone(obj.skinTone),
        headConfig: obj.headConfig ? normalizeHeadConfig(obj.headConfig) : undefined,
        upperStep: obj.upperStep !== undefined ? clamp(Math.round(Number(obj.upperStep) || 1), 1, 10) : undefined,
        lowerStep: obj.lowerStep !== undefined ? clamp(Math.round(Number(obj.lowerStep) || 1), 1, 10) : undefined,
        hypertrophy: obj.hypertrophy || undefined,
        provenMaxes: obj.provenMaxes || undefined,
        rank: safeExpandedRank,
        league: obj.league || undefined,
    };
}

/**
 * Load persisted avatar config or fallback to defaults
 */
export function getSavedAvatarConfig() {
    try {
        const raw = localStorage.getItem(AVATAR_STORAGE_KEY);
        if (raw) {
            const parsed = JSON.parse(raw);
            return {
                ...DEFAULT_AVATAR_CONFIG,
                ...parsed,
                equipped: {
                    ...DEFAULT_AVATAR_CONFIG.equipped,
                    ...(parsed.equipped || {})
                },
                colors: {
                    ...DEFAULT_AVATAR_CONFIG.colors,
                    ...(parsed.colors || {})
                }
            };
        }
    } catch (e) {
        console.warn('Failed to load avatar config from localStorage', e);
    }
    return DEFAULT_AVATAR_CONFIG;
}

/**
 * Persist avatar config to localStorage
 */
export function saveAvatarConfig(config) {
    try {
        const serialized = JSON.stringify(config);
        localStorage.setItem(AVATAR_STORAGE_KEY, serialized);
        // Dispatch custom event for real-time synchronization across UI components
        if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('strengthopti:avatar_updated', { detail: config }));
        }
        return config;
    } catch (e) {
        console.error('Failed to save avatar config', e);
        return config;
    }
}

/**
 * Equips an item in a specific slot
 */
export function equipAvatarItem(currentConfig, slot, itemId) {
    const updated = {
        ...currentConfig,
        equipped: {
            ...currentConfig.equipped,
            [slot]: itemId
        }
    };
    return saveAvatarConfig(updated);
}

/**
 * Updates color styling
 */
export function updateAvatarColors(currentConfig, colorUpdates = {}) {
    const updated = {
        ...currentConfig,
        colors: {
            ...currentConfig.colors,
            ...colorUpdates
        }
    };
    return saveAvatarConfig(updated);
}

/**
 * Formats avatar config into a compressed payload for Supabase cloud sync
 */
export function serializeAvatarForCloud(config) {
    if (!config) return null;
    return {
        g: config.gender === 'feminine' ? 'f' : 'm',
        st: config.skinTone || 'tanned',
        hs: config.hairStyle || 'fade',
        hc: config.hairColor || 'jet_black',
        fh: config.facialHair || 'stubble',
        eq: config.equipped || {},
        col: config.colors || {},
        w: config.simulated1RM || 100
    };
}

/**
 * Unpacks cloud payload back to full config
 */
export function deserializeAvatarFromCloud(payload) {
    if (!payload) return DEFAULT_AVATAR_CONFIG;
    return {
        gender: payload.g === 'f' ? 'feminine' : 'masculine',
        skinTone: payload.st || 'tanned',
        hairStyle: payload.hs || 'fade',
        hairColor: payload.hc || 'jet_black',
        facialHair: payload.fh || 'stubble',
        equipped: {
            ...DEFAULT_AVATAR_CONFIG.equipped,
            ...(payload.eq || {})
        },
        colors: {
            ...DEFAULT_AVATAR_CONFIG.colors,
            ...(payload.col || {})
        },
        simulated1RM: payload.w || 100
    };
}
