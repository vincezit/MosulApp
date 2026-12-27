import React, { useMemo } from 'react';
import { ComposedChart, Line, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine } from 'recharts';
import { generateRunProjections } from '../utils/engine';
import { formatPace } from '../utils/helpers';

// Helper to format chart tooltip
const formatPaceTooltip = (value) => {
    return `${formatPace(value)}/km`;
};

export function RunAnalytics({ userRunProfile, userGoalDist }) {
    const data = useMemo(() => generateRunProjections(userRunProfile.weeklyVol, userGoalDist, userRunProfile.cs), [userRunProfile, userGoalDist]);

    return (
        <div className="glass-panel p-4 rounded-xl mt-6 animate-fade-in">
            <h3 className="font-bold text-lg mb-2">Race Readiness Projection</h3>
            <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="week" stroke="#94a3b8" tick={{ fontSize: 10 }} />
                        <YAxis yAxisId="left" stroke="#94a3b8" label={{ value: 'Capacity (km)', angle: -90, position: 'insideLeft', fill: '#94a3b8', fontSize: 10 }} />
                        <YAxis yAxisId="right" orientation="right" stroke="#60a5fa" domain={['dataMin - 0.5', 'dataMax + 0.5']} reversed={true} tickFormatter={formatPace} label={{ value: 'Pace', angle: 90, position: 'insideRight', fill: '#60a5fa', fontSize: 10 }} />
                        <Tooltip contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155' }} formatter={(value, name) => [name === 'Est. Pace' ? formatPaceTooltip(value) : value, name]} />
                        <Legend />
                        <Bar yAxisId="left" dataKey="longRunCap" name="Capacity (km)" fill="#334155" barSize={20} />
                        <ReferenceLine yAxisId="left" y={userGoalDist} stroke="red" strokeDasharray="3 3" label={{ value: 'GOAL', fill: 'red', fontSize: 10 }} />
                        <Line yAxisId="right" type="monotone" dataKey="pace" name="Est. Pace" stroke="#60a5fa" strokeWidth={2} dot={false} />
                    </ComposedChart>
                </ResponsiveContainer>
            </div>
            <div className="mt-2 text-xs text-slate-400 text-center">
                Simulated progression. Phase switches only when volume capacity meets goal requirements.
            </div>
        </div>
    );
}
