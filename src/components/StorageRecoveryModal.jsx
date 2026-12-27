import React, { useState, useEffect } from 'react';
import { Icons } from './Icons';
import { dbService } from '../services/db';
import { AppModal } from './ui/AppModal';

export function StorageRecoveryModal({ onClose, onDataRestored }) {
    const [scanning, setScanning] = useState(true);
    const [auditData, setAuditData] = useState(null);
    const [isPersisted, setIsPersisted] = useState(null);
    const [quotaInfo, setQuotaInfo] = useState(null);
    const [restoring, setRestoring] = useState(false);
    const [restoreStatus, setRestoreStatus] = useState(null);
    const [modalConfig, setModalConfig] = useState(null);

    const isStandalone = typeof window !== 'undefined' && 
        (window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches);

    const scanStorage = async () => {
        setScanning(true);
        setRestoreStatus(null);
        try {
            // 1. Scan IndexedDB / SQLite
            let dbLogsCount = 0;
            let dbProgramFound = false;
            let db1RMFound = false;
            let dbLifetimeFound = false;
            let dbRawLogs = [];
            let dbProgram = null;
            let db1RM = null;

            try {
                dbRawLogs = await dbService.getAllLogs() || [];
                dbLogsCount = dbRawLogs.length;
            } catch (e) {
                console.warn("[STORAGE SCAN] dbService logs scan failed:", e);
            }

            try {
                dbProgram = await dbService.getSetting('program');
                dbProgramFound = dbProgram && Object.keys(dbProgram).length > 0;
            } catch (e) {}

            try {
                db1RM = await dbService.getSetting('user1RM');
                db1RMFound = db1RM && Object.keys(db1RM).some(k => Number(db1RM[k]) > 0);
            } catch (e) {}

            try {
                const lt = await dbService.getSetting('lifetimeStats');
                dbLifetimeFound = lt && Object.keys(lt).length > 0;
            } catch (e) {}

            // 2. Scan LocalStorage
            let lsLogsCount = 0;
            let lsProgramFound = false;
            let ls1RMFound = false;
            let lsFriendsFound = false;
            let lsRawLogs = [];
            let lsProgram = null;
            let ls1RM = null;

            try {
                const lsLogsStr = localStorage.getItem('pwa_logs_backup');
                if (lsLogsStr) {
                    lsRawLogs = JSON.parse(lsLogsStr);
                    if (Array.isArray(lsRawLogs)) lsLogsCount = lsRawLogs.length;
                }
            } catch (e) {}

            try {
                const lsProgStr = localStorage.getItem('pwa_program_backup');
                if (lsProgStr) {
                    lsProgram = JSON.parse(lsProgStr);
                    lsProgramFound = lsProgram && Object.keys(lsProgram).length > 0;
                }
            } catch (e) {}

            try {
                const ls1RMStr = localStorage.getItem('pwa_user1rm_backup');
                if (ls1RMStr) {
                    ls1RM = JSON.parse(ls1RMStr);
                    ls1RMFound = ls1RM && Object.keys(ls1RM).some(k => Number(ls1RM[k]) > 0);
                }
            } catch (e) {}

            try {
                const lsFriendsStr = localStorage.getItem('pwa_friends_backup');
                if (lsFriendsStr) {
                    const parsed = JSON.parse(lsFriendsStr);
                    lsFriendsFound = Array.isArray(parsed) && parsed.length > 0;
                }
            } catch (e) {}

            // 3. Storage Persistence & Quota
            if (navigator.storage) {
                if (navigator.storage.persisted) {
                    try {
                        const persisted = await navigator.storage.persisted();
                        setIsPersisted(persisted);
                    } catch (e) {}
                }
                if (navigator.storage.estimate) {
                    try {
                        const est = await navigator.storage.estimate();
                        if (est.usage !== undefined && est.quota !== undefined) {
                            setQuotaInfo({
                                usageMB: (est.usage / (1024 * 1024)).toFixed(1),
                                quotaMB: (est.quota / (1024 * 1024)).toFixed(0)
                            });
                        }
                    } catch (e) {}
                }
            }

            setAuditData({
                db: { logsCount: dbLogsCount, programFound: dbProgramFound, rmFound: db1RMFound, lifetimeFound: dbLifetimeFound, rawLogs: dbRawLogs, program: dbProgram, user1RM: db1RM },
                ls: { logsCount: lsLogsCount, programFound: lsProgramFound, rmFound: ls1RMFound, friendsFound: lsFriendsFound, rawLogs: lsRawLogs, program: lsProgram, user1RM: ls1RM }
            });
        } catch (err) {
            console.error("[STORAGE SCAN] Critical error scanning storage:", err);
        } finally {
            setScanning(false);
        }
    };

    useEffect(() => {
        scanStorage();
    }, []);

    const requestPersistence = async () => {
        if (navigator.storage && navigator.storage.persist) {
            try {
                const granted = await navigator.storage.persist();
                setIsPersisted(granted);
                if (granted) {
                    setModalConfig({
                        title: "PERSISTENCE GRANTED",
                        description: "Success! Persistent storage is now active. Your browser will NOT automatically delete workout data.",
                        type: "success",
                        confirmText: "GREAT",
                        cancelText: null,
                        onConfirm: () => setModalConfig(null)
                    });
                } else {
                    setModalConfig({
                        title: "STORAGE PERSISTENCE DENIED",
                        description: "The browser denied persistent storage request. Adding the app to your Home Screen will protect your data from eviction.",
                        type: "warning",
                        confirmText: "UNDERSTOOD",
                        cancelText: null,
                        onConfirm: () => setModalConfig(null)
                    });
                }
            } catch (e) {
                setModalConfig({
                    title: "REQUEST FAILED",
                    description: "Could not request persistence: " + e.message,
                    type: "danger",
                    confirmText: "OK",
                    cancelText: null,
                    onConfirm: () => setModalConfig(null)
                });
            }
        }
    };

    const handleRestoreAll = async () => {
        if (!auditData) return;
        setRestoring(true);
        try {
            let restoredItems = [];

            // 1. Restore Logs: If DB has fewer logs than LS mirror, restore from LS mirror
            if (auditData.ls.logsCount > auditData.db.logsCount && auditData.ls.rawLogs.length > 0) {
                for (const log of auditData.ls.rawLogs) {
                    try {
                        await dbService.saveLog(log);
                    } catch (e) {}
                }
                restoredItems.push(`${auditData.ls.rawLogs.length} workout logs from LocalStorage`);
            } else if (auditData.db.logsCount > 0 && auditData.ls.logsCount === 0) {
                // Re-populate LS mirror from DB
                try {
                    localStorage.setItem('pwa_logs_backup', JSON.stringify(auditData.db.rawLogs.slice(0, 200)));
                    restoredItems.push(`${auditData.db.rawLogs.length} logs mirrored to LocalStorage`);
                } catch (e) {}
            }

            // 2. Restore Program
            if (!auditData.db.programFound && auditData.ls.programFound) {
                await dbService.saveSetting('program', auditData.ls.program);
                restoredItems.push("Training program from LocalStorage");
            } else if (auditData.db.programFound && !auditData.ls.programFound) {
                localStorage.setItem('pwa_program_backup', JSON.stringify(auditData.db.program));
            }

            // 3. Restore 1RMs
            if (!auditData.db.rmFound && auditData.ls.rmFound) {
                await dbService.saveSetting('user1RM', auditData.ls.user1RM);
                restoredItems.push("1RM baselines from LocalStorage");
            } else if (auditData.db.rmFound && !auditData.ls.rmFound) {
                localStorage.setItem('pwa_user1rm_backup', JSON.stringify(auditData.db.user1RM));
            }

            // 4. Ensure onboarding step is 0 (Dashboard) if we have any data
            if (auditData.db.logsCount > 0 || auditData.ls.logsCount > 0 || auditData.db.programFound || auditData.ls.programFound) {
                await dbService.saveSetting('onboardingStep', 0);
                localStorage.setItem('pwa_onboarding_step', '0');
            }

            if (restoredItems.length > 0) {
                setRestoreStatus({
                    success: true,
                    message: `Successfully restored: ${restoredItems.join(', ')}. Reloading app to apply baselines...`
                });
                setTimeout(() => {
                    if (onDataRestored) onDataRestored();
                    window.location.reload();
                }, 1500);
            } else {
                setRestoreStatus({
                    success: true,
                    message: "Database and LocalStorage are already fully synchronized! No missing data detected."
                });
            }
        } catch (e) {
            console.error("Failed to restore data:", e);
            setRestoreStatus({
                success: false,
                message: "Restore failed: " + e.message
            });
        } finally {
            setRestoring(false);
            scanStorage();
        }
    };

    const handleExportEmergency = () => {
        if (!auditData) return;
        try {
            // Aggregate all found data
            const dump = {
                exportedAt: new Date().toISOString(),
                auditSummary: {
                    indexedDbLogs: auditData.db.logsCount,
                    localStorageLogs: auditData.ls.logsCount,
                    isPersisted,
                    quota: quotaInfo
                },
                logs: auditData.db.rawLogs.length >= auditData.ls.rawLogs.length ? auditData.db.rawLogs : auditData.ls.rawLogs,
                program: auditData.db.program || auditData.ls.program,
                user1RM: auditData.db.user1RM || auditData.ls.user1RM,
                localStorageDump: {}
            };

            const SAFE_RECOVERY_LS_KEYS = [
                'pwa_logs_backup',
                'pwa_program_backup',
                'pwa_user1rm_backup',
                'pwa_lifetime_stats_backup',
                'pwa_current_day',
                'pwa_true_day',
                'pwa_onboarding_step'
            ];
            for (const key of SAFE_RECOVERY_LS_KEYS) {
                const rawVal = localStorage.getItem(key);
                if (rawVal === null) continue;
                try {
                    dump.localStorageDump[key] = JSON.parse(rawVal);
                } catch {
                    dump.localStorageDump[key] = rawVal;
                }
            }

            const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(dump, null, 2));
            const downloadAnchor = document.createElement('a');
            downloadAnchor.setAttribute("href", dataStr);
            downloadAnchor.setAttribute("download", `strengthopti_emergency_recovery_${new Date().toISOString().split('T')[0]}.json`);
            document.body.appendChild(downloadAnchor);
            downloadAnchor.click();
            downloadAnchor.remove();
        } catch (e) {
            setModalConfig({
                title: "EXPORT FAILED",
                description: "Emergency export failed: " + e.message,
                type: "danger",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
            <div className="w-full max-w-lg bg-slate-900 border border-blue-500/30 rounded-2xl shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
                {/* Header */}
                <div className="p-4 border-b border-slate-800 flex items-center justify-between bg-slate-950">
                    <div className="flex items-center gap-2.5">
                        <div className="w-9 h-9 rounded-xl bg-blue-500/10 border border-blue-500/30 flex items-center justify-center text-blue-400">
                            <Icons.Activity size={18} />
                        </div>
                        <div>
                            <h3 className="text-sm font-black text-white uppercase tracking-wider">
                                Storage Inspector & Data Recovery
                            </h3>
                            <p className="text-[10px] text-slate-400">
                                Dual-engine storage audit (IndexedDB & LocalStorage)
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-1.5 text-slate-400 hover:text-white rounded-lg hover:bg-slate-800 transition-colors"
                    >
                        <Icons.X size={18} />
                    </button>
                </div>

                {/* Body */}
                <div className="p-4 overflow-y-auto space-y-4 text-xs">
                    {/* Status & Durability Banner */}
                    <div className="p-3 rounded-xl bg-slate-950/80 border border-slate-800 flex items-center justify-between">
                        <div>
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Storage Durability</div>
                            <div className="text-xs font-bold mt-0.5 flex items-center gap-1.5">
                                {isPersisted === true ? (
                                    <span className="text-emerald-400 flex items-center gap-1">
                                        <span>🛡️</span> Protected (Persistent Mode Active)
                                    </span>
                                ) : isPersisted === false ? (
                                    <span className="text-amber-400 flex items-center gap-1">
                                        <span>⚠️</span> Best-Effort (Browser may evict on low space)
                                    </span>
                                ) : (
                                    <span className="text-slate-400">Checking persistence...</span>
                                )}
                            </div>
                            {quotaInfo && (
                                <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                                    Using {quotaInfo.usageMB} MB of {quotaInfo.quotaMB} MB quota
                                </div>
                            )}
                        </div>
                        {isPersisted === false && (
                            <button
                                onClick={requestPersistence}
                                className="px-2.5 py-1.5 bg-amber-500/10 hover:bg-amber-500/20 text-amber-300 border border-amber-500/30 rounded-lg text-[10px] font-bold transition-all cursor-pointer"
                            >
                                Request Lock
                            </button>
                        )}
                    </div>

                    {/* Scan Results */}
                    {scanning ? (
                        <div className="py-8 text-center text-slate-400 space-y-2">
                            <div className="animate-spin text-2xl">⏳</div>
                            <p className="text-xs font-bold">Scanning browser storage engines...</p>
                        </div>
                    ) : auditData ? (
                        <div className="space-y-3">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">Storage Audit Report</div>
                            
                            <div className="grid grid-cols-2 gap-3">
                                {/* IndexedDB Card */}
                                <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl space-y-1.5">
                                    <div className="font-bold text-blue-400 text-xs flex items-center gap-1">
                                        <span>🗄️</span>
                                        <span>IndexedDB</span>
                                    </div>
                                    <div className="text-slate-300 font-mono">
                                        Logs: <strong className={auditData.db.logsCount > 0 ? "text-emerald-400" : "text-slate-500"}>{auditData.db.logsCount}</strong>
                                    </div>
                                    <div className="text-slate-300">
                                        Program: {auditData.db.programFound ? <span className="text-emerald-400 font-bold">✓ Active</span> : <span className="text-slate-500">None</span>}
                                    </div>
                                    <div className="text-slate-300">
                                        1RMs: {auditData.db.rmFound ? <span className="text-emerald-400 font-bold">✓ Active</span> : <span className="text-slate-500">None</span>}
                                    </div>
                                </div>

                                {/* LocalStorage Card */}
                                <div className="p-3 bg-slate-950/60 border border-slate-800 rounded-xl space-y-1.5">
                                    <div className="font-bold text-indigo-400 text-xs flex items-center gap-1">
                                        <span>💾</span>
                                        <span>LocalStorage Mirror</span>
                                    </div>
                                    <div className="text-slate-300 font-mono">
                                        Logs: <strong className={auditData.ls.logsCount > 0 ? "text-emerald-400" : "text-slate-500"}>{auditData.ls.logsCount}</strong>
                                    </div>
                                    <div className="text-slate-300">
                                        Program: {auditData.ls.programFound ? <span className="text-emerald-400 font-bold">✓ Backed Up</span> : <span className="text-slate-500">None</span>}
                                    </div>
                                    <div className="text-slate-300">
                                        1RMs: {auditData.ls.rmFound ? <span className="text-emerald-400 font-bold">✓ Backed Up</span> : <span className="text-slate-500">None</span>}
                                    </div>
                                </div>
                            </div>

                            {/* Restore Status Message */}
                            {restoreStatus && (
                                <div className={`p-3 rounded-xl border text-[11px] flex items-center gap-2 ${restoreStatus.success ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-200' : 'bg-red-950/40 border-red-500/40 text-red-200'}`}>
                                    <span>{restoreStatus.success ? '✓' : '⚠️'}</span>
                                    <span>{restoreStatus.message}</span>
                                </div>
                            )}

                            {/* Action Buttons */}
                            <div className="pt-2 space-y-2">
                                <button
                                    onClick={handleRestoreAll}
                                    disabled={restoring}
                                    className="w-full py-2.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-xl font-bold uppercase tracking-wider text-xs transition-colors shadow-lg shadow-blue-950/50 flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <span>🔄</span>
                                    <span>{restoring ? 'Synchronizing Storage...' : 'Auto-Sync & Restore Missing Data'}</span>
                                </button>

                                <button
                                    onClick={handleExportEmergency}
                                    className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl font-bold text-[11px] transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <Icons.Download size={13} />
                                    <span>Export Emergency Raw JSON Backup</span>
                                </button>
                            </div>
                        </div>
                    ) : null}

                    {/* Safari / Android PWA Tip */}
                    {!isStandalone && (
                        <div className="p-3 rounded-xl bg-blue-950/30 border border-blue-500/20 text-[11px] text-blue-200 space-y-1">
                            <div className="font-bold flex items-center gap-1.5 text-blue-300">
                                <span>💡</span>
                                <span>Tip: Prevent Browser Data Purges</span>
                            </div>
                            <p className="leading-relaxed text-slate-300">
                                Mobile browsers (especially Safari iOS) may purge website storage after 7 days of inactivity. Installing StrengthOpti to your Home Screen protects your logs in a permanent app sandbox:
                            </p>
                            <ul className="list-disc pl-4 space-y-0.5 text-slate-400">
                                <li><strong>iOS Safari:</strong> Tap Share <span className="font-bold">⬆</span> &gt; <span className="text-white font-bold">Add to Home Screen</span>.</li>
                                <li><strong>Android Chrome:</strong> Tap Menu <span className="font-bold">⋮</span> &gt; <span className="text-white font-bold">Install App / Add to Home Screen</span>.</li>
                            </ul>
                        </div>
                    )}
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
