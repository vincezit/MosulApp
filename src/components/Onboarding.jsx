import React, { useState } from 'react';
import { Icons } from './Icons';
import { GOALS } from '../utils/constants';
import { ProgramEditor } from './ProgramEditor';
import { TimeInput } from './ui/TimeInput';
import { ProgramBrowser } from './ProgramBrowser';
import { AppModal } from './ui/AppModal';


export function OnboardingStep1({ onSave }) {
    const [name, setName] = useState('');
    const [modalConfig, setModalConfig] = useState(null);
    const [bw, setBw] = useState('');
    const [age, setAge] = useState('');
    const [sex, setSex] = useState('M');
    const [lifts, setLifts] = useState({ squat: '', bench: '', deadlift: '' });
    const [repPRs, setRepPRs] = useState({
        squat: { weight: '', reps: '' },
        bench: { weight: '', reps: '' },
        deadlift: { weight: '', reps: '' }
    });
    const [run, setRun] = useState({ fiveKTime: '', weeklyVol: '', dist: 5 });
    const [goalDist, setGoalDist] = useState(10);
    const [liftEntryMode, setLiftEntryMode] = useState('1rm'); // '1rm' | 'repps' | 'untrained'
    const [runEntryMode, setRunEntryMode] = useState('data'); // 'data' | 'untrained'
    const [cardioModality, setCardioModality] = useState('run'); // 'run' | 'cycle' | 'swim' | 'multisport'
    const [showDisclaimer, setShowDisclaimer] = useState(true);
    const [confirmedParQ, setConfirmedParQ] = useState(false);
    const [confirmedWaiver, setConfirmedWaiver] = useState(false);
    const [confirmedAge, setConfirmedAge] = useState(false);

    const calculate1RM = (w, r) => {
        if (!w || !r) return 0;
        // Brzycki Formula: Weight / (1.0278 - (0.0278 * Reps))
        return Math.round(Number(w) / (1.0278 - (0.0278 * Number(r))));
    };

    const handleSave = () => {
        if (!name.trim()) {
            setModalConfig({
                title: "NAME REQUIRED",
                description: "Please enter your lifter name or callsign to personalize your training dashboard.",
                type: "warning",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
            return;
        }

        const parsedAge = age ? Number(age) : 25;
        if (parsedAge < 16 || parsedAge > 110 || !Number.isFinite(parsedAge)) {
            setModalConfig({
                title: "AGE REQUIREMENT (16+)",
                description: "You must be at least 16 years old (or have explicit legal guardian supervision) to use StrengthOpti.",
                type: "warning",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
            return;
        }

        let liftData = null;
        if (liftEntryMode === '1rm') {
            liftData = {
                squat: Number(lifts.squat) || 20,
                bench: Number(lifts.bench) || 20,
                deadlift: Number(lifts.deadlift) || 20
            };
        } else if (liftEntryMode === 'repps') {
            liftData = {
                squat: calculate1RM(repPRs.squat.weight, repPRs.squat.reps),
                bench: calculate1RM(repPRs.bench.weight, repPRs.bench.reps),
                deadlift: calculate1RM(repPRs.deadlift.weight, repPRs.deadlift.reps)
            };
        } else {
            // "I don't know" — BW-based untrained estimates
            // Conservative starting ratios for untrained lifters
            const bwNum = Number(bw) || 75;
            liftData = {
                squat: Math.round(bwNum * 0.6 / 2.5) * 2.5,   // ~60% BW
                bench: Math.round(bwNum * 0.4 / 2.5) * 2.5,   // ~40% BW
                deadlift: Math.round(bwNum * 0.7 / 2.5) * 2.5 // ~70% BW
            };
        }

        // Riegel's Formula for 5k Normalization: T2 = T1 * (D2/D1)^1.06
        const normalized5k = Number(run.dist) === 5
            ? Number(run.fiveKTime)
            : Math.round(Number(run.fiveKTime) * Math.pow(5 / Number(run.dist), 1.06) * 10) / 10;

        const runData = runEntryMode === 'untrained' ? { fiveKTime: 30, weeklyVol: 0 } : {
            fiveKTime: normalized5k,
            weeklyVol: Number(run.weeklyVol)
        };

        // Pass cardio modality, age, and sex as part of the save (App.jsx needs to handle this)
        onSave(liftData, name, runData, Number(goalDist), Number(bw), { modality: cardioModality, age: Number(age) || 25, sex });
    };

    if (showDisclaimer) {
        const canProceed = confirmedParQ && confirmedWaiver && confirmedAge;
        return (
            <div className="min-h-[100dvh] w-full bg-black text-slate-100 flex flex-col items-center justify-center p-4 sm:p-6 animate-fade-in relative overflow-hidden">
                <div className="w-full max-w-lg relative z-10 space-y-4">
                    <div className="text-center">
                        <Icons.AlertCircle className="w-10 h-10 text-red-500 mx-auto mb-2" />
                        <h1 className="text-xl sm:text-2xl font-black text-white uppercase tracking-tighter">
                            Health Readiness (PAR-Q+) & Legal Waiver
                        </h1>
                        <p className="text-xs text-slate-400 mt-1">
                            Mandatory safety screening & assumption of risk before training
                        </p>
                    </div>

                    <div className="bg-slate-900 border border-slate-800 p-4 sm:p-5 rounded-2xl text-xs text-slate-300 leading-relaxed max-h-[52vh] overflow-y-auto space-y-4">
                        {/* Emergency Warning Banner */}
                        <div className="p-3 bg-red-950/50 border border-red-500/40 rounded-xl text-red-200">
                            <p className="font-black uppercase tracking-wider text-[11px] text-red-400 mb-1">
                                🚨 Emergency Medical Stop Notice
                            </p>
                            <p>
                                If at any point during exercise you experience chest pain, tightness, heart palpitations, faintness, dizziness, unusual shortness of breath, or sharp joint/spinal pain, <strong>STOP EXERCISING IMMEDIATELY</strong> and contact emergency medical services (e.g., 911 / 112 / 999).
                            </p>
                        </div>

                        {/* PAR-Q+ Screening */}
                        <div className="space-y-2">
                            <p className="font-bold text-white uppercase tracking-wider text-[11px] text-amber-400">
                                1. Physical Activity Readiness Questionnaire (PAR-Q+)
                            </p>
                            <p className="text-slate-400">
                                Before beginning any high-intensity strength or endurance program, review the following medical risk factors:
                            </p>
                            <ul className="list-disc pl-5 space-y-1 text-slate-300">
                                <li>Has a doctor ever said you have a heart condition, high blood pressure, or cardiovascular disease?</li>
                                <li>Do you feel pain in your chest at rest, during daily activities, or during physical exertion?</li>
                                <li>Do you lose balance due to dizziness or have you lost consciousness in the past 12 months?</li>
                                <li>Do you have a bone, joint, spinal, or soft-tissue problem (e.g., hernia, disc injury) that could be worsened by maximal weightlifting or running?</li>
                                <li>Are you currently taking prescribed medications for a chronic medical condition without physician clearance for heavy exertion?</li>
                            </ul>
                            <p className="text-amber-300/90 font-medium">
                                If you answered <strong>YES</strong> to any question above, you MUST obtain clearance from a licensed physician before using StrengthOpti.
                            </p>
                        </div>

                        {/* Algorithmic & AI Approximation Disclaimer */}
                        <div className="space-y-1.5">
                            <p className="font-bold uppercase tracking-wider text-[11px] text-blue-400">
                                2. Mathematical & Algorithmic Suggestions Disclaimer
                            </p>
                            <p>
                                StrengthOpti is a self-regulated logbook and mathematical modeling utility. All load recommendations, Moving Horizon Estimation (MHE) outputs, 1-Rep Max (e1RM) projections, RPE targets, and fatigue scores are <strong>theoretical mathematical approximations</strong>—NOT medical advice, physical therapy, or certified human coaching.
                            </p>
                            <p>
                                Algorithms cannot see your biomechanics, bar speed, spotter availability, or acute tissue fatigue. <strong>Never attempt a weight or pace that exceeds your safe technical capacity.</strong> Always use safety bars, collars, or qualified spotters.
                            </p>
                        </div>

                        {/* Assumption of Risk & Waiver of Liability */}
                        <div className="space-y-1.5">
                            <p className="font-bold uppercase tracking-wider text-[11px] text-emerald-400">
                                3. Assumption of Risk, Release & Hold Harmless Agreement
                            </p>
                            <p>
                                Maximal strength training and endurance exercise involve inherent risks of severe bodily injury, rhabdomyolysis, cardiovascular events, permanent disability, or death. By using StrengthOpti, you voluntarily assume 100% of all risks associated with your physical training.
                            </p>
                            <p>
                                To the fullest extent permitted by applicable law, you hereby release, waive, and hold harmless the developers, contributors, and distributors of StrengthOpti from any and all claims, demands, tort liability, or damages arising out of or related to your use of this software. The software is provided strictly <strong>"AS IS"</strong> without warranties of any kind.
                            </p>
                        </div>
                    </div>

                    {/* Explicit Affirmative Checkboxes */}
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-3.5 space-y-2.5 text-xs">
                        <label className="flex items-start gap-3 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={confirmedParQ}
                                onChange={e => setConfirmedParQ(e.target.checked)}
                                className="mt-0.5 w-4 h-4 accent-blue-600 rounded shrink-0"
                            />
                            <span className="text-slate-300">
                                I have reviewed the <strong>PAR-Q+ screening</strong> above and confirm I answered NO to all questions, OR I have obtained explicit medical clearance from a licensed physician.
                            </span>
                        </label>

                        <label className="flex items-start gap-3 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={confirmedWaiver}
                                onChange={e => setConfirmedWaiver(e.target.checked)}
                                className="mt-0.5 w-4 h-4 accent-blue-600 rounded shrink-0"
                            />
                            <span className="text-slate-300">
                                I understand all weight/pace suggestions are <strong>mathematical estimates</strong>, and I voluntarily assume all risks of injury and agree to the <strong>Release of Liability</strong>.
                            </span>
                        </label>

                        <label className="flex items-start gap-3 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={confirmedAge}
                                onChange={e => setConfirmedAge(e.target.checked)}
                                className="mt-0.5 w-4 h-4 accent-blue-600 rounded shrink-0"
                            />
                            <span className="text-slate-300">
                                I affirm that I am at least <strong>16 years of age</strong> (or have legal guardian consent and supervision) and agree to the Local-First Privacy Policy.
                            </span>
                        </label>
                    </div>

                    <button
                        disabled={!canProceed}
                        onClick={() => {
                            try {
                                localStorage.setItem('pwa_waiver_accepted_at', new Date().toISOString());
                            } catch (e) {}
                            setShowDisclaimer(false);
                        }}
                        className="w-full bg-blue-600 disabled:bg-slate-800 disabled:text-slate-500 text-white font-black uppercase tracking-wide py-4 rounded-xl hover:bg-blue-500 transition-all shadow-lg shadow-blue-900/20 active:scale-[0.99]"
                    >
                        {canProceed ? 'I Agree, Assume Risk & Continue' : 'Complete All 3 Confirmations Above'}
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-[100dvh] w-full bg-black text-slate-100 flex flex-col items-center justify-center p-6 animate-fade-in relative overflow-hidden">
            {/* Background Blob */}
            <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-blue-900/10 rounded-full blur-[100px] pointer-events-none" />

            <div className="w-full max-w-md relative z-10">
                <div className="mb-8 text-center mt-8 safe-area-top">
                    <div className="inline-block p-4 mb-4 rounded-full bg-slate-900/50 border border-slate-800 shadow-xl">
                        <Icons.Settings className="w-8 h-8 text-blue-500" />
                    </div>
                    <h1 className="text-3xl font-black tracking-tighter bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent mb-2">Create Profile</h1>
                    <p className="text-slate-500 font-medium">Let's calibrate your baseline physiology.</p>
                </div>

                <div className="space-y-6">
                    {/* Basic Info */}
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Name</label>
                            <input type="text" value={name} onChange={e => setName(e.target.value)} placeholder="Lifter" className="w-full bg-slate-900/80 border border-slate-800 focus:border-blue-500 rounded-xl p-4 text-white outline-none transition-all font-bold" />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Weight (kg)</label>
                            <input type="number" value={bw} onChange={e => setBw(e.target.value)} placeholder="75" className="w-full bg-slate-900/80 border border-slate-800 focus:border-blue-500 rounded-xl p-4 text-white outline-none transition-all font-mono font-bold" />
                        </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Age</label>
                            <input type="number" value={age} onChange={e => setAge(e.target.value)} placeholder="25" className="w-full bg-slate-900/80 border border-slate-800 focus:border-blue-500 rounded-xl p-4 text-white outline-none transition-all font-mono font-bold" />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Sex</label>
                            <div className="flex gap-2 h-[56px]">
                                <button
                                    onClick={() => setSex('M')}
                                    className={`flex-1 rounded-xl border font-bold text-sm transition-all ${sex === 'M' ? 'bg-blue-500/10 border-blue-500 text-blue-400' : 'bg-slate-900/80 border-slate-800 text-slate-600'}`}
                                >
                                    Male
                                </button>
                                <button
                                    onClick={() => setSex('F')}
                                    className={`flex-1 rounded-xl border font-bold text-sm transition-all ${sex === 'F' ? 'bg-pink-500/10 border-pink-500 text-pink-400' : 'bg-slate-900/80 border-slate-800 text-slate-600'}`}
                                >
                                    Female
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Strength Stats */}
                    <div className="bg-slate-900/50 rounded-2xl border border-slate-800 p-5 space-y-4">
                        <div className="flex justify-between items-center">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest"><Icons.Activity size={14} className="text-emerald-500" /> Strength Base</label>
                            <div className="flex gap-1">
                                <button
                                    onClick={() => setLiftEntryMode('1rm')}
                                    className={`text-[9px] uppercase font-bold px-2 py-1 rounded-md border transition-all ${liftEntryMode === '1rm' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'text-slate-600 border-slate-800'}`}
                                >
                                    1RM
                                </button>
                                <button
                                    onClick={() => setLiftEntryMode('repps')}
                                    className={`text-[9px] uppercase font-bold px-2 py-1 rounded-md border transition-all ${liftEntryMode === 'repps' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'text-slate-600 border-slate-800'}`}
                                >
                                    Rep PRs
                                </button>
                                <button
                                    onClick={() => setLiftEntryMode('untrained')}
                                    className={`text-[9px] uppercase font-bold px-2 py-1 rounded-md border transition-all ${liftEntryMode === 'untrained' ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20' : 'text-slate-600 border-slate-800'}`}
                                >
                                    Skip (No Data)
                                </button>
                            </div>
                        </div>

                        {liftEntryMode === '1rm' && (
                            <div className="grid grid-cols-3 gap-3">
                                <div className="space-y-1">
                                    <span className="text-[10px] text-slate-500 uppercase font-bold pl-1">Squat</span>
                                    <input type="number" placeholder="kg" value={lifts.squat} onChange={e => setLifts({ ...lifts, squat: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] text-slate-500 uppercase font-bold pl-1">Bench</span>
                                    <input type="number" placeholder="kg" value={lifts.bench} onChange={e => setLifts({ ...lifts, bench: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                </div>
                                <div className="space-y-1">
                                    <span className="text-[10px] text-slate-500 uppercase font-bold pl-1">Deadlift</span>
                                    <input type="number" placeholder="kg" value={lifts.deadlift} onChange={e => setLifts({ ...lifts, deadlift: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                </div>
                            </div>
                        )}

                        {liftEntryMode === 'repps' && (
                            <div className="space-y-3">
                                <div className="grid grid-cols-12 gap-2 items-center">
                                    <div className="col-span-3 text-[10px] text-slate-500 uppercase font-bold pl-1">Squat</div>
                                    <input type="number" placeholder="kg" value={repPRs.squat.weight} onChange={e => setRepPRs({ ...repPRs, squat: { ...repPRs.squat, weight: e.target.value } })} className="col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                    <span className="col-span-1 text-center text-slate-600 text-xs">x</span>
                                    <input type="number" placeholder="reps" value={repPRs.squat.reps} onChange={e => setRepPRs({ ...repPRs, squat: { ...repPRs.squat, reps: e.target.value } })} className="col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                </div>
                                <div className="grid grid-cols-12 gap-2 items-center">
                                    <div className="col-span-3 text-[10px] text-slate-500 uppercase font-bold pl-1">Bench</div>
                                    <input type="number" placeholder="kg" value={repPRs.bench.weight} onChange={e => setRepPRs({ ...repPRs, bench: { ...repPRs.bench, weight: e.target.value } })} className="col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                    <span className="col-span-1 text-center text-slate-600 text-xs">x</span>
                                    <input type="number" placeholder="reps" value={repPRs.bench.reps} onChange={e => setRepPRs({ ...repPRs, bench: { ...repPRs.bench, reps: e.target.value } })} className="col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                </div>
                                <div className="grid grid-cols-12 gap-2 items-center">
                                    <div className="col-span-3 text-[10px] text-slate-500 uppercase font-bold pl-1">Deadlift</div>
                                    <input type="number" placeholder="kg" value={repPRs.deadlift.weight} onChange={e => setRepPRs({ ...repPRs, deadlift: { ...repPRs.deadlift, weight: e.target.value } })} className="col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                    <span className="col-span-1 text-center text-slate-600 text-xs">x</span>
                                    <input type="number" placeholder="reps" value={repPRs.deadlift.reps} onChange={e => setRepPRs({ ...repPRs, deadlift: { ...repPRs.deadlift, reps: e.target.value } })} className="col-span-4 bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-emerald-500 outline-none" />
                                </div>
                            </div>
                        )}

                        {liftEntryMode === 'untrained' && (
                            <div className="p-4 bg-emerald-500/5 rounded-xl border border-emerald-500/10 text-xs text-emerald-400/80 text-center font-medium">
                                We'll estimate your starting strength from your bodyweight ({bw || 75}kg) and build from there.
                            </div>
                        )}
                    </div>

                    {/* Endurance Stats */}
                    <div className="bg-slate-900/50 rounded-2xl border border-slate-800 p-5 space-y-4">
                        <div className="flex justify-between items-center">
                            <label className="flex items-center gap-2 text-xs font-bold text-slate-400 uppercase tracking-widest"><Icons.Run size={14} className="text-sky-500" /> Endurance Base</label>
                            <div className="flex gap-1">
                                <button
                                    onClick={() => setRunEntryMode('data')}
                                    className={`text-[9px] uppercase font-bold px-2 py-1 rounded-md border transition-all ${runEntryMode === 'data' ? 'bg-sky-500/10 text-sky-400 border-sky-500/20' : 'text-slate-600 border-slate-800'}`}
                                >
                                    I Have Data
                                </button>
                                <button
                                    onClick={() => setRunEntryMode('untrained')}
                                    className={`text-[9px] uppercase font-bold px-2 py-1 rounded-md border transition-all ${runEntryMode === 'untrained' ? 'bg-sky-500/10 text-sky-400 border-sky-500/20' : 'text-slate-600 border-slate-800'}`}
                                >
                                    Skip (No Data)
                                </button>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest mb-2 block">Main Modality</label>
                                <div className="grid grid-cols-4 gap-2">
                                    {[
                                        { id: 'run', label: 'Run', icon: <Icons.Run size={12} /> },
                                        { id: 'cycle', label: 'Bike', icon: <Icons.Activity size={12} /> },
                                        { id: 'swim', label: 'Swim', icon: <Icons.Cloud size={12} /> },
                                        { id: 'multisport', label: 'Mixed', icon: <Icons.Refresh size={12} /> }
                                    ].map(m => (
                                        <button
                                            key={m.id}
                                            onClick={() => setCardioModality(m.id)}
                                            className={`py-2 rounded-lg border text-[10px] font-bold uppercase transition-all flex flex-col items-center gap-1 ${cardioModality === m.id ? 'bg-sky-500/10 border-sky-500 text-sky-400' : 'bg-slate-950 border-slate-800 text-slate-600'}`}
                                        >
                                            {m.icon}
                                            {m.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {runEntryMode === 'data' ? (
                                <div className="space-y-4">
                                    <div className="grid grid-cols-2 gap-4">
                                        <div className="space-y-1">
                                            <span className="text-[10px] text-slate-500 uppercase font-bold pl-1">Distance (km)</span>
                                            <input type="number" step="0.1" value={run.dist} onChange={e => setRun({ ...run, dist: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-sky-500 outline-none" />
                                        </div>
                                        <div className="space-y-1">
                                            <span className="text-[10px] text-slate-500 uppercase font-bold pl-1">Wkly Vol (km)</span>
                                            <input type="number" placeholder="-" value={run.weeklyVol} onChange={e => setRun({ ...run, weeklyVol: e.target.value })} className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm focus:border-sky-500 outline-none" />
                                        </div>
                                    </div>
                                    <div className="space-y-1">
                                        <span className="text-[10px] text-slate-500 uppercase font-bold pl-1">Time (mm:ss)</span>
                                        <TimeInput
                                            value={run.fiveKTime}
                                            onChange={(val) => setRun({ ...run, fiveKTime: val })}
                                            className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-center font-mono text-sm text-white focus:border-sky-500 outline-none"
                                        />
                                        {Number(run.dist) !== 5 && Number(run.dist) > 0 && Number(run.fiveKTime) > 0 && (
                                            <div className="text-[9px] text-slate-500 text-center font-bold uppercase tracking-wider mt-1 italic">
                                                Normalized to 5k: {Math.round(Number(run.fiveKTime) * Math.pow(5 / Number(run.dist), 1.06) * 10) / 10}m
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ) : (
                                <div className="p-4 bg-sky-500/5 rounded-xl border border-sky-500/10 text-xs text-sky-400/80 text-center font-medium">
                                    We will assume a novice aerobic base (~30m 5k) and build slowly.
                                </div>
                            )}

                            {/* Goal */}
                            <div className="pt-4 border-t border-slate-800 mt-4">
                                <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1 mb-2 block">Primary Race Goal</label>
                                <div className="relative">
                                    <input type="number" value={goalDist} onChange={e => setGoalDist(e.target.value)} className="w-full bg-slate-950 border border-slate-800 focus:border-sky-500 rounded-xl p-3 text-white outline-none transition-all font-mono font-bold text-lg pl-4" />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-500 font-bold text-sm">km</span>
                                </div>
                                {goalDist < 21 && Number(run.weeklyVol) < Number(goalDist) * 2 && <div className="mt-2 flex gap-2 text-[10px] text-orange-400 items-center justify-center font-medium opacity-80 animate-pulse"><Icons.Info size={12} /> Low volume detected. Recommended "Build" phase.</div>}
                            </div>
                        </div>
                    </div>

                    <button onClick={handleSave} className="w-full bg-white text-black font-black uppercase tracking-wide py-4 rounded-xl hover:bg-slate-200 transition-colors shadow-lg shadow-white/5 active:scale-[0.99] mt-4">
                        Next Step <Icons.Forward className="inline ml-1" size={16} />
                    </button>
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

export function OnboardingStep2({ onSave, onManual, onProgramSelect, user1RM, onBack }) {
    const [mode, setMode] = useState('menu'); // 'menu' | 'priorities'
    const [priorities, setPriorities] = useState([GOALS.STRENGTH, GOALS.ENDURANCE, GOALS.HYPERTROPHY]);
    const [showBrowser, setShowBrowser] = useState(false);

    const moveItem = (index, direction) => {
        const newPriorities = [...priorities];
        const targetIndex = index + direction;
        if (targetIndex < 0 || targetIndex >= newPriorities.length) return;
        [newPriorities[index], newPriorities[targetIndex]] = [newPriorities[targetIndex], newPriorities[index]];
        setPriorities(newPriorities);
    };

    const removeItem = (index) => {
        if (priorities.length <= 1) return;
        const newPriorities = priorities.filter((_, i) => i !== index);
        setPriorities(newPriorities);
    };

    const addItem = (goal) => {
        if (priorities.includes(goal)) return;
        setPriorities([...priorities, goal]);
    };

    const availableGoals = Object.values(GOALS).filter(g => !priorities.includes(g));

    if (mode === 'priorities') {
        return (
            <div className="min-h-[100dvh] w-full bg-black text-slate-100 flex flex-col items-center justify-center p-6 animate-fade-in relative overflow-hidden">
                <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-blue-900/10 rounded-full blur-[100px] pointer-events-none" />
                <div className="w-full max-w-md relative z-10">
                    <button onClick={() => setMode('menu')} className="mb-6 flex items-center gap-2 text-slate-500 hover:text-white transition-colors text-xs font-bold uppercase tracking-widest"><Icons.Back size={14} /> Back</button>
                    <div className="mb-8 text-center">
                        <h1 className="text-3xl font-black tracking-tighter text-white mb-2">Refine Priorities</h1>
                        <p className="text-slate-500 font-medium text-sm">Drag to rank your focus areas for our algorithm.</p>
                    </div>

                    <div className="bg-slate-900/50 border border-slate-800 rounded-2xl p-2 space-y-2 mb-6">
                        {priorities.map((goal, index) => (
                            <div key={goal} className="group flex items-center gap-3 bg-slate-950 p-4 rounded-xl border border-slate-800/50 hover:border-slate-700 transition-all shadow-sm">
                                <div className="font-mono font-bold text-slate-600 w-6 text-center text-sm">0{index + 1}</div>
                                <div className="flex-1 font-bold text-white tracking-tight">{goal}</div>
                                <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                                    <div className="flex flex-col gap-1 mr-2">
                                        <button onClick={() => moveItem(index, -1)} disabled={index === 0} className="w-6 h-6 flex items-center justify-center hover:bg-slate-800 rounded disabled:opacity-20 text-slate-400"><Icons.Up size={14} /></button>
                                        <button onClick={() => moveItem(index, 1)} disabled={index === priorities.length - 1} className="w-6 h-6 flex items-center justify-center hover:bg-slate-800 rounded disabled:opacity-20 text-slate-400"><Icons.Down size={14} /></button>
                                    </div>
                                    <button onClick={() => removeItem(index)} className="w-8 h-8 flex items-center justify-center text-slate-600 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"><Icons.X size={16} /></button>
                                </div>
                            </div>
                        ))}
                    </div>

                    {availableGoals.length > 0 && (
                        <div className="mb-8 flex justify-center gap-2 flex-wrap">
                            {availableGoals.map(g => (
                                <button key={g} onClick={() => addItem(g)} className="px-4 py-2 bg-slate-900 border border-slate-800 rounded-full text-xs font-bold text-slate-400 hover:text-white hover:border-slate-600 transition-all flex items-center gap-2">
                                    <Icons.Plus size={12} /> {g}
                                </button>
                            ))}
                        </div>
                    )}

                    <button onClick={() => onSave(priorities)} className="w-full bg-blue-600 text-white font-black uppercase tracking-wide py-4 rounded-xl hover:bg-blue-500 transition-all shadow-lg shadow-blue-900/20 active:scale-[0.99] flex items-center justify-center gap-2">
                        Create My Program <Icons.Activity size={18} />
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="min-h-[100dvh] w-full bg-black text-slate-100 flex flex-col items-center justify-center p-6 animate-fade-in relative overflow-hidden">
            {/* Background Blob */}
            <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-indigo-900/10 rounded-full blur-[100px] pointer-events-none" />

            <div className="w-full max-w-md relative z-10">
                <div className="mb-6 flex justify-start">
                    <button
                        onClick={onBack}
                        className="text-slate-500 hover:text-white transition-colors flex items-center gap-1 text-xs font-bold uppercase tracking-widest pl-1"
                    >
                        <Icons.Back size={14} /> Back
                    </button>
                </div>
                <div className="mb-8 text-center">
                    <h1 className="text-3xl font-black tracking-tighter text-white mb-2">Choose Your Path</h1>
                    <p className="text-slate-500 font-medium text-sm">How would you like to start your journey?</p>
                </div>

                <div className="space-y-4">
                    {/* OPTION 1: GENERATE */}
                    <button onClick={() => setMode('priorities')} className="w-full text-left bg-gradient-to-br from-blue-600 to-blue-800 p-6 rounded-2xl border border-blue-500/30 hover:border-blue-400 transition-all shadow-lg shadow-blue-900/20 group relative overflow-hidden">
                        <div className="relative z-10">
                            <h3 className="text-xl font-black italic uppercase italic mb-1 flex items-center gap-2">Generate Custom <Icons.Activity size={20} /></h3>
                            <p className="text-blue-100 text-sm font-medium leading-relaxed opacity-90">Our algorithm builds a tailored periodization plan based on your priorities and profile.</p>
                        </div>
                        <div className="absolute right-0 bottom-0 opacity-10 group-hover:opacity-20 transition-opacity transform translate-x-4 translate-y-4">
                            <Icons.Activity size={120} />
                        </div>
                    </button>

                    {/* OPTION 2: TEMPLATE */}
                    <button onClick={() => setShowBrowser(true)} className="w-full text-left bg-slate-900 p-6 rounded-2xl border border-slate-800 hover:border-indigo-500 transition-all shadow-lg group relative overflow-hidden">
                        <div className="relative z-10">
                            <h3 className="text-xl font-black italic uppercase italic text-white mb-1 flex items-center gap-2">Select Template <Icons.Search size={20} className="text-indigo-500" /></h3>
                            <p className="text-slate-400 text-sm font-medium leading-relaxed">Choose from our library of proven programs (5x5, Sheiko, C25K, etc).</p>
                        </div>
                        <div className="absolute right-0 bottom-0 text-indigo-500 opacity-5 group-hover:opacity-10 transition-opacity transform translate-x-4 translate-y-4">
                            <Icons.Search size={120} />
                        </div>
                    </button>

                    {/* OPTION 3: MANUAL */}
                    <button onClick={onManual} className="w-full text-left bg-slate-900 p-6 rounded-2xl border border-slate-800 hover:border-emerald-500 transition-all shadow-lg group relative overflow-hidden">
                        <div className="relative z-10">
                            <h3 className="text-xl font-black italic uppercase italic text-white mb-1 flex items-center gap-2">Build Manually <Icons.Edit size={20} className="text-emerald-500" /></h3>
                            <p className="text-slate-400 text-sm font-medium leading-relaxed">Start with a blank canvas and build your own schedule day by day.</p>
                        </div>
                        <div className="absolute right-0 bottom-0 text-emerald-500 opacity-5 group-hover:opacity-10 transition-opacity transform translate-x-4 translate-y-4">
                            <Icons.Edit size={120} />
                        </div>
                    </button>
                </div>
            </div>

            {showBrowser && <ProgramBrowser onSelect={onProgramSelect} onCancel={() => setShowBrowser(false)} user1RM={user1RM} />}
        </div>
    );
}

export function OnboardingStep3({ program, setProgram, onFinish, draft, setDraft, onMoveDay, onRenameDay, onAddExerciseToLibrary, exerciseLibrary }) {
    return (
        <div className="min-h-[100dvh] w-full bg-black text-slate-100 p-4 animate-fade-in relative overflow-hidden">
            {/* Background Blob */}
            <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-emerald-900/10 rounded-full blur-[120px] pointer-events-none" />

            <div className="max-w-md mx-auto relative z-10 pt-6">
                <div className="text-center mb-6">
                    <h1 className="text-3xl font-black tracking-tighter text-white mb-2">Review Program</h1>
                    <p className="text-slate-500 font-medium text-sm">Your custom plan is ready. Tap days to edit.</p>
                </div>

                <ProgramEditor
                    program={program}
                    setProgram={setProgram}
                    draft={draft}
                    setDraft={setDraft}
                    onMoveDay={onMoveDay}
                    onRenameDay={onRenameDay}
                    onAddExerciseToLibrary={onAddExerciseToLibrary}
                    exerciseLibrary={exerciseLibrary}
                />

                <div className="pb-8 pt-4">
                    <button onClick={onFinish} className="w-full bg-emerald-500 text-black font-black uppercase tracking-wide py-4 rounded-xl hover:bg-emerald-400 transition-all shadow-lg shadow-emerald-500/20 active:scale-[0.99] flex items-center justify-center gap-2">
                        Start Training <Icons.Check size={20} className="stroke-[3]" />
                    </button>
                    <p className="text-center text-[10px] text-slate-600 font-bold uppercase tracking-widest mt-4">You can adjust this later in settings</p>
                </div>
            </div>
        </div>
    );
}
