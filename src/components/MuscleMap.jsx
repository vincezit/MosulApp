import React, { useState } from 'react';

/**
 * Interactive anatomical SVG muscle body map.
 * Finely resolved geometry with accurate muscle placement:
 * - Front delts accurately positioned on anterior shoulder joint (lateral to clavicular chest, medial to side delt)
 * - Added missing muscle groups: rear_delt, rhomboids, obliques, adductors
 * - Anatomically placed upper traps on both front and back
 * - Distinct biceps, triceps, forearms, quads, hamstrings, glutes, calves, and spinal erectors
 *
 * Props:
 *   muscles: { quads: 70, glutes: 20, ... }
 *   onChange: (muscles) => void
 *   readOnly: boolean
 *   compact: boolean
 */

export const MUSCLE_META = {
    // Front Upper & Shoulders
    chest: { label: 'Chest (Pectorals)', color: '#3b82f6', category: 'push' },
    front_delt: { label: 'Front Delts (Anterior)', color: '#6366f1', category: 'push' },
    side_delt: { label: 'Side Delts (Lateral)', color: '#8b5cf6', category: 'push' },
    traps: { label: 'Traps (Trapezius)', color: '#a855f7', category: 'pull' },
    sternocleidomastoid: { label: 'Neck (SCM)', color: '#eab308', category: 'core' },

    // Arms
    biceps: { label: 'Biceps', color: '#a78bfa', category: 'pull' },
    triceps: { label: 'Triceps', color: '#c084fc', category: 'push' },
    forearms: { label: 'Forearms', color: '#0ea5e9', category: 'pull' },

    // Torso & Core
    core: { label: 'Core / Abs (Rectus)', color: '#06b6d4', category: 'core' },
    obliques: { label: 'Obliques (Flanks)', color: '#14b8a6', category: 'core' },

    // Back & Posterior Chain
    rear_delt: { label: 'Rear Delts (Posterior)', color: '#9333ea', category: 'pull' },
    rhomboids: { label: 'Rhomboids / Upper Back', color: '#7e22ce', category: 'pull' },
    lats: { label: 'Lats (Latissimus Dorsi)', color: '#6d28d9', category: 'pull' },
    erectors: { label: 'Spinal Erectors (Lower Back)', color: '#581c87', category: 'pull' },

    // Lower Body
    glutes: { label: 'Glutes (Gluteus Max/Med)', color: '#4f46e5', category: 'legs' },
    quads: { label: 'Quads (Quadriceps)', color: '#2563eb', category: 'legs' },
    adductors: { label: 'Adductors (Inner Thigh)', color: '#38bdf8', category: 'legs' },
    hamstrings: { label: 'Hamstrings', color: '#7c3aed', category: 'legs' },
    calves: { label: 'Calves (Gastrocnemius)', color: '#0891b2', category: 'legs' },
};

// Anatomically calibrated SVG paths for 120 x 220 coordinate system (Centerline X = 60)
const FRONT_REGIONS = {
    sternocleidomastoid: [
        'M 56 34 L 54 43 L 57 43 L 58 34 Z',
        'M 64 34 L 66 43 L 63 43 L 62 34 Z'
    ],
    traps: [
        'M 53 35 Q 45 37 40 44 L 43 46 Q 48 40 54 38 Z',
        'M 67 35 Q 75 37 80 44 L 77 46 Q 72 40 66 38 Z'
    ],
    // Front delts: positioned directly on anterior shoulder joint (lateral to clavicular chest, medial to side delt)
    front_delt: [
        'M 38 45 Q 32 45 28 49 L 26 59 Q 30 64 34 64 L 37 54 Z',
        'M 82 45 Q 88 45 92 49 L 94 59 Q 90 64 86 64 L 83 54 Z'
    ],
    // Side delts: lateral outermost shoulder cap
    side_delt: [
        'M 28 48 Q 21 50 18 56 Q 17 62 21 65 L 26 62 Q 24 55 27 50 Z',
        'M 92 48 Q 99 50 102 56 Q 103 62 99 65 L 94 62 Q 96 55 93 50 Z'
    ],
    chest: [
        'M 40 46 L 58 45 L 58 74 Q 48 76 38 71 Q 36 60 38 52 Z',
        'M 80 46 L 62 45 L 62 74 Q 72 76 82 71 Q 84 60 82 52 Z'
    ],
    biceps: [
        'M 26 65 Q 22 72 23 82 Q 24 88 28 88 Q 32 88 33 80 Q 34 70 31 65 Z',
        'M 94 65 Q 98 72 97 82 Q 96 88 92 88 Q 88 88 87 80 Q 86 70 89 65 Z'
    ],
    forearms: [
        'M 24 89 Q 19 98 19 108 Q 20 118 24 122 L 28 121 Q 31 112 30 99 L 29 89 Z',
        'M 96 89 Q 101 98 101 108 Q 100 118 96 122 L 92 121 Q 89 112 90 99 L 91 89 Z'
    ],
    core: [
        'M 49 76 L 71 76 L 70 114 L 50 114 Z'
    ],
    obliques: [
        'M 38 74 Q 47 76 47 84 L 48 114 L 39 111 Q 36 94 38 74 Z',
        'M 82 74 Q 73 76 73 84 L 72 114 L 81 111 Q 84 94 82 74 Z'
    ],
    quads: [
        'M 40 116 Q 48 115 54 116 L 53 162 Q 47 170 41 166 Q 36 142 40 116 Z',
        'M 80 116 Q 72 115 66 116 L 67 162 Q 73 170 79 166 Q 84 142 80 116 Z'
    ],
    adductors: [
        'M 54 118 L 59 122 L 54 154 L 52 144 Z',
        'M 66 118 L 61 122 L 66 154 L 68 144 Z'
    ],
    calves: [
        'M 41 172 Q 46 170 51 172 L 50 204 Q 45 208 42 204 Q 38 188 41 172 Z',
        'M 79 172 Q 74 170 69 172 L 70 204 Q 75 208 78 204 Q 82 188 79 172 Z'
    ]
};

const BACK_REGIONS = {
    // Traps: Top 50% of the posterior upper-back diamond (y: 34 to 56)
    traps: [
        'M 60 34 L 40 44 L 45 56 L 60 56 Z',
        'M 60 34 L 80 44 L 75 56 L 60 56 Z'
    ],
    // Rear delts: posterior shoulder cap
    rear_delt: [
        'M 38 46 Q 32 46 27 51 L 26 60 Q 30 65 34 65 L 37 56 Z',
        'M 82 46 Q 88 46 93 51 L 94 60 Q 90 65 86 65 L 83 56 Z'
    ],
    side_delt: [
        'M 27 50 Q 20 52 18 57 Q 17 62 21 65 L 26 62 Q 24 56 26 52 Z',
        'M 93 50 Q 100 52 102 57 Q 103 62 99 65 L 94 62 Q 96 56 94 52 Z'
    ],
    // Rhomboids / Mid-Back: Bottom 50% of the upper-back diamond (y: 56 to 78)
    rhomboids: [
        'M 60 56 L 45 56 L 52 78 L 60 78 Z',
        'M 60 56 L 75 56 L 68 78 L 60 78 Z'
    ],
    lats: [
        'M 37 60 Q 45 64 45 74 L 48 102 Q 40 98 36 84 Q 34 72 37 60 Z',
        'M 83 60 Q 75 64 75 74 L 72 102 Q 80 98 84 84 Q 86 72 83 60 Z'
    ],
    erectors: [
        'M 52 78 L 59 78 L 58 112 L 50 112 Z',
        'M 68 78 L 61 78 L 62 112 L 70 112 Z'
    ],
    triceps: [
        'M 24 64 Q 21 72 21 82 Q 22 88 27 88 Q 33 88 34 78 Q 34 68 31 64 Z',
        'M 96 64 Q 99 72 99 82 Q 98 88 93 88 Q 87 88 86 78 Q 86 68 89 64 Z'
    ],
    forearms: [
        'M 23 89 Q 19 98 19 108 Q 20 118 24 122 L 28 121 Q 31 112 30 99 L 29 89 Z',
        'M 97 89 Q 101 98 101 108 Q 100 118 96 122 L 92 121 Q 89 112 90 99 L 91 89 Z'
    ],
    glutes: [
        'M 40 114 Q 50 112 59 114 L 58 138 Q 47 142 39 135 Q 36 125 40 114 Z',
        'M 80 114 Q 70 112 61 114 L 62 138 Q 73 142 81 135 Q 84 125 80 114 Z'
    ],
    hamstrings: [
        'M 40 138 Q 48 141 57 138 L 55 168 Q 48 171 42 168 Q 38 152 40 138 Z',
        'M 80 138 Q 72 141 63 138 L 65 168 Q 72 171 78 168 Q 82 152 80 138 Z'
    ],
    calves: [
        'M 41 172 Q 47 169 53 172 L 51 204 Q 46 208 43 204 Q 38 188 41 172 Z',
        'M 79 172 Q 73 169 67 172 L 69 204 Q 74 208 77 204 Q 82 188 79 172 Z'
    ]
};

const getIntensityOpacity = (pct) => {
    if (!pct || pct <= 0) return 0.85;
    return 0.90 + (Math.min(pct, 100) / 100) * 0.10;
};

const getColor = (pct, baseColor) => {
    if (!pct || pct <= 0) return '#131b2e'; // Deep contrast tone for unselected
    return baseColor;
};

export function MuscleMap({ muscles = {}, onChange, readOnly = false, compact = false }) {
    const [selectedMuscle, setSelectedMuscle] = useState(null);

    const handleMuscleClick = (muscleKey) => {
        if (readOnly) {
            setSelectedMuscle(prev => prev === muscleKey ? null : muscleKey);
            return;
        }
        if (selectedMuscle === muscleKey) {
            setSelectedMuscle(null);
            return;
        }
        if (!muscles[muscleKey]) {
            const updated = { ...muscles, [muscleKey]: 30 };
            onChange?.(updated);
        }
        setSelectedMuscle(muscleKey);
    };

    const handleSliderChange = (muscleKey, value) => {
        const v = Number(value);
        const updated = { ...muscles };
        if (v <= 0) {
            delete updated[muscleKey];
            setSelectedMuscle(null);
        } else {
            updated[muscleKey] = v;
        }
        onChange?.(updated);
    };

    const handleRemoveMuscle = (muscleKey) => {
        const updated = { ...muscles };
        delete updated[muscleKey];
        if (selectedMuscle === muscleKey) setSelectedMuscle(null);
        onChange?.(updated);
    };

    const svgClass = compact 
        ? 'w-[75px] sm:w-[90px] h-auto' 
        : 'w-[105px] h-auto sm:w-[130px]';

    const renderRegions = (regions) =>
        Object.entries(regions).map(([key, paths]) => {
            const meta = MUSCLE_META[key];
            if (!meta) return null;
            const pct = Number(muscles[key]) || 0;
            const isSelected = selectedMuscle === key;

            // Clear, high-contrast outlines for unmistakable visual separation
            const strokeColor = isSelected 
                ? '#38bdf8' 
                : pct > 0 
                    ? '#f8fafc' 
                    : '#64748b';
            const strokeWidth = isSelected ? 1.8 : pct > 0 ? 1.2 : 1.0;

            return paths.map((d, i) => (
                <path
                    key={`${key}-${i}`}
                    d={d}
                    fill={getColor(pct, meta.color)}
                    opacity={getIntensityOpacity(pct)}
                    stroke={strokeColor}
                    strokeWidth={strokeWidth}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    className={`transition-all duration-150 ${readOnly ? 'cursor-pointer' : 'cursor-pointer hover:brightness-130 hover:stroke-sky-300'}`}
                    onClick={() => handleMuscleClick(key)}
                >
                    <title>{meta.label}: {pct}%</title>
                </path>
            ));
        });

    const renderNeutralParts = () => (
        <>
            {/* Head */}
            <circle cx={60} cy={20} r={12} fill="#1e293b" stroke="#64748b" strokeWidth="1.0" />
            {/* Jaw curve */}
            <path d="M 54 22 Q 60 30 66 22" fill="none" stroke="#64748b" strokeWidth="0.8" opacity="0.7" />
            {/* Clavicle reference line */}
            <path d="M 40 45 Q 60 47 80 45" fill="none" stroke="#64748b" strokeWidth="0.8" opacity="0.6" />
        </>
    );

    const activeMusclePairs = Object.entries(muscles).filter(([_, v]) => Number(v) > 0).sort((a, b) => b[1] - a[1]);

    return (
        <div className="space-y-2.5 select-none">
            {/* Both views side by side with athletic anatomical dummy */}
            <div className="flex items-start justify-center gap-3 sm:gap-6 bg-slate-950 p-3.5 rounded-2xl border border-slate-800 shadow-inner">
                {/* Front View */}
                <div className="flex flex-col items-center gap-1.5">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Anterior (Front)</span>
                    <svg viewBox="0 0 120 220" className={`${svgClass} drop-shadow-md`}>
                        {renderNeutralParts()}
                        {renderRegions(FRONT_REGIONS)}
                    </svg>
                </div>
                {/* Back View */}
                <div className="flex flex-col items-center gap-1.5">
                    <span className="text-[9px] font-bold text-slate-500 uppercase tracking-widest">Posterior (Back)</span>
                    <svg viewBox="0 0 120 220" className={`${svgClass} drop-shadow-md`}>
                        {renderNeutralParts()}
                        {renderRegions(BACK_REGIONS)}
                    </svg>
                </div>
            </div>

            {/* Selected muscle activation slider (Interactive Mode) */}
            {!readOnly && selectedMuscle && (
                <div className="bg-slate-950 border border-blue-500/30 rounded-xl p-3 shadow-lg animate-fade-in">
                    <div className="flex justify-between items-center text-xs mb-2">
                        <div className="flex items-center gap-2">
                            <span 
                                className="w-2.5 h-2.5 rounded-full shrink-0" 
                                style={{ backgroundColor: MUSCLE_META[selectedMuscle]?.color || '#3b82f6' }}
                            />
                            <span className="text-white font-bold">{MUSCLE_META[selectedMuscle]?.label}</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-blue-400 font-mono font-black text-sm">{muscles[selectedMuscle] || 0}%</span>
                            <button
                                onClick={() => handleRemoveMuscle(selectedMuscle)}
                                className="p-1 text-slate-500 hover:text-red-400 transition-colors text-xs rounded"
                                title="Remove Muscle"
                            >
                                ✕
                            </button>
                        </div>
                    </div>
                    <input
                        type="range"
                        min="0"
                        max="100"
                        step="5"
                        value={muscles[selectedMuscle] || 0}
                        onChange={(e) => handleSliderChange(selectedMuscle, e.target.value)}
                        className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                    />
                    <div className="flex justify-between text-[9px] text-slate-500 mt-1">
                        <span>Secondary (15%)</span>
                        <span>Synergist (30%)</span>
                        <span>Primary Prime Mover (60%+)</span>
                    </div>
                </div>
            )}

            {/* Read-only selected muscle indicator banner */}
            {readOnly && selectedMuscle && (
                <div className="bg-slate-900/90 border border-blue-500/30 rounded-xl p-2.5 text-xs flex items-center justify-between animate-fade-in">
                    <div className="flex items-center gap-2">
                        <span 
                            className="w-2.5 h-2.5 rounded-full shrink-0" 
                            style={{ backgroundColor: MUSCLE_META[selectedMuscle]?.color || '#3b82f6' }}
                        />
                        <span className="text-white font-bold">{MUSCLE_META[selectedMuscle]?.label}</span>
                    </div>
                    <span className="text-blue-400 font-mono font-black">{muscles[selectedMuscle] || 0}%</span>
                </div>
            )}

            {/* Active muscle chips */}
            {activeMusclePairs.length > 0 ? (
                <div className="flex flex-wrap gap-1.5 justify-center pt-1">
                    {activeMusclePairs.map(([key, pct]) => {
                        const meta = MUSCLE_META[key];
                        if (!meta) return null;
                        const isSelected = selectedMuscle === key;
                        return (
                            <button
                                key={key}
                                type="button"
                                onClick={() => handleMuscleClick(key)}
                                className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-all border flex items-center gap-1.5 cursor-pointer ${isSelected
                                    ? 'bg-blue-600/30 border-blue-400 text-blue-200 shadow-sm shadow-blue-500/30'
                                    : 'bg-slate-900/80 border-slate-700/60 text-slate-300 hover:border-slate-500'
                                    }`}
                            >
                                <span 
                                    className="w-1.5 h-1.5 rounded-full shrink-0" 
                                    style={{ backgroundColor: meta.color }} 
                                />
                                <span>{meta.label.split('(')[0].trim()}</span>
                                <span className="text-blue-400 font-mono">{pct}%</span>
                            </button>
                        );
                    })}
                </div>
            ) : (
                !readOnly && (
                    <p className="text-[10px] text-slate-500 text-center italic py-1">
                        Tap any muscle on the dummy to activate and calibrate its fatigue percentage.
                    </p>
                )
            )}
        </div>
    );
}

export default MuscleMap;

