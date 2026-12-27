import React, { useState, useEffect } from 'react';
import { sanitizeLogoId } from '../utils/supabase';
import { publicUrl } from '../utils/publicUrl';

/**
 * XPRewardModal — Shown when user finishes a workout
 * Displays individual XP line items with staggered animation,
 * an animated XP bar, and rank-up celebration.
 */
export function XPRewardModal({ xpBreakdown, levelBefore, levelAfter, rankings, onContinue }) {
    const [visibleItems, setVisibleItems] = useState(0);
    const [showTotal, setShowTotal] = useState(false);
    const [showBar, setShowBar] = useState(false);
    const [barWidth, setBarWidth] = useState(levelBefore?.progressPercent || 0);
    const [imgError, setImgError] = useState(false);

    const items = xpBreakdown?.items || [];
    const total = xpBreakdown?.total || 0;
    const didRankUp = levelAfter && levelBefore && levelAfter.level > levelBefore.level;

    const hasFriends = rankings && (
        (rankings.tonnage && rankings.tonnage.total > 1) ||
        (rankings.mileage && rankings.mileage.total > 1) ||
        (rankings.shame && rankings.shame.total > 1)
    );

    useEffect(() => {
        if (items.length === 0) return;

        // Stagger each line item appearing
        const timers = items.map((_, i) =>
            setTimeout(() => setVisibleItems(i + 1), 300 + i * 250)
        );

        // Show total after all items
        const totalTimer = setTimeout(() => setShowTotal(true), 300 + items.length * 250 + 200);

        // Animate progress bar
        const barTimer = setTimeout(() => {
            setShowBar(true);
            setTimeout(() => setBarWidth(levelAfter?.progressPercent || 0), 100);
        }, 300 + items.length * 250 + 500);

        return () => {
            timers.forEach(clearTimeout);
            clearTimeout(totalTimer);
            clearTimeout(barTimer);
        };
    }, [items.length]);

    if (!xpBreakdown || items.length === 0) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 animate-fade-in">
            {/* Backdrop */}
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onContinue} />

            {/* Modal */}
            <div className="relative w-full max-w-sm max-h-[90vh] flex flex-col bg-gradient-to-b from-slate-900 via-slate-900 to-slate-950 border border-white/10 rounded-2xl shadow-2xl shadow-blue-900/20 overflow-hidden">
                {/* Ambient glow */}
                <div className="absolute top-0 left-1/2 -translate-x-1/2 w-48 h-48 bg-blue-500/20 blur-[80px] rounded-full pointer-events-none" />
                <div className="absolute bottom-0 right-0 w-32 h-32 bg-purple-500/10 blur-[60px] rounded-full pointer-events-none" />

                {/* Close Button */}
                <button
                    onClick={onContinue}
                    className="absolute top-3 right-3 z-30 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-slate-400 hover:text-white flex items-center justify-center text-xs font-bold transition-all active:scale-95"
                    title="Close"
                >
                    ✕
                </button>

                {/* Scrollable Content Body */}
                <div className="flex-1 overflow-y-auto overscroll-contain pr-0.5">
                    {/* Header */}
                    <div className="relative z-10 text-center pt-7 pb-3 px-6">
                        <div className="text-4xl mb-2">⚡</div>
                        <h2 className="text-xl font-black text-white tracking-tight">SESSION COMPLETE</h2>
                        <p className="text-xs text-slate-500 mt-1 uppercase tracking-widest font-bold">XP Earned</p>
                    </div>

                    {/* XP Line Items */}
                    <div className="relative z-10 px-6 space-y-2">
                    {items.map((item, i) => (
                        <div
                            key={i}
                            className={`flex items-center justify-between py-2.5 px-3 rounded-xl bg-white/5 border border-white/5 transition-all duration-300 ${i < visibleItems
                                ? 'opacity-100 translate-y-0'
                                : 'opacity-0 translate-y-3'
                                }`}
                        >
                            <div className="flex items-center gap-2.5">
                                <span className="text-lg">{item.icon}</span>
                                <span className="text-sm font-medium text-slate-300">{item.label}</span>
                            </div>
                            <span className="text-sm font-black text-green-400">+{item.xp} XP</span>
                        </div>
                    ))}
                </div>

                {/* Total */}
                <div className={`relative z-10 mx-6 mt-4 pt-4 border-t border-white/10 transition-all duration-500 ${showTotal ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="flex justify-between items-center">
                        <span className="text-sm font-bold text-slate-400 uppercase tracking-wider">Total</span>
                        <span className="text-2xl font-black text-transparent bg-clip-text bg-gradient-to-r from-green-400 to-emerald-300">
                            +{total} XP
                        </span>
                    </div>
                </div>

                {/* XP Progress Bar */}
                <div className={`relative z-10 px-6 mt-5 transition-all duration-500 ${showBar ? 'opacity-100' : 'opacity-0'}`}>
                    <div className="flex justify-between text-[10px] font-bold text-slate-500 mb-1.5">
                        <span>{levelAfter?.rankName || 'Rank'}</span>
                        <span>{Math.round(levelAfter?.currentLevelXP || 0)} / {Math.round(levelAfter?.nextLevelXP || 0)} XP</span>
                    </div>
                    <div className="h-2.5 bg-white/10 rounded-full overflow-hidden">
                        <div
                            className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 rounded-full transition-all duration-1000 ease-out"
                            style={{ width: `${barWidth}%` }}
                        />
                    </div>

                    {/* Rank Up celebration */}
                    {didRankUp && showBar && (
                        <div className="mt-5 text-center animate-fade-in-up">
                            <div className="flex flex-col items-center gap-3 p-4 bg-gradient-to-b from-yellow-500/10 to-amber-500/5 border border-yellow-500/30 rounded-2xl w-full relative overflow-hidden shadow-[0_0_20px_rgba(234,179,8,0.1)]">
                                {/* Sparkles background */}
                                <div className="absolute inset-0 opacity-30 bg-[radial-gradient(ellipse_at_center,_var(--tw-gradient-stops))] from-yellow-400 via-transparent to-transparent pointer-events-none" />
                                
                                <div className="text-yellow-400 font-black tracking-widest text-xs uppercase flex items-center gap-2">
                                    <span className="animate-pulse">✨</span> 
                                    New Rank Unlocked 
                                    <span className="animate-pulse">✨</span>
                                </div>
                                
                                <div className={`relative w-24 h-24 rounded-full border-2 ${levelAfter?.prestigeBorder || 'border-yellow-500/50'} bg-slate-900 flex items-center justify-center shadow-[0_0_15px_rgba(234,179,8,0.2)] z-10`}>
                                    {!imgError && sanitizeLogoId(levelAfter?.logoId) ? (
                                        <img 
                                            src={publicUrl(`ranks/${sanitizeLogoId(levelAfter?.logoId)}.webp`)} 
                                            alt={levelAfter?.rankName} 
                                            className="w-full h-full object-contain p-2 drop-shadow-md rounded-full"
                                            onError={() => setImgError(true)}
                                        />
                                    ) : (
                                        <span className="text-4xl">{levelAfter?.speciesIcon || '🧬'}</span>
                                    )}
                                </div>
                                
                                <div className="z-10 text-center">
                                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest mb-0.5">{levelAfter?.realm}</div>
                                    <div className={`text-lg font-black uppercase tracking-widest text-transparent bg-clip-text bg-gradient-to-r ${levelAfter?.prestigeColor || 'from-yellow-300 to-amber-500'}`}>
                                        {levelAfter?.rankName}
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Monthly Friend Standings */}
                {hasFriends && (
                    <div className={`relative z-10 px-6 mt-6 pt-5 border-t border-white/10 transition-all duration-500 ${showBar ? 'opacity-100 animate-fade-in' : 'opacity-0'}`}>
                        <h3 className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3 text-center">Monthly Friend Standings</h3>
                        <div className="grid grid-cols-3 gap-2">
                            {rankings.tonnage && rankings.tonnage.total > 1 && (
                                <div className="p-2 bg-white/5 border border-white/5 rounded-xl text-center">
                                    <div className="text-xs">🏋️‍♂️</div>
                                    <div className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-tight">Tonnage</div>
                                    <div className="text-base font-black text-blue-400 mt-0.5">#{rankings.tonnage.rank}</div>
                                    <div className="text-[8px] text-slate-500">of {rankings.tonnage.total}</div>
                                </div>
                            )}
                            {rankings.mileage && rankings.mileage.total > 1 && (
                                <div className="p-2 bg-white/5 border border-white/5 rounded-xl text-center">
                                    <div className="text-xs">🏃‍♂️</div>
                                    <div className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-tight">Mileage</div>
                                    <div className="text-base font-black text-purple-400 mt-0.5">#{rankings.mileage.rank}</div>
                                    <div className="text-[8px] text-slate-500">of {rankings.mileage.total}</div>
                                </div>
                            )}
                            {rankings.shame && rankings.shame.total > 1 && (
                                <div className="p-2 bg-white/5 border border-white/5 rounded-xl text-center">
                                    <div className="text-xs">😴</div>
                                    <div className="text-[9px] font-bold text-slate-400 mt-1 uppercase tracking-tight">Skips</div>
                                    <div className="text-base font-black text-rose-400 mt-0.5">#{rankings.shame.rank}</div>
                                    <div className="text-[8px] text-slate-500">of {rankings.shame.total}</div>
                                </div>
                            )}
                        </div>
                    </div>
                )}
                </div>

                {/* Pinned Continue Button */}
                <div className="relative z-20 p-4 sm:p-5 border-t border-white/10 bg-slate-950/80 backdrop-blur-md shrink-0">
                    <button
                        onClick={onContinue}
                        className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-white font-bold rounded-xl transition-all shadow-lg shadow-blue-900/30 active:scale-[0.98] flex items-center justify-center gap-2 text-sm tracking-wide"
                    >
                        Continue <span className="text-lg">→</span>
                    </button>
                </div>
            </div>
        </div>
    );
}
