import React from 'react';
import { Icons } from '../Icons';

export function UndefeatedList({ myStats, friendsStats }) {
    const [showRules, setShowRules] = React.useState(false);

    const now = new Date();
    const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const resolveMonthlyLP = (s) => {
        if (!s || typeof s !== 'object') return 100;
        if (s.currentMonth?.monthId && s.currentMonth.monthId !== currentMonthId) {
            return 100; // New calendar month resets everyone to 100 LP
        }
        return s.lp !== undefined ? Number(s.lp) : 100;
    };

    // Combine me + friends
    const entries = [];

    // Add Self
    const myLp = resolveMonthlyLP(myStats);
    entries.push({
        name: 'You',
        pubkey: 'self',
        isMe: true,
        lp: myLp,
        status: myLp === 0 ? 'eliminated' : (myLp < 50 ? 'risk' : 'safe')
    });

    // Add Friends
    for (const [pk, stats] of Object.entries(friendsStats || {})) {
        if (!stats || typeof stats !== 'object') continue;
        const friendLp = resolveMonthlyLP(stats);
        entries.push({
            name: stats.name || pk.slice(0, 8) + '...',
            pubkey: pk,
            isMe: false,
            lp: friendLp,
            status: friendLp === 0 ? 'eliminated' : (friendLp < 50 ? 'risk' : 'safe'),
            lastSeen: stats.updatedAt || stats._updated_at
        });
    }

    // Sort: High LP -> Low LP
    entries.sort((a, b) => b.lp - a.lp);

    return (
        <div className="animate-fade-in border border-white/10 rounded-3xl overflow-hidden bg-black/20 backdrop-blur-sm relative transition-all duration-300">
            {/* Unified Game Header */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-6 border-b border-white/5 text-center relative">
                <button
                    onClick={() => setShowRules(!showRules)}
                    className={`absolute top-4 right-4 transition-colors ${showRules ? 'text-blue-400' : 'text-slate-500 hover:text-white'}`}
                >
                    <Icons.Info size={20} />
                </button>

                <div className="relative z-10">
                    <div className="flex items-center justify-center gap-3 mb-2">
                        <span className="text-2xl">⚔️</span>
                        <h2 className="text-lg font-black text-white uppercase tracking-tighter">The Undefeated</h2>
                    </div>
                    <div className="flex gap-4 justify-center text-xs font-mono text-slate-400">
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-green-500"></span> Safe
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-orange-500"></span> Risk
                        </div>
                        <div className="flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full bg-red-500"></span> Out
                        </div>
                    </div>
                </div>
            </div>

            {/* Inline Rules Section (Adapts Height) */}
            {showRules && (
                <div className="bg-slate-900/50 border-b border-white/5 p-6 animate-slide-down">
                    <div className="space-y-4">
                        <div className="flex items-center gap-3">
                            <span className="text-xl">📜</span>
                            <h3 className="text-sm font-bold text-white uppercase tracking-wider">The Rules of Survival</h3>
                        </div>

                        <div className="space-y-2.5 text-xs text-slate-300 bg-black/40 p-4 rounded-xl border border-white/5 leading-relaxed">
                            <div className="flex gap-2">
                                <span className="text-blue-400 font-bold w-4">1.</span>
                                <div><strong className="text-white">Start Month:</strong> 100 LP (Life Points)</div>
                            </div>
                            <div className="flex gap-2">
                                <span className="text-blue-400 font-bold w-4">2.</span>
                                <div><strong className="text-red-400">Skip Workout:</strong> -5 LP Penalty</div>
                            </div>
                            <div className="flex gap-2">
                                <span className="text-blue-400 font-bold w-4">3.</span>
                                <div><strong className="text-red-400">Streak Penalty:</strong> Consecutive skips double damage (5 → 10 → 20...)</div>
                            </div>
                            <div className="flex gap-2">
                                <span className="text-blue-400 font-bold w-4">4.</span>
                                <div><strong className="text-green-400">Survival:</strong> Keep LP &gt; 0 to survive.</div>
                            </div>
                            <div className="pt-2 mt-2 border-t border-white/10 text-blue-300 text-[10px] italic">
                                "At the end of the month, all survivors split the Global XP Pot."
                            </div>
                        </div>

                        <button
                            onClick={() => setShowRules(false)}
                            className="w-full bg-white/5 hover:bg-white/10 text-slate-400 text-[10px] font-bold py-2 rounded-lg border border-white/5 transition-all"
                        >
                            Close Instructions
                        </button>
                    </div>
                </div>
            )}

            {/* Survivor Pool List */}
            <div className="divide-y divide-white/5">
                {entries.map((entry, idx) => (
                    <div
                        key={entry.pubkey}
                        className={`relative flex items-center justify-between px-4 py-2.5 transition-all ${entry.status === 'eliminated'
                                ? 'bg-red-900/5 opacity-60'
                                : (entry.isMe ? 'bg-blue-900/10' : 'hover:bg-white/5')
                            }`}
                    >
                        {/* Slim HP Bar Background */}
                        <div className="absolute bottom-0 left-0 h-[2px] bg-slate-800 w-full opacity-30">
                            <div
                                className={`h-full transition-all duration-500 ${entry.status === 'safe' ? 'bg-green-500' :
                                        entry.status === 'risk' ? 'bg-orange-500' : 'bg-red-900'
                                    }`}
                                style={{ width: `${Math.min(100, Math.max(0, Number(entry.lp) || 0))}%` }}
                            />
                        </div>

                        {/* Left: Rank + Name */}
                        <div className="flex items-center gap-3 min-w-0">
                            <div className={`text-xs font-black w-5 text-center ${idx === 0 ? 'text-yellow-400' :
                                    idx === 1 ? 'text-slate-300' :
                                        idx === 2 ? 'text-amber-600' : 'text-slate-600'
                                }`}>
                                {idx + 1}
                            </div>

                            <div className={`font-bold text-sm truncate ${entry.isMe ? 'text-blue-400' : 'text-slate-200'}`}>
                                {entry.name} {entry.isMe && <span className="text-[10px] text-blue-500/80 font-normal ml-1">(You)</span>}
                            </div>
                        </div>

                        {/* Right: LP + Status */}
                        <div className="flex items-center gap-3">
                            <div className={`font-mono font-bold text-sm ${entry.status === 'safe' ? 'text-green-400' :
                                    entry.status === 'risk' ? 'text-orange-400' : 'text-red-500'
                                }`}>
                                {entry.lp} <span className="text-[10px] text-slate-600">LP</span>
                            </div>

                            <div className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wide border ${entry.status === 'safe' ? 'bg-green-500/10 border-green-500/20 text-green-400' :
                                    entry.status === 'risk' ? 'bg-orange-500/10 border-orange-500/20 text-orange-400' :
                                        'bg-red-500/10 border-red-500/20 text-red-500'
                                }`}>
                                {entry.status}
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}
