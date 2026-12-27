import React, { useState } from 'react';
import { Icons } from '../Icons';
import { PRESTIGE_TIERS, ALL_RANKS } from '../../utils/gamificationData';
import { publicUrl } from '../../utils/publicUrl';

export function EvolutionTree({ myStats, onClose }) {
    const currentLevel = myStats?.level || 1;
    // By default, expand the tier the user is currently in
    const currentTierIndex = Math.max(0, Math.min(4, Math.floor((currentLevel - 1) / 34)));
    const [expandedTiers, setExpandedTiers] = useState({ [PRESTIGE_TIERS[currentTierIndex]?.id]: true });
    const [imageErrors, setImageErrors] = useState(new Set());
    
    // For fullscreen image viewer
    const [selectedRank, setSelectedRank] = useState(null);

    const toggleTier = (tierId) => {
        setExpandedTiers(prev => ({
            ...prev,
            [tierId]: !prev[tierId]
        }));
    };

    return (
        <>
            <div className="w-full bg-black/20 border border-slate-800/50 rounded-2xl overflow-hidden flex flex-col relative animate-slide-down mt-4">
                {/* Scrollable Accordion Area */}
                <div className="p-2 sm:p-4 space-y-3 custom-scrollbar">
                    {PRESTIGE_TIERS.map(tier => {
                        const tierRanks = ALL_RANKS.filter(r => r.prestigeTier === tier.id);
                        
                        // Count how many unlocked
                        const unlockedCount = tierRanks.filter((r) => currentLevel >= (ALL_RANKS.indexOf(r) + 1)).length;
                        const totalCount = tierRanks.length;
                        const isFullyLocked = unlockedCount === 0 && currentLevel < (ALL_RANKS.indexOf(tierRanks[0]) + 1);
                        const isExpanded = expandedTiers[tier.id];

                        return (
                            <div key={tier.id} className={`border rounded-2xl overflow-hidden transition-all duration-500 ${isFullyLocked ? 'border-slate-800/50 opacity-60 grayscale' : 'border-slate-800 bg-slate-900/30'}`}>
                                
                                <button 
                                    onClick={() => toggleTier(tier.id)}
                                    className={`w-full p-4 flex items-center justify-between transition-colors ${isExpanded ? 'bg-black/20' : 'hover:bg-white/5'}`}
                                >
                                    <div className="flex items-center gap-4">
                                        <div className={`w-12 h-12 rounded-xl border-2 flex items-center justify-center font-black text-xs uppercase shadow-lg ${tier.border} bg-slate-800`}>
                                            T{tier.id}
                                        </div>
                                        <div className="text-left">
                                            <h3 className={`text-xl font-black uppercase tracking-widest bg-clip-text text-transparent bg-gradient-to-r ${tier.color}`}>
                                                {tier.name}
                                            </h3>
                                            <div className="text-xs text-slate-400 mt-0.5 font-bold uppercase tracking-wide">
                                                {unlockedCount} / {totalCount} Species Unlocked
                                            </div>
                                        </div>
                                    </div>
                                    <div className={`text-slate-500 transition-transform duration-300 ${isExpanded ? 'rotate-180' : ''}`}>
                                        <Icons.Expand size={20} />
                                    </div>
                                </button>

                                {/* Expanded Grid */}
                                {isExpanded && (
                                    <div className="p-4 border-t border-slate-800/50 bg-black/10">
                                        <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-9 lg:grid-cols-11 gap-2">
                                            {tierRanks.map(rank => {
                                                const globalIndex = ALL_RANKS.indexOf(rank);
                                                const levelRequirement = globalIndex + 1;
                                                const isUnlocked = currentLevel >= levelRequirement;
                                                const isCurrent = currentLevel === levelRequirement;
                                                const hasError = imageErrors.has(rank.logoId);

                                                return (
                                                    <button 
                                                        key={rank.id} 
                                                        onClick={() => isUnlocked && setSelectedRank(rank)}
                                                        disabled={!isUnlocked}
                                                        className={`relative w-full aspect-square border-2 rounded-xl flex items-center justify-center transition-all duration-300 ${isUnlocked ? tier.border + ' bg-slate-800/50 hover:scale-105 active:scale-95 cursor-pointer shadow-sm hover:shadow-lg' : 'border-slate-800/50 bg-slate-900/30 cursor-not-allowed'}`}
                                                        title={isUnlocked ? rank.rankName : `Unlocks at Level ${levelRequirement}`}
                                                    >
                                                        {isUnlocked && !hasError ? (
                                                            <img 
                                                                src={publicUrl(`ranks/${rank.logoId}.webp`)} 
                                                                alt={rank.rankName}
                                                                onError={() => setImageErrors(prev => new Set(prev).add(rank.logoId))}
                                                                className={`w-full h-full object-contain p-1 rounded-lg select-none ${isCurrent ? 'scale-110 drop-shadow-[0_0_10px_rgba(255,255,255,0.3)]' : 'opacity-90 grayscale-[10%]'}`} 
                                                                loading="lazy" 
                                                            />
                                                        ) : (
                                                            <div className={`text-2xl select-none opacity-10 filter blur-[1px]`}>
                                                                {rank.speciesIcon}
                                                            </div>
                                                        )}

                                                        {/* Active User Reticle */}
                                                        {isCurrent && (
                                                            <div className="absolute inset-0 border-2 border-yellow-400 rounded-xl shadow-[inset_0_0_15px_rgba(250,204,21,0.5)] z-10 animate-pulse-slow pointer-events-none">
                                                                <div className="absolute -top-1 -right-1 w-3 h-3 bg-yellow-400 rounded-full shadow-[0_0_8px_rgba(250,204,21,0.8)]" />
                                                            </div>
                                                        )}
                                                    </button>
                                                )
                                            })}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )
                    })}
                </div>
            </div>

            {/* Fullscreen Image Viewer Modal */}
            {selectedRank && (
                <div 
                    className="fixed inset-0 z-[200] bg-black/95 backdrop-blur-xl flex flex-col items-center justify-center p-4 animate-fade-in"
                    onClick={() => setSelectedRank(null)}
                >
                    <button 
                        className="absolute top-6 right-6 p-4 rounded-full bg-white/10 hover:bg-white/20 text-white transition-colors"
                        onClick={(e) => { e.stopPropagation(); setSelectedRank(null); }}
                    >
                        <Icons.Close size={24} />
                    </button>
                    
                    <div 
                        className="relative max-w-full max-h-full flex flex-col items-center animate-slide-up"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className={`relative w-64 h-64 sm:w-80 sm:h-80 md:w-96 md:h-96 rounded-3xl border-4 ${selectedRank.prestigeBorder} bg-slate-900 flex items-center justify-center shadow-[0_0_50px_rgba(0,0,0,0.5)] overflow-hidden mb-8`}>
                            {imageErrors.has(selectedRank.logoId) ? (
                                <div className="text-9xl animate-pulse">{selectedRank.speciesIcon}</div>
                            ) : (
                                <img 
                                    src={publicUrl(`ranks/${selectedRank.logoId}.webp`)} 
                                    className="w-full h-full object-contain p-4 drop-shadow-[0_10px_20px_rgba(0,0,0,0.4)]"
                                    alt={selectedRank.speciesName}
                                    onError={() => setImageErrors(prev => new Set(prev).add(selectedRank.logoId))}
                                />
                            )}
                        </div>
                        
                        <div className="text-center space-y-2">
                            <h2 className={`text-4xl font-black uppercase tracking-widest bg-clip-text text-transparent bg-gradient-to-r ${selectedRank.prestigeColor}`}>
                                {selectedRank.rankName}
                            </h2>
                            <div className="text-lg font-bold text-slate-300 uppercase tracking-widest flex items-center justify-center gap-3">
                                <span>{selectedRank.prestigeName} Prestige</span>
                                <span className="text-slate-600">•</span>
                                <span className="text-blue-400">Level {ALL_RANKS.indexOf(selectedRank) + 1}</span>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
