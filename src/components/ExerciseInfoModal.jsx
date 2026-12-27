import React, { useState, useEffect, useMemo } from 'react';
import { Icons } from './Icons';
import { exerciseService } from '../utils/exerciseService';
import { MuscleMap } from './MuscleMap';
import { LOCAL_EXERCISES } from '../utils/localExercises';

export function ExerciseInfoModal({ exerciseName, customInstructions, video, source, muscles: propMuscles, cns: propCns, axial: propAxial, increment: propIncrement, dbConsent, onConsent, onClose, onSaveCustomMeta }) {
    const [loading, setLoading] = useState(false);
    const [info, setInfo] = useState(null);
    const [isEditing, setIsEditing] = useState(false);
    const [editValue, setEditValue] = useState(customInstructions || "");
    const [editIncrement, setEditIncrement] = useState(propIncrement || 2.5);
    const [error, setError] = useState(null);

    // Resolve fatigue data: props first, then library fallback
    const fatigueData = useMemo(() => {
        if (propMuscles || propCns !== undefined || propAxial !== undefined) {
            return { muscles: propMuscles, cns: propCns, axial: propAxial };
        }
        // Fallback: look up in LOCAL_EXERCISES
        const match = LOCAL_EXERCISES.find(ex =>
            ex.name.toLowerCase() === (exerciseName || '').toLowerCase()
        );
        if (match && (match.muscles || match.cns !== undefined)) {
            return { muscles: match.muscles, cns: match.cns, axial: match.axial };
        }
        return null;
    }, [exerciseName, propMuscles, propCns, propAxial]);

    // Robust video resolution: check prop, info, or local database fallback
    const resolvedVideoUrl = useMemo(() => {
        if (video) return video;
        if (info?.video) return info.video;
        const match = LOCAL_EXERCISES.find(ex =>
            ex.name.toLowerCase() === (exerciseName || '').toLowerCase()
        );
        return match?.video || null;
    }, [video, info, exerciseName]);

    const youtubeId = useMemo(() => {
        return exerciseService.getYoutubeId(resolvedVideoUrl);
    }, [resolvedVideoUrl]);

    useEffect(() => {
        // If we have local data (video or source='core' or customInstructions without source='user' maybe?)
        // If source is 'core', we treat the provided customInstructions/video AS the info.
        if (source === 'core' || (customInstructions && !dbConsent)) {
            // If it's core, we MIGHT want to show consent if user hasn't consented?
            // User request: "The first time consent check is missing".
            // So if !dbConsent, we DO NOT set info yet. We wait for consent.
            if (dbConsent) {
                setInfo({
                    instructions: customInstructions,
                    video: video,
                    category: "Core Library",
                    equipment: [], // We didn't preserve this in App.jsx but could if we want
                    primary_muscles: []
                });
                setLoading(false);
            }
            return;
        }

        // If explicitly custom user exercise (source='user'), we USUALLY just show it.
        // BUT if it has no instructions, let's try to fetch from DB!
        // This fixes the "Preacher Curl" case where user adds it as custom, but we have data.
        if (source === 'user' && customInstructions) {
            setLoading(false);
            return;
        }

        // If no custom/local data and we have consent, fetch external
        // This now covers (source='user' && !customInstructions) AND (!source && !customInstructions)
        if (dbConsent) {
            loadInfo();
        }
    }, [exerciseName, dbConsent, customInstructions, video, source]);

    async function loadInfo() {
        setLoading(true);
        setError(null);
        try {
            const data = await exerciseService.getExerciseInfo(exerciseName);
            setInfo(data);
        } catch (err) {
            setError("Could not load exercise data. Check your connection.");
        } finally {
            setLoading(false);
        }
    }

    const handleSave = () => {
        onSaveCustomMeta(editValue, editIncrement);
        setIsEditing(false);
    };

    // Instruction lines could be an array (workout.lol) or a string
    const renderInstructions = () => {
        // If we have info, use it. If not, use customInstructions (unless we are waiting for consent)
        const sourceText = isEditing ? editValue : (info ? info.instructions : customInstructions);

        if (!sourceText && !isEditing) return <p className="text-slate-500 italic">No instructions available for this exercise.</p>;

        if (Array.isArray(sourceText)) {
            return (
                <ol className="space-y-4">
                    {sourceText.map((step, i) => (
                        <li key={i} className="flex gap-4">
                            <span className="flex-none w-6 h-6 rounded-full bg-blue-600/20 text-blue-400 text-xs font-bold flex items-center justify-center border border-blue-500/30">
                                {i + 1}
                            </span>
                            <span className="text-slate-300 leading-relaxed text-sm pt-0.5">{step}</span>
                        </li>
                    ))}
                </ol>
            );
        }

        return (
            <div className="text-slate-300 leading-relaxed text-sm whitespace-pre-wrap">
                {sourceText}
            </div>
        );
    };

    // Consent Logic:
    // If source is 'core', we require consent.
    // If source is 'user' (custom), we likely don't.
    // If undefined source but has customInstructions, assume user -> no consent.
    // If undefined source and NO customInstructions, assume external -> require consent.

    const isCore = source === 'core';
    const isUser = source === 'user';
    const isExternal = !source && !customInstructions;

    const requiresConsent = (isCore || isExternal) && !dbConsent;
    const showConsentPrompt = requiresConsent && !isEditing;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 animate-fade-in">
            <div className="absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={onClose} />

            <div className="relative w-full max-w-lg bg-slate-900 border border-white/10 rounded-3xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
                {/* Header */}
                <div className="p-6 border-b border-white/5 flex items-start justify-between bg-gradient-to-b from-white/5 to-transparent">
                    <div>
                        <h2 className="text-2xl font-bold text-white tracking-tight">{exerciseName}</h2>
                        {info && <p className="text-blue-400 text-xs font-bold uppercase tracking-widest mt-1">{info.category || "Exercise"}</p>}
                    </div>
                    <button onClick={onClose} className="p-2 rounded-full hover:bg-white/10 text-slate-400 transition-colors">
                        <Icons.Close size={20} />
                    </button>
                </div>

                {/* Content */}
                <div className="flex-1 overflow-y-auto p-6 space-y-6 custom-scrollbar">
                    {showConsentPrompt ? (
                        <div className="flex flex-col items-center justify-center py-8 text-center space-y-6 animate-in fade-in zoom-in duration-300">
                            <div className="w-16 h-16 bg-blue-600/10 rounded-full flex items-center justify-center text-blue-400">
                                <Icons.Cloud size={32} />
                            </div>
                            <div className="space-y-2">
                                <h3 className="text-lg font-bold text-white">Connect to Database?</h3>
                                <p className="text-slate-400 text-sm max-w-[280px] mx-auto">
                                    Fetch instructions, equipment info, and muscle maps from our third-party exercise database.
                                    <span className="mt-2 block text-[10px] text-slate-500 italic">Note: Embedded YouTube videos might be using cookies.</span>
                                </p>
                            </div>
                            <div className="flex flex-col w-full gap-3">
                                <button
                                    onClick={onConsent}
                                    className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-4 rounded-2xl shadow-lg shadow-blue-600/20 transition-all active:scale-[0.98]"
                                >
                                    Yes, Connect & Load
                                </button>
                                <button
                                    onClick={() => setIsEditing(true)}
                                    className="w-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-4 rounded-2xl transition-all"
                                >
                                    No, Write My Own
                                </button>
                            </div>
                            <p className="text-[10px] text-slate-500 uppercase tracking-widest">Powered by Open Source Community</p>
                        </div>
                    ) : loading ? (
                        <div className="flex flex-col items-center justify-center py-12 space-y-4">
                            <div className="w-8 h-8 border-2 border-blue-500/20 border-t-blue-500 rounded-full animate-spin" />
                            <p className="text-slate-500 text-sm font-medium">Fetching instructions...</p>
                        </div>
                    ) : error ? (
                        <div className="bg-red-500/10 border border-red-500/20 p-4 rounded-2xl text-red-400 text-sm text-center animate-fade-in">
                            <p className="mb-4">{error}</p>
                            <button
                                onClick={loadInfo}
                                className="text-xs font-bold text-blue-400 hover:text-blue-300 flex items-center gap-2 mx-auto border border-blue-500/30 px-4 py-2 rounded-full"
                            >
                                <Icons.Refresh size={14} /> Retry Fetch
                            </button>
                        </div>
                    ) : (
                        <>
                            {info && (
                                <div className="space-y-6 animate-fade-in">
                                    {youtubeId && dbConsent && (
                                        <div className="space-y-2">
                                            <div className="relative w-full aspect-video rounded-2xl overflow-hidden border border-white/10 bg-black shadow-inner">
                                                <iframe
                                                    title={`${exerciseName} Demonstration Video`}
                                                    src={`https://www.youtube-nocookie.com/embed/${encodeURIComponent(youtubeId)}?playsinline=1&rel=0&modestbranding=1`}
                                                    className="absolute inset-0 w-full h-full"
                                                    frameBorder="0"
                                                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                                                    sandbox="allow-scripts allow-same-origin allow-presentation"
                                                    allowFullScreen
                                                    referrerPolicy="strict-origin-when-cross-origin"
                                                    loading="lazy"
                                                />
                                            </div>
                                            <div className="flex items-center justify-between px-1">
                                                <span className="text-[10px] uppercase tracking-wider font-bold text-slate-500">Video Guide (Privacy-Enhanced Mode)</span>
                                                <a
                                                    href={`https://www.youtube.com/watch?v=${encodeURIComponent(youtubeId)}`}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="inline-flex items-center gap-1.5 text-[11px] font-bold text-blue-400 hover:text-blue-300 py-1 px-2.5 rounded-lg bg-blue-500/10 hover:bg-blue-500/20 transition-colors"
                                                    title="Open video in YouTube"
                                                >
                                                    <span>Watch on YouTube</span>
                                                    <Icons.ExternalLink size={12} />
                                                </a>
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Equipment</p>
                                            <p className="text-slate-200 text-sm font-medium">{Array.isArray(info.equipment) ? info.equipment.join(', ') : (info.equipment || "Standard")}</p>
                                        </div>
                                        <div className="bg-white/5 p-4 rounded-2xl border border-white/5">
                                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-1">Target</p>
                                            <p className="text-slate-200 text-sm font-medium uppercase text-[10px] tracking-tight">
                                                {info.primary_muscles ? info.primary_muscles.join(', ') : "General"}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Fatigue Profile */}
                                    {fatigueData && (
                                        <div className="bg-white/5 p-4 rounded-2xl border border-white/5 col-span-2">
                                            <p className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-3">Fatigue Profile</p>
                                            <div className="space-y-4">
                                                <MuscleMap muscles={fatigueData.muscles || {}} readOnly compact />
                                                <div className="space-y-3">
                                                    <div>
                                                        <div className="flex justify-between text-[10px] mb-1">
                                                            <span className="text-slate-400 font-bold">CNS Impact</span>
                                                            <span className="text-blue-400 font-bold">{(fatigueData.cns ?? 0).toFixed(1)}x</span>
                                                        </div>
                                                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                                            <div className="h-full bg-blue-500 rounded-full transition-all"
                                                                style={{ width: `${Math.min(100, (fatigueData.cns ?? 0) / 1.5 * 100)}%` }} />
                                                        </div>
                                                    </div>
                                                    <div>
                                                        <div className="flex justify-between text-[10px] mb-1">
                                                            <span className="text-slate-400 font-bold">Axial Load</span>
                                                            <span className="text-orange-400 font-bold">{(fatigueData.axial ?? 0).toFixed(1)}x</span>
                                                        </div>
                                                        <div className="h-1.5 bg-slate-800 rounded-full overflow-hidden">
                                                            <div className="h-full bg-orange-500 rounded-full transition-all"
                                                                style={{ width: `${Math.min(100, (fatigueData.axial ?? 0) / 2.0 * 100)}%` }} />
                                                        </div>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div>
                                <div className="flex items-center justify-between mb-4">
                                    <h3 className="text-xs font-bold text-slate-500 uppercase tracking-widest">How to Perform</h3>
                                    {!isEditing && (
                                        <button
                                            onClick={() => setIsEditing(true)}
                                            className="text-[10px] font-bold text-blue-400 hover:text-blue-300 border border-blue-500/30 px-3 py-1 rounded-full transition-colors"
                                        >
                                            {customInstructions ? "Edit Custom" : "Add Custom"}
                                        </button>
                                    )}
                                </div>

                                {isEditing ? (
                                    <div className="space-y-4 animate-in slide-in-from-top-2 duration-300">
                                        <textarea
                                            value={editValue}
                                            onChange={(e) => setEditValue(e.target.value)}
                                            placeholder="Write your own cues or instructions here..."
                                            className="w-full h-48 bg-slate-950 border border-white/10 rounded-2xl p-4 text-sm text-slate-200 focus:border-blue-500 outline-none resize-none hide-scrollbar ring-0 transition-all"
                                        />
                                        
                                        <div className="pt-2 border-t border-slate-800/50 mt-4 mb-4">
                                            <label className="text-xs text-slate-400 block mb-2 font-bold uppercase tracking-widest px-1">Weight Rounding Step</label>
                                            <div className="grid grid-cols-4 gap-2">
                                                {[1.0, 2.0, 2.5, 5.0].map(val => (
                                                    <button
                                                        key={val}
                                                        onClick={() => setEditIncrement(val)}
                                                        className={`py-3 text-xs font-bold rounded-xl transition-all border ${editIncrement === val ? 'bg-blue-600/20 text-blue-400 border-blue-500/50' : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'}`}
                                                    >
                                                        {val.toFixed(1)} kg
                                                    </button>
                                                ))}
                                            </div>
                                            <p className="text-[10px] text-slate-500 italic mt-2 px-1">Change to fit your specific gym or physical equipment.</p>
                                        </div>
                                        
                                        <div className="flex gap-3">
                                            <button
                                                onClick={handleSave}
                                                className="flex-1 bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-2xl shadow-lg shadow-blue-600/20 transition-all active:scale-[0.98]"
                                            >
                                                Save Instructions
                                            </button>
                                            <button
                                                onClick={() => setIsEditing(false)}
                                                className="px-6 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 rounded-2xl transition-all"
                                            >
                                                Cancel
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="animate-fade-in">
                                        {renderInstructions()}
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>

                {/* Footer Tip */}
                {!loading && !isEditing && (
                    <div className="p-4 bg-blue-600/5 text-center">
                        <p className="text-[10px] text-blue-400/60 font-medium">StrengthOpti Engine • Public Domain Data</p>
                    </div>
                )}
            </div>
        </div>
    );
}
