import React, { useState, useEffect } from 'react';
import { Icons } from './Icons';
import { AddExerciseModal } from './AddExerciseModal';
import { getCertifiedCommunityExercises, isCertifiedAndPassedReview } from '../utils/supabase';
import { isCoreExercise } from '../utils/helpers';
import { AppModal } from './ui/AppModal';

export function ExerciseLibrary({ library, onUpdateLibrary, onAddExerciseToLibrary, onShowInfo, onClose, dbConsent = false, pendingJuryCount = 0, onNavigateToJury }) {
    // library = [{ name: "Squat", category: "Legs", source: "user" | "github" | "community" }]
    const [searchQuery, setSearchQuery] = useState("");
    const [activeTab, setActiveTab] = useState("mine"); // "mine" | "community"
    const [communityExercises, setCommunityExercises] = useState([]);
    const [isAddModalOpen, setIsAddModalOpen] = useState(false);
    const [modalConfig, setModalConfig] = useState(null);
    const [newExerciseName, setNewExerciseName] = useState("");
    const [importSuccessId, setImportSuccessId] = useState(null);

    // State for Smart Import
    const [importCandidate, setImportCandidate] = useState(null); // { name, data }

    const [isLoading, setIsLoading] = useState(false);

    // Filter logic
    const filteredLibrary = library.filter(ex =>
        (ex.name || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const filteredCommunity = communityExercises.filter(ex =>
        isCertifiedAndPassedReview(ex) && (ex.name || '').toLowerCase().includes(searchQuery.toLowerCase())
    );

    const handleAddClick = () => {
        setIsAddModalOpen(true);
        setNewExerciseName(searchQuery);
    };

    // Prefetch database and community exercises on mount (only when consented)
    useEffect(() => {
        const prefetch = async () => {
            if (dbConsent) {
                try {
                    const { exerciseService } = await import('../utils/exerciseService');
                    exerciseService.ensureLoaded();
                } catch (e) { }
            }

            try {
                const community = await getCertifiedCommunityExercises();
                setCommunityExercises((community || []).filter(isCertifiedAndPassedReview));
            } catch (e) { }
        };
        prefetch();
    }, [dbConsent]);

    const confirmAddExercise = async () => {
        if (!newExerciseName.trim()) return;

        // 1. Check if we have a guide for this (Sync check of local + external cache)
        setIsLoading(true);
        try {
            const { exerciseService } = await import('../utils/exerciseService');
            // Check both local and whatever is cached from external
            const match = exerciseService.findInCache(newExerciseName);

            if (match) {
                // Found a certified guide! Ask user.
                setImportCandidate({ name: newExerciseName, data: match });
                setIsLoading(false);
                return;
            }
        } catch (e) {
            console.warn("Failed to check for guide", e);
        }
        setIsLoading(false);

        // 2. No guide found, just add as custom
        addAsCustom(newExerciseName);
    };

    const addAsCustom = (name) => {
        const newEx = { name: name, category: "Custom", source: "user" };
        onUpdateLibrary([...library, newEx]);
        resetAddModal();
    };

    const addAsCertified = () => {
        if (!importCandidate) return;
        // We add it as "custom" (so user can delete it) but we MIGHT want to store the fact it used a guide?
        // Actually, if we just name it correctly, getExerciseInfo will find the guide later!
        // But to be explicit, let's just add it.
        // Wait, if we add it as 'user', the modal might ignore the guide?
        // NO, we rely on the modal to look up by name. 
        // BUT to be safe, we can add it with source='user' and let the modal do its thing.
        // OR better: we can explicitly cache the data? No, simpler is better.

        // Let's add it as source='user' because it IS in the user's library.
        // The modal fix strictly handled "if source=user, don't fetch". 
        // We might need to adjust the modal OR we can just save it with source='certified_copy'?
        // Let's stick to source='user' for now, and rely on the Modal update we will do next.

        const newEx = { 
            name: importCandidate.name, 
            category: importCandidate.customConfig?.type || "Custom", 
            source: "user",
            type: importCandidate.customConfig?.type || 'strength',
            cns: importCandidate.customConfig?.cns,
            axial: importCandidate.customConfig?.axial,
            muscles: importCandidate.customConfig?.muscles,
            increment: Number(importCandidate.customConfig?.increment) || 2.5
        };
        onUpdateLibrary([...library, newEx]);
        resetAddModal();
    };

    const resetAddModal = () => {
        setIsAddModalOpen(false);
        setImportCandidate(null);
        setNewExerciseName("");
        setSearchQuery("");
    };

    const handleImportCommunityExercise = (item) => {
        if (onAddExerciseToLibrary) {
            onAddExerciseToLibrary(item.name, {
                muscles: item.muscles,
                cns: item.cns,
                axial: item.axial,
                scalar: item.scalar,
                type: item.category || 'strength',
                category: item.category || 'strength',
                increment: 2.5,
                source: 'community'
            });
        } else {
            const newEx = {
                name: item.name,
                category: item.category || 'strength',
                source: 'community',
                type: item.category || 'strength',
                cns: item.cns,
                axial: item.axial,
                muscles: item.muscles,
                scalar: item.scalar,
                increment: 2.5
            };
            onUpdateLibrary([...library, newEx]);
        }
        setImportSuccessId(item.id);
        try {
            if (navigator.vibrate) navigator.vibrate([20, 40]);
        } catch (e) {}
        setTimeout(() => setImportSuccessId(null), 2500);
    };

    const handleDelete = (index) => {
        const exName = library[index]?.name || "this exercise";
        setModalConfig({
            title: "REMOVE EXERCISE",
            description: `Remove "${exName}" from your exercise library?`,
            type: "danger",
            confirmText: "REMOVE",
            cancelText: "CANCEL",
            onConfirm: () => {
                setModalConfig(null);
                const newLib = [...library];
                newLib.splice(index, 1);
                onUpdateLibrary(newLib);
            }
        });
    };

    return (
        <div className="min-h-screen bg-slate-950 text-slate-200 pb-safe-bottom pt-safe-top flex flex-col">
            <header className="px-4 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900/50 backdrop-blur sticky top-0 z-10">
                <div className="flex items-center gap-3">
                    <button onClick={onClose} className="p-2 -ml-2 text-slate-400 hover:text-white"><Icons.Back /></button>
                    <h1 className="font-bold text-lg">Exercise Library</h1>
                </div>
                <button
                    onClick={handleAddClick}
                    className="bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded-lg font-bold text-xs uppercase tracking-wider flex items-center gap-2 cursor-pointer shadow-sm shadow-blue-500/20"
                >
                    <Icons.Plus size={14} /> Add New
                </button>
            </header>

            <div className="flex-1 overflow-y-auto p-4 content-start">
                <div className="space-y-4">
                    {/* Search Bar */}
                    <div className="sticky top-0 z-0">
                        <div className="relative">
                            <Icons.Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500 w-4 h-4" />
                            <input
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder={activeTab === 'mine' ? "Search your library..." : "Search peer-certified community movements..."}
                                className="w-full bg-slate-900 border border-slate-800 rounded-xl pl-10 pr-4 py-3 text-sm text-white focus:border-blue-500 outline-none shadow-sm"
                            />
                        </div>
                    </div>

                    {/* Segmented Tab Switcher */}
                    <div className="grid grid-cols-2 p-1 bg-slate-900 border border-slate-800 rounded-xl">
                        <button
                            onClick={() => setActiveTab('mine')}
                            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${activeTab === 'mine' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                            <span>My Exercises</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/30 font-mono">{library.length}</span>
                        </button>
                        <button
                            onClick={() => {
                                setActiveTab('community');
                                getCertifiedCommunityExercises().then(list => setCommunityExercises((list || []).filter(isCertifiedAndPassedReview)));
                            }}
                            className={`py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${activeTab === 'community' ? 'bg-blue-600 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                        >
                            <span>🌐 Explore Community</span>
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] bg-black/30 font-mono">{communityExercises.length}</span>
                        </button>
                    </div>

                    {/* Community Jury Callout & Tab 1: My Exercises */}
                    {onNavigateToJury && (
                        <div className="p-3.5 rounded-xl bg-gradient-to-r from-amber-950/50 via-blue-950/40 to-slate-900 border border-amber-500/30 flex items-center justify-between gap-3 shadow-md">
                            <div className="space-y-0.5">
                                <div className="text-xs font-bold text-white flex items-center gap-2">
                                    <span>⚖️ Community Exercise Jury</span>
                                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 font-black uppercase tracking-wider">+50–75 XP / Vote</span>
                                </div>
                                <p className="text-[11px] text-slate-300">
                                    {pendingJuryCount > 0
                                        ? `${pendingJuryCount} new community movement${pendingJuryCount === 1 ? '' : 's'} awaiting peer review!`
                                        : 'Review & calibrate new movements submitted by lifters in the Social Jury.'}
                                </p>
                            </div>
                            <button
                                onClick={onNavigateToJury}
                                className="px-3 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-[11px] uppercase tracking-wider shrink-0 transition-colors cursor-pointer shadow-sm"
                            >
                                {pendingJuryCount > 0 ? `Review (${pendingJuryCount})` : 'Open Jury →'}
                            </button>
                        </div>
                    )}
                    {activeTab === 'mine' && (
                        <div>
                            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex justify-between">
                                <span>Personal Collection</span>
                                <span className="text-slate-600">{filteredLibrary.length} results</span>
                            </h3>
                            <div className="space-y-2">
                                {filteredLibrary.length === 0 ? (
                                    <div className="text-center py-12 text-slate-600 italic text-sm border-2 border-dashed border-slate-800 rounded-xl">
                                        {searchQuery ? (
                                            <>
                                                <p>No exercises found for "{searchQuery}"</p>
                                                <button onClick={handleAddClick} className="mt-4 text-blue-400 font-bold text-sm hover:underline">
                                                    Create "{searchQuery}"?
                                                </button>
                                            </>
                                        ) : (
                                            "Your library is empty. Add one or explore community exercises!"
                                        )}
                                    </div>
                                ) : (
                                    filteredLibrary.map((item, i) => (
                                        <div key={i} className="bg-slate-900/30 border border-slate-800 p-3 rounded-lg flex justify-between items-center group hover:border-slate-700 transition-colors">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-2 h-2 rounded-full ${item.source === 'community' ? 'bg-emerald-400' : (item.source === 'core' || isCoreExercise(item.name)) ? 'bg-blue-500' : (item.source === 'github' ? 'bg-purple-500' : 'bg-slate-400')}`} />
                                                <div>
                                                    <span className="font-medium text-sm text-white">{item.name}</span>
                                                    {item.source === 'community' ? (
                                                        <span className="ml-2 text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-bold">Community</span>
                                                    ) : (item.source === 'core' || isCoreExercise(item.name)) ? (
                                                        <span className="ml-2 text-[9px] px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25 font-bold">Core</span>
                                                    ) : null}
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button onClick={() => onShowInfo(item)} className="text-blue-400 hover:text-blue-300 p-2 rounded-full hover:bg-white/5 transition-all">
                                                    <Icons.Info size={16} />
                                                </button>
                                                <button onClick={() => handleDelete(i)} className="text-slate-600 hover:text-red-400 p-2 rounded-full hover:bg-white/5 transition-all">
                                                    <Icons.Trash size={16} />
                                                </button>
                                            </div>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    )}

                    {/* Tab 2: Explore Community Certified Exercises */}
                    {activeTab === 'community' && (
                        <div>
                            <h3 className="text-xs font-bold text-slate-500 uppercase tracking-wider mb-3 flex justify-between">
                                <span>Peer-Reviewed Community Catalog</span>
                                <span className="text-emerald-400 text-[10px] flex items-center gap-1 font-bold">
                                    <Icons.Check size={12} /> 3+ Approvals Certified
                                </span>
                            </h3>

                            <div className="space-y-2">
                                {filteredCommunity.length === 0 ? (
                                    <div className="text-center py-12 text-slate-500 text-xs border-2 border-dashed border-slate-800 rounded-xl space-y-2">
                                        <div className="text-xl">🌟</div>
                                        <div className="font-bold text-white">No Matching Community Exercises</div>
                                        <p className="text-slate-400 max-w-xs mx-auto">
                                            {searchQuery ? `No certified movement named "${searchQuery}". Tap "Add New" to propose it to the community!` : "No community exercises have been certified yet. Review proposals in the Jury tab!"}
                                        </p>
                                    </div>
                                ) : (
                                    filteredCommunity.map(cert => {
                                        const isInLibrary = library.some(
                                            ex => (ex.name || '').toLowerCase().trim() === (cert.name || '').toLowerCase().trim()
                                        ) || importSuccessId === cert.id;

                                        const muscleEntries = Object.entries(cert.muscles || {}).filter(([_, v]) => Number(v) > 0);
                                        const muscleSummary = muscleEntries.length > 0
                                            ? muscleEntries.map(([m, pct]) => `${m.replace(/_/g, ' ')} (${pct}%)`).slice(0, 2).join(', ')
                                            : 'General Compound';

                                        return (
                                            <div 
                                                key={cert.id}
                                                className="bg-slate-900/60 border border-slate-800 hover:border-emerald-500/30 p-3.5 rounded-xl flex items-center justify-between gap-3 transition-all"
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-bold text-sm text-white truncate">{cert.name}</span>
                                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/10 text-emerald-300 font-bold border border-emerald-500/20">
                                                            {(Number(cert.scalar) || 0.5).toFixed(2)}x Power
                                                        </span>
                                                    </div>
                                                    <div className="text-[11px] text-slate-400 truncate mt-1">
                                                        {cert.equipment || 'Standard'} • {cert.category || 'Strength'} • {muscleSummary}
                                                    </div>
                                                </div>

                                                <div className="shrink-0">
                                                    {isInLibrary ? (
                                                        <span className="px-3 py-1.5 rounded-lg bg-emerald-500/15 text-emerald-300 text-xs font-bold border border-emerald-500/30 flex items-center gap-1.5">
                                                            <Icons.Check size={13} />
                                                            <span>In Library</span>
                                                        </span>
                                                    ) : (
                                                        <button
                                                            onClick={() => handleImportCommunityExercise(cert)}
                                                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-xs font-bold flex items-center gap-1.5 transition-all cursor-pointer shadow-md shadow-blue-500/20"
                                                        >
                                                            <Icons.Plus size={13} />
                                                            <span>Import</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Add New Exercise Modal — uses shared AddExerciseModal for fatigue config */}
            {isAddModalOpen && !importCandidate && (
                <AddExerciseModal
                    onClose={() => setIsAddModalOpen(false)}
                    existingExercises={library.map(e => e.name)}
                    onSave={async (name, customConfig) => {
                        if (!name.trim()) return;
                        setNewExerciseName(name);

                        // Smart Import check
                        setIsLoading(true);
                        try {
                            const { exerciseService } = await import('../utils/exerciseService');
                            const match = exerciseService.findInCache(name);
                            if (match) {
                                setImportCandidate({ name, data: match, customConfig });
                                setIsLoading(false);
                                return;
                            }
                        } catch (e) {
                            console.warn("Failed to check for guide", e);
                        }
                        setIsLoading(false);

                        // No guide found, add as custom with fatigue config
                        const newEx = {
                            name: name,
                            category: customConfig?.type || "Custom",
                            source: "user",
                            type: customConfig?.type || 'strength',
                            cns: customConfig?.cns,
                            axial: customConfig?.axial,
                            muscles: customConfig?.muscles,
                            increment: Number(customConfig?.increment) || 2.5
                        };
                        onUpdateLibrary([...library, newEx]);
                        resetAddModal();
                    }}
                />
            )}

            {/* Smart Import Prompt */}
            {isAddModalOpen && importCandidate && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
                    <div className="bg-slate-900 w-full max-w-sm rounded-2xl border border-slate-800 p-6 shadow-2xl space-y-6 text-center">
                        <div className="w-16 h-16 bg-blue-600/20 rounded-full flex items-center justify-center mx-auto text-blue-400 border border-blue-500/30">
                            <Icons.Check size={32} />
                        </div>

                        <div className="space-y-2">
                            <h3 className="font-bold text-lg text-white">Certified Guide Found!</h3>
                            <p className="text-slate-400 text-sm">
                                We found a verified guide for <strong className="text-white">{importCandidate.name}</strong> in our database.
                            </p>
                        </div>

                        <div className="flex flex-col gap-3">
                            <button
                                onClick={addAsCertified}
                                className="w-full bg-blue-600 hover:bg-blue-500 text-white font-bold py-3 rounded-xl transition-all shadow-lg shadow-blue-600/20"
                            >
                                Use Certified Guide
                            </button>
                            <button
                                onClick={() => addAsCustom(importCandidate.name)}
                                className="w-full bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3 rounded-xl transition-all"
                            >
                                Write My Own
                            </button>
                        </div>
                    </div>
                </div>
            )}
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
