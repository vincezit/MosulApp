import React, { useState } from 'react';
import { Icons } from '../Icons';
import { ClassBadge } from './ClassBadge';

export function ClassMasteryGame({ myStats, friendsStats, friends }) {
    const [showInfo, setShowInfo] = useState(false);

    return (
        <div className="animate-fade-in border border-white/10 rounded-3xl overflow-hidden bg-black/20 backdrop-blur-sm relative transition-all duration-300">
            {/* Unified Game Header */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-6 border-b border-white/5 text-center relative">
                <button
                    onClick={() => setShowInfo(!showInfo)}
                    className={`absolute top-4 right-4 transition-colors ${showInfo ? 'text-blue-400' : 'text-slate-500 hover:text-white'}`}
                >
                    <Icons.Info size={20} />
                </button>

                <div className="relative z-10">
                    <div className="flex items-center justify-center gap-3 mb-2">
                        <span className="text-2xl">🎖️</span>
                        <h2 className="text-lg font-black text-white uppercase tracking-tighter">Class Mastery</h2>
                    </div>
                    <div className="flex gap-4 justify-center text-xs font-mono text-slate-400">
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-blue-500"></span> Titan
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-emerald-500"></span> Ranger
                        </div>
                    </div>
                </div>
            </div>

            {/* Inline Info Section */}
            {showInfo && (
                <div className="bg-slate-900/50 border-b border-white/5 p-6 animate-slide-down">
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <span className="text-xl">📜</span>
                            <h3 className="text-sm font-bold text-white uppercase tracking-wider">The Two Pillars</h3>
                        </div>

                        <div className="space-y-2.5 text-xs text-slate-300 bg-black/40 p-4 rounded-xl border border-white/5 leading-relaxed">
                            <p>Your class is determined by your strongest attribute:</p>
                            <div className="flex gap-2">
                                <span className="text-blue-400 font-bold w-4">1.</span>
                                <div><strong className="text-blue-400">Titan:</strong> Strength-focused. Score based on <strong>DOTS</strong> (Powerlifting formula).</div>
                            </div>
                            <div className="flex gap-2">
                                <span className="text-emerald-400 font-bold w-4">2.</span>
                                <div><strong className="text-emerald-400">Ranger:</strong> Endurance-focused. Score based on <strong>Relative Effort</strong> (Duration x Intensity).</div>
                            </div>
                            <div className="pt-2 mt-2 border-t border-white/10 text-slate-400 text-[10px] italic">
                                "You are defined by your highest peak."
                            </div>

                            <div className="mt-4 pt-4 border-t border-white/10">
                                <div className="flex items-center gap-2 mb-2">
                                    <span className="text-lg">🆚</span>
                                    <h4 className="text-xs font-bold text-white uppercase tracking-wider">Versus Challenge</h4>
                                </div>
                                <p className="mb-2">Weekly PvP matchup against a random friend of the same class.</p>
                                <ul className="list-disc pl-4 space-y-1 text-slate-400">
                                    <li><strong>Titan vs Titan:</strong> Compete on DOTS Score.</li>
                                    <li><strong>Ranger vs Ranger:</strong> Compete on Relative Effort.</li>
                                    <li><strong>Reward:</strong> Winner gets <span className="text-yellow-400 font-bold">+100 XP</span>.</li>
                                </ul>
                            </div>
                        </div>

                        <button
                            onClick={() => setShowInfo(false)}
                            className="w-full bg-white/5 hover:bg-white/10 text-slate-400 text-[10px] font-bold py-2 rounded-lg border border-white/5 transition-all"
                        >
                            Close Info
                        </button>
                    </div>
                </div>
            )}

            {/* Content: My Class & Friend Classes */}
            <div className="p-4 space-y-4">
                {/* My Badge */}
                <ClassBadge classInfo={myStats?.classInfo} />

                {/* Friends Classes Grid */}
                <div className="space-y-2">
                    {friends.map(f => {
                        const stats = friendsStats[f.pubkey];
                        if (!stats || !stats.classInfo) return null;
                        return (
                            <div key={f.pubkey} className="flex items-center justify-between p-3 bg-white/5 border border-white/5 rounded-xl text-xs">
                                <div className="flex items-center gap-2">
                                    <div className="font-bold text-slate-300">{stats.name || f.name}</div>
                                    <div className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${stats.classInfo.className === 'Titan' ? 'bg-blue-900/20 text-blue-400' :
                                        stats.classInfo.className === 'Ranger' ? 'bg-emerald-900/20 text-emerald-400' : 'bg-slate-800 text-slate-500'
                                        }`}>
                                        {stats.classInfo.tier} {stats.classInfo.className}
                                    </div>
                                </div>
                                <div className="text-slate-500 font-mono">
                                    {stats.classInfo.score} pts
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </div>
    );
}
