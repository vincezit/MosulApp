import React, { useState, useMemo } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ScatterChart, Scatter, ZAxis } from 'recharts';
import { generateMockHistory } from '../utils/simulation';
import { calculatePersonalizedK, calculateE1RM, calculateLoadFrom1RM } from '../utils/helpers';

export function OptimizationViz() {
    const [profile, setProfile] = useState('Endurance');
    const [weeks, setWeeks] = useState(12);

    // Generate Data
    const mockLogs = useMemo(() => generateMockHistory(profile, weeks), [profile, weeks]);

    // Analyze Data over time (Simulating the "Learning" process)
    const analysisData = useMemo(() => {
        const data = [];
        const windowSize = 5; // Re-evaluate every 5 sessions for smoothness

        for (let i = 2; i < mockLogs.length; i++) {
            const currentSubset = mockLogs.slice(0, i + 1);
            const latestLog = mockLogs[i];

            // Calculate K based on history available UP TO this point
            const { k, confidence } = calculatePersonalizedK(currentSubset, 'Squat', 30);

            // Performance Calculation (e1RM using constant K=30 standard vs Optimized K)
            const set = latestLog.sets[0];
            const standardE1RM = calculateE1RM(set.weight, set.reps, set.rpe, 30);
            const optimizedE1RM = calculateE1RM(set.weight, set.reps, set.rpe, k);

            data.push({
                session: i,
                k: k,
                confidence: confidence.toFixed(2),
                weight: set.weight,
                reps: set.reps,
                standardE1RM: Math.round(standardE1RM),
                optimizedE1RM: Math.round(optimizedE1RM)
            });
        }
        return data;
    }, [mockLogs]);

    // Curve Visualization Data (Snapshot of current K vs Standard K)
    const curveData = useMemo(() => {
        const currentK = analysisData.length > 0 ? analysisData[analysisData.length - 1].k : 30;
        const curves = [];
        const base1RM = 100; // Normalized

        for (let r = 1; r <= 15; r++) {
            // Load = 1RM / (1 + Reps/K)
            const stdLoad = base1RM / (1 + r / 30);
            const optLoad = base1RM / (1 + r / currentK);

            curves.push({
                reps: r,
                Standard: Math.round(stdLoad),
                Optimized: Math.round(optLoad)
            });
        }
        return curves;
    }, [analysisData]);

    return (
        <div className="space-y-6 animate-fade-in pb-10">
            <div className="flex justify-between items-center bg-slate-900/50 p-4 rounded-xl border border-blue-500/10">
                <h2 className="text-xl font-bold text-white">Algorithm Lab</h2>
                <div className="flex gap-2">
                    <select value={profile} onChange={e => setProfile(e.target.value)} className="bg-slate-950 border border-slate-700 rounded px-2 py-1 text-sm text-white">
                        <option value="Power">Power Profile (Low K)</option>
                        <option value="Endurance">Endurance Profile (High K)</option>
                    </select>
                    <button onClick={() => setWeeks(weeks === 12 ? 24 : 12)} className="bg-slate-800 px-3 py-1 rounded text-xs text-slate-400 hover:text-white">
                        {weeks} Weeks
                    </button>
                </div>
            </div>

            {/* K Evolution Chart */}
            <div className="glass-panel p-4 rounded-xl">
                <h3 className="font-bold text-lg mb-2">Autoregulation Learning Process</h3>
                <p className="text-xs text-slate-400 mb-4">How the algorithm "learns" the athlete's Work Capacity (K) over time from log data.</p>
                <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={analysisData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                            <XAxis dataKey="session" stroke="#94a3b8" label={{ value: 'Sessions', position: 'insideBottomRight', fill: '#94a3b8', fontSize: 10 }} />
                            <YAxis domain={['auto', 'auto']} stroke="#94a3b8" label={{ value: 'Calculated K', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} />
                            <Tooltip contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155' }} />
                            <Legend />
                            <Line type="step" dataKey="k" stroke="#3b82f6" strokeWidth={3} dot={false} name="Personalized K" />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Curve Comparison */}
            <div className="glass-panel p-4 rounded-xl">
                <h3 className="font-bold text-lg mb-2">Work Capacity Curve Impact</h3>
                <p className="text-xs text-slate-400 mb-4">Difference in predicted strength (Load for Reps) between Standard and Optimized K.</p>
                <div className="h-64 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={curveData}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                            <XAxis dataKey="reps" stroke="#94a3b8" label={{ value: 'Reps', position: 'insideBottom', fill: '#94a3b8' }} />
                            <YAxis label={{ value: '% 1RM Limit', angle: -90, position: 'insideLeft', fill: '#94a3b8' }} stroke="#94a3b8" />
                            <Tooltip contentStyle={{ backgroundColor: '#1e293b', borderColor: '#334155' }} />
                            <Legend />
                            <Line type="monotone" dataKey="Standard" stroke="#94a3b8" strokeDasharray="5 5" name="Standard (K=30)" />
                            <Line type="monotone" dataKey="Optimized" stroke="#10b981" strokeWidth={3} name={`Optimized (K=${analysisData.length > 0 ? analysisData[analysisData.length - 1].k : 30})`} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    );
}
