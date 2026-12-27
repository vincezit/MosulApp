import React, { useState, useEffect } from 'react';
import { Icons } from '../Icons';
import { formatDisplayDate } from '../../utils/helpers';

export function MonthlyRecap({ myStats, friendsStats, onClose }) {
    const [currentSlide, setCurrentSlide] = useState(0);

    // Filter relevant stats
    const lastMonth = myStats?.lastMonth;
    if (!lastMonth) return null;

    const monthName = formatDisplayDate(lastMonth.monthId + '-01', { month: 'long', year: 'numeric' });

    // Compare with friends (Rank #)
    // Tonnage Rank
    const tonnageRank = [
        { name: 'You', value: lastMonth.tonnage, isMe: true },
        ...Object.values(friendsStats).map(f => ({ name: f.name, value: f.lastMonth?.tonnage || 0, isMe: false }))
    ].sort((a, b) => b.value - a.value).findIndex(p => p.isMe) + 1;

    // Run Rank
    const runRank = [
        { name: 'You', value: lastMonth.mileage, isMe: true },
        ...Object.values(friendsStats).map(f => ({ name: f.name, value: f.lastMonth?.mileage || 0, isMe: false }))
    ].sort((a, b) => b.value - a.value).findIndex(p => p.isMe) + 1;

    // Shame Rank (Fewest Skips is #1)
    const shameRank = [
        { name: 'You', value: lastMonth.skips, isMe: true },
        ...Object.values(friendsStats).map(f => ({ name: f.name, value: f.lastMonth?.skips || 0, isMe: false }))
    ].sort((a, b) => a.value - b.value).findIndex(p => p.isMe) + 1;

    const slides = [
        {
            title: "VOLUME KING",
            icon: Icons.Dumbbell,
            value: `${(lastMonth.tonnage / 1000).toFixed(1)}`,
            unit: 'TONNES LIFTED',
            rank: tonnageRank,
            color: 'text-yellow-400',
            bg: 'from-yellow-500/20 to-orange-500/5'
        },
        {
            title: "ROAD WARRIOR",
            icon: Icons.Activity,
            value: lastMonth.mileage,
            unit: 'KM RUN',
            rank: runRank,
            color: 'text-blue-400',
            bg: 'from-blue-500/20 to-cyan-500/5'
        },
        {
            title: "CONSISTENCY",
            icon: Icons.Clock, // Or Shame Icon?
            value: lastMonth.skips,
            unit: 'DAYS SKIPPED',
            rank: shameRank,
            color: 'text-red-400',
            bg: 'from-red-500/20 to-pink-500/5',
            sub: lastMonth.skips === 0 ? "PERFECT MONTH!" : "Do better."
        }
    ];

    const nextSlide = () => {
        if (currentSlide < slides.length - 1) setCurrentSlide(prev => prev + 1);
        else onClose(); // Close on last slide
    };

    const slide = slides[currentSlide];

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-sm animate-fade-in">
            <div className="w-full max-w-sm bg-slate-900 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl relative">
                {/* Header */}
                <div className="absolute top-0 w-full p-6 flex justify-between items-center z-10">
                    <div className="text-sm font-bold text-slate-400 uppercase tracking-widest">{monthName} Recap</div>
                    <button onClick={onClose} className="text-slate-500 hover:text-white"><Icons.X /></button>
                </div>

                {/* Content */}
                <div className={`h-[400px] flex flex-col items-center justify-center relative bg-gradient-to-b ${slide.bg} transition-colors duration-500`}>
                    <div className={`text-6xl mb-6 ${slide.color} drop-shadow-lg animate-bounce-custom`}>
                        {<slide.icon />}
                    </div>

                    <h2 className="text-3xl font-black text-white italic tracking-tighter uppercase mb-2">{slide.title}</h2>

                    <div className="flex flex-col items-center gap-1 mb-8">
                        <div className="text-5xl font-black text-white tracking-tight">{slide.value}</div>
                        <div className="text-sm font-bold text-slate-400 tracking-widest uppercase">{slide.unit}</div>
                        {slide.sub && <div className="text-xs font-mono text-slate-500 mt-2">{slide.sub}</div>}
                    </div>

                    <div className="absolute bottom-12 w-full px-8">
                        <div className="bg-black/40 backdrop-blur-md rounded-xl p-4 border border-white/10 flex justify-between items-center">
                            <span className="text-slate-300 font-medium">Your Rank</span>
                            <div className="flex items-center gap-2">
                                <span className="text-xs text-slate-500 uppercase font-bold">Among Friends</span>
                                <span className={`text-2xl font-black ${slide.rank === 1 ? 'text-yellow-400' : 'text-white'}`}>#{slide.rank}</span>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Footer / Progress */}
                <div className="p-6 bg-slate-950 border-t border-slate-800 flex justify-between items-center">
                    <div className="flex gap-2">
                        {slides.map((_, i) => (
                            <div key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === currentSlide ? 'w-8 bg-blue-500' : 'w-2 bg-slate-800'}`} />
                        ))}
                    </div>
                    <button
                        onClick={nextSlide}
                        className="bg-white text-black px-6 py-2 rounded-full font-bold text-sm hover:scale-105 transition-transform"
                    >
                        {currentSlide === slides.length - 1 ? 'CLOSE' : 'NEXT'}
                    </button>
                </div>
            </div>
        </div>
    );
}

// Add simplistic bounce animation in index.css if not present or just rely on pulse
