import React from 'react';
import { buildLeaderboard } from '../../utils/gamification';

export function WallOfShame({ myStats, friendsStats }) {
    const leaderboard = buildLeaderboard(myStats, friendsStats, 'shame');

    // Get the "champion" of shame
    const champion = leaderboard[0];

    return (
        <div className="space-y-4">
            {/* Header */}
            <div className="text-center py-4">
                <div className="text-4xl mb-2">🏚️</div>
                <h2 className="text-xl font-bold text-red-400">Wall of Shame</h2>
                <p className="text-sm text-slate-400 mt-1">Most skipped days in the last 30 days</p>
            </div>

            {/* Champion of Shame */}
            {champion && champion.value > 0 && (
                <div className="bg-gradient-to-br from-red-900/40 to-orange-900/40 border border-red-500/30 rounded-xl p-6 text-center">
                    <div className="text-5xl mb-2">😤</div>
                    <div className="text-xl font-bold text-red-300">{champion.name}</div>
                    <div className="text-3xl font-black text-red-400 mt-2">{champion.value} days skipped</div>
                    <div className="text-sm text-red-400/60 mt-1">Get back to work!</div>
                </div>
            )}

            {champion && champion.value === 0 && (
                <div className="bg-gradient-to-br from-green-900/40 to-emerald-900/40 border border-green-500/30 rounded-xl p-6 text-center">
                    <div className="text-5xl mb-2">🏆</div>
                    <div className="text-xl font-bold text-green-300">Everyone's Crushing It!</div>
                    <div className="text-sm text-green-400/60 mt-1">No skipped days. Keep it up!</div>
                </div>
            )}

            {/* Full List */}
            <div className="space-y-2">
                {leaderboard.map((entry, idx) => (
                    <div
                        key={entry.pubkey}
                        className={`flex items-center gap-3 p-3 rounded-xl ${entry.isMe
                                ? 'bg-slate-800/80 border border-slate-600'
                                : 'bg-slate-800/30'
                            } ${idx === 0 && entry.value > 0 ? 'ring-2 ring-red-500/50' : ''}`}
                    >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center text-lg ${idx === 0 && entry.value > 0 ? 'bg-red-600' : 'bg-slate-700'
                            }`}>
                            {idx === 0 && entry.value > 0 ? '👑' : idx + 1}
                        </div>
                        <div className="flex-1">
                            <div className="font-medium">{entry.name}</div>
                        </div>
                        <div className={`text-right font-bold text-lg ${entry.value > 0 ? 'text-red-400' : 'text-green-400'
                            }`}>
                            {entry.value} {entry.value === 1 ? 'day' : 'days'}
                        </div>
                    </div>
                ))}
            </div>

            {leaderboard.length === 0 && (
                <div className="text-center py-8 text-slate-500">
                    Add friends to see who's slacking!
                </div>
            )}
        </div>
    );
}
