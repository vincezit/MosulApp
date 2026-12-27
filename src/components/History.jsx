import React, { useMemo, useState } from 'react';
import { Icons } from './Icons';
import { CalendarView } from './CalendarView';
import { formatDisplayDate, getLocalToday, toLocalDateStr } from '../utils/helpers';

export function HistoryView({
    logs = [],
    historicalLogs = [],
    onFetchLogs = () => { },
    deleteLog,
    onViewAnalysis,
    program = {},
    onOpenHistoricalEdit,
    onInsertPastWorkout,
}) {
    const [viewMode, setViewMode] = useState('calendar'); // Default to calendar view as requested

    const allLogs = useMemo(() => {
        const validLogs = Array.isArray(logs) ? logs : [];
        const validHist = Array.isArray(historicalLogs) ? historicalLogs : [];
        // De-duplicate using timestamp+exercise+programDay/day as composite key
        const seen = new Set();
        const combined = [];
        for (const log of [...validLogs, ...validHist]) {
            if (!log || log.timestamp === undefined || log.timestamp === null) continue;
            const dedupKey = `${log.timestamp}-${log.exercise}-${log.programDay ?? log.day ?? ''}`;
            if (!seen.has(dedupKey)) {
                seen.add(dedupKey);
                combined.push(log);
            }
        }
        return combined.sort((a, b) => b.timestamp - a.timestamp);
    }, [logs, historicalLogs]);


    const groupedLogs = useMemo(() => {
        const groups = {};
        allLogs.forEach(log => {
            const key = log.sessionId || log.timestamp;
            if (!groups[key]) groups[key] = { logs: [], timestamp: log.timestamp };
            groups[key].logs.push(log);
        });
        return Object.entries(groups)
            .filter(([, group]) => group.logs.some(l => l.type !== 'rest' && l.type !== 'raid_boss_victory' && l.type !== 'jury_duty' && l.type !== 'versus_battle_win'))
            .sort((a, b) => b[1].timestamp - a[1].timestamp);
    }, [allLogs]);

    const formatTime = (seconds) => {
        if (!seconds) return null;
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const todayStr = getLocalToday();

    return (
        <div className="space-y-6 animate-fade-in pb-20">
            <header className="mb-8 border-b border-slate-800 pb-4">
                <div className="flex justify-between items-end">
                    <div>
                        <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-1">TRAINING LOG</p>
                        <h2 className="text-3xl font-black text-white tracking-tighter">HISTORY</h2>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                        <button
                            onClick={() => onFetchLogs(0, Date.now() + 86400000)}
                            className="text-[10px] font-bold text-blue-400 hover:text-blue-300 transition-colors flex items-center gap-1 bg-blue-500/10 px-2 py-1 border border-blue-500/20"
                        >
                            <Icons.Download size={10} />
                            LOAD FULL HISTORY
                        </button>
                        <div className="flex bg-slate-900 border border-slate-800">
                            <button
                                onClick={() => setViewMode('list')}
                                className={`p-3 transition-colors ${viewMode === 'list' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800'}`}
                            >
                                <Icons.Table size={16} />
                            </button>
                            <div className="w-px bg-slate-800"></div>
                            <button
                                onClick={() => setViewMode('calendar')}
                                className={`p-3 transition-colors ${viewMode === 'calendar' ? 'bg-blue-600 text-white' : 'text-slate-500 hover:text-slate-300 hover:bg-slate-800'}`}
                            >
                                <Icons.Calendar size={16} />
                            </button>
                        </div>
                    </div>
                </div>
            </header>

            {viewMode === 'calendar' ? (
                <CalendarView
                    logs={allLogs}
                    onFetchLogs={onFetchLogs}
                    onViewAnalysis={onViewAnalysis}
                    program={program}
                    onOpenHistoricalEdit={onOpenHistoricalEdit}
                    onInsertPastWorkout={onInsertPastWorkout}
                    deleteLog={deleteLog}
                />
            ) : (
                <div className="space-y-1">
                    {groupedLogs.length === 0 && <div className="text-slate-500 italic py-12 text-center bg-slate-900 border-l-4 border-slate-700">No logs found yet. Start training!</div>}
                    {groupedLogs.map(([key, session]) => {
                        const day = formatDisplayDate(session.timestamp, { day: 'numeric' });
                        const month = formatDisplayDate(session.timestamp, { month: 'short' }).toUpperCase();
                        const weekday = formatDisplayDate(session.timestamp, { weekday: 'long' }).toUpperCase();

                        const sessionDateStr = toLocalDateStr(session.timestamp);
                        const isFutureSession = sessionDateStr > todayStr;
                        const inferredProgramDay =
                            session.logs.find(l => l.programDay || l.day)?.programDay ||
                            session.logs.find(l => l.day)?.day ||
                            null;

                        const exerciseNames = [...new Set(session.logs.filter(l => l.exercise && l.type !== 'raid_boss_victory' && l.type !== 'jury_duty' && l.type !== 'versus_battle_win').map(l => l.exercise))];
                        const isRunSession = session.logs.some(l => ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(l.type));

                        return (
                            <details key={key} className="group border-b border-slate-800 bg-slate-900/20 open:bg-black open:pb-4 transition-colors">
                                <summary className="p-4 flex gap-4 items-center cursor-pointer hover:bg-slate-900 transition-colors list-none">
                                    <div className="flex flex-col items-center justify-center w-12 h-12 bg-slate-900 border border-slate-800 text-slate-400 group-hover:border-blue-500 group-hover:text-blue-500 transition-colors">
                                        <span className="text-[10px] font-bold leading-none">{month}</span>
                                        <span className="text-xl font-black leading-none">{day}</span>
                                    </div>
                                    <div className="flex-1">
                                        <div className="font-bold text-white uppercase tracking-wider text-sm mb-1">
                                            {weekday} <span className="text-slate-600 mx-2">//</span>
                                            {(() => {
                                                const types = session.logs.map(l => l.type);
                                                if (isRunSession) return 'OUTDOOR SESSION';
                                                // If actual workout exists (not skip/rest/run) -> Gym
                                                if (types.some(t => !['skip', 'rest', 'run', 'cycle', 'swim', 'row', 'hike', 'endurance', 'raid_boss_victory', 'jury_duty', 'versus_battle_win'].includes(t))) return 'GYM SESSION';
                                                if (types.some(t => t === 'skip')) return <span className="text-red-500">SKIPPED SESSION</span>;
                                                return <span className="text-slate-500">REST DAY</span>;
                                            })()}
                                        </div>
                                        <div className="text-xs text-slate-500 font-mono truncate max-w-[200px] sm:max-w-md">{exerciseNames.join(' • ')}</div>
                                    </div>
                                    <div className="text-slate-600 transition-transform group-open:rotate-180">
                                        <Icons.Down size={16} />
                                    </div>
                                </summary>
                                <div className="px-4 mt-2 animate-fade-in">
                                    {!isFutureSession && (
                                        <div className="flex items-center justify-between gap-2 pb-3 mb-2 border-b border-slate-800/80">
                                            <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
                                                {sessionDateStr}{inferredProgramDay ? ` • Day ${inferredProgramDay}` : ''}
                                            </div>
                                            <button
                                                type="button"
                                                onClick={() => onOpenHistoricalEdit?.(sessionDateStr, inferredProgramDay)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-300 hover:text-blue-200 text-xs font-bold transition-colors"
                                            >
                                                <Icons.Edit size={13} />
                                                <span>Edit Session</span>
                                            </button>
                                        </div>
                                    )}
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left border-collapse">
                                            <thead>
                                                <tr className="border-b-2 border-slate-800">
                                                    <th className="py-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest">Exercise</th>
                                                    <th className="py-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-center">Protocol</th>
                                                    <th className="py-2 text-[10px] font-bold text-slate-500 uppercase tracking-widest text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {(() => {
                                                    // First, separate superset logs from regular logs
                                                    const supersetGroups = {};
                                                    const regularLogs = [];

                                                    session.logs.filter(l => l.type !== 'raid_boss_victory' && l.type !== 'jury_duty' && l.type !== 'versus_battle_win').forEach(log => {
                                                        if (log.superSetId) {
                                                            if (!supersetGroups[log.superSetId]) supersetGroups[log.superSetId] = [];
                                                            supersetGroups[log.superSetId].push(log);
                                                        } else {
                                                            regularLogs.push(log);
                                                        }
                                                    });

                                                    const rows = [];

                                                    // Render superset groups
                                                    Object.entries(supersetGroups).forEach(([ssId, group]) => {
                                                        // Find max rounds across exercises in this superset
                                                        const maxRounds = Math.max(...group.map(g => g.sets?.length || 0));

                                                        rows.push(
                                                            <tr key={`ss-${ssId}`} className="border-b border-blue-500/20">
                                                                <td colSpan={3} className="py-2">
                                                                    {/* Superset Header */}
                                                                    <div className="flex items-center gap-2 mb-2">
                                                                        <span className="text-[8px] bg-blue-600 text-white px-1.5 py-0.5 rounded font-black tracking-wider">SUPERSET</span>
                                                                        <span className="text-[10px] text-blue-300 font-bold uppercase">{group.map(l => l.exercise).join(' + ')}</span>
                                                                        <div className="flex-1"></div>
                                                                        <button onClick={() => group.forEach(l => deleteLog?.(l.timestamp, l))} className="text-slate-600 hover:text-red-500 transition-colors">
                                                                            <Icons.Trash size={14} />
                                                                        </button>
                                                                    </div>
                                                                    {/* Exercise column headers */}
                                                                    <div className="flex items-center gap-0 pl-1 mb-1">
                                                                        {group.map((gl, glIdx) => (
                                                                            <React.Fragment key={glIdx}>
                                                                                {glIdx > 0 && <span className="text-slate-700 px-2 text-[10px]"></span>}
                                                                                <div className="flex-1 text-[9px] font-bold text-blue-400/70">{gl.exercise}</div>
                                                                            </React.Fragment>
                                                                        ))}
                                                                        <div className="w-14 text-[9px] font-bold text-yellow-500/50 text-right">Rest</div>
                                                                    </div>
                                                                    {/* Rounds — one row per round */}
                                                                    {Array.from({ length: maxRounds }).map((_, roundIdx) => (
                                                                        <div key={roundIdx} className="flex items-center gap-0 pl-1 py-0.5">
                                                                            {group.map((gl, glIdx) => {
                                                                                const s = gl.sets?.[roundIdx];
                                                                                return (
                                                                                    <React.Fragment key={glIdx}>
                                                                                        {glIdx > 0 && <span className="text-yellow-500/40 px-2 font-bold text-[10px]">—</span>}
                                                                                        <div className="flex-1 text-[10px] font-mono text-slate-400">
                                                                                            {s ? `${s.weight}kg × ${s.reps}${s.rpe ? ` @${s.rpe}` : ''}` : '—'}
                                                                                        </div>
                                                                                    </React.Fragment>
                                                                                );
                                                                            })}
                                                                            <div className="w-14 text-[10px] font-mono text-yellow-500/60 text-right">
                                                                                {(() => {
                                                                                    const restTime = group[0]?.sets?.[roundIdx]?.restTime;
                                                                                    if (!restTime) return '';
                                                                                    const m = Math.floor(restTime / 60);
                                                                                    const sec = restTime % 60;
                                                                                    return `${m}:${sec < 10 ? '0' : ''}${sec}`;
                                                                                })()}
                                                                            </div>
                                                                        </div>
                                                                    ))}
                                                                </td>
                                                            </tr>
                                                        );
                                                    });

                                                    // Then render regular logs
                                                    regularLogs.forEach((log, idx) => {
                                                        rows.push(
                                                            <tr key={`${log.timestamp}-${idx}`} className="border-b border-slate-800/50 last:border-0 hover:bg-slate-900/30">
                                                                <td className="py-3 font-bold text-slate-300 text-xs uppercase tracking-tight align-top">
                                                                    <div>{log.exercise || (log.type === 'skip' ? 'Skipped Session' : log.type === 'rest' ? 'Rest Day' : 'Workout')}</div>
                                                                    {log.notes && <div className="text-[10px] font-normal text-slate-500 italic mt-1 font-mono">"{log.notes}"</div>}
                                                                </td>
                                                                <td className="py-3 text-[10px] text-slate-400 text-left font-mono align-top">
                                                                    {['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(log.type) ? (
                                                                        <span className="text-blue-400 font-bold">{(() => { const d = log.distance || log.sets?.[0]?.weight || 0; return typeof d === 'number' ? d.toFixed(2) : Number(d).toFixed(2); })()}km <span className="text-slate-600">/</span> {log.duration ? Math.floor(log.duration / 60) : (log.sets?.[0]?.reps || 0)}min</span>
                                                                    ) : (
                                                                        <div className="flex flex-col gap-1 items-start">
                                                                            {log.sets?.map((s, i) => (
                                                                                <div key={i} className="flex flex-col items-start">
                                                                                    <div className="flex items-center gap-1">
                                                                                        <span className={`px-1.5 py-0.5 text-xs font-mono border ${s.type === 'warmup' ? 'text-amber-500 border-amber-500/30 bg-amber-500/10' :
                                                                                            s.type === 'drop' ? 'text-red-500 border-red-500/30 bg-red-500/10' :
                                                                                                s.type === 'myo' ? 'text-purple-500 border-purple-500/30 bg-purple-500/10' :
                                                                                                    s.type === 'partial' ? 'text-orange-400 border-orange-500/30 bg-orange-500/10' :
                                                                                                        s.type === 'custom' ? 'text-cyan-500 border-cyan-500/30 bg-cyan-950' :
                                                                                                            'text-slate-300 border-slate-800 bg-slate-900'
                                                                                            }`}>
                                                                                            {s.weight}kg x {s.reps}{s.rpe ? ` @ ${s.rpe}` : ''}
                                                                                        </span>
                                                                                        {['drop', 'myo', 'partial', 'custom'].includes(s.type) && (
                                                                                            <span className="text-[9px] font-black uppercase text-slate-500 tracking-tighter">{s.type === 'custom' ? s.customTag : s.type === 'partial' ? 'partials' : s.type}</span>
                                                                                        )}
                                                                                    </div>
                                                                                    {s.restTime > 0 && (
                                                                                        <span className="text-[8px] text-blue-500 font-bold mt-0.5">R:{formatTime(s.restTime)}</span>
                                                                                    )}
                                                                                </div>
                                                                            ))}
                                                                        </div>
                                                                    )}
                                                                </td>
                                                                <td className="py-3 text-right">
                                                                    <div className="flex justify-end gap-3">
                                                                        {['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(log.type) && ((log.splits && log.splits.length > 0) || (log.sets?.[0]?.splits && log.sets[0].splits.length > 0)) && (
                                                                            <button onClick={() => onViewAnalysis?.(log)} className="text-slate-600 hover:text-green-500 transition-colors" title="View Split Data">
                                                                                <Icons.Chart size={14} />
                                                                            </button>
                                                                        )}
                                                                        <button onClick={() => deleteLog?.(log.timestamp, log)} className="text-slate-600 hover:text-red-500 transition-colors">
                                                                            <Icons.Trash size={14} />
                                                                        </button>
                                                                    </div>
                                                                </td>
                                                            </tr>
                                                        );
                                                    });
                                                    return rows;
                                                })()}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </details>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
