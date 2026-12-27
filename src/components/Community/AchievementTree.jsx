import React, { useState, useMemo } from 'react';
import { Icons } from '../Icons';
import { ACHIEVEMENT_CATEGORIES, evaluateAchievements } from '../../utils/achievementsData';

export function AchievementTree({ logs, stats }) {
    const [expandedCats, setExpandedCats] = useState({});

    const evaluated = useMemo(() => evaluateAchievements(logs || [], stats), [logs, stats]);

    const toggleCategory = (catId) => {
        setExpandedCats(prev => ({ ...prev, [catId]: !prev[catId] }));
    };

    // Group evaluated achievements by category
    const grouped = useMemo(() => {
        const map = {};
        ACHIEVEMENT_CATEGORIES.forEach(c => { map[c.id] = []; });
        evaluated.forEach(a => {
            if (map[a.category]) map[a.category].push(a);
        });
        return map;
    }, [evaluated]);

    // Count total unlocked / total possible
    const totalUnlocked = evaluated.reduce((sum, a) => sum + (a.currentTierIndex + 1), 0);
    const totalPossible = evaluated.reduce((sum, a) => sum + a.tiers.length, 0);
    const totalAchievementXP = evaluated.reduce((sum, a) => {
        let xp = 0;
        a.tiers.forEach((t, i) => { if (i <= a.currentTierIndex) xp += t.xp; });
        return sum + xp;
    }, 0);

    return (
        <div className="w-full bg-slate-900/40 backdrop-blur-xl border border-white/10 rounded-3xl overflow-hidden mt-6 shadow-2xl animate-slide-down">
            {/* Header with Glass Gradient */}
            <div className="p-5 border-b border-white/5 bg-gradient-to-br from-white/5 to-transparent">
                <div className="flex items-center justify-between">
                    <div>
                        <div className="text-[10px] font-black uppercase tracking-[0.2em] text-amber-500/80 mb-1">Evolutionary Milestone</div>
                        <h3 className="text-xl font-black text-white tracking-tighter">SKILL TREE</h3>
                        <div className="text-[10px] text-slate-500 font-medium mt-1">
                            <span className="text-amber-400/80">{totalUnlocked}</span> / {totalPossible} Achievements Unlocked
                        </div>
                    </div>
                    <div className="text-right">
                        <div className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-br from-amber-400 to-yellow-600">
                            +{totalAchievementXP.toLocaleString()}
                        </div>
                        <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Total XP Bonus</div>
                    </div>
                </div>
            </div>

            {/* Categories */}
            <div className="p-3 sm:p-4 space-y-3">
                {ACHIEVEMENT_CATEGORIES.map(cat => {
                    const branches = grouped[cat.id] || [];
                    if (branches.length === 0) return null;

                    const catUnlocked = branches.reduce((s, b) => s + Math.max(0, b.currentTierIndex + 1), 0);
                    const catTotal = branches.reduce((s, b) => s + b.tiers.length, 0);
                    const isExpanded = expandedCats[cat.id];

                    return (
                        <div key={cat.id} className="border border-white/5 rounded-2xl overflow-hidden bg-white/[0.02] transition-all duration-300">
                            <button
                                onClick={() => toggleCategory(cat.id)}
                                className={`w-full p-4 flex items-center justify-between transition-all ${isExpanded ? 'bg-white/5 shadow-inner' : 'hover:bg-white/[0.05]'}`}
                            >
                                <div className="flex items-center gap-4">
                                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-xl transition-all ${isExpanded ? 'bg-amber-500/20 text-amber-400' : 'bg-slate-800/50 text-slate-400'}`}>
                                        {cat.icon || '✦'}
                                    </div>
                                    <div className="text-left">
                                        <div className="text-xs font-black text-white uppercase tracking-widest">{cat.name}</div>
                                        <div className="text-[10px] font-bold text-slate-500 mt-0.5">{catUnlocked} / {catTotal} UNLOCKED</div>
                                    </div>
                                </div>
                                <div className={`text-slate-600 transition-transform duration-500 ${isExpanded ? 'rotate-180 text-amber-500/50' : ''}`}>
                                    <Icons.Expand size={18} />
                                </div>
                            </button>

                            {isExpanded && (
                                <div className="p-4 pt-1 space-y-3 border-t border-white/5 bg-black/20">
                                    {branches.map(branch => (
                                        <AchievementBranch key={branch.id} branch={branch} />
                                    ))}
                                </div>
                            )}
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

function AchievementBranch({ branch }) {
    const { icon, name, tiers, currentTierIndex, currentValue, nextTier, progress, isMaxed } = branch;
    const currentTier = currentTierIndex >= 0 ? tiers[currentTierIndex] : null;

    // Color based on progress
    const barColor = isMaxed
        ? 'bg-gradient-to-r from-amber-500 to-yellow-400'
        : currentTierIndex >= 0
            ? 'bg-gradient-to-r from-blue-500 to-purple-500'
            : 'bg-slate-700';

    const textColor = isMaxed ? 'text-amber-400' : currentTierIndex >= 0 ? 'text-white' : 'text-slate-500';

    return (
        <div className="bg-white/[0.03] backdrop-blur-sm rounded-xl p-4 border border-white/5 transition-all hover:bg-white/[0.05]">
            {/* Branch Header */}
            <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-3">
                    <div className={`text-lg transition-transform duration-500 ${currentTierIndex >= 0 ? 'scale-110' : 'opacity-40 grayscale'}`}>
                        {icon || '💠'}
                    </div>
                    <div>
                        <div className={`text-xs font-black uppercase tracking-wider ${textColor}`}>{name}</div>
                        <div className="text-[10px] font-medium leading-tight">
                            {currentTier
                                ? <span className={isMaxed ? 'text-amber-400' : 'text-blue-400'}>{currentTier.name}</span>
                                : <span className="text-slate-600">Locked Milestone</span>
                            }
                            {nextTier && (
                                <span className="text-slate-600 italic"> → {nextTier.name}</span>
                            )}
                            {isMaxed && <span className="text-amber-400 ml-1 drop-shadow-[0_0_4px_rgba(251,191,36,0.5)]">✦</span>}
                        </div>
                    </div>
                </div>
                <div className="text-right">
                    <div className={`text-xs font-mono font-black ${textColor}`}>
                        {formatValue(currentValue)}
                    </div>
                    {nextTier && (
                        <div className="text-[9px] text-slate-600 font-mono font-bold tracking-tighter">
                            TARGET: {formatValue(nextTier.threshold)}
                        </div>
                    )}
                </div>
            </div>

            {/* Tier Dots + Progress Bar */}
            <div className="flex items-center gap-2">
                <div className="flex gap-1.5">
                    {tiers.map((tier, i) => (
                        <div
                            key={i}
                            className={`w-2 h-2 rounded-full shrink-0 transition-all duration-700 ${i <= currentTierIndex
                                ? (isMaxed ? 'bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]' : 'bg-blue-400 shadow-[0_0_6px_rgba(96,165,250,0.5)]')
                                : 'bg-slate-800 border border-white/5'
                                }`}
                        />
                    ))}
                </div>
                <div className="flex-1 h-2 bg-black/40 rounded-full overflow-hidden border border-white/5">
                    <div
                        className={`h-full ${barColor} transition-all duration-1000 ease-out rounded-full relative group`}
                        style={{ width: `${progress}%` }}
                    >
                        <div className="absolute inset-0 bg-white/20 animate-pulse-slow"></div>
                    </div>
                </div>
            </div>

            {/* XP earned from this branch */}
            {currentTierIndex >= 0 && (
                <div className="mt-2.5 flex justify-between items-center text-[9px] font-bold uppercase tracking-widest">
                    <div className="text-slate-600">
                        {calculateTierXP(tiers, currentTierIndex).toLocaleString()} XP EARNED
                    </div>
                    {nextTier && (
                        <div className="text-amber-500/70">
                            +{nextTier.xp.toLocaleString()} XP NEXT
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function calculateTierXP(tiers, index) {
    return tiers.slice(0, index + 1).reduce((s, t) => s + t.xp, 0);
}

function formatValue(val) {
    if (val >= 1000000) return `${(val / 1000000).toFixed(1)}M`;
    if (val >= 1000) return `${(val / 1000).toFixed(1)}k`;
    return String(val);
}
