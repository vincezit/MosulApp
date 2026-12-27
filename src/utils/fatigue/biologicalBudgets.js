import {
    getExerciseMetadata,
    getLiftKey,
    calculateE1RM,
    calculateRPEConfidence,
    getBlendedIntensity
} from '../helpers.js';
import { solveLM } from '../mhe/lmSolver.js';

/**
 * Physiological time constants (in seconds) grounded in resistance-training
 * and phosphorus-MRS kinetics:
 * - pcrBaseLower / Upper: fast PCr + acute excitability (Harris 1976; Bogdanis 1995/96)
 * - metabolic: H+ / Pi / Ca2+ EC-coupling & glycolytic recovery (~18 min tau)
 * - structural: glycogen + myofibrillar/EIMD remodeling (~17.3 h -> 25% remaining @ 24h)
 * - cnsAcute: acute motor-unit firing / arousal transient (~11 min tau)
 * - cnsChronic: autonomic / central fatigue (~12.65 h -> 15% remaining @ 24h)
 * - axial: spinal compression & paraspinal structural tolerance (~26.2 h -> 40% remaining @ 24h)
 */
export const BIOLOGICAL_CONSTANTS = Object.freeze({
    MODEL_VERSION: 2,
    TAU_EXCITABILITY_SEC: 13.0,
    EXCITABILITY_ACIDITY_SLOWING_ALPHA: 0.90,
    TAU_PCR_LOWER_SEC: 44,
    TAU_PCR_UPPER_SEC: 76,
    PCR_ACIDITY_SLOWING_ALPHA: 3.10,
    TAU_METABOLIC_SEC: 465,
    TAU_STRUCTURAL_SEC: 62316,
    TAU_CNS_ACUTE_SEC: 445,
    TAU_CNS_CHRONIC_SEC: 45540,
    TAU_AXIAL_SEC: 94320,
    AXIAL_KG_EXPONENT: 0.62,
    TAU_WORKLOAD_SEC: 3600,
    DISCOUNT_FLOOR: 0.55,
    REST_MIN_WORKING_SEC: 10,
    REST_MIN_DROP_MYO_SEC: 5,
    REST_MAX_SANE_SEC: 900,
    INTER_EXERCISE_DEFAULT_REST_SEC: 240
});

export const BIOLOGICAL_PARAM_BOUNDS = Object.freeze({
    workCapacity: { default: 1.0, min: 0.65, max: 1.60, sigmaPrior: 0.25 },
    tauFastMult: { default: 1.0, min: 0.55, max: 1.75, sigmaPrior: 0.25 },
    tauSlowMult: { default: 1.0, min: 0.60, max: 1.65, sigmaPrior: 0.25 },
    liftEta: { default: 1.0, min: 0.65, max: 1.55, sigmaPrior: 0.20 }
});

const UPPER_MUSCLES = new Set([
    'chest', 'front_delt', 'side_delt', 'rear_delt', 'shoulders',
    'triceps', 'biceps', 'lats', 'traps', 'upper_back', 'forearms', 'arms', 'back'
]);

const LOWER_MUSCLES = new Set([
    'quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'hip_flexors'
]);

const TARGET_REST_BY_TYPE_SEC = Object.freeze({
    drop: 15,
    dropset: 15,
    myo: 15,
    myoreps: 15,
    rest_pause: 15,
    warmup: 60
});

const EXP_MOD_MAP = Object.freeze({
    beg: 1.15,
    nov: 1.15,
    int: 1.0,
    adv: 0.88,
    elite: 0.82
});

const clamp = (val, min, max) => Math.max(min, Math.min(max, val));

const safeFinite = (val, fallback = 0) => {
    if (val === null || val === undefined || typeof val === 'boolean' || typeof val === 'object') {
        return fallback;
    }
    if (typeof val === 'string' && val.trim() === '') {
        return fallback;
    }
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
};

const getSetType = (s) => String(s?.setType || s?.type || 'working').toLowerCase();

const isWarmupSet = (s) => {
    const t = getSetType(s);
    return t === 'warmup' || t === 'warm-up' || t === 'warm_up' || Boolean(s?.isWarmup) || Boolean(s?.isAutoSuggested);
};

/**
 * Create a normalized biological fatigue parameter bundle with safe defaults.
 */
export const createBiologicalParams = (overrides = {}) => {
    const src = overrides && typeof overrides === 'object' && !Array.isArray(overrides) ? overrides : {};
    const liftEta = {};
    if (src.liftEta && typeof src.liftEta === 'object' && !Array.isArray(src.liftEta)) {
        for (const [k, v] of Object.entries(src.liftEta)) {
            if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
            liftEta[k] = clamp(
                safeFinite(v, BIOLOGICAL_PARAM_BOUNDS.liftEta.default),
                BIOLOGICAL_PARAM_BOUNDS.liftEta.min,
                BIOLOGICAL_PARAM_BOUNDS.liftEta.max
            );
        }
    }
    return {
        modelVersion: BIOLOGICAL_CONSTANTS.MODEL_VERSION,
        workCapacity: clamp(
            safeFinite(src.workCapacity, BIOLOGICAL_PARAM_BOUNDS.workCapacity.default),
            BIOLOGICAL_PARAM_BOUNDS.workCapacity.min,
            BIOLOGICAL_PARAM_BOUNDS.workCapacity.max
        ),
        tauFastMult: clamp(
            safeFinite(src.tauFastMult, BIOLOGICAL_PARAM_BOUNDS.tauFastMult.default),
            BIOLOGICAL_PARAM_BOUNDS.tauFastMult.min,
            BIOLOGICAL_PARAM_BOUNDS.tauFastMult.max
        ),
        tauSlowMult: clamp(
            safeFinite(src.tauSlowMult, BIOLOGICAL_PARAM_BOUNDS.tauSlowMult.default),
            BIOLOGICAL_PARAM_BOUNDS.tauSlowMult.min,
            BIOLOGICAL_PARAM_BOUNDS.tauSlowMult.max
        ),
        liftEta,
        aerobicFitness: clamp(safeFinite(src.aerobicFitness, 1.0), 0.75, 1.35),
        observationBuffer: Array.isArray(src.observationBuffer)
            ? src.observationBuffer.filter((tr) => tr && typeof tr === 'object' && !Array.isArray(tr)).slice(-36)
            : [],
        updateCount: Math.max(0, Math.floor(safeFinite(src.updateCount, 0))),
        lastUpdatedAt: src.lastUpdatedAt || null
    };
};

/**
 * Hydrate persisted biological parameters from storage/cloud/backups.
 * Any unversioned (v1) or older-version payload resets cleanly to fresh
 * unlearned defaults (updateCount: 0, neutral 1.0 factors, empty buffer)
 * so legacy calibration artifacts cannot carry over into v2.
 */
export const hydrateBiologicalParams = (saved = null) => {
    if (!saved || typeof saved !== 'object' || Array.isArray(saved) || saved.modelVersion !== BIOLOGICAL_CONSTANTS.MODEL_VERSION) {
        return createBiologicalParams();
    }
    return createBiologicalParams(saved);
};

/**
 * Create an initial (or deeply cloned) normalized biological pool state.
 * All reserves live in (0, 1] where 1.0 represents fully rested baseline.
 */
export const createPoolState = (initial = null) => {
    const src = initial && typeof initial === 'object' ? initial : {};
    const cloneMap = (m) => {
        const out = {};
        if (m && typeof m === 'object') {
            for (const [k, v] of Object.entries(m)) {
                out[k] = clamp(safeFinite(v, 1.0), 0.01, 1.0);
            }
        }
        return out;
    };
    return {
        excitability: cloneMap(src.excitability),
        pcr: cloneMap(src.pcr),
        metabolic: cloneMap(src.metabolic),
        structural: cloneMap(src.structural),
        cnsAcute: clamp(safeFinite(src.cnsAcute, 1.0), 0.01, 1.0),
        cnsChronic: clamp(safeFinite(src.cnsChronic, 1.0), 0.01, 1.0),
        axial: clamp(safeFinite(src.axial, 1.0), 0.01, 1.0),
        sessionWorkLoad: Math.max(0, safeFinite(src.sessionWorkLoad, 0)),
        lastEventTimestamp: src.lastEventTimestamp || null
    };
};

/**
 * Classify an exercise's anatomical distribution (upper vs lower ratio,
 * isolation concentration, normalized muscle weights, and regional PCr kinetics).
 */
export const analyzeExerciseProfile = (exerciseSource, metaOverride = null) => {
    const meta = metaOverride || getExerciseMetadata(exerciseSource);
    const rawMuscles = meta?.muscles && typeof meta.muscles === 'object' ? meta.muscles : { unknown: 100 };
    let entries = Object.entries(rawMuscles).filter(([, w]) => {
        const n = safeFinite(w, NaN);
        return Number.isFinite(n) && n > 0;
    });
    if (entries.length === 0) entries = [['unknown', 100]];
    const totalWeight = entries.reduce((sum, [, w]) => sum + Number(w), 0) || 100;
    const peakWeight = entries.reduce((mx, [, w]) => Math.max(mx, Number(w)), 0) || 1;

    let upperSum = 0;
    let lowerSum = 0;
    const normalizedShare = {};
    const primeNormalized = {};

    for (const [m, wRaw] of entries) {
        const w = Number(wRaw);
        normalizedShare[m] = w / totalWeight;
        primeNormalized[m] = w / peakWeight;
        if (UPPER_MUSCLES.has(m)) upperSum += w;
        else if (LOWER_MUSCLES.has(m)) lowerSum += w;
    }

    const anatomicalTotal = upperSum + lowerSum;
    const upperFraction = anatomicalTotal > 0 ? upperSum / anatomicalTotal : 0.5;
    const primeFraction = peakWeight / totalWeight;
    const catLower = String(meta?.category || '').toLowerCase();
    const isEndurance = catLower === 'endurance';
    const isIsometric = catLower === 'isometric';
    const isBodyweight = catLower === 'bodyweight';
    const cnsFactor = clamp(safeFinite(meta?.cns, 0.5), 0, 2.0);
    const axialFactor = clamp(safeFinite(meta?.axial, 0), 0, 2.5);

    // Smaller / upper-body muscles clear PCr marginally slower and suffer greater
    // local acute metabolic occlusion per repetition than large lower-body compounds.
    const isSingleJoint = cnsFactor <= 0.45 && primeFraction >= 0.70;
    const localOcclusionScale = 1.0 + 0.58 * upperFraction + (isSingleJoint ? 0.16 : 0);

    return {
        meta,
        entries,
        totalWeight,
        peakWeight,
        normalizedShare,
        primeNormalized,
        upperFraction,
        lowerFraction: 1 - upperFraction,
        primeFraction,
        isSingleJoint,
        isEndurance,
        isIsometric,
        isBodyweight,
        cnsFactor,
        axialFactor,
        localOcclusionScale
    };
};

const getMuscleBaseTauPcr = (muscle, params, enduranceProfile = null) => {
    const isUpper = UPPER_MUSCLES.has(muscle);
    const baseTau = isUpper
        ? BIOLOGICAL_CONSTANTS.TAU_PCR_UPPER_SEC
        : BIOLOGICAL_CONSTANTS.TAU_PCR_LOWER_SEC;
    // Higher aerobic fitness speeds PCr resynthesis via mitochondrial oxidative ATP flux.
    let aerobicBoost = safeFinite(params?.aerobicFitness, 1.0);
    if (enduranceProfile?.cs && Number(enduranceProfile.cs) > 0) {
        aerobicBoost = clamp(0.85 + Number(enduranceProfile.cs) * 0.05, 0.85, 1.25);
    }
    return (baseTau * params.tauFastMult) / aerobicBoost;
};

/**
 * Advance all biological pools forward continuously by deltaSec >= 0 seconds.
 * Uses exact exponential integrals so advance(advance(s, t1), t2) === advance(s, t1 + t2)
 * identically (semigroup invariant for any irregular inter-set or multi-day gap).
 */
export const advancePools = (pools, deltaSec, rawParams = null, context = {}) => {
    const ctx = context && typeof context === 'object' ? context : {};
    const dt = Math.max(0, safeFinite(deltaSec, 0));
    const state = createPoolState(pools);
    if (dt === 0) return state;

    const params = createBiologicalParams(rawParams);
    const fastMult = params.tauFastMult;
    const slowMult = params.tauSlowMult;

    const tauExc0 = BIOLOGICAL_CONSTANTS.TAU_EXCITABILITY_SEC * (0.50 + 0.50 * fastMult);
    const tauMeta = BIOLOGICAL_CONSTANTS.TAU_METABOLIC_SEC * (0.50 * slowMult + 0.50 * fastMult);
    const tauStruct = BIOLOGICAL_CONSTANTS.TAU_STRUCTURAL_SEC * slowMult;
    const tauCnsAcute = BIOLOGICAL_CONSTANTS.TAU_CNS_ACUTE_SEC * fastMult;
    const tauCnsChronic = BIOLOGICAL_CONSTANTS.TAU_CNS_CHRONIC_SEC * slowMult;
    const tauAxial = BIOLOGICAL_CONSTANTS.TAU_AXIAL_SEC * slowMult;

    const decayMeta = Math.exp(-dt / tauMeta);
    const decayStruct = Math.exp(-dt / tauStruct);

    const allMuscles = new Set([
        ...Object.keys(state.excitability),
        ...Object.keys(state.pcr),
        ...Object.keys(state.metabolic),
        ...Object.keys(state.structural)
    ]);

    for (const m of allMuscles) {
        const dMeta0 = 1 - safeFinite(state.metabolic[m], 1.0);
        const dExc0 = 1 - safeFinite(state.excitability[m], 1.0);
        const dPcr0 = 1 - safeFinite(state.pcr[m], 1.0);
        const dStruct0 = 1 - safeFinite(state.structural[m], 1.0);

        // Immediate post-set sarcolemmal excitability / acute ATP-transient recovery
        // (rapidly clears over 15-45s via exact acidosis-modulated semigroup integral).
        if (dExc0 > 1e-6) {
            const kExc = BIOLOGICAL_CONSTANTS.EXCITABILITY_ACIDITY_SLOWING_ALPHA * dMeta0;
            let effectiveExcSec = dt;
            if (kExc > 1e-6) {
                effectiveExcSec = dt + tauMeta * Math.log((1 + kExc * decayMeta) / (1 + kExc));
                effectiveExcSec = Math.max(0, effectiveExcSec);
            }
            const remExc = dExc0 * Math.exp(-effectiveExcSec / tauExc0);
            state.excitability[m] = clamp(1 - remExc, 0.01, 1.0);
        } else {
            state.excitability[m] = 1.0;
        }

        // Exact closed-form integral of dt / (tau_pcr_0 * (1 + alpha * dMeta0 * exp(-t / tauMeta)))
        // so intracellular acidosis slowing (Harris 1976 / Bogdanis 1995) obeys exact semigroup composition.
        if (dPcr0 > 1e-6) {
            const tauPcr0 = getMuscleBaseTauPcr(m, params, ctx.enduranceProfile);
            const k = BIOLOGICAL_CONSTANTS.PCR_ACIDITY_SLOWING_ALPHA * dMeta0;
            let effectivePcrSec = dt;
            if (k > 1e-6) {
                effectivePcrSec = dt + tauMeta * Math.log((1 + k * decayMeta) / (1 + k));
                effectivePcrSec = Math.max(0, effectivePcrSec);
            }
            const remPcr = dPcr0 * Math.exp(-effectivePcrSec / tauPcr0);
            state.pcr[m] = clamp(1 - remPcr, 0.01, 1.0);
        } else {
            state.pcr[m] = 1.0;
        }

        state.metabolic[m] = clamp(1 - dMeta0 * decayMeta, 0.01, 1.0);
        state.structural[m] = clamp(1 - dStruct0 * decayStruct, 0.01, 1.0);
    }

    state.cnsAcute = clamp(1 - (1 - state.cnsAcute) * Math.exp(-dt / tauCnsAcute), 0.01, 1.0);
    state.cnsChronic = clamp(1 - (1 - state.cnsChronic) * Math.exp(-dt / tauCnsChronic), 0.01, 1.0);
    state.axial = clamp(1 - (1 - state.axial) * Math.exp(-dt / tauAxial), 0.01, 1.0);
    state.sessionWorkLoad = state.sessionWorkLoad * Math.exp(-dt / BIOLOGICAL_CONSTANTS.TAU_WORKLOAD_SEC);

    if (ctx.timestamp) {
        state.lastEventTimestamp = ctx.timestamp;
    }
    return state;
};

/**
 * Deterministic target rest duration (seconds) before a set starts.
 * Guarantees set recommendations remain stable while resting.
 */
export const getTargetRestSec = (exerciseSource, set = {}, isFirstSet = false, metaOverride = null, preferredRestSec = null) => {
    const s = set && typeof set === 'object' ? set : {};
    const targetRaw = s.targetRest;
    const hasTarget = Number.isFinite(safeFinite(targetRaw, NaN)) && safeFinite(targetRaw, 0) > 0;
    if (isFirstSet && !hasTarget) return 0;
    const setType = getSetType(s);
    if (hasTarget) {
        return clamp(Number(targetRaw), BIOLOGICAL_CONSTANTS.REST_MIN_DROP_MYO_SEC, BIOLOGICAL_CONSTANTS.REST_MAX_SANE_SEC);
    }
    if (TARGET_REST_BY_TYPE_SEC[setType] !== undefined) {
        return TARGET_REST_BY_TYPE_SEC[setType];
    }
    const prefRaw = safeFinite(preferredRestSec, NaN);
    if (Number.isFinite(prefRaw) && prefRaw >= BIOLOGICAL_CONSTANTS.REST_MIN_WORKING_SEC) {
        return clamp(prefRaw, BIOLOGICAL_CONSTANTS.REST_MIN_WORKING_SEC, BIOLOGICAL_CONSTANTS.REST_MAX_SANE_SEC);
    }
    const meta = metaOverride || getExerciseMetadata(exerciseSource);
    const cns = safeFinite(meta?.cns, 0.5);
    const axial = safeFinite(meta?.axial, 0);

    const rawReps = safeFinite(s.reps, NaN);
    const rawRpe = safeFinite(s.rpe, NaN);
    const hasIntensityContext = Number.isFinite(rawReps) || Number.isFinite(rawRpe);

    if (hasIntensityContext) {
        const effReps = Number.isFinite(rawReps) && rawReps > 0 ? clamp(rawReps, 1, 50) : 8;
        const effRpe = Number.isFinite(rawRpe) && rawRpe > 0 ? clamp(rawRpe, 4, 10) : 8;
        const estIntensity = getBlendedIntensity(effReps + (10 - effRpe), 36);

        if (cns >= 0.85 || axial >= 0.70) {
            if ((effReps <= 2 && effRpe >= 9.5) || (estIntensity >= 0.94 && effRpe >= 9.0)) return 300;
            if ((effReps <= 4 && effRpe >= 8.5) || estIntensity >= 0.88) return 240;
            return 180;
        }
        if (cns >= 0.55 || axial >= 0.35) {
            if ((effReps <= 2 && effRpe >= 9.5) || (estIntensity >= 0.94 && effRpe >= 9.0)) return 240;
            if ((effReps <= 4 && effRpe >= 8.5) || estIntensity >= 0.88) return 210;
            if (effReps >= 8 && effRpe >= 9.5) return 180;
            return 150;
        }
        if (cns <= 0.45 && axial <= 0.25) {
            if (effReps <= 3 && effRpe >= 9.0) return 150;
            if (effReps >= 10 && effRpe >= 9.5) return 120;
            return 90;
        }
        if ((effReps <= 3 && effRpe >= 9.0) || estIntensity >= 0.90) return 180;
        return 120;
    }

    if (cns >= 0.9 || axial >= 0.8) return 180;
    if (cns >= 0.55 || axial >= 0.35) return 150;
    if (cns <= 0.45 && axial <= 0.25) return 90;
    return 120;
};

/**
 * Tracking-failure-resilient rest interval resolver:
 * - Never infers rest from passive wall-clock / keystroke gaps.
 * - Rejects accidental <10s double-tap timers on straight sets (falling back to target rest).
 * - Clamps abandoned >900s timers while marking reliableForTauFit=false so noise never poisons tau fitting.
 */
export const resolveEffectiveRest = (set = {}, exerciseSource = 'Squat', options = {}) => {
    const s = set && typeof set === 'object' ? set : {};
    const opts = options && typeof options === 'object' ? options : {};
    const isFirstSet = Boolean(opts.isFirstSet);
    const metaOverride = opts.meta || null;
    const targetRestSec = safeFinite(
        opts.targetRestSec,
        getTargetRestSec(exerciseSource, s, isFirstSet, metaOverride, opts.preferredRestSec)
    );
    const hasInterRest = Number.isFinite(safeFinite(opts.interExerciseRestSec, NaN));
    const fallbackFirstRest = hasInterRest ? Math.max(0, safeFinite(opts.interExerciseRestSec, 0)) : 0;

    if (isFirstSet && !hasInterRest && s.restTime == null) {
        return {
            restSec: 0,
            targetRestSec: 0,
            restSource: 'session_start',
            reliableForTauFit: false,
            wasClamped: false
        };
    }

    const setType = getSetType(s);
    const isDensitySet = setType === 'drop' || setType === 'dropset' || setType === 'myo' || setType === 'myoreps' || setType === 'partial' || setType === 'partials' || setType === 'rest_pause';
    const minValidTimer = isDensitySet ? BIOLOGICAL_CONSTANTS.REST_MIN_DROP_MYO_SEC : BIOLOGICAL_CONSTANTS.REST_MIN_WORKING_SEC;

    const explicitRaw = safeFinite(s.restTime, NaN);
    const hasNumericRest = Number.isFinite(explicitRaw);
    const sourceTag = s.restSource || (hasNumericRest && explicitRaw > 0 ? 'timer' : 'target');

    // Treat restTime <= 0 on non-density normal sets as unmeasured (legacy coerced null->0 bug).
    if (!hasNumericRest || (explicitRaw <= 0 && !isDensitySet) || sourceTag === 'target') {
        return {
            restSec: isFirstSet ? fallbackFirstRest : targetRestSec,
            targetRestSec,
            restSource: 'target',
            reliableForTauFit: false,
            wasClamped: false
        };
    }

    if (explicitRaw < minValidTimer) {
        // Accidental start-stop tap (<10s on straight set): ignore bogus measurement.
        return {
            restSec: isFirstSet ? fallbackFirstRest : targetRestSec,
            targetRestSec,
            restSource: 'rejected_short_tap',
            reliableForTauFit: false,
            wasClamped: false
        };
    }

    if (explicitRaw > BIOLOGICAL_CONSTANTS.REST_MAX_SANE_SEC) {
        // Forgotten timer left running: clamp physiological recovery credit to sane max,
        // and exclude from tauFastMult identification.
        return {
            restSec: BIOLOGICAL_CONSTANTS.REST_MAX_SANE_SEC,
            targetRestSec,
            restSource: 'clamped_outlier',
            reliableForTauFit: false,
            wasClamped: true
        };
    }

    return {
        restSec: explicitRaw,
        targetRestSec,
        restSource: sourceTag === 'manual' ? 'manual' : 'timer',
        reliableForTauFit: sourceTag === 'timer' || sourceTag === 'manual',
        wasClamped: false
    };
};

/**
 * Apply multiplicative physiological pool depletion from one completed set.
 * Reuses getExerciseMetadata & getBlendedIntensity conventions cleanly.
 */
export const depletePoolsFromSet = (pools, set = {}, oneRM = 100, exerciseSource = 'Squat', rawParams = null, options = {}) => {
    const s = set && typeof set === 'object' ? set : {};
    const opts = options && typeof options === 'object' ? options : {};
    const state = createPoolState(pools);
    const params = createBiologicalParams(rawParams);
    const liftKey = opts.liftKey || getLiftKey(exerciseSource);
    const profile = analyzeExerciseProfile(exerciseSource, opts.meta || null);

    const wc = params.workCapacity;
    const liftScale = Object.hasOwn(params.liftEta, liftKey) ? safeFinite(params.liftEta[liftKey], 1.0) : 1.0;
    const expKey = String(opts.experienceLevel || 'int').toLowerCase();
    const expMod = Object.hasOwn(EXP_MOD_MAP, expKey) ? EXP_MOD_MAP[expKey] : 1.0;

    const rawType = String(opts.type || '').toLowerCase().trim();
    const rawSport = String(opts.sportType || '').toLowerCase().trim();
    const isEnduranceHintRe = /\b(run|running|jog|jogging|sprint|sprinting|hike|hiking|ruck|rucking|cycle|cycling|bike|biking|swim|swimming|row|rowing|elliptical|cardio|endurance)\b/;
    const isExplicitEndurance = rawType === 'endurance' || rawType === 'cardio'
        || isEnduranceHintRe.test(rawType)
        || isEnduranceHintRe.test(rawSport);

    if (profile.isEndurance || isExplicitEndurance) {
        const mins = clamp(safeFinite(s.duration, safeFinite(s.reps, 30)), 1, 240);
        const rpe = clamp(safeFinite(s.rpe, 7), 1, 10);
        const effFactor = Math.pow(clamp((rpe - 2.5) / 7.5, 0.08, 1.15), 1.4);
        const baseDose = (mins / 40) * effFactor * (expMod / wc);

        const isImpactRe = /\b(run|running|jog|jogging|sprint|sprinting|hike|hiking|ruck|rucking)\b/;
        const isLowImpactRe = /\b(cycle|cycling|bike|biking|swim|swimming|row|rowing|elliptical)\b/;
        let useLowImpact = false;
        for (const candidate of [
            rawSport,
            (rawType !== 'endurance' && rawType !== 'cardio') ? rawType : '',
            String(exerciseSource || '').toLowerCase()
        ]) {
            if (!candidate) continue;
            if (isImpactRe.test(candidate)) { useLowImpact = false; break; }
            if (isLowImpactRe.test(candidate)) { useLowImpact = true; break; }
        }
        const structRate = useLowImpact ? 0.24 * 0.45 : 0.24;
        const axialRate = useLowImpact ? 0.12 * 0.35 : 0.12;

        for (const [m, share] of Object.entries(profile.primeNormalized)) {
            const curStruct = safeFinite(state.structural[m], 1.0);
            const curMeta = safeFinite(state.metabolic[m], 1.0);
            const curPcr = safeFinite(state.pcr[m], 1.0);
            const curExc = safeFinite(state.excitability[m], 1.0);
            state.structural[m] = clamp(curStruct * Math.exp(-baseDose * structRate * share), 0.01, 1.0);
            state.metabolic[m] = clamp(curMeta * Math.exp(-baseDose * 0.14 * share), 0.01, 1.0);
            state.pcr[m] = clamp(curPcr * Math.exp(-baseDose * 0.12 * share), 0.01, 1.0);
            state.excitability[m] = clamp(curExc * Math.exp(-0.20 * effFactor * share), 0.01, 1.0);
        }
        state.cnsChronic = clamp(state.cnsChronic * Math.exp(-baseDose * 0.18 * profile.cnsFactor), 0.01, 1.0);
        state.cnsAcute = clamp(state.cnsAcute * Math.exp(-baseDose * 0.16 * profile.cnsFactor), 0.01, 1.0);
        state.axial = clamp(state.axial * Math.exp(-baseDose * axialRate * profile.axialFactor), 0.01, 1.0);
        return state;
    }

    if (profile.isIsometric || getSetType(opts) === 'isometric') {
        const holdSec = clamp(safeFinite(s.duration, safeFinite(s.reps, 30)), 5, 600);
        const rpe = clamp(safeFinite(s.rpe, 7.5), 4, 10);
        const rpeNorm = clamp((rpe - 3.5) / 6.5, 0.05, 1.05);
        const failureDrive = Math.pow(rpeNorm, 1.75);
        const pcrDrive = 0.28 + 0.72 * Math.pow(rpeNorm, 1.25);
        const holdFactor = Math.pow(holdSec / 45, 0.55);
        const addedKg = Math.max(0, safeFinite(s.weight, 0));
        const loadMult = 1 + Math.min(0.5, addedKg * 0.008);
        const globalScale = (expMod * liftScale) / wc;

        const dExcIso = 1.15 * (0.30 + 0.70 * pcrDrive) * holdFactor * loadMult * globalScale;
        const dPcrIso = 0.26 * pcrDrive * holdFactor * loadMult * globalScale;
        const dMetaIso = 0.045 * failureDrive * holdFactor * loadMult * globalScale;
        const dStructIso = 0.0025 * Math.pow(rpeNorm, 1.8) * holdFactor * loadMult * globalScale;

        for (const [m, share] of Object.entries(profile.primeNormalized)) {
            state.excitability[m] = clamp(safeFinite(state.excitability[m], 1.0) * Math.exp(-dExcIso * share), 0.01, 1.0);
            state.pcr[m] = clamp(safeFinite(state.pcr[m], 1.0) * Math.exp(-dPcrIso * share), 0.01, 1.0);
            state.metabolic[m] = clamp(safeFinite(state.metabolic[m], 1.0) * Math.exp(-dMetaIso * share), 0.01, 1.0);
            state.structural[m] = clamp(safeFinite(state.structural[m], 1.0) * Math.exp(-dStructIso * share), 0.01, 1.0);
        }
        state.cnsAcute = clamp(state.cnsAcute * Math.exp(-0.020 * profile.cnsFactor * pcrDrive * holdFactor * globalScale), 0.01, 1.0);
        state.cnsChronic = clamp(state.cnsChronic * Math.exp(-0.006 * profile.cnsFactor * failureDrive * holdFactor * globalScale), 0.01, 1.0);
        state.axial = clamp(state.axial * Math.exp(-0.007 * profile.axialFactor * failureDrive * holdFactor * globalScale), 0.01, 1.0);
        state.sessionWorkLoad += 0.22 * failureDrive * holdFactor;
        return state;
    }

    const reps = clamp(safeFinite(s.reps, 5), 1, 100);
    const rpe = clamp(safeFinite(s.rpe, 8), 4, 10);
    const weight = Math.max(0, safeFinite(s.weight, 0));
    const baseOneRM = safeFinite(oneRM, 100);
    const bw = Math.max(35, safeFinite(opts.bodyweight, 75));

    const rpeImplied = clamp(getBlendedIntensity(reps + (10 - rpe), safeFinite(opts.k, 36)), 0.18, 1.0);
    let intensity = rpeImplied;
    if (weight > 0 && baseOneRM > 0) {
        if (profile.isBodyweight) {
            const sysOneRM = baseOneRM > bw ? baseOneRM : bw + baseOneRM;
            const bwRatio = clamp((bw + weight) / sysOneRM, 0.15, 1.25);
            intensity = Math.max(bwRatio, rpeImplied);
        } else {
            intensity = clamp(weight / baseOneRM, 0.15, 1.25);
        }
    }

    // Continuous proximity-to-failure drive anchored to Moran-Navarro (2017): no hardcoded step cutoffs.
    const rpeNorm = clamp((rpe - 3.5) / 6.5, 0.04, 1.05);
    const failureDrive = Math.pow(rpeNorm, 1.85);
    const pcrDrive = 0.25 + 0.75 * Math.pow(rpeNorm, 1.35);

    const rawRepTurnover = Math.pow(reps / 8, 0.68);
    const maxTensionFloor = 0.42 * Math.pow(intensity, 1.85) * (0.55 + 0.45 * failureDrive);
    const contractionTurnover = Math.max(rawRepTurnover, maxTensionFloor);
    const glycolyticRepFactor = reps <= 2
        ? 0.22 * (reps / 2)
        : reps < 3
            ? 0.22 + (reps - 2) * (Math.pow(2.5 / 7.5, 0.72) - 0.22)
            : Math.pow((reps - 0.5) / 7.5, 0.72);

    const globalScale = (expMod * liftScale) / wc;

    // Coupled central & state feedback: pre-existing systemic CNS deficit smoothly raises recruitment strain from Set 1.
    const centralFeedbackAmp = 1 + 0.45 * (1 - state.cnsChronic) + 0.50 * (1 - state.cnsAcute);

    const dPcrBase = 0.65 * pcrDrive * Math.pow(intensity, 0.35) * contractionTurnover * profile.localOcclusionScale * globalScale;
    const excDrive = 0.20 + 0.80 * Math.pow(rpeNorm, 1.35);
    const excTurnover = Math.max(0.42 + 0.58 * Math.pow(reps / 8, 0.45), 0.72 * Math.pow(intensity, 1.4));
    const dExcBase = 1.65 * excDrive * excTurnover * profile.localOcclusionScale * globalScale;
    const dMetaBase = 0.076 * failureDrive * Math.pow(intensity, 0.30) * glycolyticRepFactor * (0.58 + 0.38 * profile.upperFraction + (profile.isSingleJoint ? 0.15 : 0)) * centralFeedbackAmp * globalScale;

    // Two continuous structural / E-C coupling pathways:
    //  1) Metabolic/volume EIMD & glycogen drain (scales smoothly with reps + intensity)
    //  2) High-force IIx sarcomeric / E-C strain (smooth saturation above intensity = 1.0)
    const strainIntensity = intensity <= 1.0 ? intensity : 1.0 + 0.025 * Math.tanh((intensity - 1.0) / 0.025);
    const volumeStructDose = 0.0185 * Math.pow(rpeNorm, 1.85) * Math.pow(reps / 8, 0.85) * Math.pow(intensity, 0.50);
    const peakTensionDose = 0.0145 * Math.pow(strainIntensity, 6.5) * Math.pow(rpeNorm, 3.5);
    const dStructBase = (volumeStructDose + peakTensionDose) * centralFeedbackAmp * globalScale;

    let avgMetaStrain = 0;
    for (const [m, share] of Object.entries(profile.primeNormalized)) {
        const curExc = safeFinite(state.excitability[m], 1.0);
        const curPcr = safeFinite(state.pcr[m], 1.0);
        const curMeta = safeFinite(state.metabolic[m], 1.0);
        const curStruct = safeFinite(state.structural[m], 1.0);

        // H+/Pi accumulation and glycogen/sarcomeric depletion raise local ATP cost and mechanical strain.
        const localStrainAmp = 1 + 1.45 * (1 - curMeta) + 0.85 * (1 - curStruct);
        const localPcrAmp = 1 + 1.10 * (1 - curMeta) + 0.30 * (1 - curStruct);
        avgMetaStrain += dMetaBase * share;

        state.excitability[m] = clamp(curExc * Math.exp(-dExcBase * share), 0.01, 1.0);
        state.pcr[m] = clamp(curPcr * Math.exp(-dPcrBase * localPcrAmp * share), 0.01, 1.0);
        state.metabolic[m] = clamp(curMeta * Math.exp(-dMetaBase * localStrainAmp * share), 0.01, 1.0);
        state.structural[m] = clamp(curStruct * Math.exp(-dStructBase * localStrainAmp * share), 0.01, 1.0);
    }

    // Supraspinal neural drive: continuous tension rate-coding * bounded Henneman high-threshold
    // motor-unit recruitment + Group III/IV afferent drive.
    const neuralTensionDrive = Math.pow(strainIntensity, 1.85);
    const htDrive = Math.pow(strainIntensity, 6.4) * Math.pow(rpeNorm, 3.6);
    const sigRaw = 1 / (1 + Math.exp(-6.5 * (htDrive - 0.80)));
    const sig0 = 1 / (1 + Math.exp(6.5 * 0.80));
    const sig1 = 1 / (1 + Math.exp(-6.5 * 0.20));
    const htGate = Math.max(0, (sigRaw - sig0) / (sig1 - sig0));
    const firingRateSurge = 1 + 0.60 * htDrive + 7.30 * htGate;
    const repNeuralFactor = 0.85 + 0.15 * Math.pow(reps / 6, 0.30);
    const afferentDrive = 0.18 * (0.35 + 0.65 * profile.cnsFactor) * avgMetaStrain;

    const dCnsAcute =
        (0.075 * profile.cnsFactor * (0.30 + 0.70 * Math.pow(rpeNorm, 1.5)) * neuralTensionDrive * repNeuralFactor * firingRateSurge + afferentDrive) *
        centralFeedbackAmp *
        globalScale;

    const dCnsChronic =
        (0.022 * profile.cnsFactor * Math.pow(rpeNorm, 1.95) * (0.50 * Math.pow(intensity, 1.1) * Math.pow(reps / 6, 0.30) + 1.65 * Math.pow(intensity * rpeNorm, 4.2)) + 0.06 * afferentDrive) *
        (1 + 1.15 * (1 - state.cnsChronic)) *
        globalScale;

    // Spinal compression & paraspinal bracing scale with absolute external barbell or system load (kg) anchored at 100kg.
    const effAxialKg = profile.isBodyweight
        ? (bw + weight)
        : (weight > 0 ? weight : (profile.isIsometric ? 75 : (baseOneRM > 0 ? intensity * baseOneRM : 100)));
    const absAxialLoadScale = Math.pow(clamp(effAxialKg, 20, 400) / 100, BIOLOGICAL_CONSTANTS.AXIAL_KG_EXPONENT);
    const dAxial =
        0.024 *
        profile.axialFactor *
        absAxialLoadScale *
        (0.30 + 0.70 * Math.pow(rpeNorm, 1.4)) *
        Math.pow(intensity, 1.15) *
        (0.72 + 0.28 * Math.pow(reps / 6, 0.40)) *
        (1 + 1.20 * (1 - state.axial)) *
        globalScale;

    state.cnsAcute = clamp(state.cnsAcute * Math.exp(-dCnsAcute), 0.01, 1.0);
    state.cnsChronic = clamp(state.cnsChronic * Math.exp(-dCnsChronic), 0.01, 1.0);
    state.axial = clamp(state.axial * Math.exp(-dAxial), 0.01, 1.0);

    // Passive activity marker kept solely for session-start / inter-exercise detection (never gates fatigue).
    state.sessionWorkLoad += failureDrive * (0.55 + 0.45 * profile.cnsFactor) * Math.pow(reps / 8, 0.5);

    return state;
};

/**
 * Compute pre-set capacity discount in [0.55, 1.0] from the current pre-set pool state
 * for the target exercise, along with decomposed channel deficits for diagnostics/UI.
 */
export const computePoolDiscount = (pools, exerciseSource = 'Squat', rawParams = null, options = {}) => {
    const opts = options && typeof options === 'object' ? options : {};
    const state = createPoolState(pools);
    const params = createBiologicalParams(rawParams);
    const liftKey = opts.liftKey || getLiftKey(exerciseSource);
    const liftScale = Object.hasOwn(params.liftEta, liftKey) ? safeFinite(params.liftEta[liftKey], 1.0) : 1.0;
    const profile = analyzeExerciseProfile(exerciseSource, opts.meta || null);

    let weightedLocalDeficit = 0;
    let peakLocalDeficit = 0;
    let weightedExcDeficit = 0;
    let peakExcDeficit = 0;
    let weightedPcrDeficit = 0;
    let weightedMetaDeficit = 0;
    let weightedStructDeficit = 0;

    for (const [m, share] of Object.entries(profile.normalizedShare)) {
        const dExc = 1 - safeFinite(state.excitability[m], 1.0);
        const dPcr = 1 - safeFinite(state.pcr[m], 1.0);
        const dMeta = 1 - safeFinite(state.metabolic[m], 1.0);
        const dStruct = 1 - safeFinite(state.structural[m], 1.0);

        // Buffered low-to-moderate PCr + smooth intracellular H+/Pi buffer saturation + PCr×H+ synergism.
        const pcrTerm = 0.125 * dPcr + 0.19 * Math.pow(dPcr, 2.0);
        const metaPow = Math.pow(dMeta, 2.5);
        const metaHill = 0.140 * (metaPow / (metaPow + Math.pow(0.10, 2.5)));
        const metaTerm = 0.040 * dMeta + metaHill + 0.56 * dMeta * dPcr;
        const localDef = pcrTerm + metaTerm + 0.50 * dStruct;
        weightedLocalDeficit += localDef * share;
        if (localDef > peakLocalDeficit) peakLocalDeficit = localDef;
        weightedExcDeficit += dExc * share;
        if (dExc > peakExcDeficit) peakExcDeficit = dExc;
        weightedPcrDeficit += dPcr * share;
        weightedMetaDeficit += dMeta * share;
        weightedStructDeficit += dStruct * share;
    }

    // Blend mean footprint deficit with peak prime-mover bottleneck so adding minor
    // synergists does not unrealistically dilute primary limiter fatigue.
    const effectiveLocalDeficit = 0.62 * weightedLocalDeficit + 0.38 * peakLocalDeficit;
    const effectiveExcDeficit = 0.62 * weightedExcDeficit + 0.38 * peakExcDeficit;

    const dCnsA = 1 - safeFinite(state.cnsAcute, 1.0);
    const cnsDeficit =
        (0.42 + 0.58 * profile.cnsFactor) *
        (0.092 * dCnsA + 0.34 * Math.pow(dCnsA, 1.75) + 0.185 * (1 - safeFinite(state.cnsChronic, 1.0)));

    const axialDeficit = 0.115 * profile.axialFactor * (1 - state.axial);

    // Pure physiology: capacity discount emerges solely from physical pool deficits (zero hardcoded session drift).
    const sessionDrift = 0;

    const rawDeficit = (effectiveLocalDeficit + cnsDeficit + axialDeficit) * Math.pow(liftScale, 0.55);
    const floor = BIOLOGICAL_CONSTANTS.DISCOUNT_FLOOR;
    const maxDrop = 1 - floor;
    const drop = maxDrop * Math.tanh(rawDeficit / maxDrop);
    const baseDiscount = clamp(1 - drop, floor, 1.0);
    const excGate = 1 - 0.26 * effectiveExcDeficit * Math.pow(liftScale, 0.35);
    const discount = clamp(baseDiscount * excGate, floor, 1.0);

    return {
        discount,
        effectiveLocalDeficit,
        effectiveExcDeficit,
        cnsDeficit,
        axialDeficit,
        sessionDrift,
        weightedExcDeficit,
        weightedPcrDeficit,
        weightedMetaDeficit,
        weightedStructDeficit
    };
};

/**
 * Predict pre-set live readiness & recovery clock ETA while a rest timer is active,
 * without altering the deterministic target-rest prescription shown on the set row.
 */
export const computeLiveRecoveryClock = (poolsAfterPrevSet, elapsedSec, targetRestSec, exerciseSource = 'Squat', params = null, options = {}) => {
    const dt = Math.max(0, safeFinite(elapsedSec, 0));
    const target = Math.max(0, safeFinite(targetRestSec, 120));
    const startPools = createPoolState(poolsAfterPrevSet);
    const currentPools = advancePools(startPools, dt, params, options);
    const targetPools = advancePools(startPools, target, params, options);

    const startInfo = computePoolDiscount(startPools, exerciseSource, params, options);
    const nowInfo = computePoolDiscount(currentPools, exerciseSource, params, options);
    const targetInfo = computePoolDiscount(targetPools, exerciseSource, params, options);

    // Measure true inter-set recovery progress (0% right after set -> 99% approaching target -> 100% only at/after target),
    // alongside absolute current vs target capacity vs fresh 100% baseline.
    const gainTotal = targetInfo.discount - startInfo.discount;
    const gainNow = nowInfo.discount - startInfo.discount;
    const discountFrac = gainTotal > 1e-4
        ? clamp(gainNow / gainTotal, 0, 1)
        : (target > 0 ? clamp(dt / target, 0, 1) : 1);
    const timeFrac = target > 0 ? clamp(dt / target, 0, 1) : 1;
    // Blend acute discount recovery with normalized timer progression so ultra-fast PCr
    // plateaus don't jump prematurely to 100% before CNS/acidosis reach target readiness.
    const recoveryProgress = 0.70 * discountFrac + 0.30 * timeFrac;
    const readinessPct = target <= 0
        ? 100
        : dt >= target
            ? 100
            : Math.min(99, Math.max(0, Math.round(recoveryProgress * 100)));

    const remainingSec = Math.max(0, Math.round(target - dt));

    return {
        elapsedSec: dt,
        targetRestSec: target,
        remainingSec,
        currentDiscount: nowInfo.discount,
        targetDiscount: targetInfo.discount,
        startDiscount: startInfo.discount,
        currentCapacityPct: Number((nowInfo.discount * 100).toFixed(1)),
        targetCapacityPct: Number((targetInfo.discount * 100).toFixed(1)),
        readinessPct,
        isTargetReached: dt >= target
    };
};

/**
 * Project continuous biological pool state back onto legacy { peripheral, cns, axial }
 * coordinates so Analytics.jsx / BodyFatigueMap.jsx / Dashboard.jsx keep compatible scales.
 */
export const projectPoolsToLegacyFatigue = (pools) => {
    const state = createPoolState(pools);
    const peripheral = {};
    const allMuscles = new Set([
        ...Object.keys(state.pcr),
        ...Object.keys(state.metabolic),
        ...Object.keys(state.structural)
    ]);

    for (const m of allMuscles) {
        const dStruct = 1 - safeFinite(state.structural[m], 1.0);
        const dMeta = 1 - safeFinite(state.metabolic[m], 1.0);
        const dPcr = 1 - safeFinite(state.pcr[m], 1.0);
        const val = dStruct * 58 + dMeta * 6.5 + dPcr * 1.2;
        if (val > 0.005) peripheral[m] = Number(val.toFixed(4));
    }

    const cns = Number((((1 - state.cnsChronic) * 28) + ((1 - state.cnsAcute) * 3.5)).toFixed(4));
    const axial = Number(((1 - state.axial) * 24).toFixed(4));

    return { peripheral, cns, axial };
};

/**
 * Cold-start / legacy bridge: lift existing persisted { peripheral, cns, axial }
 * values into an equivalent biological pool state (primarily populating structural/chronic
 * pools since legacy fatigue represents multi-hour / multi-day debt).
 */
export const liftPoolsFromLegacyFatigue = (legacyFatigue = {}) => {
    const state = createPoolState();
    const periph = legacyFatigue?.peripheral || {};
    for (const [m, rawVal] of Object.entries(periph)) {
        const v = Math.max(0, safeFinite(rawVal, 0));
        if (v > 0) {
            state.structural[m] = clamp(1 - Math.min(0.45, v / 58), 0.45, 1.0);
            state.metabolic[m] = 1.0;
            state.pcr[m] = 1.0;
        }
    }
    const cnsVal = Math.max(0, safeFinite(legacyFatigue?.cns, 0));
    const axialVal = Math.max(0, safeFinite(legacyFatigue?.axial, 0));
    state.cnsChronic = clamp(1 - Math.min(0.45, cnsVal / 28), 0.45, 1.0);
    state.axial = clamp(1 - Math.min(0.45, axialVal / 24), 0.45, 1.0);
    return state;
};

/**
 * Project daily systemic/axial readiness penalties onto persistent biological pool reserves
 * without mutating the input state.
 */
export const applyReadinessToPools = (pools, dailyReadiness = null) => {
    const state = createPoolState(pools);
    if (!dailyReadiness || !(Number(dailyReadiness.penalty) > 0)) {
        return state;
    }
    const penalty = clamp(Number(dailyReadiness.penalty), 0, 8);
    state.cnsChronic = clamp(state.cnsChronic * Math.exp(-0.045 * penalty), 0.01, 1.0);
    state.axial = clamp(state.axial * Math.exp(-0.030 * penalty), 0.01, 1.0);
    return state;
};

/**
 * Extract clean, outlier-weighted, dimensionless capacity observations from a committed session
 * using realized Set 1 (or earliest top working set if untagged ramp-up sets precede it)
 * so daily readiness fluctuations are factored out.
 */
export const extractSessionCalibrationTrace = (sets = [], exerciseSource = 'Squat', context = {}) => {
    const ctx = context && typeof context === 'object' ? context : {};
    const k = clamp(safeFinite(ctx.k, 36), 10, 60);
    const increment = Math.max(0.25, safeFinite(ctx.increment, 2.5));
    const liftKey = ctx.liftKey || getLiftKey(exerciseSource);
    const expLevel = ctx.experienceLevel || 'int';
    const prePools = createPoolState(ctx.initialPools);
    const meta = ctx.meta || getExerciseMetadata(exerciseSource);
    const bw = Math.max(35, safeFinite(ctx.bodyweight, 75));

    const validSets = (Array.isArray(sets) ? sets : []).filter((s) => {
        if (!s || typeof s !== 'object' || isWarmupSet(s)) return false;
        const w = safeFinite(s.weight, NaN);
        const r = safeFinite(s.reps, NaN);
        const rpe = safeFinite(s.rpe, NaN);
        return Number.isFinite(w) && w > 0 && Number.isFinite(r) && r >= 1 && Number.isFinite(rpe) && rpe >= 5 && rpe <= 10;
    });

    if (validSets.length < 2) return null;

    const rawE1RMs = validSets.map((s) => calculateE1RM(Number(s.weight), Number(s.reps), Number(s.rpe), k));
    const confs = validSets.map((s) => calculateRPEConfidence(Number(s.rpe), Number(s.reps)));
    if (!Number.isFinite(rawE1RMs[0]) || rawE1RMs[0] <= 0) return null;

    const hasRampUp = validSets.some((s, j) =>
        j > 0 &&
        Number(s.weight) > Number(validSets[0].weight) * 1.03 &&
        Number.isFinite(rawE1RMs[j]) &&
        rawE1RMs[j] > rawE1RMs[0] * 1.02
    );

    let anchorIdx = 0;
    let tracePools = prePools;
    if (hasRampUp) {
        const weightedE1RMs = rawE1RMs.map((e, j) => {
            if (!Number.isFinite(e) || e <= 0 || confs[j].totalWeight <= 0.1) return 0;
            return e * clamp(confs[j].totalWeight / 0.55, 0.25, 1.0);
        });
        const peakWeighted = weightedE1RMs.reduce((mx, v) => Math.max(mx, v), 0);
        if (peakWeighted <= 0) return null;
        const topIdx = weightedE1RMs.findIndex((v) => v >= peakWeighted * 0.97);
        if (topIdx < 0 || validSets.length - 1 - topIdx < 1) return null;
        anchorIdx = topIdx;

        // Replay skipped submaximal ramp-up sets onto tracePools so top sets retain authentic preload.
        const provisional1RM = Math.max(rawE1RMs[anchorIdx], 1);
        for (let rIdx = 0; rIdx < anchorIdx; rIdx++) {
            const rs = validSets[rIdx];
            const rRest = resolveEffectiveRest(rs, exerciseSource, {
                isFirstSet: rIdx === 0,
                interExerciseRestSec: rIdx === 0 ? (ctx.interExerciseRestSec ?? 0) : null,
                meta
            });
            if (rRest.restSec > 0) {
                tracePools = advancePools(tracePools, rRest.restSec, ctx.params);
            }
            const preDisc = computePoolDiscount(tracePools, exerciseSource, ctx.params, { liftKey, meta }).discount;
            tracePools = depletePoolsFromSet(tracePools, rs, provisional1RM, exerciseSource, ctx.params, {
                liftKey,
                experienceLevel: expLevel,
                preSetDiscount: preDisc,
                k,
                bodyweight: bw,
                meta
            });
        }
    }

    const workingSets = anchorIdx > 0 ? validSets.slice(anchorIdx) : validSets;
    const first = workingSets[0];
    const conf1 = confs[anchorIdx];
    if (conf1.totalWeight <= 0.1) return null;

    const rest1 = resolveEffectiveRest(first, exerciseSource, {
        isFirstSet: anchorIdx === 0,
        interExerciseRestSec: anchorIdx === 0 ? (ctx.interExerciseRestSec ?? 0) : null,
        meta
    });
    const preSet1Pools = rest1.restSec > 0 ? advancePools(tracePools, rest1.restSec, ctx.params) : tracePools;
    const d1Info = computePoolDiscount(preSet1Pools, exerciseSource, ctx.params, { liftKey, meta });
    const rawE1RM1 = rawE1RMs[anchorIdx];
    if (!Number.isFinite(rawE1RM1) || rawE1RM1 <= 0) return null;

    const anchor1RM = rawE1RM1 / d1Info.discount;
    const steps = [];

    for (let i = 0; i < workingSets.length; i++) {
        const s = workingSets[i];
        const isTraceStart = anchorIdx === 0 && i === 0;
        const restInfo = resolveEffectiveRest(s, exerciseSource, {
            isFirstSet: isTraceStart,
            interExerciseRestSec: isTraceStart ? (ctx.interExerciseRestSec ?? 0) : null,
            meta
        });
        const w = Number(s.weight);
        const r = Number(s.reps);
        const rpe = Number(s.rpe);
        const conf = confs[anchorIdx + i];
        const snr = 1 / (1 + Math.pow((4 * increment) / Math.max(w, 1), 2));
        const obsE1RM = rawE1RMs[anchorIdx + i];
        const obsRatio = Number.isFinite(obsE1RM) ? clamp(obsE1RM / anchor1RM, 0.45, 1.25) : null;

        // Hard failure (RPE 10) has slightly reduced RPE-ceiling certainty vs RPE 7-9.5 unless low-rep,
        // so use calculateRPEConfidence combined with quantization SNR.
        const weightVal = i === 0 ? 0 : conf.totalWeight * snr;

        steps.push({
            weight: w,
            reps: r,
            rpe,
            setType: getSetType(s),
            restSec: restInfo.restSec,
            restSource: restInfo.restSource,
            reliableForTauFit: restInfo.reliableForTauFit,
            obsRatio,
            obsWeight: Number(weightVal.toFixed(4))
        });
    }

    const hasIdPart = (v) => v !== undefined && v !== null && v !== '';
    const rawTraceId = typeof ctx.traceId === 'string' ? ctx.traceId.trim() : '';
    const traceId = rawTraceId
        || ((hasIdPart(ctx.sessionId) || hasIdPart(ctx.dayId))
            ? `${liftKey}:${hasIdPart(ctx.sessionId) ? ctx.sessionId : ''}:${hasIdPart(ctx.dayId) ? ctx.dayId : ''}`
            : null);

    return {
        traceId,
        liftKey,
        exerciseSource,
        expLevel,
        k,
        bodyweight: bw,
        anchor1RM,
        initialPools: tracePools,
        steps
    };
};

const simulateTracePredictions = (trace, testParams) => {
    let pools = createPoolState(trace.initialPools);
    const preds = [];
    for (let i = 0; i < trace.steps.length; i++) {
        const step = trace.steps[i];
        if (step.restSec > 0) {
            pools = advancePools(pools, step.restSec, testParams);
        }
        const { discount } = computePoolDiscount(pools, trace.exerciseSource, testParams, {
            liftKey: trace.liftKey
        });
        preds.push(discount);
        pools = depletePoolsFromSet(pools, step, trace.anchor1RM, trace.exerciseSource, testParams, {
            liftKey: trace.liftKey,
            experienceLevel: trace.expLevel,
            preSetDiscount: discount,
            k: trace.k ?? 36,
            bodyweight: trace.bodyweight ?? 75
        });
    }
    return preds;
};

const huberScale = (err, delta = 0.045) => {
    const abs = Math.abs(err);
    if (abs <= delta) return err;
    return Math.sign(err) * Math.sqrt(2 * delta * (abs - 0.5 * delta));
};

/**
 * Update learnable physiological parameters (workCapacity, tauFastMult, liftEta[liftKey])
 * via Tikhonov-regularized bounded Levenberg-Marquardt (reusing solveLM) over recent
 * session traces. Enforces strict timer-reliability gating before updating tauFastMult
 * so target-defaulted or untimed workouts never corrupt recovery rate inference.
 */
export const updateBiologicalParams = (currentParams = {}, sets = [], exerciseSource = 'Squat', context = {}) => {
    const ctx = context && typeof context === 'object' ? context : {};
    const params = createBiologicalParams(currentParams);
    const trace = extractSessionCalibrationTrace(sets, exerciseSource, { ...ctx, params });
    if (!trace) return params;

    const cleanExisting = params.observationBuffer.filter(
        (tr) => tr && typeof tr === 'object' && Array.isArray(tr.steps) && tr.steps.length >= 2 && tr.exerciseSource && tr.liftKey
    );
    const existingIdx = trace.traceId
        ? cleanExisting.findIndex((tr) => tr.traceId && tr.traceId === trace.traceId)
        : -1;
    const isReplacement = existingIdx >= 0;
    let buffer;
    if (isReplacement) {
        const updatedExisting = cleanExisting.slice();
        updatedExisting[existingIdx] = trace;
        buffer = updatedExisting.slice(-24);
    } else {
        buffer = [...cleanExisting, trace].slice(-24);
    }

    let timerObsWeight = 0;
    let totalValidWeight = 0;
    const distinctReliableRests = new Set();
    let minReliableRest = Infinity;
    let maxReliableRest = -Infinity;
    const liftWeights = {};
    const liftTimerStats = {};

    for (const tr of buffer) {
        for (let i = 1; i < tr.steps.length; i++) {
            const st = tr.steps[i];
            if (!st || st.obsWeight <= 0 || st.obsRatio === null) continue;
            // Reject corrupted timer measurements (clamped >900s or rejected short-taps) outright.
            if (st.restSource === 'clamped_outlier' || st.restSource === 'rejected_short_tap') continue;
            totalValidWeight += st.obsWeight;
            liftWeights[tr.liftKey] = (liftWeights[tr.liftKey] || 0) + st.obsWeight;
            if (st.reliableForTauFit) {
                timerObsWeight += st.obsWeight;
                const restBucket = Math.round(st.restSec / 15) * 15;
                distinctReliableRests.add(restBucket);
                if (st.restSec < minReliableRest) minReliableRest = st.restSec;
                if (st.restSec > maxReliableRest) maxReliableRest = st.restSec;
                if (!liftTimerStats[tr.liftKey]) {
                    liftTimerStats[tr.liftKey] = {
                        weight: 0,
                        distinct: new Set(),
                        min: Infinity,
                        max: -Infinity
                    };
                }
                const lts = liftTimerStats[tr.liftKey];
                lts.weight += st.obsWeight;
                lts.distinct.add(restBucket);
                if (st.restSec < lts.min) lts.min = st.restSec;
                if (st.restSec > lts.max) lts.max = st.restSec;
            }
        }
    }

    if (totalValidWeight < 0.35) {
        return { ...params, observationBuffer: buffer };
    }

    // Jointly optimize all active liftEtas alongside workCapacity (and tauFastMult)
    // so block-ordered sessions (e.g. 10 Bench -> 8 Squat) never suffer sequential-freeze bias.
    const activeLifts = Object.entries(liftWeights)
        .filter(([, w]) => w >= 0.35)
        .map(([k]) => k);
    const fitLiftEtas = activeLifts.length >= 2 ? activeLifts : [];

    // When multiple lifts fit independent liftEta scales, require within-lift rest contrast
    // so between-exercise schedule differences (e.g. short-rest Bench vs long-rest Squat)
    // do not masquerade as global tauFastMult changes.
    const hasWithinLiftRestContrast =
        fitLiftEtas.length < 2
            ? distinctReliableRests.size >= 2 && (maxReliableRest - minReliableRest) >= 45 && minReliableRest <= 120
            : fitLiftEtas.some((lk) => {
                const lts = liftTimerStats[lk];
                return lts && lts.weight >= 0.35 && lts.distinct.size >= 2 && (lts.max - lts.min) >= 45 && lts.min <= 120;
            });

    const useOnlyReliableTimers = timerObsWeight >= 1.5;
    const canIdentifyTauFast =
        timerObsWeight >= 1.5 &&
        hasWithinLiftRestContrast &&
        distinctReliableRests.size >= 2 &&
        (maxReliableRest - minReliableRest) >= 45 &&
        minReliableRest <= 120;

    const initial = [params.workCapacity];
    const lowerBounds = [BIOLOGICAL_PARAM_BOUNDS.workCapacity.min];
    const upperBounds = [BIOLOGICAL_PARAM_BOUNDS.workCapacity.max];
    const priors = [1.0];
    const priorScales = [0.072];

    if (canIdentifyTauFast) {
        initial.push(params.tauFastMult);
        lowerBounds.push(BIOLOGICAL_PARAM_BOUNDS.tauFastMult.min);
        upperBounds.push(BIOLOGICAL_PARAM_BOUNDS.tauFastMult.max);
        priors.push(1.0);
        priorScales.push(0.032);
    }

    const etaStartIdx = initial.length;
    for (const lk of fitLiftEtas) {
        const curEta = Object.hasOwn(params.liftEta, lk) ? safeFinite(params.liftEta[lk], 1.0) : 1.0;
        initial.push(curEta);
        lowerBounds.push(BIOLOGICAL_PARAM_BOUNDS.liftEta.min);
        upperBounds.push(BIOLOGICAL_PARAM_BOUNDS.liftEta.max);
        priors.push(1.0);
        priorScales.push(0.145);
    }

    const lmResult = solveLM({
        initialParams: initial,
        lowerBounds,
        upperBounds,
        maxIter: 28,
        fn: (vec) => {
            const nextLiftEta = { ...params.liftEta };
            for (let j = 0; j < fitLiftEtas.length; j++) {
                nextLiftEta[fitLiftEtas[j]] = vec[etaStartIdx + j];
            }
            const cand = {
                ...params,
                workCapacity: vec[0],
                tauFastMult: canIdentifyTauFast ? vec[1] : params.tauFastMult,
                liftEta: nextLiftEta
            };
            const residuals = [];
            const nBuf = buffer.length;
            for (let tIdx = 0; tIdx < nBuf; tIdx++) {
                const tr = buffer[tIdx];
                const recency = Math.exp(-0.06 * (nBuf - 1 - tIdx));
                const preds = simulateTracePredictions(tr, cand);
                for (let i = 1; i < tr.steps.length; i++) {
                    const st = tr.steps[i];
                    if (!st || st.obsWeight <= 0 || st.obsRatio === null) continue;
                    if (st.restSource === 'clamped_outlier' || st.restSource === 'rejected_short_tap') continue;
                    // When user has measured timer data, exclude unmeasured target-defaulted steps so
                    // inferred target rest mismatches don't pull workCapacity/tauFast down.
                    if (useOnlyReliableTimers && !st.reliableForTauFit) continue;
                    const err = preds[i] - st.obsRatio;
                    residuals.push(huberScale(err, 0.045) * Math.sqrt(st.obsWeight * recency));
                }
            }
            for (let pIdx = 0; pIdx < vec.length; pIdx++) {
                const diff = vec[pIdx] - priors[pIdx];
                if (pIdx >= etaStartIdx) {
                    residuals.push(priorScales[pIdx] * huberScale(diff, 0.05));
                } else {
                    residuals.push(priorScales[pIdx] * diff);
                }
            }
            if (fitLiftEtas.length >= 2) {
                let etaSum = 0;
                for (let j = 0; j < fitLiftEtas.length; j++) {
                    etaSum += vec[etaStartIdx + j];
                }
                const meanEta = etaSum / fitLiftEtas.length;
                const dev = meanEta - 1.0;
                // Allow modest 2-lift mean asymmetry (e.g. [1.30, 1.00]) before strong centering kicks in.
                const deadZone = fitLiftEtas.length === 2 ? 0.095 : 0.05;
                const excess = Math.sign(dev) * Math.max(0, Math.abs(dev) - deadZone);
                residuals.push(0.25 * excess * Math.sqrt(fitLiftEtas.length));
            }
            return residuals.length > 0 ? residuals : [0];
        }
    });

    const solved = Array.isArray(lmResult) ? lmResult : initial;
    const nowMs = Date.now();
    const lastUpdatedMs = params.lastUpdatedAt ? Date.parse(params.lastUpdatedAt) : NaN;
    const isRapidMultiExercise = Number.isFinite(lastUpdatedMs)
        && (nowMs - lastUpdatedMs) >= 0
        && (nowMs - lastUpdatedMs) <= 45 * 60 * 1000;
    const baseBlend = (isRapidMultiExercise && !isReplacement && !ctx.isReplay) ? 0.35 : 0.65;

    // Two-timescale physiological adaptation:
    // 1. Trainable conditioning (workCapacity, tauFastMult) calibrates rapidly during the first
    //    ~18 updates, then transitions to a smooth chronic mesocycle learning rate (>= 0.10).
    // 2. Intrinsic biomechanical / fiber-distribution traits (liftEta[liftKey]) calibrate early,
    //    then anneal into a quasi-static regime with a quantization deadband so innate leverage
    //    and fiber ratios settle into a stable horizontal regime.
    const postCalibSteps = Math.max(0, params.updateCount - 17);
    const wcBlend = postCalibSteps > 0
        ? Math.max(0.10, baseBlend / (1 + 0.15 * postCalibSteps))
        : baseBlend;
    const etaBlend = postCalibSteps > 0
        ? Math.max(0.02, baseBlend / (1 + 0.45 * postCalibSteps))
        : baseBlend;

    const nextWc = params.workCapacity * (1 - wcBlend) + solved[0] * wcBlend;
    const nextTauFast = canIdentifyTauFast
        ? params.tauFastMult * (1 - wcBlend) + solved[1] * wcBlend
        : params.tauFastMult;

    const mergedLiftEta = { ...params.liftEta };
    for (let j = 0; j < fitLiftEtas.length; j++) {
        const lk = fitLiftEtas[j];
        const prev = Object.hasOwn(params.liftEta, lk) ? safeFinite(params.liftEta[lk], 1.0) : 1.0;
        const targetEta = solved[etaStartIdx + j];
        if (postCalibSteps >= 4 && Math.abs(targetEta - prev) <= 0.03) {
            mergedLiftEta[lk] = prev;
        } else {
            mergedLiftEta[lk] = prev * (1 - etaBlend) + targetEta * etaBlend;
        }
    }

    return createBiologicalParams({
        ...params,
        workCapacity: nextWc,
        tauFastMult: nextTauFast,
        liftEta: mergedLiftEta,
        observationBuffer: buffer,
        updateCount: isReplacement ? params.updateCount : params.updateCount + 1,
        lastUpdatedAt: new Date().toISOString()
    });
};

/**
 * Convenience helper simulating a multi-set sequence on a constant or varying load,
 * returning per-set pre-set discount, predicted continuous/rounded max reps, and final pools.
 */
export const simulateExerciseSequence = ({
    oneRM = 100,
    sets = [],
    exerciseSource = 'Back Squat',
    k = 36,
    params = null,
    initialPools = null,
    experienceLevel = 'int',
    preferredRestSec = null,
    bodyweight = 75
} = {}) => {
    const baseOneRM = Math.max(1, safeFinite(oneRM, 100));
    const kVal = clamp(safeFinite(k, 36), 10, 60);
    const bw = Math.max(35, safeFinite(bodyweight, 75));
    const p = createBiologicalParams(params);
    let pools = createPoolState(initialPools);
    const liftKey = getLiftKey(exerciseSource);
    const profile = analyzeExerciseProfile(exerciseSource);
    const sysOneRM = profile.isBodyweight ? (baseOneRM > bw ? baseOneRM : bw + baseOneRM) : baseOneRM;
    const results = [];
    const safeSets = Array.isArray(sets) ? sets : [];

    // Fallback reference ratio for bodyweight (weight: 0) simulations derived from Set 1 effort
    const firstValid = safeSets.find((st) => st && typeof st === 'object');
    const bwAnchorRatio = firstValid
        ? clamp(getBlendedIntensity(clamp(safeFinite(firstValid.reps, 8), 1, 40) + (10 - clamp(safeFinite(firstValid.rpe, 8), 4, 10)), kVal), 0.25, 0.98)
        : 0.78;

    for (let i = 0; i < safeSets.length; i++) {
        const s = safeSets[i] && typeof safeSets[i] === 'object' ? safeSets[i] : {};
        const restInfo = resolveEffectiveRest(s, exerciseSource, {
            isFirstSet: i === 0,
            interExerciseRestSec: s.interExerciseRestSec,
            preferredRestSec: s.preferredRestSec ?? preferredRestSec
        });
        if (restInfo.restSec > 0) {
            pools = advancePools(pools, restInfo.restSec, p);
        }
        const preDiscountInfo = computePoolDiscount(pools, exerciseSource, p, { liftKey });
        const eff1RM = sysOneRM * preDiscountInfo.discount;

        const w = Math.max(0, safeFinite(s.weight, baseOneRM * 0.8));
        const defaultRpe = isWarmupSet(s) ? 6 : 10;
        const rpe = clamp(safeFinite(s.rpe, defaultRpe), 4, 10);
        const rawRatio = w > 0
            ? (profile.isBodyweight ? (bw + w) / Math.max(1, eff1RM) : w / Math.max(1, eff1RM))
            : bwAnchorRatio / preDiscountInfo.discount;
        const targetRatio = clamp(rawRatio, 0.1, 1.05);

        let continuousMaxEffReps;
        if (targetRatio >= 1.0) {
            continuousMaxEffReps = Math.max(0.5, 1.0 / targetRatio);
        } else {
            // Binary search continuous effectiveReps in [1.0, 40] matching helpers.getBlendedIntensity
            let lo = 1.0;
            let hi = 40;
            for (let iter = 0; iter < 32; iter++) {
                const mid = 0.5 * (lo + hi);
                if (getBlendedIntensity(mid, kVal) > targetRatio) lo = mid;
                else hi = mid;
            }
            continuousMaxEffReps = 0.5 * (lo + hi);
        }

        const continuousAchievableReps = Math.max(0, continuousMaxEffReps - (10 - rpe));
        const explicitReps = safeFinite(s.reps, NaN);
        const usedReps = Number.isFinite(explicitReps) && explicitReps >= 1
            ? explicitReps
            : Math.max(1, Math.round(continuousAchievableReps));

        results.push({
            setIndex: i + 1,
            restSec: restInfo.restSec,
            restSource: restInfo.restSource,
            discount: preDiscountInfo.discount,
            effective1RM: eff1RM,
            predictedContinuousReps: continuousAchievableReps,
            predictedRoundedReps: Math.max(0, Math.round(continuousAchievableReps)),
            usedReps,
            preSetPools: createPoolState(pools)
        });

        pools = depletePoolsFromSet(
            pools,
            { weight: w, reps: Math.max(1, usedReps), rpe, setType: getSetType(s) },
            baseOneRM,
            exerciseSource,
            p,
            { liftKey, experienceLevel, preSetDiscount: preDiscountInfo.discount, k: kVal, bodyweight: bw }
        );
    }

    return { results, finalPools: pools };
};

export const REST_PRESETS = [
    { value: null, label: 'Auto' },
    { value: 60, label: '1:00' },
    { value: 90, label: '1:30' },
    { value: 120, label: '2:00' },
    { value: 150, label: '2:30' },
    { value: 180, label: '3:00' }
];

export const normalizePreferredRestSec = (val) => {
    if (val === null || val === undefined || val === '' || val === 'auto' || val === false) {
        return null;
    }
    const n = Number(val);
    if (!Number.isFinite(n) || n <= 0) return null;
    return clamp(Math.round(n), BIOLOGICAL_CONSTANTS.REST_MIN_WORKING_SEC, 360);
};

export const formatRestSecLabel = (sec) => {
    const norm = normalizePreferredRestSec(sec);
    if (norm === null) return 'Auto';
    const mins = Math.floor(norm / 60);
    const secs = norm % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

/**
 * Format post-set residual strength capacity percentage from a normalized discount ratio.
 * Clamps strictly below 100% whenever any meaningful residual fatigue remains (< 0.999)
 * so fatigued sets are never misinterpreted as 100% baseline capability.
 */
export const formatCapacityPct = (discount) => {
    const d = Number(discount);
    if (!Number.isFinite(d)) return 100;
    const pct = d * 100;
    if (d >= 0.999 || pct >= 99.9) return 100;
    return Math.min(99, Math.max(1, Math.round(pct)));
};

export const formatRecoveryClockSuffix = (clk, formatTimeFn = null, nowWeightStr = null) => {
    if (!clk) return '';
    const curDiscount = clk.currentDiscount ?? ((clk.currentCapacityPct ?? 100) / 100);
    const tgtDiscount = clk.targetDiscount ?? ((clk.targetCapacityPct ?? 100) / 100);
    const curPct = formatCapacityPct(curDiscount);
    const tgtPct = formatCapacityPct(tgtDiscount);
    const tgtSec = Math.max(1, Math.round(Number(clk.targetSec ?? clk.targetRestSec) || 90));
    const tgtTime = typeof formatTimeFn === 'function'
        ? formatTimeFn(tgtSec)
        : `${Math.floor(tgtSec / 60)}:${tgtSec % 60 < 10 ? '0' : ''}${tgtSec % 60}`;

    if (clk.isTargetReached) {
        return `/${tgtTime} ✓ · e1RM ${curPct}%`;
    }
    const hint = nowWeightStr ? ` · Now ~${nowWeightStr}` : '';
    return `/${tgtTime} · e1RM ${curPct}→${tgtPct}%${hint}`;
};
