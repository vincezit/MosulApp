import React, { useState, useMemo } from 'react';
import { Icons } from './Icons';
import { getLocalToday, toLocalDateStr, normalizeExerciseName } from '../utils/helpers';

export function CalendarView({
    logs = [],
    onFetchLogs = () => { },
    onViewAnalysis,
    program = {},
    onOpenHistoricalEdit,
    onInsertPastWorkout,
    deleteLog,
}) {
    const [viewDate, setViewDate] = useState(new Date());
    const [selectedDate, setSelectedDate] = useState(null);
    const [showInsertSection, setShowInsertSection] = useState(false);

    // Lazy Load Trigger
    React.useEffect(() => {
        const y = viewDate.getFullYear();
        const m = viewDate.getMonth();
        const start = new Date(y, m, 1).getTime();
        const end = new Date(y, m + 1, 0, 23, 59, 59).getTime();
        onFetchLogs(start, end);
    }, [viewDate.getFullYear(), viewDate.getMonth()]);

    const formatTime = (seconds) => {
        if (!seconds) return null;
        const m = Math.floor(seconds / 60);
        const s = seconds % 60;
        return `${m}:${s < 10 ? '0' : ''}${s}`;
    };

    const todayStr = getLocalToday();

    const { days, monthName, year } = useMemo(() => {
        const year = viewDate.getFullYear();
        const month = viewDate.getMonth();
        const firstDay = new Date(year, month, 1).getDay(); // 0 (Sun) - 6 (Sat)
        const daysInMonth = new Date(year, month + 1, 0).getDate();

        // Adjust Sun=0 to Mon=0 for training calendar standard.
        const startOffset = (firstDay === 0 ? 6 : firstDay - 1);
        const safeLogs = Array.isArray(logs) ? logs : [];

        const days = [];
        // Fill empty slots
        for (let i = 0; i < startOffset; i++) days.push(null);
        // Fill actual days
        for (let d = 1; d <= daysInMonth; d++) {
            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            const dayLogs = safeLogs.filter(l => {
                if (!l || l.timestamp === undefined || l.timestamp === null) return false;
                if (l.status === 'pending') return false;
                if (l.type === 'raid_boss_victory' || l.type === 'jury_duty' || l.type === 'versus_battle_win') return false;
                const logDate = toLocalDateStr(l.timestamp);
                return logDate === dateStr;
            });
            days.push({ day: d, dateStr, logs: dayLogs });
        }

        return {
            days,
            monthName: viewDate.toLocaleString('default', { month: 'long' }),
            year
        };
    }, [viewDate, logs]);

    const changeMonth = (offset) => {
        const newDate = new Date(viewDate.getFullYear(), viewDate.getMonth() + offset, 1);
        setViewDate(newDate);
        setSelectedDate(null);
        setShowInsertSection(false);
    };

    const handleSelectDate = (dateStr) => {
        setSelectedDate(prev => (prev === dateStr ? null : dateStr));
        setShowInsertSection(false);
    };

    const selectedDayData = useMemo(() => {
        if (!selectedDate) return null;
        return days.find(d => d && d.dateStr === selectedDate);
    }, [selectedDate, days]);

    const inferredProgramDay = useMemo(() => {
        const dayLogs = selectedDayData?.logs;
        if (!dayLogs || dayLogs.length === 0) return null;
        const withProgramDay = dayLogs.find(l => l.programDay !== undefined && l.programDay !== null && l.programDay !== '');
        if (withProgramDay) return withProgramDay.programDay;
        const withDay = dayLogs.find(l => l.day !== undefined && l.day !== null && l.day !== '');
        return withDay ? withDay.day : null;
    }, [selectedDayData]);

    const templateDays = useMemo(() => {
        if (!program || typeof program !== 'object') return [];
        return Object.keys(program)
            .filter(k => !String(k).startsWith('s') && String(k).trim() !== '' && !isNaN(Number(k)))
            .sort((a, b) => Number(a) - Number(b))
            .map(k => {
                const pDay = program[k] || {};
                const rawExercises = Array.isArray(pDay.exercises)
                    ? pDay.exercises
                    : (Array.isArray(pDay.lifts) ? pDay.lifts : []);
                const exercises = rawExercises
                    .filter(ex => ex && ex.type !== 'rest')
                    .map(ex => normalizeExerciseName(typeof ex === 'string' ? ex : ex.name))
                    .filter(Boolean);
                const rawName = (pDay.name || '').trim();
                const prefix = `Day ${k}`;
                let label;
                if (!rawName || rawName.toLowerCase() === prefix.toLowerCase()) {
                    label = prefix;
                } else if (
                    rawName.toLowerCase().startsWith(`${prefix.toLowerCase()}:`) ||
                    rawName.toLowerCase().startsWith(`${prefix.toLowerCase()} `)
                ) {
                    label = rawName;
                } else {
                    label = `${prefix}: ${rawName}`;
                }
                const isRest = exercises.length === 0 || rawName.toLowerCase().includes('rest');
                return { key: k, label, exercises, isRest };
            });
    }, [program]);

    const isFutureDate = Boolean(selectedDate && selectedDate > todayStr);
    const canEditSelectedDate = Boolean(selectedDate && selectedDate <= todayStr);

    const handlePickTemplateDay = (templateDayKey) => {
        if (!selectedDate || isFutureDate) return;
        if (onInsertPastWorkout) {
            onInsertPastWorkout(selectedDate, templateDayKey);
        } else {
            onOpenHistoricalEdit?.(selectedDate, Number(templateDayKey));
        }
    };

    const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

    return (
        <div className="space-y-4 animate-fade-in">
            {/* Header */}
            <div className="flex justify-between items-center bg-slate-900/50 p-3 rounded-xl border border-slate-800">
                <button onClick={() => changeMonth(-1)} className="p-2 text-slate-400 hover:text-white transition-colors">
                    <Icons.Back size={16} />
                </button>
                <div className="text-center">
                    <div className="text-sm font-bold text-white uppercase tracking-widest">{monthName}</div>
                    <div className="text-[10px] text-slate-500 font-mono">{year}</div>
                </div>
                <button onClick={() => changeMonth(1)} className="p-2 text-slate-400 hover:text-white transition-colors">
                    <Icons.Forward size={16} />
                </button>
            </div>

            {/* Grid */}
            <div className="glass-panel p-4 rounded-2xl border border-slate-800/50">
                <div className="grid grid-cols-7 gap-1 mb-4">
                    {weekdays.map((w, i) => (
                        <div key={i} className="text-center text-[10px] font-bold text-slate-600 pb-2">{w}</div>
                    ))}
                    {days.map((d, i) => {
                        if (!d) return <div key={`empty-${i}`} className="aspect-square" />;

                        const hasLogs = d.logs.length > 0;
                        const isSelected = selectedDate === d.dateStr;
                        const isToday = d.dateStr === todayStr;
                        const isFuture = d.dateStr > todayStr;

                        // Dot Color Logic
                        let dotColor = 'bg-slate-500'; // Default Rest
                        const hasWorkout = d.logs.some(l => !['skip', 'rest'].includes(l.type));
                        const hasSkip = d.logs.some(l => l.type === 'skip');

                        if (hasWorkout) dotColor = 'bg-green-400';
                        else if (hasSkip) dotColor = 'bg-red-500';

                        return (
                            <button
                                key={d.dateStr}
                                onClick={() => handleSelectDate(d.dateStr)}
                                className={`aspect-square relative flex flex-col items-center justify-center rounded-lg transition-all ${isSelected ? 'bg-blue-600 scale-105 shadow-lg z-10' :
                                    isToday ? 'bg-slate-800 border border-blue-500/50' :
                                        isFuture ? 'bg-slate-900/30 hover:bg-slate-800/30 opacity-60' :
                                            'bg-slate-800/20 hover:bg-slate-800/50'
                                    }`}
                            >
                                <span className={`text-xs font-mono ${isSelected ? 'text-white' : 'text-slate-400'}`}>
                                    {d.day}
                                </span>
                                {hasLogs && !isSelected && (
                                    <div className={`absolute bottom-1.5 w-1 h-1 ${dotColor} rounded-full shadow-sm`} />
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Details */}
            {selectedDayData && (
                <div className="animate-slide-up bg-slate-900/80 border border-slate-700/50 rounded-2xl p-4 shadow-xl space-y-3">
                    <div className="flex justify-between items-center gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                            <div className="text-sm font-bold text-white">
                                {selectedDayData.day} {monthName} {year}
                            </div>
                            {inferredProgramDay != null && (
                                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-blue-500/15 text-blue-300 border border-blue-500/30">
                                    Day {inferredProgramDay}
                                </span>
                            )}
                            {isFutureDate && (
                                <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded bg-slate-800/80 text-slate-400 border border-slate-700/60">
                                    Future date
                                </span>
                            )}
                        </div>
                        <div className="text-[10px] text-slate-500 uppercase tracking-tighter shrink-0">
                            {selectedDayData.logs.length} Activity Entries
                        </div>
                    </div>

                    {/* Retroactive Edit Action Bar (only for today or past dates when logs exist) */}
                    {canEditSelectedDate && selectedDayData.logs.length > 0 && (
                        <div className="flex flex-wrap gap-2">
                            <button
                                type="button"
                                onClick={() => onOpenHistoricalEdit?.(selectedDate, inferredProgramDay)}
                                className="flex-1 min-w-[180px] flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold transition-colors shadow-sm"
                            >
                                <Icons.Edit size={14} />
                                <span>Edit Session in Workout View</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setShowInsertSection(prev => !prev)}
                                className={`px-3 py-2 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-colors ${showInsertSection
                                    ? 'bg-indigo-600/25 border-indigo-500/50 text-indigo-200'
                                    : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-slate-200'
                                    }`}
                            >
                                <Icons.Plus size={14} />
                                <span>Insert / Add Program Day</span>
                            </button>
                        </div>
                    )}

                    {/* Log Forgotten Workout / Insert Program Day Section (only today or past dates) */}
                    {canEditSelectedDate && (selectedDayData.logs.length === 0 || showInsertSection) && (
                        <div className="bg-slate-950/60 border border-slate-800/80 rounded-xl p-3 space-y-3">
                            <div>
                                <div className="text-xs font-bold text-white uppercase tracking-wider">
                                    Log Forgotten Workout on This Date
                                </div>
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                    Start with an empty session or insert a program day onto {selectedDate}.
                                </div>
                            </div>

                            <button
                                type="button"
                                onClick={() => onOpenHistoricalEdit?.(selectedDate, null)}
                                className="w-full flex items-center justify-center gap-2 px-3 py-2.5 rounded-xl bg-indigo-600/20 hover:bg-indigo-600/30 border border-indigo-500/40 text-indigo-200 text-xs font-bold transition-colors"
                            >
                                <Icons.Edit size={14} />
                                <span>Open Blank / Freestyle Edit</span>
                            </button>

                            {templateDays.length > 0 && (
                                <div className="space-y-1.5">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                        Program Template Days
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-52 overflow-y-auto pr-0.5">
                                        {templateDays.map(day => (
                                            <button
                                                key={day.key}
                                                type="button"
                                                onClick={() => handlePickTemplateDay(day.key)}
                                                className="text-left p-2.5 rounded-xl bg-slate-900/90 hover:bg-blue-600/15 border border-slate-800 hover:border-blue-500/50 transition-all group"
                                            >
                                                <div className="flex items-center justify-between gap-2">
                                                    <span className="text-xs font-bold text-slate-100 group-hover:text-blue-300 truncate">
                                                        {day.label}
                                                    </span>
                                                    <span className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${day.isRest ? 'bg-slate-800 text-slate-400' : 'bg-blue-500/15 text-blue-300'}`}>
                                                        {day.isRest ? 'Rest' : `${day.exercises.length} ex`}
                                                    </span>
                                                </div>
                                                {!day.isRest && day.exercises.length > 0 && (
                                                    <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                                        {day.exercises.join(' • ')}
                                                    </div>
                                                )}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {selectedDayData.logs.length === 0 ? (
                        <div className="text-xs text-slate-500 italic py-2 text-center">
                            {isFutureDate ? 'No training logged for this future date.' : 'No training logged for this day.'}
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {selectedDayData.logs.map((log, idx) => {
                                const isEndurance = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(log.type);
                                const isRest = log.type === 'rest';
                                const isSkip = log.type === 'skip';
                                const logTitle = log.exercise
                                    ? normalizeExerciseName(log.exercise)
                                    : (isSkip ? 'Skipped Session' : isRest ? 'Rest Day' : 'Workout Entry');

                                return (
                                    <div key={log.id || `${log.timestamp}-${idx}`} className="bg-slate-950/50 p-3 rounded-xl border border-white/5">
                                        <div className="flex justify-between items-start gap-2 mb-1">
                                            <div className="text-xs font-bold text-slate-200">{logTitle}</div>
                                            <div className="flex items-center gap-2 shrink-0">
                                                {isEndurance && (
                                                    <div className="text-[10px] text-blue-400 font-bold">
                                                        {(() => {
                                                            const d = log.distance || log.sets?.[0]?.weight || 0;
                                                            return typeof d === 'number' ? d.toFixed(2) : Number(d).toFixed(2);
                                                        })()}km
                                                    </div>
                                                )}
                                                {canEditSelectedDate && (
                                                    <button
                                                        type="button"
                                                        onClick={() => deleteLog?.(log.timestamp, log)}
                                                        className="p-1 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                                                        title="Delete log"
                                                        aria-label={`Delete ${logTitle}`}
                                                    >
                                                        <Icons.Trash size={14} />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                        <div className="text-[10px] text-slate-500 flex flex-wrap gap-x-3 gap-y-1">
                                            {isEndurance ? (
                                                <>
                                                    <span>{log.duration ? Math.floor(log.duration / 60) : (log.sets?.[0]?.reps || 0)}min duration</span>
                                                    <button
                                                        onClick={() => onViewAnalysis?.(log)}
                                                        className="text-green-500 hover:text-green-400 font-bold"
                                                    >
                                                        View Split Data →
                                                    </button>
                                                </>
                                            ) : isSkip ? (
                                                <span className="text-red-400 font-semibold">Session skipped</span>
                                            ) : isRest ? (
                                                <span className="text-emerald-400 font-semibold">Active recovery / rest logged</span>
                                            ) : (
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {log.sets?.map((s, i) => (
                                                        <div key={i} className="flex flex-col items-center">
                                                            <div className="flex items-center gap-0.5">
                                                                <span className={`px-1.5 py-0.5 font-mono text-[9px] border ${s.type === 'warmup' ? 'text-amber-500 border-amber-500/30 bg-amber-500/10' :
                                                                    s.type === 'drop' ? 'text-red-500 border-red-500/30 bg-red-500/10' :
                                                                        s.type === 'myo' ? 'text-purple-500 border-purple-500/30 bg-purple-500/10' :
                                                                            s.type === 'partial' ? 'text-orange-400 border-orange-500/30 bg-orange-500/10' :
                                                                                s.type === 'custom' ? 'text-cyan-500 border-cyan-500/30 bg-cyan-950' :
                                                                                    'text-slate-400 border-white/5 bg-slate-900'
                                                                    }`}>{s.weight}kgx{s.reps}{s.rpe ? ` @ ${s.rpe}` : ''}</span>
                                                                {['drop', 'myo', 'partial'].includes(s.type) && <span className="text-[8px] font-bold text-slate-600 uppercase">{s.type[0]}</span>}
                                                                {s.type === 'custom' && <span className="text-[8px] font-bold text-slate-600 uppercase">{(s.customTag || 'C')[0]}</span>}
                                                            </div>
                                                            {s.restTime > 0 && (
                                                                <span className="text-[7px] text-blue-500 font-bold">R:{formatTime(s.restTime)}</span>
                                                            )}
                                                        </div>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
