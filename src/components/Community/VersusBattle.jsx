import React, { useMemo, useState, useEffect, useRef } from 'react';
import { Icons } from '../Icons';
import { Preferences } from '@capacitor/preferences';
import { AppModal } from '../ui/AppModal';

function getIsoWeekId(d = new Date()) {
    const utc = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
    const dayNum = utc.getUTCDay() || 7;
    utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
    const weekNo = Math.ceil((((utc - yearStart) / 86400000) + 1) / 7);
    return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

function deterministicPick(list, seedStr) {
    if (!Array.isArray(list) || list.length === 0) return null;
    const sorted = [...list].sort((a, b) => String(a?.pubkey || '').localeCompare(String(b?.pubkey || '')));
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
        h ^= seedStr.charCodeAt(i);
        h = Math.imul(h, 16777619);
    }
    return sorted[(h >>> 0) % sorted.length];
}

export function VersusBattle({ myStats, friendsStats, friends, onAddLog }) {
    const [modalConfig, setModalConfig] = useState(null);
    const claimingRef = useRef(false);
    // 1. Determine My Class Data
    const myClass = myStats?.classInfo?.className || 'Titan';
    const myScore = myStats?.classInfo?.score || 0;

    // Get current ISO week ID for deterministic matchup & claim tracking
    const weekId = useMemo(() => getIsoWeekId(new Date()), []);

    // 2. Find Matchup (Deterministic Weekly Friend with SAME class)
    const opponent = useMemo(() => {
        if (!friends || friends.length === 0) return null;

        const compatibleFriends = friends.filter(f => {
            const stats = friendsStats[f.pubkey];
            return stats?.classInfo?.className === myClass;
        });

        const pool = compatibleFriends.length > 0 ? compatibleFriends : friends;
        const seed = `${weekId}:${myClass}:${myStats?.pubkey || 'self'}`;
        return deterministicPick(pool, seed);
    }, [friends, friendsStats, myClass, weekId, myStats?.pubkey]);

    const opponentStats = opponent ? friendsStats[opponent.pubkey] : null;
    const opponentScore = opponentStats?.classInfo?.score || 0;
    const opponentName = opponent?.name || 'Unknown';

    // 3. Determine Winner
    const iWin = myScore >= opponentScore;
    const scoreDiff = Math.abs(myScore - opponentScore);
    const metricLabel = myClass === 'Titan' ? 'DOTS' : 'Effort Pts';

    const [hasClaimed, setHasClaimed] = useState(false);

    useEffect(() => {
        const checkClaim = async () => {
            const { value } = await Preferences.get({ key: `vs_claim_${weekId}` });
            if (value) setHasClaimed(true);
        };
        checkClaim();
    }, [weekId]);

    const handleClaimXP = async () => {
        if (claimingRef.current || hasClaimed || !iWin || !onAddLog) return;
        claimingRef.current = true;
        try {
            await Preferences.set({ key: `vs_claim_${weekId}`, value: 'true' });
            setHasClaimed(true);

            onAddLog({
                type: 'versus_battle_win',
                timestamp: Date.now(),
                weekId: weekId,
                details: `Defeated ${opponentName} in ${myClass} class!`,
                xp: 100
            });

            setModalConfig({
                title: "VICTORY CLAIMED",
                description: `You defeated ${opponentName} in the ${myClass} class! +100 XP awarded to your career profile.`,
                type: "success",
                confirmText: "AWESOME",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        } finally {
            claimingRef.current = false;
        }
    };

    if (!opponent) {
        return (
            <div className="bg-black/20 border border-white/5 rounded-3xl p-6 text-center animate-fade-in relative overflow-hidden">
                <div className="text-4xl mb-2">⚔️</div>
                <h3 className="text-white font-bold uppercase tracking-widest">Awaiting Challengers</h3>
                <p className="text-slate-500 text-xs mt-2">Add friends to unlock Versus Mode.</p>
            </div>
        );
    }

    return (
        <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-black/20 backdrop-blur-sm animate-fade-in group">
            {/* Header */}
            <div className="bg-gradient-to-br from-slate-900 to-slate-800 p-4 border-b border-white/5 text-center relative z-10">
                <div className="flex items-center justify-center gap-2">
                    <span className="text-xl">🆚</span>
                    <h2 className="text-sm font-black text-white uppercase tracking-widest">Weekly Matchup</h2>
                </div>
                <div className="text-[10px] text-slate-400 font-mono mt-1">
                    Class: <span className={myClass === 'Titan' ? 'text-blue-400' : 'text-emerald-400'}>{myClass}</span> • Winner gets +100 XP
                </div>
            </div>

            {/* Arena */}
            <div className="p-6 relative">
                {/* VS Background Text */}
                <div className="absolute inset-0 flex items-center justify-center pointer-events-none opacity-5">
                    <span className="text-8xl font-black text-white">VS</span>
                </div>

                <div className="grid grid-cols-2 gap-4 relative z-10">
                    {/* Left: You */}
                    <div className={`text-center space-y-2 transition-all ${iWin ? 'scale-105' : 'scale-95 opacity-60 grayscale'}`}>
                        <div className="inline-block relative">
                            {/* Avatar/Badge */}
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold border-2 ${iWin ? 'bg-blue-600 border-blue-400 shadow-[0_0_15px_rgba(59,130,246,0.5)]' : 'bg-slate-800 border-slate-600'}`}>
                                🦸
                            </div>
                            {iWin && <div className="absolute -top-1 -right-1 bg-yellow-500 text-black text-[8px] font-black px-1.5 py-0.5 rounded-full border border-yellow-300">WIN</div>}
                        </div>
                        <div>
                            <div className="text-xs font-bold text-white uppercase tracking-wider">You</div>
                            <div className="text-lg font-black text-blue-400 tabular-nums">{myScore}</div>
                            <div className="text-[8px] text-slate-500 uppercase">{metricLabel}</div>
                        </div>
                    </div>

                    {/* Right: Opponent */}
                    <div className={`text-center space-y-2 transition-all ${!iWin ? 'scale-105' : 'scale-95 opacity-60 grayscale'}`}>
                        <div className="inline-block relative">
                            <div className={`w-12 h-12 rounded-full flex items-center justify-center text-xl font-bold border-2 ${!iWin ? 'bg-red-600 border-red-400 shadow-[0_0_15px_rgba(220,38,38,0.5)]' : 'bg-slate-800 border-slate-600'}`}>
                                🦹
                            </div>
                            {!iWin && <div className="absolute -top-1 -right-1 bg-yellow-500 text-black text-[8px] font-black px-1.5 py-0.5 rounded-full border border-yellow-300">WIN</div>}
                        </div>
                        <div>
                            <div className="text-xs font-bold text-white uppercase tracking-wider truncate max-w-[80px] mx-auto">{opponentName}</div>
                            <div className="text-lg font-black text-red-400 tabular-nums">{opponentScore}</div>
                            <div className="text-[8px] text-slate-500 uppercase">{metricLabel}</div>
                        </div>
                    </div>
                </div>

                {/* Status Message */}
                <div className="mt-6 text-center space-y-3">
                    <div className={`text-xs font-bold uppercase tracking-widest py-1.5 px-3 rounded-lg inline-block border ${iWin ? 'bg-blue-500/10 border-blue-500/30 text-blue-400' : 'bg-red-500/10 border-red-500/30 text-red-400'}`}>
                        {iWin ? `Leading by ${scoreDiff}` : `Trailing by ${scoreDiff}`}
                    </div>

                    {iWin && (
                        <div className="pt-2">
                            <button
                                onClick={handleClaimXP}
                                disabled={hasClaimed}
                                className={`w-full py-3 rounded-xl font-black uppercase tracking-tighter transition-all active:scale-95 flex items-center justify-center gap-2 ${hasClaimed 
                                    ? 'bg-slate-800 text-slate-500 border border-white/5 cursor-default' 
                                    : 'bg-gradient-to-r from-yellow-500 to-amber-600 text-black shadow-lg shadow-yellow-500/20 hover:from-yellow-400'}`}
                            >
                                {hasClaimed ? (
                                    <><Icons.Check size={16} /> Victory Claimed</>
                                ) : (
                                    <><Icons.Trophy size={16} /> Claim +100 XP Reward</>
                                )}
                            </button>
                        </div>
                    )}
                </div>
            </div>
            {modalConfig && (
                <AppModal
                    isOpen={!!modalConfig}
                    title={modalConfig.title}
                    description={modalConfig.description}
                    type={modalConfig.type || 'info'}
                    details={modalConfig.details}
                    confirmText={modalConfig.confirmText}
                    cancelText={modalConfig.cancelText}
                    onConfirm={modalConfig.onConfirm}
                    onCancel={() => {
                        if (modalConfig.onCancel) modalConfig.onCancel();
                        setModalConfig(null);
                    }}
                />
            )}
        </div>
    );
}
