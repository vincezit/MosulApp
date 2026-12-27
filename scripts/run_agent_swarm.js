/**
 * ============================================================================
 * MULTI-AGENT HEADLESS SWARM RUNNER (7 PERSONAS • MULTI-WEEK LONGITUDINAL)
 * ============================================================================
 * Spawns 7 isolated headless browser contexts in parallel, each acting as a
 * distinct user persona that trains across 10–14 simulated calendar days,
 * interacts with live ExerciseCard weight recommendations & autoregulation,
 * tests progression, weight snapping, fatigue, Community features, and
 * retroactive past-insert/edit/backdate/reorder stress-tests.
 * ============================================================================
 */

import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const TELEMETRY_OUT_PATH = path.join(PROJECT_ROOT, 'scratch', 'agent_swarm_telemetry.json');

const sleep = (ms) => new Promise(r => setTimeout(r, ms));

function summarizeMheStates(mheStates = {}) {
    const out = {};
    for (const [k, st] of Object.entries(mheStates || {})) {
        if (!st || typeof st !== 'object') continue;
        const obs = Array.isArray(st.observations) ? st.observations : [];
        out[k] = {
            phase: st.phase || 'linear',
            obsCount: obs.length,
            latestObsZ: obs.length > 0 ? Number(obs[obs.length - 1]?.z || 0) : null,
            startingStrength: st.startingStrength ?? null,
            sPrior: st.sPrior ?? null,
            globSmax: st.globSmax ?? null,
            globK: st.globK ?? null,
            lastPredictedNext: st.lastPredictedNext ?? null,
            lastCertainty: st.lastCertainty ?? null,
            k_pers: st.k_pers ?? null,
            k_samples: st.k_samples ?? 0,
            lastCommitTimestamp: st.lastCommitTimestamp ?? null
        };
    }
    return out;
}

function summarizeFatiguePools(pools = null) {
    if (!pools || typeof pools !== 'object') return null;
    const structVals = Object.values(pools.structural || {}).map(Number).filter(Number.isFinite);
    const pcrVals = Object.values(pools.pcr || {}).map(Number).filter(Number.isFinite);
    const metaVals = Object.values(pools.metabolic || {}).map(Number).filter(Number.isFinite);
    return {
        cnsAcute: pools.cnsAcute ?? 1,
        cnsChronic: pools.cnsChronic ?? 1,
        axial: pools.axial ?? 1,
        minStructural: structVals.length > 0 ? Math.min(...structVals) : 1,
        minPcr: pcrVals.length > 0 ? Math.min(...pcrVals) : 1,
        minMetabolic: metaVals.length > 0 ? Math.min(...metaVals) : 1,
        structural: { ...(pools.structural || {}) },
        sessionWorkLoad: pools.sessionWorkLoad ?? 0
    };
}

function captureCardPreTelemetry(card) {
    return {
        liftName: card.liftName,
        liftKey: card.liftKey,
        type: card.type,
        index: card.index,
        isPastDay: Boolean(card.isPastDay),
        increment: Number(card.increment ?? 2.5),
        base1RMValue: Number(card.base1RMValue ?? 0),
        overloadValue: Number(card.overloadValue ?? 0),
        k: Number(card.k ?? 36),
        previousSessionFormattedDate: card.previousSessionFormattedDate ?? null,
        preSets: (card.sets || []).map(s => ({
            setIndex: s.index,
            type: s.type || 'normal',
            freshSuggestion: Number(s.freshSuggestion ?? 0),
            rawSuggestion: Number(s.rawSuggestion ?? 0),
            suggestion: Number(s.suggestion ?? 0),
            discount: Number(s.discount ?? 1),
            isDiscounted: Boolean(s.isDiscounted),
            isCapped: Boolean(s.isCapped),
            suggestedReps: Number(s.suggestedReps ?? s.reps ?? 0),
            suggestedRPE: Number(s.suggestedRPE ?? s.rpe ?? 0)
        }))
    };
}

function attachCommittedSetTelemetry(cardTrace, committedActResult, explicitUpdates = []) {
    const postSets = committedActResult?.sets || [];
    const updMap = new Map();
    for (const u of (explicitUpdates || [])) {
        if (u && u.setIndex !== undefined) updMap.set(u.setIndex, u);
    }
    const sets = cardTrace.preSets.map((pre, idx) => {
        const post = postSets[idx] || {};
        const upd = updMap.get(idx) || {};
        const enteredWeight = (upd.weight !== undefined && upd.weight !== '')
            ? Number(upd.weight)
            : (post.weight !== null && post.weight !== '' && post.weight !== undefined
                ? Number(post.weight)
                : Number(post.suggestion ?? pre.suggestion ?? 0));
        const enteredReps = (upd.reps !== undefined && upd.reps !== '')
            ? Number(upd.reps)
            : Number(post.reps ?? post.suggestedReps ?? pre.suggestedReps ?? 0);
        const enteredRpe = (upd.rpe !== undefined && upd.rpe !== '')
            ? Number(upd.rpe)
            : Number(post.rpe ?? post.suggestedRPE ?? pre.suggestedRPE ?? 0);
        const suggestedLoad = Number(post.suggestion ?? pre.suggestion ?? 0);
        const rawLoad = Number(post.rawSuggestion ?? pre.rawSuggestion ?? 0);
        const freshLoad = Number(post.freshSuggestion ?? pre.freshSuggestion ?? 0);
        const inc = cardTrace.increment || 2.5;
        const freshSnap = freshLoad > 0 ? Math.round(freshLoad / inc) * inc : 0;
        return {
            ...pre,
            postSuggestion: suggestedLoad,
            postRawSuggestion: rawLoad,
            postFreshSuggestion: freshLoad,
            postDiscount: Number(post.discount ?? pre.discount ?? 1),
            postIsCapped: Boolean(post.isCapped ?? pre.isCapped),
            isPerfectMatch: Boolean(post.isPerfectMatch),
            targetE1RM: post.targetE1RM ?? null,
            effectiveBase1RM: post.effectiveBase1RM ?? null,
            enteredWeight,
            enteredReps,
            enteredRpe,
            rawToSnappedDelta: Number((suggestedLoad - rawLoad).toFixed(3)),
            freshToRawFatigueDrop: Number((freshLoad - rawLoad).toFixed(3)),
            snappedUpToFresh: Boolean(
                pre.isDiscounted &&
                freshLoad > rawLoad &&
                suggestedLoad === freshSnap &&
                suggestedLoad > rawLoad
            ),
            enteredMinusSuggested: Number((enteredWeight - suggestedLoad).toFixed(3))
        };
    });
    return { ...cardTrace, sets };
}

function captureSnapshotState(snapshot) {
    const compactLifetime = {};
    for (const [k, v] of Object.entries(snapshot.lifetimeStats || {})) {
        if (!v || typeof v !== 'object') continue;
        compactLifetime[k] = { e1rm: v.e1rm ?? null, weight: v.weight ?? null, reps: v.reps ?? null };
    }
    return {
        currentDay: snapshot.currentDay,
        trueDay: snapshot.trueDay,
        editingDateStr: snapshot.editingDateStr ?? null,
        lastAdvanceDate: snapshot.lastAdvanceDate ?? null,
        expLevel: snapshot.profile?.expLevel || null,
        logsCount: snapshot.logsCount ?? 0,
        retroactiveLogsCount: (snapshot.logs || []).filter(l => l.isRetroactiveEdit).length,
        xp: snapshot.userStats?.xp ?? snapshot.peakXP ?? 0,
        level: snapshot.userStats?.level ?? 1,
        powerScore: snapshot.userStats?.powerScore ?? 0,
        user1RM: { ...(snapshot.user1RM || {}) },
        lifetimeStats: compactLifetime,
        mheStates: summarizeMheStates(snapshot.mheStates),
        fatiguePools: summarizeFatiguePools(snapshot.fatiguePools),
        biologicalParams: snapshot.biologicalParams ? { ...snapshot.biologicalParams } : null
    };
}

/**
 * Helper to execute an action on the page's __AGENT_BRIDGE__ and return the fresh snapshot + any new anomalies
 */
async function agentStep(page, personaName, stepLabel, action, payload = {}) {
    const result = await page.evaluate(async (actName, actPayload) => {
        const bridge = window.__AGENT_BRIDGE__;
        if (!bridge) {
            return { bridgeMissing: true };
        }
        let actionError = null;
        let actResult = null;
        try {
            actResult = await bridge.act(actName, actPayload);
        } catch (err) {
            actionError = {
                message: err?.message || String(err),
                stack: err?.stack || null
            };
        }
        // Let React flush layout/effects and deferred stats
        await new Promise(r => setTimeout(r, 45));
        const snapshot = bridge.getSnapshot();
        return { actResult, actionError, snapshot };
    }, action, payload);

    if (result.bridgeMissing) {
        throw new Error(`[${personaName}] window.__AGENT_BRIDGE__ is not mounted!`);
    }

    const bugs = [];
    if (result.actionError) {
        bugs.push({
            persona: personaName,
            step: stepLabel,
            action,
            type: 'ACTION_THREW_EXCEPTION',
            severity: 'CRITICAL',
            message: result.actionError.message,
            stack: result.actionError.stack
        });
    }

    const { anomalies } = result.snapshot;
    if (anomalies.runtimeCount > 0) {
        for (const err of anomalies.runtimeErrors) {
            bugs.push({
                persona: personaName,
                step: stepLabel,
                action,
                type: err.type,
                severity: 'CRITICAL',
                message: err.message,
                stack: err.stack
            });
        }
        await page.evaluate(() => window.__AGENT_BRIDGE__.clearAnomalies());
    }

    if (anomalies.invariantCount > 0) {
        for (const inv of anomalies.invariantIssues) {
            bugs.push({
                persona: personaName,
                step: stepLabel,
                action,
                type: inv.type,
                severity: inv.severity,
                message: inv.detail,
                view: inv.view
            });
        }
    }

    return { actResult: result.actResult, snapshot: result.snapshot, bugs };
}

async function setupFastOfflineInterception(page) {
    await page.setRequestInterception(true);
    page.on('request', (req) => {
        const url = req.url();
        if (url.startsWith('http://127.0.0.1') || url.startsWith('http://localhost') || url.startsWith('data:') || url.startsWith('blob:')) {
            req.continue();
        } else {
            req.abort();
        }
    });
}

async function waitForBridgeReady(page, personaName) {
    for (let i = 0; i < 200; i++) {
        const ready = await page.evaluate(() => {
            return Boolean(window.__AGENT_BRIDGE__ && window.__AGENT_BRIDGE__.getSnapshot().ready);
        }).catch(() => false);
        if (ready) return;
        await sleep(150);
    }
    throw new Error(`[${personaName}] Timed out waiting for __AGENT_BRIDGE__ ready state`);
}

// ============================================================================
// AGENT 1: "Progressive Powerlifter" (14 Days / 2 Full Weeks)
// - Logs every planned strength exercise via live ExerciseCard interactions
// - Matches or beats Set 1/2/3 prescriptions (+2.5kg or +1 rep)
// - Verifies longitudinal 1eRM & Set 1 weight recommendation progression
// ============================================================================
async function runAgent1ProgressivePowerlifter(browser, appUrl) {
    const persona = 'Agent-1 (Progressive Powerlifter • 28 Days)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    const progressionLog = {}; // liftName -> [{ day, base1RM, set1Rec }]
    const dailyRecords = [];

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        await run('Complete Onboarding', 'COMPLETE_ONBOARDING', {
            name: 'ProgPowerlifter',
            lifts: { squat: 140, bench: 100, deadlift: 180 },
            bodyweight: 82.5,
            age: 26,
            sex: 'M',
            priorities: ['Strength'],
            grantSocialConsent: false
        });
        await run('Dismiss Initial Readiness', 'DISMISS_MODAL', {});

        for (let day = 1; day <= 28; day++) {
            const { snapshot: daySnap } = await run(`Day ${day}: Inspect Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const cards = daySnap.exerciseCards || [];
            const cardTraces = [];

            for (const card of cards) {
                if (card.type === 'run' || card.type === 'cycle' || card.type === 'swim') {
                    await run(`Day ${day}: Log Cardio ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        expand: true,
                        setUpdates: [{ setIndex: 0, weight: 5, reps: 25, rpe: 2 }],
                        commit: true,
                        directCommit: true
                    });
                    continue;
                }

                if (card.type === 'bodyweight' || card.type === 'isometric') {
                    await run(`Day ${day}: Log BW/Iso ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        expand: true,
                        setUpdates: card.sets.map((s, idx) => ({ setIndex: idx, weight: 0, reps: s.reps || 12, rpe: 8 })),
                        commit: true,
                        directCommit: true
                    });
                    continue;
                }

                const preTrace = captureCardPreTelemetry(card);
                const set1Rec = Number(card.sets?.[0]?.suggestion || 0);
                const base1RM = Number(card.base1RMValue || 0);
                if (!progressionLog[card.liftName]) progressionLog[card.liftName] = [];
                progressionLog[card.liftName].push({ day, base1RM, set1Rec });

                // Expand card and log Set 1 beating target by +2.5kg (Weeks 2 & 4) or +1 rep (Weeks 1 & 3) to drive sustained 4-week overload
                const weekNum = Math.ceil(day / 7);
                const targetReps = Number(card.sets?.[0]?.suggestedReps || card.sets?.[0]?.reps || 8);
                const targetRpe = Number(card.sets?.[0]?.suggestedRPE || card.sets?.[0]?.rpe || 8);
                const w1 = set1Rec > 0 ? set1Rec + (weekNum % 2 === 0 ? 2.5 : 0) : 60;
                const r1 = weekNum % 2 === 1 ? targetReps + 1 : targetReps;

                const { actResult: afterSet1 } = await run(`Day ${day}: ${card.liftName} Set 1`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: card.draftKey,
                    expand: true,
                    setUpdates: [{ setIndex: 0, weight: w1, reps: r1, rpe: targetRpe }]
                });

                // Complete remaining sets at their live autoregulated suggestions
                const remainingUpdates = (afterSet1?.sets || []).slice(1).map((s, idx) => ({
                    setIndex: idx + 1,
                    weight: Number(s.suggestion || w1),
                    reps: Number(s.suggestedReps || targetReps),
                    rpe: Number(s.suggestedRPE || targetRpe)
                }));

                const { actResult: committedCard } = await run(`Day ${day}: Commit ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: card.draftKey,
                    setUpdates: remainingUpdates,
                    commit: true,
                    directCommit: true
                });
                cardTraces.push(attachCommittedSetTelemetry(preTrace, committedCard, [
                    { setIndex: 0, weight: w1, reps: r1, rpe: targetRpe },
                    ...remainingUpdates
                ]));
            }

            const { snapshot: postDaySnap } = await run(`Day ${day}: Advance Day`, 'ADVANCE_DAY', { earnedXP: 280, simulateCalendarDay: true });
            await run(`Day ${day}: Dismiss Post-Advance Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                dayLabel: `Day ${day}`,
                mode: daySnap.activeDay?.isRestDay ? 'rest' : 'live',
                dayName: daySnap.activeDay?.dayName || `Day ${day}`,
                cards: cardTraces,
                endOfDay: captureSnapshotState(postDaySnap)
            });
        }

        // Verify longitudinal progression on repeated compound lifts across the 14 days
        for (const [liftName, history] of Object.entries(progressionLog)) {
            if (history.length >= 2 && history[0].base1RM > 0) {
                const first = history[0];
                const last = history[history.length - 1];
                if (last.base1RM < first.base1RM * 0.95) {
                    allBugs.push({
                        persona,
                        step: `Longitudinal Progression Check (${liftName})`,
                        action: 'VERIFY_PROGRESSION',
                        type: 'REGRESSION_DESPITE_OVERPERFORMANCE',
                        severity: 'HIGH',
                        message: `${liftName} base1RM regressed from ${first.base1RM.toFixed(1)}kg (Day ${first.day}) to ${last.base1RM.toFixed(1)}kg (Day ${last.day}) despite beating prescriptions!`
                    });
                }
            }
        }
    } finally {
        await context.close();
    }

    const summary = {};
    for (const [liftName, history] of Object.entries(progressionLog)) {
        if (history.length >= 2) {
            const first = history[0];
            const last = history[history.length - 1];
            summary[liftName] = `${first.base1RM.toFixed(1)}kg (rec ${first.set1Rec}kg) -> ${last.base1RM.toFixed(1)}kg (rec ${last.set1Rec}kg)`;
        }
    }

    return {
        persona,
        bugs: allBugs,
        stats: { daysCompleted: 28, liftsTracked: Object.keys(progressionLog).length, progression: summary },
        telemetry: { dailyRecords }
    };
}

// ============================================================================
// AGENT 2: "Fatigue & Intra-Session Autoregulation Tester" (12 Days)
// - Tests poor readiness check-ins, high systemic/peripheral fatigue,
//   Set 1 perfect-match stability, and Set 1 RPE-10 underperformance
// - Asserts Set 2 NEVER double-discounts pre-set fatigue!
// ============================================================================
async function runAgent2AutoregulationTester(browser, appUrl) {
    const persona = 'Agent-2 (Fatigue & Autoregulation • 21 Days)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    let autoregChecks = 0;
    const dailyRecords = [];

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        await run('Complete Onboarding', 'COMPLETE_ONBOARDING', {
            name: 'AutoregLifter',
            lifts: { squat: 160, bench: 131, deadlift: 200 },
            bodyweight: 85,
            age: 29,
            sex: 'M',
            priorities: ['Strength', 'Hypertrophy'],
            grantSocialConsent: false
        });
        await run('Dismiss Initial Readiness', 'DISMISS_MODAL', { confirm: true });

        // ====================================================================
        // PART A: EXACT MANUAL BENCH PRESS WALKTHROUGH & 6-MODE COUPLED SOLVER
        // ====================================================================
        await run('Day 1: Add Barbell Bench Press for Coupled Solver Matrix', 'SAVE_NEW_EXERCISE', {
            name: 'Barbell Bench Press',
            config: { type: 'strength', increment: 2.5 }
        });

        // 1. Test 6-Mode Coupled Solver Matrix (Varying Weight, Reps, and RPE independently & in pairs)
        // Mode 2 (Reps-only): Clear weight, change reps from 5 -> 10 => suggested weight must decrease
        const { actResult: repsOnly5 } = await run('Coupled Solver [Reps-Only: 5 reps]', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            expand: true,
            editSteps: [
                { setIndex: 0, field: 'weight', value: '' },
                { setIndex: 0, field: 'rpe', value: '9' },
                { setIndex: 0, field: 'reps', value: '5' }
            ]
        });
        const loadAt5Reps = Number(repsOnly5?.sets?.[0]?.suggestion || 0);

        const { actResult: repsOnly10 } = await run('Coupled Solver [Reps-Only: 10 reps]', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'reps', value: '10' }
            ]
        });
        const loadAt10Reps = Number(repsOnly10?.sets?.[0]?.suggestion || 0);
        if (!(loadAt10Reps > 0 && loadAt10Reps < loadAt5Reps)) {
            allBugs.push({
                persona,
                step: 'Coupled Solver [Reps-Only 5 -> 10]',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'COUPLED_SOLVER_REPS_ONLY_FAILED',
                severity: 'CRITICAL',
                message: `Changing reps 5 -> 10 did not lower suggested weight (${loadAt5Reps}kg -> ${loadAt10Reps}kg)`
            });
        }

        // Mode 3 (RPE-only): Clear weight, keep reps=5, change RPE 7 -> 9.5 => suggested weight must increase
        const { actResult: rpeOnly7 } = await run('Coupled Solver [RPE-Only: RPE 7]', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'reps', value: '5' },
                { setIndex: 0, field: 'rpe', value: '7' }
            ]
        });
        const loadAtRpe7 = Number(rpeOnly7?.sets?.[0]?.suggestion || 0);

        const { actResult: rpeOnly95 } = await run('Coupled Solver [RPE-Only: RPE 9.5]', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'rpe', value: '9.5' }
            ]
        });
        const loadAtRpe95 = Number(rpeOnly95?.sets?.[0]?.suggestion || 0);
        if (!(loadAtRpe95 > loadAtRpe7)) {
            allBugs.push({
                persona,
                step: 'Coupled Solver [RPE-Only 7 -> 9.5]',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'COUPLED_SOLVER_RPE_ONLY_FAILED',
                severity: 'CRITICAL',
                message: `Changing RPE 7 -> 9.5 did not increase suggested weight (${loadAtRpe7}kg -> ${loadAtRpe95}kg)`
            });
        }

        // Mode 4 & 1 (Exact User Primer Set Walkthrough: 1x120 -> RPE 7, Delete reps -> 1 rep @ RPE 7)
        // First set working target to 5 reps @ RPE 9 on Set 1 & Set 2 so we test working-rep carry-forward to Set 3
        await run('Bench Setup Working Target 5@9', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'reps', value: '5' },
                { setIndex: 0, field: 'rpe', value: '9' }
            ]
        });

        // Now user decides to do a heavy primer single on Set 1: enters weight=120, reps=1
        const { actResult: primerEntered } = await run('Bench Primer: Enter 1x120', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'weight', value: '120' },
                { setIndex: 0, field: 'reps', value: '1' }
            ]
        });
        const primerSet0 = primerEntered?.sets?.[0];
        const solvedRpeWithReps = Number(primerSet0?.suggestedRPE || 0);
        if (primerSet0?.rpe !== '' || solvedRpeWithReps > 8) {
            allBugs.push({
                persona,
                step: 'Bench Primer Set (1x120)',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'PRIMER_SET_RPE_AUTOFILL_BUG',
                severity: 'CRITICAL',
                message: `Entering 1x120 left rpe="${primerSet0?.rpe}" and suggestedRPE=${solvedRpeWithReps} (expected rpe="" and suggestedRPE <= 7.5, never 9!)`
            });
        }

        // User deletes reps on Set 1 (leaving weight=120, target RPE=9): solves lower reps (~3 reps @ RPE 8.5-9);
        // then locking Weight=120 + RPE=7 solves 1 rep symmetrically across all 3 coupled solver directions!
        const { actResult: primerDeletedReps } = await run('Bench Primer: Delete Reps on 120kg (Weight-Only Solve)', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'reps', value: '' }
            ]
        });
        const deletedSet0 = primerDeletedReps?.sets?.[0];
        const solvedRepsWithoutReps = Number(deletedSet0?.suggestedReps || 0);
        const solvedRpeWithoutReps = Number(deletedSet0?.suggestedRPE || 0);
        if (!(solvedRepsWithoutReps >= 1 && solvedRepsWithoutReps < 5 && solvedRpeWithoutReps >= 8)) {
            allBugs.push({
                persona,
                step: 'Bench Weight-Only Coupled Solve (120kg)',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'COUPLED_SOLVER_WEIGHT_ONLY_FAILED',
                severity: 'CRITICAL',
                message: `Weight-only 120kg solve gave ${solvedRepsWithoutReps} reps @ RPE ${solvedRpeWithoutReps} (expected < 5 reps near RPE 9)`
            });
        }

        const { actResult: primerWeightAndRpe } = await run('Bench Coupled [Weight=120 + RPE=7 -> Reps=1]', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'rpe', value: '7' }
            ]
        });
        const solvedRepsAtRpe7 = Number(primerWeightAndRpe?.sets?.[0]?.suggestedReps || 0);
        if (solvedRepsAtRpe7 !== 1) {
            allBugs.push({
                persona,
                step: 'Bench Coupled Solve (Weight=120 + RPE=7 -> Reps)',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'COUPLED_SOLVER_WEIGHT_RPE_FAILED',
                severity: 'CRITICAL',
                message: `Entering 120kg @ RPE 7 gave suggestedReps=${solvedRepsAtRpe7} (expected 1 rep)`
            });
        }

        // Complete Set 1: 120kg x 1 @ RPE 7 -> Set 2 should suggest ~110kg for 5 reps @ RPE 9
        // Complete Set 2: 110kg x 5 @ RPE 9 -> Set 3 MUST suggest 5 reps (NOT 10 reps!) and lower weight (< 110kg)
        const { actResult: afterBenchSet2 } = await run('Bench Complete Set 1 (1x120@7) & Set 2 (5x110@9)', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Barbell Bench Press',
            editSteps: [
                { setIndex: 0, field: 'weight', value: '120' },
                { setIndex: 0, field: 'reps', value: '1' },
                { setIndex: 0, field: 'rpe', value: '7' },
                { setIndex: 1, field: 'weight', value: '110' },
                { setIndex: 1, field: 'reps', value: '5' },
                { setIndex: 1, field: 'rpe', value: '9' }
            ]
        });
        const benchSet3 = afterBenchSet2?.sets?.[2];
        const benchSet3Reps = Number(benchSet3?.reps || benchSet3?.suggestedReps || 0);
        const benchSet3Load = Number(benchSet3?.suggestion || 0);
        if (benchSet3Reps !== 5 || !(benchSet3Load > 0 && benchSet3Load < 110)) {
            allBugs.push({
                persona,
                step: 'Bench Set 3 Prescription After Set 1 (1x120@7) & Set 2 (5x110@9)',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'BENCH_SET_3_REP_JUMP_OR_NO_FATIGUE',
                severity: 'CRITICAL',
                message: `Bench Set 3 suggested ${benchSet3Reps}x${benchSet3Load}kg (expected 5 reps and load < 110kg, e.g. 5x105kg)`
            });
        }

        // ====================================================================
        // PART B: 4-SET RPE 10 LATERAL RAISE COMPOUNDING FATIGUE CHECK
        // ====================================================================
        await run('Day 1: Add Lateral Raise (4 Straight Sets @ RPE 10 Test)', 'SAVE_NEW_EXERCISE', {
            name: 'Lateral Raise',
            config: { type: 'strength', increment: 1 }
        });
        await run('Lateral Raise: Add 4th Set', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Lateral Raise',
            expand: true,
            addSet: { type: 'normal', afterIndex: 2 }
        });
        const { actResult: latAfter3Sets } = await run('Lateral Raise: Enter 3 Sets of 20kg x 8 @ RPE 10', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Lateral Raise',
            editSteps: [
                { setIndex: 0, field: 'weight', value: '20' },
                { setIndex: 0, field: 'reps', value: '8' },
                { setIndex: 0, field: 'rpe', value: '10' },
                { setIndex: 1, field: 'weight', value: '20' },
                { setIndex: 1, field: 'reps', value: '8' },
                { setIndex: 1, field: 'rpe', value: '10' },
                { setIndex: 2, field: 'weight', value: '20' },
                { setIndex: 2, field: 'reps', value: '8' },
                { setIndex: 2, field: 'rpe', value: '10' }
            ]
        });
        const latSets = latAfter3Sets?.sets || [];
        const d0 = Number(latSets[0]?.discount ?? 1.0);
        const d1 = Number(latSets[1]?.discount ?? 1.0);
        const d2 = Number(latSets[2]?.discount ?? 1.0);
        const d3 = Number(latSets[3]?.discount ?? 1.0);
        // Under continuous PCr + metabolic pool recovery, capacity degrades strictly monotonically
        // across consecutive RPE-10 sets (with realistic diminishing marginal drop after Set 2).
        if (!(d1 < d0 && d2 < d1 && d3 < d2 && d3 <= 0.90)) {
            allBugs.push({
                persona,
                step: 'Lateral Raise 4x8@10 Multi-Set Compounding Fatigue',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'ISOLATION_FATIGUE_NOT_COMPOUNDING',
                severity: 'CRITICAL',
                message: `Lateral Raise discounts across 4 RPE-10 sets did not compound progressively: d=[${d0.toFixed(3)}, ${d1.toFixed(3)}, ${d2.toFixed(3)}, ${d3.toFixed(3)}]`
            });
        }

        for (let day = 1; day <= 21; day++) {
            // Alternate high-fatigue days (sleep 1, stress 5) and recovery days (sleep 5, stress 1)
            const isHighFatigueDay = day % 2 === 1;
            await run(`Day ${day}: Submit Readiness`, 'SUBMIT_READINESS', {
                sleep: isHighFatigueDay ? 1 : 5,
                stress: isHighFatigueDay ? 5 : 1,
                soreness: isHighFatigueDay ? 5 : 1
            });
            await run(`Day ${day}: Dismiss Readiness Modal`, 'DISMISS_MODAL', { confirm: true });

            const { snapshot: daySnap } = await run(`Day ${day}: Inspect Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const cards = daySnap.exerciseCards || [];
            const cardTraces = [];

            for (const card of cards) {
                if (card.type !== 'strength' || (card.sets || []).length < 2 || !(card.base1RMValue > 0)) {
                    await run(`Day ${day}: Quick Commit ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        expand: true,
                        setUpdates: (card.sets || []).map((s, idx) => ({
                            setIndex: idx,
                            weight: Number(s.suggestion || 40),
                            reps: Number(s.suggestedReps || s.reps || 10),
                            rpe: Number(s.suggestedRPE || s.rpe || 8)
                        })),
                        commit: true,
                        directCommit: true
                    });
                    continue;
                }

                const preTrace = captureCardPreTelemetry(card);
                const set0 = card.sets[0];
                const set1SuggestedLoad = Number(set0.suggestion || 0);
                const set1Discount = Number(set0.discount || 1.0);
                const targetReps = Number(set0.suggestedReps || set0.reps || 8);
                const targetRpe = Number(set0.suggestedRPE || set0.rpe || 8);

                if (set1SuggestedLoad > 0) {
                    // Case A (even days): Perfect Match on Set 1 -> Set 2 should NOT drop by more than 1 set of fatigue
                    // Case B (odd days): Underperform Set 1 at RPE 10 -> Set 2 should scale smoothly without double-discounting set1Discount
                    const w1 = isHighFatigueDay ? Math.max(20, Math.round((set1SuggestedLoad * 0.90) / 2.5) * 2.5) : set1SuggestedLoad;
                    const rpe1 = isHighFatigueDay ? 10 : targetRpe;

                    const { actResult: afterSet1 } = await run(`Day ${day}: ${card.liftName} Enter Set 1`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        expand: true,
                        setUpdates: [{ setIndex: 0, weight: w1, reps: targetReps, rpe: rpe1 }]
                    });

                    const set2BeforeLoad = Number(card.sets[1]?.suggestion || 0);
                    const set2After = afterSet1?.sets?.[1];
                    if (set2After && Number(set2After.suggestion) > 0 && set2BeforeLoad > 0) {
                        autoregChecks++;
                        const set2Load = Number(set2After.suggestion);
                        // Compare against Set 2's pre-input prescription (so 1-rep primer -> 5-rep work transitions don't compare 1RM vs 5RM loads!).
                        if (!isHighFatigueDay && set2Load < set2BeforeLoad * 0.92) {
                            allBugs.push({
                                persona,
                                step: `Day ${day} ${card.liftName} Perfect Match Autoreg`,
                                action: 'INTERACT_EXERCISE_CARD',
                                type: 'DOUBLE_FATIGUE_DISCOUNT_DETECTED',
                                severity: 'CRITICAL',
                                message: `${card.liftName} Set 1 perfect match at ${set1SuggestedLoad}kg dropped Set 2 from ${set2BeforeLoad}kg to ${set2Load}kg (discount=${set1Discount.toFixed(2)})`
                            });
                        }
                        if (isHighFatigueDay && set1Discount < 0.95) {
                            // Account for Set 1 underperformance ratio (-10% weight + RPE gap to RPE 10); double-discounting would crush Set 2 by an extra * set1Discount
                            const perfScale = (w1 / set1SuggestedLoad) * Math.max(0.84, 1 - Math.max(0, rpe1 - targetRpe) * 0.035);
                            if (set2Load < set2BeforeLoad * perfScale * 0.85) {
                                allBugs.push({
                                    persona,
                                    step: `Day ${day} ${card.liftName} Underperformance Autoreg`,
                                    action: 'INTERACT_EXERCISE_CARD',
                                    type: 'DOUBLE_FATIGUE_DISCOUNT_ON_UNDERPERFORMANCE',
                                    severity: 'CRITICAL',
                                    message: `${card.liftName} Set 1 (${w1}kg x ${targetReps} @ RPE 10, pre-disc ${set1Discount.toFixed(2)}) double-discounted Set 2 from ${set2BeforeLoad}kg to ${set2Load}kg!`
                                });
                            }
                        }
                    }

                    const restUpdates = (afterSet1?.sets || []).slice(1).map((s, idx) => ({
                        setIndex: idx + 1,
                        weight: Number(s.suggestion || w1),
                        reps: Number(s.suggestedReps || targetReps),
                        rpe: Number(s.suggestedRPE || targetRpe)
                    }));

                    const { actResult: committedCard } = await run(`Day ${day}: Commit ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        setUpdates: restUpdates,
                        commit: true,
                        directCommit: true
                    });
                    cardTraces.push(attachCommittedSetTelemetry(preTrace, committedCard, [
                        { setIndex: 0, weight: w1, reps: targetReps, rpe: rpe1 },
                        ...restUpdates
                    ]));
                }
            }

            const { snapshot: postDaySnap } = await run(`Day ${day}: Advance Day`, 'ADVANCE_DAY', { earnedXP: 250, simulateCalendarDay: true });
            await run(`Day ${day}: Dismiss Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                dayLabel: `Day ${day}`,
                mode: isHighFatigueDay ? 'high_fatigue' : 'high_readiness',
                dayName: daySnap.activeDay?.dayName || `Day ${day}`,
                cards: cardTraces,
                endOfDay: captureSnapshotState(postDaySnap)
            });
        }
    } finally {
        await context.close();
    }

    return { persona, bugs: allBugs, stats: { autoregChecks }, telemetry: { dailyRecords } };
}

// ============================================================================
// AGENT 3: "Chaotic Gym-Bro & Outlier/Typo Fuzzer" (10 Days)
// - Enters fat-finger typos (18kg x 67 reps on Lateral Raise, 999kg, 0kg)
// - Adds Drop Sets, Myo-Reps, Custom Sets, renames/reorders exercises
// - Verifies next-session ExerciseCard recommendation does NOT explode!
// ============================================================================
async function runAgent3ChaoticTypoFuzzer(browser, appUrl) {
    const persona = 'Agent-3 (Chaotic Gym-Bro & Typo Fuzzer • 21 Days)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    const dailyRecords = [];

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        await run('Complete Onboarding', 'COMPLETE_ONBOARDING', {
            name: 'ChaosBro',
            lifts: { squat: 150, bench: 115, deadlift: 190 },
            bodyweight: 88,
            age: 24,
            sex: 'M',
            priorities: ['Hypertrophy', 'Strength'],
            grantSocialConsent: false
        });
        await run('Dismiss Readiness', 'DISMISS_MODAL', {});

        // Day 1: Add Lateral Raise to Day 1 and log the exact user screenshot bug:
        // Set 1: 20kg x 8 @ 10, Set 2: 20kg x 6 @ 10, Set 3: 18kg x 67 @ 10 (typo!)
        await run('Day 1: Add Lateral Raise', 'SAVE_NEW_EXERCISE', {
            name: 'Lateral Raise',
            config: { type: 'strength', increment: 2.5 }
        });
        await run('Day 1: Log Lateral Raise with 67-rep Typo', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Lateral Raise',
            expand: true,
            setUpdates: [
                { setIndex: 0, weight: 20, reps: 8, rpe: 10 },
                { setIndex: 1, weight: 20, reps: 6, rpe: 10 },
                { setIndex: 2, weight: 18, reps: 67, rpe: 10 }
            ],
            commit: true,
            directCommit: true
        });

        // Advance to Day 2, add Lateral Raise again, and inspect the live ExerciseCard recommendation!
        await run('Day 1 -> 2: Advance Day', 'ADVANCE_DAY', { earnedXP: 250, simulateCalendarDay: true });
        await run('Day 2: Dismiss Modals', 'DISMISS_MODAL', { confirm: true });
        await run('Day 2: Add Lateral Raise to Check Rec', 'SAVE_NEW_EXERCISE', {
            name: 'Lateral Raise',
            config: { type: 'strength', increment: 2.5 }
        });
        const { actResult: latCardDay2 } = await run('Day 2: Inspect Lateral Raise Card', 'INTERACT_EXERCISE_CARD', {
            exercise: 'Lateral Raise',
            expand: true
        });
        const day2LatRec = Number(latCardDay2?.sets?.[0]?.suggestion || 0);
        if (day2LatRec > 27.5) {
            allBugs.push({
                persona,
                step: 'Day 2 Lateral Raise Next-Session Recommendation Check',
                action: 'INTERACT_EXERCISE_CARD',
                type: 'TYPO_POISONED_NEXT_SESSION_REC',
                severity: 'CRITICAL',
                message: `Lateral Raise Day 2 recommended ${day2LatRec}kg after Day 1's 18kg x 67 typo (expected <= 25kg)!`
            });
        }

        // Simulate Days 2..21 with drop sets, myo-reps, custom sets, reorders, renames, and outlier fixes
        for (let day = 2; day <= 21; day++) {
            const { snapshot: daySnap } = await run(`Day ${day}: Inspect Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const cards = daySnap.exerciseCards || [];
            const cardTraces = [];
            if (cards.length > 0) {
                const firstCard = cards[0];
                const preTrace = captureCardPreTelemetry(firstCard);
                // Add a Drop Set and a Myo-Rep set on the first card
                await run(`Day ${day}: Add Drop Set on ${firstCard.liftName}`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: firstCard.draftKey,
                    expand: true,
                    addSet: { type: 'drop', afterIndex: 0 }
                });
                await run(`Day ${day}: Add Myo Set on ${firstCard.liftName}`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: firstCard.draftKey,
                    addSet: { type: 'myo', afterIndex: 1 }
                });
                const updates = [
                    { setIndex: 0, weight: 80, reps: 8, rpe: 9 },
                    { setIndex: 1, weight: 60, reps: 12, rpe: 10 },
                    { setIndex: 2, weight: 60, reps: 5, rpe: 10 }
                ];
                const { actResult: committedCard } = await run(`Day ${day}: Commit ${firstCard.liftName} with Special Sets`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: firstCard.draftKey,
                    setUpdates: updates,
                    commit: true,
                    directCommit: true
                });
                cardTraces.push(attachCommittedSetTelemetry(preTrace, committedCard, updates));
            }

            if (day === 5) {
                await run('Day 5: Reorder Exercise', 'REORDER_EXERCISE', { fromIndex: 0, toIndex: 1 });
                await run('Day 5: Rename Exercise', 'RENAME_EXERCISE', { index: 0, newName: 'Chaos Incline Press' });
            }

            const { snapshot: postDaySnap } = await run(`Day ${day}: Advance Day`, 'ADVANCE_DAY', { earnedXP: 260, simulateCalendarDay: true });
            await run(`Day ${day}: Dismiss Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                dayLabel: `Day ${day}`,
                mode: 'chaotic_fuzz',
                dayName: daySnap.activeDay?.dayName || `Day ${day}`,
                cards: cardTraces,
                endOfDay: captureSnapshotState(postDaySnap)
            });
        }

        // Test Settings Maintenance Tools
        await run('Navigate to Settings', 'NAVIGATE', { view: 'settings' });
        await run('Recalibrate Engine', 'RECALIBRATE_ENGINE', {});
        await run('Confirm Recalibrate', 'DISMISS_MODAL', { confirm: true });
        await run('Dismiss Recalibrate Success', 'DISMISS_MODAL', { confirm: true });
        await run('Apply Outlier Fixes', 'APPLY_OUTLIER_FIXES', { outlierTimestamps: [] });
        await run('Dismiss Outlier Modal', 'DISMISS_MODAL', { confirm: true });
    } finally {
        await context.close();
    }

    return { persona, bugs: allBugs, stats: { day2LatRec: dailyRecords[0]?.endOfDay?.user1RM?.lateral_raise ?? null }, telemetry: { dailyRecords } };
}

// ============================================================================
// AGENT 4: "Hybrid Endurance & Peaking Athlete" (14 Days)
// - Logs runs, bike, swim, and lifting across 2 full calendar weeks
// - Triggers 7-day trailing mileage Tempo prompt, historical edits, and Taper
// ============================================================================
async function runAgent4HybridEnduranceAthlete(browser, appUrl) {
    const persona = 'Agent-4 (Hybrid Endurance Athlete • 28 Days)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    const dailyRecords = [];

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        await run('Complete Onboarding (Hybrid)', 'COMPLETE_ONBOARDING', {
            name: 'ElenaHybrid',
            lifts: { squat: 115, bench: 75, deadlift: 145 },
            runData: { fiveKTime: 20.5, weeklyVol: 20 },
            goalDist: 30,
            bodyweight: 64,
            age: 28,
            sex: 'F',
            priorities: ['Endurance', 'Strength'],
            grantSocialConsent: false
        });
        await run('Dismiss Readiness', 'DISMISS_MODAL', {});

        const sports = ['run', 'cycle', 'swim', 'run', 'row', 'hike', 'run'];
        for (let day = 1; day <= 28; day++) {
            const sport = sports[(day - 1) % sports.length];
            await run(`Day ${day}: Finish ${sport} Session`, 'FINISH_RUN', {
                exercise: sport === 'cycle' ? 'Cycling' : sport === 'swim' ? 'Swimming' : 'Running',
                sportType: sport,
                distance: sport === 'swim' ? 1.5 : 7 + (day % 5),
                duration: 35 + (day % 4) * 5,
                rpe: 7,
                elevationGain: 55
            });
            await run(`Day ${day}: Dismiss Run Summary`, 'DISMISS_MODAL', {});

            const { snapshot: daySnap } = await run(`Day ${day}: Inspect Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const strengthCard = (daySnap.exerciseCards || []).find(c => c.type === 'strength');
            const cardTraces = [];
            if (strengthCard) {
                const preTrace = captureCardPreTelemetry(strengthCard);
                const sug = Number(strengthCard.sets?.[0]?.suggestion || 70);
                const updates = strengthCard.sets.map((s, idx) => ({
                    setIndex: idx,
                    weight: Number(s.suggestion || sug),
                    reps: Number(s.suggestedReps || s.reps || 6),
                    rpe: Number(s.suggestedRPE || s.rpe || 8)
                }));
                const { actResult: committedCard } = await run(`Day ${day}: Log ${strengthCard.liftName}`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: strengthCard.draftKey,
                    expand: true,
                    setUpdates: updates,
                    commit: true,
                    directCommit: true
                });
                cardTraces.push(attachCommittedSetTelemetry(preTrace, committedCard, updates));
            }

            const { snapshot: afterAdv } = await run(`Day ${day}: Advance Day`, 'ADVANCE_DAY', {
                earnedXP: 320,
                simulateCalendarDay: true
            });
            if (afterAdv.modals?.tempoPrompt) {
                await run(`Day ${day}: Dismiss Tempo Prompt`, 'ACCEPT_TEMPO_PROMPT', {});
            }
            await run(`Day ${day}: Dismiss Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                dayLabel: `Day ${day}`,
                mode: `hybrid_${sport}`,
                dayName: daySnap.activeDay?.dayName || `Day ${day}`,
                cards: cardTraces,
                endOfDay: captureSnapshotState(afterAdv)
            });
        }

        // Navigate back 3 days into history, verify historical session, and return
        await run('Navigate Back (-3 Days)', 'NAVIGATE_DAY', { delta: -3 });
        await run('Navigate Forward (+3 Days)', 'NAVIGATE_DAY', { delta: 3 });

        // Test Analytics & History views with 14 days of multi-sport + strength data
        await run('View Analytics', 'NAVIGATE', { view: 'analytics' });
        await run('View History', 'NAVIGATE', { view: 'history' });
        await run('View Library', 'NAVIGATE', { view: 'library' });

        // Activate Peaking Taper 7 days out
        const peakDate = new Date(Date.now() + 7 * 86400 * 1000).toISOString().split('T')[0];
        await run('Regenerate Program with Peak Taper', 'REGENERATE_PROGRAM', {
            peakDate,
            peakType: 'hybrid',
            allowUltra: true,
            goalDist: 42.2
        });
        await run('Confirm Regenerate Modal', 'DISMISS_MODAL', { confirm: true });
        const { snapshot: finalSnap } = await run('Return to Dashboard', 'NAVIGATE', { view: 'dashboard' });
        return {
            persona,
            bugs: allBugs,
            stats: {
                daysCompleted: 28,
                xp: finalSnap.userStats?.xp,
                level: finalSnap.userStats?.level,
                powerScore: finalSnap.userStats?.powerScore,
                friendsCount: finalSnap.community?.friendsCount
            },
            telemetry: { dailyRecords }
        };
    } finally {
        await context.close();
    }
}

// ============================================================================
// AGENT 5: "Social & Community Arena Competitor" (21 Days)
// - Grants Social Consent, seeds rival/friend roster & inbound requests
// - Logs 10 days of workouts via ExerciseCard.handleSave() (triggering
//   ScoreFlightPortal -> RivalCard & RaidBoss damage)
// - Tests every CommunityView tab, modal, Leaderboard, Evolution/Achievement
//   tree, MonthlyRecap, Tier Lifter discovery, and Dev Labs!
// ============================================================================
async function runAgent5SocialCommunityCompetitor(browser, appUrl) {
    const persona = 'Agent-5 (Social & Community Competitor • 21 Days)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    const dailyRecords = [];

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        await run('Complete Onboarding (Social Enabled)', 'COMPLETE_ONBOARDING', {
            name: 'TitanSocial',
            lifts: { squat: 175, bench: 130, deadlift: 215 },
            bodyweight: 86,
            age: 27,
            sex: 'M',
            priorities: ['Strength', 'Hypertrophy'],
            grantSocialConsent: true
        });
        await run('Dismiss Readiness', 'DISMISS_MODAL', {});

        // Seed rich social roster (Marcus Titan, Elena Ranger, Viktor Iron + inbound friend request + jury count)
        await run('Seed Social Roster & Rivals', 'SEED_SOCIAL_ROSTER', {});

        // Train across 21 days using ExerciseCard.handleSave() (commit: true, directCommit: false)
        // so ScoreFlightPortal & RivalCard score impact animations run live on the Dashboard!
        for (let day = 1; day <= 21; day++) {
            const { snapshot: daySnap } = await run(`Day ${day}: Inspect Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const cards = (daySnap.exerciseCards || []).filter(c => c.type === 'strength');
            const cardTraces = [];

            for (const card of cards.slice(0, 2)) {
                const preTrace = captureCardPreTelemetry(card);
                const sug = Number(card.sets?.[0]?.suggestion || 85);
                const explicitUpdates = card.sets.map((s, idx) => ({
                    setIndex: idx,
                    weight: Number(s.suggestion || sug),
                    reps: Number(s.suggestedReps || s.reps || 8),
                    rpe: 8.5
                }));
                const { actResult: committedAct } = await run(`Day ${day}: Expand & Log ${card.liftName} with Score Flight`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: card.draftKey,
                    expand: true,
                    setUpdates: explicitUpdates,
                    commit: true,
                    directCommit: false // Triggers real handleSave() + ScoreFlightPortal!
                });
                cardTraces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
            }

            await run(`Day ${day}: Advance Day`, 'ADVANCE_DAY', { earnedXP: 310, simulateCalendarDay: true });
            const { snapshot: postDaySnap } = await run(`Day ${day}: Dismiss Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                dayLabel: `Day ${day}`,
                mode: 'live',
                dayName: daySnap.activeDay?.name || `Day ${daySnap.currentDay}`,
                cards: cardTraces,
                endOfDay: captureSnapshotState(postDaySnap)
            });
        }

        // Navigate to CommunityView and exercise every tab and interactive panel!
        await run('Navigate to Community View', 'NAVIGATE', { view: 'community' });

        // 1. Toggle Prestige Gallery (EvolutionTree), Skill Tree (AchievementTree), and MonthlyRecap
        await run('Open Prestige Gallery (EvolutionTree)', 'COMMUNITY_ACTION', { subAction: 'TOGGLE_EVOLUTION', open: true });
        await run('Open Skill Tree (AchievementTree)', 'COMMUNITY_ACTION', { subAction: 'TOGGLE_ACHIEVEMENTS', open: true });
        await run('Open Monthly Recap', 'COMMUNITY_ACTION', { subAction: 'TOGGLE_RECAP', open: true });
        await run('Close Monthly Recap', 'COMMUNITY_ACTION', { subAction: 'TOGGLE_RECAP', open: false });
        await run('Close Prestige Gallery & Skill Tree', 'COMMUNITY_ACTION', { subAction: 'TOGGLE_EVOLUTION', open: false });
        await run('Close Skill Tree', 'COMMUNITY_ACTION', { subAction: 'TOGGLE_ACHIEVEMENTS', open: false });

        // 2. Test Rivalry Tab (RivalCard)
        await run('Community Tab: Rivalry', 'COMMUNITY_ACTION', { subAction: 'SET_TAB', tab: 'rivalry' });

        // 3. Test Games & Raids Tab (RaidBoss, UndefeatedList, ClassMasteryGame)
        await run('Community Tab: Games & Raids', 'COMMUNITY_ACTION', { subAction: 'SET_TAB', tab: 'games' });

        // 4. Test Leaderboards Tab (The Equalizer, Volume Engine, Road Warrior, Wall of Shame)
        await run('Community Tab: Leaderboards', 'COMMUNITY_ACTION', { subAction: 'SET_TAB', tab: 'leaderboards' });

        // 5. Test Friends & Identity Tab + Global League Discovery (Simulated Lifters) + Non-Friend Privacy Check
        await run('Community Tab: Friends & Identity', 'COMMUNITY_ACTION', { subAction: 'SET_TAB', tab: 'friends' });
        await run('Seed Non-Friend in Suggested Lifters', 'COMMUNITY_ACTION', {
            subAction: 'SEED_RECOMMENDED_PROFILES',
            profiles: [
                {
                    pubkey: 'e'.repeat(64),
                    name: 'LeakedFullName NonFriend',
                    tierName: 'Bronze',
                    stats: { leagueTier: 'Bronze', rankName: 'Titan', level: 6 }
                }
            ]
        });
        const leakedInSuggested = await page.evaluate(() => {
            const text = document.body?.innerText || '';
            return {
                hasLeakedName: text.includes('LeakedFullName NonFriend'),
                hasAnonymousLabel: text.includes('Anonymous Lifter')
            };
        });
        if (leakedInSuggested.hasLeakedName || !leakedInSuggested.hasAnonymousLabel) {
            allBugs.push({
                persona,
                step: 'Social -> Friends -> Suggested Lifters Privacy Check',
                action: 'COMMUNITY_ACTION',
                type: 'NON_FRIEND_FULL_NAME_LEAKED',
                severity: 'CRITICAL',
                message: `Non-friend full name leaked in Suggested Lifters (hasLeakedName=${leakedInSuggested.hasLeakedName}, hasAnonymousLabel=${leakedInSuggested.hasAnonymousLabel})`
            });
        }
        await run('Load Bronze League Lifters', 'COMMUNITY_ACTION', { subAction: 'LOAD_TIER_LIFTERS', tier: 'Bronze' });
        await run('Load All Leagues Lifters', 'COMMUNITY_ACTION', { subAction: 'LOAD_TIER_LIFTERS', tier: 'all' });
        await run('Add Discovered Tier Friend', 'COMMUNITY_ACTION', { subAction: 'ADD_TIER_FRIEND', index: 0 });
        await run('Remove a Friend from Roster', 'COMMUNITY_ACTION', { subAction: 'REMOVE_FRIEND' });
        await run('Confirm Remove Friend Modal', 'COMMUNITY_ACTION', { subAction: 'CONFIRM_COMMUNITY_MODAL' });

        // 6. Test Gym Clan Tab (GymSelector)
        await run('Community Tab: Gym Clan', 'COMMUNITY_ACTION', { subAction: 'SET_TAB', tab: 'gym' });

        // 7. Test Community Exercise Jury Tab (CommunityJuryPanel)
        await run('Community Tab: Exercise Jury', 'COMMUNITY_ACTION', { subAction: 'SET_TAB', tab: 'jury' });

        // 8. Test Dev Labs (ScoreFlightSkeleton, AvatarStudioLab)
        await run('Open Score Flight Lab', 'COMMUNITY_ACTION', { subAction: 'OPEN_DEV_LAB', lab: 'score', open: true });
        await run('Close Score Flight Lab', 'COMMUNITY_ACTION', { subAction: 'OPEN_DEV_LAB', lab: 'score', open: false });
        await run('Open Avatar Studio Lab', 'COMMUNITY_ACTION', { subAction: 'OPEN_DEV_LAB', lab: 'avatar', open: true });
        await run('Close Avatar Studio Lab', 'COMMUNITY_ACTION', { subAction: 'OPEN_DEV_LAB', lab: 'avatar', open: false });

        const { snapshot: finalSnap } = await run('Return to Dashboard', 'NAVIGATE', { view: 'dashboard' });
        return {
            persona,
            bugs: allBugs,
            stats: {
                daysCompleted: 21,
                xp: finalSnap.userStats?.xp,
                level: finalSnap.userStats?.level,
                powerScore: finalSnap.userStats?.powerScore,
                friendsCount: finalSnap.community?.friendsCount
            },
            telemetry: { dailyRecords }
        };
    } finally {
        await context.close();
    }
}

// ============================================================================
// AGENT 6: "Program Architect & Account Lifecycle Fuzzer" (21 Days)
// - Tests program day moves, renames, rest-day insertions, day duplication,
//   skip days, auto-advance checks, settings toggles, and backup import/export
// ============================================================================
async function runAgent6ProgramArchitect(browser, appUrl) {
    const persona = 'Agent-6 (Program Architect & Lifecycle • 21 Days)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    const dailyRecords = [];

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        await run('Complete Onboarding', 'COMPLETE_ONBOARDING', {
            name: 'ArchitectLifter',
            lifts: { squat: 100, bench: 70, deadlift: 130 },
            bodyweight: 70,
            age: 22,
            sex: 'F',
            priorities: ['Hypertrophy'],
            grantSocialConsent: false
        });
        await run('Dismiss Readiness', 'DISMISS_MODAL', {});

        // Customize program structure
        await run('Navigate to Program Editor', 'NAVIGATE', { view: 'program' });
        await run('Move Day 1 -> 3', 'MOVE_DAY', { fromIndex: 1, toIndex: 3 });
        await run('Rename Day', 'RENAME_DAY', { newName: 'Architect Upper Hypertrophy' });
        await run('Insert Program Day Copy', 'INSERT_PROGRAM_DAY', { sourceDayKey: 2 });
        await run('Return to Dashboard', 'NAVIGATE', { view: 'dashboard' });

        for (let day = 1; day <= 21; day++) {
            if (day === 4 || day === 14) {
                await run(`Day ${day}: Insert Rest Day`, 'INSERT_REST_DAY', {});
                const { snapshot: restSnap } = await run(`Day ${day}: Advance Rest Day`, 'ADVANCE_DAY', { earnedXP: 150, simulateCalendarDay: true });
                dailyRecords.push({
                    day,
                    dayLabel: `Day ${day}`,
                    mode: 'rest',
                    dayName: 'Inserted Rest Day',
                    cards: [],
                    endOfDay: captureSnapshotState(restSnap)
                });
                continue;
            }
            if (day === 7 || day === 17) {
                const { snapshot: skipSnap } = await run(`Day ${day}: Skip Day`, 'SKIP_DAY', { simulateCalendarDay: true });
                dailyRecords.push({
                    day,
                    dayLabel: `Day ${day}`,
                    mode: 'skip',
                    dayName: 'Skipped Day',
                    cards: [],
                    endOfDay: captureSnapshotState(skipSnap)
                });
                continue;
            }

            const { snapshot: daySnap } = await run(`Day ${day}: Inspect Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const cards = daySnap.exerciseCards || [];
            const cardTraces = [];
            for (const card of cards.slice(0, 2)) {
                const preTrace = captureCardPreTelemetry(card);
                const explicitUpdates = (card.sets || []).map((s, idx) => ({
                    setIndex: idx,
                    weight: Number(s.suggestion || 50),
                    reps: Number(s.suggestedReps || s.reps || 10),
                    rpe: 8
                }));
                const { actResult: committedAct } = await run(`Day ${day}: Log ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: card.draftKey,
                    expand: true,
                    setUpdates: explicitUpdates,
                    commit: true,
                    directCommit: true
                });
                cardTraces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
            }

            await run(`Day ${day}: Trigger Auto-Advance Check`, 'TRIGGER_AUTO_ADVANCE', {});
            await run(`Day ${day}: Advance Day`, 'ADVANCE_DAY', { earnedXP: 240, simulateCalendarDay: true });
            const { snapshot: postDaySnap } = await run(`Day ${day}: Dismiss Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                dayLabel: `Day ${day}`,
                mode: 'live',
                dayName: daySnap.activeDay?.name || `Day ${daySnap.currentDay}`,
                cards: cardTraces,
                endOfDay: captureSnapshotState(postDaySnap)
            });
        }

        // Fuzz backup import validation and settings toggles
        await run('Import Malformed Backup JSON', 'IMPORT_BACKUP_JSON', { json: '{broken_json' });
        await run('Dismiss Malformed Backup Modal', 'DISMISS_MODAL', { confirm: true });

        await run('Toggle Fatigue & Suggestions Off', 'TOGGLE_SETTINGS', {
            fatigueEnabled: false,
            weightSuggestionsEnabled: false,
            disableDailyCheckin: true
        });
        await run('Inspect Cards with Suggestions Disabled', 'INSPECT_EXERCISE_CARDS', {});
        const { snapshot: finalSnap } = await run('Toggle Fatigue & Suggestions Back On', 'TOGGLE_SETTINGS', {
            fatigueEnabled: true,
            weightSuggestionsEnabled: true
        });
        return {
            persona,
            bugs: allBugs,
            stats: {
                daysCompleted: 21,
                xp: finalSnap.userStats?.xp,
                level: finalSnap.userStats?.level,
                powerScore: finalSnap.userStats?.powerScore
            },
            telemetry: { dailyRecords }
        };
    } finally {
        await context.close();
    }
}

// ============================================================================
// AGENT 7: "Forgetful Gym Goer" (21 Days • Retroactive & Past-Edit Stress-Tester)
// - Tests unsaved drafts + calendar drift + BACKDATE_CURRENT_SESSION
// - Tests pulling a future program day forward via SWAP_PROGRAM_DAY
// - Tests missing a day -> INSERT_PAST_WORKOUT onto yesterday -> adding exercise
//   -> REORDER_EXERCISE up in workout sequence -> synchronous handleSave()
// - Tests auto-advance guard during Historical Edit Mode
// - Tests editing 3-day-old session PR (+7.5kg), reordering logged lifts, and
//   ensuring MHE t-ordering & zero duplicate calibration trace IDs
// - Tests inserting heavy Deadlift 4 days ago + DELETE_LOG rollback check
// - Tests second mid-week past insert 2 days ago + moving inserted lift down/up
// ============================================================================
async function runAgent7ForgetfulGymGoer(browser, appUrl) {
    const persona = 'Agent-7 (Forgetful Gym Goer • 21 Days Retroactive Stress)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    const dailyRecords = [];
    const stressChecks = [];
    let assertionsChecked = 0;
    let passedAssertions = 0;

    const localDateOffsetStr = (daysAgo = 0) => {
        const d = new Date(Date.now() - daysAgo * 86400000);
        const y = d.getFullYear();
        const m = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${y}-${m}-${day}`;
    };

    const recordCheck = (code, passed, detail, metrics = {}) => {
        assertionsChecked++;
        const ok = Boolean(passed);
        if (ok) {
            passedAssertions++;
        } else {
            allBugs.push({
                persona,
                step: code,
                action: 'RETROACTIVE_ASSERTION',
                type: 'RETROACTIVE_INVARIANT_FAILED',
                severity: 'CRITICAL',
                message: `${detail} (${JSON.stringify(metrics)})`
            });
        }
        stressChecks.push({ code, passed: ok, detail, metrics });
    };

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        await run('Complete Onboarding (Forgetful Gym Goer)', 'COMPLETE_ONBOARDING', {
            name: 'ForgetfulGymGoer',
            lifts: { squat: 140, bench: 100, deadlift: 175 },
            bodyweight: 80,
            age: 28,
            sex: 'M',
            priorities: ['Strength', 'Hypertrophy'],
            grantSocialConsent: false
        });
        await run('Dismiss Readiness', 'DISMISS_MODAL', {});

        // ------------------------------------------------------------------
        // DAY 1: Normal Live Baseline Session
        // ------------------------------------------------------------------
        const { snapshot: day1Snap } = await run('Day 1: Inspect Cards', 'INSPECT_EXERCISE_CARDS', {});
        const day1Traces = [];
        for (const card of (day1Snap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
            const preTrace = captureCardPreTelemetry(card);
            const explicitUpdates = (card.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.suggestion || 60),
                reps: Number(s.suggestedReps || s.reps || 8),
                rpe: 8
            }));
            const { actResult: committedAct } = await run(`Day 1: Log ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: card.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: true
            });
            day1Traces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }
        await run('Day 1: Advance Day', 'ADVANCE_DAY', { earnedXP: 260, simulateCalendarDay: true });
        const { snapshot: postDay1Snap } = await run('Day 1: Dismiss Modals', 'DISMISS_MODAL', { confirm: true });
        dailyRecords.push({
            day: 1,
            dayLabel: 'Day 1',
            mode: 'live',
            dayName: day1Snap.activeDay?.name || `Day ${day1Snap.currentDay}`,
            cards: day1Traces,
            endOfDay: captureSnapshotState(postDay1Snap)
        });

        // ------------------------------------------------------------------
        // DAY 2 -> DAY 3: Unsaved Draft -> Calendar Drift -> BACKDATE_CURRENT_SESSION
        // ------------------------------------------------------------------
        const { snapshot: day2Snap } = await run('Day 2: Inspect Cards', 'INSPECT_EXERCISE_CARDS', {});
        const day2Traces = [];
        const day2DraftUpdates = [];
        for (const card of (day2Snap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
            const preTrace = captureCardPreTelemetry(card);
            const inc = Number(card.increment || 2.5);
            const explicitUpdates = (card.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.suggestion || 60) + (idx === 0 ? inc : 0),
                reps: Number(s.suggestedReps || s.reps || 8),
                rpe: 8.5
            }));
            const { actResult: draftAct } = await run(`Day 2: Draft Only (No Save) ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: card.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: false
            });
            day2DraftUpdates.push({ preTrace, draftAct, explicitUpdates });
            day2Traces.push(attachCommittedSetTelemetry(preTrace, draftAct, explicitUpdates));
        }

        // User closes app overnight without saving Day 2
        await run('Day 2->3: Shift Calendar 1 Day Overnight', 'SHIFT_SIMULATED_CALENDAR', { days: 1, decayFatigue: true });
        const yesterdayForDay2 = localDateOffsetStr(1);
        const { snapshot: afterBackdateSnap } = await run(
            'Day 3 Morning: Backdate Unsaved Day 2 to Yesterday',
            'BACKDATE_CURRENT_SESSION',
            { targetDateStr: yesterdayForDay2 }
        );
        const backdatedLogsOnYest = (afterBackdateSnap.logs || []).filter(l => l.dateStr === yesterdayForDay2 && l.type !== 'skip' && l.type !== 'rest');
        recordCheck(
            'BACKDATE_CURRENT_SESSION_REPLAY',
            afterBackdateSnap.trueDay === 3 &&
                afterBackdateSnap.editingDateStr === null &&
                backdatedLogsOnYest.length >= 1 &&
                ((afterBackdateSnap.fatiguePools?.cnsAcute ?? 1) < 1 ||
                    Math.min(...Object.values(afterBackdateSnap.fatiguePools?.structural || { a: 1 }).map(Number)) < 1),
            'Backdating unsaved Day 2 stamps yesterday logs, advances trueDay cleanly to 3, and depletes biological fatigue pools',
            {
                trueDay: afterBackdateSnap.trueDay,
                backdatedLogsCount: backdatedLogsOnYest.length,
                cnsAcute: afterBackdateSnap.fatiguePools?.cnsAcute
            }
        );
        dailyRecords.push({
            day: 2,
            dayLabel: 'Day 2 (Backdated)',
            mode: 'backdated',
            targetDate: yesterdayForDay2,
            dayName: day2Snap.activeDay?.name || `Day ${day2Snap.currentDay}`,
            cards: day2Traces,
            endOfDay: captureSnapshotState(afterBackdateSnap)
        });

        // ------------------------------------------------------------------
        // DAY 3: Pull Future Program Day Forward via SWAP_PROGRAM_DAY + Train Live
        // ------------------------------------------------------------------
        const swapDayA = afterBackdateSnap.currentDay;
        const { snapshot: day3Snap } = await run('Day 3: Swap With Program Day 5', 'SWAP_PROGRAM_DAY', {
            dayA: swapDayA,
            dayBKey: '5'
        });
        const swapOverrideKey = `s${swapDayA}`;
        recordCheck(
            'SWAP_PROGRAM_DAY_APPLIED',
            Boolean(day3Snap.programOverrides?.[swapOverrideKey] || day3Snap.programOverrides?.[swapDayA]) && (day3Snap.exerciseCards || []).length > 0,
            'SWAP_PROGRAM_DAY applies template override cleanly to current day and preserves valid ExerciseCards',
            {
                swapDayA,
                swapOverrideKey,
                overrideName: (day3Snap.programOverrides?.[swapOverrideKey] || day3Snap.programOverrides?.[swapDayA])?.name,
                cards: (day3Snap.exerciseCards || []).length
            }
        );
        const day3Traces = [];
        for (const card of (day3Snap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
            const preTrace = captureCardPreTelemetry(card);
            const explicitUpdates = (card.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.suggestion || 60),
                reps: Number(s.suggestedReps || s.reps || 8),
                rpe: 8
            }));
            const { actResult: committedAct } = await run(`Day 3: Log Swapped ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: card.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: true
            });
            day3Traces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }
        await run('Day 3: Advance Day', 'ADVANCE_DAY', { earnedXP: 280, simulateCalendarDay: true });
        const { snapshot: postDay3Snap } = await run('Day 3: Dismiss Modals', 'DISMISS_MODAL', { confirm: true });
        dailyRecords.push({
            day: 3,
            dayLabel: 'Day 3 (Swapped D5)',
            mode: 'live_swapped',
            dayName: day3Snap.activeDay?.name || `Day ${day3Snap.currentDay}`,
            cards: day3Traces,
            endOfDay: captureSnapshotState(postDay3Snap)
        });

        // ------------------------------------------------------------------
        // DAY 4 -> DAY 5: Missed Day Completely -> INSERT_PAST_WORKOUT -> Add & Move Up
        // ------------------------------------------------------------------
        const { snapshot: afterDay4MissSnap } = await run('Day 4: Missed Workout Completely (Calendar +1d)', 'SHIFT_SIMULATED_CALENDAR', {
            days: 1,
            decayFatigue: true
        });
        dailyRecords.push({
            day: 4,
            dayLabel: 'Day 4 (Missed)',
            mode: 'missed_forgotten',
            dayName: 'Missed Session',
            cards: [],
            endOfDay: captureSnapshotState(afterDay4MissSnap)
        });

        // Day 5 morning: realize Day 4 was missed -> Insert Day 2 template onto yesterday
        const { snapshot: preInsertTodaySnap } = await run('Day 5: Snapshot Before Past-Insert', 'INSPECT_EXERCISE_CARDS', {});
        const preInsertTrueDay = preInsertTodaySnap.trueDay;
        const preInsertObsCount = preInsertTodaySnap.biologicalParams?.observationBufferCount ?? 0;
        const missedYesterdayStr = localDateOffsetStr(1);

        await run('Day 5: Insert Past Workout Onto Yesterday', 'INSERT_PAST_WORKOUT', {
            dateStr: missedYesterdayStr,
            templateDayKey: '2'
        });
        const { snapshot: pastDay4InspectSnap } = await run('Day 4 Past-Insert: Inspect Initial Cards', 'INSPECT_EXERCISE_CARDS', {});
        recordCheck(
            'PAST_INSERT_SUGGESTIONS_ACTIVE',
            pastDay4InspectSnap.editingDateStr === missedYesterdayStr &&
                (pastDay4InspectSnap.exerciseCards || []).some(c => c.type === 'strength' && c.isPastDay && Number(c.sets?.[0]?.suggestion || 0) > 0),
            'Inserted past-day workout enters edit mode for yesterday with strength suggestions enabled',
            {
                editingDateStr: pastDay4InspectSnap.editingDateStr,
                pastCards: (pastDay4InspectSnap.exerciseCards || []).map(c => ({
                    name: c.liftName,
                    isPastDay: c.isPastDay,
                    sug0: c.sets?.[0]?.suggestion
                }))
            }
        );

        // Insert a new accessory exercise and move it UP in sequence
        await run('Day 4 Past-Insert: Add Leg Extension', 'SAVE_NEW_EXERCISE', {
            name: 'Leg Extension',
            config: { type: 'strength', increment: 2.5 },
            isSession: true
        });
        const { snapshot: pastAfterAddSnap } = await run('Day 4 Past-Insert: Locate Added Exercise', 'INSPECT_EXERCISE_CARDS', {});
        const insertedIdx = (pastAfterAddSnap.exerciseCards || []).findIndex(c => /Leg Extension/i.test(c.liftName || ''));
        recordCheck(
            'PAST_INSERT_ADD_EXERCISE',
            insertedIdx >= 0,
            'Newly inserted exercise appears in Historical Edit session card list',
            { insertedIdx, totalCards: (pastAfterAddSnap.exerciseCards || []).length }
        );

        let afterMoveSnap = pastAfterAddSnap;
        if (insertedIdx > 0) {
            const targetUpIdx = insertedIdx > 1 ? 1 : 0;
            await run('Day 4 Past-Insert: Move Leg Extension Up', 'REORDER_EXERCISE', {
                fromIndex: insertedIdx,
                toIndex: targetUpIdx,
                isSession: true
            });
            const { snapshot: reorderedSnap } = await run('Day 4 Past-Insert: Verify Reordered Cards', 'INSPECT_EXERCISE_CARDS', {});
            afterMoveSnap = reorderedSnap;
            recordCheck(
                'PAST_INSERT_REORDER_UP',
                /Leg Extension/i.test(reorderedSnap.exerciseCards?.[targetUpIdx]?.liftName || ''),
                'Inserted exercise moves UP cleanly to target index in Historical Edit mode',
                {
                    fromIndex: insertedIdx,
                    toIndex: targetUpIdx,
                    cardAtTarget: reorderedSnap.exerciseCards?.[targetUpIdx]?.liftName
                }
            );
        }

        // Commit cards via synchronous past-mode ExerciseCard.handleSave() (directCommit: false)
        const pastCardTraces = [];
        const pastStrengthCards = (afterMoveSnap.exerciseCards || []).filter(c => c.type === 'strength');
        const pickedPastCards = [
            ...pastStrengthCards.slice(0, 2),
            ...pastStrengthCards.filter(c => /Leg Extension/i.test(c.liftName || ''))
        ].filter((c, i, arr) => arr.findIndex(x => x.draftKey === c.draftKey) === i);

        for (const card of pickedPastCards) {
            const preTrace = captureCardPreTelemetry(card);
            const explicitUpdates = (card.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.suggestion || 50) + (idx === 0 ? Number(card.increment || 2.5) : 0),
                reps: Number(s.suggestedReps || s.reps || 8),
                rpe: 8.5
            }));
            const { actResult: committedAct } = await run(`Day 4 Past-Insert: Synchronous handleSave() ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: card.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: false
            });
            pastCardTraces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }

        const { snapshot: savedHistSnap } = await run('Day 4 Past-Insert: Save Historical Session', 'SAVE_HISTORICAL_SESSION', {
            dateStr: missedYesterdayStr
        });
        const afterPastSaveSnap = savedHistSnap.editingDateStr !== null
            ? (await run('Day 4 Past-Insert: Return to Today', 'RETURN_TO_TODAY', {})).snapshot
            : savedHistSnap;

        const postInsertObsCount = afterPastSaveSnap.biologicalParams?.observationBufferCount ?? 0;
        const postInsertMinStruct = Math.min(...Object.values(afterPastSaveSnap.fatiguePools?.structural || { a: 1 }).map(Number));
        recordCheck(
            'PAST_INSERT_REPLAY_AND_TRUE_DAY',
            afterPastSaveSnap.trueDay === preInsertTrueDay &&
                afterPastSaveSnap.editingDateStr === null &&
                (afterPastSaveSnap.logs || []).some(l => l.dateStr === missedYesterdayStr && /Leg Extension/i.test(l.exercise || '')) &&
                postInsertMinStruct < 1 &&
                postInsertObsCount >= preInsertObsCount,
            'Past-inserted workout persists on yesterday, keeps trueDay intact, and updates fatigue pools & biological calibration buffer',
            {
                preInsertTrueDay,
                postTrueDay: afterPastSaveSnap.trueDay,
                postInsertMinStruct,
                preInsertObsCount,
                postInsertObsCount
            }
        );
        dailyRecords.push({
            day: 4.5,
            dayLabel: 'Day 4 (Retro Insert)',
            mode: 'past_inserted',
            targetDate: missedYesterdayStr,
            dayName: afterMoveSnap.activeDay?.name || 'Past-Inserted Template D1',
            cards: pastCardTraces,
            endOfDay: captureSnapshotState(afterPastSaveSnap)
        });

        // Day 5 Live session on refreshed suggestions
        const { snapshot: day5Snap } = await run('Day 5: Inspect Live Cards Post Past-Insert', 'INSPECT_EXERCISE_CARDS', {});
        const day5Traces = [];
        for (const card of (day5Snap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
            const preTrace = captureCardPreTelemetry(card);
            const explicitUpdates = (card.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.suggestion || 60),
                reps: Number(s.suggestedReps || s.reps || 8),
                rpe: 8
            }));
            const { actResult: committedAct } = await run(`Day 5: Log Live ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: card.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: true
            });
            day5Traces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }
        await run('Day 5: Advance Day', 'ADVANCE_DAY', { earnedXP: 270, simulateCalendarDay: true });
        const { snapshot: postDay5Snap } = await run('Day 5: Dismiss Modals', 'DISMISS_MODAL', { confirm: true });
        dailyRecords.push({
            day: 5,
            dayLabel: 'Day 5 (Post Insert)',
            mode: 'live_post_past_insert',
            dayName: day5Snap.activeDay?.name || `Day ${day5Snap.currentDay}`,
            cards: day5Traces,
            endOfDay: captureSnapshotState(postDay5Snap)
        });

        // ------------------------------------------------------------------
        // DAY 6: Open 3-Day-Old Session -> Auto-Advance Guard -> Reorder -> +7.5kg PR Edit
        // ------------------------------------------------------------------
        const threeDaysAgoStr = localDateOffsetStr(3);
        const { snapshot: preEditSnap } = await run('Day 6: Pre-Edit Snapshot', 'INSPECT_EXERCISE_CARDS', {});
        const { snapshot: open3dSnap } = await run('Day 6: Open 3-Day-Old Logged Session', 'OPEN_HISTORICAL_EDIT', {
            dateStr: threeDaysAgoStr
        });
        const { snapshot: guardSnap } = await run('Day 6: Trigger Auto-Advance During Historical Edit', 'TRIGGER_AUTO_ADVANCE', {});
        recordCheck(
            'HISTORICAL_EDIT_AUTO_ADVANCE_GUARD',
            guardSnap.trueDay === preEditSnap.trueDay && guardSnap.editingDateStr === threeDaysAgoStr,
            'TRIGGER_AUTO_ADVANCE is blocked cleanly while Historical Edit Mode is active',
            { trueDayBefore: preEditSnap.trueDay, trueDayAfter: guardSnap.trueDay, editingDateStr: guardSnap.editingDateStr }
        );

        let workingEditSnap = open3dSnap;
        const initial3dCards = open3dSnap.exerciseCards || [];
        if (initial3dCards.length >= 2) {
            const c0 = initial3dCards[0].liftName;
            const c1 = initial3dCards[1].liftName;
            await run('Day 6: Reorder Logged Past Exercises (0 -> 1)', 'REORDER_EXERCISE', {
                fromIndex: 0,
                toIndex: 1,
                isSession: true
            });
            const { snapshot: swapped3dSnap } = await run('Day 6: Inspect Reordered Past Session', 'INSPECT_EXERCISE_CARDS', {});
            workingEditSnap = swapped3dSnap;
            recordCheck(
                'PAST_EDIT_REORDER_SWAPPED',
                swapped3dSnap.exerciseCards?.[0]?.liftName === c1 && swapped3dSnap.exerciseCards?.[1]?.liftName === c0,
                'Reordering exercises inside an existing logged historical session swaps positions cleanly',
                { before: [c0, c1], after: [swapped3dSnap.exerciseCards?.[0]?.liftName, swapped3dSnap.exerciseCards?.[1]?.liftName] }
            );
        }

        const editTraces = [];
        const editTargetCard = (workingEditSnap.exerciseCards || []).find(c => c.type === 'strength');
        if (editTargetCard) {
            const preTrace = captureCardPreTelemetry(editTargetCard);
            const explicitUpdates = (editTargetCard.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.weight || s.suggestion || 70) + 7.5,
                reps: Number(s.reps || s.suggestedReps || 8),
                rpe: 9
            }));
            const { actResult: committedAct } = await run(`Day 6: Edit Past PR (+7.5kg) on ${editTargetCard.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: editTargetCard.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: true
            });
            editTraces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }

        const { snapshot: postEditRawSnap } = await run('Day 6: Save Edited Historical Session', 'SAVE_HISTORICAL_SESSION', {
            dateStr: threeDaysAgoStr
        });
        const postEditSnap = postEditRawSnap.editingDateStr !== null
            ? (await run('Day 6: Return to Today', 'RETURN_TO_TODAY', {})).snapshot
            : postEditRawSnap;

        const editTraceIds = postEditSnap.biologicalParams?.observationTraceIds || [];
        const uniqueEditTraceIds = new Set(editTraceIds).size === editTraceIds.length;
        const mheMonotonic = Object.values(postEditSnap.mheStates || {}).every(st => {
            const obs = Array.isArray(st?.observations) ? st.observations : [];
            return obs.every((o, i) => Number.isFinite(Number(o?.t)) && (i === 0 || Number(o.t) >= Number(obs[i - 1].t)));
        });
        recordCheck(
            'PAST_EDIT_MHE_CHRONO_AND_UNIQUE_TRACES',
            uniqueEditTraceIds && mheMonotonic,
            'Re-saving an edited 3-day-old session preserves chronological MHE observations with zero duplicate calibration traces',
            { traceCount: editTraceIds.length, uniqueTraceCount: new Set(editTraceIds).size, mheMonotonic }
        );
        dailyRecords.push({
            day: 6.1,
            dayLabel: 'Day 3 (Retro Edit +7.5kg)',
            mode: 'past_edited',
            targetDate: threeDaysAgoStr,
            dayName: workingEditSnap.activeDay?.name || 'Historical PR Edit',
            cards: editTraces,
            endOfDay: captureSnapshotState(postEditSnap)
        });

        // Day 6 Live session
        const { snapshot: day6Snap } = await run('Day 6: Inspect Live Cards', 'INSPECT_EXERCISE_CARDS', {});
        const day6Traces = [];
        for (const card of (day6Snap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
            const preTrace = captureCardPreTelemetry(card);
            const explicitUpdates = (card.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.suggestion || 60),
                reps: Number(s.suggestedReps || s.reps || 8),
                rpe: 8
            }));
            const { actResult: committedAct } = await run(`Day 6: Log Live ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: card.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: true
            });
            day6Traces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }
        await run('Day 6: Advance Day', 'ADVANCE_DAY', { earnedXP: 260, simulateCalendarDay: true });
        const { snapshot: postDay6Snap } = await run('Day 6: Dismiss Modals', 'DISMISS_MODAL', { confirm: true });
        dailyRecords.push({
            day: 6.5,
            dayLabel: 'Day 6 (Live)',
            mode: 'live_after_past_edit',
            dayName: day6Snap.activeDay?.name || `Day ${day6Snap.currentDay}`,
            cards: day6Traces,
            endOfDay: captureSnapshotState(postDay6Snap)
        });

        // ------------------------------------------------------------------
        // DAY 7: Past-Insert Heavy Deadlift (220kg x 5 @ 9.5) 4d Ago -> DELETE_LOG Revert
        // ------------------------------------------------------------------
        const preDelDeadlift1RM = Number(postDay6Snap.user1RM?.deadlift || 0);
        const preDelLifetimeDl = Number(postDay6Snap.lifetimeStats?.deadlift?.e1rm || 0);
        const preDelCnsAcute = Number(postDay6Snap.fatiguePools?.cnsAcute ?? 1);
        const preDelAxial = Number(postDay6Snap.fatiguePools?.axial ?? 1);
        const preDelTraceCount = (postDay6Snap.biologicalParams?.observationTraceIds || []).length;
        const fourDaysAgoStr = localDateOffsetStr(4);

        await run('Day 7: Insert Past Workout 4 Days Ago', 'INSERT_PAST_WORKOUT', {
            dateStr: fourDaysAgoStr,
            templateDayKey: '2'
        });
        await run('Day 7: Add Heavy Deadlift to 4-Day-Old Slot', 'SAVE_NEW_EXERCISE', {
            name: 'Deadlift',
            config: { type: 'strength', increment: 2.5 },
            isSession: true
        });
        const { snapshot: dlSlotSnap } = await run('Day 7: Inspect Added Deadlift Card', 'INSPECT_EXERCISE_CARDS', {});
        const dlCard = (dlSlotSnap.exerciseCards || []).find(c => /^Deadlift$/i.test((c.liftName || '').trim()));
        const dlTraces = [];
        if (dlCard) {
            const preTrace = captureCardPreTelemetry(dlCard);
            const explicitUpdates = (dlCard.sets || []).map((_, idx) => ({
                setIndex: idx,
                weight: 220,
                reps: 5,
                rpe: 9.5
            }));
            const { actResult: committedAct } = await run('Day 7: Commit Heavy Deadlift 220kgx5@9.5 (Past)', 'INTERACT_EXERCISE_CARD', {
                draftKey: dlCard.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: false
            });
            dlTraces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }
        const { snapshot: savedDlRawSnap } = await run('Day 7: Save Historical Heavy Deadlift Session', 'SAVE_HISTORICAL_SESSION', {
            dateStr: fourDaysAgoStr
        });
        const afterHeavyDlSnap = savedDlRawSnap.editingDateStr !== null
            ? (await run('Day 7: Return to Today After Heavy DL', 'RETURN_TO_TODAY', {})).snapshot
            : savedDlRawSnap;

        const postHeavyDl1RM = Number(afterHeavyDlSnap.user1RM?.deadlift || 0);
        const postHeavyDlLifetime = Number(afterHeavyDlSnap.lifetimeStats?.deadlift?.e1rm || 0);
        const insertedDlLog = (afterHeavyDlSnap.logs || []).find(
            l => l.dateStr === fourDaysAgoStr && /^Deadlift$/i.test((l.exercise || '').trim())
        );
        recordCheck(
            'RETRO_HEAVY_DL_REPLAY_IMPACT',
            Boolean(insertedDlLog) && postHeavyDl1RM > preDelDeadlift1RM + 20 && postHeavyDlLifetime > preDelLifetimeDl + 20,
            'Inserting heavy 220kg x 5 @ 9.5 Deadlift 4 days ago updates deadlift 1RM and lifetimeStats PR via replay',
            { preDelDeadlift1RM, postHeavyDl1RM, preDelLifetimeDl, postHeavyDlLifetime, logFound: Boolean(insertedDlLog) }
        );
        dailyRecords.push({
            day: 7.1,
            dayLabel: 'Day 7a (Retro DL Insert)',
            mode: 'past_insert_pre_delete',
            targetDate: fourDaysAgoStr,
            dayName: 'Past Deadlift PR Test',
            cards: dlTraces,
            endOfDay: captureSnapshotState(afterHeavyDlSnap)
        });

        // Now DELETE that 4-day-old heavy Deadlift log and verify full revert!
        if (insertedDlLog) {
            await run('Day 7: Delete 4-Day-Old Heavy Deadlift Log', 'DELETE_LOG', {
                timestamp: insertedDlLog.timestamp,
                targetLog: insertedDlLog
            });
            const { snapshot: afterDelSnap } = await run('Day 7: Confirm Delete Log Modal', 'DISMISS_MODAL', { confirm: true });
            const afterDelDl1RM = Number(afterDelSnap.user1RM?.deadlift || 0);
            const afterDelLifetimeDl = Number(afterDelSnap.lifetimeStats?.deadlift?.e1rm || 0);
            const afterDelCnsAcute = Number(afterDelSnap.fatiguePools?.cnsAcute ?? 1);
            const afterDelAxial = Number(afterDelSnap.fatiguePools?.axial ?? 1);
            const afterDelTraceCount = (afterDelSnap.biologicalParams?.observationTraceIds || []).length;
            const dlStillPresent = (afterDelSnap.logs || []).some(
                l => l.dateStr === fourDaysAgoStr && /^Deadlift$/i.test((l.exercise || '').trim())
            );
            recordCheck(
                'DELETE_RETRO_LOG_FULL_REVERT',
                !dlStillPresent &&
                    Math.abs(afterDelDl1RM - preDelDeadlift1RM) <= 0.25 &&
                    Math.abs(afterDelLifetimeDl - preDelLifetimeDl) <= 0.25 &&
                    Math.abs(afterDelCnsAcute - preDelCnsAcute) <= 0.01 &&
                    Math.abs(afterDelAxial - preDelAxial) <= 0.01 &&
                    afterDelTraceCount === preDelTraceCount,
                'Deleting the 4-day-old Deadlift log cleanly reverts deadlift 1RM, lifetimeStats PR, fatigue pools, and calibration trace count',
                {
                    preDelDeadlift1RM,
                    afterDelDl1RM,
                    preDelLifetimeDl,
                    afterDelLifetimeDl,
                    preDelCnsAcute,
                    afterDelCnsAcute,
                    preDelAxial,
                    afterDelAxial,
                    preDelTraceCount,
                    afterDelTraceCount,
                    dlStillPresent
                }
            );
        }

        // Log Day 7 Live
        const { snapshot: day7Snap } = await run('Day 7: Inspect Live Cards', 'INSPECT_EXERCISE_CARDS', {});
        const day7Traces = [];
        for (const card of (day7Snap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
            const preTrace = captureCardPreTelemetry(card);
            const explicitUpdates = (card.sets || []).map((s, idx) => ({
                setIndex: idx,
                weight: Number(s.suggestion || 60),
                reps: Number(s.suggestedReps || s.reps || 8),
                rpe: 8
            }));
            const { actResult: committedAct } = await run(`Day 7: Log Live ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                draftKey: card.draftKey,
                expand: true,
                setUpdates: explicitUpdates,
                commit: true,
                directCommit: true
            });
            day7Traces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
        }
        await run('Day 7: Advance Day', 'ADVANCE_DAY', { earnedXP: 250, simulateCalendarDay: true });
        const { snapshot: postDay7Snap } = await run('Day 7: Dismiss Modals', 'DISMISS_MODAL', { confirm: true });
        dailyRecords.push({
            day: 7.5,
            dayLabel: 'Day 7b (Post-Delete Live)',
            mode: 'live',
            dayName: day7Snap.activeDay?.name || `Day ${day7Snap.currentDay}`,
            cards: day7Traces,
            endOfDay: captureSnapshotState(postDay7Snap)
        });

        // ------------------------------------------------------------------
        // DAYS 8-21: Live Training + Rest + Missed D10 + Past-Inserts D11 & D18
        // ------------------------------------------------------------------
        for (let day = 8; day <= 21; day++) {
            if (day === 9) {
                await run('Day 9: Insert Rest Day', 'INSERT_REST_DAY', {});
                const { snapshot: restSnap } = await run('Day 9: Advance Rest Day', 'ADVANCE_DAY', { earnedXP: 150, simulateCalendarDay: true });
                dailyRecords.push({
                    day,
                    dayLabel: 'Day 9 (Rest)',
                    mode: 'rest',
                    dayName: 'Inserted Rest Day',
                    cards: [],
                    endOfDay: captureSnapshotState(restSnap)
                });
                continue;
            }
            if (day === 10 || day === 16) {
                const { snapshot: missSnap } = await run(`Day ${day}: Missed Day (Calendar +1d)`, 'SHIFT_SIMULATED_CALENDAR', {
                    days: 1,
                    decayFatigue: true
                });
                dailyRecords.push({
                    day,
                    dayLabel: `Day ${day} (Missed)`,
                    mode: 'missed_forgotten',
                    dayName: 'Missed Session',
                    cards: [],
                    endOfDay: captureSnapshotState(missSnap)
                });
                continue;
            }
            if (day === 18) {
                const twoDaysAgo18Str = localDateOffsetStr(2);
                await run('Day 18: Late-Cycle Past-Insert 2 Days Ago', 'INSERT_PAST_WORKOUT', {
                    dateStr: twoDaysAgo18Str,
                    templateDayKey: '3'
                });
                const { snapshot: d18PastSnap } = await run('Day 18 Retro-2d: Inspect Cards', 'INSPECT_EXERCISE_CARDS', {});
                const retro18Traces = [];
                for (const card of (d18PastSnap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
                    const preTrace = captureCardPreTelemetry(card);
                    const explicitUpdates = (card.sets || []).map((s, idx) => ({
                        setIndex: idx,
                        weight: Number(s.suggestion || 60),
                        reps: Number(s.suggestedReps || s.reps || 8),
                        rpe: 8
                    }));
                    const { actResult: committedAct } = await run(`Day 18 Retro-2d: HandleSave ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        expand: true,
                        setUpdates: explicitUpdates,
                        commit: true,
                        directCommit: false
                    });
                    retro18Traces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
                }
                const { snapshot: saved18Raw } = await run('Day 18 Retro-2d: Save Historical Session', 'SAVE_HISTORICAL_SESSION', {
                    dateStr: twoDaysAgo18Str
                });
                const saved18Snap = saved18Raw.editingDateStr !== null
                    ? (await run('Day 18 Retro-2d: Return to Today', 'RETURN_TO_TODAY', {})).snapshot
                    : saved18Raw;
                dailyRecords.push({
                    day: 17.5,
                    dayLabel: 'Day 16b (Retro 2d Ago)',
                    mode: 'past_inserted',
                    targetDate: twoDaysAgo18Str,
                    dayName: d18PastSnap.activeDay?.name || 'Late Retro Insert',
                    cards: retro18Traces,
                    endOfDay: captureSnapshotState(saved18Snap)
                });
            }
            if (day === 11) {
                // Retroactively insert onto 2 days ago (Day 9's Rest -> or 2 days ago slot) and move inserted Cable Fly down & up
                const twoDaysAgoStr = localDateOffsetStr(2);
                await run('Day 11: Past-Insert 2 Days Ago', 'INSERT_PAST_WORKOUT', {
                    dateStr: twoDaysAgoStr,
                    templateDayKey: '2'
                });
                await run('Day 11 Retro-2d: Add Cable Fly', 'SAVE_NEW_EXERCISE', {
                    name: 'Cable Fly',
                    config: { type: 'strength', increment: 2.5 },
                    isSession: true
                });
                const { snapshot: flySnap } = await run('Day 11 Retro-2d: Inspect Added Cable Fly', 'INSPECT_EXERCISE_CARDS', {});
                const flyIdx = (flySnap.exerciseCards || []).findIndex(c => /Cable Fly/i.test(c.liftName || ''));
                let flyWorkingSnap = flySnap;
                if (flyIdx >= 1) {
                    await run('Day 11 Retro-2d: Move Cable Fly Up -> 0', 'REORDER_EXERCISE', {
                        fromIndex: flyIdx,
                        toIndex: 0,
                        isSession: true
                    });
                    await run('Day 11 Retro-2d: Move Cable Fly Down -> 1', 'REORDER_EXERCISE', {
                        fromIndex: 0,
                        toIndex: 1,
                        isSession: true
                    });
                    await run('Day 11 Retro-2d: Move Cable Fly Back Up -> 0', 'REORDER_EXERCISE', {
                        fromIndex: 1,
                        toIndex: 0,
                        isSession: true
                    });
                    const { snapshot: flyReorderedSnap } = await run('Day 11 Retro-2d: Verify Up/Down/Up Order', 'INSPECT_EXERCISE_CARDS', {});
                    flyWorkingSnap = flyReorderedSnap;
                    recordCheck(
                        'MIDWEEK_PAST_INSERT_DOWN_AND_UP_REORDER',
                        /Cable Fly/i.test(flyReorderedSnap.exerciseCards?.[0]?.liftName || ''),
                        'Mid-week past-insert supports moving inserted exercise up, down, and back up cleanly',
                        { card0: flyReorderedSnap.exerciseCards?.[0]?.liftName }
                    );
                }
                const retro2dTraces = [];
                for (const card of (flyWorkingSnap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
                    const preTrace = captureCardPreTelemetry(card);
                    const explicitUpdates = (card.sets || []).map((s, idx) => ({
                        setIndex: idx,
                        weight: Number(s.suggestion || 40),
                        reps: Number(s.suggestedReps || s.reps || 10),
                        rpe: 8.5
                    }));
                    const { actResult: committedAct } = await run(`Day 11 Retro-2d: HandleSave ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        expand: true,
                        setUpdates: explicitUpdates,
                        commit: true,
                        directCommit: false
                    });
                    retro2dTraces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
                }
                const { snapshot: saved2dRaw } = await run('Day 11 Retro-2d: Save Historical Session', 'SAVE_HISTORICAL_SESSION', {
                    dateStr: twoDaysAgoStr
                });
                const saved2dSnap = saved2dRaw.editingDateStr !== null
                    ? (await run('Day 11 Retro-2d: Return to Today', 'RETURN_TO_TODAY', {})).snapshot
                    : saved2dRaw;
                dailyRecords.push({
                    day: 10.5,
                    dayLabel: 'Day 10b (Retro 2d Ago)',
                    mode: 'past_inserted',
                    targetDate: twoDaysAgoStr,
                    dayName: flyWorkingSnap.activeDay?.name || 'Past-Insert 2d Ago',
                    cards: retro2dTraces,
                    endOfDay: captureSnapshotState(saved2dSnap)
                });
            }

            const { snapshot: dSnap } = await run(`Day ${day}: Inspect Live Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const dTraces = [];
            for (const card of (dSnap.exerciseCards || []).filter(c => c.type === 'strength').slice(0, 2)) {
                const preTrace = captureCardPreTelemetry(card);
                const inc = Number(card.increment || 2.5);
                const explicitUpdates = (card.sets || []).map((s, idx) => ({
                    setIndex: idx,
                    weight: Number(s.suggestion || 60) + (day % 2 === 0 && idx === 0 ? inc : 0),
                    reps: Number(s.suggestedReps || s.reps || 8),
                    rpe: day % 2 === 0 ? 8.5 : 8
                }));
                const { actResult: committedAct } = await run(`Day ${day}: Log Live ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: card.draftKey,
                    expand: true,
                    setUpdates: explicitUpdates,
                    commit: true,
                    directCommit: true
                });
                dTraces.push(attachCommittedSetTelemetry(preTrace, committedAct, explicitUpdates));
            }
            await run(`Day ${day}: Advance Day`, 'ADVANCE_DAY', { earnedXP: 270, simulateCalendarDay: true });
            const { snapshot: postDSnap } = await run(`Day ${day}: Dismiss Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                dayLabel: `Day ${day}`,
                mode: 'live',
                dayName: dSnap.activeDay?.name || `Day ${dSnap.currentDay}`,
                cards: dTraces,
                endOfDay: captureSnapshotState(postDSnap)
            });
        }

        // Navigate Analytics & History views to verify chronological grouping & chart DOM invariants
        await run('Navigate to Analytics View', 'NAVIGATE', { view: 'analytics' });
        await run('Navigate to History View', 'NAVIGATE', { view: 'history' });
        const { snapshot: finalSnap } = await run('Return to Dashboard', 'NAVIGATE', { view: 'dashboard' });

        return {
            persona,
            bugs: allBugs,
            stats: {
                daysSimulated: 21,
                assertionsChecked,
                passedAssertions,
                logsCount: finalSnap.logsCount,
                xp: finalSnap.userStats?.xp,
                level: finalSnap.userStats?.level,
                powerScore: finalSnap.userStats?.powerScore,
                squat1RM: finalSnap.user1RM?.squat,
                bench1RM: finalSnap.user1RM?.bench,
                deadlift1RM: finalSnap.user1RM?.deadlift
            },
            telemetry: { dailyRecords, stressChecks }
        };
    } finally {
        await context.close();
    }
}

// ============================================================================
// AGENT 8: "Advanced Multi-Month SBD & Iso Specialist" (112 Days • 16 Weeks / ~4 Months)
// - ExpLevel 'adv' with 2x/3x/wk SBD + Isolations + Isometric Holds (Plank, Hang, Hollow, Wall Sit)
// - Mesocycle 1 (W1-3): Accumulation (+overload)
// - Mesocycle 2 (W4-6): Squat/Bench Plateau @ RPE 9.5 + W6 Deadlift mini-PR
// - Mesocycle 3 (W7): Submax Deload (@ RPE 6.5 -> MHE protection + fatigue rebound)
// - Mesocycle 4 (W8-10): Squat & Bench 1eRM Breakthroughs past plateau
// - Mesocycle 5 (W11-12): Deadlift Plateau @ RPE 9.5 while Squat/Bench consolidate
// - Mesocycle 6 (W13-16): Peak Block & Triple-Lift All-Time 1eRM Breakthroughs
// ============================================================================
async function runAgent8AdvancedMultiMonthSBD(browser, appUrl) {
    const persona = 'Agent-8 (Advanced SBD & Iso Specialist • 112 Days / 16 Weeks)';
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    const allBugs = [];
    const dailyRecords = [];
    const stressChecks = [];
    let assertionsChecked = 0;
    let passedAssertions = 0;
    let isometricCardsLogged = 0;
    let sbdCardsLogged = 0;
    let isoCardsLogged = 0;

    const recordCheck = (code, passed, detail, metrics = {}) => {
        assertionsChecked++;
        const ok = Boolean(passed);
        if (ok) {
            passedAssertions++;
        } else {
            allBugs.push({
                persona,
                step: code,
                action: 'MULTI_MONTH_ASSERTION',
                type: 'MULTI_MONTH_INVARIANT_FAILED',
                severity: 'CRITICAL',
                message: `${detail} (${JSON.stringify(metrics)})`
            });
        }
        stressChecks.push({ code, passed: ok, detail, metrics });
    };

    try {
        await setupFastOfflineInterception(page);
        await page.goto(appUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
        await waitForBridgeReady(page, persona);

        const run = async (label, action, payload) => {
            const { actResult, snapshot, bugs } = await agentStep(page, persona, label, action, payload);
            allBugs.push(...bugs);
            return { actResult, snapshot };
        };

        const { snapshot: onbSnap } = await run('Complete Onboarding (Advanced SBD)', 'COMPLETE_ONBOARDING', {
            name: 'SBD_Veteran',
            lifts: { squat: 215, bench: 150, deadlift: 260 },
            runData: { fiveKTime: 22, weeklyVol: 18 },
            bodyweight: 85,
            age: 29,
            sex: 'M',
            priorities: ['Strength'],
            grantSocialConsent: false
        });
        await run('Dismiss Readiness', 'DISMISS_MODAL', {});

        recordCheck(
            'ADV_EXP_LEVEL_VERIFIED',
            onbSnap.profile?.expLevel === 'adv',
            'Advanced lifting stats derive expLevel === "adv" accurately',
            { expLevel: onbSnap.profile?.expLevel, lifts: onbSnap.user1RM }
        );

        // Install 7-day 2x/3x SBD + Isolation + Isometric Holds rotating split
        const sbdProgram = {
            1: {
                name: 'SBD Day 1: Heavy Squat + Bench Vol + LegExt + Plank',
                exercises: [
                    { name: 'Squat', sets: 4, defaultReps: 5, targetRpe: 8, group: 'lower', type: 'strength', setScheme: [{ reps: 1, rpe: 8, type: 'primer' }, { reps: 5, rpe: 8, type: 'work' }, { reps: 5, rpe: 8, type: 'work' }, { reps: 5, rpe: 8.5, type: 'work' }] },
                    { name: 'Bench Press', sets: 3, defaultReps: 6, targetRpe: 7.5, group: 'upper', type: 'strength' },
                    { name: 'Leg Extension', sets: 3, defaultReps: 12, targetRpe: 8.5, group: 'lower', type: 'strength' },
                    { name: 'Plank', sets: 3, defaultReps: 45, targetRpe: 8, group: 'core', type: 'isometric' }
                ]
            },
            2: {
                name: 'SBD Day 2: Heavy Deadlift + OHP + LatRaise + DeadHang',
                exercises: [
                    { name: 'Deadlift', sets: 3, defaultReps: 4, targetRpe: 8, group: 'lower', type: 'strength', setScheme: [{ reps: 1, rpe: 8.5, type: 'primer' }, { reps: 4, rpe: 8, type: 'work' }, { reps: 4, rpe: 8, type: 'work' }] },
                    { name: 'Overhead Press', sets: 3, defaultReps: 6, targetRpe: 8, group: 'upper', type: 'strength' },
                    { name: 'Lateral Raise', sets: 3, defaultReps: 12, targetRpe: 8.5, group: 'upper', type: 'strength' },
                    { name: 'Dead Hang', sets: 3, defaultReps: 40, targetRpe: 8, group: 'upper', type: 'isometric' }
                ]
            },
            3: { name: 'Rest / Recovery', exercises: [] },
            4: {
                name: 'SBD Day 4: Heavy Bench + Squat Tech + BicepCurl + HollowHold',
                exercises: [
                    { name: 'Bench Press', sets: 4, defaultReps: 4, targetRpe: 8, group: 'upper', type: 'strength', setScheme: [{ reps: 1, rpe: 8.5, type: 'primer' }, { reps: 4, rpe: 8, type: 'work' }, { reps: 4, rpe: 8, type: 'work' }, { reps: 4, rpe: 8.5, type: 'work' }] },
                    { name: 'Squat', sets: 3, defaultReps: 4, targetRpe: 7.5, group: 'lower', type: 'strength' },
                    { name: 'Bicep Curl', sets: 3, defaultReps: 10, targetRpe: 8.5, group: 'upper', type: 'strength' },
                    { name: 'Hollow Hold', sets: 3, defaultReps: 35, targetRpe: 8, group: 'core', type: 'isometric' }
                ]
            },
            5: {
                name: 'SBD Day 5: Deadlift Speed + Bench Pause + WallSit',
                exercises: [
                    { name: 'Deadlift', sets: 3, defaultReps: 3, targetRpe: 7.5, group: 'lower', type: 'strength' },
                    { name: 'Bench Press', sets: 3, defaultReps: 3, targetRpe: 8, group: 'upper', type: 'strength' },
                    { name: 'Wall Sit', sets: 3, defaultReps: 50, targetRpe: 8.5, group: 'lower', type: 'isometric' }
                ]
            },
            6: { name: 'Rest / Recovery', exercises: [] },
            7: { name: 'Rest / Recovery', exercises: [] }
        };
        await run('Install 7-Day SBD + Iso Program', 'SET_PROGRAM', { program: sbdProgram });
        const plateauCaps = {};

        for (let day = 1; day <= 112; day++) {
            const week = Math.ceil(day / 7);
            const dow = ((day - 1) % 7) + 1;
            const isRest = dow === 3 || dow === 6 || dow === 7;

            let phaseTag = 'accumulation';
            if (week >= 4 && week <= 6) phaseTag = 'plateau_sq_bp';
            else if (week === 7) phaseTag = 'deload';
            else if (week >= 8 && week <= 10) phaseTag = 'breakthrough_sq_bp';
            else if (week >= 11 && week <= 12) phaseTag = 'plateau_dl';
            else if (week >= 13) phaseTag = 'peak_all';

            if (isRest) {
                const { snapshot: restSnap } = await run(`D${day} (W${week}): Rest`, 'ADVANCE_DAY', { earnedXP: 120, simulateCalendarDay: true });
                dailyRecords.push({
                    day,
                    week,
                    dow,
                    dayLabel: `W${week}D${dow}`,
                    mode: `rest_${phaseTag}`,
                    dayName: 'Rest / Recovery',
                    cards: [],
                    endOfDay: captureSnapshotState(restSnap)
                });
                continue;
            }

            // Submit periodized readiness on Day 1 and Day 4 of each week
            if (dow === 1 || dow === 4) {
                let rMetrics = { sleep: 8, stress: 2, soreness: 2 };
                if (phaseTag === 'plateau_sq_bp') rMetrics = { sleep: 5, stress: 4, soreness: 4 };
                else if (phaseTag === 'deload') rMetrics = { sleep: 9, stress: 1, soreness: 1 };
                else if (phaseTag === 'plateau_dl') rMetrics = { sleep: 6, stress: 4, soreness: 3 };
                else if (phaseTag === 'breakthrough_sq_bp' || phaseTag === 'peak_all') rMetrics = { sleep: 9, stress: 2, soreness: 2 };
                await run(`D${day} (W${week}): Readiness`, 'SUBMIT_READINESS', rMetrics);
                await run(`D${day} (W${week}): Dismiss Readiness`, 'DISMISS_MODAL', { confirm: true });
            }

            const { snapshot: daySnap } = await run(`D${day} (W${week}): Inspect Cards`, 'INSPECT_EXERCISE_CARDS', {});
            const cards = daySnap.exerciseCards || [];
            const cardTraces = [];

            for (const card of cards) {
                const preTrace = captureCardPreTelemetry(card);
                const inc = Number(card.increment || 2.5);
                const lk = card.liftKey;

                if (card.type === 'isometric') {
                    isometricCardsLogged++;
                    const isoUpdates = (card.sets || []).map((s, idx) => {
                        const baseSec = Number(s.suggestedReps || s.reps || 35);
                        const extraSec = phaseTag === 'deload' ? -5 : Math.min(20, Math.floor(week * 1.25));
                        const weightedIso = (lk === 'plank' || lk === 'wall_sit') && week >= 6 && week % 3 === 0 ? 10 : 0;
                        return {
                            setIndex: idx,
                            weight: weightedIso,
                            reps: Math.max(15, baseSec + extraSec),
                            rpe: phaseTag === 'deload' ? 6.5 : 8.5
                        };
                    });
                    const { actResult: committedIso } = await run(`D${day}: Iso ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                        draftKey: card.draftKey,
                        expand: true,
                        setUpdates: isoUpdates,
                        commit: true,
                        directCommit: true
                    });
                    cardTraces.push(attachCommittedSetTelemetry(preTrace, committedIso, isoUpdates));
                    continue;
                }

                if (['squat', 'bench', 'deadlift'].includes(lk)) sbdCardsLogged++;
                else isoCardsLogged++;

                const explicitUpdates = (card.sets || []).map((s, idx) => {
                    const sug = Number(s.suggestion || 60);
                    const tReps = Number(s.suggestedReps || s.reps || 5);
                    const tRpe = Number(s.suggestedRPE || s.rpe || 8);
                    let w = sug;
                    let r = tReps;
                    let rpe = tRpe;

                    if (phaseTag === 'accumulation') {
                        // Weeks 1-3: Athlete follows engine progressive overload suggestions (plus +inc on W2 heavy singles)
                        const isHeavySlot = (lk === 'squat' && dow === 1) || (lk === 'bench' && dow === 4) || (lk === 'deadlift' && dow === 2);
                        if (week === 2 && isHeavySlot) {
                            w = sug + inc;
                        }
                        rpe = tRpe;
                    } else if (phaseTag === 'plateau_sq_bp') {
                        if (lk === 'squat' || lk === 'bench') {
                            // Deliberate 3-week plateau: pin bar weight at Week 4 entry load
                            const capKey = `sqbp-${lk}-${dow}-${idx}`;
                            if (plateauCaps[capKey] === undefined) plateauCaps[capKey] = sug;
                            w = plateauCaps[capKey];
                            rpe = ((lk === 'squat' && dow === 1) || (lk === 'bench' && dow === 4)) ? Math.min(9.0, tRpe + 0.5) : tRpe;
                        } else if (lk === 'deadlift' && week === 6 && dow === 2) {
                            // Deadlift breaks through in Week 6 while SQ/BP stall
                            w = sug + inc;
                            rpe = tRpe;
                        }
                    } else if (phaseTag === 'deload') {
                        // Clean submax deload @ RPE 6.5 (tests MHE submax filter + pool recovery)
                        w = Math.max(20, Math.round((sug * 0.80) / inc) * inc);
                        rpe = 6.5;
                    } else if (phaseTag === 'breakthrough_sq_bp') {
                        // Weeks 8-10: SQ/BP break through plateau via engine overload + W9 heavy PR push (+inc)
                        const isHeavySlot = (lk === 'squat' && dow === 1) || (lk === 'bench' && dow === 4);
                        if ((lk === 'squat' || lk === 'bench') && isHeavySlot && week === 9) {
                            w = sug + inc;
                        }
                        rpe = tRpe;
                    } else if (phaseTag === 'plateau_dl') {
                        if (lk === 'deadlift' || lk === 'lateral_raise' || lk === 'leg_extension' || lk === 'bicep_curl') {
                            // Deliberate 2-week Deadlift & Isolation plateau (bar weight frozen across sets)
                            const capKey = `dl-${lk}-${dow}-${idx}`;
                            if (plateauCaps[capKey] === undefined) plateauCaps[capKey] = sug;
                            w = plateauCaps[capKey];
                            rpe = (lk === 'deadlift' && dow === 2) ? Math.min(9.0, tRpe + 0.5) : tRpe;
                        }
                    } else if (phaseTag === 'peak_all') {
                        // Weeks 13-16: Peaking cycle following MHE overload + W15 (+inc) and W16 Meet PR push (+2*inc)
                        const isHeavySlot = (lk === 'squat' && dow === 1) || (lk === 'bench' && dow === 4) || (lk === 'deadlift' && dow === 2);
                        if (isHeavySlot && week === 16) {
                            w = sug + 2 * inc;
                        } else if (isHeavySlot && week === 15) {
                            w = sug + inc;
                        }
                        rpe = tRpe;
                    }

                    return { setIndex: idx, weight: Number(w.toFixed(2)), reps: r, rpe };
                });

                const { actResult: committedCard } = await run(`D${day}: ${card.liftName}`, 'INTERACT_EXERCISE_CARD', {
                    draftKey: card.draftKey,
                    expand: true,
                    setUpdates: explicitUpdates,
                    commit: true,
                    directCommit: true
                });
                cardTraces.push(attachCommittedSetTelemetry(preTrace, committedCard, explicitUpdates));
            }

            await run(`D${day} (W${week}): Advance Day`, 'ADVANCE_DAY', { earnedXP: 280, simulateCalendarDay: true });
            const { snapshot: postDaySnap } = await run(`D${day} (W${week}): Dismiss Modals`, 'DISMISS_MODAL', { confirm: true });
            dailyRecords.push({
                day,
                week,
                dow,
                dayLabel: `W${week}D${dow}`,
                mode: phaseTag,
                dayName: daySnap.activeDay?.name || `Day ${daySnap.currentDay}`,
                cards: cardTraces,
                endOfDay: captureSnapshotState(postDaySnap)
            });
        }

        // Navigate Analytics & History after 112 days / 200+ logs
        await run('Navigate to Analytics (112d)', 'NAVIGATE', { view: 'analytics' });
        await run('Navigate to History (112d)', 'NAVIGATE', { view: 'history' });
        const { snapshot: finalSnap } = await run('Return to Dashboard (112d)', 'NAVIGATE', { view: 'dashboard' });

        // Check MHE 15-session FIFO saturation, k_pers convergence, and exponential transition on decelerating SBD lifts
        const sbdKeys = ['squat', 'bench', 'deadlift'];
        const mheMultiMonthValid =
            sbdKeys.every(k =>
                (finalSnap.mheStates?.[k]?.observations?.length || 0) === 15 &&
                Number(finalSnap.mheStates?.[k]?.globSmax || 0) > 0 &&
                Number(finalSnap.mheStates?.[k]?.k_samples || 0) >= 10
            ) &&
            sbdKeys.some(k => finalSnap.mheStates?.[k]?.phase === 'exponential');
        recordCheck(
            'MHE_EXPONENTIAL_AND_FIFO_CALIBRATION',
            mheMultiMonthValid,
            'SBD lifts saturated N=15 FIFO window, calibrated k_pers (>=10 samples), and transitioned decelerating lift(s) into exponential phase',
            Object.fromEntries(sbdKeys.map(k => [k, {
                phase: finalSnap.mheStates?.[k]?.phase,
                obs: finalSnap.mheStates?.[k]?.observations?.length,
                k_pers: finalSnap.mheStates?.[k]?.k_pers,
                k_samples: finalSnap.mheStates?.[k]?.k_samples,
                globSmax: finalSnap.mheStates?.[k]?.globSmax,
                globK: finalSnap.mheStates?.[k]?.globK
            }]))
        );

        const isoKeys = ['plank', 'dead_hang', 'hollow_hold', 'wall_sit'];
        const noIsoInMhe = isoKeys.every(ik => !finalSnap.mheStates?.[ik] && !finalSnap.user1RM?.[ik]);
        recordCheck(
            'ISOMETRICS_CLEANLY_ISOLATED',
            noIsoInMhe && isometricCardsLogged >= 56 && isoCardsLogged >= 40,
            'Isometric holds & isolation lifts stress-tested without polluting MHE/user1RM keys',
            { noIsoInMhe, isometricCardsLogged, sbdCardsLogged, isoCardsLogged }
        );

        const w6Sq = dailyRecords.find(r => r.week === 6 && r.dow === 4)?.endOfDay?.user1RM?.squat || 0;
        const w10Sq = dailyRecords.find(r => r.week === 10 && r.dow === 4)?.endOfDay?.user1RM?.squat || 0;
        const finalSq = Number(finalSnap.user1RM?.squat || 0);
        const finalBp = Number(finalSnap.user1RM?.bench || 0);
        const finalDl = Number(finalSnap.user1RM?.deadlift || 0);
        recordCheck(
            'MULTI_MONTH_PLATEAU_TO_BREAKTHROUGH',
            finalSq > w6Sq + 5 && finalBp > 155 && finalDl > 265 && w10Sq > w6Sq,
            'Agent-8 broke through mid-cycle plateau into multi-month all-time SBD 1eRM highs',
            { w6Sq, w10Sq, finalSq, finalBp, finalDl }
        );

        return {
            persona,
            bugs: allBugs,
            stats: {
                daysSimulated: 112,
                weeks: 16,
                expLevel: finalSnap.profile?.expLevel,
                assertionsChecked,
                passedAssertions,
                sbdCardsLogged,
                isoCardsLogged,
                isometricCardsLogged,
                logsCount: finalSnap.logsCount,
                xp: finalSnap.userStats?.xp,
                level: finalSnap.userStats?.level,
                powerScore: finalSnap.userStats?.powerScore,
                squat: `215 -> ${finalSq}`,
                bench: `150 -> ${finalBp}`,
                deadlift: `260 -> ${finalDl}`
            },
            telemetry: { dailyRecords, stressChecks }
        };
    } finally {
        await context.close();
    }
}

// ============================================================================
// MAIN ORCHESTRATOR
// ============================================================================
async function main() {
    console.log('================================================================================');
    console.log('🚀 STARTING 8-AGENT MULTI-MONTH LONGITUDINAL & RETROACTIVE SWARM');
    console.log('================================================================================');

    const viteServer = await createServer({
        root: PROJECT_ROOT,
        server: { port: 0, host: '127.0.0.1' },
        logLevel: 'silent'
    });
    await viteServer.listen();
    const address = viteServer.httpServer.address();
    const appUrl = `http://127.0.0.1:${address.port}`;
    console.log(`⚡ Vite Dev Server ready at ${appUrl}`);

    const browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
    });

    // Warm up Vite dev module graph once before spawning 8 parallel contexts
    const warmupCtx = await browser.createBrowserContext();
    const warmupPage = await warmupCtx.newPage();
    await setupFastOfflineInterception(warmupPage);
    await warmupPage.goto(appUrl, { waitUntil: 'load', timeout: 60000 });
    await waitForBridgeReady(warmupPage, 'Vite-Warmup');
    await warmupCtx.close();

    const startTime = Date.now();
    console.log('🤖 Launching 8 parallel autonomous persona agents (270+ simulated training days across up to 16 weeks)...\n');

    const results = await Promise.all([
        runAgent1ProgressivePowerlifter(browser, appUrl),
        runAgent2AutoregulationTester(browser, appUrl),
        runAgent3ChaoticTypoFuzzer(browser, appUrl),
        runAgent4HybridEnduranceAthlete(browser, appUrl),
        runAgent5SocialCommunityCompetitor(browser, appUrl),
        runAgent6ProgramArchitect(browser, appUrl),
        runAgent7ForgetfulGymGoer(browser, appUrl),
        runAgent8AdvancedMultiMonthSBD(browser, appUrl)
    ]);

    const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
    await browser.close();
    await viteServer.close();

    console.log(`✅ 8-Agent Swarm finished 273 simulated training days in ${elapsed}s!\n`);
    console.log('================================================================================');
    console.log('📋 CONSOLIDATED 8-AGENT MULTI-MONTH BUG & TELEMETRY REPORT');
    console.log('================================================================================');

    let totalBugs = 0;
    for (const res of results) {
        const count = res.bugs.length;
        totalBugs += count;
        const extra = res.stats ? ` ${JSON.stringify(res.stats)}` : '';
        console.log(`\n👤 ${res.persona}: ${count === 0 ? '✅ 0 bugs found' : `❌ ${count} issue(s) found`}${extra}`);
        const seen = new Set();
        for (const b of res.bugs) {
            const sig = `${b.type}|${b.step}|${b.message}`;
            if (seen.has(sig)) continue;
            seen.add(sig);
            console.log(`   [${b.severity}] (${b.type}) @ Step "${b.step}" [${b.action}]:`);
            console.log(`      Message: ${b.message}`);
            if (b.stack) {
                const topFrames = b.stack.split('\n').slice(0, 4).map(l => '         ' + l.trim()).join('\n');
                console.log(topFrames);
            }
        }
    }

    const telemetryPayload = {
        generatedAt: new Date().toISOString(),
        elapsedSec: Number(elapsed),
        totalBugs,
        agents: results.map(r => ({
            persona: r.persona,
            bugsCount: r.bugs.length,
            bugs: r.bugs,
            stats: r.stats || {},
            telemetry: r.telemetry || { dailyRecords: [] }
        }))
    };
    await fs.mkdir(path.dirname(TELEMETRY_OUT_PATH), { recursive: true });
    await fs.writeFile(TELEMETRY_OUT_PATH, JSON.stringify(telemetryPayload, null, 2), 'utf8');
    console.log(`\nTelemetry saved to ${TELEMETRY_OUT_PATH}`);

    console.log('\n================================================================================');
    console.log(`🏁 TOTAL ISSUES ACROSS ALL 8 AGENTS: ${totalBugs}`);
    console.log('================================================================================');

    if (totalBugs > 0) {
        process.exitCode = 1;
    }
}

main().catch((err) => {
    console.error('Fatal Swarm Runner Error:', err);
    process.exit(1);
});
