import React, { useState, useMemo, useEffect } from 'react';
import {
    createPoolState,
    createBiologicalParams,
    advancePools,
    depletePoolsFromSet,
    computePoolDiscount,
    projectPoolsToLegacyFatigue,
    liftPoolsFromLegacyFatigue
} from '../../utils/fatigue/biologicalBudgets';

const SAMPLE_LIFTS = ['Squat', 'Bench Press', 'Deadlift', 'Overhead Press', 'Row', 'Bicep Curl'];
const PREVIEW_OFFSETS = [
    { label: 'Now', sec: 0 },
    { label: '+60s', sec: 60 },
    { label: '+3m', sec: 180 },
    { label: '+15m', sec: 900 },
    { label: '+1h', sec: 3600 },
    { label: '+6h', sec: 21600 },
    { label: '+24h', sec: 86400 }
];

function summarizeChannelMap(map) {
    const entries = Object.entries(map || {});
    if (entries.length === 0) return { minVal: 1.0, avgDebtPct: 0, bottleneck: null, depleted: [] };
    let minVal = 1.0;
    let bottleneck = null;
    let sumDebt = 0;
    const depleted = [];
    for (const [muscle, raw] of entries) {
        const val = Number.isFinite(Number(raw)) ? Number(raw) : 1.0;
        if (val < minVal) {
            minVal = val;
            bottleneck = muscle;
        }
        const debt = Math.max(0, (1 - val) * 100);
        sumDebt += debt;
        if (debt > 0.2) depleted.push({ muscle, reservePct: val * 100, debtPct: debt });
    }
    depleted.sort((a, b) => b.debtPct - a.debtPct);
    return {
        minVal,
        avgDebtPct: sumDebt / entries.length,
        bottleneck,
        depleted
    };
}

function ReserveBar({ label, subLabel = null, reserveValue = 1.0 }) {
    const clamped = Math.max(0, Math.min(1, Number.isFinite(Number(reserveValue)) ? Number(reserveValue) : 1.0));
    const reservePct = clamped * 100;
    const debtPct = Math.max(0, (1 - clamped) * 100);
    const isDanger = reservePct < 55;
    const isWarning = reservePct < 82;
    const barColor = isDanger ? 'bg-red-500' : isWarning ? 'bg-amber-400' : 'bg-emerald-400';

    return (
        <div className="space-y-1">
            <div className="flex justify-between text-[11px] font-mono">
                <span className="text-slate-400">
                    {label}
                    {subLabel ? <span className="text-slate-500"> ({subLabel})</span> : null}
                </span>
                <span className="text-slate-200 font-bold">
                    {reservePct.toFixed(1)}% <span className="text-slate-500 font-normal">(-{debtPct.toFixed(1)}%)</span>
                </span>
            </div>
            <div className="h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
                <div className={`h-full ${barColor} transition-all duration-300`} style={{ width: `${Math.min(100, reservePct)}%` }} />
            </div>
        </div>
    );
}

export default function BiologicalDebugPanel({
    fatiguePools,
    biologicalParams,
    systemicFatigue,
    fatigueEnabled,
    defaultOpen = false,
    onClose = null,
    onDevResetBio = null
}) {
    const [isOpen, setIsOpen] = useState(defaultOpen);
    const [simSteps, setSimSteps] = useState([]);
    const [liveTick, setLiveTick] = useState(0);

    useEffect(() => {
        if (!import.meta.env.DEV) return;
        const onUpdate = () => setLiveTick((t) => t + 1);
        window.addEventListener('bio-dev-update', onUpdate);
        return () => window.removeEventListener('bio-dev-update', onUpdate);
    }, []);

    const liveExercises = useMemo(() => {
        if (typeof window === 'undefined' || !window.__BIO_DEV_LIVE__) return [];
        return Object.entries(window.__BIO_DEV_LIVE__)
            .map(([key, val]) => ({ key, ...val }))
            .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }, [liveTick, isOpen]);

    const params = useMemo(
        () => createBiologicalParams(biologicalParams),
        [biologicalParams]
    );

    const savedBasePools = useMemo(
        () => (fatiguePools ? createPoolState(fatiguePools) : liftPoolsFromLegacyFatigue(systemicFatigue)),
        [fatiguePools, systemicFatigue]
    );

    const simResult = useMemo(() => {
        let p = createPoolState(savedBasePools);
        let simSetsCount = 0;
        let simRestSec = 0;
        const log = [];

        const applySet = (lift, setObj, restBeforeSec, oneRM = 140) => {
            if (restBeforeSec > 0) {
                p = advancePools(p, restBeforeSec, params);
                simRestSec += restBeforeSec;
            }
            const prePcrMin = Math.min(1, ...Object.values(p.pcr || { _: 1 }));
            const pre = computePoolDiscount(p, lift, params);
            p = depletePoolsFromSet(p, setObj, oneRM, lift, params, { preSetDiscount: pre.discount });
            const postPcrMin = Math.min(1, ...Object.values(p.pcr || { _: 1 }));
            simSetsCount += 1;
            log.push({
                label: `${lift} ${setObj.reps}×@${setObj.rpe}`,
                preDiscountPct: (pre.discount * 100).toFixed(1),
                prePcrPct: (prePcrMin * 100).toFixed(0),
                postPcrPct: (postPcrMin * 100).toFixed(0)
            });
        };

        for (const step of simSteps) {
            if (step.kind === 'rest') {
                p = advancePools(p, step.sec, params);
                simRestSec += step.sec;
            } else if (step.kind === 'set') {
                applySet(step.lift, step.set, step.restBeforeSec || 0, step.oneRM || 140);
            } else if (step.kind === 'straight4') {
                for (let i = 0; i < 4; i++) {
                    applySet(step.lift, { weight: 105, reps: 8, rpe: 8.5 }, i === 0 ? (p.sessionWorkLoad > 0 ? 180 : 0) : 120, 140);
                }
            } else if (step.kind === 'fullWorkout') {
                // Realistic 75-minute (~18 working sets + transitions) lower-body hypertrophy/strength workout
                const blocks = [
                    { lift: 'Squat', oneRM: 140, sets: 4, set: { weight: 110, reps: 6, rpe: 8.5 }, rest: 180 },
                    { lift: 'Romanian Deadlift', oneRM: 130, sets: 4, set: { weight: 100, reps: 8, rpe: 8.5 }, rest: 150 },
                    { lift: 'Leg Press', oneRM: 220, sets: 4, set: { weight: 165, reps: 10, rpe: 9.0 }, rest: 120 },
                    { lift: 'Leg Curl', oneRM: 70, sets: 3, set: { weight: 50, reps: 12, rpe: 9.5 }, rest: 90 },
                    { lift: 'Leg Extension', oneRM: 80, sets: 3, set: { weight: 58, reps: 12, rpe: 9.5 }, rest: 90 }
                ];
                blocks.forEach((b, bIdx) => {
                    for (let i = 0; i < b.sets; i++) {
                        const r = i === 0 ? ((bIdx > 0 || p.sessionWorkLoad > 0) ? 240 : 0) : b.rest;
                        applySet(b.lift, b.set, r, b.oneRM);
                    }
                });
            }
        }
        return { pools: p, simSetsCount, simRestSec, log };
    }, [savedBasePools, simSteps, params]);

    const previewPools = simResult.pools;
    const pcrSummary = useMemo(() => summarizeChannelMap(previewPools.pcr), [previewPools.pcr]);
    const metaSummary = useMemo(() => summarizeChannelMap(previewPools.metabolic), [previewPools.metabolic]);
    const structSummary = useMemo(() => summarizeChannelMap(previewPools.structural), [previewPools.structural]);
    const legacyProjection = useMemo(() => projectPoolsToLegacyFatigue(previewPools), [previewPools]);
    const liftDiscounts = useMemo(
        () => SAMPLE_LIFTS.map((lift) => ({ lift, ...computePoolDiscount(previewPools, lift, params) })),
        [previewPools, params]
    );
    const topMuscles = useMemo(() => {
        return Object.entries(legacyProjection.peripheral || {})
            .filter(([, v]) => v > 0.01)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 5);
    }, [legacyProjection]);
    const bufferCount = params.observationBuffer?.length || 0;
    const isParamsModified =
        Math.abs(params.workCapacity - 1) > 0.01 ||
        Math.abs(params.tauFastMult - 1) > 0.01 ||
        Math.abs(params.tauSlowMult - 1) > 0.01 ||
        Object.values(params.liftEta || {}).some((v) => Math.abs(Number(v) - 1) > 0.01);

    return (
        <div className="rounded-xl border border-amber-500/30 bg-slate-950/95 text-slate-200 overflow-hidden shadow-2xl">
            <div className="px-4 py-2.5 flex items-center justify-between gap-2 bg-slate-900/50">
                <button
                    type="button"
                    onClick={() => !onClose && setIsOpen((v) => !v)}
                    className="flex-1 flex items-center gap-2 min-w-0 text-left cursor-pointer"
                >
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px] font-mono font-bold uppercase shrink-0">
                        DEV ONLY
                    </span>
                    <span className="text-xs font-mono font-bold text-slate-200 shrink-0">
                        Bio-Budgets Telemetry
                    </span>
                    <span className="text-[11px] font-mono text-slate-400 truncate">
                        PCr {(pcrSummary.minVal * 100).toFixed(0)}% · Met {(metaSummary.minVal * 100).toFixed(0)}% · Str {(structSummary.minVal * 100).toFixed(0)}% · CNS {(previewPools.cnsAcute * 100).toFixed(0)}% · Obs {bufferCount}
                    </span>
                </button>
                {onClose ? (
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-2.5 py-1 rounded bg-slate-800 hover:bg-slate-700 text-xs font-mono text-slate-200 cursor-pointer shrink-0"
                    >
                        Close ✕
                    </button>
                ) : (
                    <button
                        type="button"
                        onClick={() => setIsOpen((v) => !v)}
                        className="text-xs font-mono text-amber-400 shrink-0 cursor-pointer"
                    >
                        {isOpen ? 'Hide ▲' : 'Inspect ▼'}
                    </button>
                )}
            </div>

            {isOpen && (
                <div className="p-4 border-t border-slate-800 space-y-4 text-xs">
                    {!fatigueEnabled && (
                        <div className="px-3 py-1.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300 font-mono text-[11px]">
                            Fatigue system is currently toggled OFF in settings (showing underlying pool state).
                        </div>
                    )}

                    {/* Non-destructive Workout Stress & Time-Travel Simulator */}
                    <div className="p-3 rounded-lg bg-slate-900/70 border border-slate-800 space-y-2">
                        <div className="flex items-center justify-between">
                            <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                Quick Fast-Forward & Stress Simulator (Non-Destructive)
                            </span>
                            {simSteps.length > 0 && (
                                <span className="text-[10px] font-mono text-amber-300">
                                    +{simResult.simSetsCount} sets, +{Math.round(simResult.simRestSec / 60)}m rest
                                </span>
                            )}
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            <button
                                type="button"
                                onClick={() => setSimSteps((s) => [...s, { kind: 'set', lift: 'Squat', oneRM: 140, set: { weight: 110, reps: 8, rpe: 9 }, restBeforeSec: s.length ? 150 : 0 }])}
                                className="px-2 py-1 rounded font-mono text-[11px] bg-blue-950/60 border border-blue-500/30 text-blue-300 hover:bg-blue-900/50 cursor-pointer"
                            >
                                +1 Hard Squat (150s)
                            </button>
                            <button
                                type="button"
                                onClick={() => setSimSteps((s) => [...s, { kind: 'set', lift: 'Squat', oneRM: 140, set: { weight: 110, reps: 8, rpe: 9 }, restBeforeSec: s.length ? 45 : 0 }])}
                                className="px-2 py-1 rounded font-mono text-[11px] bg-cyan-950/60 border border-cyan-500/30 text-cyan-300 hover:bg-cyan-900/50 cursor-pointer"
                            >
                                +1 Dense Squat (45s)
                            </button>
                            <button
                                type="button"
                                onClick={() => setSimSteps((s) => [...s, { kind: 'set', lift: 'Squat', oneRM: 140, set: { weight: 140, reps: 1, rpe: 10 }, restBeforeSec: s.length ? 300 : 0 }])}
                                className="px-2 py-1 rounded font-mono text-[11px] bg-rose-950/60 border border-rose-500/30 text-rose-300 hover:bg-rose-900/50 cursor-pointer"
                            >
                                +1 Max 1RM@10 (5m)
                            </button>
                            <button
                                type="button"
                                onClick={() => setSimSteps((s) => [...s, { kind: 'straight4', lift: 'Squat' }])}
                                className="px-2 py-1 rounded font-mono text-[11px] bg-orange-950/60 border border-orange-500/30 text-orange-300 hover:bg-orange-900/50 cursor-pointer"
                            >
                                +4 Straight Sets (2m)
                            </button>
                            <button
                                type="button"
                                onClick={() => setSimSteps((s) => [...s, { kind: 'fullWorkout' }])}
                                className="px-2 py-1 rounded font-mono text-[11px] bg-purple-950/60 border border-purple-500/30 text-purple-300 hover:bg-purple-900/50 cursor-pointer"
                            >
                                +Full 75m Workout (18 sets)
                            </button>
                            {PREVIEW_OFFSETS.filter((o) => o.sec > 0).map((o) => (
                                <button
                                    key={o.sec}
                                    type="button"
                                    onClick={() => setSimSteps((s) => [...s, { kind: 'rest', sec: o.sec }])}
                                    className="px-2 py-1 rounded font-mono text-[11px] bg-slate-900 border border-slate-700 text-emerald-300 hover:bg-slate-800 cursor-pointer"
                                >
                                    {o.label}
                                </button>
                            ))}
                            {simSteps.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() => setSimSteps([])}
                                    className="px-2 py-1 rounded font-mono text-[11px] bg-slate-800 border border-slate-600 text-white hover:bg-slate-700 cursor-pointer"
                                >
                                    Reset
                                </button>
                            )}
                        </div>
                        {simResult.log.length > 0 && (
                            <div className="pt-1 text-[10px] font-mono text-slate-400 flex flex-wrap gap-x-2.5 gap-y-0.5">
                                {simResult.log.slice(-6).map((entry, idx) => (
                                    <span key={idx} className="text-slate-300">
                                        {entry.label}: <span className="text-amber-300">{entry.preDiscountPct}%</span>
                                        <span className="text-slate-500"> (PCr {entry.prePcrPct}→{entry.postPcrPct}%)</span>
                                    </span>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Live Active Exercise Set-by-Set Deduction Readout */}
                    {liveExercises.length > 0 && (
                        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-2">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                Active Session Exercises (Real-Time Set-by-Set Deductions)
                            </div>
                            <div className="space-y-2 max-h-48 overflow-y-auto">
                                {liveExercises.map((ex) => (
                                    <div key={ex.key} className="p-2 rounded bg-slate-950/80 border border-slate-800/80">
                                        <div className="flex justify-between font-mono text-[11px] mb-1">
                                            <span className="font-bold text-white">{ex.liftName}</span>
                                            <span className="text-slate-400">1eRM {ex.runningSession1RM?.toFixed(1)}kg</span>
                                        </div>
                                        <div className="grid grid-cols-5 gap-1 text-[10px] font-mono text-slate-500 border-b border-slate-800 pb-0.5 mb-0.5">
                                            <span>Set / Rest</span>
                                            <span>Fresh→Rec</span>
                                            <span>Cap Disc</span>
                                            <span>Pre→Post PCr</span>
                                            <span>Post CNS</span>
                                        </div>
                                        {(ex.sets || []).map((st) => (
                                            <div key={st.setIndex} className="grid grid-cols-5 gap-1 text-[10px] font-mono text-slate-300">
                                                <span>#{st.setIndex} {st.reps}@{st.rpe}{st.restSecUsed > 0 ? ` (${st.restSecUsed}s)` : ''}</span>
                                                <span>{st.freshLoad.toFixed(1)}→{st.suggestedLoad}kg</span>
                                                <span className={st.discount < 0.96 ? 'text-amber-300 font-bold' : 'text-emerald-300'}>
                                                    {(st.discount * 100).toFixed(1)}%
                                                </span>
                                                <span>
                                                    {st.prePcrMin != null ? `${(st.prePcrMin * 100).toFixed(0)}→` : ''}
                                                    {(st.postPcrMin * 100).toFixed(0)}%
                                                </span>
                                                <span>{(st.postCnsAcute * 100).toFixed(0)}%</span>
                                            </div>
                                        ))}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Continuous Pools + Learned Params */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-2">
                            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                Continuous Reserves (100% = Fresh Bottleneck)
                            </div>
                            <ReserveBar label="ATP-PCr Reserve" subLabel={pcrSummary.bottleneck} reserveValue={pcrSummary.minVal} />
                            <div className="text-[10px] text-slate-500 leading-snug -mt-1">
                                Refills ~88–98% between rested sets (slowed by Acidosis) and re-depletes each set; Struct/CNS-Chron/Axial compound over the session.
                            </div>
                            <ReserveBar label="Metabolic Buffer" subLabel={metaSummary.bottleneck} reserveValue={metaSummary.minVal} />
                            <ReserveBar label="Structural Reserve" subLabel={structSummary.bottleneck} reserveValue={structSummary.minVal} />
                            <ReserveBar label="CNS Acute Reserve" reserveValue={previewPools.cnsAcute} />
                            <ReserveBar label="CNS Chronic Reserve" reserveValue={previewPools.cnsChronic} />
                            <ReserveBar label="Axial Reserve" reserveValue={previewPools.axial} />
                            <div className="flex justify-between text-[11px] font-mono pt-1 border-t border-slate-800">
                                <span className="text-slate-400">Session Work Load</span>
                                <span className="text-slate-200 font-bold">{(previewPools.sessionWorkLoad || 0).toFixed(2)}</span>
                            </div>
                            {structSummary.depleted.length > 0 && (
                                <div className="pt-1 border-t border-slate-800 text-[10px] font-mono text-slate-400">
                                    Muscles: {structSummary.depleted.slice(0, 5).map((m) => `${m.muscle}:${m.reservePct.toFixed(0)}%`).join(', ')}
                                </div>
                            )}
                        </div>

                        <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
                                    Learned Athlete Parameters
                                </span>
                                {isParamsModified && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-500/15 border border-amber-500/30 text-amber-300 text-[9px] font-mono">
                                        Learned Override Active
                                    </span>
                                )}
                            </div>
                            <div className="grid grid-cols-2 gap-x-3 gap-y-1 font-mono text-[11px]">
                                <span className="text-slate-400">workCapacity</span>
                                <span className="text-right text-emerald-300 font-bold">{params.workCapacity.toFixed(3)}</span>
                                <span className="text-slate-400">tauFastMult</span>
                                <span className="text-right text-emerald-300 font-bold">{params.tauFastMult.toFixed(3)}</span>
                                <span className="text-slate-400">tauSlowMult</span>
                                <span className="text-right text-slate-200">{params.tauSlowMult.toFixed(3)}</span>
                                <span className="text-slate-400">aerobicFitness</span>
                                <span className="text-right text-slate-200">{params.aerobicFitness.toFixed(3)}</span>
                                <span className="text-slate-400">updates / obsBuffer</span>
                                <span className="text-right text-slate-200">{params.updateCount} / {bufferCount}</span>
                            </div>

                            {params.liftEta && Object.keys(params.liftEta).length > 0 && (
                                <div className="pt-1.5 border-t border-slate-800 font-mono text-[10px] text-slate-400">
                                    liftEta: {Object.entries(params.liftEta).map(([k, v]) => `${k}=${Number(v).toFixed(2)}`).join(', ')}
                                </div>
                            )}

                            <div className="pt-1.5 border-t border-slate-800 font-mono text-[10px] text-slate-400">
                                Legacy Bridge: cns={legacyProjection.cns.toFixed(2)}, axial={legacyProjection.axial.toFixed(2)}
                                {topMuscles.length > 0 && ` | ${topMuscles.map(([m, v]) => `${m}:${v.toFixed(1)}`).join(', ')}`}
                            </div>

                            {onDevResetBio && (
                                <div className="pt-2 border-t border-slate-800 flex flex-wrap gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => onDevResetBio('params')}
                                        className="px-2 py-1 rounded font-mono text-[10px] bg-amber-950/60 border border-amber-500/30 text-amber-300 hover:bg-amber-900/50 cursor-pointer"
                                    >
                                        Reset Learned Params (1.0)
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => onDevResetBio('pools')}
                                        className="px-2 py-1 rounded font-mono text-[10px] bg-slate-800 border border-slate-600 text-slate-200 hover:bg-slate-700 cursor-pointer"
                                    >
                                        Reset Fatigue Pools (100%)
                                    </button>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Per-Lift Discount Breakdown */}
                    <div className="p-3 rounded-lg bg-slate-900/60 border border-slate-800">
                        <div className="text-[10px] font-mono uppercase tracking-wider text-slate-400 mb-2">
                            Live Per-Lift Capacity Discounts
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 font-mono text-[11px]">
                            {liftDiscounts.map((d) => (
                                <div key={d.lift} className="p-2 rounded bg-slate-950/80 border border-slate-800/80">
                                    <div className="flex justify-between font-bold">
                                        <span className="text-slate-300 truncate">{d.lift}</span>
                                        <span className={d.discount < 0.9 ? 'text-amber-300' : 'text-emerald-300'}>
                                            {(d.discount * 100).toFixed(1)}%
                                        </span>
                                    </div>
                                    <div className="text-[10px] text-slate-500 mt-0.5">
                                        PCr -{(d.weightedPcrDeficit * 100).toFixed(1)} · Met -{(d.weightedMetaDeficit * 100).toFixed(1)} · CNS -{(d.cnsDeficit * 100).toFixed(1)} · Str -{(d.weightedStructDeficit * 100).toFixed(1)}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
