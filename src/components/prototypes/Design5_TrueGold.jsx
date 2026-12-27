import React, { useState } from 'react';
import { Icons } from '../Icons';

export default function Design5_TrueGold() {
    const [isExpanded, setIsExpanded] = useState(true);

    const lift = { name: "Barbell Deadlift", sets: 3, defaultReps: 5 };
    const sets = [
        { id: 1, type: 'normal', weight: 140, reps: 5, rpe: 8 },
        { id: 2, type: 'normal', weight: 140, reps: 5, rpe: 8.5 },
        { id: 3, type: 'normal', weight: 145, reps: 4, rpe: 9.5 }
    ];

    // Colors matching "Fluid Gold Marble" but upgraded for TRUE metallic shine
    const bgOuter = "#08090A";
    const bgCard = "#111419";
    const bgInput = "#0B0E12";

    // The secret to true digital gold is high-contrast gradients, not flat colors.
    // It needs bright highlights (almost white/cream) and deep shadows (brown/bronze).
    const goldGradient = "linear-gradient(135deg, #a67c00 0%, #bf953f 20%, #fcf6ba 40%, #b38728 60%, #fbf5b7 80%, #aa771c 100%)";
    const goldGradientSubtle = "linear-gradient(to right, rgba(191,149,63,0.1), rgba(252,246,186,0.3), rgba(179,135,40,0.1))";

    // For flat elements where gradient isn't possible, use the brightest highlight color
    const goldHighlight = "#fcf6ba";

    const textMuted = "#8A8D93";
    const textMain = "#F2F3F5";

    return (
        <div className="w-full max-w-md mx-auto my-8 font-sans p-4 rounded-3xl" style={{ backgroundColor: bgOuter }}>

            {/* Gradient Text for Title */}
            <h2 className="font-bold mb-6 text-xs tracking-[0.3em] uppercase text-center"
                style={{
                    background: goldGradient,
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    textShadow: '0 0 20px rgba(252,246,186,0.2)'
                }}>
                Design 5: True Gold
            </h2>

            <div className={`relative rounded-2xl transition-all duration-500 border overflow-hidden ${isExpanded ? 'shadow-[0_20px_60px_rgba(0,0,0,1)]' : 'shadow-md'}`}
                style={{ backgroundColor: bgCard, borderColor: 'rgba(252,246,186,0.15)' }}>

                {/* Thick, shiny gold top highlight instead of a flat border */}
                <div className="absolute top-0 left-0 w-full h-[2px]" style={{ background: goldGradient }}></div>

                {/* Header Area */}
                <div className="p-6 cursor-pointer relative z-10 flex justify-between items-center border-b"
                    style={{ borderColor: 'rgba(252,246,186,0.1)' }} onClick={() => setIsExpanded(!isExpanded)}>
                    <div className="flex flex-col gap-1 text-left">
                        <h3 className="text-[24px] font-bold tracking-tight leading-none" style={{ color: textMain }}>{lift.name}</h3>
                        <div className="text-[14px] font-medium tracking-wide" style={{ color: textMuted }}>
                            {lift.sets} Sets / {lift.defaultReps} Reps
                        </div>
                    </div>

                    {/* Glowing, gradient button */}
                    <div className={`h-10 w-10 border rounded-full flex items-center justify-center transition-all duration-500 shadow-[0_0_15px_rgba(191,149,63,0.3)]`}
                        style={{
                            background: goldGradientSubtle,
                            borderColor: 'rgba(252,246,186,0.4)',
                            transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)'
                        }}>
                        <Icons.ChevronRight size={18} style={{ color: goldHighlight }} />
                    </div>
                </div>

                {/* Body Area */}
                <div className={`transition-all duration-500 ease-in-out relative z-10 ${isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}
                    style={{ backgroundColor: bgOuter }}>
                    <div className="p-6 space-y-5">

                        {sets.map((set, i) => (
                            <div key={set.id} className="rounded-xl p-4 border"
                                style={{ backgroundColor: bgCard, borderColor: 'rgba(252,246,186,0.1)' }}>

                                <div className="text-[13px] font-medium mb-3 flex items-center gap-2">
                                    <div className="h-2 w-2 rounded-full" style={{ background: goldGradient, boxShadow: `0 0 8px ${goldHighlight}` }}></div>
                                    <span style={{ color: textMain }}>Set 0{i + 1}</span>
                                </div>

                                <div className="flex items-center gap-4">
                                    <div className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center border"
                                        style={{ backgroundColor: bgInput, borderColor: 'rgba(252,246,186,0.1)' }}>
                                        <Icons.Dumbbell size={18} style={{ color: goldHighlight, opacity: 0.7 }} />
                                    </div>

                                    <div className="flex-1 flex gap-2">
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>Weight</div>
                                            <input type="number" defaultValue={set.weight}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] outline-none transition-all placeholder-opacity-40"
                                                style={{ backgroundColor: bgInput, borderColor: 'rgba(252,246,186,0.1)', color: textMain, borderWidth: '1px' }} />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>Reps</div>
                                            <input type="number" defaultValue={set.reps}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] outline-none transition-all placeholder-opacity-40"
                                                style={{ backgroundColor: bgInput, borderColor: 'rgba(252,246,186,0.1)', color: textMain, borderWidth: '1px' }} />
                                        </div>
                                        <div className="flex-1 relative group">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1 font-bold"
                                                style={{
                                                    background: goldGradient,
                                                    WebkitBackgroundClip: 'text',
                                                    WebkitTextFillColor: 'transparent'
                                                }}>
                                                RPE
                                            </div>
                                            <input type="number" defaultValue={set.rpe}
                                                className="w-full rounded-lg py-2 px-2 text-center font-bold text-[15px] outline-none transition-all placeholder-opacity-40 shadow-[0_0_10px_rgba(191,149,63,0.15)] focus:shadow-[0_0_20px_rgba(252,246,186,0.3)]"
                                                style={{ backgroundColor: '#181A20', borderColor: 'rgba(252,246,186,0.4)', color: goldHighlight, borderWidth: '1px' }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <button className="relative w-full mt-2 py-4 rounded-xl font-bold text-[13px] uppercase tracking-widest transition-all flex items-center justify-center gap-2 shadow-[0_5px_20px_rgba(191,149,63,0.2)] hover:shadow-[0_5px_30px_rgba(252,246,186,0.4)] hover:brightness-110 overflow-hidden group">

                            {/* Animated Metallic Shimmer on Button */}
                            <div className="absolute inset-0 opacity-100 transition-opacity" style={{ background: goldGradient }}></div>

                            {/* Inner dark overlay so text is readable, but edges glow */}
                            <div className="absolute inset-[1px] rounded-xl z-0" style={{ backgroundColor: bgInput }}></div>

                            <div className="relative z-10 flex items-center gap-2"
                                style={{
                                    background: goldGradient,
                                    WebkitBackgroundClip: 'text',
                                    WebkitTextFillColor: 'transparent'
                                }}>
                                <Icons.Plus size={16} style={{ color: goldHighlight }} />
                                <span>Add Next Set</span>
                            </div>
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
