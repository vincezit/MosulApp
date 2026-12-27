import React, { useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export function LastRunGraph({ splits, title = "Previous Performance", sportType = "run" }) {
    const isCycling = ['cycle', 'cycling', 'bike'].includes(sportType);

    const formattedPace = (paceVal) => {
        if (!paceVal || paceVal === 0 || !isFinite(paceVal)) return "--:--";
        const m = Math.floor(paceVal);
        const s = Math.round((paceVal - m) * 60);
        return `${m}:${s.toString().padStart(2, '0')}`;
    };

    const chartData = useMemo(() => {
        if (!splits || !Array.isArray(splits) || splits.length === 0) return [];
        return splits.map((s, idx) => {
            const rawSpeed = s.speed || (s.pace > 0 ? 60 / s.pace : 0);
            const kmVal = s.km ?? (idx + 1);
            return {
                km: kmVal,
                pace: s.pace || 0,
                speed: Number(rawSpeed.toFixed(1)),
                displayValue: isCycling ? `${rawSpeed.toFixed(1)} km/h` : `${formattedPace(s.pace)}/km`
            };
        });
    }, [splits, isCycling]);

    if (chartData.length < 2) return null;

    return (
        <div className="bg-slate-900/40 p-3.5 rounded-2xl border border-slate-800/80 mb-3 animate-fade-in shadow-inner">
            <div className="flex justify-between items-center mb-3">
                <h4 className="text-slate-400 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5">
                    <span className={`w-1.5 h-1.5 rounded-full ${isCycling ? 'bg-emerald-400' : 'bg-blue-400'}`}></span>
                    {title}
                </h4>
                <div className="text-[10px] text-blue-400 font-mono font-semibold">
                    {isCycling ? 'Speed (km/h) vs Dist' : 'Pace (min/km) vs Dist'}
                </div>
            </div>

            <div className="h-28 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 5, right: 8, left: -20, bottom: 0 }}>
                        <XAxis
                            dataKey="km"
                            stroke="#475569"
                            tickLine={false}
                            axisLine={false}
                            tick={{ fontSize: 9 }}
                            label={{ value: 'km', position: 'insideBottomRight', offset: -4, fill: '#475569', fontSize: 9 }}
                        />
                        <YAxis
                            hide
                            reversed={!isCycling} // Reversed for pace (lower min/km = faster), normal for speed
                            domain={['dataMin - 0.5', 'dataMax + 0.5']}
                        />
                        <Tooltip
                            contentStyle={{ backgroundColor: '#090d16', borderColor: '#1e293b', borderRadius: '10px', fontSize: '11px', boxShadow: '0 8px 20px rgba(0,0,0,0.5)' }}
                            itemStyle={{ color: isCycling ? '#34d399' : '#60a5fa', fontWeight: 'bold' }}
                            labelStyle={{ color: '#94a3b8', fontSize: '10px', marginBottom: '2px' }}
                            formatter={(val, name, item) => [item.payload.displayValue, isCycling ? 'Speed' : 'Pace']}
                            labelFormatter={(label) => `Split ${label} km`}
                        />
                        <Line
                            type="monotone"
                            dataKey={isCycling ? "speed" : "pace"}
                            stroke={isCycling ? "#10b981" : "#3b82f6"}
                            strokeWidth={2.5}
                            dot={{ fill: isCycling ? '#059669' : '#1d4ed8', r: 2.5 }}
                            activeDot={{ r: 4.5, fill: isCycling ? '#34d399' : '#60a5fa' }}
                            animationDuration={1000}
                        />
                    </LineChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
}
