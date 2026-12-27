import React, { useMemo } from 'react';

export function ActivityHeatmap({ logs }) {
    const data = useMemo(() => {
        const today = new Date();
        const yearAgo = new Date(today.getFullYear() - 1, today.getMonth(), today.getDate());

        // Find the most recent Sunday to start our grid?
        // Actually, GitHub style is vertically fixed days (Sun-Sat or Mon-Sun).
        // Let's go with 7 rows (days) and 53 columns (weeks).

        const activityMap = {};
        logs.forEach(log => {
            const dateKey = new Date(log.timestamp).toISOString().split('T')[0];
            if (!activityMap[dateKey]) activityMap[dateKey] = new Set();
            activityMap[dateKey].add(log.type);
        });

        // Start from exactly 51 weeks ago (Mon or Sun)
        const start = new Date(today);
        start.setDate(today.getDate() - 364);
        const dayOfWeek = start.getDay();
        const diff = (dayOfWeek === 0 ? 6 : dayOfWeek - 1);
        start.setDate(start.getDate() - diff);

        const weeks = [];
        let currentWeek = [];

        for (let i = 0; i < 371; i++) {
            const d = new Date(start);
            d.setDate(start.getDate() + i);
            const dateStr = d.toISOString().split('T')[0];
            const types = activityMap[dateStr];

            let status = 'none';
            if (types) {
                if (types.has('skip')) status = 'skip';
                else if (types.has('rest') && types.size === 1) status = 'rest';
                else status = 'workout';
            }

            currentWeek.push({ status, date: dateStr, isFuture: d > today });
            if (currentWeek.length === 7) {
                weeks.push(currentWeek);
                currentWeek = [];
            }
        }

        return weeks;
    }, [logs]);

    const getStatusColor = (status, isFuture) => {
        if (isFuture) return 'bg-slate-900/10';
        if (status === 'none') return 'bg-slate-900/50';
        if (status === 'skip') return 'bg-red-500 shadow-sm shadow-red-900/20';
        if (status === 'rest') return 'bg-green-900/40';
        return 'bg-green-500 shadow-sm shadow-green-900/20'; // Workout
    };

    return (
        <div className="space-y-3 animate-fade-in overflow-hidden">
            <h3 className="text-sm font-bold text-slate-500 uppercase tracking-widest px-1">Training Consistency</h3>

            <div className="glass-panel p-3 rounded-2xl border border-slate-800/50 bg-slate-900/10">
                <div className="flex justify-center">
                    <div className="flex gap-[2px] p-1">
                        {data.map((week, weekIdx) => (
                            <div key={weekIdx} className="flex flex-col gap-[2px]">
                                {week.map((day, dayIdx) => (
                                    <div
                                        key={dayIdx}
                                        title={`${day.date}: ${day.status}`}
                                        className={`w-[5px] h-[5px] rounded-[1px] transition-colors ${getStatusColor(day.status, day.isFuture)}`}
                                    />
                                ))}
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex justify-between items-center mt-3 text-[8px] text-slate-500 font-mono uppercase tracking-tighter">
                    <div className="flex items-center gap-2">
                        <div className="flex items-center gap-1">
                            <div className="w-1.5 h-1.5 rounded-sm bg-green-500" />
                            <span>Workout</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <div className="w-1.5 h-1.5 rounded-sm bg-green-900/40" />
                            <span>Rest</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <div className="w-1.5 h-1.5 rounded-sm bg-red-500" />
                            <span>Skip</span>
                        </div>
                    </div>
                    <span>Last 12 Months</span>
                </div>
            </div>
        </div>
    );
}
