import React from 'react';

/**
 * SVG-based anatomical body fatigue map.
 * Receives fatigueData: [{ name: 'Legs'|'Push'|'Pull'|'Core', val: number }]
 * Maps each group to body regions and colors them by intensity.
 */
export function BodyFatigueMap({ fatigueData = [] }) {
    // Normalize values to 0-1 range for color mapping
    const maxVal = Math.max(1, ...fatigueData.map(d => d.val));
    const getVal = (name) => {
        const entry = fatigueData.find(d => d.name === name);
        return entry ? entry.val : 0;
    };
    const getNorm = (name) => getVal(name) / maxVal;

    // Color function: blue (low) → amber (mid) → red (high)
    const getColor = (name) => {
        const norm = getNorm(name);
        const val = getVal(name);
        if (val === 0) return '#1e293b'; // Slate-800 for unused
        if (norm > 0.7) return '#ef4444'; // Red
        if (norm > 0.4) return '#f59e0b'; // Amber
        return '#3b82f6'; // Blue
    };

    const getOpacity = (name) => {
        const norm = getNorm(name);
        if (getVal(name) === 0) return 0.3;
        return 0.4 + norm * 0.6; // 0.4 to 1.0
    };

    const getLabel = (name) => {
        const val = getVal(name);
        return `${name}: ${val} sets`;
    };

    return (
        <div className="flex flex-wrap items-start justify-center gap-x-6 gap-y-8 sm:gap-x-12 w-full py-2">
            {/* Front View */}
            <div className="flex flex-col items-center gap-1">
                <span className="text-[8px] font-bold text-slate-600 uppercase tracking-widest">Front</span>
                <svg viewBox="0 0 120 220" className="w-[75px] h-auto sm:w-[100px] drop-shadow-lg">
                    {/* Head */}
                    <circle cx="60" cy="22" r="14" fill="#334155" stroke="#475569" strokeWidth="0.5" />

                    {/* Neck */}
                    <rect x="54" y="36" width="12" height="8" rx="2" fill="#334155" />

                    {/* Shoulders / Push (Front Delts + Chest) */}
                    <path
                        d="M 30 48 Q 38 42 54 44 L 54 48 L 30 54 Z"
                        fill={getColor('Push')} opacity={getOpacity('Push')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Push')}</title>
                    </path>
                    <path
                        d="M 90 48 Q 82 42 66 44 L 66 48 L 90 54 Z"
                        fill={getColor('Push')} opacity={getOpacity('Push')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Push')}</title>
                    </path>

                    {/* Chest / Push */}
                    <path
                        d="M 40 52 L 54 48 L 54 78 L 40 72 Z"
                        fill={getColor('Push')} opacity={getOpacity('Push')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Push')}</title>
                    </path>
                    <path
                        d="M 80 52 L 66 48 L 66 78 L 80 72 Z"
                        fill={getColor('Push')} opacity={getOpacity('Push')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Push')}</title>
                    </path>

                    {/* Core / Abs */}
                    <rect x="46" y="78" width="28" height="36" rx="4"
                        fill={getColor('Core')} opacity={getOpacity('Core')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Core')}</title>
                    </rect>

                    {/* Arms (Push - triceps/front delt side) */}
                    <rect x="24" y="52" width="14" height="36" rx="4"
                        fill={getColor('Push')} opacity={getOpacity('Push') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Push')}</title>
                    </rect>
                    <rect x="82" y="52" width="14" height="36" rx="4"
                        fill={getColor('Push')} opacity={getOpacity('Push') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Push')}</title>
                    </rect>

                    {/* Forearms (Mapped to Pull) */}
                    <rect x="22" y="90" width="12" height="28" rx="3"
                        fill={getColor('Pull')} opacity={getOpacity('Pull') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </rect>
                    <rect x="86" y="90" width="12" height="28" rx="3"
                        fill={getColor('Pull')} opacity={getOpacity('Pull') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </rect>

                    {/* Quads / Legs (Front) */}
                    <path
                        d="M 42 116 L 56 116 L 54 170 L 40 170 Z"
                        fill={getColor('Legs')} opacity={getOpacity('Legs')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </path>
                    <path
                        d="M 78 116 L 64 116 L 66 170 L 80 170 Z"
                        fill={getColor('Legs')} opacity={getOpacity('Legs')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </path>

                    {/* Shins */}
                    <rect x="42" y="174" width="12" height="30" rx="3"
                        fill={getColor('Legs')} opacity={getOpacity('Legs') * 0.5}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </rect>
                    <rect x="66" y="174" width="12" height="30" rx="3"
                        fill={getColor('Legs')} opacity={getOpacity('Legs') * 0.5}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </rect>
                </svg>
            </div>

            {/* Back View */}
            <div className="flex flex-col items-center gap-1">
                <span className="text-[8px] font-bold text-slate-600 uppercase tracking-widest">Back</span>
                <svg viewBox="0 0 120 220" className="w-[75px] h-auto sm:w-[100px] drop-shadow-lg">
                    {/* Head */}
                    <circle cx="60" cy="22" r="14" fill="#334155" stroke="#475569" strokeWidth="0.5" />

                    {/* Neck */}
                    <rect x="54" y="36" width="12" height="8" rx="2" fill="#334155" />

                    {/* Traps / Pull */}
                    <path
                        d="M 42 44 L 54 44 L 54 56 L 42 52 Z"
                        fill={getColor('Pull')} opacity={getOpacity('Pull')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </path>
                    <path
                        d="M 78 44 L 66 44 L 66 56 L 78 52 Z"
                        fill={getColor('Pull')} opacity={getOpacity('Pull')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </path>

                    {/* Back / Pull (Lats) */}
                    <path
                        d="M 38 52 L 54 56 L 54 90 L 44 86 L 38 66 Z"
                        fill={getColor('Pull')} opacity={getOpacity('Pull')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </path>
                    <path
                        d="M 82 52 L 66 56 L 66 90 L 76 86 L 82 66 Z"
                        fill={getColor('Pull')} opacity={getOpacity('Pull')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </path>

                    {/* Spinal Erectors / Core */}
                    <rect x="52" y="56" width="16" height="34" rx="3"
                        fill={getColor('Core')} opacity={getOpacity('Core') * 0.8}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Core')}</title>
                    </rect>

                    {/* Lower Back / Core */}
                    <rect x="46" y="90" width="28" height="24" rx="4"
                        fill={getColor('Core')} opacity={getOpacity('Core')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Core')}</title>
                    </rect>

                    {/* Arms (Pull - biceps/rear delt side) */}
                    <rect x="24" y="52" width="14" height="36" rx="4"
                        fill={getColor('Pull')} opacity={getOpacity('Pull') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </rect>
                    <rect x="82" y="52" width="14" height="36" rx="4"
                        fill={getColor('Pull')} opacity={getOpacity('Pull') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </rect>

                    {/* Forearms (Mapped to Pull) */}
                    <rect x="22" y="90" width="12" height="28" rx="3"
                        fill={getColor('Pull')} opacity={getOpacity('Pull') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </rect>
                    <rect x="86" y="90" width="12" height="28" rx="3"
                        fill={getColor('Pull')} opacity={getOpacity('Pull') * 0.7}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Pull')}</title>
                    </rect>

                    {/* Glutes / Legs */}
                    <path
                        d="M 42 114 L 58 114 L 56 130 L 42 130 Z"
                        fill={getColor('Legs')} opacity={getOpacity('Legs') * 0.9}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </path>
                    <path
                        d="M 78 114 L 62 114 L 64 130 L 78 130 Z"
                        fill={getColor('Legs')} opacity={getOpacity('Legs') * 0.9}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </path>

                    {/* Hamstrings / Legs */}
                    <path
                        d="M 42 132 L 56 132 L 54 170 L 40 170 Z"
                        fill={getColor('Legs')} opacity={getOpacity('Legs')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </path>
                    <path
                        d="M 78 132 L 64 132 L 66 170 L 80 170 Z"
                        fill={getColor('Legs')} opacity={getOpacity('Legs')}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </path>

                    {/* Calves */}
                    <rect x="42" y="174" width="12" height="30" rx="3"
                        fill={getColor('Legs')} opacity={getOpacity('Legs') * 0.5}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </rect>
                    <rect x="66" y="174" width="12" height="30" rx="3"
                        fill={getColor('Legs')} opacity={getOpacity('Legs') * 0.5}
                        stroke="#475569" strokeWidth="0.5"
                    >
                        <title>{getLabel('Legs')}</title>
                    </rect>
                </svg>
            </div>

            {/* Legend */}
            <div className="flex flex-col gap-2 text-[9px] font-bold sm:ml-6 min-w-[120px] sm:min-w-[80px]">
                {fatigueData.map(d => (
                    <div key={d.name} className="flex items-center gap-3">
                        <div
                            className="w-3.5 h-3.5 rounded-sm border border-white/10"
                            style={{
                                backgroundColor: getColor(d.name),
                                opacity: getOpacity(d.name)
                            }}
                        />
                        <div className="flex-1 flex justify-between items-center gap-4">
                            <span className="text-slate-400 uppercase tracking-wider">{d.name}</span>
                            <span className="text-white font-mono">{d.val}</span>
                        </div>
                    </div>
                ))}
                <div className="mt-3 pt-3 border-t border-slate-800">
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-blue-500" />
                        <span className="text-slate-600">Low</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-amber-500" />
                        <span className="text-slate-600">Mod</span>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-red-500" />
                        <span className="text-slate-600">High</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
