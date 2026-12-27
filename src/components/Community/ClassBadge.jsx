import React from 'react';

export function ClassBadge({ classInfo }) {
    if (!classInfo) return null;

    const { className, tier, specialist, score, dots, endurancePts } = classInfo;

    const getColors = (cls, tr) => {
        if (cls === 'Ranger') {
            return {
                bg: 'from-emerald-900 to-green-900',
                border: 'border-emerald-500/30',
                text: 'text-emerald-400',
                icon: '🏹'
            };
        }
        // Titan default
        return {
            bg: 'from-blue-900 to-indigo-900',
            border: 'border-blue-500/30',
            text: 'text-blue-400',
            icon: '🛡️'
        };
    };

    const getTierBadge = (tr) => {
        switch (tr) {
            case 'Elite': return '👑';
            case 'Advanced': return '💠';
            case 'Intermediate': return '⭐';
            default: return '🌱'; // Novice
        }
    };

    const style = getColors(className, tier);

    return (
        <div className={`relative overflow-hidden rounded-2xl border ${style.border} bg-gradient-to-br ${style.bg} p-6 animate-fade-in`}>
            {/* Background Texture/Icon */}
            <div className="absolute -right-4 -bottom-4 text-9xl opacity-10 select-none grayscale">
                {style.icon}
            </div>

            <div className="relative z-10 flex justify-between items-start">
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="text-2xl shadow-sm filter drop-shadow-md">{getTierBadge(tier)}</span>
                        <h3 className={`text-2xl font-black italic uppercase tracking-tighter text-white`}>
                            {tier} {className}
                        </h3>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-mono font-bold">
                        <span className="bg-black/30 px-2 py-0.5 rounded text-slate-300">
                            Score: {score}
                        </span>
                        {specialist && specialist !== 'Generalist' && (
                            <span className="text-amber-400 flex items-center gap-1">
                                <span>⚡</span> {specialist} Specialist
                            </span>
                        )}
                    </div>
                </div>

                <div className="text-right">
                    <div className="text-[10px] uppercase tracking-widest text-slate-400 font-bold mb-1">Breakdown</div>
                    <div className="flex flex-col gap-1 items-end text-xs font-mono">
                        <div className={className === 'Titan' ? 'text-white font-bold' : 'text-slate-500'}>
                            DOTS: {dots || 0}
                        </div>
                        <div className={className === 'Ranger' ? 'text-white font-bold' : 'text-slate-500'}>
                            Endurance: {endurancePts || 0}
                        </div>
                    </div>
                </div>
            </div>

            {/* Tier Progress Bar (Visual flair only for now) */}
            <div className="mt-4 h-1.5 bg-black/40 rounded-full overflow-hidden">
                <div className={`h-full bg-current opacity-50 ${style.text}`} style={{ width: '60%' }}></div>
            </div>
        </div>
    );
}
