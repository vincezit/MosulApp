import { IS_DEMO_MODE } from '../utils/demoSandbox.js';
import React, { useState } from 'react';
import { Icons } from './Icons';
import { OutlierScanner } from './OutlierScanner';
import { StorageRecoveryModal } from './StorageRecoveryModal';
import { LEAGUE_TIERS, getCurrentLeagueTier, setCurrentLeagueTier } from '../utils/leagueSystem';
import { AppModal } from './ui/AppModal';

import { TimeInput } from './ui/TimeInput';
import { REST_PRESETS } from '../utils/fatigue/biologicalBudgets';
import { AICoachSection } from './AICoachSection';

export function SettingsView({ logs, historicalLogs = [], program = {}, deleteLog, handleExport, handleImport, onReset, onResetProgram, onRecalibrate, onApplyOutlierFixes, onErase1eRMHistory, currentGoal, currentUltra, currentPeak, currentPeakType, onUpdateGoal, user1RM, userRunProfile, currentUserName, onUpdateProfile, fatigueEnabled, setFatigueEnabled, weightSuggestionsEnabled, setWeightSuggestionsEnabled, preferredRestSec = null, setPreferredRestSec = null, disableDailyCheckin, onToggleDailyCheckin, hasSocialConsent, membershipStatus, onGrantSocialConsent, onDeclineSocialConsent, deleting, deletionPending, mheStates = {}, fatigueParams = {}, fatiguePools = null, systemicFatigue = null, dailyReadiness = null, kBase = 36, userBodyweight = 75, userAge = 25, userSex = 'M', expLevel = 'int', onApplyImportedProgram, onSaveProgramTemplate }) {
    const [modalConfig, setModalConfig] = useState(null);
    const [showOutlierScanner, setShowOutlierScanner] = useState(false);
    const [showPrivacyModal, setShowPrivacyModal] = useState(false);
    const [showStorageRecovery, setShowStorageRecovery] = useState(false);
    const [showPasteModal, setShowPasteModal] = useState(false);
    const [showAccountTransfer, setShowAccountTransfer] = useState(false);
    const [passphrase, setPassphrase] = useState('');
    const [confirmation, setConfirmation] = useState('');
    const closeAccountTransfer = () => {
        setShowAccountTransfer(false);
        setPassphrase('');
        setConfirmation('');
    };
    const [pastedJson, setPastedJson] = useState('');
    const [tempGoal, setTempGoal] = useState(currentGoal || 10);
    const [tempUltra, setTempUltra] = useState(currentUltra || false);
    const [tempPeak, setTempPeak] = useState(currentPeak || '');
    const [tempPeakType, setTempPeakType] = useState(currentGoal > 20 ? 'run' : 'strength'); // Default guess

    // Profile State
    const [name, setName] = useState(currentUserName || '');
    const [lifts, setLifts] = useState(user1RM || { squat: 0, bench: 0, deadlift: 0 });
    const [run, setRun] = useState(userRunProfile || { fiveKTime: 30, weeklyVol: 0 });
    const [leagueTier, setLeagueTier] = useState(getCurrentLeagueTier());
    const [nameSaved, setNameSaved] = useState(false);
    const [isSavingName, setIsSavingName] = useState(false);
    const [statsSaved, setStatsSaved] = useState(false);

    const handleSaveName = async () => {
        const trimmed = (name || '').trim();
        if (!trimmed) return;
        setIsSavingName(true);
        try {
            await onUpdateProfile(null, null, trimmed);
            setNameSaved(true);
            setTimeout(() => setNameSaved(false), 2500);
        } catch (err) {
            console.error("Failed to save name:", err);
        } finally {
            setIsSavingName(false);
        }
    };

    const handleSaveStats = () => {
        onUpdateProfile(lifts, run, null);
        setStatsSaved(true);
        setTimeout(() => setStatsSaved(false), 2000);
    };

    return (
        <>
            <div className="space-y-12 animate-fade-in pb-20">
                <header className="mb-8 border-b border-slate-800 pb-4">
                    <p className="text-xs font-bold uppercase tracking-widest text-slate-500 mb-1">CONFIGURATION</p>
                    <h2 className="text-3xl font-black text-white tracking-tighter">SETTINGS & PROFILE</h2>
                </header>

                <div className="bg-black border border-slate-800 p-6">
                    <div className="flex items-center gap-2 mb-6">
                        <div className="h-1 w-1 bg-blue-500"></div>
                        <h2 className="text-lg font-black text-white uppercase tracking-tight">User Profile</h2>
                    </div>

                    {/* Independent Display Name Section */}
                    <div className="mb-6">
                        <label className="text-[10px] font-bold text-slate-500 mb-2 block uppercase tracking-wider">Display Name / Lifter Handle</label>
                        <div className="flex items-center gap-2.5">
                            <input
                                type="text"
                                value={name}
                                onChange={e => setName(e.target.value)}
                                className="flex-1 min-w-0 bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white text-base sm:text-lg font-bold focus:outline-none transition-colors placeholder-slate-700"
                                placeholder="Lifter"
                                maxLength={30}
                            />
                            <button
                                onClick={handleSaveName}
                                disabled={isSavingName}
                                className={`px-4 sm:px-6 py-3 text-xs font-black uppercase tracking-wider transition-all shrink-0 whitespace-nowrap ${
                                    nameSaved 
                                        ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20' 
                                        : 'bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white active:scale-95'
                                }`}
                            >
                                {isSavingName ? 'Saving...' : (nameSaved ? '✓ Saved!' : 'Save Name')}
                            </button>
                        </div>
                    </div>

                    {/* Independent Baseline Stats Section */}
                    <div className="pt-6 border-t border-slate-800/80">
                        <div className="flex items-center gap-2 mb-4">
                            <div className="h-1 w-1 bg-amber-500"></div>
                            <h3 className="text-xs font-bold text-slate-400 uppercase tracking-wider">Baseline Stats (Lifts & Conditioning)</h3>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-6">
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 mb-3 block uppercase tracking-wider">Squat (kg)</label>
                                <input
                                    type="number"
                                    value={lifts.squat || ''}
                                    onChange={e => setLifts({ ...lifts, squat: Number(e.target.value) })}
                                    className="w-full bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white text-xl font-mono focus:outline-none transition-colors placeholder-slate-700"
                                    placeholder="0"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 mb-3 block uppercase tracking-wider">Bench (kg)</label>
                                <input
                                    type="number"
                                    value={lifts.bench || ''}
                                    onChange={e => setLifts({ ...lifts, bench: Number(e.target.value) })}
                                    className="w-full bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white text-xl font-mono focus:outline-none transition-colors placeholder-slate-700"
                                    placeholder="0"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 mb-3 block uppercase tracking-wider">Deadlift (kg)</label>
                                <input
                                    type="number"
                                    value={lifts.deadlift || ''}
                                    onChange={e => setLifts({ ...lifts, deadlift: Number(e.target.value) })}
                                    className="w-full bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white text-xl font-mono focus:outline-none transition-colors placeholder-slate-700"
                                    placeholder="0"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-2 gap-6 mb-6">
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 mb-3 block uppercase tracking-wider">5k Time (MM:SS)</label>
                                <TimeInput
                                    value={run.fiveKTime}
                                    onChange={(val) => setRun({ ...run, fiveKTime: val })}
                                    className="w-full bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white text-xl font-mono focus:outline-none transition-colors placeholder-slate-700"
                                />
                            </div>
                            <div>
                                <label className="text-[10px] font-bold text-slate-500 mb-3 block uppercase tracking-wider">Weekly Vol (km)</label>
                                <input
                                    type="number"
                                    value={run.weeklyVol}
                                    onChange={e => setRun({ ...run, weeklyVol: Number(e.target.value) })}
                                    className="w-full bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white text-xl font-mono focus:outline-none transition-colors placeholder-slate-700"
                                />
                            </div>
                        </div>
                        <button
                            onClick={handleSaveStats}
                            className={`w-full py-4 text-xs font-black uppercase tracking-widest transition-all mb-2 ${
                                statsSaved 
                                    ? 'bg-emerald-500 text-black shadow-lg shadow-emerald-500/20' 
                                    : 'bg-white hover:bg-slate-200 text-black active:scale-95'
                            }`}
                        >
                            {statsSaved ? '✓ Baseline Stats Saved!' : 'Save Baseline Stats'}
                        </button>
                    </div>
                </div>

                {/* Competitive League (Earned Division - Read Only) */}
                <div className="bg-black border border-slate-800 p-6">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <div className="h-1 w-1 bg-amber-500"></div>
                            <h2 className="text-lg font-black text-white uppercase tracking-tight">Competitive League</h2>
                        </div>
                        <span className="text-xs font-black uppercase tracking-wider text-amber-400 bg-amber-500/10 border border-amber-500/30 px-3 py-1 rounded-xl">
                            🏆 {leagueTier} Division
                        </span>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed mb-4">
                        Gym Nemesis league divisions are strictly earned through your rolling monthly Power Score. Division standings automatically settle on the 1st of every month:
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                        <div className="p-3 bg-slate-950 border border-emerald-500/20 rounded-xl flex items-center gap-2.5">
                            <span className="text-base shrink-0">⬆️</span>
                            <div>
                                <span className="font-bold text-emerald-400">Promotion Zone (Top 40%)</span>
                                <p className="text-[10px] text-slate-500 mt-0.5">Advance to higher league at month end</p>
                            </div>
                        </div>
                        <div className="p-3 bg-slate-950 border border-rose-500/20 rounded-xl flex items-center gap-2.5">
                            <span className="text-base shrink-0">⬇️</span>
                            <div>
                                <span className="font-bold text-rose-400">Demotion Danger (Bottom 25%)</span>
                                <p className="text-[10px] text-slate-500 mt-0.5">Move down to lower league if in danger</p>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Community & Social Arena Settings */}
                <div className="bg-black border border-slate-800 p-6">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-2">
                            <div className="h-1 w-1 bg-blue-500"></div>
                            <h2 className="text-lg font-black text-white uppercase tracking-tight">Community & Social Arena</h2>
                        </div>
                        <span className={`text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-lg border ${
                            hasSocialConsent && membershipStatus === 'approved'
                                ? 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30' 
                                : 'text-slate-400 bg-slate-800 border-slate-700'
                        }`}>
                            {deleting ? 'Deleting…' : deletionPending ? 'Deletion pending' : hasSocialConsent ? (membershipStatus === 'approved' ? 'Active' : membershipStatus) : 'Disabled'}
                        </span>
                    </div>

                    <p className="text-xs text-slate-400 leading-relaxed mb-4">
                        Requesting access sends your public ID for manual approval. Once approved, Community sync shares your public ID, level, scores and rank. Friends can see your name, avatar, physique, lift estimates and relative strength, which can reveal approximate bodyweight. Friend requests show your name. Gym visibility makes your name searchable and shows your gym to other visible members of that gym.
                    </p>
                    {deletionPending && (
                        <div role="status" className="mb-4 text-xs text-amber-300">
                            Sharing is off. Keep the app installed until account deletion finishes.
                            <button type="button" disabled={deleting} onClick={onDeclineSocialConsent} className="ml-2 underline">
                                {deleting ? 'Retrying…' : 'Retry account deletion'}
                            </button>
                        </div>
                    )}

                    <div className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800 rounded-xl">
                        <div className="pr-4">
                            <div className="text-sm font-bold text-white">Community Features & Cloud Sync</div>
                            <div className="text-[11px] text-slate-400 mt-0.5">
                                {hasSocialConsent ? 'Disable to withdraw and delete your cloud account' : 'Enable to request community access'}
                            </div>
                        </div>
                        <button
                            type="button"
                            disabled={deleting || deletionPending}
                            onClick={() => {
                                if (hasSocialConsent) {
                                    setModalConfig({
                                        title: "OPT OUT OF COMMUNITY",
                                        description: "Stop sharing and request permanent deletion of your cloud account? Local workouts stay on this device. If deletion fails, retry here when online.",
                                        type: "warning",
                                        confirmText: "OPT OUT",
                                        cancelText: "CANCEL",
                                        onConfirm: () => {
                                            setModalConfig(null);
                                            onDeclineSocialConsent?.();
                                        }
                                    });
                                } else {
                                    onGrantSocialConsent?.();
                                }
                            }}
                            className={`relative w-12 h-6 rounded-full transition-colors shrink-0 ${hasSocialConsent ? 'bg-blue-600' : 'bg-slate-700'}`}
                            title={hasSocialConsent ? "Click to opt out of Community games" : "Click to opt in to Community games"}
                        >
                            <div className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${hasSocialConsent ? 'translate-x-6' : 'translate-x-0'}`} />
                        </button>
                    </div>
                </div>

                <div className="bg-black border border-slate-800 p-6">
                    <div className="flex items-center gap-2 mb-6">
                        <div className="h-1 w-1 bg-emerald-500"></div>
                        <h2 className="text-lg font-black text-white uppercase tracking-tight">Training Intelligence</h2>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800/50 rounded-lg">
                            <div>
                                <div className="text-sm font-bold text-white">Weight Suggestions</div>
                                <div className="text-[10px] text-slate-500 mt-0.5">Show recommended weights based on your 1RM and progression model</div>
                            </div>
                            <button
                                onClick={() => setWeightSuggestionsEnabled(!weightSuggestionsEnabled)}
                                className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${weightSuggestionsEnabled ? 'bg-emerald-600' : 'bg-slate-700'}`}
                            >
                                <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${weightSuggestionsEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                            </button>
                        </div>

                        <div className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800/50 rounded-lg">
                            <div>
                                <div className="text-sm font-bold text-white">Fatigue Adjustments</div>
                                <div className="text-[10px] text-slate-500 mt-0.5">Adjust suggestions based on accumulated session and systemic fatigue</div>
                            </div>
                            <button
                                onClick={() => setFatigueEnabled(!fatigueEnabled)}
                                className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${fatigueEnabled ? 'bg-emerald-600' : 'bg-slate-700'}`}
                            >
                                <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${fatigueEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                            </button>
                        </div>

                        <div className="flex items-center justify-between p-4 bg-slate-950 border border-slate-800/50 rounded-lg">
                            <div>
                                <div className="text-sm font-bold text-white">Daily Recovery Check-In</div>
                                <div className="text-[10px] text-slate-500 mt-0.5">Prompt sleep and life stress recovery assessment on startup</div>
                            </div>
                            <button
                                onClick={onToggleDailyCheckin}
                                className={`relative w-11 h-6 rounded-full transition-colors duration-200 ${!disableDailyCheckin ? 'bg-emerald-600' : 'bg-slate-700'}`}
                            >
                                <span className={`absolute top-0.5 left-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform duration-200 ${!disableDailyCheckin ? 'translate-x-5' : 'translate-x-0'}`} />
                            </button>
                        </div>

                        {setPreferredRestSec && (
                            <div className="flex flex-col gap-3 p-4 bg-slate-950 border border-slate-800/50 rounded-lg">
                                <div>
                                    <div className="text-sm font-bold text-white">Default Rest Interval Target</div>
                                    <div className="text-[10px] text-slate-500 mt-0.5 leading-relaxed">
                                        Auto adapts to set effort & compound/isolation type. Choosing a fixed cap (e.g. 1:30) tunes subsequent weight/rep targets & recovery timer to that rest window (warm-ups & drop/myo sets keep their own targets).
                                    </div>
                                </div>
                                <div className="flex flex-wrap gap-1.5">
                                    {REST_PRESETS.map((preset) => {
                                        const isActive = (preferredRestSec ?? null) === preset.value;
                                        return (
                                            <button
                                                key={preset.label}
                                                type="button"
                                                onClick={() => setPreferredRestSec(preset.value)}
                                                className={`px-2.5 py-1.5 rounded text-xs font-mono font-bold border transition-colors cursor-pointer ${
                                                    isActive
                                                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white hover:border-slate-600'
                                                }`}
                                            >
                                                {preset.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                <AICoachSection
                    logs={logs}
                    historicalLogs={historicalLogs}
                    program={program}
                    user1RM={user1RM}
                    mheStates={mheStates}
                    userRunProfile={userRunProfile}
                    userBodyweight={userBodyweight}
                    userAge={userAge}
                    userSex={userSex}
                    expLevel={expLevel}
                    goalDist={currentGoal}
                    peakDate={currentPeak}
                    peakType={currentPeakType}
                    preferredRestSec={preferredRestSec}
                    fatiguePools={fatiguePools}
                    systemicFatigue={systemicFatigue}
                    dailyReadiness={dailyReadiness}
                    onApplyImportedProgram={onApplyImportedProgram}
                    onSaveProgramTemplate={onSaveProgramTemplate}
                />

                <div className="bg-black border border-slate-800 p-6 relative overflow-hidden">
                    <div className="absolute top-0 right-0 p-2 bg-slate-900 border-l border-b border-slate-800">
                        <Icons.Activity className="text-slate-600" size={16} />
                    </div>
                    <h2 className="text-lg font-black text-white uppercase tracking-tight mb-6">Program parameters</h2>

                    <div className="mb-6">
                        <label className="block text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-wider">Goal Distance (km)</label>
                        <input
                            type="number"
                            value={tempGoal}
                            onChange={(e) => setTempGoal(e.target.value)}
                            className="w-full bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white font-mono text-xl focus:outline-none"
                        />
                    </div>
                    {parseFloat(tempGoal) > 30 && (
                        <div className="flex items-center mb-6 gap-3 p-3 bg-blue-900/10 border border-blue-900/30">
                            <input type="checkbox" checked={tempUltra} onChange={(e) => setTempUltra(e.target.checked)} className="w-4 h-4 rounded-none border-blue-800 bg-black text-blue-600 focus:ring-0" />
                            <span className="text-xs font-bold text-blue-400 uppercase tracking-wide">Enable Ultra Mode (Override 32km Cap)</span>
                        </div>
                    )}
                    <div className="mb-8">
                        <label className="block text-[10px] font-bold text-slate-500 mb-2 uppercase tracking-wider">Peak Date (Optional)</label>
                        <div className="flex gap-4">
                            <input
                                type="date"
                                value={tempPeak}
                                onChange={(e) => setTempPeak(e.target.value)}
                                className="flex-[2] bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white font-mono text-sm focus:outline-none"
                            />
                            <select
                                value={tempPeakType}
                                onChange={(e) => setTempPeakType(e.target.value)}
                                className="flex-1 bg-slate-900 border-b-2 border-slate-800 focus:border-blue-500 p-3 text-white text-xs font-bold uppercase focus:outline-none"
                            >
                                <option value="strength">Strength Meet</option>
                                <option value="run">Race / Event</option>
                            </select>
                        </div>
                    </div>
                    <button onClick={() => onUpdateGoal({ goalDist: parseFloat(tempGoal), allowUltra: tempUltra, peakDate: tempPeak, peakType: tempPeakType })} className="w-full py-4 border border-blue-600 text-blue-500 hover:bg-blue-600 hover:text-white text-xs font-black uppercase tracking-widest transition-all">
                        Regenerate Program
                    </button>
                </div>

                <div className="border border-dashed border-slate-800 p-6 opactiy-80 hover:opacity-100 transition-opacity">
                    <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest mb-6">Data Management</h2>
                    <div className="grid grid-cols-2 gap-4">
                        <button onClick={() => handleExport()} className="py-3 bg-slate-900 hover:bg-slate-800 active:bg-slate-700 text-slate-300 text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center">
                            <Icons.Download className="inline mr-2 mb-0.5" size={14} /> Export JSON
                        </button>
                        <label className="relative w-full py-3 bg-slate-900 hover:bg-slate-800 active:bg-slate-700 text-slate-300 text-xs font-bold uppercase tracking-wider transition-colors text-center cursor-pointer flex items-center justify-center gap-2 select-none">
                            <Icons.Upload size={14} /> <span>Import File</span>
                            <input 
                                type="file" 
                                accept=".json,application/json,text/plain,text/json,application/octet-stream,*/*" 
                                onChange={handleImport} 
                                className="hidden" 
                            />
                        </label>
                    </div>
                    <button
                        onClick={() => setShowAccountTransfer(true)}
                        className="w-full mt-3 py-3 bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold uppercase tracking-wider"
                    >
                        Encrypted Account Transfer
                    </button>
                    <p className="mt-3 text-xs leading-relaxed text-slate-400">
                        Export JSON saves training data only. Protect older full backups like passwords because they may contain account credentials.
                    </p>
                    <button
                        onClick={() => setShowPasteModal(true)}
                        className="w-full mt-3 py-2.5 border border-slate-800 hover:border-slate-700 bg-slate-900/60 hover:bg-slate-900 active:bg-slate-800 text-slate-400 hover:text-slate-200 text-[10px] font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2"
                    >
                        <Icons.FileText size={12} /> Or Paste Backup JSON Directly
                    </button>
                    <button onClick={onResetProgram} className="w-full mt-4 py-3 border border-yellow-900/30 text-yellow-600 hover:bg-yellow-900/10 hover:text-yellow-500 text-xs font-bold uppercase tracking-wider transition-colors mb-2">
                        Start New Program (Keep Logs)
                    </button>


                    <button 
                        onClick={() => setShowStorageRecovery(true)} 
                        className="w-full py-3 mb-2 border border-cyan-900/50 bg-cyan-950/20 text-cyan-400 hover:bg-cyan-900/30 hover:text-cyan-300 text-xs font-bold uppercase tracking-wider transition-colors flex items-center justify-center gap-2 shadow-sm"
                    >
                        <Icons.Database size={14} /> Storage Inspector & Data Recovery
                    </button>
                    <div className="pt-2">
                        <button onClick={onReset} disabled={deleting} className="w-full py-3 border border-red-900/40 text-red-500 hover:bg-red-950/30 hover:text-red-400 text-xs font-bold uppercase tracking-wider transition-colors">
                            Delete Account & Wipe All Data
                        </button>
                        <p className="text-[10px] text-slate-500 text-center mt-1.5">Permanently deletes local logs and purges your cloud profile.</p>
                    </div>
                </div>

                <div className="bg-black border border-slate-800 p-6 opacity-80 mt-4">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-xs font-bold text-slate-500 uppercase tracking-widest">License & Legal</h2>
                        <button 
                            onClick={() => setShowPrivacyModal(true)} 
                            className="text-xs font-bold text-blue-400 hover:text-blue-300 underline uppercase tracking-wider flex items-center gap-1.5"
                        >
                            <Icons.ShieldCheck size={14} /> Privacy Policy & Disclaimers
                        </button>
                    </div>
                    <div className="text-[10px] text-slate-400 font-mono space-y-2 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto p-4 bg-slate-950 rounded border border-slate-800">
                        {`MIT License

Copyright (c) 2026 Mosul

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.

---
This application will remain free and open forever.`}
                    </div>
                </div>

                <div className="flex flex-col items-center gap-6 py-10 border-t border-slate-900 bg-slate-950/50 mt-4">
                    <div className="flex flex-col items-center gap-2">
                        <button
                            onClick={async () => {
                                if (IS_DEMO_MODE) {
                                    setModalConfig({
                                        title: "DEMO MODE",
                                        description: "Update checks are disabled in the interactive walkthrough preview.",
                                        type: "info",
                                        confirmText: "OK",
                                        cancelText: null,
                                        onConfirm: () => setModalConfig(null)
                                    });
                                    return;
                                }
                                try {
                                    if ('serviceWorker' in navigator) {
                                        const registration = await navigator.serviceWorker.getRegistration();
                                        if (registration) {
                                            setModalConfig({
                                                title: "CHECKING UPDATES",
                                                description: "Contacting update server to check for new releases...",
                                                type: "info",
                                                confirmText: "OK",
                                                cancelText: null,
                                                onConfirm: () => setModalConfig(null)
                                            });
                                            await registration.update();
                                            setModalConfig({
                                                title: "UPDATE CHECK COMPLETE",
                                                description: "Check complete. If a new version exists, it will install now and the app will reload.",
                                                type: "success",
                                                confirmText: "OK",
                                                cancelText: null,
                                                onConfirm: () => setModalConfig(null)
                                            });
                                        } else {
                                            setModalConfig({
                                                title: "SERVICE WORKER INACTIVE",
                                                description: "Service Worker not active. Try a hard refresh.",
                                                type: "warning",
                                                confirmText: "OK",
                                                cancelText: null,
                                                onConfirm: () => setModalConfig(null)
                                            });
                                        }
                                    } else {
                                        setModalConfig({
                                            title: "NOT SUPPORTED",
                                            description: "Service Workers are not supported in this browser.",
                                            type: "warning",
                                            confirmText: "OK",
                                            cancelText: null,
                                            onConfirm: () => setModalConfig(null)
                                        });
                                    }
                                } catch (e) {
                                    setModalConfig({
                                        title: "UPDATE CHECK FAILED",
                                        description: "Update check failed: " + e.message,
                                        type: "danger",
                                        confirmText: "OK",
                                        cancelText: null,
                                        onConfirm: () => setModalConfig(null)
                                    });
                                }
                            }}
                            className="px-6 py-2 bg-blue-600/10 border border-blue-500/30 rounded-full text-[10px] font-black text-blue-400 uppercase tracking-widest hover:bg-blue-600/20 transition-all"
                        >
                            Force Update Check
                        </button>
                        <p className="text-[9px] text-slate-600 uppercase tracking-tighter">Tap to bypass CDN cache</p>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="h-[1px] w-8 bg-slate-800"></div>
                        <div className="flex items-center gap-2">
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.5)]"></span>
                            <span className="text-[10px] font-mono font-bold text-slate-400">v1.7.2-stable</span>
                        </div>
                        <div className="h-[1px] w-8 bg-slate-800"></div>
                    </div>
                </div>
            </div>

            {showOutlierScanner && (
                <OutlierScanner
                    user1RM={user1RM}
                    onApplyFixes={(newUser1RM, outlierTimestamps, rawCorrections) => {
                        onApplyOutlierFixes(newUser1RM, outlierTimestamps, rawCorrections);
                        setShowOutlierScanner(false);
                    }}
                    onClose={() => setShowOutlierScanner(false)}
                />
            )}

            {/* Privacy Policy, GDPR Compliance & Legal Shield Modal */}
            {showPrivacyModal && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden animate-scale-up">
                        <div className="p-5 border-b border-slate-800 flex items-center justify-between bg-slate-950">
                            <div className="flex items-center gap-2">
                                <div className="p-2 bg-blue-500/10 text-blue-400 rounded-lg">
                                    <Icons.ShieldCheck size={20} />
                                </div>
                                <div>
                                    <h3 className="text-base font-black text-white uppercase tracking-tight">Privacy Policy, GDPR & Legal Terms</h3>
                                    <p className="text-[11px] text-slate-400">Mosul • Local-First Data Protection & Liability Waiver</p>
                                </div>
                            </div>
                            <button 
                                onClick={() => setShowPrivacyModal(false)}
                                className="p-2 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                            >
                                <Icons.Close size={20} />
                            </button>
                        </div>
                        
                        <div className="p-6 overflow-y-auto space-y-6 text-xs text-slate-300 leading-relaxed font-sans">
                            <div className="p-4 bg-red-950/40 border border-red-800/50 rounded-xl space-y-2">
                                <h4 className="font-bold text-red-300 uppercase tracking-wider text-[11px] flex items-center gap-1.5">
                                    <Icons.Alert size={14} /> Medical Disclaimer, PAR-Q+ & Emergency Notice
                                </h4>
                                <p className="text-red-200/90 leading-relaxed">
                                    Mosul is a mathematical workout tracking and progression estimation utility, <strong>not a medical device, physician, or certified coach</strong>. All MHE load suggestions, 1RM projections, RPE targets, and fatigue metrics are statistical approximations. Never lift weights or perform cardio intensities beyond your safe physical capability.
                                </p>
                                <p className="text-red-300 font-bold">
                                    EMERGENCY STOP: Immediately stop exercising and call emergency services (911 / 112 / 999) if you experience chest pain, dizziness, fainting, unusual shortness of breath, or acute musculoskeletal trauma.
                                </p>
                            </div>

                            <div>
                                <h4 className="font-bold text-white uppercase tracking-wider text-sm mb-2 text-blue-400">1. Local-First Data Architecture & Data Minimization (GDPR Art. 5)</h4>
                                <p>
                                    Mosul stores training data on your device in SQLite or IndexedDB. You can log workouts offline. Online features such as maps can contact external services even with Community off. Your granular workout history (sets, reps, RPE, notes, bodyweight, biological sex, age, and raw GPS tracks) is stored locally on your hardware. Sensitive demographic attributes (exact age, biological sex, and raw bodyweight) are <strong>never</strong> broadcast to public leaderboards; members see your public ID, level, scores and rank. Friends can infer approximate bodyweight from lifts and relative strength.
                                </p>
                            </div>

                            <div>
                                <h4 className="font-bold text-white uppercase tracking-wider text-sm mb-2 text-blue-400">2. Lawful Basis & Explicit Consent (GDPR Art. 6 & Art. 7)</h4>
                                <p>
                                    Access requires manual approval. Cloud synchronization for Mosul Community (leaderboards, gym clans, friend rivalries, and community exercise/route sharing) is <strong>strictly opt-in</strong> based on your explicit consent (GDPR Art. 6(1)(a)). You may withdraw your consent at any time in <strong>Settings &rarr; Community &amp; Social Arena</strong>. Withdrawing consent stops new community sync and requests account deletion. If confirmation fails, keep the app installed and retry in Settings.
                                </p>
                            </div>

                            <div>
                                <h4 className="font-bold text-white uppercase tracking-wider text-sm mb-2 text-blue-400">3. Third-Party Sub-Processors & External Requests</h4>
                                <ul className="list-disc pl-5 space-y-1.5 text-slate-400 mt-1">
                                    <li><strong>Supabase (Cloud Database &amp; Auth):</strong> Stores pseudonymous community profiles (64-hex public key, chosen display handle, gamified stats payload, friend requests, optional gym clan ID when visibility is enabled, and user-published Community Routes with 200–400m start/end privacy zones trimmed) protected by Row-Level Security (RLS).</li>
                                    <li><strong>OpenStreetMap, Overpass API &amp; Esri ArcGIS Online:</strong> Serves interactive map tiles and transient coarsened radius queries when exploring gyms or viewing GPS route maps.</li>
                                    <li><strong>Open-Meteo Elevation API:</strong> Only if enabled for that activity, receives rounded coordinates outside the 400 m endpoint zones when local terrain is unavailable.</li>
                                    <li><strong>GitHub Raw &amp; YouTube Privacy-Enhanced Mode (youtube-nocookie.com):</strong> Loaded only after you grant explicit Exercise Database Consent to view exercise instructions and form videos.</li>
                                </ul>
                            </div>

                            <div>
                                <h4 className="font-bold text-white uppercase tracking-wider text-sm mb-2 text-blue-400">4. Your GDPR & Privacy Rights (Articles 15–21 & Apple 5.1.1(v))</h4>
                                <ul className="list-disc pl-5 space-y-1.5 text-slate-300 mt-1">
                                    <li><strong>Right of Access & Data Portability (Art. 15 & 20):</strong> Use <em>"Export JSON"</em> in Settings at any time to download a JSON archive of your workout history, training settings and personal records. Use Encrypted Account Transfer to include your account recovery keys.</li>
                                    <li><strong>Right to Rectification (Art. 16):</strong> Edit your profile, baseline stats, or historical workout logs directly within the app at any time.</li>
                                    <li><strong>Right to Erasure / "Right to be Forgotten" (Art. 17):</strong> Tap <em>"Delete Account &amp; Wipe All Data"</em> in Settings to delete your cloud account and then erase this device’s training database. If cloud deletion cannot be confirmed, the app keeps your local data and recovery details so you can retry.</li>
                                </ul>
                            </div>

                            <div>
                                <h4 className="font-bold text-white uppercase tracking-wider text-sm mb-2 text-blue-400">5. Terms of Service, Warranty Disclaimer & Limitation of Liability</h4>
                                <p className="mb-2">
                                    <strong>Age Eligibility:</strong> You must be at least 16 years old (or the age of digital consent in your jurisdiction) to use this application and enable cloud features.
                                </p>
                                <p className="mb-2">
                                    <strong>"AS-IS" Warranty Disclaimer:</strong> TO THE MAXIMUM EXTENT PERMITTED BY APPLICABLE LAW, THE SOFTWARE IS PROVIDED "AS IS" AND "AS AVAILABLE", WITHOUT WARRANTY OF ANY KIND, EXPRESS, IMPLIED, OR STATUTORY, INCLUDING WITHOUT LIMITATION ANY IMPLIED WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE, ACCURACY OF BIOMECHANICAL CALCULATIONS, OR NON-INFRINGEMENT.
                                </p>
                                <p>
                                    <strong>Limitation of Liability & Hold Harmless:</strong> IN NO EVENT SHALL THE AUTHORS, DEVELOPERS, OR DISTRIBUTORS OF MOSUL BE LIABLE FOR ANY PERSONAL INJURY, BODILY HARM, CARDIAC EVENT, PROPERTY DAMAGE, DATA LOSS, OR ANY INDIRECT, INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES ARISING OUT OF OR IN CONNECTION WITH YOUR USE OF THE APPLICATION OR RELIANCE ON ITS ALGORITHMIC OUTPUTS. TOTAL CUMULATIVE LIABILITY SHALL NOT EXCEED ZERO DOLLARS ($0.00 USD) OR THE AMOUNT YOU PAID FOR THE SOFTWARE. If any provision of these terms is held unenforceable, the remaining provisions shall remain in full force and effect.
                                </p>
                            </div>
                        </div>

                        <div className="p-4 bg-slate-950 border-t border-slate-800 flex justify-end">
                            <button
                                onClick={() => setShowPrivacyModal(false)}
                                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all"
                            >
                                I Understand & Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showStorageRecovery && (
                <StorageRecoveryModal onClose={() => setShowStorageRecovery(false)} />
            )}

            {showAccountTransfer && (
                <AppModal
                    isOpen
                    title="Encrypted account transfer"
                    type="warning"
                    description={(
                        <div className="space-y-3 text-sm text-slate-300">
                            <p>This backup includes training data and account recovery keys. Use a unique passphrase of at least 12 characters. Keep it separate from the backup.</p>
                            <input
                                type="password"
                                autoComplete="new-password"
                                aria-label="Transfer passphrase"
                                placeholder="Passphrase"
                                value={passphrase}
                                onChange={event => setPassphrase(event.target.value)}
                                className="w-full rounded-xl bg-slate-950 p-3"
                            />
                            <input
                                type="password"
                                autoComplete="new-password"
                                aria-label="Confirm transfer passphrase"
                                placeholder="Confirm passphrase"
                                value={confirmation}
                                onChange={event => setConfirmation(event.target.value)}
                                className="w-full rounded-xl bg-slate-950 p-3"
                            />
                            {passphrase && passphrase.length < 12 && <p>Use at least 12 characters.</p>}
                            {passphrase.length >= 12 && confirmation !== passphrase && <p>Confirm the same passphrase.</p>}
                        </div>
                    )}
                    confirmText="Encrypt and export"
                    cancelText="Cancel"
                    onCancel={closeAccountTransfer}
                    onConfirm={() => {
                        if (passphrase.length < 12 || passphrase !== confirmation) return;
                        closeAccountTransfer();
                        handleExport(passphrase);
                    }}
                />
            )}

            {showPasteModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="bg-slate-950 border border-slate-800 max-w-lg w-full p-6 shadow-2xl flex flex-col max-h-[85vh]">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-4">
                            <div className="flex items-center gap-2">
                                <Icons.FileText size={16} className="text-blue-500" />
                                <h3 className="text-sm font-black text-white uppercase tracking-wider">Paste Backup JSON</h3>
                            </div>
                            <button 
                                onClick={() => { setShowPasteModal(false); setPastedJson(''); }}
                                className="text-slate-500 hover:text-white transition-colors"
                            >
                                <Icons.Close size={16} />
                            </button>
                        </div>

                        <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                            Paste your raw Mosul exported JSON backup text below. This bypasses mobile OS file system restrictions.
                        </p>

                        <div className="flex justify-end mb-2">
                            <button
                                type="button"
                                onClick={async () => {
                                    try {
                                        if (navigator.clipboard && navigator.clipboard.readText) {
                                            const clipText = await navigator.clipboard.readText();
                                            if (clipText) setPastedJson(clipText);
                                        }
                                    } catch (e) {
                                        console.warn("Clipboard read blocked:", e);
                                    }
                                }}
                                className="text-[10px] text-blue-400 hover:text-blue-300 font-bold uppercase tracking-wider flex items-center gap-1"
                            >
                                <Icons.Copy size={12} /> Paste from Clipboard
                            </button>
                        </div>

                        <textarea
                            value={pastedJson}
                            onChange={(e) => setPastedJson(e.target.value)}
                            placeholder='{"logs": [...], "user1RM": {...}}'
                            rows={8}
                            className="w-full bg-slate-900 border border-slate-800 focus:border-blue-500 p-3 text-white text-xs font-mono focus:outline-none resize-none mb-4 flex-1"
                        />

                        <div className="flex gap-3 justify-end pt-2 border-t border-slate-800">
                            <button
                                type="button"
                                onClick={() => { setShowPasteModal(false); setPastedJson(''); }}
                                className="px-4 py-2.5 text-xs font-bold text-slate-400 hover:text-white uppercase tracking-wider"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                disabled={!pastedJson.trim()}
                                onClick={() => {
                                    if (!pastedJson.trim()) return;
                                    const textToImport = pastedJson.trim();
                                    setShowPasteModal(false);
                                    setPastedJson('');
                                    handleImport(textToImport);
                                }}
                                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-40 disabled:hover:bg-blue-600 text-white text-xs font-black uppercase tracking-wider transition-all"
                            >
                                Restore Backup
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
        </>
    );
}
