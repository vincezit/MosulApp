import React, { useState } from 'react';
import { buildLeaderboard } from '../../utils/gamification';
import { CORE_EXERCISES } from '../../utils/constants';
import { getLiftKey, formatDisplayDate } from '../../utils/helpers';
import { sanitizeLogoId } from '../../utils/supabase';
import { WallOfShame } from './WallOfShame';
import { publicUrl } from '../../utils/publicUrl';

const GAMES = [
    { id: 'equalizer', name: 'The Equalizer', emoji: '⚖️', desc: 'Relative Strength' },
    { id: 'volume', name: 'Volume Engine', emoji: '🏋️', desc: 'Monthly Tonnage' },
    { id: 'mileage', name: 'Road Warrior', emoji: '🏃', desc: 'Monthly Mileage' },
    { id: 'shame', name: 'Wall of Shame', emoji: '🏚️', desc: 'Most Skips (This Month)' }
];

// Filter strength exercises only and sort
const FULL_STRENGTH_EXERCISES = [...new Set(
    CORE_EXERCISES
        .filter(e => e.category !== 'Endurance' && e.type !== 'run')
        .map(e => e.name)
)].sort();

const CORE_SBD = ['Squat', 'Bench Press', 'Deadlift', 'Overhead Press'];

export function Leaderboards({ myStats, friendsStats }) {
    const [selectedGame, setSelectedGame] = useState('equalizer');
    const [selectedExercise, setSelectedExercise] = useState('Squat');
    const [sortBy, setSortBy] = useState('ratio');
    const [showAllExercises, setShowAllExercises] = useState(false);
    const [selectedEndurance, setSelectedEndurance] = useState('run');
    const [timeframe, setTimeframe] = useState('month'); // 'month' or 'lifetime'

    const ENDURANCE_TYPES = [
        { id: 'run', name: 'Run', emoji: '🏃' },
        { id: 'cycle', name: 'Bike', emoji: '🚲' },
        { id: 'swim', name: 'Swim', emoji: '🏊' },
        { id: 'row', name: 'Row', emoji: '🚣' },
        { id: 'hike', name: 'Hike', emoji: '🥾' }
    ];

    // Use the normalized key for looking up stats
    const exerciseKey = getLiftKey(selectedExercise);
    const leaderboard = buildLeaderboard(myStats, friendsStats, selectedGame, exerciseKey, sortBy, selectedEndurance, timeframe);

    const formatValue = (value, game) => {
        if (!value && value !== 0) return '-';

        switch (game) {
            case 'equalizer':
                // Value is object { ratio, weight, actual: { weight, reps } }
                if (value.weight === 0) return <span className="text-slate-500">-</span>;
                const actualText = value.actual && value.actual.reps > 1
                    ? `${value.actual.weight}kg x ${value.actual.reps}`
                    : null;

                return (
                    <div className="text-right leading-tight">
                        <div className="text-white font-bold">{value.weight}kg{actualText ? ' (est)' : ''}</div>
                        {actualText ? (
                            <div className="text-[10px] text-blue-400 font-mono">{actualText}</div>
                        ) : (
                            <div className="text-[10px] text-slate-400 font-mono">{value.ratio}x BW</div>
                        )}
                    </div>
                );
            case 'hardSets': return <span className="text-red-400 font-bold">{value} sets</span>;
            case 'endurance': return <span className="text-emerald-400 font-bold">{value} pts</span>;
            case 'consistency': return <span className="text-blue-400 font-bold">{value}%</span>;
            case 'volume':
                const isLifetime = timeframe === 'lifetime';
                const val = isLifetime ? (value / 1000).toFixed(0) : (value / 1000).toFixed(1);
                return <span className="text-purple-400 font-bold">{val}k kg</span>;
            case 'mileage':
                const emoji = ENDURANCE_TYPES.find(t => t.id === selectedEndurance)?.emoji || '🏃';
                return (
                    <div className="flex items-center gap-1.5">
                        <span className="text-emerald-400 font-bold">{value} km</span>
                        <span className="text-xs opacity-50">{emoji}</span>
                    </div>
                );
            default: return value;
        }
    };

    const visibleExercises = showAllExercises
        ? FULL_STRENGTH_EXERCISES
        : CORE_SBD;

    return (
        <div className="space-y-6">
            {/* Game Selector - Glass Cards */}
            <div className="grid grid-cols-2 gap-3">
                {GAMES.map(game => (
                    <button
                        key={game.id}
                        onClick={() => setSelectedGame(game.id)}
                        className={`p-4 rounded-xl text-left transition-all border relative overflow-hidden group ${selectedGame === game.id
                            ? 'bg-gradient-to-br from-blue-600/20 to-purple-600/20 border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.15)]'
                            : 'bg-white/5 border-white/5 hover:bg-white/10 hover:border-white/10'
                            }`}
                    >
                        <div className={`text-2xl mb-1 transition-transform group-hover:scale-110 duration-300`}>{game.emoji}</div>
                        <div className={`font-bold text-sm ${selectedGame === game.id ? 'text-white' : 'text-slate-300'}`}>{game.name}</div>
                        <div className="text-[10px] text-slate-500 uppercase tracking-wider mt-0.5">{game.desc}</div>
                    </button>
                ))}
            </div>

            {/* Equalizer Specific Controls */}
            {selectedGame === 'equalizer' && (
                <div className="space-y-3 bg-white/5 border border-white/5 rounded-2xl p-4 backdrop-blur-sm">
                    {/* Sort Toggle */}
                    <div className="flex bg-black/40 p-1 rounded-lg">
                        <button
                            onClick={() => setSortBy('ratio')}
                            className={`flex-1 py-1.5 text-xs font-bold uppercase tracking-wider rounded-md transition-all ${sortBy === 'ratio' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                            Ratio
                        </button>
                        <button
                            onClick={() => setSortBy('weight')}
                            className={`flex-1 py-1.5 text-xs font-bold uppercase tracking-wider rounded-md transition-all ${sortBy === 'weight' ? 'bg-blue-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                            Weight
                        </button>
                    </div>

                    {/* Horizontal Exercise Scroller */}
                    <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide mask-fade-sides items-center">
                        {visibleExercises.map(ex => (
                            <button
                                key={ex}
                                onClick={() => setSelectedExercise(ex)}
                                className={`px-4 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors border ${selectedExercise === ex
                                    ? 'bg-blue-500/20 border-blue-500/50 text-blue-400'
                                    : 'bg-black/40 border-transparent text-slate-400 hover:text-slate-200'
                                    }`}
                            >
                                {ex}
                            </button>
                        ))}
                        {!showAllExercises && (
                            <button
                                onClick={() => setShowAllExercises(true)}
                                className="px-3 py-2 rounded-lg text-xs font-bold bg-white/10 text-white hover:bg-white/20 transition-colors border border-transparent"
                            >
                                +
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Mileage Specific Controls */}
            {selectedGame === 'mileage' && (
                <div className="bg-white/5 border border-white/5 rounded-2xl p-4 backdrop-blur-sm">
                    <div className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3 px-1">Select Sport Modality</div>
                    <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
                        {ENDURANCE_TYPES.map(t => (
                            <button
                                key={t.id}
                                onClick={() => setSelectedEndurance(t.id)}
                                className={`px-4 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition-all border flex items-center gap-2 ${selectedEndurance === t.id
                                    ? 'bg-emerald-500/10 border-emerald-500/50 text-emerald-400 shadow-[0_0_10px_rgba(16,185,129,0.1)]'
                                    : 'bg-black/40 border-transparent text-slate-500 hover:text-slate-300'
                                    }`}
                            >
                                <span>{t.emoji}</span> {t.name}
                            </button>
                        ))}
                    </div>
                </div>
            )}

            {/* Volume Specific Controls */}
            {selectedGame === 'volume' && (
                <div className="bg-white/5 border border-white/5 rounded-2xl p-4 backdrop-blur-sm">
                    <div className="flex bg-black/40 p-1 rounded-lg">
                        <button
                            onClick={() => setTimeframe('month')}
                            className={`flex-1 py-1.5 text-xs font-bold uppercase tracking-wider rounded-md transition-all ${timeframe === 'month' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                            Monthly
                        </button>
                        <button
                            onClick={() => setTimeframe('lifetime')}
                            className={`flex-1 py-1.5 text-xs font-bold uppercase tracking-wider rounded-md transition-all ${timeframe === 'lifetime' ? 'bg-purple-600 text-white shadow-lg' : 'text-slate-500 hover:text-slate-300'}`}
                        >
                            Lifetime
                        </button>
                    </div>
                </div>
            )}


            {/* Wall Of Shame Special View */}
            {selectedGame === 'shame' ? (
                <div className="animate-fade-in">
                    <WallOfShame myStats={myStats} friendsStats={friendsStats} />
                </div>
            ) : (
                /* Standard Leaderboard List */
                <div className="space-y-3">
                    {leaderboard.length === 0 ? (
                        <div className="text-center py-12 text-slate-500 bg-white/5 rounded-2xl border border-dashed border-white/10">
                            <div className="text-2xl mb-2">👻</div>
                            Add friends to compete!
                        </div>
                    ) : (
                        leaderboard.map((entry, idx) => (
                            <div
                                key={entry.pubkey}
                                className={`flex items-center gap-4 p-4 rounded-2xl border backdrop-blur-sm transition-all ${entry.isMe
                                    ? 'bg-gradient-to-r from-blue-900/20 to-purple-900/20 border-blue-500/30'
                                    : 'bg-white/5 border-white/5 hover:border-white/10'
                                    }`}
                            >
                                {/* Rank Badge */}
                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center font-black text-sm shadow-lg ${entry.rank === 1 ? 'bg-gradient-to-br from-yellow-400 to-yellow-600 text-black' :
                                    entry.rank === 2 ? 'bg-gradient-to-br from-slate-300 to-slate-500 text-black' :
                                        entry.rank === 3 ? 'bg-gradient-to-br from-amber-600 to-amber-800 text-white' :
                                            'bg-slate-800 text-slate-500'
                                    }`}>
                                    {entry.rank}
                                </div>

                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="relative w-8 h-8 rounded-full bg-slate-800 border-2 overflow-hidden flex items-center justify-center font-bold text-lg text-slate-400 shrink-0" style={{ borderColor: entry.prestigeColor ? 'var(--tw-gradient-to)' : 'rgba(255,255,255,0.1)' }}>
                                            {sanitizeLogoId(entry.logoId) ? (
                                                <img src={publicUrl(`ranks/${sanitizeLogoId(entry.logoId)}.webp`)} className="w-full h-full object-contain p-0.5" alt="Rank" loading="lazy" />
                                            ) : (
                                                <span className="filter grayscale-[0.2]">{entry.speciesIcon || '🦠'}</span>
                                            )}
                                        </div>
                                        <div className={`font-bold truncate ${entry.isMe ? 'text-blue-400' : 'text-slate-200'}`}>
                                            {entry.name} {entry.isMe && '(You)'}
                                        </div>
                                    </div>
                                    {!entry.isMe && entry.lastSeen && entry.lastSeen !== 'simulated' && (
                                        <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                            Last: {formatDisplayDate(
                                                typeof entry.lastSeen === 'number' && entry.lastSeen < 1e11
                                                    ? entry.lastSeen * 1000
                                                    : entry.lastSeen,
                                                { month: 'short', day: 'numeric' }
                                            )}
                                        </div>
                                    )}
                                </div>

                                <div>
                                    {formatValue(entry.value, selectedGame)}
                                </div>
                            </div>
                        ))
                    )}
                </div>
            )}
        </div>
    );
}
