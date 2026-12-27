import React, { useState, useMemo, useEffect, useCallback, useRef } from 'react';
import { Icons } from './Icons';
import { MuscleMap } from './MuscleMap';
import { LOCAL_EXERCISES } from '../utils/localExercises';
import { CORE_EXERCISES } from '../utils/constants';
import { deriveMuscleVectorScalar, SCALAR_MATRIX } from '../utils/mhe/scalars';
import { getLiftKey, normalizeExerciseName, getExerciseFingerprint, isCoreExercise } from '../utils/helpers';
import { submitCommunityExercise, getCertifiedCommunityExercises, isCertifiedAndPassedReview } from '../utils/supabase';

const EQUIPMENT_OPTIONS = [
    { key: 'barbell', label: 'Barbell' },
    { key: 'dumbbell', label: 'Dumbbell' },
    { key: 'cable', label: 'Cable' },
    { key: 'machine', label: 'Machine' },
    { key: 'bodyweight', label: 'Bodyweight' },
    { key: 'other', label: 'Other' },
];

export function AddExerciseModal({ onClose, onSave, existingExercises, initialExercise = null, isEditMode = false }) {
    const [searchTerm, setSearchTerm] = useState(initialExercise?.name || '');
    const [communityExercises, setCommunityExercises] = useState([]);
    const [isCommunityCalibrated, setIsCommunityCalibrated] = useState(false);

    // Fatigue Config State
    const [showFatigueGuide, setShowFatigueGuide] = useState(false);
    const [cnsFactor, setCnsFactor] = useState(initialExercise?.cns !== undefined ? Number(initialExercise.cns) : 0.5);
    const [axialFactor, setAxialFactor] = useState(initialExercise?.axial !== undefined ? Number(initialExercise.axial) : 0.0);
    const [muscles, setMuscles] = useState(initialExercise?.muscles ? { ...initialExercise.muscles } : {});
    const [libraryMatch, setLibraryMatch] = useState(null);
    const [isManual, setIsManual] = useState(!!isEditMode || !!initialExercise); // Track if user manual tweaked fatigue
    const [exerciseType, setExerciseType] = useState(initialExercise?.category || initialExercise?.type || 'strength'); // strength | bodyweight | isometric | endurance
    const [equipment, setEquipment] = useState(initialExercise?.equipment || 'barbell');
    const [increment, setIncrement] = useState(initialExercise?.increment !== undefined ? Number(initialExercise.increment) : 2.5); // Barbell plate rounding constraint
    const [shareWithCommunity, setShareWithCommunity] = useState(false); // DEFAULT TO FALSE to prevent auto-submitting every workout exercise

    // Load certified community exercises on mount (must pass peer review)
    useEffect(() => {
        getCertifiedCommunityExercises().then(list => {
            const certifiedOnly = (list || []).filter(isCertifiedAndPassedReview);
            setCommunityExercises(certifiedOnly);
        }).catch(() => {});
    }, []);

    // Check if entered name is an existing certified community exercise (exact or canonical fingerprint)
    const matchingCommunityCert = useMemo(() => {
        const lower = (searchTerm || '').trim().toLowerCase();
        if (!lower) return null;
        const targetFp = getExerciseFingerprint(searchTerm);
        return communityExercises.find(c => {
            if (!isCertifiedAndPassedReview(c)) return false;
            const cLower = (c.name || '').toLowerCase().trim();
            if (cLower === lower) return true;
            return targetFp && getExerciseFingerprint(c.name) === targetFp;
        });
    }, [searchTerm, communityExercises]);

    // Canonical scalar lookup for known exercises (e.g. Bench Press = 1.00, Incline = 0.82, OHP = 0.65)
    const canonicalScalar = useMemo(() => {
        if (matchingCommunityCert?.scalar) {
            return Number(matchingCommunityCert.scalar);
        }
        if (searchTerm) {
            const norm = normalizeExerciseName(searchTerm);
            const key = getLiftKey(norm);
            if (key && SCALAR_MATRIX[key]?.scalar !== undefined) {
                return Number(SCALAR_MATRIX[key].scalar);
            }
        }
        return null;
    }, [searchTerm, matchingCommunityCert]);

    // Derived Power Score Scalar: Prioritize canonical calibrated matrix when matching,
    // otherwise dynamically derive from Muscle-Vector PCSA
    const derivedScalar = useMemo(() => {
        if (canonicalScalar !== null && !isManual) {
            return canonicalScalar;
        }
        return deriveMuscleVectorScalar(muscles, cnsFactor);
    }, [canonicalScalar, isManual, muscles, cnsFactor]);

    // Check if entered name is a Core exercise (comprehensive check)
    const isCore = useMemo(() => {
        return isCoreExercise(searchTerm);
    }, [searchTerm]);

    // Canonical fingerprint helper to collapse hyphen/spacing/compound-word duplicates in autocomplete
    const getAutocompleteKey = useCallback((rawName) => {
        if (!rawName) return '';
        const canonical = normalizeExerciseName(rawName);
        if (typeof getExerciseFingerprint === 'function') {
            const fp = getExerciseFingerprint(canonical);
            if (fp) return fp;
        }
        return canonical
            .toLowerCase()
            .replace(/pull[\s-]?ups?/g, 'pullup')
            .replace(/chin[\s-]?ups?/g, 'chinup')
            .replace(/push[\s-]?ups?/g, 'pushup')
            .replace(/\bv[\s-]?(bar\s+)?(pullup|pulldown|pushdown|row)/g, 'vbar$2')
            .replace(/[^a-z0-9]/g, '');
    }, []);

    // Deduplicate and sort existing exercises with community certified suggestions
    const suggestions = useMemo(() => {
        const standardCardio = [
            "Outdoor Run", "Treadmill Run", "Base Run", "Long Run", "Tempo Run", "Recovery Run",
            "Stationary Bike", "Cycling", "Lap Swimming", "Rowing Machine",
            "Outdoor Walk", "Treadmill Walk", "Incline Walk"
        ];
        const coreNames = [
            ...(CORE_EXERCISES || []).map(c => c.name),
            ...standardCardio
        ];

        const byKey = new Map();

        // 1. Core library movements first (authoritative canonical names)
        coreNames.forEach(cName => {
            if (!cName) return;
            const canonicalName = normalizeExerciseName(cName);
            const key = getAutocompleteKey(canonicalName);
            if (key && !byKey.has(key)) {
                byKey.set(key, { name: canonicalName, source: 'core' });
            }
        });

        // 2. Certified Community movements (attach certData if matching Core, or add canonical entry)
        communityExercises.forEach(c => {
            if (isCertifiedAndPassedReview(c)) {
                const canonicalName = normalizeExerciseName(c.name || '');
                const key = getAutocompleteKey(canonicalName);
                if (!key) return;
                if (byKey.has(key)) {
                    const existing = byKey.get(key);
                    if (!existing.certData) {
                        existing.certData = c;
                    }
                } else {
                    byKey.set(key, { name: canonicalName, source: 'community', certData: c });
                }
            }
        });

        // 3. Existing history (normalized & deduplicated against Core and Community)
        (existingExercises || []).forEach(e => {
            if (!e) return;
            const canonicalName = normalizeExerciseName(e);
            const key = getAutocompleteKey(canonicalName);
            if (key && !byKey.has(key)) {
                const source = isCoreExercise(canonicalName) ? 'core' : 'history';
                byKey.set(key, { name: canonicalName, source });
            }
        });

        const list = Array.from(byKey.values());

        if (!searchTerm.trim()) return list.slice(0, 12);

        const lowerSearch = searchTerm.toLowerCase().trim();
        const searchFp = getAutocompleteKey(searchTerm);

        return list.filter(item => {
            const itemLower = item.name.toLowerCase();
            if (itemLower.includes(lowerSearch)) return true;
            if (searchFp && getAutocompleteKey(item.name).includes(searchFp)) return true;
            return false;
        }).sort((a, b) => {
            const aLower = a.name.toLowerCase();
            const bLower = b.name.toLowerCase();
            if (aLower === lowerSearch) return -1;
            if (bLower === lowerSearch) return 1;
            if (aLower.startsWith(lowerSearch) && !bLower.startsWith(lowerSearch)) return -1;
            if (!aLower.startsWith(lowerSearch) && bLower.startsWith(lowerSearch)) return 1;
            // Prioritize core over history on ties
            if (a.source === 'core' && b.source !== 'core') return -1;
            if (a.source !== 'core' && b.source === 'core') return 1;
            return a.name.localeCompare(b.name);
        });
    }, [existingExercises, communityExercises, searchTerm, getAutocompleteKey]);

    const handleSelectSuggestion = (item) => {
        setSearchTerm(item.name);
        if (item.certData) {
            const c = item.certData;
            setCnsFactor(c.cns !== undefined ? Number(c.cns) : 0.5);
            setAxialFactor(c.axial !== undefined ? Number(c.axial) : 0.0);
            setMuscles(c.muscles ? { ...c.muscles } : {});
            setIncrement(c.increment !== undefined ? Number(c.increment) : 2.5);
            setExerciseType(c.category || 'strength');
            if (c.equipment) setEquipment(c.equipment);
            setIsCommunityCalibrated(true);
            setShareWithCommunity(false);
            setLibraryMatch(c.name);
            setIsManual(false);
        } else if (item.source === 'core' || isCoreExercise(item.name)) {
            setShareWithCommunity(false);
        }
    };

    const [nameError, setNameError] = useState(false);
    const [muscleError, setMuscleError] = useState(false);
    const muscleSectionRef = useRef(null);

    const hasSelectedMuscle = useMemo(() => {
        return Object.entries(muscles || {}).some(([k, v]) => k !== 'unknown' && Number(v) > 0);
    }, [muscles]);

    const isCommunitySubmission = isEditMode || (shareWithCommunity && !isCore && !matchingCommunityCert);

    useEffect(() => {
        if (hasSelectedMuscle || !isCommunitySubmission) {
            setMuscleError(false);
        }
    }, [hasSelectedMuscle, isCommunitySubmission]);

    const handleSave = () => {
        if (!searchTerm.trim()) {
            setNameError(true);
            setTimeout(() => setNameError(false), 2000);
            return;
        }

        if (isCommunitySubmission && !hasSelectedMuscle) {
            setMuscleError(true);
            muscleSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
            return;
        }

        // Construct the new granular config object
        const isCertifiedCommunity = !!(matchingCommunityCert && isCertifiedAndPassedReview(matchingCommunityCert));
        const customConfig = {
            cns: cnsFactor,
            axial: axialFactor,
            increment: increment,
            muscles: Object.keys(muscles).length > 0 ? muscles : { unknown: 100 },
            scalar: derivedScalar,
            source: isCertifiedCommunity ? 'community' : (isCore ? 'core' : 'user')
        };

        if (!isEditMode && shareWithCommunity && !isCore && !matchingCommunityCert) {
            submitCommunityExercise({
                name: searchTerm.trim(),
                category: exerciseType,
                equipment: equipment,
                muscles: customConfig.muscles,
                cns: cnsFactor,
                axial: axialFactor,
                scalar: derivedScalar
            }).catch(e => console.warn('[COMMUNITY] Optional exercise submission warning:', e));
        }

        // Pass the new config payload backward up to parent
        onSave(searchTerm, { ...customConfig, type: exerciseType, equipment: equipment }, initialExercise);
    };

    // Auto-detect from library or keyword heuristic
    React.useEffect(() => {
        if (!searchTerm || isManual) return;
        const lower = searchTerm.toLowerCase().trim();

        // 1. Try exact library match first
        const match = LOCAL_EXERCISES.find(ex =>
            ex.name.toLowerCase() === lower ||
            ex.name.toLowerCase().replace(/[()]/g, '').trim() === lower.replace(/[()]/g, '').trim()
        );

        if (match) {
            setLibraryMatch(match.name);
            setCnsFactor(match.cns ?? 0.5);
            setAxialFactor(match.axial ?? 0.0);
            setMuscles(match.muscles ? { ...match.muscles } : {});
            setIncrement(match.increment ?? 2.5);
            // Auto-detect exercise type from category
            const cat = (match.category || '').toLowerCase();
            if (cat === 'isometric') setExerciseType('isometric');
            else if (cat === 'bodyweight') setExerciseType('bodyweight');
            else if (cat === 'endurance' || cat === 'cardio') setExerciseType('endurance');
            else setExerciseType('strength');

            // Auto-detect equipment from library match
            if (match.equipment) {
                const rawEq = Array.isArray(match.equipment) ? match.equipment[0] : String(match.equipment);
                const eqLower = (rawEq || '').toLowerCase();
                if (eqLower.includes('dumbbell') || eqLower.includes('db')) setEquipment('dumbbell');
                else if (eqLower.includes('cable') || eqLower.includes('pulldown') || eqLower.includes('pushdown')) setEquipment('cable');
                else if (eqLower.includes('machine') || eqLower.includes('leverage') || eqLower.includes('smith')) setEquipment('machine');
                else if (eqLower.includes('none') || eqLower.includes('bodyweight') || cat === 'bodyweight') setEquipment('bodyweight');
                else if (eqLower.includes('barbell') || eqLower.includes('olympic')) setEquipment('barbell');
                else setEquipment('barbell');
            }
            return;
        }

        // 2. Try fuzzy library match (contains)
        const fuzzy = LOCAL_EXERCISES.find(ex =>
            lower.includes(ex.name.toLowerCase()) ||
            ex.name.toLowerCase().includes(lower)
        );

        if (fuzzy && lower.length >= 3) {
            setLibraryMatch(fuzzy.name);
            setCnsFactor(fuzzy.cns ?? 0.5);
            setAxialFactor(fuzzy.axial ?? 0.0);
            setMuscles(fuzzy.muscles ? { ...fuzzy.muscles } : {});
            setIncrement(fuzzy.increment ?? 2.5);
            const cat = (fuzzy.category || '').toLowerCase();
            if (cat === 'isometric') setExerciseType('isometric');
            else if (cat === 'bodyweight') setExerciseType('bodyweight');
            else if (cat === 'endurance' || cat === 'cardio') setExerciseType('endurance');
            else setExerciseType('strength');

            if (fuzzy.equipment) {
                const rawEq = Array.isArray(fuzzy.equipment) ? fuzzy.equipment[0] : String(fuzzy.equipment);
                const eqLower = (rawEq || '').toLowerCase();
                if (eqLower.includes('dumbbell') || eqLower.includes('db')) setEquipment('dumbbell');
                else if (eqLower.includes('cable') || eqLower.includes('pulldown') || eqLower.includes('pushdown')) setEquipment('cable');
                else if (eqLower.includes('machine') || eqLower.includes('leverage') || eqLower.includes('smith')) setEquipment('machine');
                else if (eqLower.includes('none') || eqLower.includes('bodyweight') || cat === 'bodyweight') setEquipment('bodyweight');
                else if (eqLower.includes('barbell') || eqLower.includes('olympic')) setEquipment('barbell');
            }
            return;
        }

        // 3. Fallback: keyword heuristic (only if no library match)
        setLibraryMatch(null);
        let cns = 0.5;
        let axial = 0.0;
        let preset = {};

        if (lower.includes('squat')) { 
            cns = 1.0; axial = 1.5; preset = { quads: 70, glutes: 20, calves: 10 }; setExerciseType('strength'); 
            setEquipment(lower.includes('leg press') || lower.includes('hack') ? 'machine' : (lower.includes('dumbbell') || lower.includes('db') ? 'dumbbell' : 'barbell'));
        }
        else if (lower.includes('deadlift')) { 
            cns = 1.2; axial = 1.8; preset = { hamstrings: 50, glutes: 30, erectors: 20 }; setExerciseType('strength'); 
            setEquipment(lower.includes('dumbbell') || lower.includes('db') ? 'dumbbell' : 'barbell');
        }
        else if (lower.includes('bench')) { 
            cns = 0.8; axial = 0.0; preset = { chest: 70, front_delt: 15, triceps: 15 }; setExerciseType('strength'); 
            setEquipment(lower.includes('dumbbell') || lower.includes('db') ? 'dumbbell' : (lower.includes('machine') ? 'machine' : 'barbell'));
        }
        else if (lower.includes('overhead') || lower.includes('press')) { 
            cns = 0.7; axial = 0.5; preset = { chest: 70, front_delt: 15, triceps: 15 }; setExerciseType('strength'); 
            setEquipment(lower.includes('dumbbell') || lower.includes('db') ? 'dumbbell' : (lower.includes('machine') ? 'machine' : 'barbell'));
        }
        else if (/\b(rowing|concept2|erg|indoor row|row erg)\b/i.test(lower)) { 
            cns = 0.4; axial = 0.2; preset = { quads: 30, lats: 40, hamstrings: 20, calves: 10 }; setExerciseType('endurance'); 
            setEquipment('other');
        }
        else if (lower.includes('row')) { 
            cns = 0.7; axial = 0.5; preset = { lats: 60, biceps: 30, traps: 10 }; setExerciseType('strength'); 
            setEquipment(lower.includes('dumbbell') || lower.includes('db') ? 'dumbbell' : (lower.includes('cable') ? 'cable' : 'barbell'));
        }
        else if (lower.includes('pull') || lower.includes('chin')) { 
            cns = 0.7; axial = 0.0; preset = { lats: 60, biceps: 30, traps: 10 }; setExerciseType('strength'); 
            setEquipment(lower.includes('cable') || lower.includes('pulldown') ? 'cable' : 'bodyweight');
        }
        else if (lower.includes('curl') || lower.includes('tricep')) { 
            cns = 0.2; preset = { biceps: 50, triceps: 50 }; setExerciseType('strength'); 
            setEquipment(lower.includes('cable') || lower.includes('pushdown') ? 'cable' : (lower.includes('barbell') || lower.includes('bb') ? 'barbell' : 'dumbbell'));
        }
        else if (lower.includes('rear') || lower.includes('reverse fly')) {
            cns = 0.3; axial = 0.0; preset = { rear_delt: 70, traps: 20, rhomboids: 10 }; setExerciseType('strength');
            setEquipment(lower.includes('cable') ? 'cable' : (lower.includes('machine') ? 'machine' : 'dumbbell'));
        }
        else if (lower.includes('fly')) {
            cns = 0.4; axial = 0.0; preset = { chest: 80, front_delt: 20 }; setExerciseType('strength');
            setEquipment(lower.includes('cable') ? 'cable' : (lower.includes('machine') || lower.includes('deck') ? 'machine' : 'dumbbell'));
        }
        else if (/\b(run|running|jog|sprint|cycle|cycling|bike|biking|swim|swimming|pool|lap|hike|hiking|ruck|rucking|cardio|endurance|elliptical|stair)\b/i.test(lower)) {
            cns = 0.1; axial = 0.0; preset = { quads: 50, hamstrings: 30, calves: 20 };
            setExerciseType('endurance');
            setEquipment('other');
        }
        else if (/\b(plank|hold|iso|isometric|wall sit|l-sit|hang)\b/i.test(lower)) {
            cns = 0.3; axial = 0.2; preset = { core: 100 };
            setExerciseType('isometric');
            setEquipment('bodyweight');
        }

        setCnsFactor(cns);
        setAxialFactor(axial);
        setMuscles(preset);
    }, [searchTerm, isManual]);

    return (
        <div className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-start justify-center p-4 pt-12 animate-fade-in safe-area-top safe-area-bottom">
            <div className="bg-slate-900 border border-slate-700 w-full max-w-sm rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
                <div className="p-4 border-b border-slate-800 flex justify-between items-center bg-slate-800/50">
                    <h3 className="font-bold text-white text-lg">{isEditMode ? 'Edit Exercise Proposal' : 'Add Exercise'}</h3>
                    <button onClick={onClose} className="p-2 text-slate-400 hover:text-white rounded-full"><Icons.X /></button>
                </div>

                <div className="p-4 space-y-4 overflow-y-auto">
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Exercise Name</label>
                        <div className="relative">
                            <input
                                autoFocus
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="e.g. Bench Press"
                                className={`w-full bg-slate-950 border rounded-xl p-3 text-white focus:outline-none focus:ring-1 focus:ring-blue-500 transition-all ${nameError ? 'border-red-500 animate-shake ring-1 ring-red-500' : 'border-blue-500/50'}`}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') handleSave();
                                }}
                            />
                            {searchTerm && (
                                <button
                                    onClick={() => setSearchTerm('')}
                                    className="absolute right-3 top-3 text-slate-500 hover:text-white"
                                >
                                    <Icons.X size={16} />
                                </button>
                            )}
                        </div>
                        {nameError && (
                            <p className="text-red-400 text-xs font-bold mt-1.5 animate-fade-in">Please enter an exercise name first</p>
                        )}
                        {/* Library match badge */}
                        {libraryMatch && (
                            <div className="mt-2 flex items-center gap-1.5 text-[10px] text-emerald-400 font-bold uppercase tracking-wider animate-fade-in">
                                <Icons.Check size={12} /> Auto-configured from library: {libraryMatch}
                            </div>
                        )}

                        {/* Suggestions List (Moved Below Input) */}
                        {searchTerm && searchTerm.length > 0 && (
                            <div className="mt-2 w-full bg-slate-950/50 rounded-xl border border-slate-800 overflow-hidden max-h-48 flex flex-col">
                                {suggestions.length > 0 ? (
                                    <div className="divide-y divide-slate-800/30 overflow-y-auto">
                                        {suggestions.map((item, i) => (
                                            <button
                                                key={i}
                                                onClick={() => handleSelectSuggestion(item)}
                                                className="w-full text-left px-4 py-2.5 text-xs text-slate-400 hover:bg-slate-800 hover:text-white transition-colors flex items-center justify-between group cursor-pointer"
                                            >
                                                <div className="flex items-center gap-2">
                                                    <span className="font-medium text-white">{item.name}</span>
                                                    {item.source === 'community' && (
                                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-emerald-500/15 text-emerald-300 font-bold border border-emerald-500/25 flex items-center gap-1">
                                                            🌟 Community
                                                        </span>
                                                    )}
                                                    {(item.source === 'core' || isCoreExercise(item.name)) && (
                                                        <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-300 font-bold border border-blue-500/25">
                                                            Core
                                                        </span>
                                                    )}
                                                </div>
                                                <span className="opacity-0 group-hover:opacity-100 text-blue-400 font-bold uppercase text-[10px] transition-opacity">Select</span>
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    <div className="p-3 text-center text-slate-600 text-[10px] italic">
                                        No existing matches found. You can define custom fatigue below!
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Exercise Type Selector */}
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Exercise Type</label>
                        <div className="grid grid-cols-4 gap-1 bg-slate-950/50 rounded-xl p-1 border border-slate-800">
                            {[
                                { key: 'strength', label: 'Strength' },
                                { key: 'bodyweight', label: 'Bodyweight' },
                                { key: 'isometric', label: 'Iso/Hold' },
                                { key: 'endurance', label: 'Cardio' },
                            ].map(opt => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                        setExerciseType(opt.key);
                                        if (opt.key === 'bodyweight') setEquipment('bodyweight');
                                        else if (opt.key === 'endurance') setEquipment('other');
                                        else if (equipment === 'bodyweight') setEquipment('barbell');
                                    }}
                                    className={`py-2 rounded-lg text-[10px] font-bold uppercase tracking-wide transition-all flex items-center justify-center ${exerciseType === opt.key
                                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                                        : 'text-slate-500 hover:text-white hover:bg-slate-800'
                                        }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Equipment Selector */}
                    <div>
                        <label className="block text-xs font-bold text-slate-500 uppercase tracking-wider mb-2">Equipment</label>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-1 bg-slate-950/50 rounded-xl p-1 border border-slate-800">
                            {EQUIPMENT_OPTIONS.map(opt => (
                                <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                        setEquipment(opt.key);
                                        setIsManual(true);
                                    }}
                                    className={`py-2 rounded-lg text-[10px] font-bold uppercase tracking-wide transition-all flex items-center justify-center ${equipment === opt.key
                                        ? 'bg-blue-600 text-white shadow-lg shadow-blue-600/20'
                                        : 'text-slate-500 hover:text-white hover:bg-slate-800'
                                        }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Fatigue Config (Mandatory) */}
                    <div ref={muscleSectionRef} className="pt-2 border-t border-slate-800/50 space-y-4">
                        <div className={`bg-slate-950/50 p-4 rounded-xl border space-y-4 relative transition-colors ${muscleError ? 'border-red-500 ring-1 ring-red-500/60' : 'border-blue-500/10'}`}>
                            {/* Body Map */}
                            <div>
                                <div className="flex items-center justify-between mb-3">
                                    <label className="text-xs text-slate-400 font-bold uppercase tracking-widest">Muscle Fatigue Profile</label>
                                    {isCommunitySubmission && !hasSelectedMuscle && (
                                        <span className="text-[10px] font-bold text-amber-400 uppercase tracking-wide">Required</span>
                                    )}
                                </div>
                                {muscleError && (
                                    <p className="text-red-400 text-xs font-bold mb-2 animate-fade-in">
                                        Please select at least one target muscle to submit to Community Exercises.
                                    </p>
                                )}
                                <MuscleMap
                                    muscles={muscles}
                                    onChange={(m) => { setMuscles(m); setIsManual(true); }}
                                />
                            </div>

                            {/* Systemic Fatigue */}
                            <div className="pt-2 border-t border-slate-800/50">
                                <div className="flex justify-between items-center text-xs mb-2">
                                    <div className="flex items-center gap-1.5">
                                        <label className="text-slate-400 font-bold uppercase tracking-widest">Systemic (CNS) Impact</label>
                                        <button
                                            onClick={() => setShowFatigueGuide(!showFatigueGuide)}
                                            className={`transition-colors ${showFatigueGuide ? 'text-blue-400' : 'text-slate-600 hover:text-slate-400'}`}
                                            title="View Examples"
                                        >
                                            <Icons.Info size={14} />
                                        </button>
                                    </div>
                                    <span className="text-blue-400 font-bold text-sm font-mono">{cnsFactor.toFixed(1)}x</span>
                                </div>

                                {showFatigueGuide && (
                                    <div className="mb-4 p-3 bg-slate-900 border border-slate-800 rounded-lg text-[10px] space-y-2 animate-slide-down">
                                        <div className="flex justify-between border-b border-slate-800 pb-1">
                                            <span className="text-blue-400 font-bold">1.0 - 1.5</span>
                                            <span className="text-slate-400">Deadlift, Max Squat</span>
                                        </div>
                                        <div className="flex justify-between border-b border-slate-800 pb-1">
                                            <span className="text-blue-400 font-bold">0.6 - 0.9</span>
                                            <span className="text-slate-400">Bench, Row, RDL, High-Bar Squat</span>
                                        </div>
                                        <div className="flex justify-between border-b border-slate-800 pb-1">
                                            <span className="text-blue-400 font-bold">0.3 - 0.5</span>
                                            <span className="text-slate-400">Dips, Pullups, Lunges</span>
                                        </div>
                                        <div className="flex justify-between border-b border-slate-800 pb-1">
                                            <span className="text-blue-400 font-bold">0.1 - 0.2</span>
                                            <span className="text-slate-400">Curls, Iso, Calves</span>
                                        </div>
                                        <p className="text-slate-500 italic pt-1">Determines Central Nervous System recovery demand.</p>
                                    </div>
                                )}

                                <input
                                    type="range"
                                    min="0.1"
                                    max="1.5"
                                    step="0.1"
                                    value={cnsFactor}
                                    onChange={(e) => { setCnsFactor(Number(e.target.value)); setIsManual(true); }}
                                    className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-blue-500 mb-6"
                                />

                                {/* Axial Slider */}
                                <div className="flex justify-between items-center text-xs mb-2">
                                    <label className="text-slate-400 font-bold uppercase tracking-widest">Axial / Spinal Load</label>
                                    <span className="text-orange-400 font-bold text-sm font-mono">{axialFactor.toFixed(1)}x</span>
                                </div>
                                <input
                                    type="range"
                                    min="0.0"
                                    max="2.0"
                                    step="0.1"
                                    value={axialFactor}
                                    onChange={(e) => { setAxialFactor(Number(e.target.value)); setIsManual(true); }}
                                    className="w-full h-1.5 bg-slate-800 rounded-lg appearance-none cursor-pointer accent-orange-500"
                                />
                                <div className="flex justify-between text-[10px] text-slate-600 mt-2">
                                    <span>None (0.0)</span>
                                    <span>Comp (0.7)</span>
                                    <span>Heavy (1.5)</span>
                                </div>
                            </div>
                            
                            {/* Barbell Increment / Machine Spec */}
                            {(exerciseType === 'strength' || exerciseType === 'bodyweight') && (
                                <div className="pt-2 border-t border-slate-800/50 mt-4">
                                    <label className="text-xs text-slate-400 block mb-2 font-bold uppercase tracking-widest">Weight Rounding Step</label>
                                    <div className="grid grid-cols-4 gap-1">
                                        {[1.0, 2.0, 2.5, 5.0].map(val => (
                                            <button
                                                key={val}
                                                onClick={() => setIncrement(val)}
                                                className={`py-2 text-[10px] font-bold rounded-lg transition-all border ${increment === val ? 'bg-blue-600/20 text-blue-400 border-blue-500/50' : 'bg-slate-900 border-slate-800 text-slate-500 hover:text-slate-300'}`}
                                            >
                                                {val.toFixed(1)}
                                            </button>
                                        ))}
                                    </div>
                                    <p className="text-[9px] text-slate-500 italic mt-1.5 text-center">Equipment plate limits (e.g., 2.5kg standard barbell).</p>
                                </div>
                            )}
                        </div>
                    </div>

                </div>

                <div className="p-4 border-t border-slate-800 bg-slate-900/50 space-y-3">
                    {/* Derived Power Score Scalar Indicator */}
                    <div className="flex items-center justify-between px-3 py-2 rounded-xl bg-blue-950/40 border border-blue-500/20 text-xs">
                        <div className="flex items-center gap-1.5 text-blue-300 font-bold">
                            <span>⚡ Power Score Factor</span>
                        </div>
                        <div className="font-mono font-black text-emerald-400">
                            {derivedScalar.toFixed(2)}x <span className="text-[10px] text-slate-400">({Math.round(derivedScalar * 100)}% of Bench)</span>
                        </div>
                    </div>

                    {/* Submit to Community Jury Checkbox / Anti-Duplicate Guards */}
                    {isCore ? (
                        <div className="flex items-center gap-2 text-xs text-blue-300 bg-blue-500/10 border border-blue-500/20 px-3 py-2 rounded-xl">
                            <Icons.Check size={14} className="text-blue-400 shrink-0" />
                            <span>Built-in core exercise (already in app database)</span>
                        </div>
                    ) : matchingCommunityCert ? (
                        <div className="flex items-center gap-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 rounded-xl">
                            <Icons.Check size={14} className="text-emerald-400 shrink-0" />
                            <span>Certified Community Exercise (3+ approvals verified)</span>
                        </div>
                    ) : isEditMode ? null : (
                        <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer select-none px-1">
                            <input
                                type="checkbox"
                                checked={shareWithCommunity}
                                onChange={(e) => setShareWithCommunity(e.target.checked)}
                                className="w-4 h-4 rounded border-slate-700 bg-slate-950 text-blue-600 focus:ring-blue-500 focus:ring-offset-slate-900"
                            />
                            <span>Submit to <strong>⚖️ Community Exercise Jury</strong> (3 peer votes unlock full leaderboard Power Score; voters earn +50–75 XP)</span>
                        </label>
                    )}

                    {isCommunitySubmission && !hasSelectedMuscle && (
                        <div className="flex items-center gap-2 text-xs text-red-300 bg-red-500/10 border border-red-500/30 px-3 py-2 rounded-xl animate-fade-in">
                            <Icons.Info size={14} className="text-red-400 shrink-0" />
                            <span>Select at least one target muscle above to submit to Community Exercises.</span>
                        </div>
                    )}

                    <button
                        onClick={handleSave}
                        className={`w-full font-bold py-3 rounded-xl uppercase tracking-wider transition-colors shadow-lg ${
                            isCommunitySubmission && !hasSelectedMuscle
                                ? 'bg-slate-700 text-slate-400 cursor-not-allowed shadow-none'
                                : 'bg-blue-600 hover:bg-blue-500 text-white shadow-blue-600/20'
                        }`}
                    >
                        {isEditMode ? 'Save Changes' : 'Add Exercise'}
                    </button>
                </div>
            </div>
        </div>
    );
}
