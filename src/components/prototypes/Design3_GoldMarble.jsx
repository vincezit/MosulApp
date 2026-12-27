import React, { useState } from 'react';
import { Icons } from '../Icons';

export default function Design3_GoldMarble() {
    const [isExpanded, setIsExpanded] = useState(true);

    const lift = { name: "Barbell Deadlift", sets: 3, defaultReps: 5 };
    const sets = [
        { id: 1, type: 'normal', weight: 140, reps: 5, rpe: 8 },
        { id: 2, type: 'normal', weight: 140, reps: 5, rpe: 8.5 },
        { id: 3, type: 'normal', weight: 145, reps: 4, rpe: 9.5 }
    ];

    // Colors matching "Fluid Gold Marble" image
    // Very dynamic, warm liquid blacks, scattered gold flecks, sweeping gold veins
    const bgOuter = "#08090A"; // Deep marble base
    const bgCard = "#111419";  // Slightly elevated marble
    const bgInput = "#0B0E12"; // Inner marble
    const borderGold = "rgba(212, 175, 55, 0.4)"; // Faded gold vein
    const borderSubtle = "rgba(212, 175, 55, 0.15)";
    const textMuted = "#8A8D93";
    const textMain = "#F2F3F5";
    const accentGold = "#D4AF37"; // Strong gold

    return (
        <div className="w-full max-w-md mx-auto my-8 font-sans p-4 rounded-3xl" style={{ backgroundColor: bgOuter }}>
            <h2 style={{ color: accentGold }} className="font-medium mb-6 text-xs tracking-widest uppercase text-center opacity-80">Design 3: Gold Marble</h2>

            {/* Simulated marble background texture behind the card */}
            <div className={`relative rounded-2xl transition-all duration-500 overflow-hidden border ${isExpanded ? 'shadow-[0_15px_50px_rgba(0,0,0,0.9)]' : 'shadow-md'}`}
                style={{ backgroundColor: bgCard, borderColor: borderSubtle }}>

                {/* Fluid gold top highlight */}
                <div className="absolute top-0 left-0 w-full h-[1px] bg-gradient-to-r from-transparent via-[#D4AF37] to-transparent opacity-60"></div>

                {/* Header Area */}
                <div className="p-6 cursor-pointer relative z-10 flex justify-between items-center border-b"
                    style={{ borderColor: borderSubtle }} onClick={() => setIsExpanded(!isExpanded)}>
                    <div className="flex flex-col gap-1 text-left">
                        <h3 className="text-[24px] font-bold tracking-tight leading-none" style={{ color: textMain }}>{lift.name}</h3>
                        <div className="text-[14px] font-medium tracking-wide" style={{ color: textMuted }}>
                            {lift.sets} Sets / {lift.defaultReps} Reps
                        </div>
                    </div>
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-300 border ${isExpanded ? 'rotate-90' : ''}`}
                        style={{ backgroundColor: bgInput, borderColor: borderSubtle, color: accentGold }}>
                        <Icons.ChevronRight size={16} />
                    </div>
                </div>

                {/* Body Area */}
                <div className={`transition-all duration-500 ease-in-out relative z-10 ${isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}
                    style={{ backgroundColor: bgOuter }}>
                    <div className="p-6 space-y-5">

                        {sets.map((set, i) => (
                            <div key={set.id} className="rounded-xl p-4 border"
                                style={{ backgroundColor: bgCard, borderColor: borderSubtle }}>

                                <div className="text-[13px] font-medium mb-3 flex items-center gap-2">
                                    <div className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: accentGold, boxShadow: `0 0 5px ${accentGold}` }}></div>
                                    <span style={{ color: textMain }}>Set 0{i + 1}</span>
                                </div>

                                <div className="flex items-center gap-4">
                                    <div className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center border"
                                        style={{ backgroundColor: bgInput, borderColor: borderSubtle }}>
                                        <Icons.Dumbbell size={18} style={{ color: accentGold, opacity: 0.8 }} />
                                    </div>

                                    <div className="flex-1 flex gap-2">
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>Weight</div>
                                            <input type="number" defaultValue={set.weight}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] outline-none transition-all placeholder-opacity-40 focus:ring-1"
                                                style={{ backgroundColor: bgInput, borderColor: borderSubtle, color: textMain, borderWidth: '1px', '--tw-ring-color': borderGold }} />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>Reps</div>
                                            <input type="number" defaultValue={set.reps}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] outline-none transition-all placeholder-opacity-40 focus:ring-1"
                                                style={{ backgroundColor: bgInput, borderColor: borderSubtle, color: textMain, borderWidth: '1px', '--tw-ring-color': borderGold }} />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>RPE</div>
                                            <input type="number" defaultValue={set.rpe}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] outline-none transition-all placeholder-opacity-40 focus:ring-1"
                                                style={{ backgroundColor: '#181A20', borderColor: borderGold, color: accentGold, borderWidth: '1px', boxShadow: `0 0 10px rgba(212,175,55,0.05)`, '--tw-ring-color': accentGold }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <button className="w-full mt-2 py-4 border rounded-xl font-medium text-[13px] transition-all flex items-center justify-center gap-2 hover:brightness-110 shadow-[0_5px_15px_rgba(212,175,55,0.1)] hover:shadow-[0_5px_20px_rgba(212,175,55,0.2)]"
                            style={{ backgroundColor: bgInput, borderColor: borderGold, color: accentGold }}>
                            <Icons.Plus size={16} /> Add Next Set
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
