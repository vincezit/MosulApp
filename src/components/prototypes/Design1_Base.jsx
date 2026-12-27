import React, { useState } from 'react';
import { Icons } from '../Icons';

export default function Design1_Base() {
    const [isExpanded, setIsExpanded] = useState(true);

    const lift = { name: "Barbell Deadlift", sets: 3, defaultReps: 5 };
    const sets = [
        { id: 1, type: 'normal', weight: 140, reps: 5, rpe: 8 },
        { id: 2, type: 'normal', weight: 140, reps: 5, rpe: 8.5 },
        { id: 3, type: 'normal', weight: 145, reps: 4, rpe: 9.5 }
    ];

    return (
        <div className="w-full max-w-md mx-auto my-8 font-sans p-4 rounded-3xl" style={{ backgroundColor: '#141416' }}>
            <h2 className="text-[#a0a0ab] font-medium mb-6 text-xs tracking-widest uppercase text-center">Design 1: Figma Base (Adjusted)</h2>

            <div className={`relative bg-[#1c1c1f] rounded-2xl transition-all duration-500 overflow-hidden border border-[#2a2a2e] ${isExpanded ? 'shadow-[0_15px_40px_rgba(0,0,0,0.5)]' : 'shadow-md'}`}>

                {/* Header Area: Left Aligned as requested */}
                <div className="p-6 cursor-pointer relative z-10 flex justify-between items-center border-b border-[#2a2a2e]" onClick={() => setIsExpanded(!isExpanded)}>
                    <div className="flex flex-col gap-1 text-left">
                        <h3 className="text-[24px] font-bold tracking-tight text-[#f4f4f5] leading-none">{lift.name}</h3>
                        <div className="text-[14px] text-[#a0a0ab] font-medium tracking-wide">
                            {lift.sets} Sets / {lift.defaultReps} Reps
                        </div>
                    </div>
                    <div className={`h-8 w-8 rounded-full flex items-center justify-center transition-all duration-300 text-[#a0a0ab] bg-[#27272a] border border-[#3f3f46] ${isExpanded ? 'rotate-90' : ''}`}>
                        <Icons.ChevronRight size={16} />
                    </div>
                </div>

                {/* Body Area */}
                <div className={`transition-all duration-500 ease-in-out relative z-10 bg-[#141416] ${isExpanded ? 'max-h-[800px] opacity-100' : 'max-h-0 opacity-0'}`}>
                    <div className="p-6 space-y-5">

                        {sets.map((set, i) => (
                            <div key={set.id} className="bg-[#1c1c1f] rounded-xl p-4 border border-[#2a2a2e] shadow-[inset_0_1px_3px_rgba(0,0,0,0.2)]">

                                <div className="text-[13px] font-medium text-[#f4f4f5] mb-3">Set 0{i + 1}</div>

                                <div className="flex items-center gap-4">
                                    <div className="h-10 w-10 shrink-0 bg-[#27272a] rounded-xl flex items-center justify-center border border-[#3f3f46]">
                                        <Icons.Dumbbell size={18} className="text-[#d4d4d8] opacity-80" />
                                    </div>

                                    {/* Input fields: Weight, Reps, RPE inline as requested */}
                                    <div className="flex-1 flex gap-2">
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] text-[#71717a] uppercase tracking-wider mb-1 px-1">Weight</div>
                                            <input type="number" defaultValue={set.weight}
                                                className="w-full bg-[#141416] border border-[#2a2a2e] rounded-lg py-2 px-2 text-center text-[#f4f4f5] font-medium text-[15px] focus:bg-[#18181b] focus:border-[#3f3f46] outline-none transition-all" />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] text-[#71717a] uppercase tracking-wider mb-1 px-1">Reps</div>
                                            <input type="number" defaultValue={set.reps}
                                                className="w-full bg-[#141416] border border-[#2a2a2e] rounded-lg py-2 px-2 text-center text-[#f4f4f5] font-medium text-[15px] focus:bg-[#18181b] focus:border-[#3f3f46] outline-none transition-all" />
                                        </div>
                                        <div className="flex-1 relative">
                                            <div className="text-[10px] sm:text-[10px] text-[#71717a] uppercase tracking-wider mb-1 px-1">RPE</div>
                                            <input type="number" defaultValue={set.rpe}
                                                className="w-full bg-[#141416] border border-[#2a2a2e] rounded-lg py-2 px-2 text-center text-[#f4f4f5] font-medium text-[15px] focus:bg-[#18181b] focus:border-[#3f3f46] outline-none transition-all" />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        ))}

                        <button className="w-full mt-2 py-4 bg-[#27272a] hover:bg-[#3f3f46] border border-[#3f3f46] hover:border-[#52525b] rounded-xl text-[#f4f4f5] font-medium text-[13px] transition-all flex items-center justify-center gap-2">
                            <Icons.Plus size={16} className="opacity-70" /> Add Next Set
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
