import React from 'react';
import { Icons } from '../Icons';
import { REST_PRESETS } from '../../utils/fatigue/biologicalBudgets';

/**
 * Shared compact Rest Interval Target selector rendered in ExerciseCard, SupersetCard, and Settings.
 * Selecting a duration overrides working-set rest targets (warmups/drops/myo keep biological targets)
 * and immediately adapts subsequent weight/rep prescriptions and the recovery clock target.
 */
export function RestTargetBar({ value = null, globalDefault = null, onSelect, onSetDefault = null, compact = true }) {
    const activeVal = value ?? null;
    const savedGlobal = globalDefault ?? null;
    const differsFromDefault = Boolean(onSetDefault) && activeVal !== savedGlobal;

    return (
        <div
            className={`flex flex-wrap items-center justify-between gap-2 ${
                compact
                    ? 'mb-3 px-2.5 py-2 rounded-lg bg-slate-950/60 border border-slate-800/80'
                    : 'gap-3'
            }`}
            onClick={(e) => e.stopPropagation()}
        >
            <div className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                <Icons.Clock size={12} className="text-emerald-400 shrink-0" />
                <span>Rest Target</span>
                {differsFromDefault && (
                    <button
                        type="button"
                        onClick={() => onSetDefault(activeVal)}
                        className="ml-1 px-1.5 py-0.5 rounded bg-emerald-950/80 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-900/80 text-[9px] font-bold uppercase tracking-wide transition-colors cursor-pointer"
                        title="Save this rest target as your default across workouts"
                    >
                        Set Default
                    </button>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-1">
                {REST_PRESETS.map((preset) => {
                    const isActive = activeVal === preset.value;
                    return (
                        <button
                            key={preset.label}
                            type="button"
                            onClick={() => onSelect(preset.value)}
                            className={`px-2 py-1 rounded text-[11px] font-mono font-bold border transition-colors cursor-pointer ${
                                isActive
                                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                    : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                            }`}
                        >
                            {preset.label}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}

