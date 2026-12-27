import React, { useState } from 'react';
import { ComposedChart, LineChart, Line, AreaChart, Area, BarChart, Bar, Cell, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts';
import { getLiftKey, getLiftFamily, calculateE1RM, getExerciseMetadata, calculateGeneticLimit, calculateOptimization1RM, calculateCompetitive1RM, isTrueCoreSBD, formatDisplayDate } from '../utils/helpers';
import { simulateProgression } from '../utils/simulation';
import { project12WeekMax } from '../utils/progression';
import { calculateLevel, calculateRunLevel } from '../utils/standards';
import { SCALAR_MATRIX } from '../utils/mhe/scalars';
import { calculatePhysiologicalSmaxBounds } from '../utils/mhe/mheProgression';
import { RunAnalytics } from './RunAnalytics';
import { ActivityHeatmap } from './ActivityHeatmap';
import { PRDashboard } from './PRDashboard';
import { BodyFatigueMap } from './BodyFatigueMap';
import { MuscleMap } from './MuscleMap';
import { Icons } from './Icons';

const DashboardCard = ({ title, children, className }) => (
    <div className={`bg-slate-900/50 border border-slate-800 p-4 rounded-lg shadow-sm ${className}`}>
        <div className="flex items-center gap-2 mb-3">
            <div className="h-1 w-1 bg-blue-500 rounded-full"></div>
            <h3 className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">{title}</h3>
        </div>
        {children}
    </div>
);

export const Analytics = React.memo(function Analytics({ logs, user1RM, mheStates = {}, userStats = {}, kBase, userRunProfile, userGoalDist, program, expLevel, lifetimeStats, userBodyweight, userAge = 25, userSex = 'M', systemicFatigue, exerciseLibrary }) {
    const [activeTab, setActiveTab] = useState('status');
    const [progressionWindow, setProgressionWindow] = useState(30);

    // --- DATA PROCESSING FOR WIDGETS ---

    // FILTRATION: Logs for Analytics must be actual exercises (not 'skip' or 'rest')
    // We keep 'run', 'cycle', 'swim', etc for Volume/Fatigue if configured, but definitely exclude skips.
    const validLogs = logs.filter(l => l.exercise && !['skip', 'rest'].includes(l.type));

    // 12-Week Projection (Asymptotic Model)
    const projectedMaxes = React.useMemo(() => {
        return project12WeekMax(user1RM, userBodyweight, expLevel, program, validLogs, userStats) || {};
    }, [user1RM, userBodyweight, expLevel, program, validLogs, userStats]);

    // 1. Volume History (Last 7 Sessions)
    const getVolumeHistory = () => {
        const history = [];
        // Group by Date
        const grouped = {};
        validLogs.forEach(l => {
            // ... (rest of function is fine, just need to make sure I don't break content below)
            const date = formatDisplayDate(l.timestamp, { weekday: 'short' });
            if (!grouped[date]) grouped[date] = 0;
            if (l.sets) {
                l.sets.forEach(s => {
                    grouped[date] += (Number(s.weight) * Number(s.reps));
                });
            }
        });

        // Convert to array
        const sortedDates = Object.keys(grouped).slice(-7); // Last 7 unique days
        return sortedDates.map(d => ({ name: d, load: grouped[d] }));
    };

    const volumeData = getVolumeHistory();
    // Fallback Mock if empty
    const displayVolume = volumeData.length > 0 ? volumeData : [
        { name: 'Mon', load: 0 }, { name: 'Tue', load: 0 }, { name: 'Wed', load: 0 },
        { name: 'Thu', load: 0 }, { name: 'Fri', load: 0 }, { name: 'Sat', load: 0 }, { name: 'Sun', load: 0 }
    ];

    // 2. Fatigue Map (Recent Systemic Stress by Group)
    const getFatigueMap = () => {
        const map = {};
        const now = Date.now();
        const oneWeekMs = 7 * 24 * 60 * 60 * 1000;

        validLogs.forEach(l => {
            if (now - l.timestamp > oneWeekMs) return;
            if (!l.exercise || !l.sets) return;

            const meta = getExerciseMetadata(l.exercise);
            const customEx = exerciseLibrary?.find(ex => ex.name.toLowerCase() === l.exercise.toLowerCase());
            const musclesConfig = l.muscles || (customEx && customEx.muscles) || meta.muscles || {};

            let numSets = 0;
            l.sets.forEach(s => {
                if (s.completed === false) return;

                // Convert endurance volume into equivalent "sets" for the heatmap
                if (['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(l.type) || meta.category === 'Endurance') {
                    const loggedDuration = Number(s.reps) || 0;
                    const loggedDistance = Number(s.weight) || 0;
                    const durationInMins = loggedDuration > 0 ? loggedDuration : (loggedDistance > 0 ? loggedDistance * 6 : 30);

                    const rpe = Number(s.rpe) || 2;
                    let intensityMult = 1.0;
                    if (rpe >= 4) intensityMult = 1.5;
                    else if (rpe <= 1) intensityMult = 0.5;

                    // Roughly 5 mins of aerobic work equals 1 strength set of visual fatigue mapping
                    numSets += (durationInMins / 5) * intensityMult;
                } else {
                    // Strength exercises remain exactly 1 set = 1 unit
                    numSets += 1;
                }
            });

            Object.entries(musclesConfig).forEach(([muscle, percentage]) => {
                const contribution = (numSets * (percentage / 100)) * (100 / 12);
                map[muscle] = (map[muscle] || 0) + contribution;
            });
        });

        Object.keys(map).forEach(k => {
            map[k] = Math.min(100, Math.round(map[k]));
        });

        return map;
    };
    const fatigueData = getFatigueMap();

    // 3. Readiness (Mock/Calculated)
    // Use validLogs for last workout time? Or any logs?
    // If I skipped today, I am logically rested. So last VALID workout matters.
    const lastWorkoutTime = validLogs.length > 0 ? Math.max(...validLogs.map(l => l.timestamp)) : 0;
    const hoursSinceLast = (Date.now() - lastWorkoutTime) / (1000 * 60 * 60);
    let readinessScore = 100;
    if (hoursSinceLast < 12) readinessScore = 40;
    else if (hoursSinceLast < 24) readinessScore = 70;
    else if (hoursSinceLast < 48) readinessScore = 90;

    // --- END DATA PROCESSING ---

    const simpleMovingAverage = (data, windowSize) => data.map((entry, index) => {
        const start = Math.max(0, index - windowSize + 1);
        const subset = data.slice(start, index + 1);
        const sum = subset.reduce((a, b) => a + b.e1rm, 0);
        return { ...entry, e1rm: Math.round(sum / subset.length) };
    });

    const getProjection = (liftName, currentMax) => {
        const key = getLiftKey(liftName);
        const family = getLiftFamily(key);

        let targetKey = null;
        if (family === 'squat') targetKey = 'squat';
        else if (family === 'bench') targetKey = 'bench';
        else if (family === 'deadlift') targetKey = 'deadlift';
        else if (family === 'ohp' || family === 'press') targetKey = 'ohp';

        if (targetKey && projectedMaxes[targetKey]) {
            return projectedMaxes[targetKey];
        }

        // Special case for Endurance
        if (liftName.toLowerCase().includes('run') && projectedMaxes.run) {
            return projectedMaxes.run.cs; // Return CS for plotting
        }
        return null;
    };

    const processData = (exercise, nDays = 30) => {
        const strictKey = getLiftKey(exercise);
        const familyKey = getLiftFamily(strictKey);
        const liftFamily = familyKey || 'bench';

        // 1. RESOLVE LOGS FIRST FOR SANITY CHECKING
        const exerciseLogs = validLogs.filter(l => {
            if (l.isExcluded) return false;
            if (['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(l.type)) return false;
            const logKey = getLiftKey(l.exercise);
            const isExactMatch = logKey === strictKey;
            const config = SCALAR_MATRIX[logKey];
            const isCanonicalVariant = config && config.parent === familyKey && config.scalar === 1.0;
            return isExactMatch || isCanonicalVariant;
        }).sort((a, b) => a.timestamp - b.timestamp);

        const effectiveK = kBase || 36;

        // Pre-compute session e1RMs for actual logs (strictly blank Epley/Brzycki, never reverse-fatigue divided)
        const sessionLogPoints = [];
        exerciseLogs.forEach(log => {
            if (!log.sets) return;
            const validSets = log.sets.filter(s => {
                const w = Number(s.weight) || 0;
                const r = Number(s.reps) || 0;
                const rpe = Number(s.rpe) || 0;
                return w > 0 && r > 0 && r <= 20 && (rpe >= 6.5 || s.isPerfectMatch);
            });
            if (validSets.length > 0) {
                let sessionBest = 0;
                let topSet = null;

                validSets.forEach(s => {
                    const val = calculateE1RM(s.weight, s.reps, s.rpe || 10, effectiveK);
                    if (val > sessionBest) {
                        sessionBest = val;
                        topSet = s;
                    }
                });

                if (sessionBest > 0 && topSet) {
                    sessionLogPoints.push({
                        e1rm: Math.round(sessionBest * 10) / 10,
                        timestamp: log.timestamp,
                        topSet: topSet,
                        sets: validSets
                    });
                }
            }
        });

        // 2. RESOLVE ACTIVE CURRENT ESTIMATION
        let currentEstimation = 0;
        if (user1RM) {
            const rawVal = user1RM[strictKey];
            if (rawVal !== undefined && rawVal !== null) {
                currentEstimation = typeof rawVal === 'object' ? Number(rawVal.e1rm) || 0 : Number(rawVal) || 0;
            }
            if (currentEstimation === 0 && user1RM[familyKey]) {
                const rawFam = user1RM[familyKey];
                currentEstimation = typeof rawFam === 'object' ? Number(rawFam.e1rm) || 0 : Number(rawFam) || 0;
            }
        }

        const mheState = mheStates[familyKey] || mheStates[strictKey] || {};
        if (currentEstimation === 0 && mheState.observations && mheState.observations.length > 0) {
            const lastObs = mheState.observations[mheState.observations.length - 1];
            if (lastObs && lastObs.z > 0) currentEstimation = Math.round(lastObs.z * 10) / 10;
        }

        if (currentEstimation === 0 && sessionLogPoints.length > 0) {
            currentEstimation = sessionLogPoints[sessionLogPoints.length - 1].e1rm;
        }

        const bw = Number(userBodyweight) || 75;
        if (currentEstimation === 0) {
            currentEstimation = (familyKey === 'deadlift' || familyKey === 'squat') ? Math.round(bw * 1.0) : Math.round(bw * 0.75);
        }

        // 3. SMAX & PHYSIOLOGICAL BOUNDS (Prevents 853kg Max Bench Explosion)
        const logMax = sessionLogPoints.length > 0 ? Math.max(...sessionLogPoints.map(d => d.e1rm)) : 0;
        const startingStrength = mheState.startingStrength || (sessionLogPoints.length > 0 ? sessionLogPoints[0].e1rm : currentEstimation);

        // Sanitize currentEstimation if it is wildly corrupted relative to actual logs
        const prelimBounds = calculatePhysiologicalSmaxBounds({
            lift: liftFamily,
            sex: userSex || 'M',
            age: userAge || 25,
            bodyweight: bw,
            startingStrength: logMax > 0 ? Math.min(startingStrength, logMax) : startingStrength,
            currentStrength: logMax > 0 ? logMax : currentEstimation,
            scalar: 1.0,
            prior: mheState.sPrior || 0
        });

        if (currentEstimation > prelimBounds.upperS) {
            currentEstimation = logMax > 0 ? logMax : prelimBounds.plSmax;
        }

        const bounds = calculatePhysiologicalSmaxBounds({
            lift: liftFamily,
            sex: userSex || 'M',
            age: userAge || 25,
            bodyweight: bw,
            startingStrength,
            currentStrength: currentEstimation,
            scalar: 1.0,
            prior: mheState.sPrior || 0
        });

        const geneticPot = Math.round(bounds.plSmax || Math.min(calculateGeneticLimit(exercise, bw), bounds.upperS));
        const rawSMax = mheState.globSmax && mheState.globSmax > 0 ? mheState.globSmax : geneticPot;
        const sMax = Math.round(Math.min(Math.max(rawSMax, bounds.lowerS), bounds.upperS) * 10) / 10;

        // 4. HISTORICAL RECORD (PR)
        let familyPR = 0;
        if (lifetimeStats) {
            const coreStat = lifetimeStats[strictKey] || lifetimeStats[familyKey];
            if (coreStat && coreStat.e1rm > 0) {
                familyPR = coreStat.e1rm;
            }
        }
        // Sanitize familyPR against corrupted legacy artifacts
        if (familyPR > bounds.upperS || (logMax > 0 && familyPR > logMax * 1.15 && familyPR > currentEstimation * 1.05)) {
            familyPR = logMax > 0 ? logMax : currentEstimation;
        }
        const historicalPR = Math.round(Math.max(familyPR, logMax, currentEstimation) * 10) / 10;

        // 5. GENERATE TIMELINE DATA CENTERED AT TODAY (-n to +n days)
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const todayMs = today.getTime();
        const DAY_MS = 24 * 60 * 60 * 1000;

        const logsByDayOffset = {};
        sessionLogPoints.forEach(pt => {
            const ptDate = new Date(pt.timestamp);
            ptDate.setHours(0, 0, 0, 0);
            const dayOffset = Math.round((ptDate.getTime() - todayMs) / DAY_MS);
            if (dayOffset >= -nDays && dayOffset <= 0) {
                if (currentEstimation > 0 && (pt.e1rm > currentEstimation * 1.6 || pt.e1rm < currentEstimation * 0.35)) {
                    return;
                }
                if (!logsByDayOffset[dayOffset] || pt.e1rm > logsByDayOffset[dayOffset].e1rm) {
                    logsByDayOffset[dayOffset] = pt;
                }
            }
        });

        // 6. ASYMPTOTIC PROJECTION RATE & MHE UNCERTAINTY SHADOW BAND
        const projected12W = getProjection(exercise);
        const defaultGainMult = (expLevel === 'beg' || expLevel === 'untrained') ? 1.08 : expLevel === 'int' ? 1.04 : 1.02;
        const rawTarget12W = (projected12W && projected12W > currentEstimation)
            ? projected12W
            : (currentEstimation * defaultGainMult);

        // Clamp 12-week target so it cannot exceed 45% of remaining headroom to sMax in 84 days
        const max12W = currentEstimation + Math.max(0.5, (sMax - currentEstimation) * 0.45);
        const target12W = Math.min(rawTarget12W, max12W);

        let kDaily = 0.0012;
        const numDiff = sMax - target12W;
        const denDiff = sMax - currentEstimation;
        if (denDiff > 0.5 && numDiff > 0.2 && numDiff < denDiff) {
            const rawK = -Math.log(numDiff / denDiff) / 84;
            kDaily = Math.min(Math.max(rawK, 0.0002), 0.0065);
        }

        // MHE Uncertainty Band Parameters
        const rawRse = Number(mheState.rse) || (currentEstimation * 0.025);
        const rse = Math.min(Math.max(rawRse, 1.25), Math.max(2.5, currentEstimation * 0.08));
        const certainty = Math.min(Math.max(Number(mheState.lastCertainty ?? mheState.certainty ?? 0.65), 0.15), 1.0);
        const sigma0 = rse * (1.25 - 0.5 * certainty);

        const chartData = [];
        const nonNullValues = [];

        for (let d = -nDays; d <= nDays; d++) {
            const dateObj = new Date(todayMs + d * DAY_MS);
            const dateLabel = dateObj.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
            const logEntry = logsByDayOffset[d];

            let actualVal = null;
            let hasWorkout = false;
            let bestSetDesc = null;

            if (d < 0) {
                if (logEntry) {
                    actualVal = logEntry.e1rm;
                    hasWorkout = true;
                    const top = logEntry.topSet || (logEntry.sets && logEntry.sets[0]);
                    if (top) {
                        bestSetDesc = `${top.weight}kg × ${top.reps}${top.rpe ? ` @ RPE ${top.rpe}` : ''}`;
                    }
                    nonNullValues.push(actualVal);
                }
            } else if (d === 0) {
                actualVal = (logEntry && logEntry.e1rm) ? logEntry.e1rm : currentEstimation;
                hasWorkout = !!logEntry;
                const top = (logEntry && logEntry.topSet) || (logEntry && logEntry.sets && logEntry.sets[0]);
                if (top) {
                    bestSetDesc = `${top.weight}kg × ${top.reps}${top.rpe ? ` @ RPE ${top.rpe}` : ''}`;
                }
                nonNullValues.push(actualVal);
            }

            let projectedVal = null;
            let ciLower = null;
            let ciUpper = null;
            let ciRange = null;

            if (d >= 0) {
                const anchorS0 = (logsByDayOffset[0] && logsByDayOffset[0].e1rm) ? logsByDayOffset[0].e1rm : currentEstimation;
                const effSMax = Math.max(sMax, anchorS0);
                const pVal = effSMax - (effSMax - anchorS0) * Math.exp(-kDaily * d);
                projectedVal = Math.round(pVal * 10) / 10;

                // Horizon Uncertainty Shadow Band (80% Confidence Interval = +-1.28 * Delta(d))
                const deltaD = sigma0 * (1 + 0.18 * Math.sqrt(d) * (1.3 - 0.6 * certainty));
                const bandHalfWidth = 1.28 * deltaD;

                ciUpper = Math.min(effSMax, Math.round((projectedVal + bandHalfWidth) * 10) / 10);
                ciLower = Math.max(Math.round(anchorS0 * 0.5 * 10) / 10, Math.round((projectedVal - bandHalfWidth) * 10) / 10);
                if (ciUpper < projectedVal) ciUpper = projectedVal;
                if (ciLower > projectedVal) ciLower = projectedVal;
                ciRange = [ciLower, ciUpper];

                nonNullValues.push(projectedVal, ciLower, ciUpper);
            }

            chartData.push({
                dayOffset: d,
                displayDate: d === 0 ? 'Today' : (d % Math.ceil(nDays / 3) === 0 ? dateLabel : ''),
                dateLabel,
                actualE1RM: actualVal,
                projectedE1RM: projectedVal,
                ciLower,
                ciUpper,
                ciRange,
                hasWorkout,
                bestSetDesc,
                isToday: d === 0
            });
        }

        // Compute sensible Y-Axis domain bounded cleanly
        const validYValues = nonNullValues.filter(v => v > 0);
        let minY = validYValues.length > 0 ? Math.min(...validYValues) : currentEstimation * 0.9;
        let maxY = validYValues.length > 0 ? Math.max(...validYValues) : currentEstimation * 1.1;
        const padding = Math.max(5, (maxY - minY) * 0.15);
        minY = Math.max(0, Math.floor((minY - padding) / 5) * 5);
        maxY = Math.ceil((maxY + padding) / 5) * 5;
        if (maxY <= minY) maxY = minY + 20;

        return {
            data: chartData,
            currentEstimation,
            historicalPR,
            sMax,
            geneticPot,
            certaintyPct: Math.round(certainty * 100),
            yDomain: [minY, maxY]
        };
    };

    const getStandardColor = (level) => {
        switch (level) {
            case 'Elite': return 'text-fuchsia-400';
            case 'Advanced': return 'text-violet-400';
            case 'Intermediate': return 'text-blue-400';
            case 'Novice': return 'text-green-400';
            default: return 'text-slate-500';
        }
    };

    const getProgressColor = (level) => {
        switch (level) {
            case 'Elite': return 'from-violet-600 to-fuchsia-600';
            case 'Advanced': return 'from-blue-600 to-violet-600';
            case 'Intermediate': return 'from-green-600 to-blue-600';
            case 'Novice': return 'from-slate-600 to-green-600';
            default: return 'from-slate-700 to-slate-500';
        }
    };

    return (
        <div className="space-y-8 animate-fade-in pb-20">
            <header className="mb-8 border-b border-slate-800 pb-4 flex justify-between items-end">
                <div>
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-1">PERFORMANCE METRICS</p>
                    <h2 className="text-3xl font-black text-white tracking-tighter">ANALYTICS & TRENDS</h2>
                </div>
                <div className="flex bg-slate-900 border border-slate-800 p-0.5">
                    <button
                        onClick={() => setActiveTab('status')}
                        className={`px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'status' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-white'}`}
                    >
                        Status
                    </button>
                    <button
                        onClick={() => setActiveTab('lifetime')}
                        className={`px-4 py-1.5 text-xs font-bold uppercase tracking-wider transition-all ${activeTab === 'lifetime' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-white'}`}
                    >
                        Lifetime
                    </button>
                </div>
            </header>

            {activeTab === 'status' ? (
                <div className="animate-fade-in space-y-8">
                    {/* DASHBOARD WIDGETS */}
                    {/* Readiness Badge + Volume Load */}
                    <div className="flex items-center gap-4 mb-4">
                        <div className={`flex items-center gap-3 px-4 py-2 rounded-lg border ${readinessScore >= 80 ? 'border-green-500/30 bg-green-500/5' : readinessScore >= 50 ? 'border-yellow-500/30 bg-yellow-500/5' : 'border-red-500/30 bg-red-500/5'}`}>
                            <div className={`text-2xl font-black ${readinessScore >= 80 ? 'text-green-400' : readinessScore >= 50 ? 'text-yellow-400' : 'text-red-400'}`}>
                                {readinessScore}
                            </div>
                            <div className="text-[9px] text-slate-500 uppercase tracking-widest leading-tight">Recovery<br />Score</div>
                        </div>
                        <div className="flex-1 text-right">
                            <div className="text-[9px] text-slate-500 uppercase tracking-widest">
                                {readinessScore >= 80 ? 'Ready to push' : readinessScore >= 50 ? 'Moderate load OK' : 'Consider deload'}
                            </div>
                        </div>
                    </div>

                    <div className="space-y-4">
                        <DashboardCard title="Volume Load (Weekly)" className="h-48">
                            <ResponsiveContainer width="100%" height="100%">
                                <AreaChart data={displayVolume}>
                                    <defs>
                                        <linearGradient id="colorLoad" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                                            <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                        </linearGradient>
                                    </defs>
                                    <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#64748b' }} />
                                    <Tooltip contentStyle={{ background: '#1e293b', border: 'none', borderRadius: '4px', fontSize: '10px', color: '#fff' }} />
                                    <Area type="monotone" dataKey="load" stroke="#3b82f6" fillOpacity={1} fill="url(#colorLoad)" />
                                </AreaChart>
                            </ResponsiveContainer>
                        </DashboardCard>

                        <DashboardCard title="Fatigue Map">
                            <div className="flex justify-center -mt-4">
                                <MuscleMap muscles={fatigueData} readOnly={true} />
                            </div>
                            {systemicFatigue && (systemicFatigue.cns > 0.1 || systemicFatigue.axial > 0.1) && (
                                <div style={{ display: 'flex', gap: '8px', fontSize: '11px', marginTop: '12px' }}>
                                    <div style={{ flex: 1, background: 'rgba(15,23,42,0.8)', borderRadius: '8px', padding: '6px 8px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <span style={{ color: '#94a3b8' }}>CNS</span>
                                            <span style={{ color: systemicFatigue.cns > 3 ? '#f87171' : '#60a5fa', fontWeight: 600 }}>
                                                {systemicFatigue.cns > 3 ? '⚠ High' : systemicFatigue.cns > 1 ? 'Moderate' : 'Low'}
                                            </span>
                                        </div>
                                        <div style={{ height: '4px', background: '#1e293b', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{
                                                height: '100%', borderRadius: '4px',
                                                background: systemicFatigue.cns > 3 ? '#f87171' : '#60a5fa',
                                                width: `${Math.min(100, (systemicFatigue.cns / 8) * 100)}%`,
                                                transition: 'width 0.3s ease'
                                            }} />
                                        </div>
                                    </div>
                                    <div style={{ flex: 1, background: 'rgba(15,23,42,0.8)', borderRadius: '8px', padding: '6px 8px' }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                                            <span style={{ color: '#94a3b8' }}>Axial</span>
                                            <span style={{ color: systemicFatigue.axial > 5 ? '#f87171' : '#a78bfa', fontWeight: 600 }}>
                                                {systemicFatigue.axial > 5 ? '⚠ High' : systemicFatigue.axial > 2 ? 'Moderate' : 'Low'}
                                            </span>
                                        </div>
                                        <div style={{ height: '4px', background: '#1e293b', borderRadius: '4px', overflow: 'hidden' }}>
                                            <div style={{
                                                height: '100%', borderRadius: '4px',
                                                background: systemicFatigue.axial > 5 ? '#f87171' : '#a78bfa',
                                                width: `${Math.min(100, (systemicFatigue.axial / 12) * 100)}%`,
                                                transition: 'width 0.3s ease'
                                            }} />
                                        </div>
                                    </div>
                                </div>
                            )}
                        </DashboardCard>
                    </div>

                    {/* 1RM PROGRESSION CHARTS */}
                    <div className="space-y-6">
                        <div className="flex justify-between items-center mb-2">
                            <div className="flex items-center gap-2">
                                <div className="h-1.5 w-1.5 bg-blue-500 rounded-full"></div>
                                <h3 className="text-xs font-bold text-white uppercase tracking-widest">Estimated 1RM Progression</h3>
                            </div>
                            <div className="flex items-center gap-1 bg-slate-900 border border-slate-800 p-0.5 rounded">
                                {[14, 30, 60].map(days => (
                                    <button
                                        key={days}
                                        onClick={() => setProgressionWindow(days)}
                                        className={`px-2 py-0.5 text-[9px] font-mono font-bold rounded transition-all ${progressionWindow === days ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-500 hover:text-slate-300'}`}
                                    >
                                        ±{days}d
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6">
                            {['Squat', 'Bench Press', 'Deadlift'].map(ex => {
                                const { data, currentEstimation, historicalPR, sMax, geneticPot, certaintyPct, yDomain } = processData(ex, progressionWindow);
                                const gradId = `mheShadow-${getLiftKey(ex)}`;

                                return (
                                    <div key={ex} className="bg-black border border-slate-800 p-6 hover:border-blue-500/50 transition-colors group relative overflow-hidden">
                                        {sMax > 0 && (
                                            <div className="absolute top-0 right-0 p-1 bg-slate-900 border-l border-b border-slate-800 text-[9px] font-mono text-slate-500">
                                                PHYSIOLOGICAL CEILING: {sMax}KG · CERTAINTY: {certaintyPct}%
                                            </div>
                                        )}
                                        <div className="flex justify-between items-end mb-4">
                                            <div>
                                                <h3 className="text-xl font-black text-white tracking-tighter uppercase">{ex}</h3>
                                                {historicalPR > currentEstimation && (
                                                    <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                                        Peak PR: <span className="text-slate-300 font-bold">{historicalPR}kg</span>
                                                    </div>
                                                )}
                                            </div>
                                            <div className="text-right flex flex-col items-end">
                                                <span className="text-xs font-bold text-slate-500 uppercase tracking-wider">Current Estimated 1RM</span>
                                                <span className="text-2xl font-black text-blue-500 leading-none">{currentEstimation}<span className="text-sm text-slate-600 ml-0.5">kg</span></span>
                                            </div>
                                        </div>

                                        {/* Chart Mini-Legend */}
                                        <div className="flex items-center justify-between text-[9px] font-mono text-slate-500 mb-2 px-1">
                                            <div className="flex items-center gap-3 flex-wrap">
                                                <span className="flex items-center gap-1.5">
                                                    <span className="w-2 h-2 rounded-full bg-blue-500 inline-block"></span>
                                                    Actual (-{progressionWindow}d)
                                                </span>
                                                <span className="flex items-center gap-1.5">
                                                    <span className="w-3 h-0.5 bg-purple-500 inline-block border-t border-dashed border-purple-400"></span>
                                                    Projected (+{progressionWindow}d)
                                                </span>
                                                <span className="flex items-center gap-1.5">
                                                    <span className="w-2.5 h-2 rounded-sm bg-purple-500/25 border border-purple-500/40 inline-block"></span>
                                                    PR Shadow Band (80% CI)
                                                </span>
                                            </div>
                                            <span className="text-blue-400 font-bold">● TODAY (Center)</span>
                                        </div>

                                        <div className="h-44 w-full">
                                            {data.length > 0 ?
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <ComposedChart data={data}>
                                                        <defs>
                                                            <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
                                                                <stop offset="0%" stopColor="#a855f7" stopOpacity={0.28} />
                                                                <stop offset="100%" stopColor="#6366f1" stopOpacity={0.10} />
                                                            </linearGradient>
                                                        </defs>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" vertical={false} />
                                                        <XAxis
                                                            dataKey="dayOffset"
                                                            type="number"
                                                            domain={[-progressionWindow, progressionWindow]}
                                                            ticks={[-progressionWindow, Math.round(-progressionWindow / 2), 0, Math.round(progressionWindow / 2), progressionWindow]}
                                                            tickFormatter={(val) => {
                                                                if (val === 0) return 'TODAY';
                                                                return val > 0 ? `+${val}d` : `${val}d`;
                                                            }}
                                                            stroke="#475569"
                                                            tick={{ fontSize: 9, fontFamily: 'monospace' }}
                                                            axisLine={false}
                                                            tickLine={false}
                                                        />
                                                        <YAxis
                                                            stroke="#475569"
                                                            domain={yDomain}
                                                            tick={{ fontSize: 9, fontFamily: 'monospace' }}
                                                            axisLine={false}
                                                            tickLine={false}
                                                            dx={-5}
                                                            unit="kg"
                                                        />
                                                        <ReferenceLine
                                                            x={0}
                                                            stroke="#3b82f6"
                                                            strokeWidth={1.5}
                                                            strokeDasharray="3 3"
                                                        />
                                                        <Tooltip
                                                            content={({ active, payload }) => {
                                                                if (active && payload && payload.length) {
                                                                    const d = payload[0].payload;
                                                                    return (
                                                                        <div className="bg-slate-950 border border-slate-800 p-2.5 rounded-lg shadow-xl text-[10px] font-mono">
                                                                            <div className="flex justify-between items-center gap-3 border-b border-slate-800 pb-1 mb-1.5">
                                                                                <span className="text-slate-400 font-bold">{d.dateLabel}</span>
                                                                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase ${d.dayOffset === 0 ? 'bg-blue-500/20 text-blue-400' : d.dayOffset < 0 ? 'bg-slate-800 text-slate-400' : 'bg-purple-500/20 text-purple-400'}`}>
                                                                                    {d.dayOffset === 0 ? 'TODAY' : d.dayOffset < 0 ? `${Math.abs(d.dayOffset)}d ago` : `+${d.dayOffset}d`}
                                                                                </span>
                                                                            </div>
                                                                            {d.actualE1RM !== null && (
                                                                                <div className="flex justify-between items-center gap-3 text-blue-400">
                                                                                    <span>{d.dayOffset === 0 ? 'Current 1eRM:' : 'Logged 1eRM:'}</span>
                                                                                    <span className="font-bold">{d.actualE1RM}kg</span>
                                                                                </div>
                                                                            )}
                                                                            {d.bestSetDesc && (
                                                                                <div className="text-[9px] text-slate-500 mt-0.5">
                                                                                    Set: {d.bestSetDesc}
                                                                                </div>
                                                                            )}
                                                                            {d.projectedE1RM !== null && (
                                                                                <div className="flex justify-between items-center gap-3 text-purple-400 mt-1">
                                                                                    <span>{d.dayOffset === 0 ? 'Base Target:' : 'Projected 1eRM:'}</span>
                                                                                    <span className="font-bold">{d.projectedE1RM}kg</span>
                                                                                </div>
                                                                            )}
                                                                            {d.ciLower !== null && d.ciUpper !== null && d.dayOffset >= 0 && (
                                                                                <div className="flex justify-between items-center gap-3 text-indigo-300/80 mt-0.5 text-[9px]">
                                                                                    <span>PR Shadow (80% CI):</span>
                                                                                    <span>{d.ciLower}–{d.ciUpper}kg</span>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    );
                                                                }
                                                                return null;
                                                            }}
                                                            cursor={{ stroke: '#334155', strokeWidth: 1 }}
                                                        />
                                                        {/* MHE Uncertainty Shadow Band (Future Confidence Interval) */}
                                                        <Area
                                                            type="monotone"
                                                            dataKey="ciRange"
                                                            stroke="#a855f7"
                                                            strokeOpacity={0.25}
                                                            strokeWidth={1}
                                                            fill={`url(#${gradId})`}
                                                            connectNulls={true}
                                                            dot={false}
                                                            activeDot={false}
                                                            isAnimationActive={false}
                                                        />
                                                        {/* Past Actual Performance Line */}
                                                        <Line
                                                            type="monotone"
                                                            dataKey="actualE1RM"
                                                            stroke="#3b82f6"
                                                            strokeWidth={2}
                                                            connectNulls={true}
                                                            dot={(props) => {
                                                                const { cx, cy, payload } = props;
                                                                if (!payload) return null;
                                                                if (payload.dayOffset === 0) {
                                                                    return (
                                                                        <g key={`dot-${payload.dayOffset}`}>
                                                                            <circle cx={cx} cy={cy} r={5} fill="#3b82f6" fillOpacity={0.3} />
                                                                            <circle cx={cx} cy={cy} r={3} fill="#60a5fa" stroke="#ffffff" strokeWidth={1} />
                                                                        </g>
                                                                    );
                                                                }
                                                                if (payload.hasWorkout) {
                                                                    return (
                                                                        <circle
                                                                            key={`dot-${payload.dayOffset}`}
                                                                            cx={cx}
                                                                            cy={cy}
                                                                            r={3}
                                                                            fill="#3b82f6"
                                                                            stroke="#0f172a"
                                                                            strokeWidth={1}
                                                                        />
                                                                    );
                                                                }
                                                                return null;
                                                            }}
                                                            activeDot={{ r: 5, fill: '#60a5fa' }}
                                                        />
                                                        {/* Future Projection Curve (Dashed) */}
                                                        <Line
                                                            type="monotone"
                                                            dataKey="projectedE1RM"
                                                            stroke="#a855f7"
                                                            strokeWidth={2}
                                                            strokeDasharray="4 4"
                                                            connectNulls={true}
                                                            dot={false}
                                                            activeDot={{ r: 4, fill: '#c084fc' }}
                                                        />
                                                    </ComposedChart>
                                                </ResponsiveContainer>
                                                :
                                                <div className="h-full flex items-center justify-center border border-dashed border-slate-800 bg-slate-900/20">
                                                    <span className="text-slate-600 text-[10px] font-mono uppercase tracking-widest">No Data</span>
                                                </div>
                                            }
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                        {userRunProfile && <RunAnalytics userRunProfile={userRunProfile} userGoalDist={userGoalDist || 10} />}
                    </div>
                </div>
            ) : (
                <div className="animate-fade-in space-y-8">
                    {/* LEVEL CARDS */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {['squat', 'bench', 'deadlift'].map(lift => {
                            const familyKey = getLiftFamily(getLiftKey(lift));

                            // Canonical alias table to bridge legacy lowercase keys and normalized canonical keys
                            const CANONICAL_ALIASES = {
                                squat: ['squat', 'Barbell Squat', 'Back Squat', 'Squat', 'back_squat', 'barbell_squat'],
                                bench: ['bench', 'Bench Press', 'Barbell Bench Press', 'Bench', 'bench_press', 'barbell_bench', 'barbell_bench_press'],
                                deadlift: ['deadlift', 'Deadlift', 'Conventional Deadlift', 'Barbell Deadlift', 'conventional_deadlift', 'barbell_deadlift']
                            };
                            const aliases = CANONICAL_ALIASES[lift] || [lift, familyKey];

                            // 1. Direct canonical PR from user1RM (checks all canonical & legacy keys)
                            let currentBest = 0;
                            if (user1RM && typeof user1RM === 'object') {
                                for (const alias of aliases) {
                                    const val = user1RM[alias];
                                    if (val !== undefined && val !== null) {
                                        const num = typeof val === 'object' ? (Number(val.e1rm || val.weight) || 0) : (Number(val) || 0);
                                        if (num > currentBest) currentBest = num;
                                    }
                                }
                                // Also scan any custom key in user1RM that is a true core SBD for this lift
                                Object.entries(user1RM).forEach(([k, val]) => {
                                    if (isTrueCoreSBD(k, lift)) {
                                        const num = typeof val === 'object' ? (Number(val.e1rm || val.weight) || 0) : (Number(val) || 0);
                                        if (num > currentBest) currentBest = num;
                                    }
                                });
                            }

                            // 2. Check Lifetime Stats (validating against isTrueCoreSBD to purge machine press corruption)
                            let lifetimeBest = null;
                            if (lifetimeStats && typeof lifetimeStats === 'object') {
                                const checkStat = (statObj, keyName) => {
                                    if (!statObj) return;
                                    const sourceName = typeof statObj === 'object' ? (statObj.exercise || statObj.name || keyName) : keyName;
                                    if (!isTrueCoreSBD(sourceName, lift)) return;

                                    let e1rm = 0;
                                    let weight = 0;
                                    let reps = 1;
                                    if (typeof statObj === 'object') {
                                        weight = Number(statObj.weight) || 0;
                                        reps = Number(statObj.reps) || 1;
                                        if (weight > 0 && reps > 0 && reps <= 20) {
                                            e1rm = Math.round(calculateCompetitive1RM(weight, reps) * 10) / 10;
                                        } else {
                                            e1rm = Number(statObj.e1rm || statObj.weight) || 0;
                                        }
                                    } else {
                                        e1rm = Number(statObj) || 0;
                                        weight = e1rm;
                                    }

                                    if (e1rm > 0 && (!lifetimeBest || e1rm > lifetimeBest.e1rm)) {
                                        lifetimeBest = { e1rm, weight: weight || e1rm, reps };
                                    }
                                };

                                aliases.forEach(alias => checkStat(lifetimeStats[alias], alias));
                                Object.entries(lifetimeStats).forEach(([k, val]) => checkStat(val, k));
                            }

                            // 3. Scan workout logs directly for true core SBD PRs so levels are never blank
                            if (Array.isArray(logs)) {
                                logs.forEach(log => {
                                    if (!log || log.isExcluded || !Array.isArray(log.sets)) return;
                                    if (!isTrueCoreSBD(log.exercise, lift)) return;
                                    log.sets.forEach(s => {
                                        const w = Number(s.weight) || 0;
                                        const r = Number(s.reps) || 0;
                                        if (w > 0 && r > 0 && r <= 20) {
                                            const e1rm = Math.round(calculateCompetitive1RM(w, r) * 10) / 10;
                                            if (e1rm > 0 && (!lifetimeBest || e1rm > lifetimeBest.e1rm)) {
                                                lifetimeBest = { e1rm, weight: w, reps: r };
                                            }
                                        }
                                    });
                                });
                            }

                            // The "True MAX" is the best of manual onboarding (user1RM) vs verified app-logged (lifetimeBest)
                            const trueMax = Math.max(currentBest, lifetimeBest ? lifetimeBest.e1rm : 0);

                            // Calculate Level based on this unified Max using the user's actual bodyweight
                            const stats = calculateLevel(lift, trueMax, userBodyweight);

                            const displayStr = lifetimeBest && lifetimeBest.e1rm >= trueMax && lifetimeBest.reps > 1
                                ? `${lifetimeBest.e1rm}kg (est)`
                                : `${trueMax}kg`;
                            const actualStr = lifetimeBest && lifetimeBest.e1rm >= trueMax && lifetimeBest.reps > 1
                                ? `${lifetimeBest.weight}kg x ${lifetimeBest.reps}`
                                : null;

                            if (!stats) return null;

                            return (
                                <div key={lift} className="bg-slate-900/50 border border-slate-800 p-6 relative overflow-hidden group hover:border-blue-500/30 transition-all">
                                    {/* Background Text */}
                                    <div className="absolute top-2 right-2 opacity-5 font-black text-5xl text-slate-500 uppercase tracking-tighter pointer-events-none">
                                        {lift.substring(0, 3)}
                                    </div>

                                    <div className="flex flex-col h-full justify-between gap-2">
                                        <h3 className="text-xl font-black text-white uppercase tracking-tighter">{lift}</h3>

                                        <div className="flex flex-col justify-center flex-1">
                                            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Current Level</div>
                                            <div className={`text-2xl font-black uppercase ${getStandardColor(stats.level)} tracking-tight leading-none`}>
                                                {stats.level}
                                            </div>
                                            <div className="text-sm font-bold text-slate-300 mt-1 font-mono">
                                                {displayStr} <span className="text-slate-600 mx-1">|</span> {stats.progress}%
                                            </div>
                                            {actualStr && (
                                                <div className="text-[10px] text-blue-400 font-mono mt-0.5">
                                                    {actualStr}
                                                </div>
                                            )}
                                        </div>

                                        <div className="space-y-1 mt-auto">
                                            <div className="relative h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                                <div
                                                    className={`absolute top-0 left-0 h-full bg-gradient-to-r ${getProgressColor(stats.level)} transition-all duration-1000`}
                                                    style={{ width: `${stats.progress}%` }}
                                                ></div>
                                            </div>
                                            <div className="flex justify-between text-[10px] font-bold font-mono text-slate-500 uppercase">
                                                <span>{stats.level}</span>
                                                <span>Next: {stats.nextTarget}kg</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}

                        {/* Running Status Card */}
                        {(() => {
                            const time = userRunProfile?.fiveKTime || 30;
                            const stats = calculateRunLevel(time);

                            return (
                                <div className="bg-slate-900/50 border border-slate-800 p-6 relative overflow-hidden group hover:border-blue-500/30 transition-all">
                                    <div className="absolute top-2 right-2 opacity-5 font-black text-5xl text-slate-500 uppercase tracking-tighter pointer-events-none">
                                        {userRunProfile?.modality?.substring(0, 4).toUpperCase() || 'RUN'}
                                    </div>

                                    <div className="flex flex-col h-full justify-between gap-2">
                                        <h3 className="text-xl font-black text-white uppercase tracking-tighter">
                                            {userRunProfile?.modality === 'cycle' ? '50K BIKE' :
                                                userRunProfile?.modality === 'swim' ? '2K SWIM' : '5K RUN'}
                                        </h3>

                                        <div className="flex flex-col justify-center flex-1">
                                            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">Current Level</div>
                                            <div className={`text-2xl font-black uppercase ${getStandardColor(stats.level)} tracking-tight leading-none`}>
                                                {stats.level}
                                            </div>
                                            <div className="text-sm font-bold text-slate-300 mt-1 font-mono">
                                                {time}mins <span className="text-slate-600 mx-1">|</span> {stats.progress}%
                                            </div>
                                            {projectedMaxes.run && (
                                                <div className="text-[10px] text-blue-400 font-mono mt-0.5 flex items-center gap-2">
                                                    <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Estimated 12W Target</span>
                                                    <span className="text-[10px] text-slate-500 font-mono uppercase tracking-widest border border-slate-800 px-2 py-0.5 rounded-full">
                                                        CALCULATED GENETIC POTENTIAL: {Math.round(projectedMaxes.run.projectedFiveK * 10) / 10}mins
                                                    </span>
                                                    <span className="text-slate-600">({Math.round(projectedMaxes.run.cs * 100) / 100}m/s)</span>
                                                </div>
                                            )}
                                        </div>

                                        <div className="space-y-1 mt-auto">
                                            <div className="relative h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                                <div
                                                    className={`absolute top-0 left-0 h-full bg-gradient-to-r ${getProgressColor(stats.level)} transition-all duration-1000`}
                                                    style={{ width: `${stats.progress}%` }}
                                                ></div>
                                            </div>
                                            <div className="flex justify-between text-[10px] font-bold font-mono text-slate-500 uppercase">
                                                <span>{stats.level}</span>
                                                <span>Next: {stats.nextTarget}mins</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            );
                        })()}
                    </div>

                    <ActivityHeatmap logs={logs} />
                    <PRDashboard logs={logs} kBase={kBase} lifetimeStats={lifetimeStats} />
                </div>
            )
            }
        </div >
    );
});
