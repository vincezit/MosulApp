import { solveLM } from './lmSolver.js';
import { getBasePrior } from './demographicPriors.js';
import { getExerciseConfig } from './scalarMatrix.js';
import { getBaselinePriors } from '../populationPriors.js';

/**
 * Dual-Pipeline MHE Progression Engine
 */

const WINDOW_SIZE = 15;
const PRIOR_LAMBDA = 0.2; // Tikhonov regularization strength (matched to Python ref)

/**
 * Local Asymptotic Model (Pipeline 1)
 * S(t) = Smax - (Smax - Sstart) * exp(-k * t_rel)
 */
function localAsymptoticModel(t, Smax, Sstart, k) {
    return Smax - (Smax - Sstart) * Math.exp(-k * t);
}

/**
 * Global Asymptotic Model (Pipeline 2)
 */
function globalAsymptoticModel(t, Smax, Strans, k) {
    return Smax - (Smax - Strans) * Math.exp(-k * t);
}

/**
 * Computes physiologically sound lower and upper bounds for the Levenberg-Marquardt solver.
 * Grounded in actual IPF powerlifting population data, user age, sex, bodyweight,
 * and empirical starting strength.
 */
export function calculatePhysiologicalSmaxBounds({
    lift = 'bench',
    sex = 'M',
    age = 25,
    bodyweight = 75,
    startingStrength = 0,
    currentStrength = 0,
    scalar = 1.0,
    prior = 0
}) {
    const s0 = startingStrength > 0 ? startingStrength : (currentStrength > 0 ? currentStrength : 50);
    const sCurr = currentStrength > 0 ? currentStrength : s0;

    // 1. Query actual powerlifting data (IPF Consolidated Database)
    const normSex = (sex === 'F' || sex === 'f') ? 'F' : 'M';
    const normAge = Number(age) || 25;
    const normBw = Number(bodyweight) || 75;
    const csvPriors = getBaselinePriors(lift, normSex, normAge, normBw);

    let plSmax = 0;
    if (csvPriors && csvPriors.smax) {
        plSmax = csvPriors.smax * scalar;
    } else if (prior > 0) {
        plSmax = prior;
    } else {
        // Fallback formula if demographic prior table is absent
        const baseMult = (lift === 'deadlift' ? 3.5 : lift === 'squat' ? 3.0 : 2.0);
        const sexFactor = normSex === 'F' ? (lift === 'bench' ? 0.65 : 0.75) : 1.0;
        const ageFactor = normAge > 35 ? Math.max(0.60, 1 - (normAge - 35) * 0.007) : 1.0;
        plSmax = normBw * baseMult * sexFactor * ageFactor * scalar;
    }

    // Lower bound: strictly above what the lifter has already demonstrated
    const lowerS = Math.max(sCurr, s0) + 0.1;

    // Powerlifting Demographic Ceiling (95th+ percentile demographic class ceiling)
    const plCeiling = plSmax * 1.15;

    let rawUpperS;
    if (Math.max(s0, sCurr) >= plSmax) {
        // Lifter is already an elite demographic outlier: allow 20% headroom from peak
        rawUpperS = Math.max(s0, sCurr) * 1.20;
    } else {
        // Lifter is progressing towards their genetic potential:
        // Constrained by realistic career headroom from starting strength (s0)
        // and bounded by the powerlifting demographic ceiling (plCeiling).
        const startingCeiling = s0 + (plSmax - s0) * 1.10;
        const observationCeiling = sCurr * 1.35;
        rawUpperS = Math.min(plCeiling, Math.max(observationCeiling, startingCeiling));
    }

    // Ensure mathematical separation for the LM optimizer
    const upperS = Math.max(rawUpperS, lowerS + 5.0);

    return {
        plSmax: Math.round(plSmax * 10) / 10,
        lowerS: Math.round(lowerS * 100) / 100,
        upperS: Math.round(upperS * 100) / 100
    };
}

/**
 * Pipeline 1: Local Trajectory Estimator (Autoregulation)
 * Soft-coupled to the global limit or demographic prior.
 */
function runPipeline1(observations, anchor, bounds) {
    const t0 = observations[0].t;
    const Sstart = observations[0].z;
    const zArray = observations.map(o => o.z);

    const lowerS = bounds?.lowerS ?? (Math.max(...zArray) + 0.1);
    const upperS = bounds?.upperS ?? Math.max((anchor || 0) * 1.35, lowerS + 15);
    const LAMBDA_LOC = 0.01;

    // Params: [k, Smax]
    const initialParams = [
        0.001,
        Math.min(upperS - 1, Math.max(anchor, lowerS + 5))
    ];

    const fn = (p) => {
        const [k, Smax] = p;
        const dataRes = observations.map(o => o.z - localAsymptoticModel(o.t - t0, Smax, Sstart, k));
        // Soft-coupling (Local Tangent to Global Anchor)
        const regRes = [Math.sqrt(LAMBDA_LOC) * (Smax - anchor)];
        return [...dataRes, ...regRes];
    };

    const result = solveLM({
        fn,
        initialParams,
        lowerBounds: [0.00001, lowerS],
        upperBounds: [0.1, upperS],
        maxIter: 30
    });

    return [result[0], Math.min(Math.max(result[1], lowerS), upperS)];
}

/**
 * Pipeline 2: Global Asymptote Estimator (Genetic Limit)
 * Anchored to the static demographic prior.
 */
function runPipeline2(observations, state, prior, bounds) {
    const { tTrans, sTrans } = state;
    const tTransVal = tTrans || observations[0].t;
    const sTransVal = sTrans || observations[0].z;
    const zArray = observations.map(o => o.z);

    const lowerS = bounds?.lowerS ?? (Math.max(...zArray) + 0.1);
    const upperS = bounds?.upperS ?? Math.max((prior || 0) * 1.35, lowerS + 15);
    const LAMBDA_REG = 0.2;

    // Params: [k, Smax]
    const initialParams = [
        state.globK || 0.01,
        Math.min(upperS - 1, Math.max(prior, lowerS + 5))
    ];

    const fn = (p) => {
        const [k, Smax] = p;
        const dataRes = observations.map(o => o.z - globalAsymptoticModel(o.t - tTransVal, Smax, sTransVal, k));
        // Regularization against Prior
        const regRes = [Math.sqrt(LAMBDA_REG) * (Smax - prior)];
        return [...dataRes, ...regRes];
    };

    const result = solveLM({
        fn,
        initialParams,
        lowerBounds: [0.0001, lowerS],
        upperBounds: [0.1, upperS],
        maxIter: 30
    });

    return [result[0], Math.min(Math.max(result[1], lowerS), upperS)];
}

/**
 * Main entry point: Process a new session observation
 */
export function processSession(exerciseId, filteredE1RM, sessionIndex, state = {}, userProfile = {}, options = { isCommit: true, lastTimestamp: null }) {
    const config = getExerciseConfig(exerciseId);
    const { isCommit, lastTimestamp } = options;
    const currentState = { ...state };

    // 1. Derive Population Priors & Velocity Context
    let csvPriors = null;
    if (config && config.parent) {
        csvPriors = getBaselinePriors(
            config.parent,
            userProfile.sex === 'F' ? 'F' : 'M',
            userProfile.age || 25,
            userProfile.bodyweight || 75
        );
    }

    if (!currentState.sPrior) {
        if (csvPriors && csvPriors.smax) {
            currentState.sPrior = csvPriors.smax * config.scalar;
        } else {
            const basePrior = getBasePrior(userProfile, config.parent);
            currentState.sPrior = basePrior * config.scalar;
        }
    }

    const defaultLinearGain = 0.0075; // ~0.75% per session
    const baseVelocity = (csvPriors && csvPriors.slope) ? csvPriors.slope : defaultLinearGain;

    // 2. Prepare Observations (FIFO) & Apply Guardrails
    let observations = [...(state.observations || [])];
    const nPrev = observations.length;
    const processedE1RM = Number(filteredE1RM) || 0;
    const effectiveLastTs = lastTimestamp || currentState.lastCommitTimestamp || null;
    const nowMs = Date.now();
    const daysPassedSinceLast = effectiveLastTs
        ? Math.max(1.0, Math.max(0, nowMs - effectiveLastTs) / (24 * 60 * 60 * 1000))
        : 0;
    const isDetrainedGap = effectiveLastTs !== null && daysPassedSinceLast >= 14;

    // --- DETRAINING RE-ANCHOR OR OUTLIER GUARDRAIL (Noise Filter on Commit) ---
    if (isCommit && nPrev >= 1 && processedE1RM > 0) {
        const userObs = observations.filter(o => !o.isAuto && o.z > 0);
        const refObs = userObs.length > 0 ? userObs : observations.filter(o => o.z > 0);
        if (refObs.length > 0) {
            const sortedZ = [...refObs].map(o => o.z).sort((a, b) => a - b);
            const median = sortedZ[Math.floor(sortedZ.length / 2)];
            // If returning after >= 14 days off at a genuinely lower capacity (>= 2.5kg), re-anchor MHE
            // to current demonstrated strength rather than rejecting it or locking to the old peak!
            if (isDetrainedGap && processedE1RM >= 2.5 && processedE1RM < median * 0.92) {
                observations = [];
                currentState.phase = 'linear';
                delete currentState.tTrans;
                delete currentState.sTrans;
                delete currentState.globSmax;
                if (!currentState.startingStrength || processedE1RM < currentState.startingStrength) {
                    currentState.startingStrength = processedE1RM;
                }
            } else if (nPrev >= 3 && userObs.length > 0) {
                const uSorted = [...userObs].map(o => o.z).sort((a, b) => a - b);
                const uMedian = uSorted[Math.floor(uSorted.length / 2)];
                const floor = Math.max(2.5, uMedian * 0.30);
                const ceil = Math.max(uMedian * 1.15, uMedian + 20);

                if (processedE1RM > ceil || processedE1RM < floor) {
                    console.warn(`[MHE] Outlier detected: ${processedE1RM} (User Median: ${uMedian}, Bounds: ${floor}-${ceil}). Ignoring.`);
                    return {
                        predictedNext: Math.round(observations[nPrev - 1].z * 10) / 10,
                        globalSmax: state.globSmax || currentState.sPrior,
                        certainty: state.lastCertainty || 0.5,
                        updatedState: state
                    };
                }
            }
        }
    }

    if (isCommit && processedE1RM > 0) {
        const existingIdx = observations.findIndex(o => o.t === sessionIndex);
        if (existingIdx >= 0) {
            observations[existingIdx] = { t: sessionIndex, z: processedE1RM, isAuto: !!options.isAutoSuggested };
        } else {
            observations.push({ t: sessionIndex, z: processedE1RM, isAuto: !!options.isAutoSuggested });
        }
        if (observations.length > WINDOW_SIZE) {
            observations = observations.slice(-WINDOW_SIZE);
        }
    } else if (!isCommit && observations.length === 0 && processedE1RM > 0) {
        // Cold-start read-only query: seed single point so velocity can project from baseline
        observations = [{ t: 0, z: processedE1RM, isAuto: false }];
    }

    const n = observations.length;
    const latestZ = processedE1RM > 0 ? processedE1RM : (n > 0 ? observations[n - 1].z : 0);

    // 3. Determine true velocity including time scaling for recommendation
    let trueVelocity = baseVelocity;
    if (effectiveLastTs) {
        const daysPassed = daysPassedSinceLast;
        const effectiveDays = Math.min(4.0, daysPassed);
        trueVelocity = baseVelocity * (effectiveDays / 2.5); // Normalized to ~2.5 days between sessions

        if (daysPassed > 10) {
            trueVelocity -= (daysPassed - 10) * 0.0005;
        }
        trueVelocity = Math.max(-0.03, Math.min(0.025, trueVelocity));
    }

    const initialStartingStrength = currentState.startingStrength || userProfile?.startingStrength || observations[0]?.z || latestZ;

    if (n < 3) {
        const linearPredicted = latestZ * (1 + trueVelocity);
        const bounds = calculatePhysiologicalSmaxBounds({
            lift: config?.parent || exerciseId,
            sex: userProfile?.sex || 'M',
            age: userProfile?.age || 25,
            bodyweight: userProfile?.bodyweight || 75,
            startingStrength: initialStartingStrength,
            currentStrength: latestZ,
            scalar: config?.scalar || 1.0,
            prior: currentState.sPrior
        });

        return {
            predictedNext: Math.round(linearPredicted * 10) / 10,
            globalSmax: currentState.sPrior,
            certainty: 0.75,
            bounds,
            updatedState: isCommit ? {
                ...currentState,
                observations,
                startingStrength: initialStartingStrength,
                lastPredictedNext: Math.round(linearPredicted * 10) / 10,
                lastCertainty: 0.75,
                lastCommitTimestamp: Date.now()
            } : state
        };
    }

    // 4. Run Pipeline 2 (Global) Logic FIRST (to get anchor for Pipeline 1)
    let phase = currentState.phase || 'linear';
    let globSmax = currentState.globSmax || currentState.sPrior;
    let globK = currentState.globK || (csvPriors ? csvPriors.slope : 0.02);

    const validObs = observations.filter(o => o.z && o.z > 0);
    let cleanObservations = validObs;
    if (validObs.length >= 4) {
        const sortedZ = [...validObs].map(o => o.z).sort((a, b) => a - b);
        const median = sortedZ[Math.floor(sortedZ.length / 2)];
        const floor = Math.min(median * 0.75, Math.max(0, median - 15));
        const ceil = Math.max(median * 1.10, median + 15);
        cleanObservations = validObs.filter(o => o.z >= floor && o.z <= ceil);
        if (cleanObservations.length < 3) {
            cleanObservations = validObs;
        }
    }

    const nClean = cleanObservations.length;
    const startingStrength = currentState.startingStrength || userProfile?.startingStrength || (cleanObservations[0] ? cleanObservations[0].z : latestZ);
    if (!currentState.startingStrength && startingStrength > 0) {
        currentState.startingStrength = startingStrength;
    }
    const maxObsZ = cleanObservations.length > 0 ? Math.max(...cleanObservations.map(o => o.z)) : latestZ;
    const currentStrength = Math.max(maxObsZ, latestZ);

    const solverBounds = calculatePhysiologicalSmaxBounds({
        lift: config?.parent || exerciseId,
        sex: userProfile?.sex || 'M',
        age: userProfile?.age || 25,
        bodyweight: userProfile?.bodyweight || 75,
        startingStrength,
        currentStrength,
        scalar: config?.scalar || 1.0,
        prior: currentState.sPrior
    });

    // Calculate statistical metrics of observations (RSE, Certainty, Linear Slope)
    let residualCertainty = 1.0;
    let rse = 0;
    let slope = 0;

    if (nClean >= 3) {
        const sumT = cleanObservations.reduce((s, o) => s + o.t, 0);
        const sumZ = cleanObservations.reduce((s, o) => s + o.z, 0);
        const sumTZ = cleanObservations.reduce((s, o) => s + o.t * o.z, 0);
        const sumT2 = cleanObservations.reduce((s, o) => s + o.t * o.t, 0);
        const denom = (nClean * sumT2 - sumT * sumT);
        slope = denom !== 0 ? (nClean * sumTZ - sumT * sumZ) / denom : 0;
        const intercept = (sumZ - slope * sumT) / nClean;

        let ssRes = 0;
        for (const o of cleanObservations) {
            const pred = intercept + slope * o.t;
            ssRes += Math.pow(o.z - pred, 2);
        }
        rse = Math.sqrt(ssRes / Math.max(1, nClean - 2));

        const meanZ = sumZ / nClean;
        const sigmaTarget = Math.max(2.0, meanZ * 0.02);
        residualCertainty = 1 / (1 + Math.pow(rse / sigmaTarget, 2));
        residualCertainty = Math.min(1.0, Math.max(0.05, residualCertainty));
    }

    // Phase State Machine
    const isRegressedFromPeak = maxObsZ > 0 && latestZ > 0 && latestZ < maxObsZ * 0.93;
    if (phase === 'exponential' && (isRegressedFromPeak || (isDetrainedGap && trueVelocity <= 0))) {
        phase = 'linear';
    } else if (phase === 'linear' && nClean >= 3) {
        if (slope >= 0 && slope < config.velocityThreshold && latestZ > 20 && residualCertainty >= 0.40 && !isRegressedFromPeak) {
            phase = 'exponential';
            currentState.tTrans = cleanObservations[cleanObservations.length - 1].t;
            currentState.sTrans = latestZ;
        }
    }

    if (phase === 'exponential') {
        try {
            const [gK, gSmax] = runPipeline2(cleanObservations, currentState, currentState.sPrior, solverBounds);
            globSmax = Math.min(Math.max(gSmax, solverBounds.lowerS), solverBounds.upperS);
            globK = gK;
        } catch (e) {
            globSmax = currentState.globSmax || solverBounds.plSmax || currentState.sPrior;
        }
    }

    // 5. Next-Session Prediction Branch
    let predictedNext;
    if (phase === 'linear' || isRegressedFromPeak || (isDetrainedGap && trueVelocity <= 0)) {
        predictedNext = latestZ * (1 + trueVelocity);
    } else {
        const anchor = globSmax;
        const [locK, locSmax] = runPipeline1(cleanObservations, anchor, solverBounds);
        const lastT = cleanObservations[cleanObservations.length - 1].t;
        const tNext = lastT + 1;
        const t0 = cleanObservations[0].t;
        const Sstart = cleanObservations[0].z;
        predictedNext = localAsymptoticModel(tNext - t0, locSmax, Sstart, locK);
        // Anchor local asymptotic step so historical curve lag never pulls next session below current demonstrated capacity
        if (predictedNext < latestZ && slope >= -0.5) {
            predictedNext = latestZ * (1 + Math.max(0.0025, trueVelocity * 0.5));
        }
    }

    const roundedPredictedNext = Math.round(predictedNext * 10) / 10;

    return {
        predictedNext: roundedPredictedNext,
        globalSmax: Math.round(globSmax * 10) / 10,
        certainty: Number(residualCertainty.toFixed(4)),
        rse: Number(rse.toFixed(2)),
        bounds: solverBounds,
        updatedState: isCommit ? {
            ...currentState,
            observations,
            phase,
            startingStrength,
            globSmax,
            globK,
            lastPredictedNext: roundedPredictedNext,
            lastCertainty: Number(residualCertainty.toFixed(4)),
            lastCommitTimestamp: Date.now()
        } : state
    };
}
