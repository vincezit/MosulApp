import React, { useState } from 'react';
import { Icons } from './Icons';

export function ReadinessModal({ onSave, onClose, onDontAskAgain }) {
    const [sleep, setSleep] = useState(3);
    const [stress, setStress] = useState(3);

    const handleSubmit = () => {
        onSave({
            sleep,
            stress,
            timestamp: Date.now()
        });
    };

    const renderSlider = (label, val, setVal, badLabel, goodLabel, inverse = false) => (
        <div className="mb-6">
            <div className="flex justify-between items-end mb-2">
                <label className="text-slate-300 font-bold text-sm uppercase tracking-wider">{label}</label>
                <div className={`text-xl font-bold ${(inverse ? val === 1 : val === 5) ? 'text-green-400' :
                    (inverse ? val === 5 : val === 1) ? 'text-red-400' : 'text-blue-400'
                    }`}>{val}/5</div>
            </div>
            <input
                type="range"
                min="1"
                max="5"
                step="1"
                value={val}
                onChange={(e) => setVal(Number(e.target.value))}
                className="w-full h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-blue-500"
            />
            <div className="flex justify-between text-[10px] text-slate-500 mt-2 font-mono uppercase">
                <span>{badLabel}</span>
                <span>{goodLabel}</span>
            </div>
        </div>
    );

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 backdrop-blur-sm p-4 animate-fade-in">
            <div className="bg-slate-900 border border-slate-700 rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl relative">
                <div className="p-6">
                    <div className="text-center mb-6">
                        <div className="w-12 h-12 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center mx-auto mb-3">
                            <Icons.Activity className="w-6 h-6" />
                        </div>
                        <h2 className="text-xl font-bold text-white">Daily Check-In</h2>
                        <p className="text-sm text-slate-400 mt-1">Adjust today's training based on your recovery.</p>
                    </div>

                    {renderSlider("Sleep Quality", sleep, setSleep, "Insomnia", "Restful", false)}
                    {renderSlider("Life Stress", stress, setStress, "Zen", "Overwhelmed", true)}

                    <button
                        onClick={handleSubmit}
                        className="w-full bg-blue-600 hover:bg-blue-500 text-white py-3.5 rounded-xl font-bold text-sm tracking-wide transition-all shadow-lg shadow-blue-900/20 flex items-center justify-center gap-2 mt-4 cursor-pointer"
                    >
                        Save & Optimize <Icons.Check />
                    </button>

                    <button
                        onClick={() => onSave({ sleep: 3, stress: 3, timestamp: Date.now() })}
                        className="w-full text-slate-400 hover:text-white py-2.5 mt-2 text-xs transition-colors cursor-pointer"
                    >
                        Skip Today (Assume Normal)
                    </button>

                    <button
                        onClick={onDontAskAgain}
                        className="w-full text-slate-500 hover:text-slate-300 py-1.5 mt-1 text-[11px] font-medium transition-colors cursor-pointer"
                    >
                        Don't ask again
                    </button>
                </div>
            </div>
        </div>
    );
}
