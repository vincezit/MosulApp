import React, { useState, useEffect, useMemo } from 'react';
import { Icons } from './Icons';
import { fetchProgramIndex, fetchProgramDetails, adaptProgramToInternal } from '../utils/programLoader';
import { dbService } from '../services/db';
import { AppModal } from './ui/AppModal';

export function ProgramBrowser({ onSelect, onCancel, user1RM }) {
    const [programs, setPrograms] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedId, setSelectedId] = useState(null);
    const [previewData, setPreviewData] = useState(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterGoal, setFilterGoal] = useState('All');
    const [filterLevel, setFilterLevel] = useState('All');
    const [customPrograms, setCustomPrograms] = useState([]);
    const [modalConfig, setModalConfig] = useState(null);

    useEffect(() => {
        loadIndex();
    }, []);

    const loadIndex = async () => {
        setLoading(true);
        const [verified, custom] = await Promise.all([
            fetchProgramIndex(),
            dbService.getSetting('custom_templates')
        ]);
        setPrograms(verified);
        setCustomPrograms(custom || []);
        setLoading(false);
    };

    const handleDeleteCustom = (e, id) => {
        e.stopPropagation();
        const progToDelete = customPrograms.find(p => p.id === id);
        const name = progToDelete?.name || "this custom template";
        setModalConfig({
            title: "DELETE TEMPLATE",
            description: `Permanently delete "${name}"?`,
            type: "danger",
            confirmText: "DELETE",
            cancelText: "CANCEL",
            onConfirm: async () => {
                setModalConfig(null);
                const updated = customPrograms.filter(p => p.id !== id);
                await dbService.saveSetting('custom_templates', updated);
                setCustomPrograms(updated);
                if (selectedId === id) {
                    setSelectedId(null);
                    setPreviewData(null);
                }
            }
        });
    };

    const handleSelectPreview = async (id) => {
        setSelectedId(id);
        const custom = customPrograms.find(p => p.id === id);
        if (custom) {
            if (custom.isMultiDay && custom.program) {
                // Multi-day saved program
                const days = Object.keys(custom.program).map(Number).sort((a, b) => a - b).map(k => ({
                    day_number: k,
                    name: custom.program[k].name || `Day ${k}`,
                    exercises: (custom.program[k].exercises || custom.program[k].lifts || []).map(ex => ({
                        name: ex.name || ex,
                        sets: ex.sets || (ex.setScheme ? ex.setScheme.length : 3),
                        reps: ex.defaultReps || (ex.setScheme ? ex.setScheme[0]?.reps : 10) || 10,
                        note: ex.note || ''
                    }))
                }));
                setPreviewData({
                    metadata: {
                        title: custom.name,
                        description: "User saved program template",
                        goal: "Custom",
                        level: "All",
                        author: "You"
                    },
                    configuration: {
                        duration_weeks: 1,
                        frequency: days.length
                    },
                    weeks: [{ name: "Template", days }]
                });
            } else {
                // Single-day template (legacy)
                setPreviewData({
                    metadata: {
                        title: custom.name,
                        description: "User saved template",
                        goal: "Custom",
                        level: "All",
                        author: "You"
                    },
                    configuration: {
                        duration_weeks: 1,
                        frequency: 1
                    },
                    weeks: [{
                        name: "Template",
                        days: [{
                            day_number: 1,
                            name: custom.name,
                            exercises: custom.exercises || []
                        }]
                    }]
                });
            }
        } else {
            const details = await fetchProgramDetails(id);
            setPreviewData(details);
        }
    };

    const confirmSelection = () => {
        if (!previewData) return;

        const isCustom = customPrograms.some(p => p.id === selectedId);
        if (isCustom) {
            const custom = customPrograms.find(p => p.id === selectedId);
            if (custom.isMultiDay && custom.program) {
                // Load the full multi-day program directly
                onSelect(custom.program, previewData);
            } else {
                // Single day internal format
                const internalFormat = {
                    1: {
                        name: custom.name,
                        exercises: custom.exercises || []
                    }
                };
                onSelect(internalFormat, previewData);
            }
        } else {
            const internalFormat = adaptProgramToInternal(previewData, 0, user1RM);
            onSelect(internalFormat, previewData);
        }
    };

    const filteredPrograms = useMemo(() => {
        const all = [
            ...programs,
            ...customPrograms.map(p => ({
                id: p.id,
                title: p.name,
                description: "Custom Template",
                goal: "Custom",
                level: "All",
                isCustom: true
            }))
        ];
        return all.filter(p => {
            const matchesSearch = p.title.toLowerCase().includes(searchQuery.toLowerCase());
            const matchesGoal = filterGoal === 'All' || p.goal === filterGoal || (filterGoal === 'Custom' && p.isCustom);
            const matchesLevel = filterLevel === 'All' || p.level === filterLevel;
            return matchesSearch && matchesGoal && matchesLevel;
        });
    }, [programs, customPrograms, searchQuery, filterGoal, filterLevel]);

    const goals = ['All', 'Custom', 'Strength', 'Hypertrophy', 'Endurance', 'Calisthenics', 'Hybrid'];
    const levels = ['All', 'Beginner', 'Intermediate', 'Advanced'];

    return (
        <div className="fixed inset-0 z-50 bg-black/95 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in text-slate-100">
            <div className="w-full max-w-5xl h-[85vh] bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden flex flex-col relative shadow-2xl">
                {/* Header */}
                <div className="p-4 md:p-6 border-b border-slate-800 flex justify-between items-center bg-slate-900/50">
                    <div>
                        <h2 className="text-xl md:text-2xl font-black text-white tracking-tighter uppercase">Program Library</h2>
                        <p className="text-slate-400 text-[10px] font-bold uppercase tracking-widest">Select a verified template</p>
                    </div>
                    <button
                        onClick={() => {
                            if (selectedId) {
                                setSelectedId(null);
                                setPreviewData(null);
                            } else {
                                onCancel();
                            }
                        }}
                        className="p-2 hover:bg-slate-800 rounded-lg transition-colors text-slate-500 hover:text-white"
                    >
                        {selectedId ? <Icons.Back size={24} /> : <Icons.X size={24} />}
                    </button>
                </div>

                <div className="flex-1 flex overflow-hidden">
                    {/* List Sidebar */}
                    <div className={`w-full md:w-80 lg:w-96 border-r border-slate-800 overflow-hidden flex-col bg-slate-900/30 ${selectedId ? 'hidden md:flex' : 'flex'}`}>
                        {/* Filters Area */}
                        <div className="p-4 space-y-4 border-b border-slate-800 bg-slate-950/20">
                            <div className="relative">
                                <Icons.Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
                                <input
                                    type="text"
                                    placeholder="Search programs..."
                                    className="w-full bg-slate-900 border border-slate-800 rounded-lg pl-9 pr-4 py-2 text-sm outline-none focus:border-blue-500 transition-colors"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                />
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Goal</label>
                                <div className="flex flex-wrap gap-1">
                                    {goals.map(g => (
                                        <button
                                            key={g}
                                            onClick={() => setFilterGoal(g)}
                                            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${filterGoal === g ? 'bg-blue-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                                        >
                                            {g}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Experience</label>
                                <div className="flex flex-wrap gap-1">
                                    {levels.map(l => (
                                        <button
                                            key={l}
                                            onClick={() => setFilterLevel(l)}
                                            className={`px-2 py-1 rounded-md text-[10px] font-bold transition-all ${filterLevel === l ? 'bg-indigo-600 text-white' : 'bg-slate-800 text-slate-400 hover:bg-slate-700'}`}
                                        >
                                            {l}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* List Area */}
                        <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                            {loading && <div className="text-center p-4 text-slate-500 animate-pulse">Loading library...</div>}

                            {!loading && filteredPrograms.length === 0 && (
                                <div className="text-center p-8 text-slate-600 text-sm italic">
                                    No programs match your filters.
                                </div>
                            )}

                            {!loading && filteredPrograms.map(p => (
                                <button
                                    key={p.id}
                                    onClick={() => handleSelectPreview(p.id)}
                                    className={`w-full text-left p-4 rounded-xl border transition-all group ${selectedId === p.id ? 'bg-blue-600/10 border-blue-500/50 ring-1 ring-blue-500/20' : 'bg-slate-950 border-slate-800 hover:border-slate-600'}`}
                                >
                                    <div className="flex justify-between items-start mb-2">
                                        <span className={`font-bold transition-colors ${selectedId === p.id ? 'text-blue-400' : 'text-white group-hover:text-blue-400'}`}>{p.title}</span>
                                        <div className="flex items-center gap-2">
                                            {p.isCustom && (
                                                <button
                                                    onClick={(e) => handleDeleteCustom(e, p.id)}
                                                    className="p-1 text-slate-600 hover:text-red-500 transition-colors"
                                                >
                                                    <Icons.Trash size={12} />
                                                </button>
                                            )}
                                            <span className="text-[10px] bg-slate-900 px-2 py-1 rounded text-slate-400 border border-slate-800">{p.level}</span>
                                        </div>
                                    </div>
                                    <div className="text-xs text-slate-500 line-clamp-2 mb-2">{p.description}</div>
                                    <div className="flex gap-2 flex-wrap items-center">
                                        <span className={`text-[10px] px-2 py-0.5 rounded-full font-bold uppercase ${p.isCustom ? 'bg-amber-500/10 text-amber-400' : 'bg-blue-500/10 text-blue-400'}`}>
                                            {p.goal}
                                        </span>
                                        {p.tags?.slice(0, 2).map(t => (
                                            <span key={t} className="text-[10px] text-slate-600 uppercase font-bold tracking-wider">#{t}</span>
                                        ))}
                                    </div>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Preview Panel */}
                    <div className={`flex-1 overflow-y-auto p-5 md:p-8 relative bg-slate-900/10 custom-scrollbar ${selectedId ? 'flex' : 'hidden md:flex flex-col'}`}>

                        {!selectedId && (
                            <div className="h-full flex flex-col items-center justify-center text-slate-600/50">
                                <Icons.Activity size={64} className="mb-4 text-slate-800" />
                                <p className="font-bold uppercase tracking-widest text-sm">Select a program to preview</p>
                            </div>
                        )}

                        {previewData && (
                            <div className="max-w-3xl mx-auto space-y-8 animate-fade-in">
                                <div>
                                    <div className="flex flex-wrap items-center gap-3 mb-4">
                                        <h1 className="text-2xl md:text-4xl font-black text-white tracking-tighter">{previewData.metadata.title}</h1>
                                        <div className="flex gap-2">
                                            <span className="px-3 py-1 bg-blue-600 text-white text-[10px] font-black uppercase rounded-lg">
                                                {previewData.metadata.goal}
                                            </span>
                                            <span className="px-3 py-1 bg-indigo-600 text-white text-[10px] font-black uppercase rounded-lg">
                                                {previewData.metadata.level}
                                            </span>
                                        </div>
                                    </div>
                                    <p className="text-slate-400 font-medium text-base md:text-lg leading-relaxed">{previewData.metadata.description}</p>

                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-8">
                                        <div className="bg-slate-950/50 border border-slate-800 p-4 rounded-xl relative group/source">
                                            <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Source</span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-white font-bold">{previewData.metadata.author || "Community"}</span>
                                                {(() => {
                                                    try {
                                                        const u = previewData.metadata.source_url ? new URL(previewData.metadata.source_url) : null;
                                                        return u && (u.protocol === 'https:' || u.protocol === 'http:');
                                                    } catch {
                                                        return false;
                                                    }
                                                })() && (
                                                    <a
                                                        href={previewData.metadata.source_url}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="text-blue-500 hover:text-blue-400 transition-colors"
                                                        title="Visit Official Source"
                                                    >
                                                        <Icons.ExternalLink size={14} />
                                                    </a>
                                                )}
                                            </div>
                                        </div>
                                        <div className="bg-slate-950/50 border border-slate-800 p-4 rounded-xl">
                                            <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Duration</span>
                                            <span className="text-white font-bold">{previewData.configuration.duration_weeks} Weeks</span>
                                        </div>
                                        <div className="bg-slate-950/50 border border-slate-800 p-4 rounded-xl">
                                            <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Frequency</span>
                                            <span className="text-white font-bold">{previewData.configuration.frequency}x / Wk</span>
                                        </div>
                                        <div className="bg-slate-950/50 border border-slate-800 p-4 rounded-xl">
                                            <span className="text-[10px] font-bold uppercase text-slate-500 block mb-1">Goal</span>
                                            <span className="text-white font-bold">{previewData.metadata.goal}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="flex justify-between items-end border-b border-slate-800 pb-2">
                                        <h3 className="text-xs font-bold uppercase tracking-widest text-slate-500">Sample Training Block</h3>
                                        <span className="text-[10px] text-slate-600 font-bold uppercase">Showing Week 1</span>
                                    </div>
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                        {previewData.weeks[0].days.map(day => (
                                            <div key={day.day_number} className="bg-slate-950 border border-slate-800/80 rounded-xl p-5 hover:border-slate-700 transition-colors">
                                                <div className="flex justify-between items-center mb-4">
                                                    <span className="font-bold text-white tracking-tight">{day.name}</span>
                                                    <span className="text-[10px] bg-slate-900 px-2 py-0.5 rounded font-mono text-slate-500 border border-slate-800">Day {day.day_number}</span>
                                                </div>
                                                {day.exercises.length === 0 ? (
                                                    <div className="flex items-center gap-2 text-xs text-slate-600 italic py-2">
                                                        <Icons.Activity size={12} /> Recovery Day
                                                    </div>
                                                ) : (
                                                    <ul className="space-y-3">
                                                        {day.exercises.map((ex, i) => (
                                                            <li key={i} className="flex justify-between items-center group/ex">
                                                                <div className="flex flex-col">
                                                                    <span className="text-sm font-medium text-slate-300 group-hover/ex:text-white transition-colors">{ex.name}</span>
                                                                    {ex.note && <span className="text-[10px] text-slate-600">{ex.note}</span>}
                                                                </div>
                                                                <span className="font-mono text-xs bg-slate-900/50 px-2 py-1 rounded text-slate-500 border border-slate-800/50">
                                                                    {ex.sets} <span className="text-[10px] text-slate-700">×</span> {ex.reps}
                                                                </span>
                                                            </li>
                                                        ))}
                                                    </ul>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                <div className="pt-8 pb-12">
                                    <button
                                        onClick={confirmSelection}
                                        className="w-full py-5 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest rounded-2xl transition-all shadow-xl shadow-blue-900/20 active:scale-[0.98] flex items-center justify-center gap-3 group"
                                    >
                                        Start Training Program <Icons.Forward size={20} className="group-hover:translate-x-1 transition-transform" />
                                    </button>
                                    <p className="text-center text-[10px] text-slate-600 font-bold uppercase tracking-widest mt-4">
                                        This will populate your planner with the full {previewData.configuration.duration_weeks} week schedule.
                                    </p>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
            {modalConfig && (
                <AppModal
                    isOpen={!!modalConfig}
                    title={modalConfig.title}
                    description={modalConfig.description}
                    type={modalConfig.type || 'info'}
                    details={modalConfig.details}
                    confirmText={modalConfig.confirmText}
                    cancelText={modalConfig.cancelText}
                    onConfirm={modalConfig.onConfirm}
                    onCancel={() => {
                        if (modalConfig.onCancel) modalConfig.onCancel();
                        setModalConfig(null);
                    }}
                />
            )}
        </div>
    );
}
