import React, { useState, useEffect, useMemo } from 'react';
import { calculateE1RM, calculateCompetitive1RM, getLiftKey } from '../utils/helpers';
import { dbService } from '../services/db';
import { AppModal } from './ui/AppModal';

/**
 * OutlierScanner — One-time legacy data cleanup tool.
 * 
 * Lets users enter a known best set (Weight x Reps @ RPE) for corrupted exercises.
 * It displays the conservative (Brzycki) 1RM they are used to seeing on the social/PR dashboards,
 * but internally saves the optimization 1RM (Linear K=33) to the progression engine.
 * 
 * This permanently aligns the user's expectations with the engine's internal math,
 * preventing sudden jumps when logging sets.
 */
export function OutlierScanner({ user1RM, onApplyFixes, onClose }) {
    const K = 33;
    const [allLogs, setAllLogs] = useState([]);
    const [loading, setLoading] = useState(true);
    const [modalConfig, setModalConfig] = useState(null);

    useEffect(() => {
        let active = true;
        const loadAllLogs = async () => {
            try {
                // Get all logs in user history
                const logs = await dbService.getLogsByDateRange(0, Date.now() + 86400000);
                if (active) {
                    setAllLogs(logs);
                }
            } catch (e) {
                console.error("Failed to load logs for OutlierScanner:", e);
            } finally {
                if (active) {
                    setLoading(false);
                }
            }
        };
        loadAllLogs();
        return () => {
            active = false;
        };
    }, []);

    // Build exercise summary from logs
    const exerciseSummary = useMemo(() => {
        if (!allLogs || allLogs.length === 0) return [];

        const exercises = {};

        allLogs.forEach(log => {
            if (!log.exercise || !log.sets || log.sets.length === 0) return;
            if (log.type === 'run' || log.type === 'rest' || log.type === 'skip') return;

            const key = getLiftKey(log.exercise);
            if (!exercises[key]) {
                exercises[key] = { name: log.exercise, key, sessions: [] };
            }

            let sessionBest = 0;
            let bestSet = null;

            log.sets.forEach(s => {
                const w = Number(s.weight);
                const r = Number(s.reps);
                const rpe = Number(s.rpe) || 10;

                if (w > 0 && r > 0 && r <= 15) {
                    const e1rm = calculateE1RM(w, r, rpe, K);
                    if (e1rm > sessionBest) {
                        sessionBest = e1rm;
                        bestSet = { weight: w, reps: r, rpe };
                    }
                }
            });

            if (sessionBest > 0) {
                exercises[key].sessions.push({
                    timestamp: log.timestamp,
                    e1rm: Math.round(sessionBest * 10) / 10,
                    bestSet
                });
            }
        });

        return Object.values(exercises)
            .filter(e => e.sessions.length >= 1)
            .sort((a, b) => b.sessions.length - a.sessions.length);
    }, [allLogs]);

    // User-editable best sets
    const [corrections, setCorrections] = useState({});

    // Populate corrections state when exerciseSummary updates
    useEffect(() => {
        if (exerciseSummary.length > 0) {
            setCorrections(prev => {
                const next = { ...prev };
                let changed = false;
                exerciseSummary.forEach(ex => {
                    if (!next[ex.key]) {
                        next[ex.key] = { w: '', r: '', rpe: '10' };
                        changed = true;
                    }
                });
                return changed ? next : prev;
            });
        }
    }, [exerciseSummary]);

    const handleApply = () => {
        const newUser1RM = { ...user1RM };
        const changedKeys = new Set();
        const rawCorrections = {}; // Pass raw set data for lifetimeStats + MHE seeding

        Object.entries(corrections).forEach(([key, val]) => {
            const w = Number(val.w);
            const r = Number(val.r);
            const rpe = Number(val.rpe) || 10;

            if (w > 0 && r > 0) {
                // IMPORTANT: We must save the optimization e1RM (Linear K=33) to user1RM,
                // so that when the user performs this set in the app, intent matches implied perfectly.
                const optimizationPR = calculateE1RM(w, r, rpe, K);
                const current = user1RM[key] || 0;

                // Only apply if it's meaningfully different from what's stored
                if (Math.abs(optimizationPR - current) > 1.0) {
                    newUser1RM[key] = Math.round(optimizationPR * 100) / 100;
                    changedKeys.add(key);
                    rawCorrections[key] = { weight: w, reps: r, rpe, optimizationE1RM: optimizationPR };
                }
            }
        });

        if (changedKeys.size === 0) {
            setModalConfig({
                title: "NO CHANGES DETECTED",
                description: "Enter a weight and reps for exercises that need baseline correction before applying calibrations.",
                type: "warning",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
            return;
        }

        const fakeTimestamps = new Set();
        allLogs.forEach(l => {
            if (changedKeys.has(getLiftKey(l.exercise))) {
                fakeTimestamps.add(l.timestamp);
            }
        });

        onApplyFixes(newUser1RM, fakeTimestamps, rawCorrections);
    };

    const formatDate = (ts) => {
        const d = new Date(ts);
        return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
    };

    return (
        <div className="fixed inset-0 bg-black/90 z-50 flex items-center justify-center p-4 animate-fade-in">
            <div className="bg-slate-950 border border-slate-800 w-full max-w-lg max-h-[85vh] flex flex-col">
                <div className="p-5 border-b border-slate-800 flex-shrink-0">
                    <div className="flex items-center justify-between mb-1">
                        <h2 className="text-lg font-black text-white uppercase tracking-tight">PR Calibration</h2>
                        <button onClick={onClose} className="text-slate-500 hover:text-white text-xl font-bold px-2">✕</button>
                    </div>
                    <p className="text-[10px] text-slate-500 leading-relaxed">
                        Enter your ACTUAL best recent set (e.g., 100kg x 10 @ RPE 10).
                        The app will calculate your true baseline and reset the progression engine to match it.
                    </p>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {loading ? (
                        <div className="text-center py-16">
                            <p className="text-sm text-slate-400 animate-pulse">Scanning database...</p>
                        </div>
                    ) : exerciseSummary.length === 0 ? (
                        <div className="text-center py-16">
                            <p className="text-sm text-slate-400">No exercise data found.</p>
                        </div>
                    ) : (
                        exerciseSummary.map(ex => {
                            const currentStoredOpt = user1RM[ex.key] || 0;
                            
                            const w = Number(corrections[ex.key]?.w) || 0;
                            const r = Number(corrections[ex.key]?.r) || 0;
                            const rpe = Number(corrections[ex.key]?.rpe) || 10;

                            const isEntered = w > 0 && r > 0;
                            
                            // Calculate both views
                            const optE1RM = isEntered ? calculateE1RM(w, r, rpe, K) : 0;
                            const brzyckiE1RM = isEntered ? calculateCompetitive1RM(w, r) : 0;
                            
                            const isChanged = isEntered && Math.abs(optE1RM - currentStoredOpt) > 1.0;
                            const isDangerous = currentStoredOpt > 0 && optE1RM > 0 && currentStoredOpt > optE1RM * 1.05;

                            const sortedSessions = [...ex.sessions].sort((a, b) => b.timestamp - a.timestamp);
                            const recentSession = sortedSessions[0];

                            return (
                                <div
                                    key={ex.key}
                                    className={`p-3 border transition-all ${
                                        isDangerous
                                            ? 'border-amber-700/50 bg-amber-950/10'
                                            : isChanged
                                                ? 'border-emerald-800/50 bg-emerald-950/10'
                                                : 'border-slate-800/50 bg-slate-900/20'
                                    }`}
                                >
                                    <div className="flex items-center justify-between mb-2">
                                        <div className="flex-1 min-w-0">
                                            <span className="text-xs font-bold text-white truncate block">{ex.name}</span>
                                            <span className="text-[9px] text-slate-600">
                                                {ex.sessions.length} sessions · Last: {formatDate(recentSession?.timestamp)}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-[1fr_auto_2fr_1fr] gap-3 items-end">
                                        {/* Current stored value */}
                                        <div>
                                            <div className="text-[9px] text-slate-600 uppercase tracking-wider mb-1">Stored PR</div>
                                            <div className={`text-sm font-mono font-bold ${isDangerous ? 'text-red-400' : 'text-slate-400'}`}>
                                                {currentStoredOpt > 0 ? `${Math.round(currentStoredOpt)}kg` : '—'}
                                            </div>
                                        </div>

                                        <div className="text-slate-700 text-lg mb-0.5">→</div>

                                        {/* Correction Inputs */}
                                        <div className="flex items-center gap-1">
                                            <div className="flex-1">
                                                <div className="text-[9px] text-slate-600 uppercase tracking-wider mb-1 text-center">Wt</div>
                                                <input
                                                    type="number"
                                                    value={corrections[ex.key]?.w || ''}
                                                    onChange={e => setCorrections(prev => ({ ...prev, [ex.key]: { ...prev[ex.key], w: e.target.value } }))}
                                                    placeholder="0"
                                                    className="w-full bg-slate-900 border-b-2 border-slate-700 focus:border-amber-500 p-1.5 text-white text-xs font-mono text-center focus:outline-none"
                                                />
                                            </div>
                                            <span className="text-slate-600 text-xs mt-3">x</span>
                                            <div className="flex-[0.8]">
                                                <div className="text-[9px] text-slate-600 uppercase tracking-wider mb-1 text-center">Rep</div>
                                                <input
                                                    type="number"
                                                    value={corrections[ex.key]?.r || ''}
                                                    onChange={e => setCorrections(prev => ({ ...prev, [ex.key]: { ...prev[ex.key], r: e.target.value } }))}
                                                    placeholder="0"
                                                    className="w-full bg-slate-900 border-b-2 border-slate-700 focus:border-amber-500 p-1.5 text-white text-xs font-mono text-center focus:outline-none"
                                                />
                                            </div>
                                            <span className="text-slate-600 text-xs mt-3">@</span>
                                            <div className="flex-[0.8]">
                                                <div className="text-[9px] text-slate-600 uppercase tracking-wider mb-1 text-center">RPE</div>
                                                <input
                                                    type="number"
                                                    value={corrections[ex.key]?.rpe || ''}
                                                    onChange={e => setCorrections(prev => ({ ...prev, [ex.key]: { ...prev[ex.key], rpe: e.target.value } }))}
                                                    className="w-full bg-slate-900 border-b-2 border-slate-700 focus:border-amber-500 p-1.5 text-white text-xs font-mono text-center focus:outline-none"
                                                />
                                            </div>
                                        </div>

                                        {/* Output Display */}
                                        <div className="text-right">
                                            <div className="text-[9px] text-emerald-500/80 uppercase tracking-wider mb-1">Proj. 1RM</div>
                                            <div className="text-sm font-mono font-bold text-emerald-400">
                                                {isEntered ? `${Math.round(brzyckiE1RM)}kg` : '—'}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Warning if inflated */}
                                    {isDangerous && (
                                        <div className="mt-3 text-[9px] text-amber-500/80 flex items-center gap-1 bg-amber-950/30 p-2 rounded">
                                            <span>⚠</span>
                                            <span>
                                                Stored PR is {Math.round((currentStoredOpt / optE1RM - 1) * 100)}% higher than this set. It will be downgraded safely.
                                            </span>
                                        </div>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>

                <div className="p-4 border-t border-slate-800 flex-shrink-0 space-y-3">
                    <button
                        onClick={handleApply}
                        className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-black text-xs font-black uppercase tracking-widest transition-all"
                    >
                        Apply Calibrations
                    </button>
                    <p className="text-[9px] text-slate-600 text-center">
                        This aligns your progression engine mathematically with the sets you enter. Logs are preserved.
                    </p>
                </div>
            </div>
            {modalConfig && (
                <AppModal
                    isOpen={!!modalConfig}
                    title={modalConfig.title}
                    description={modalConfig.description}
                    type={modalConfig.type || 'info'}
                    details={modalConfig.details}
                    confirmText={modalConfig.confirmText}
                    cancelText={modalConfig.cancelText}
                    onConfirm={modalConfig.onConfirm}
                    onCancel={() => {
                        if (modalConfig.onCancel) modalConfig.onCancel();
                        setModalConfig(null);
                    }}
                />
            )}
        </div>
    );
}
