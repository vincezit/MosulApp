import React, { useState } from 'react';
import { Icons } from '../Icons';

export default function Design2_Obsidian() {
    const [isExpanded, setIsExpanded] = useState(true);

    const lift = { name: "Barbell Deadlift", sets: 3, defaultReps: 5 };
    const sets = [
        { id: 1, type: 'normal', weight: 140, reps: 5, rpe: 8 },
        { id: 2, type: 'normal', weight: 140, reps: 5, rpe: 8.5 },
        { id: 3, type: 'normal', weight: 145, reps: 4, rpe: 9.5 }
    ];

    // Colors matching "Obsidian Shards" image
    // Deep, slightly cool dark grays/blacks with icy slate accents
    const bgOuter = "#06080A"; // Deepest gap color
    const bgCard = "#11141A";  // Shard face color
    const bgInput = "#090B0F"; // Deeper cut color
    const borderDark = "#1E2430"; // Edge catch
    const textMuted = "#6B7A90";
    const textMain = "#D0D6E0";

    return (
        <div className="w-full max-w-md mx-auto my-8 font-sans p-4 rounded-3xl" style={{ backgroundColor: bgOuter }}>
            <h2 style={{ color: textMuted }} className="font-medium mb-6 text-xs tracking-widest uppercase text-center">Design 2: Obsidian Shards</h2>

            <div className={`relative rounded-2xl transition-all duration-500 overflow-hidden border ${isExpanded ? 'shadow-[0_15px_40px_rgba(0,0,0,0.8)]' : 'shadow-md'}`}
                style={{ backgroundColor: bgCard, borderColor: borderDark }}>

                {/* Header Area */}
                <div className="p-6 cursor-pointer relative z-10 flex justify-between items-center border-b"
                    style={{ borderColor: borderDark }} onClick={() => setIsExpanded(!isExpanded)}>
                    <div className="flex flex-col gap-1 text-left">
                        <h3 className="text-[24px] font-bold tracking-tight leading-none" style={{ color: textMain }}>{lift.name}</h3>
                        <div className="text-[14px] font-medium tracking-wide" style={{ color: textMuted }}>
                            {lift.sets} Sets / {lift.defaultReps} Reps
                        </div>
                    </div>
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-300 border ${isExpanded ? 'rotate-90' : ''}`}
                        style={{ backgroundColor: bgInput, borderColor: borderDark, color: textMuted }}>
                        <Icons.ChevronRight size={16} />
                    </div>
                </div>

                {/* Body Area */}
                <div className={`transition-all duration-500 ease-in-out relative z-10 ${isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}
                    style={{ backgroundColor: bgOuter }}>
                    <div className="p-6 space-y-5">

                        {sets.map((set, i) => (
                            <div key={set.id} className="rounded-xl p-4 border shadow-[inset_0_2px_4px_rgba(0,0,0,0.4)]"
                                style={{ backgroundColor: bgCard, borderColor: borderDark }}>

                                <div className="text-[13px] font-medium mb-3" style={{ color: textMain }}>Set 0{i + 1}</div>

                                <div className="flex items-center gap-4">
                                    <div className="h-10 w-10 shrink-0 rounded-xl flex items-center justify-center border"
                                        style={{ backgroundColor: bgInput, borderColor: borderDark }}>
                                        <Icons.Dumbbell size={18} style={{ color: textMuted }} />
                                    </div>

                                    <div className="flex-1 flex gap-2">
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>Weight</div>
                                            <input type="number" defaultValue={set.weight}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] focus:outline-none transition-all"
                                                style={{ backgroundColor: bgInput, borderColor: borderDark, color: textMain, borderWidth: '1px' }} />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>Reps</div>
                                            <input type="number" defaultValue={set.reps}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] focus:outline-none transition-all"
                                                style={{ backgroundColor: bgInput, borderColor: borderDark, color: textMain, borderWidth: '1px' }} />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] uppercase tracking-wider mb-1 px-1" style={{ color: textMuted }}>RPE</div>
                                            <input type="number" defaultValue={set.rpe}
                                                className="w-full rounded-lg py-2 px-2 text-center font-medium text-[15px] focus:outline-none transition-all"
                                                style={{ backgroundColor: bgInput, borderColor: borderDark, color: textMain, borderWidth: '1px' }} />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <button className="w-full mt-2 py-4 border rounded-xl font-medium text-[13px] transition-all flex items-center justify-center gap-2 hover:brightness-125"
                            style={{ backgroundColor: bgInput, borderColor: borderDark, color: textMain }}>
                            <Icons.Plus size={16} /> Add Next Set
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
