import React, { useState } from 'react';
import { Icons } from '../Icons';

export function InfoTooltip({ text }) {
    const [isVisible, setIsVisible] = useState(false);

    return (
        <div
            className="group relative inline-block ml-1 align-middle z-40"
            onClick={(e) => {
                e.stopPropagation();
                setIsVisible(!isVisible);
            }}
            onMouseEnter={() => setIsVisible(true)}
            onMouseLeave={() => setIsVisible(false)}
        >
            <Icons.Info className="text-slate-500 cursor-help opacity-70 hover:opacity-100 w-4 h-4" />
            <div className={`${isVisible ? 'visible opacity-100' : 'invisible opacity-0'} absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-max max-w-[200px] p-2 bg-slate-800 text-xs text-slate-200 rounded shadow-lg border border-slate-700 z-[100] text-center pointer-events-none whitespace-normal transition-all duration-200`}>
                {text}
                <div className="absolute top-full left-1/2 -translate-x-1/2 border-4 border-transparent border-t-slate-800"></div>
            </div>
        </div>
    );
}

export function RPEInfoModal({ onClose }) {
    // If no onClose provided, try to find a way to close or just be a static info?
    // In the original code it used local state setters. 
    // We should probably accept an onClose prop.
    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in text-left" onClick={onClose}>
            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl" onClick={e => e.stopPropagation()}>
                <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50">
                    <h4 className="font-bold text-blue-400 uppercase tracking-widest text-sm flex items-center gap-2">
                        <Icons.Info size={16} /> RPE Intensity Scale
                    </h4>
                    <button onClick={onClose} className="text-slate-500 hover:text-white transition-colors">
                        <Icons.Close size={20} />
                    </button>
                </div>
                <div className="p-4 space-y-3 max-h-[70vh] overflow-y-auto">
                    {[
                        { rpe: 10, label: "Max Effort", desc: "No reps left in tank. Failure." },
                        { rpe: 9.5, label: "Near Max", desc: "Maybe 1 rep left, but questionable." },
                        { rpe: 9, label: "Very Hard", desc: "Definitely 1 rep left." },
                        { rpe: 8.5, label: "Hard", desc: "1-2 reps left." },
                        { rpe: 8, label: "Moderate", desc: "2 reps left. Good working weight." },
                        { rpe: 7.5, label: "Sub-max", desc: "2-3 reps left. Speed is brisk." },
                        { rpe: 7, label: "Light Work", desc: "3 reps left. Moving fast." },
                        { rpe: 6, label: "Warmup", desc: "4+ reps left. Easy." },
                    ].map((row) => (
                        <div key={row.rpe} className="flex items-start gap-3 border-b border-slate-800 last:border-0 pb-2 last:pb-0">
                            <div className={`text-lg font-black w-12 text-right ${row.rpe >= 9 ? 'text-red-500' : row.rpe >= 8 ? 'text-amber-500' : row.rpe >= 7 ? 'text-blue-400' : 'text-slate-500'}`}>{row.rpe}</div>
                            <div>
                                <div className="font-bold text-slate-200 text-sm">{row.label}</div>
                                <div className="text-xs text-slate-500">{row.desc}</div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        </div>
    );
}
