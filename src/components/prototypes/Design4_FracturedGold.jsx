import React, { useState } from 'react';
import { Icons } from '../Icons';

export default function Design4_FracturedGold() {
    const [isExpanded, setIsExpanded] = useState(true);

    const lift = { name: "Barbell Deadlift", sets: 3, defaultReps: 5 };
    const sets = [
        { id: 1, type: 'normal', weight: 140, reps: 5, rpe: 8 },
        { id: 2, type: 'normal', weight: 140, reps: 5, rpe: 8.5 },
        { id: 3, type: 'normal', weight: 145, reps: 4, rpe: 9.5 }
    ];

    // Colors matching "Fractured Gold Obsidian"
    // Extremely dark, sharp pure blacks with aggressive, thin, bright copper/gold highlights
    const bgOuter = "#000000"; // Pure black
    const bgCard = "#080808";  // Barely visible black
    const bgInput = "#030303"; // Ultra deep cut
    const borderDark = "#1A1A1A";
    const borderGold = "#C5832B"; // Sharp copper/gold
    const textMuted = "#555555";
    const textMain = "#EAEAEA";

    return (
        <div className="w-full max-w-md mx-auto my-8 font-sans p-4 rounded-3xl" style={{ backgroundColor: bgOuter }}>
            <h2 style={{ color: borderGold }} className="font-semibold mb-6 text-[10px] tracking-[0.3em] uppercase text-center">Design 4: Fractured Gold</h2>

            <div className={`relative rounded-none transition-all duration-500 overflow-hidden ${isExpanded ? 'shadow-[0_20px_60px_rgba(0,0,0,1)]' : 'shadow-none'}`}
                style={{ backgroundColor: bgCard, border: `1px solid ${borderDark}`, borderRight: `2px solid ${borderGold}` }}>

                {/* Header Area */}
                <div className="p-6 cursor-pointer relative z-10 flex justify-between items-center"
                    style={{ borderBottom: `1px solid ${borderDark}` }} onClick={() => setIsExpanded(!isExpanded)}>
                    <div className="flex flex-col gap-1 text-left">
                        <h3 className="text-[24px] font-bold tracking-tight leading-none uppercase" style={{ color: textMain }}>{lift.name}</h3>
                        <div className="text-[12px] font-bold tracking-[0.2em] uppercase" style={{ color: textMuted }}>
                            {lift.sets} Sets / {lift.defaultReps} Reps
                        </div>
                    </div>
                    <div className={`h-8 w-8 rounded-none flex items-center justify-center transition-all duration-300`}
                        style={{ backgroundColor: bgInput, border: `1px solid ${borderDark}`, color: borderGold, transform: isExpanded ? 'rotate(90deg)' : 'rotate(0deg)' }}>
                        <Icons.ChevronRight size={16} />
                    </div>
                </div>

                {/* Body Area */}
                <div className={`transition-all duration-500 ease-in-out relative z-10 ${isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}
                    style={{ backgroundColor: bgOuter }}>
                    <div className="p-6 space-y-4">

                        {sets.map((set, i) => (
                            <div key={set.id} className="p-4 rounded-none transition-all group"
                                style={{ backgroundColor: bgCard, border: `1px solid ${borderDark}`, borderLeft: `2px solid transparent` }}
                                onMouseEnter={(e) => e.currentTarget.style.borderLeftColor = borderGold}
                                onMouseLeave={(e) => e.currentTarget.style.borderLeftColor = 'transparent'}>

                                <div className="text-[11px] font-bold mb-3 uppercase tracking-widest" style={{ color: textMuted }}>Set 0{i + 1}</div>

                                <div className="flex items-center gap-4">
                                    <div className="h-10 w-10 shrink-0 rounded-none flex items-center justify-center shadow-[inset_0_0_10px_rgba(0,0,0,1)]"
                                        style={{ backgroundColor: bgInput, border: `1px solid ${borderDark}` }}>
                                        <Icons.Dumbbell size={18} style={{ color: textMuted }} className="group-hover:text-[#C5832B] transition-colors" />
                                    </div>

                                    <div className="flex-1 flex gap-2">
                                        <div className="flex-1 relative">
                                            <div className="text-[9px] uppercase tracking-[0.2em] mb-1 px-1 font-bold" style={{ color: textMuted }}>Weight</div>
                                            <input type="number" defaultValue={set.weight}
                                                className="w-full rounded-none py-2 px-2 text-center font-bold text-[15px] focus:outline-none transition-all"
                                                style={{ backgroundColor: bgInput, border: `1px solid ${borderDark}`, color: textMain }} />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[9px] uppercase tracking-[0.2em] mb-1 px-1 font-bold" style={{ color: textMuted }}>Reps</div>
                                            <input type="number" defaultValue={set.reps}
                                                className="w-full rounded-none py-2 px-2 text-center font-bold text-[15px] focus:outline-none transition-all"
                                                style={{ backgroundColor: bgInput, border: `1px solid ${borderDark}`, color: textMain }} />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[9px] uppercase tracking-[0.2em] mb-1 px-1 font-bold" style={{ color: borderGold }}>RPE</div>
                                            <input type="number" defaultValue={set.rpe}
                                                className="w-full rounded-none py-2 px-2 text-center font-bold text-[15px] focus:outline-none transition-all focus:ring-1"
                                                style={{ backgroundColor: bgInput, border: `1px solid ${borderGold}`, color: textMain, '--tw-ring-color': borderGold }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <button className="w-full mt-2 py-4 rounded-none font-bold text-[11px] uppercase tracking-[0.2em] transition-all flex items-center justify-center gap-2 hover:bg-[#0A0A0A]"
                            style={{ backgroundColor: bgInput, border: `1px solid ${borderDark}`, borderBottom: `2px solid ${borderGold}`, color: textMain }}>
                            <Icons.Plus size={14} style={{ color: borderGold }} /> Add Next Set
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
