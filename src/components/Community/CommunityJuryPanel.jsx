import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { Icons } from '../Icons';
import { 
    getPendingCommunityExercises, 
    voteCommunityExercise, 
    getCertifiedCommunityExercises, 
    getMyCommunityExercises, 
    updateCommunityExercise, 
    deleteCommunityExercise,
    isCertifiedAndPassedReview
} from '../../utils/supabase';
import { MuscleMap, MUSCLE_META } from '../MuscleMap';
import { AddExerciseModal } from '../AddExerciseModal';
import { XP_SOURCES } from '../../utils/XPUtils';

export function CommunityJuryPanel({ exerciseLibrary = [], onAddExerciseToLibrary, onAddLog, onPendingCountChange }) {
    const [juryTab, setJuryTab] = useState('peers'); // 'peers' | 'mine'
    const [pendingList, setPendingList] = useState([]);
    const [myList, setMyList] = useState([]);
    const [certifiedList, setCertifiedList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [votingId, setVotingId] = useState(null);
    const [voteFeedback, setVoteFeedback] = useState(null); // { id, message, type: 'success' | 'reject' }
    const [importSuccessId, setImportSuccessId] = useState(null);
    const [editingProposal, setEditingProposal] = useState(null);
    const [withdrawConfirmId, setWithdrawConfirmId] = useState(null);
    const [tuningProposalId, setTuningProposalId] = useState(null);
    const [calibrations, setCalibrations] = useState({});

    // Dropdown state for already accepted exercises
    const [showAcceptedDropdown, setShowAcceptedDropdown] = useState(false);
    const [acceptedSearchQuery, setAcceptedSearchQuery] = useState('');
    const [acceptedEquipmentFilter, setAcceptedEquipmentFilter] = useState('all');
    const [showMyAcceptedDropdown, setShowMyAcceptedDropdown] = useState(false);

    // Derived lists: separate pending from certified in user submissions
    const myPendingList = useMemo(() => myList.filter(p => !isCertifiedAndPassedReview(p)), [myList]);
    const myAcceptedList = useMemo(() => myList.filter(p => isCertifiedAndPassedReview(p)), [myList]);

    // Filtered accepted exercises for dropdown
    const filteredCertifiedList = useMemo(() => {
        let list = certifiedList;
        if (acceptedSearchQuery.trim()) {
            const q = acceptedSearchQuery.toLowerCase().trim();
            list = list.filter(c => 
                (c.name || '').toLowerCase().includes(q) ||
                (c.category || '').toLowerCase().includes(q) ||
                (c.equipment || '').toLowerCase().includes(q) ||
                Object.keys(c.muscles || {}).some(m => m.toLowerCase().includes(q))
            );
        }
        if (acceptedEquipmentFilter !== 'all') {
            list = list.filter(c => (c.equipment || '').toLowerCase() === acceptedEquipmentFilter);
        }
        return list;
    }, [certifiedList, acceptedSearchQuery, acceptedEquipmentFilter]);

    const loadExercises = useCallback(async (isRefresh = false) => {
        if (isRefresh) setLoading(true);
        try {
            const [pending, certified, myProposals] = await Promise.all([
                getPendingCommunityExercises(10),
                getCertifiedCommunityExercises(),
                getMyCommunityExercises()
            ]);
            setPendingList(pending || []);
            setCertifiedList((certified || []).filter(isCertifiedAndPassedReview));
            setMyList(myProposals || []);
        } catch (err) {
            console.error('[COMMUNITY-JURY] Failed to load exercises:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        let isMounted = true;
        (async () => {
            try {
                const [pending, certified, myProposals] = await Promise.all([
                    getPendingCommunityExercises(10),
                    getCertifiedCommunityExercises(),
                    getMyCommunityExercises()
                ]);
                if (isMounted) {
                    setPendingList(pending || []);
                    setCertifiedList(certified || []);
                    setMyList(myProposals || []);
                    setLoading(false);
                }
            } catch (err) {
                if (isMounted) {
                    console.error('[COMMUNITY-JURY] Failed to load exercises:', err);
                    setLoading(false);
                }
            }
        })();
        return () => { isMounted = false; };
    }, []);

    // Keep parent views informed of open jury duty count
    useEffect(() => {
        if (!loading && typeof onPendingCountChange === 'function') {
            onPendingCountChange(pendingList.length);
        }
    }, [pendingList.length, loading, onPendingCountChange]);

    const handleImport = (cert) => {
        if (!onAddExerciseToLibrary) return;
        onAddExerciseToLibrary(cert.name, {
            muscles: cert.muscles,
            cns: cert.cns,
            axial: cert.axial,
            scalar: cert.scalar,
            type: cert.category || 'strength',
            category: cert.category || 'strength',
            increment: 2.5,
            source: 'community'
        });
        setImportSuccessId(cert.id);
        try {
            if (navigator.vibrate) navigator.vibrate([20, 40]);
        } catch {
            // vibration not supported
        }
        setTimeout(() => {
            setImportSuccessId(null);
        }, 2500);
    };

    const handleVote = async (id, vote, calibrationData = null) => {
        setVotingId(id);
        try {
            const updated = await voteCommunityExercise(id, vote, null, calibrationData);
            if (!updated || updated.error) {
                setVoteFeedback({
                    id,
                    message: updated?.error === 'author_cannot_vote'
                        ? 'Authors cannot vote on their own exercise proposal.'
                        : updated?.error === 'jury_history_incomplete'
                            ? 'Voting is paused while earlier votes are reviewed.'
                            : 'Vote could not be recorded.',
                    type: 'reject'
                });
                return;
            }

            // Award Jury Duty XP once per proposal ID
            let xpAwarded = 0;
            try {
                const rawRewarded = localStorage.getItem('pwa_jury_rewarded_ids');
                const rewardedIds = rawRewarded ? JSON.parse(rawRewarded) : [];
                if (!rewardedIds.includes(id)) {
                    xpAwarded = calibrationData
                        ? (XP_SOURCES.JURY_DUTY + XP_SOURCES.JURY_CALIBRATED_BONUS)
                        : XP_SOURCES.JURY_DUTY;
                    const nextRewarded = [...rewardedIds, id];
                    localStorage.setItem('pwa_jury_rewarded_ids', JSON.stringify(nextRewarded));
                    if (typeof onAddLog === 'function') {
                        onAddLog({
                            type: 'jury_duty',
                            timestamp: Date.now(),
                            proposalId: id,
                            vote,
                            xp: xpAwarded,
                            exercise: 'Community Jury Review',
                            details: { calibrated: !!calibrationData }
                        });
                    }
                }
            } catch (xpErr) {
                console.warn('[COMMUNITY-JURY] Failed to record Jury Duty XP:', xpErr);
            }

            const xpSuffix = xpAwarded > 0 ? ` (+${xpAwarded} XP Earned!)` : '';
            setVoteFeedback({
                id,
                message: vote === 'approve' 
                    ? (calibrationData ? `⚖️ Calibrated approval submitted!${xpSuffix}` : `👍 Approved! Thanks for fulfilling Jury Duty.${xpSuffix}`) 
                    : `👎 Flagged as inappropriate / rejected.${xpSuffix}`,
                type: vote === 'approve' ? 'success' : 'reject'
            });

            try {
                if (navigator.vibrate) navigator.vibrate(vote === 'approve' ? [20, 30] : [40]);
            } catch {
                // vibration not supported
            }

            setTimeout(() => {
                setPendingList(prev => prev.filter(p => p.id !== id));
                if (updated && updated.status === 'certified') {
                    setCertifiedList(prev => [updated, ...prev.filter(c => c.id !== id)]);
                }
                setVoteFeedback(null);
                setVotingId(null);
                setTuningProposalId(null);
            }, 1200);
        } catch (e) {
            console.error('[COMMUNITY-JURY] Vote error:', e);
            setVotingId(null);
        }
    };

    const toggleTuning = (prop) => {
        if (tuningProposalId === prop.id) {
            setTuningProposalId(null);
        } else {
            if (!calibrations[prop.id]) {
                setCalibrations(prev => ({
                    ...prev,
                    [prop.id]: {
                        cns: Number(prop.cns) || 0.5,
                        axial: Number(prop.axial) || 0.0,
                        scalar: Number(prop.scalar) || 0.5,
                        muscles: { ...(prop.muscles || {}) }
                    }
                }));
            }
            setTuningProposalId(prop.id);
        }
    };

    const handleUpdateCalibration = (propId, key, value) => {
        setCalibrations(prev => ({
            ...prev,
            [propId]: {
                ...(prev[propId] || {}),
                [key]: value
            }
        }));
    };

    const handleUpdateMuscle = (propId, muscleKey, value) => {
        setCalibrations(prev => {
            const cur = prev[propId] || {};
            const curMuscles = { ...(cur.muscles || {}) };
            if (value <= 0) {
                delete curMuscles[muscleKey];
            } else {
                curMuscles[muscleKey] = Number(value);
            }
            return {
                ...prev,
                [propId]: {
                    ...cur,
                    muscles: curMuscles
                }
            };
        });
    };

    const handleSaveEditedProposal = async (name, customConfig, originalProposal) => {
        if (!originalProposal) return;
        try {
            const updated = await updateCommunityExercise(originalProposal.id, {
                name,
                category: customConfig.type || customConfig.category || 'strength',
                equipment: customConfig.equipment || originalProposal.equipment || (customConfig.type === 'bodyweight' ? 'bodyweight' : 'barbell'),
                muscles: customConfig.muscles,
                cns: customConfig.cns,
                axial: customConfig.axial,
                scalar: customConfig.scalar
            });

            if (updated && !updated.error) {
                setMyList(prev => prev.map(p => p.id === originalProposal.id ? { ...p, ...updated } : p));
                const isCertified = isCertifiedAndPassedReview(updated);
                if (isCertified) {
                    setCertifiedList(prev => {
                        const exists = prev.some(c => c.id === originalProposal.id);
                        return exists ? prev.map(c => c.id === originalProposal.id ? { ...c, ...updated } : c) : [...prev, updated];
                    });
                }
                // Also update the movement if it is stored in personal exercise library
                if (onAddExerciseToLibrary) {
                    onAddExerciseToLibrary(updated.name, {
                        muscles: updated.muscles,
                        cns: updated.cns,
                        axial: updated.axial,
                        scalar: updated.scalar,
                        type: updated.category || 'strength',
                        category: updated.category || 'strength',
                        increment: 2.5,
                        source: isCertified ? 'community' : 'user'
                    });
                }
            }
            setEditingProposal(null);
        } catch (e) {
            console.error('[COMMUNITY-JURY] Failed to update proposal:', e);
        }
    };

    const handleDeleteProposal = async (id) => {
        try {
            await deleteCommunityExercise(id);
            setMyList(prev => prev.filter(p => p.id !== id));
            setPendingList(prev => prev.filter(p => p.id !== id));
            setCertifiedList(prev => prev.filter(c => c.id !== id));
            setWithdrawConfirmId(null);
        } catch (e) {
            console.error('[COMMUNITY-JURY] Failed to delete proposal:', e);
        }
    };

    return (
        <div className="space-y-6">
            {/* Header info */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-blue-900/30 to-indigo-900/30 border border-blue-500/20 flex items-start justify-between gap-3">
                <div className="space-y-1">
                    <h4 className="font-bold text-white text-sm flex items-center gap-2 flex-wrap">
                        <span>⚖️ Community Exercise Jury</span>
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold border border-amber-500/30 uppercase tracking-wider">+{XP_SOURCES.JURY_DUTY}–{XP_SOURCES.JURY_DUTY + XP_SOURCES.JURY_CALIBRATED_BONUS} XP / Vote</span>
                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30 uppercase tracking-wider">Anti-Abuse Engine</span>
                    </h4>
                    <p className="text-xs text-slate-300 leading-relaxed">
                        Fulfill your <strong>Jury Duty</strong> by reviewing custom movements submitted by peers — earn <strong>+{XP_SOURCES.JURY_DUTY} XP</strong> per vote (or <strong>+{XP_SOURCES.JURY_DUTY + XP_SOURCES.JURY_CALIBRATED_BONUS} XP</strong> when calibrating biomechanics)! After <strong>3 community approvals</strong>, exercises become globally certified.
                    </p>
                </div>
                <button
                    onClick={loadExercises}
                    disabled={loading}
                    className="p-2 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white transition-colors shrink-0"
                    title="Refresh Proposals"
                >
                    <Icons.Refresh size={16} className={loading ? 'animate-spin' : ''} />
                </button>
            </div>

            {/* SEPARATE DROPDOWN: ALREADY ACCEPTED / CERTIFIED EXERCISES */}
            <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/40 via-slate-900 to-slate-900 overflow-hidden shadow-lg transition-all">
                <button
                    type="button"
                    onClick={() => setShowAcceptedDropdown(!showAcceptedDropdown)}
                    className="w-full p-3.5 flex items-center justify-between text-left hover:bg-emerald-900/15 transition-all cursor-pointer select-none"
                >
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 flex items-center justify-center font-bold text-sm shadow-inner">
                            ✓
                        </div>
                        <div>
                            <div className="text-xs font-bold text-white flex items-center gap-2">
                                <span>Already Accepted Exercises</span>
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                                    {certifiedList.length} Approved
                                </span>
                            </div>
                            <div className="text-[10px] text-slate-400">
                                {showAcceptedDropdown ? 'Tap to collapse catalog' : 'Tap dropdown to view & import peer-approved movements'}
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2">
                        <span className="text-[10px] text-emerald-400 font-bold hidden sm:inline">
                            {showAcceptedDropdown ? 'Hide Catalog' : 'View Catalog'}
                        </span>
                        <div className={`text-slate-400 transition-transform duration-300 ${showAcceptedDropdown ? 'rotate-180' : ''}`}>
                            <Icons.ChevronDown size={18} />
                        </div>
                    </div>
                </button>

                {showAcceptedDropdown && (
                    <div className="p-4 pt-2 border-t border-emerald-500/20 space-y-3 animate-fade-in bg-slate-950/60">
                        {/* Search & Filter bar inside the dropdown */}
                        <div className="flex flex-col sm:flex-row gap-2">
                            <div className="relative flex-1">
                                <input
                                    type="text"
                                    value={acceptedSearchQuery}
                                    onChange={(e) => setAcceptedSearchQuery(e.target.value)}
                                    placeholder="Search accepted movements..."
                                    className="w-full bg-slate-900 border border-slate-700 rounded-xl px-3 py-2 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-emerald-500 transition-colors"
                                />
                                {acceptedSearchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setAcceptedSearchQuery('')}
                                        className="absolute right-2.5 top-2.5 text-slate-500 hover:text-white"
                                    >
                                        <Icons.X size={14} />
                                    </button>
                                )}
                            </div>
                            {/* Equipment filter pills */}
                            <div className="flex items-center gap-1 overflow-x-auto pb-1 sm:pb-0">
                                {['all', 'barbell', 'dumbbell', 'cable', 'machine', 'bodyweight'].map(eq => (
                                    <button
                                        key={eq}
                                        type="button"
                                        onClick={() => setAcceptedEquipmentFilter(eq)}
                                        className={`px-2.5 py-1.5 rounded-lg text-[10px] font-bold uppercase tracking-wider transition-all whitespace-nowrap cursor-pointer ${
                                            acceptedEquipmentFilter === eq
                                                ? 'bg-emerald-600 text-white'
                                                : 'bg-slate-900 border border-slate-800 text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        {eq}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* List of filtered certified exercises */}
                        {filteredCertifiedList.length === 0 ? (
                            <div className="p-6 text-center text-slate-500 text-xs rounded-xl bg-slate-900/50 border border-slate-800">
                                {certifiedList.length === 0
                                    ? 'No exercises have been certified yet. Review proposals below to certify!'
                                    : 'No accepted exercises match your filter.'}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-80 overflow-y-auto pr-1">
                                {filteredCertifiedList.map(cert => {
                                    const isInLibrary = exerciseLibrary.some(
                                        ex => (ex.name || '').toLowerCase().trim() === (cert.name || '').toLowerCase().trim()
                                    ) || importSuccessId === cert.id;

                                    const muscleEntries = Object.entries(cert.muscles || {}).filter(([, v]) => Number(v) > 0);
                                    const muscleSummary = muscleEntries.length > 0
                                        ? muscleEntries.map(([m]) => m.replace(/_/g, ' ')).slice(0, 2).join(', ')
                                        : 'Compound';

                                    return (
                                        <div 
                                            key={cert.id}
                                            className="p-3 rounded-xl bg-slate-900/90 border border-emerald-500/20 flex items-center justify-between gap-3 shadow-sm hover:border-emerald-500/40 transition-all"
                                        >
                                            <div className="min-w-0 flex-1">
                                                <div className="font-bold text-white text-xs truncate flex items-center gap-1.5">
                                                    <span>{cert.name}</span>
                                                    <span className="text-emerald-400 text-[10px]" title="Peer Certified">✓</span>
                                                </div>
                                                <div className="text-[10px] text-slate-400 truncate mt-0.5">
                                                    <span className="capitalize">{cert.equipment || 'Standard'}</span> • {muscleSummary} • <span className="text-emerald-400 font-mono font-bold">{(Number(cert.scalar) || 0.5).toFixed(2)}x</span>
                                                </div>
                                            </div>
                                            <div className="shrink-0">
                                                {isInLibrary ? (
                                                    <span className="px-2.5 py-1 rounded-lg bg-emerald-500/15 text-emerald-300 text-[10px] font-bold border border-emerald-500/30 flex items-center gap-1">
                                                        <Icons.Check size={12} />
                                                        <span>In Library</span>
                                                    </span>
                                                ) : (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleImport(cert)}
                                                        className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 active:scale-95 text-white text-[10px] font-bold flex items-center gap-1 transition-all cursor-pointer shadow-sm shadow-blue-500/20"
                                                        title="Import to your personal workout library"
                                                    >
                                                        <Icons.Plus size={12} />
                                                        <span>Import</span>
                                                    </button>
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

            {/* Segmented Tab Switcher */}
            <div className="flex bg-slate-950/80 p-1 rounded-xl border border-white/10 text-xs font-bold">
                <button
                    type="button"
                    onClick={() => setJuryTab('peers')}
                    className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        juryTab === 'peers'
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-900/30'
                            : 'text-slate-400 hover:text-white'
                    }`}
                >
                    <span>⚖️ Review Peers</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        juryTab === 'peers' ? 'bg-blue-800 text-blue-200' : 'bg-slate-800 text-slate-400'
                    }`}>
                        {pendingList.length}
                    </span>
                </button>
                <button
                    type="button"
                    onClick={() => setJuryTab('mine')}
                    className={`flex-1 py-2 px-3 rounded-lg flex items-center justify-center gap-2 transition-all cursor-pointer ${
                        juryTab === 'mine'
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-900/30'
                            : 'text-slate-400 hover:text-white'
                    }`}
                >
                    <span>📝 My Submissions</span>
                    <span className={`text-[10px] px-1.5 py-0.2 rounded-full ${
                        juryTab === 'mine' ? 'bg-blue-800 text-blue-200' : 'bg-slate-800 text-slate-400'
                    }`}>
                        {myList.length}
                    </span>
                </button>
            </div>

            {/* TAB 1: PEER PROPOSALS QUEUE */}
            {juryTab === 'peers' && (
                <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
                        <span>Awaiting Review ({pendingList.length})</span>
                        <span className="text-[10px] text-slate-500 font-normal normal-case">3 approvals needed for certification</span>
                    </div>

                    {loading ? (
                        <div className="p-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                            <Icons.Refresh size={14} className="animate-spin" />
                            <span>Loading peer submissions...</span>
                        </div>
                    ) : pendingList.length === 0 ? (
                        <div className="p-6 rounded-2xl bg-white/5 border border-white/5 text-center space-y-2">
                            <div className="text-2xl">🎉</div>
                            <div className="text-xs font-bold text-white">All Caught Up!</div>
                            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                                No custom exercises currently awaiting your vote. When fellow lifters add custom movements, they will appear here for peer review.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {pendingList.map(prop => {
                                const isFeedback = voteFeedback?.id === prop.id;
                                const isVoting = votingId === prop.id;

                                if (isFeedback) {
                                    return (
                                        <div 
                                            key={prop.id}
                                            className={`p-4 rounded-2xl border text-center text-xs font-bold animate-fade-in ${voteFeedback.type === 'success' ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-red-500/10 border-red-500/30 text-red-300'}`}
                                        >
                                            {voteFeedback.message}
                                        </div>
                                    );
                                }

                                const scalarNum = Number(prop.scalar) || 0.5;
                                const cnsNum = Number(prop.cns) || 0.5;
                                const axialNum = Number(prop.axial) || 0.0;
                                const approvals = prop.approvals || 1;

                                return (
                                    <div 
                                        key={prop.id}
                                        className="p-4 rounded-2xl bg-slate-900 border border-slate-700/80 space-y-4 shadow-xl hover:border-blue-500/40 transition-all overflow-hidden"
                                    >
                                        {/* Header */}
                                        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <h5 className="font-bold text-white text-base tracking-tight">{prop.name}</h5>
                                                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/15 text-blue-300 font-bold border border-blue-500/25">
                                                        Peer Proposal
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 uppercase font-bold tracking-wider border border-slate-700">
                                                        {prop.equipment || 'Standard'}
                                                    </span>
                                                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-blue-900/30 text-blue-400 uppercase font-bold tracking-wider border border-blue-800/40">
                                                        {prop.category || 'Strength'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Approvals */}
                                            <div className="text-right shrink-0">
                                                <div className="flex items-center gap-1 justify-end">
                                                    {[1, 2, 3].map(step => (
                                                        <span 
                                                            key={step} 
                                                            className={`w-2.5 h-2.5 rounded-full transition-all ${
                                                                step <= approvals 
                                                                    ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50' 
                                                                    : 'bg-slate-700'
                                                            }`}
                                                        />
                                                    ))}
                                                </div>
                                                <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">
                                                    {approvals}/3 Approvals
                                                </div>
                                            </div>
                                        </div>

                                        {/* Anatomical Muscle Map */}
                                        <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                                    Target Muscle Footprint
                                                </span>
                                                <span className="text-[10px] text-slate-500 italic">
                                                    Submitted Body Map
                                                </span>
                                            </div>

                                            <MuscleMap
                                                muscles={prop.muscles || {}}
                                                readOnly={true}
                                                compact={true}
                                            />
                                        </div>

                                        {/* Fatigue Specs */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                            <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/70 space-y-1.5">
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">CNS Recovery Impact</span>
                                                    <span className="text-blue-400 font-mono font-black">{cnsNum.toFixed(1)}x</span>
                                                </div>
                                                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                                    <div 
                                                        className="bg-blue-500 h-full rounded-full transition-all" 
                                                        style={{ width: `${Math.min(100, (cnsNum / 1.5) * 100)}%` }} 
                                                    />
                                                </div>
                                                <div className="text-[10px] text-slate-500 truncate">
                                                    {cnsNum >= 1.0 ? 'Heavy Compound (1.0 - 1.5)' : cnsNum >= 0.6 ? 'Moderate Compound (0.6 - 0.9)' : cnsNum >= 0.3 ? 'Assistance / Compound (0.3 - 0.5)' : 'Isolation / Light (0.1 - 0.2)'}
                                                </div>
                                            </div>

                                            <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/70 space-y-1.5">
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Axial Spinal Load</span>
                                                    <span className="text-orange-400 font-mono font-black">{axialNum.toFixed(1)}x</span>
                                                </div>
                                                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                                    <div 
                                                        className="bg-orange-500 h-full rounded-full transition-all" 
                                                        style={{ width: `${Math.min(100, (axialNum / 2.0) * 100)}%` }} 
                                                    />
                                                </div>
                                                <div className="text-[10px] text-slate-500 truncate">
                                                    {axialNum >= 1.2 ? 'Heavy Spinal Compression' : axialNum >= 0.5 ? 'Moderate Axial Load' : 'Minimal / Zero Axial Load'}
                                                </div>
                                            </div>
                                        </div>

                                        {/* Power Factor */}
                                        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-blue-950/50 to-indigo-950/40 border border-blue-500/30 text-xs shadow-inner">
                                            <div className="flex items-center gap-1.5 text-blue-300 font-bold">
                                                <span>⚡ Biomechanical Power Factor</span>
                                            </div>
                                            <div className="font-mono font-black text-emerald-400 text-sm">
                                                {scalarNum.toFixed(2)}x{' '}
                                                <span className="text-[10px] text-slate-400 font-normal">
                                                    ({Math.round(scalarNum * 100)}% of Bench)
                                                </span>
                                            </div>
                                        </div>

                                        {/* Inline Calibration Drawer (Median Consensus) */}
                                        {tuningProposalId === prop.id && (
                                            <div className="p-3.5 rounded-xl bg-slate-950/90 border border-blue-500/40 space-y-3.5 animate-slide-down">
                                                <div className="flex items-start justify-between border-b border-slate-800 pb-2">
                                                    <div>
                                                        <h6 className="text-xs font-bold text-white flex items-center gap-1.5">
                                                            <span>⚖️ Peer Review Calibration</span>
                                                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30">
                                                                Median Consensus
                                                            </span>
                                                        </h6>
                                                        <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                                                            Tuned parameters are mathematically aggregated with other peer reviews using the median value. Outliers (e.g. 2.0x axial on machine laterals) are neutralized without debates.
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => toggleTuning(prop)}
                                                        className="text-slate-400 hover:text-white p-1 ml-2"
                                                        title="Close tuning"
                                                    >
                                                        <Icons.X size={14} />
                                                    </button>
                                                </div>

                                                {/* Sliders for CNS and Axial */}
                                                <div className="space-y-3">
                                                    <div className="space-y-1">
                                                        <div className="flex justify-between items-center text-xs">
                                                            <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">CNS Recovery Demand</span>
                                                            <span className="text-blue-400 font-mono font-black">{calibrations[prop.id]?.cns?.toFixed(1) ?? cnsNum.toFixed(1)}x</span>
                                                        </div>
                                                        <input
                                                            type="range"
                                                            min="0.1"
                                                            max="1.5"
                                                            step="0.1"
                                                            value={calibrations[prop.id]?.cns ?? cnsNum}
                                                            onChange={(e) => handleUpdateCalibration(prop.id, 'cns', Number(e.target.value))}
                                                            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                                                        />
                                                        <div className="flex justify-between text-[9px] text-slate-500">
                                                            <span>0.1x (Isolation)</span>
                                                            <span>0.6x (Assistance)</span>
                                                            <span>1.2x+ (Heavy Compound)</span>
                                                        </div>
                                                    </div>

                                                    <div className="space-y-1">
                                                        <div className="flex justify-between items-center text-xs">
                                                            <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Axial Spinal Load</span>
                                                            <span className="text-orange-400 font-mono font-black">{calibrations[prop.id]?.axial?.toFixed(1) ?? axialNum.toFixed(1)}x</span>
                                                        </div>
                                                        <input
                                                            type="range"
                                                            min="0.0"
                                                            max="2.0"
                                                            step="0.1"
                                                            value={calibrations[prop.id]?.axial ?? axialNum}
                                                            onChange={(e) => handleUpdateCalibration(prop.id, 'axial', Number(e.target.value))}
                                                            className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                                                        />
                                                        <div className="flex justify-between text-[9px] text-slate-500">
                                                            <span>0.0x (Seated / Chest-Supported)</span>
                                                            <span>1.0x (Moderate Spine)</span>
                                                            <span>2.0x (Heavy Spinal)</span>
                                                        </div>
                                                    </div>
                                                </div>

                                                {/* Target Muscles Footprint */}
                                                <div className="space-y-2 pt-2 border-t border-slate-800/60">
                                                    <div className="flex items-center justify-between">
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Tuned Muscle Footprint</span>
                                                        <span className="text-[9px] text-blue-400 font-medium">Prime-Normalized</span>
                                                    </div>

                                                    <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
                                                        {Object.entries(calibrations[prop.id]?.muscles || prop.muscles || {}).map(([muscleKey, pct]) => {
                                                            const meta = MUSCLE_META[muscleKey] || { label: muscleKey, color: '#3b82f6' };
                                                            return (
                                                                <div key={muscleKey} className="bg-slate-900/90 p-2 rounded-lg border border-slate-800 space-y-1">
                                                                    <div className="flex justify-between items-center text-xs">
                                                                        <div className="flex items-center gap-1.5">
                                                                            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.color }} />
                                                                            <span className="text-white text-[11px] font-medium">{meta.label.split('(')[0].trim()}</span>
                                                                        </div>
                                                                        <div className="flex items-center gap-2">
                                                                            <span className="text-blue-400 font-mono font-black text-xs">{pct}%</span>
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => handleUpdateMuscle(prop.id, muscleKey, 0)}
                                                                                className="text-slate-500 hover:text-red-400 text-[10px] p-0.5"
                                                                                title="Remove muscle"
                                                                            >
                                                                                ✕
                                                                            </button>
                                                                        </div>
                                                                    </div>
                                                                    <input
                                                                        type="range"
                                                                        min="5"
                                                                        max="100"
                                                                        step="5"
                                                                        value={pct}
                                                                        onChange={(e) => handleUpdateMuscle(prop.id, muscleKey, Number(e.target.value))}
                                                                        className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500"
                                                                    />
                                                                </div>
                                                            );
                                                        })}
                                                    </div>

                                                    {/* Add synergist select */}
                                                    <div className="pt-1">
                                                        <select
                                                            className="w-full bg-slate-900 border border-slate-700 rounded-lg text-[11px] text-slate-300 p-2 focus:outline-none focus:ring-1 focus:ring-blue-500"
                                                            defaultValue=""
                                                            onChange={(e) => {
                                                                if (e.target.value) {
                                                                    handleUpdateMuscle(prop.id, e.target.value, 30);
                                                                    e.target.value = "";
                                                                }
                                                            }}
                                                        >
                                                            <option value="" disabled>+ Add Synergist Muscle to Footprint...</option>
                                                            {Object.keys(MUSCLE_META)
                                                                .filter(k => !(calibrations[prop.id]?.muscles && calibrations[prop.id]?.muscles[k]))
                                                                .map(k => (
                                                                    <option key={k} value={k}>
                                                                        {MUSCLE_META[k].label}
                                                                    </option>
                                                                ))}
                                                        </select>
                                                    </div>
                                                </div>

                                                {/* Submit Calibrated Vote */}
                                                <button
                                                    onClick={() => handleVote(prop.id, 'approve', calibrations[prop.id])}
                                                    disabled={isVoting}
                                                    className="w-full py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-95 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-lg shadow-emerald-950/40 disabled:opacity-50"
                                                >
                                                    <Icons.Check size={16} />
                                                    <span>Submit Calibrated Approval (Median Vote)</span>
                                                </button>
                                            </div>
                                        )}

                                        {/* Vote Actions */}
                                        <div className="space-y-2 pt-1">
                                            <div className="grid grid-cols-2 gap-2">
                                                <button
                                                    onClick={() => handleVote(prop.id, 'approve')}
                                                    disabled={isVoting}
                                                    className="py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 active:scale-95 border border-emerald-500/40 text-emerald-300 font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md shadow-emerald-950/30 disabled:opacity-50"
                                                    title="Approve using author's submitted values"
                                                >
                                                    <Icons.Check size={15} />
                                                    <span>Quick Approve</span>
                                                </button>

                                                <button
                                                    type="button"
                                                    onClick={() => toggleTuning(prop)}
                                                    disabled={isVoting}
                                                    className={`py-2.5 px-3 rounded-xl active:scale-95 border font-bold text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer shadow-md disabled:opacity-50 ${
                                                        tuningProposalId === prop.id
                                                            ? 'bg-blue-600 border-blue-400 text-white shadow-blue-900/40'
                                                            : 'bg-blue-500/20 hover:bg-blue-500/30 border-blue-500/40 text-blue-300 shadow-blue-950/30'
                                                    }`}
                                                >
                                                    <span>⚙️</span>
                                                    <span>{tuningProposalId === prop.id ? 'Close Tuning' : 'Tune & Approve'}</span>
                                                </button>
                                            </div>

                                            <button
                                                onClick={() => handleVote(prop.id, 'reject')}
                                                disabled={isVoting}
                                                className="w-full py-2 px-3 rounded-xl bg-red-500/10 hover:bg-red-500/20 active:scale-95 border border-red-500/30 text-red-400 hover:text-red-300 font-medium text-xs flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
                                            >
                                                <Icons.X size={14} />
                                                <span>Reject / Inappropriate</span>
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* TAB 2: MY PROPOSALS QUEUE (EDITABLE & MANAGEABLE) */}
            {juryTab === 'mine' && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between text-xs font-bold text-slate-400 uppercase tracking-wider px-1">
                        <span>My Pending Proposals ({myPendingList.length})</span>
                        <span className="text-[10px] text-slate-500 font-normal normal-case">Edit parameters or monitor certification</span>
                    </div>

                    {loading ? (
                        <div className="p-8 text-center text-slate-500 text-xs flex items-center justify-center gap-2">
                            <Icons.Refresh size={14} className="animate-spin" />
                            <span>Loading your submissions...</span>
                        </div>
                    ) : myPendingList.length === 0 && myAcceptedList.length === 0 ? (
                        <div className="p-6 rounded-2xl bg-white/5 border border-white/5 text-center space-y-2">
                            <div className="text-2xl">💡</div>
                            <div className="text-xs font-bold text-white">No Custom Submissions Yet</div>
                            <p className="text-[11px] text-slate-400 max-w-sm mx-auto">
                                When you create a custom exercise and check <em>"Submit for peer review"</em>, it will appear here so you can monitor community votes and edit parameters anytime.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {myPendingList.length === 0 && myAcceptedList.length > 0 && (
                                <div className="p-4 rounded-xl bg-slate-900/60 border border-slate-800 text-center space-y-1">
                                    <span className="text-emerald-400 font-bold text-xs">🎉 All Submissions Approved!</span>
                                    <p className="text-[11px] text-slate-400">All of your custom movements have been certified by peers and locked into the community catalog.</p>
                                </div>
                            )}

                            {myPendingList.map(prop => {
                                const scalarNum = Number(prop.scalar) || 0.5;
                                const cnsNum = Number(prop.cns) || 0.5;
                                const axialNum = Number(prop.axial) || 0.0;
                                const approvals = prop.approvals || 1;
                                const isConfirmingWithdraw = withdrawConfirmId === prop.id;

                                return (
                                    <div 
                                        key={prop.id}
                                        className="p-4 rounded-2xl bg-slate-900 border border-slate-700/80 space-y-4 shadow-xl hover:border-blue-500/40 transition-all overflow-hidden"
                                    >
                                        {/* Header with status badge */}
                                        <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-3">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <h5 className="font-bold text-white text-base tracking-tight">{prop.name}</h5>
                                                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30">
                                                        Author (You)
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-slate-800 text-slate-300 uppercase font-bold tracking-wider border border-slate-700">
                                                        {prop.equipment || 'Standard'}
                                                    </span>
                                                    <span className="text-[10px] px-2 py-0.5 rounded-md bg-blue-900/30 text-blue-400 uppercase font-bold tracking-wider border border-blue-800/40">
                                                        {prop.category || 'Strength'}
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Status Badge */}
                                            <div className="text-right shrink-0">
                                                <div>
                                                    <div className="flex items-center gap-1 justify-end">
                                                        {[1, 2, 3].map(step => (
                                                            <span 
                                                                key={step} 
                                                                className={`w-2.5 h-2.5 rounded-full transition-all ${
                                                                    step <= approvals 
                                                                        ? 'bg-emerald-400 shadow-sm shadow-emerald-400/50' 
                                                                        : 'bg-slate-700'
                                                                }`}
                                                            />
                                                        ))}
                                                    </div>
                                                    <div className="text-[10px] text-slate-400 font-bold uppercase tracking-wider mt-1">
                                                        {approvals}/3 Approvals
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Anatomical Muscle Map */}
                                        <div className="bg-slate-950/60 p-3.5 rounded-xl border border-slate-800/80 space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                                                    Target Muscle Footprint
                                                </span>
                                                <span className="text-[10px] text-slate-500 italic">
                                                    Your Body Map Configuration
                                                </span>
                                            </div>

                                            <MuscleMap
                                                muscles={prop.muscles || {}}
                                                readOnly={true}
                                                compact={true}
                                            />
                                        </div>

                                        {/* Fatigue Specs */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                            <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/70 space-y-1.5">
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">CNS Recovery Impact</span>
                                                    <span className="text-blue-400 font-mono font-black">{cnsNum.toFixed(1)}x</span>
                                                </div>
                                                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                                    <div 
                                                        className="bg-blue-500 h-full rounded-full transition-all" 
                                                        style={{ width: `${Math.min(100, (cnsNum / 1.5) * 100)}%` }} 
                                                    />
                                                </div>
                                            </div>

                                            <div className="bg-slate-950/40 p-3 rounded-xl border border-slate-800/70 space-y-1.5">
                                                <div className="flex justify-between items-center text-xs">
                                                    <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Axial Spinal Load</span>
                                                    <span className="text-orange-400 font-mono font-black">{axialNum.toFixed(1)}x</span>
                                                </div>
                                                <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden">
                                                    <div 
                                                        className="bg-orange-500 h-full rounded-full transition-all" 
                                                        style={{ width: `${Math.min(100, (axialNum / 2.0) * 100)}%` }} 
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Power Factor */}
                                        <div className="flex items-center justify-between px-3.5 py-2.5 rounded-xl bg-gradient-to-r from-blue-950/50 to-indigo-950/40 border border-blue-500/30 text-xs shadow-inner">
                                            <div className="flex items-center gap-1.5 text-blue-300 font-bold">
                                                <span>⚡ Biomechanical Power Factor</span>
                                            </div>
                                            <div className="font-mono font-black text-emerald-400 text-sm">
                                                {scalarNum.toFixed(2)}x{' '}
                                                <span className="text-[10px] text-slate-400 font-normal">
                                                    ({Math.round(scalarNum * 100)}% of Bench)
                                                </span>
                                            </div>
                                        </div>

                                        {/* Author Management Actions: Edit & Withdraw (Allowed while still pending review) */}
                                        <div className="pt-1">
                                            {isConfirmingWithdraw ? (
                                                <div className="p-3 bg-red-950/30 border border-red-500/30 rounded-xl space-y-2 animate-fade-in">
                                                    <p className="text-xs text-red-300 font-bold">Withdraw this proposal from community review?</p>
                                                    <div className="flex gap-2">
                                                        <button
                                                            onClick={() => handleDeleteProposal(prop.id)}
                                                            className="flex-1 py-2 px-3 rounded-lg bg-red-600 hover:bg-red-500 text-white font-bold text-xs transition-colors cursor-pointer"
                                                        >
                                                            Yes, Withdraw
                                                        </button>
                                                        <button
                                                            onClick={() => setWithdrawConfirmId(null)}
                                                            className="flex-1 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs transition-colors cursor-pointer"
                                                        >
                                                            Cancel
                                                        </button>
                                                    </div>
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-2 gap-2">
                                                    <button
                                                        disabled={prop.jury_history_incomplete}
                                                        onClick={() => setEditingProposal(prop)}
                                                        className="py-2.5 px-3 rounded-xl bg-blue-600 hover:bg-blue-500 active:scale-95 border border-blue-500/40 text-white font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer shadow-md shadow-blue-950/30"
                                                    >
                                                        <Icons.Edit size={14} />
                                                        <span>{prop.jury_history_incomplete ? 'Voting paused' : 'Edit Movement'}</span>
                                                    </button>
                                                    <button
                                                        onClick={() => setWithdrawConfirmId(prop.id)}
                                                        className="py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-red-950/50 hover:text-red-300 hover:border-red-500/30 active:scale-95 border border-slate-700 text-slate-300 font-bold text-xs flex items-center justify-center gap-2 transition-all cursor-pointer"
                                                    >
                                                        <Icons.Trash size={14} />
                                                        <span>Withdraw</span>
                                                    </button>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}

                    {/* SEPARATE DROPDOWN FOR MY APPROVED / CERTIFIED SUBMISSIONS (LOCKED FROM EDIT/DELETE) */}
                    {myAcceptedList.length > 0 && (
                        <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-r from-emerald-950/30 via-slate-900 to-slate-900 overflow-hidden shadow-lg mt-4">
                            <button
                                type="button"
                                onClick={() => setShowMyAcceptedDropdown(!showMyAcceptedDropdown)}
                                className="w-full p-3.5 flex items-center justify-between text-left hover:bg-emerald-900/15 transition-all cursor-pointer select-none"
                            >
                                <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-xl bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-sm">
                                        ✓
                                    </div>
                                    <div>
                                        <div className="text-xs font-bold text-white flex items-center gap-2">
                                            <span>My Approved Submissions</span>
                                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                                                {myAcceptedList.length} Certified
                                            </span>
                                        </div>
                                        <div className="text-[10px] text-slate-400">
                                            {showMyAcceptedDropdown ? 'Tap to collapse' : 'Tap dropdown to view your approved community movements'}
                                        </div>
                                    </div>
                                </div>
                                <div className={`text-slate-400 transition-transform duration-300 ${showMyAcceptedDropdown ? 'rotate-180' : ''}`}>
                                    <Icons.ChevronDown size={18} />
                                </div>
                            </button>

                            {showMyAcceptedDropdown && (
                                <div className="p-3.5 pt-1 space-y-3 animate-fade-in border-t border-emerald-500/20 bg-slate-950/40">
                                    {myAcceptedList.map(prop => {
                                        const scalarNum = Number(prop.scalar) || 0.5;
                                        const cnsNum = Number(prop.cns) || 0.5;
                                        const axialNum = Number(prop.axial) || 0.0;

                                        return (
                                            <div 
                                                key={prop.id}
                                                className="p-3.5 rounded-xl bg-slate-900 border border-emerald-500/30 space-y-3 shadow-md"
                                            >
                                                <div className="flex items-start justify-between gap-3 border-b border-slate-800 pb-2">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <h5 className="font-bold text-white text-sm">{prop.name}</h5>
                                                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                                                                ✓ Certified
                                                            </span>
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 mt-0.5">
                                                            <span className="capitalize">{prop.equipment || 'Standard'}</span> • <span className="capitalize">{prop.category || 'Strength'}</span>
                                                        </div>
                                                    </div>
                                                    <span className="text-emerald-400 font-mono font-black text-xs">
                                                        {scalarNum.toFixed(2)}x Power
                                                    </span>
                                                </div>

                                                {/* Muscle footprint */}
                                                <div className="bg-slate-950/60 p-2.5 rounded-lg border border-slate-800 space-y-1">
                                                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Target Muscle Footprint</span>
                                                    <MuscleMap muscles={prop.muscles || {}} readOnly={true} compact={true} />
                                                </div>

                                                {/* Fatigue specs */}
                                                <div className="grid grid-cols-2 gap-2 text-[10px]">
                                                    <div className="bg-slate-950/50 p-2 rounded-lg border border-slate-800 flex justify-between">
                                                        <span className="text-slate-400">CNS Impact</span>
                                                        <span className="text-blue-400 font-mono font-bold">{cnsNum.toFixed(1)}x</span>
                                                    </div>
                                                    <div className="bg-slate-950/50 p-2 rounded-lg border border-slate-800 flex justify-between">
                                                        <span className="text-slate-400">Axial Load</span>
                                                        <span className="text-orange-400 font-mono font-bold">{axialNum.toFixed(1)}x</span>
                                                    </div>
                                                </div>

                                                {/* LOCKED BADGE: Lifters cannot edit or delete once approved */}
                                                <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-emerald-950/40 border border-emerald-500/30 text-emerald-300 text-xs">
                                                    <div className="flex items-center gap-1.5 font-bold">
                                                        <Icons.Lock size={13} className="text-emerald-400" />
                                                        <span>Certified Community Movement — Locked</span>
                                                    </div>
                                                    <span className="text-[10px] text-emerald-400/70 font-medium">
                                                        Cannot be edited or deleted
                                                    </span>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* Edit Proposal Modal */}
            {editingProposal && (
                <AddExerciseModal
                    isEditMode={true}
                    initialExercise={editingProposal}
                    onClose={() => setEditingProposal(null)}
                    onSave={handleSaveEditedProposal}
                />
            )}
        </div>
    );
}
