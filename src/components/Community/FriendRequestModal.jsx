import React, { useState } from 'react';
import { Icons } from '../Icons';

export function FriendRequestModal({ requests = [], onAccept, onDecline, onClose }) {
    const [processingId, setProcessingId] = useState(null);

    if (!requests || requests.length === 0) return null;

    const handleAction = async (req, isAccept) => {
        setProcessingId(req.requestId);
        try {
            if (isAccept) {
                await onAccept?.(req);
            } else {
                await onDecline?.(req);
            }
        } finally {
            setProcessingId(null);
        }
    };

    return (
        <div className="fixed inset-0 z-[115] bg-black/85 backdrop-blur-md flex items-center justify-center p-4 sm:p-6 animate-fade-in">
            <div className="w-full max-w-md bg-slate-900/95 border border-blue-500/30 rounded-3xl overflow-hidden shadow-[0_0_50px_rgba(59,130,246,0.2)] animate-scale-in">
                {/* Header */}
                <div className="bg-gradient-to-br from-blue-600/90 via-indigo-700/80 to-slate-900 p-6 text-center relative overflow-hidden border-b border-white/10">
                    <button
                        onClick={onClose}
                        className="absolute top-4 right-4 text-white/60 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors"
                        title="Decide Later"
                    >
                        <Icons.Close size={18} />
                    </button>

                    <div className="w-14 h-14 rounded-2xl bg-white/10 border border-white/20 backdrop-blur-sm flex items-center justify-center mx-auto mb-3 text-2xl shadow-lg">
                        📬
                    </div>
                    <h3 className="text-xl font-black text-white uppercase tracking-tight">
                        Gym Buddy Request{requests.length > 1 ? `s (${requests.length})` : ''}
                    </h3>
                    <p className="text-blue-200/90 text-xs font-medium mt-1">
                        Connect with lifters to compare rankings & unlock competitive rivalries
                    </p>
                </div>

                {/* Request List */}
                <div className="p-4 sm:p-5 max-h-[60vh] overflow-y-auto space-y-3.5">
                    {requests.map((req) => {
                        const isProcessing = processingId === req.requestId;
                        const stats = req.stats || {};
                        const tierName = stats.leagueTier || stats.competitiveTier || 'Bronze';
                        const speciesIcon = stats.speciesIcon || '🏋️';
                        const powerScore = stats.currentMonth?.powerScore ?? stats.monthlyPowerScore ?? stats.powerScore;

                        return (
                            <div
                                key={req.requestId}
                                className="bg-slate-800/80 border border-white/10 rounded-2xl p-4 flex flex-col gap-3 transition-all hover:border-blue-500/40"
                            >
                                <div className="flex items-center gap-3">
                                    <div className="w-12 h-12 rounded-2xl bg-slate-700/80 border border-white/10 flex items-center justify-center text-2xl shrink-0 shadow-inner">
                                        {speciesIcon}
                                    </div>
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <h4 className="text-sm font-bold text-white truncate">
                                                {req.name || 'Anonymous Lifter'}
                                            </h4>
                                            <span className="text-[10px] px-2 py-0.5 rounded-full font-bold bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                                {tierName} League
                                            </span>
                                        </div>
                                        <p className="text-xs text-slate-400 mt-0.5 truncate">
                                            {powerScore ? `${Math.round(powerScore).toLocaleString()} Power Score` : 'Wants to be mutual gym buddies'}
                                        </p>
                                    </div>
                                </div>

                                {/* Action Buttons */}
                                <div className="flex items-center gap-2.5 pt-1 border-t border-white/5">
                                    <button
                                        onClick={() => handleAction(req, false)}
                                        disabled={isProcessing}
                                        className="flex-1 py-2 px-3 rounded-xl bg-slate-800 hover:bg-rose-950/60 border border-white/10 hover:border-rose-500/40 text-slate-300 hover:text-rose-300 text-xs font-bold transition-all disabled:opacity-50"
                                    >
                                        Reject
                                    </button>
                                    <button
                                        onClick={() => handleAction(req, true)}
                                        disabled={isProcessing}
                                        className="flex-2 py-2 px-4 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-xs font-black uppercase tracking-wider transition-all shadow-md active:scale-95 disabled:opacity-50 flex items-center justify-center gap-1.5"
                                    >
                                        {isProcessing ? (
                                            <Icons.Spinner className="animate-spin" />
                                        ) : (
                                            <>
                                                <Icons.Check size={14} />
                                                <span>Accept Buddy</span>
                                            </>
                                        )}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>

                {/* Footer */}
                <div className="p-4 bg-slate-950/40 border-t border-white/5 flex items-center justify-between text-xs text-slate-400">
                    <span>Review now or anytime in the Social tab</span>
                    <button
                        onClick={onClose}
                        className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white font-bold transition-colors"
                    >
                        Dismiss for Now
                    </button>
                </div>
            </div>
        </div>
    );
}
