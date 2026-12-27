import React, { useMemo } from 'react';
import { getLiftKey, getLiftFamily, calculateCompetitive1RM, formatLiftDisplayName, isTrueCoreSBD } from '../utils/helpers';
import { SCALAR_MATRIX } from '../utils/mhe/scalars';
import { Icons } from './Icons';

export function PRDashboard({ logs = [], kBase, lifetimeStats = {} }) {
    const prs = useMemo(() => {
        const liftPRs = {};
        const runPRs = {
            maxDistance: 0,
            bestPace: Infinity,
            bestPaceLog: null
        };

        const ENDURANCE_MODALITIES = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];

        const parsePace = (p) => {
            if (!p) return null;
            if (typeof p === 'number' && !isNaN(p) && p > 0) return p;
            if (typeof p === 'string') {
                const clean = p.replace('/km', '').trim();
                const parts = clean.split(':');
                if (parts.length === 2) {
                    const m = parseFloat(parts[0]);
                    const s = parseFloat(parts[1]);
                    if (!isNaN(m) && !isNaN(s)) return m + s / 60;
                }
                const num = parseFloat(clean);
                return (!isNaN(num) && num > 0) ? num : null;
            }
            return null;
        };

        const CORE_SBD_FAMILIES = new Set(['squat', 'bench', 'deadlift', 'ohp']);

        // 1. Seed with persistent lifetimeStats (if available), sanitizing legacy reverse-fatigue & machine press artifacts
        if (lifetimeStats && typeof lifetimeStats === 'object') {
            Object.entries(lifetimeStats).forEach(([key, val]) => {
                const strictKey = getLiftKey(key);
                const sourceExercise = (val && typeof val === 'object') ? (val.exercise || val.name || key) : key;

                // Quarantine check: If seeding a core SBD family slot, verify the underlying exercise is a true barbell SBD lift
                if (CORE_SBD_FAMILIES.has(key) || CORE_SBD_FAMILIES.has(strictKey)) {
                    const targetFamily = CORE_SBD_FAMILIES.has(key) ? key : strictKey;
                    // If the stored object came from a non-barbell movement (e.g. Machine Chest Press), skip seeding the SBD slot
                    if (!isTrueCoreSBD(sourceExercise, targetFamily)) {
                        return;
                    }
                }

                let e1rm = 0;
                if (val && typeof val === 'object') {
                    const w = Number(val.weight) || 0;
                    const r = Number(val.reps) || 0;
                    if (w > 0 && r > 0 && r <= 20) {
                        // Recompute strictly from raw weight & reps via Brzycki so legacy artifacts are purged
                        e1rm = calculateCompetitive1RM(w, r);
                    } else {
                        e1rm = Number(val.e1rm || val.weight || 0);
                    }
                } else {
                    e1rm = Number(val || 0);
                }

                if (e1rm > 0) {
                    const rounded = Math.round(e1rm * 10) / 10;
                    const normalizedKey = CORE_SBD_FAMILIES.has(strictKey) && isTrueCoreSBD(sourceExercise, strictKey)
                        ? strictKey
                        : key;
                    const prev = liftPRs[normalizedKey]?.weight || 0;
                    if (rounded > prev) {
                        liftPRs[normalizedKey] = {
                            weight: rounded,
                            displayName: formatLiftDisplayName(normalizedKey, sourceExercise)
                        };
                    }
                }
            });
        }

        // 2. Scan logs for personal records
        (logs || []).forEach(log => {
            if (log.isExcluded) return;
            const isEndurance = ENDURANCE_MODALITIES.includes(log.type) || !!log.isRun;
            const isRunType = log.type === 'run' || (log.exercise && /run|jog|sprint|treadmill|5k|10k/i.test(log.exercise));

            if (isRunType) {
                const dist = Number(log.distance || log.sets?.[0]?.distance || log.sets?.[0]?.weight || 0);
                if (dist > runPRs.maxDistance) runPRs.maxDistance = dist;
                
                const rawPace = log.pace || log.avgPace || log.sets?.[0]?.pace || log.sets?.[0]?.avgPace;
                let paceNum = parsePace(rawPace);
                if (!paceNum && dist > 0) {
                    const dur = Number(log.duration || log.sets?.[0]?.duration || log.sets?.[0]?.reps || 0);
                    if (dur > 0) paceNum = dur / dist;
                }

                if (paceNum && paceNum < runPRs.bestPace) {
                    runPRs.bestPace = paceNum;
                    runPRs.bestPaceLog = log;
                }
            } else if (!isEndurance && log.sets && Array.isArray(log.sets)) {
                const exKey = getLiftKey(log.exercise);
                const familyKey = getLiftFamily(exKey);

                // Track best Estimated 1RM — use Brzycki competitive formula for all displays under Lifetime/PRs
                const validSets = log.sets.filter(s => Number(s.weight) > 0 && Number(s.reps) > 0 && Number(s.reps) <= 20);
                if (validSets.length > 0) {
                    const maxE1RM = Math.max(...validSets.map(s => calculateCompetitive1RM(s.weight, s.reps)));
                    const roundedE1RM = Math.round(maxE1RM * 10) / 10;

                    // 1. Update EXACT variation PR (for "Other Maxes" list)
                    const prevExactWeight = typeof liftPRs[exKey] === 'object' ? liftPRs[exKey].weight : (liftPRs[exKey] || 0);
                    if (roundedE1RM > prevExactWeight) {
                        liftPRs[exKey] = {
                            weight: roundedE1RM,
                            displayName: formatLiftDisplayName(exKey, log.exercise)
                        };
                    }

                    // 2. Update FAMILY PR (for SBD cards)
                    // Strict Qualification: Only allow true competition/barbell SBD lifts or calibrated harder barbell variants
                    if (CORE_SBD_FAMILIES.has(familyKey) && isTrueCoreSBD(log.exercise, familyKey)) {
                        const config = SCALAR_MATRIX[exKey];
                        if (!config || config.scalar <= 1.0) {
                            const prevFamilyWeight = typeof liftPRs[familyKey] === 'object' ? liftPRs[familyKey].weight : (liftPRs[familyKey] || 0);
                            if (roundedE1RM > prevFamilyWeight) {
                                liftPRs[familyKey] = {
                                    weight: roundedE1RM,
                                    displayName: formatLiftDisplayName(familyKey, familyKey)
                                };
                            }
                        }
                    }
                }
            }
        });

        return { liftPRs, runPRs };
    }, [logs, lifetimeStats]);

    const formatPace = (pace) => {
        if (!pace || pace === Infinity) return '--:--';
        if (typeof pace === 'string' && pace.includes(':')) return pace;
        const mins = Math.floor(pace);
        const secs = Math.round((pace - mins) * 60);
        return `${mins}:${secs.toString().padStart(2, '0')}`;
    };

    const mainLifts = ['Squat', 'Bench Press', 'Deadlift', 'Overhead Press'];
    const SBD_EXCLUDED_KEYS = useMemo(() => new Set([
        'squat', 'bench', 'deadlift', 'overheadpress', 'ohp',
        'overhead_press', 'bench_press', 'barbell_bench', 'back_squat', 'pull'
    ]), []);

    const otherLifts = useMemo(() => {
        return Object.entries(prs.liftPRs)
            .filter(([k]) => !SBD_EXCLUDED_KEYS.has(k))
            .map(([key, data]) => {
                const weight = typeof data === 'object' ? data.weight : data;
                const displayName = typeof data === 'object' && data.displayName 
                    ? data.displayName 
                    : formatLiftDisplayName(key);
                return { key, displayName, weight };
            })
            .sort((a, b) => b.weight - a.weight);
    }, [prs.liftPRs, SBD_EXCLUDED_KEYS]);

    return (
        <div className="space-y-4 animate-fade-in">
            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest flex items-center gap-2">
                <Icons.Check size={14} className="text-green-400" /> Personal Records
            </h3>

            <div className="grid grid-cols-2 gap-3">
                {mainLifts.map(lift => {
                    const liftKey = getLiftKey(lift);
                    const prEntry = prs.liftPRs[liftKey];
                    const weight = typeof prEntry === 'object' ? prEntry.weight : prEntry;
                    return (
                        <div key={lift} className="glass-panel p-3 rounded-xl border border-white/5 bg-slate-900/40">
                            <div className="text-[10px] text-slate-500 font-bold uppercase mb-1">{lift}</div>
                            <div className="text-lg font-bold text-white">
                                {weight ? `${weight}kg` : '--'}
                            </div>
                        </div>
                    );
                })}

                <div className="glass-panel p-3 rounded-xl border border-blue-500/10 bg-blue-500/5">
                    <div className="text-[10px] text-blue-400 font-bold uppercase mb-1">Longest Run</div>
                    <div className="text-lg font-bold text-white">
                        {prs.runPRs.maxDistance ? `${prs.runPRs.maxDistance.toFixed(2)}km` : '--'}
                    </div>
                </div>

                <div className="glass-panel p-3 rounded-xl border border-blue-500/10 bg-blue-500/5">
                    <div className="text-[10px] text-blue-400 font-bold uppercase mb-1">Best Pace</div>
                    <div className="text-lg font-bold text-white">
                        {prs.runPRs.bestPace !== Infinity ? `${formatPace(prs.runPRs.bestPace)}/km` : '--'}
                    </div>
                </div>
            </div>

            {/* Other Lifts (discovered in history) - Filter out the main SBD keys and show clean titles */}
            {otherLifts.length > 0 && (
                <div className="pt-2">
                    <div className="text-[10px] text-slate-500 font-bold uppercase tracking-wider mb-2">Other Maxes</div>
                    <div className="flex flex-wrap gap-2">
                        {otherLifts.map(({ key, displayName, weight }) => (
                            <div key={key} className="px-2.5 py-1.5 rounded-lg text-xs bg-slate-800/50 border border-white/5 text-slate-300 shadow-sm flex items-center gap-1.5 hover:border-slate-700 transition-colors">
                                <span className="font-semibold text-slate-300">{displayName}:</span>
                                <span className="font-bold text-white font-mono">{weight}kg</span>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}
