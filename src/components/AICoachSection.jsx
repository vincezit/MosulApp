import React, { useState, useMemo } from 'react';
import { Icons } from './Icons';
import {
    buildTrainingOverview,
    buildCoachSystemPrompt,
    buildProgramJsonPrompt,
    extractRecentExerciseNames,
    validateAndParseProgramJson,
    MAX_COACH_INPUT,
    estimateTokens
} from '../utils/aiCoachExport';

async function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            // Fall through to legacy textarea copy
        }
    }
    try {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(ta);
        return ok;
    } catch {
        return false;
    }
}

export function AICoachSection({
    logs = [],
    historicalLogs = [],
    program = {},
    user1RM = {},
    mheStates = {},
    userRunProfile = {},
    userBodyweight = null,
    userAge = null,
    userSex = null,
    expLevel = 'int',
    goalDist = null,
    peakDate = null,
    peakType = null,
    preferredRestSec = null,
    fatiguePools = null,
    systemicFatigue = null,
    dailyReadiness = null,
    onApplyImportedProgram,
    onSaveProgramTemplate
}) {
    const [windowDays, setWindowDays] = useState(28);
    const [includeProgram, setIncludeProgram] = useState(true);
    const [includeDemographics, setIncludeDemographics] = useState(false);
    const [includeFatigue, setIncludeFatigue] = useState(true);

    const [copiedStep, setCopiedStep] = useState(null); // 1 | 2 | null
    const [showPreviewModal, setShowPreviewModal] = useState(false);
    const [previewTab, setPreviewTab] = useState(1);

    const [showImportModal, setShowImportModal] = useState(false);
    const [rawProgramJson, setRawProgramJson] = useState('');
    const [customTitle, setCustomTitle] = useState('');
    const [importFeedback, setImportFeedback] = useState(null); // { type: 'success'|'error', text: string }

    const overviewText = useMemo(() => buildTrainingOverview({
        logs,
        historicalLogs,
        program,
        user1RM,
        mheStates,
        userRunProfile,
        userBodyweight,
        userAge,
        userSex,
        expLevel,
        goalDist,
        peakDate,
        peakType,
        preferredRestSec,
        fatiguePools,
        systemicFatigue,
        dailyReadiness,
        windowDays,
        includeProgram,
        includeFatigue, includeDemographics
    }), [
        logs, historicalLogs, program, user1RM, mheStates, userRunProfile,
        userBodyweight, userAge, userSex, expLevel, goalDist, peakDate, peakType,
        preferredRestSec, fatiguePools, systemicFatigue, dailyReadiness,
        windowDays, includeProgram, includeFatigue, includeDemographics
    ]);

    const step1Prompt = useMemo(() => buildCoachSystemPrompt(overviewText), [overviewText]);

    const recentExercises = useMemo(
        () => extractRecentExerciseNames(logs, historicalLogs, program),
        [logs, historicalLogs, program]
    );

    const step2Prompt = useMemo(
        () => buildProgramJsonPrompt({ recentExercises }),
        [recentExercises]
    );

    const step1Tokens = useMemo(() => estimateTokens(step1Prompt), [step1Prompt]);
    const step2Tokens = useMemo(() => estimateTokens(step2Prompt), [step2Prompt]);

    const parsedImport = useMemo(() => {
        if (!rawProgramJson) return null;
        return validateAndParseProgramJson(rawProgramJson, user1RM);
    }, [rawProgramJson, user1RM]);

    const handleCopy = async (stepNum) => {
        const text = stepNum === 1 ? step1Prompt : step2Prompt;
        const ok = await copyToClipboard(text);
        if (ok) {
            setCopiedStep(stepNum);
            setTimeout(() => setCopiedStep(prev => (prev === stepNum ? null : prev)), 2500);
        } else {
            setPreviewTab(stepNum);
            setShowPreviewModal(true);
        }
    };

    const handleOpenImport = () => {
        setImportFeedback(null);
        setShowImportModal(true);
    };

    const handleCloseImport = () => {
        setShowImportModal(false);
        setRawProgramJson('');
        setCustomTitle('');
        setImportFeedback(null);
    };

    const resolvedTitle = (customTitle || parsedImport?.summary?.title || 'AI Coach Program').trim();

    const handleSaveTemplate = async () => {
        if (!parsedImport?.valid || !onSaveProgramTemplate) return;
        try {
            await onSaveProgramTemplate(parsedImport.internalProgram, resolvedTitle);
            setImportFeedback({ type: 'success', text: `Saved "${resolvedTitle}" to Custom Templates! Logs untouched.` });
        } catch (err) {
            setImportFeedback({ type: 'error', text: err?.message || 'Failed to save template.' });
        }
    };

    const handleApplyActive = async () => {
        if (!parsedImport?.valid || !onApplyImportedProgram) return;
        try {
            await onApplyImportedProgram(parsedImport.internalProgram, resolvedTitle, parsedImport.programJson);
            setImportFeedback({ type: 'success', text: `Applied "${resolvedTitle}" as your active program! Logs untouched.` });
        } catch (err) {
            setImportFeedback({ type: 'error', text: err?.message || 'Failed to apply program.' });
        }
    };

    return (
        <>
            <div className="bg-black border border-slate-800 p-6">
                <div className="flex items-center justify-between gap-2 mb-3">
                    <div className="flex items-center gap-2">
                        <div className="h-1 w-1 bg-purple-500"></div>
                        <h2 className="text-lg font-black text-white uppercase tracking-tight">AI Coach Export & Import</h2>
                    </div>
                    <span className="text-[10px] font-mono font-bold text-purple-300 bg-purple-500/10 border border-purple-500/30 px-2.5 py-0.5 rounded-lg">
                        ~{step1Tokens} tok
                    </span>
                </div>

                <p className="text-xs text-slate-400 leading-relaxed mb-4">
                    Bring your own chatbot (ChatGPT, Claude, Gemini) at zero cost. Copy Step 1 to audit your recent training and design a plan together, then copy Step 2 when ready to import it back as JSON.
                </p>

                {/* Compact Export Controls */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-slate-950 border border-slate-800/70 rounded-lg mb-4">
                    <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mr-1">Window</span>
                        {[14, 28, 56].map((d) => (
                            <button
                                key={d}
                                type="button"
                                onClick={() => setWindowDays(d)}
                                className={`px-2.5 py-1 rounded text-xs font-mono font-bold border transition-colors ${
                                    windowDays === d
                                        ? 'bg-purple-600/20 border-purple-500 text-purple-300'
                                        : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
                                }`}
                            >
                                {d}d
                            </button>
                        ))}
                    </div>

                    <div className="flex items-center gap-3 text-[11px]">
                        <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={includeProgram}
                                onChange={(e) => setIncludeProgram(e.target.checked)}
                                className="accent-purple-500"
                            />
                            <span>Current Plan</span>
                        </label>
                        <label className="flex items-center gap-1.5 text-slate-300 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={includeFatigue}
                                onChange={(e) => setIncludeFatigue(e.target.checked)}
                                className="accent-purple-500"
                            />
                            <span>Fatigue</span>
                        </label>
                        <button
                            type="button"
                            onClick={() => { setPreviewTab(1); setShowPreviewModal(true); }}
                            className="text-[10px] font-bold uppercase tracking-wider text-slate-400 hover:text-white underline"
                        >
                            Preview
                        </button>
                    </div>
                </div>

                <label className="flex items-start gap-2 text-xs text-slate-300">
                    <input
                        type="checkbox"
                        checked={includeDemographics}
                        onChange={event => setIncludeDemographics(event.target.checked)}
                        className="mt-0.5 accent-purple-500"
                    />
                    Include age, sex and body weight in Step 1
                </label>
                <p className="text-xs text-slate-400">
                    Copy puts the prompt on your clipboard. Review it in Preview before pasting it into a chatbot.
                </p>

                {/* Primary Step 1 & Step 2 Copy Buttons directly underneath */}
                <div className="space-y-2.5">
                    <button
                        type="button"
                        onClick={() => handleCopy(1)}
                        className={`w-full py-3.5 px-4 text-left border transition-all flex items-center justify-between gap-3 ${
                            copiedStep === 1
                                ? 'bg-emerald-500 border-emerald-400 text-black'
                                : 'bg-blue-600 hover:bg-blue-500 border-blue-500 text-white active:scale-[0.99]'
                        }`}
                    >
                        <div>
                            <div className="text-xs font-black uppercase tracking-wider">
                                {copiedStep === 1 ? '✓ Copied Step 1 Prompt!' : '1. Copy Coach Prompt + Training Overview'}
                            </div>
                            <div className={`text-[10px] mt-0.5 ${copiedStep === 1 ? 'text-black/80' : 'text-blue-100/80'}`}>
                                Paste into a new chat — audits your last {windowDays}d & starts coach intake (~{step1Tokens} tokens)
                            </div>
                        </div>
                        {copiedStep === 1 ? <Icons.Check size={16} /> : <Icons.Copy size={16} />}
                    </button>

                    <button
                        type="button"
                        onClick={() => handleCopy(2)}
                        className={`w-full py-3.5 px-4 text-left border transition-all flex items-center justify-between gap-3 ${
                            copiedStep === 2
                                ? 'bg-emerald-500 border-emerald-400 text-black'
                                : 'bg-slate-900 hover:bg-slate-800 border-slate-700 text-slate-100 active:scale-[0.99]'
                        }`}
                    >
                        <div>
                            <div className="text-xs font-black uppercase tracking-wider">
                                {copiedStep === 2 ? '✓ Copied Step 2 JSON Prompt!' : '2. Copy JSON Export Prompt (Follow-Up)'}
                            </div>
                            <div className={`text-[10px] mt-0.5 ${copiedStep === 2 ? 'text-black/80' : 'text-slate-400'}`}>
                                Paste once your plan is finalized — gives the exact StrengthOpti JSON schema (~{step2Tokens} tokens)
                            </div>
                        </div>
                        {copiedStep === 2 ? <Icons.Check size={16} /> : <Icons.Copy size={16} />}
                    </button>

                    <button
                        type="button"
                        onClick={handleOpenImport}
                        className="w-full py-3 px-4 border border-purple-500/40 bg-purple-950/20 hover:bg-purple-900/30 text-purple-300 hover:text-purple-200 text-xs font-black uppercase tracking-wider transition-colors flex items-center justify-center gap-2"
                    >
                        <Icons.Upload size={14} /> 3. Import Coach Program JSON (Keeps Logs Safe)
                    </button>
                </div>
            </div>

            {/* Prompt Preview Modal */}
            {showPreviewModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="bg-slate-950 border border-slate-800 max-w-2xl w-full p-5 shadow-2xl flex flex-col max-h-[85vh]">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                            <div className="flex items-center gap-2">
                                <Icons.FileText size={16} className="text-purple-400" />
                                <h3 className="text-sm font-black text-white uppercase tracking-wider">Prompt Preview</h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowPreviewModal(false)}
                                className="text-slate-500 hover:text-white transition-colors"
                            >
                                <Icons.Close size={16} />
                            </button>
                        </div>

                        <div className="flex gap-2 mb-3">
                            <button
                                type="button"
                                onClick={() => setPreviewTab(1)}
                                className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider border ${
                                    previewTab === 1
                                        ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                                        : 'bg-slate-900 border-slate-800 text-slate-400'
                                }`}
                            >
                                Step 1: Coach ({step1Tokens} tok)
                            </button>
                            <button
                                type="button"
                                onClick={() => setPreviewTab(2)}
                                className={`flex-1 py-2 text-xs font-bold uppercase tracking-wider border ${
                                    previewTab === 2
                                        ? 'bg-emerald-600/20 border-emerald-500 text-emerald-300'
                                        : 'bg-slate-900 border-slate-800 text-slate-400'
                                }`}
                            >
                                Step 2: JSON Schema ({step2Tokens} tok)
                            </button>
                        </div>

                        <textarea
                            readOnly
                            value={previewTab === 1 ? step1Prompt : step2Prompt}
                            rows={14}
                            className="w-full bg-slate-900 border border-slate-800 p-3 text-slate-200 text-xs font-mono focus:outline-none resize-none mb-4 flex-1"
                        />

                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setShowPreviewModal(false)}
                                className="px-4 py-2 text-xs font-bold text-slate-400 hover:text-white uppercase tracking-wider"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                onClick={() => handleCopy(previewTab)}
                                className="px-5 py-2 bg-blue-600 hover:bg-blue-500 text-white text-xs font-black uppercase tracking-wider flex items-center gap-1.5"
                            >
                                <Icons.Copy size={14} /> {copiedStep === previewTab ? 'Copied!' : `Copy Step ${previewTab}`}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Import Coach Program JSON Modal */}
            {showImportModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4 animate-fade-in">
                    <div className="bg-slate-950 border border-slate-800 max-w-xl w-full p-6 shadow-2xl flex flex-col max-h-[88vh]">
                        <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
                            <div className="flex items-center gap-2">
                                <Icons.Upload size={16} className="text-purple-400" />
                                <h3 className="text-sm font-black text-white uppercase tracking-wider">Import Coach Program JSON</h3>
                            </div>
                            <button
                                type="button"
                                onClick={handleCloseImport}
                                className="text-slate-500 hover:text-white transition-colors"
                            >
                                <Icons.Close size={16} />
                            </button>
                        </div>

                        <p className="text-[11px] text-slate-400 mb-3 leading-relaxed">
                            Paste the JSON returned by your chatbot (markdown code fences are stripped automatically). Your workout logs, 1RMs, and account identity are never modified.
                        </p>

                        <div className="flex justify-end mb-2">
                            <button
                                type="button"
                                onClick={async () => {
                                    try {
                                        if (navigator.clipboard && navigator.clipboard.readText) {
                                            const clipText = await navigator.clipboard.readText();
                                            if (clipText) {
                                                setRawProgramJson(clipText.slice(0, MAX_COACH_INPUT + 1));
                                                setImportFeedback(null);
                                            }
                                        }
                                    } catch (e) {
                                        console.warn('Clipboard read blocked:', e);
                                    }
                                }}
                                className="text-[10px] text-purple-400 hover:text-purple-300 font-bold uppercase tracking-wider flex items-center gap-1"
                            >
                                <Icons.Copy size={12} /> Paste from Clipboard
                            </button>
                        </div>

                        <textarea
                            value={rawProgramJson}
                            onChange={(e) => {
                                setRawProgramJson(e.target.value.slice(0, MAX_COACH_INPUT + 1));
                                setImportFeedback(null);
                            }}
                            placeholder='{"id":"my_plan","metadata":{"title":"..."},"weeks":[...]}'
                            rows={6}
                            className="w-full bg-slate-900 border border-slate-800 focus:border-purple-500 p-3 text-white text-xs font-mono focus:outline-none resize-none mb-3"
                        />

                        {/* Validation Status / Preview */}
                        {parsedImport && !parsedImport.valid && (
                            <div className="p-3 bg-red-950/40 border border-red-800/60 text-red-200 text-xs mb-3 space-y-1 max-h-28 overflow-y-auto">
                                <div className="font-bold uppercase text-[10px] text-red-400">Validation Errors</div>
                                {parsedImport.errors.map((err, i) => (
                                    <div key={i}>• {err}</div>
                                ))}
                            </div>
                        )}

                        {parsedImport?.valid && (
                            <div className="p-3.5 bg-slate-900/90 border border-emerald-500/30 mb-3 space-y-2.5 overflow-y-auto max-h-48">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[10px] font-black uppercase tracking-wider text-emerald-400">
                                        ✓ Valid Program JSON
                                    </span>
                                    <span className="text-[10px] font-mono text-slate-400">
                                        {parsedImport.summary.weeksCount}w • {parsedImport.summary.trainingDays} train / {parsedImport.summary.restDays} rest • {parsedImport.summary.totalExercises} ex
                                    </span>
                                </div>

                                <div>
                                    <label className="block text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1">
                                        Program Name
                                    </label>
                                    <input
                                        type="text"
                                        value={customTitle || parsedImport.summary.title}
                                        onChange={(e) => setCustomTitle(e.target.value)}
                                        className="w-full bg-slate-950 border border-slate-800 focus:border-emerald-500 px-2.5 py-1.5 text-xs text-white font-bold focus:outline-none"
                                    />
                                </div>

                                <div className="space-y-1 text-[11px] font-mono text-slate-300">
                                    {Object.keys(parsedImport.internalProgram)
                                        .map(Number)
                                        .sort((a, b) => a - b)
                                        .slice(0, 10)
                                        .map((dayNum) => {
                                            const d = parsedImport.internalProgram[dayNum];
                                            return (
                                                <div key={dayNum} className="truncate">
                                                    <span className="text-slate-500">D{dayNum}:</span>{' '}
                                                    <span className="text-white font-bold">{d.name}</span>
                                                    {d.exercises.length > 0 && (
                                                        <span className="text-slate-400"> ({d.exercises.length} ex)</span>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    {Object.keys(parsedImport.internalProgram).length > 10 && (
                                        <div className="text-slate-500">
                                            +{Object.keys(parsedImport.internalProgram).length - 10} more days...
                                        </div>
                                    )}
                                </div>
                            </div>
                        )}

                        {importFeedback && (
                            <div className={`p-3 text-xs font-bold mb-3 border ${
                                importFeedback.type === 'success'
                                    ? 'bg-emerald-950/50 border-emerald-600/50 text-emerald-300'
                                    : 'bg-red-950/50 border-red-600/50 text-red-300'
                            }`}>
                                {importFeedback.text}
                            </div>
                        )}

                        <div className="flex flex-col sm:flex-row gap-2 justify-end pt-2 border-t border-slate-800">
                            <button
                                type="button"
                                onClick={handleCloseImport}
                                className="px-4 py-2.5 text-xs font-bold text-slate-400 hover:text-white uppercase tracking-wider"
                            >
                                Close
                            </button>
                            <button
                                type="button"
                                disabled={!parsedImport?.valid}
                                onClick={handleSaveTemplate}
                                className="px-4 py-2.5 border border-slate-700 bg-slate-900 hover:bg-slate-800 disabled:opacity-40 text-slate-200 text-xs font-black uppercase tracking-wider transition-all"
                            >
                                Save as Custom Template
                            </button>
                            <button
                                type="button"
                                disabled={!parsedImport?.valid}
                                onClick={handleApplyActive}
                                className="px-4 py-2.5 bg-purple-600 hover:bg-purple-500 disabled:opacity-40 text-white text-xs font-black uppercase tracking-wider transition-all"
                            >
                                Apply as Active Program
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}

