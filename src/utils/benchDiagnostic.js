import {
    calculateE1RM,
    calculateCompetitive1RM,
    calculateOptimization1RM,
    calculatePersonalizedK,
    calculateLoadFrom1RM,
    calculateRepsFrom1RM,
    calculateSetStress,
    calculateFatigueDiscount,
    calculateOverloadIncrement,
    getLiftKey,
    normalizeExerciseName
} from './helpers.js';
import { processSession } from './mhe/mheProgression.js';

/**
 * Bench Diagnostic Logger
 * Comprehensive analysis of all historical bench press records, 1eRM calculations,
 * K-factor personalization samples, MHE progression states, and auto-regulation.
 */
export function generateBenchDiagnostic({
    logs = [],
    user1RM = {},
    mheStates = {},
    fatigueParams = { sensitivity: 0.02 },
    kBase = 36,
    userAge = 25,
    userSex = 'M',
    bodyweight = 75,
    expLevel = 'int'
} = {}) {
    const lines = [];
    const log = (msg = '') => lines.push(msg);

    log('========================================================================');
    log('               BENCH PRESS STATISTICAL & 1eRM DIAGNOSTIC REPORT         ');
    log('========================================================================');
    log(`Generated: ${new Date().toISOString()}`);
    log(`Lifter Profile: BW=${bodyweight}kg | Age=${userAge} | Sex=${userSex} | Exp=${expLevel}`);
    log(`Engine Parameters: kBase=${kBase} | Fatigue Sensitivity=${fatigueParams?.sensitivity || 0.02}`);
    log(`Stored user1RM:`);
    Object.entries(user1RM).filter(([k]) => k.includes('bench')).forEach(([k, v]) => {
        log(`  - user1RM['${k}'] = ${v} kg`);
    });
    log('');

    // 1. FILTER AND GROUP ALL BENCH LOGS
    const allLogs = Array.isArray(logs) ? logs : [];
    const benchLogs = allLogs.filter(l => {
        if (!l || !l.exercise) return false;
        const norm = normalizeExerciseName(l.exercise).toLowerCase();
        const key = getLiftKey(l.exercise);
        return norm.includes('bench') || key.includes('bench');
    }).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));

    log(`>>> [SECTION 1] HISTORICAL BENCH LOGS FOUND: ${benchLogs.length} total sessions`);
    log('------------------------------------------------------------------------');

    if (benchLogs.length === 0) {
        log('⚠️ No logs found matching "bench". Available exercises in history:');
        const uniqueExercises = [...new Set(allLogs.map(l => l.exercise))];
        uniqueExercises.slice(0, 25).forEach(ex => log(`  - ${ex}`));
        log('');
    } else {
        benchLogs.forEach((session, sIdx) => {
            const dateStr = session.timestamp ? new Date(session.timestamp).toLocaleDateString() : 'Unknown Date';
            const exName = session.exercise;
            const liftKey = getLiftKey(exName);
            const sets = Array.isArray(session.sets) ? session.sets : [];
            log(`Session #${sIdx + 1} | ${dateStr} | Exercise: "${exName}" (key: ${liftKey}) | Day: ${session.programDay || session.day || 'N/A'}`);

            let sessionBestOpt1RM = 0;
            let sessionBestCompetitive1RM = 0;

            sets.forEach((set, setIdx) => {
                const w = Number(set.weight) || 0;
                const r = Number(set.reps) || 0;
                const rpe = (set.rpe === '' || set.rpe === null || set.rpe === undefined || isNaN(Number(set.rpe)))
                    ? 8.0
                    : Number(set.rpe);
                const isWarmup = set.type === 'warmup';
                const isAuto = !!set.isAutoSuggested;

                const rawE1RM_k36 = (w > 0 && r > 0) ? calculateE1RM(w, r, rpe, 36) : 0;
                const rawE1RM_kBase = (w > 0 && r > 0) ? calculateE1RM(w, r, rpe, kBase) : 0;
                const competitiveE1RM = (w > 0 && r > 0) ? calculateCompetitive1RM(w, r) : 0;
                const opt1RM = (w > 0 && r > 0) ? calculateOptimization1RM(set, session, kBase) : 0;

                if (!isWarmup && !isAuto && r <= 15) {
                    if (opt1RM > sessionBestOpt1RM) sessionBestOpt1RM = opt1RM;
                    if (competitiveE1RM > sessionBestCompetitive1RM) sessionBestCompetitive1RM = competitiveE1RM;
                }

                log(`  Set ${setIdx + 1}: ${w}kg x ${r} @ RPE ${rpe}${isWarmup ? ' [WARMUP]' : ''}${isAuto ? ' [AUTO-SUGGESTED]' : ''}`);
                log(`         -> Raw e1RM(K=${kBase}): ${rawE1RM_kBase.toFixed(1)}kg | Raw e1RM(K=36): ${rawE1RM_k36.toFixed(1)}kg | Brzycki PR: ${competitiveE1RM.toFixed(1)}kg | Opt1RM: ${opt1RM.toFixed(1)}kg`);
            });

            log(`  >> Session Max Opt1RM: ${sessionBestOpt1RM.toFixed(1)}kg | Best Competitive PR: ${sessionBestCompetitive1RM.toFixed(1)}kg`);
            log('');
        });
    }

    // 2. K-FACTOR PERSONALIZATION DETAILED BREAKDOWN
    log('>>> [SECTION 2] K-FACTOR PERSONALIZATION AUDIT FOR FLAT BENCH');
    log('------------------------------------------------------------------------');
    const flatBenchLogs = benchLogs.filter(l => getLiftKey(l.exercise) === 'bench');
    log(`Flat Bench Logs Count: ${flatBenchLogs.length}`);

    const now = Date.now();
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;
    let maxE1RM = 0;
    const recentFreshSets = [];

    flatBenchLogs.forEach(logEntry => {
        if (now - (logEntry.timestamp || 0) > sixtyDaysMs) return;
        if (!logEntry.sets || !Array.isArray(logEntry.sets)) return;

        logEntry.sets.forEach((s, idx) => {
            const weight = Number(s.weight) || 0;
            const reps = Number(s.reps) || 0;
            const rpe = Number(s.rpe) || 8.0;

            if (s.type === 'warmup' || s.isAutoSuggested) return;
            if (weight > 0 && reps > 0 && rpe >= 7.0) {
                if (reps <= 6) {
                    const e1rm = calculateE1RM(weight, reps, rpe, kBase);
                    if (e1rm > maxE1RM) maxE1RM = e1rm;
                }
                if (idx === 0 || rpe >= 8.5) {
                    recentFreshSets.push({ weight, reps, rpe, date: new Date(logEntry.timestamp).toLocaleDateString() });
                }
            }
        });
    });

    log(`Max 60-day Anchor E1RM: ${maxE1RM.toFixed(1)}kg`);
    log(`Qualifying Fresh/Top Sets Evaluated: ${recentFreshSets.length}`);

    const kSamples = [];
    recentFreshSets.forEach((s, i) => {
        const loadRatio = s.weight / (maxE1RM || 1);
        const validRpe = Math.max(5.0, Math.min(10.0, s.rpe));
        const effectiveReps = s.reps + Math.max(0, 10 - validRpe);
        const tooClose = loadRatio >= 0.90;
        const tooFewReps = effectiveReps < 6.0;

        let impliedK = 0;
        if (!tooClose && loadRatio < 1.0) {
            impliedK = (effectiveReps - 1) / (1 - loadRatio);
        }

        const inBounds = impliedK >= 22 && impliedK <= 55;
        if (!tooClose && !tooFewReps && inBounds) {
            kSamples.push(impliedK);
        }

        log(`  Sample ${i + 1} (${s.date}): ${s.weight}kg x ${s.reps} @ ${s.rpe} | Ratio: ${(loadRatio * 100).toFixed(1)}% | EffReps: ${effectiveReps.toFixed(1)} | ImpliedK: ${impliedK.toFixed(1)}${tooClose ? ' [FILTERED: Ratio >= 90%]' : ''}${tooFewReps ? ' [FILTERED: EffReps < 6]' : ''}${!inBounds && !tooClose && !tooFewReps ? ' [FILTERED: Out of [22,55]]' : ''}`);
    });

    const N = kSamples.length;
    log(`Qualified K-Samples Count (N): ${N}`);
    if (N > 0) {
        const avgK = kSamples.reduce((a, b) => a + b, 0) / N;
        let dataVariance = 100.0;
        if (N >= 2) {
            const sumSqDiff = kSamples.reduce((acc, val) => acc + Math.pow(val - avgK, 2), 0);
            dataVariance = Math.max(4.0, sumSqDiff / (N - 1));
        }
        const priorVariance = 25.0;
        const bayesianWeight = (N * priorVariance) / (N * priorVariance + dataVariance);
        const confidence = Math.min(0.80, Math.max(0.05, bayesianWeight));
        const clampedK = Math.max(24, Math.min(50, avgK));
        const finalK = (clampedK * confidence) + (kBase * (1 - confidence));

        log(`  Sample Mean K (avgK): ${avgK.toFixed(2)}`);
        log(`  Sample Variance (s^2): ${dataVariance.toFixed(2)}`);
        log(`  Bayesian Weight (W): ${bayesianWeight.toFixed(4)}`);
        log(`  Confidence Score: ${(confidence * 100).toFixed(1)}%`);
        log(`  >> Final Personalized K: ${Math.round(finalK)}`);
    } else {
        log(`  >> No valid endurance samples. Defaulting to baseline K=${kBase}`);
    }
    log('');

    // 3. MHE PROGRESSION STATE AUDIT
    log('>>> [SECTION 3] MHE STATE & PROGRESSION ENGINE AUDIT');
    log('------------------------------------------------------------------------');
    const benchMhe = mheStates['bench'] || {};
    log(`Stored MHE State for 'bench':`);
    log(`  Phase: ${benchMhe.phase || 'linear'}`);
    log(`  Observations Count: ${(benchMhe.observations || []).length}`);
    log(`  Observations List: [${(benchMhe.observations || []).map(o => typeof o === 'object' ? `${(o.z !== undefined ? Number(o.z).toFixed(1) : JSON.stringify(o))}kg` : o).join(', ')}]`);
    log(`  Global Smax: ${benchMhe.globSmax ?? 'N/A'}`);
    log(`  Global K: ${benchMhe.globK ?? 'N/A'}`);
    log(`  Last Certainty: ${benchMhe.certainty ?? 'N/A'}`);
    log(`  Last RSE: ${benchMhe.rse ?? 'N/A'}`);

    // Replay MHE session-by-session across bench history
    log('\nSimulated MHE Feed-Forward Replay:');
    let simulatedMheState = {};
    let sessionCount = 0;
    flatBenchLogs.forEach((session, idx) => {
        let bestSetE1RM = 0;
        (session.sets || []).forEach(s => {
            if (s.type === 'warmup' || s.isAutoSuggested) return;
            const w = Number(s.weight) || 0;
            const r = Number(s.reps) || 0;
            const rpe = Number(s.rpe) || 8;
            if (w > 0 && r > 0 && rpe >= 6.5) {
                const e = calculateOptimization1RM(s, session, kBase);
                if (e > bestSetE1RM) bestSetE1RM = e;
            }
        });

        if (bestSetE1RM > 0) {
            sessionCount++;
            const result = processSession(
                'bench',
                bestSetE1RM,
                sessionCount,
                simulatedMheState,
                { sex: userSex, age: userAge, bodyweight, startingStrength: simulatedMheState.startingStrength || bestSetE1RM },
                { isCommit: true }
            );
            simulatedMheState = result.updatedState;
            log(`  Session ${sessionCount} (${new Date(session.timestamp).toLocaleDateString()}): E1RM Input=${bestSetE1RM.toFixed(1)}kg -> MHE Predicted=${result.predictedNext}kg | Certainty=${result.certainty} | Phase=${simulatedMheState.phase}`);
        }
    });
    log('');

    // 4. DEEP IN-SESSION AUTO-REGULATION STRESS-TEST (43kg x 6 @ 9 RPE)
    log('>>> [SECTION 4] DEEP ANALYSIS: 43kg x 6 @ 9 RPE CALCULATION');
    log('------------------------------------------------------------------------');
    const testWeight = 43;
    const testReps = 6;
    const testRpe = 9;

    log(`Testing set: ${testWeight}kg x ${testReps} @ ${testRpe} RPE`);
    [24, 30, 34, 36, 40].forEach(kTest => {
        const rawE1RM = calculateE1RM(testWeight, testReps, testRpe, kTest);
        log(`  Raw calculateE1RM with K=${kTest}: ${rawE1RM.toFixed(2)}kg`);
    });
    const brzyckiCompetitive = calculateCompetitive1RM(testWeight, testReps);
    log(`  Raw Competitive Brzycki (no RPE): ${brzyckiCompetitive.toFixed(2)}kg`);

    log('\nFatigue Discount Scaling for 43x6@9:');
    const rawImplied = calculateE1RM(testWeight, testReps, testRpe, kBase);
    [1.0, 0.95, 0.90, 0.85, 0.70, 0.50, 0.36].forEach(discount => {
        const freshEquivalent = discount > 0 ? (rawImplied / discount) : rawImplied;
        log(`  Discount=${(discount * 100).toFixed(0)}%: rawImplied=${rawImplied.toFixed(1)}kg -> freshEquivalentE1RM=${freshEquivalent.toFixed(1)}kg${freshEquivalent >= 135 ? '  ⚠️ [EXCEEDS 135kg]' : ''}`);
    });

    log('');
    log('========================================================================');
    log('                    END OF BENCH DIAGNOSTIC REPORT                     ');
    log('========================================================================');

    const fullReport = lines.join('\n');

    // Output to console for Android Studio Logcat (DEV only)
    if (import.meta.env?.DEV) {
        console.log('[BENCH-DIAGNOSTIC]\n' + fullReport);
        try {
            if (typeof window !== 'undefined') {
                window.__BENCH_DIAGNOSTIC__ = fullReport;
                localStorage.setItem('strength_opti_bench_diagnostic', fullReport);
            }
        } catch (e) {
            /* ignore */
        }
    }

    return fullReport;
}

// Global hook for dev console execution (DEV only)
if (import.meta.env?.DEV && typeof window !== 'undefined') {
    window.runBenchDiagnostic = () => {
        const report = generateBenchDiagnostic(window.__APP_DIAGNOSTIC_CONTEXT__ || {});
        return report;
    };
}
