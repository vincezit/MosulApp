import React, { useState, useEffect, useCallback, useRef, useLayoutEffect, useMemo } from 'react';
import { SplashScreen } from '@capacitor/splash-screen';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Icons } from './components/Icons';
import { Dashboard } from './components/Dashboard';
import { OnboardingStep1, OnboardingStep2, OnboardingStep3 } from './components/Onboarding';
import { HistoryView } from './components/History';
import { Analytics } from './components/Analytics';
import { ProgramEditor } from './components/ProgramEditor';
import { SettingsView } from './components/SettingsView';
import { ReadinessModal } from './components/ReadinessModal';
import { generateHybridProgram } from './utils/engine';
import { getLiftKey, normalizeExerciseName, normalizeProgram, getExerciseMetadata, formatPace, calculateLoadFrom1RM, calculateE1RM, calculateSetStress, deriveExperienceLevel, calculateReadiness, getScheduleDay, calculateCurrent1RM, calculateCompetitiveBestSets, getInitialFatigueSensitivity, applyTaper, calculateOverloadIncrement, getLocalToday, toLocalDateStr, fromLocalDateStr, calculatePersonalizedK, calculateGeneticLimit, calculateCompetitive1RM, calculateOptimization1RM, updateRollingK, getExerciseDefaultK, getExerciseDefaultFatigueSensitivity, K_MODEL_VERSION } from './utils/helpers';
import {
    BIOLOGICAL_CONSTANTS,
    createPoolState,
    createBiologicalParams,
    hydrateBiologicalParams,
    advancePools,
    depletePoolsFromSet,
    applyReadinessToPools,
    projectPoolsToLegacyFatigue,
    liftPoolsFromLegacyFatigue,
    updateBiologicalParams,
    normalizePreferredRestSec
} from './utils/fatigue/biologicalBudgets';
import { processSession } from './utils/mhe/mheProgression.js';
import { compileStats, calculateTotalXP } from './utils/gamification';
import { calculateLevel } from './utils/XPUtils';
import { getCurrentLeagueTier } from './utils/leagueSystem';
import { Warehouse } from 'lucide-react';
import { hasSocialConsent as sharingAllowed, isCloudDeletionPending, hasPendingGymRemoval, publishStats, syncMyLeagueStanding, updateCloudProfileName, syncFriends, deleteCloudAccount, getIdentity, getLocalPubkey, syncFriendships, getPendingFriendRequests, respondFriendRequest, clearIdentityCache, prepareIdentityRestore, subscribeFriendRequests, getPendingCommunityExercises } from './utils/supabase';
import { GOALS, STRENGTH_TEMPLATES, CORE_EXERCISES } from './utils/constants';
import { isSimulatedPubkey } from './utils/simulatedLifters';
import { publicUrl } from './utils/publicUrl';
import { IS_DEMO_MODE as isDemoMode } from './utils/demoSandbox.js';
import { createDemoSeed } from './utils/demoSeed';

import { dbService } from './services/db';
import { RunTracker } from './components/RunTracker';
import { RunSummary } from './components/RunSummary';
import { backgroundRunner } from './utils/backgroundRunner';
import { AddExerciseModal } from './components/AddExerciseModal';
import { engineTelemetry } from './utils/engineTelemetry';
import { ExerciseLibrary } from './components/ExerciseLibrary';
import { CommunityView } from './components/Community';
import { ExerciseInfoModal } from './components/ExerciseInfoModal';
import { executeAutoAdvance } from './utils/sessionAutoAdvance';
import { replayAllTimeDependentState } from './utils/timeConsistentReplay';
import {
    resolveTargetSessionTimestamp,
    resolveHistoricalDateForDay,
    resolveCycleSlotForTemplate,
    swapCycleDays,
    prepareBackdatedSessionCommit
} from './utils/scheduleTimeUtils';
const AvatarStudioLab = import.meta.env.DEV
    ? React.lazy(() => import('./components/prototypes/AvatarStudioLab'))
    : null;
const ScoreFlightSkeleton = import.meta.env.DEV
    ? React.lazy(() => import('./components/prototypes/ScoreFlightSkeleton'))
    : null;
const Gym3DLab = import.meta.env.DEV
    ? React.lazy(() => import('./components/prototypes/Gym3DLab'))
    : null;
const MyGymTab = React.lazy(() => import('./components/Community/MyGymTab'));
const BiologicalDebugPanel = import.meta.env.DEV
    ? React.lazy(() => import('./components/dev/BiologicalDebugPanel'))
    : null;
import { SocialConsentModal } from './components/Community/SocialConsentModal';
import { FriendRequestModal } from './components/Community/FriendRequestModal';
import { AppModal } from './components/ui/AppModal';
import { Preferences } from '@capacitor/preferences';
import { storage } from './utils/storage';
import { createBackupJSON, MAX_BACKUP_BYTES, readBackupJSON, safeParseBackupJSON } from './utils/backupSecurity';
import { assertRestoreAllowed, recoverInterruptedRestore, restoreBackup } from './utils/backupRestore';
import { attachAgentBridge } from './utils/agentBridge';

function App() {
    const [isDbReady, setIsDbReady] = useState(false);
    const [dbError, setDbError] = useState(null);
    const [view, setView] = useState('dashboard');
    const [modalConfig, setModalConfig] = useState(null);

    // Standalone Dev Sandbox for Avatar Studio: ?lab=avatar (DEV ONLY)
    const [isAvatarLabOpen, setIsAvatarLabOpen] = useState(() => {
        try {
            return !!(import.meta.env.DEV && new URLSearchParams(window.location.search).get('lab') === 'avatar');
        } catch (e) {
            return false;
        }
    });

    // Standalone Dev Sandbox for Score Flight / Overtake Skeleton: ?lab=score or ?lab=rival (DEV ONLY)
    const [isScoreLabOpen, setIsScoreLabOpen] = useState(() => {
        try {
            const lab = new URLSearchParams(window.location.search).get('lab');
            return !!(import.meta.env.DEV && (lab === 'score' || lab === 'rival' || lab === 'skeleton'));
        } catch (e) {
            return false;
        }
    });

    // Standalone Dev Sandbox for 3D Equipment & Asset Lab: ?lab=3d or ?lab=equipment (DEV ONLY)
    const [isGym3DLabOpen, setIsGym3DLabOpen] = useState(() => {
        try {
            const lab = new URLSearchParams(window.location.search).get('lab');
            return !!(import.meta.env.DEV && (lab === '3d' || lab === 'equipment' || lab === 'gym3d'));
        } catch (e) {
            return false;
        }
    });

    // Standalone Dev Telemetry Drawer for Biological Budgets: ?lab=bio (DEV ONLY)
    const [isBioLabOpen, setIsBioLabOpen] = useState(() => {
        try {
            return !!(import.meta.env.DEV && new URLSearchParams(window.location.search).get('lab') === 'bio');
        } catch (e) {
            return false;
        }
    });


    const [logs, setLogs] = useState([]);
    const [historicalLogs, setHistoricalLogs] = useState([]); // Loaded on demand for Calendar/History
    const historicalLogsRef = useRef(historicalLogs);
    useLayoutEffect(() => { historicalLogsRef.current = historicalLogs; }, [historicalLogs]);
    const [editingDateStr, setEditingDateStr] = useState(null); // null in live Today mode; YYYY-MM-DD in Historical Edit Mode
    const editingDateStrRef = useRef(editingDateStr);
    useLayoutEffect(() => { editingDateStrRef.current = editingDateStr; }, [editingDateStr]);
    const [userStats, setUserStats] = useState(null); // Cached community stats
    const [user1RM, setUser1RM] = useState({});
    const [mheStates, setMheStates] = useState({});
    const [program, setProgram] = useState({});
    const programRef = useRef(program);
    useLayoutEffect(() => { programRef.current = program; }, [program]);
    const [currentDay, setCurrentDay] = useState(1);
    const [drafts, setDrafts] = useState({});
    const draftsRef = useRef(drafts);
    useLayoutEffect(() => { draftsRef.current = drafts; }, [drafts]);
    const logsRef = useRef(logs);
    useLayoutEffect(() => { logsRef.current = logs; }, [logs]);
    const prevSavedJsonRef = useRef({});
    const saveQueueRef = useRef(Promise.resolve());
    const exerciseLibraryDirtyRef = useRef(false);
    const [onboardingStep, setOnboardingStep] = useState(0);
    const [sessionId, setSessionId] = useState(null);
    const [kBase, setKBase] = useState(36); // Continuous Brzycki baseline (K=36)
    const [systemicFatigue, setSystemicFatigue] = useState({ peripheral: {}, cns: 0, axial: 0 });
    const [fatigueEnabled, setFatigueEnabled] = useState(true);
    const [weightSuggestionsEnabled, setWeightSuggestionsEnabled] = useState(true);
    const [preferredRestSec, setPreferredRestSec] = useState(null);
    const handleUpdatePreferredRest = useCallback((val) => {
        setPreferredRestSec(normalizePreferredRestSec(val));
    }, []);
    const [userName, setUserName] = useState("Lifter");
    const [userRunProfile, setUserRunProfile] = useState({ fiveKTime: 30, weeklyVol: 0, cs: 3.5 });
    const [goalDist, setGoalDist] = useState(10);
    const [allowUltra, setAllowUltra] = useState(false);
    const [peakDate, setPeakDate] = useState(null);
    const [peakType, setPeakType] = useState("strength");
    const [priorities, setPriorities] = useState(null);
    const [programPhase, setProgramPhase] = useState("Build");
    const [programFocus, setProgramFocus] = useState("Volume");
    const [expLevel, setExpLevel] = useState("int");
    const [userAge, setUserAge] = useState(25);
    const [userSex, setUserSex] = useState('M');
    const [trueDay, setTrueDay] = useState(1); // The "Actual" progress day for Today
    const [fatigueParams, setFatigueParams] = useState({ sensitivity: 0.02, errorAcc: 0, updateCount: 0 });
    const [fatiguePools, setFatiguePools] = useState(() => createPoolState());
    const [biologicalParams, setBiologicalParams] = useState(() => createBiologicalParams());
    const [lastFatigueTimestamp, setLastFatigueTimestamp] = useState(() => Date.now());
    const fatiguePoolsRef = useRef(fatiguePools);
    const biologicalParamsRef = useRef(biologicalParams);
    const lastFatigueTimestampRef = useRef(lastFatigueTimestamp);
    const handleUpdateBiologicalParams = useCallback((valOrUpdater) => {
        setBiologicalParams(prev => {
            const next = typeof valOrUpdater === 'function' ? valOrUpdater(prev) : valOrUpdater;
            biologicalParamsRef.current = next;
            return next;
        });
    }, []);
    const handleDevResetBio = import.meta.env.DEV
        ? (mode = 'all') => {
            if (mode === 'params' || mode === 'all') {
                const freshBio = createBiologicalParams();
                biologicalParamsRef.current = freshBio;
                setBiologicalParams(freshBio);
            }
            if (mode === 'pools' || mode === 'all') {
                const freshPools = createPoolState();
                const nowTs = Date.now();
                fatiguePoolsRef.current = freshPools;
                lastFatigueTimestampRef.current = nowTs;
                setFatiguePools(freshPools);
                setSystemicFatigue({ peripheral: {}, cns: 0, axial: 0 });
                setLastFatigueTimestamp(nowTs);
            }
        }
        : undefined;
    const [lifetimeStats, setLifetimeStats] = useState({}); // Optimised "Best Sets" storage
    const [peakXP, setPeakXP] = useState(0); // High-water mark for XP

    const user1RMRef = useRef(user1RM);
    const mheStatesRef = useRef(mheStates);
    const lifetimeStatsRef = useRef(lifetimeStats);
    const userRunProfileRef = useRef(userRunProfile);
    const userStatsRef = useRef(userStats);
    const peakXPRef = useRef(peakXP);
    const expLevelRef = useRef(expLevel);
    const trueDayRef = useRef(trueDay);
    const currentDayRef = useRef(currentDay);

    // Sync Refs immediately on every render to ensure callbacks have access to latest data
    useLayoutEffect(() => {
        user1RMRef.current = user1RM;
        mheStatesRef.current = mheStates;
        lifetimeStatsRef.current = lifetimeStats;
        userRunProfileRef.current = userRunProfile;
        fatiguePoolsRef.current = fatiguePools;
        biologicalParamsRef.current = biologicalParams;
        lastFatigueTimestampRef.current = lastFatigueTimestamp;
        userStatsRef.current = userStats;
        peakXPRef.current = peakXP;
        expLevelRef.current = expLevel;
        trueDayRef.current = trueDay;
        currentDayRef.current = currentDay;
    }, [user1RM, mheStates, lifetimeStats, userRunProfile, fatiguePools, biologicalParams, lastFatigueTimestamp, userStats, peakXP, expLevel, trueDay, currentDay]);

    // Endurance Progression Hook
    const [endurancePhase, setEndurancePhase] = useState("base");
    const [showTempoPrompt, setShowTempoPrompt] = useState(false);


    const [userBodyweight, setUserBodyweight] = useState(null);
    const [exerciseLibrary, setExerciseLibrary] = useState(CORE_EXERCISES); // [{name, category, source}]
    const [programDraft, setProgramDraft] = useState({}); // Tracks unsaved ProgramEditor state per day
    const [dailyReadiness, setDailyReadiness] = useState(null);
    const dailyReadinessRef = useRef(dailyReadiness);
    const fatigueEnabledRef = useRef(fatigueEnabled);
    useLayoutEffect(() => {
        dailyReadinessRef.current = dailyReadiness;
        fatigueEnabledRef.current = fatigueEnabled;
    }, [dailyReadiness, fatigueEnabled]);
    const [showReadinessModal, setShowReadinessModal] = useState(false);
    const [showRunTracker, setShowRunTracker] = useState(false);
    const [showRunSummary, setShowRunSummary] = useState(false);
    const [lastRunData, setLastRunData] = useState(null);
    const [showAddExerciseModal, setShowAddExerciseModal] = useState(false);
    const [addingExerciseDayId, setAddingExerciseDayId] = useState(null);
    const [addingExerciseIsSession, setAddingExerciseIsSession] = useState(false);
    const [isLoaded, setIsLoaded] = useState(false);
    const [friends, setFriends] = useState([]);
    const [friendsStats, setFriendsStats] = useState({}); // Lifted from CommunityView for post-workout rankings
    const [viewingFriendGym, setViewingFriendGym] = useState(null);
    const [pendingFriendRequests, setPendingFriendRequests] = useState([]);
    const [acceptedPubkeys, setAcceptedPubkeys] = useState([]);
    const [pendingOutbound, setPendingOutbound] = useState([]);
    const [dismissedRequestIds, setDismissedRequestIds] = useState(new Set());
    const [pendingJuryCount, setPendingJuryCount] = useState(0);
    const [communityInitialTab, setCommunityInitialTab] = useState(null);
    const lastPublishedRef = useRef(null); // Track last publish to avoid spammingRelays
    const lastLeagueSyncedFpRef = useRef(null); // Track last league_standings sync to prevent Realtime feedback loops
    const [infoExercise, setInfoExercise] = useState(null); // {name, instructions}
    const [dbConsent, setDbConsent] = useState(false);
    const [dbConsentVersion, setDbConsentVersion] = useState(1);
    const [hasSeenLibrary, setHasSeenLibrary] = useState(false);
    const [hasSocialConsent, setHasSocialConsent] = useState(false);
    const [deletionPending, setDeletionPending] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [lastAdvanceDate, setLastAdvanceDate] = useState(null); // ISO Date String YYYY-MM-DD
    const lastAdvanceDateRef = useRef(lastAdvanceDate);
    useLayoutEffect(() => { lastAdvanceDateRef.current = lastAdvanceDate; }, [lastAdvanceDate]);
    const [lastRestDayXPDate, setLastRestDayXPDate] = useState(() => {
        try {
            return localStorage.getItem('pwa_last_rest_xp_date') || null;
        } catch (e) {
            return null;
        }
    });
    const [disableDailyCheckin, setDisableDailyCheckin] = useState(false);
    const [autoAdvanceNotification, setAutoAdvanceNotification] = useState(null);

    useEffect(() => {
        if (!autoAdvanceNotification) return;
        const timer = setTimeout(() => setAutoAdvanceNotification(null), 6500);
        return () => clearTimeout(timer);
    }, [autoAdvanceNotification]);

    // Keep app awake globally to prevent suspension on mobile
    useEffect(() => {
        const initAwake = async () => {
            try {
                await KeepAwake.keepAwake();
            } catch (e) {
                console.error("Failed to keep awake:", e);
            }
        };
        initAwake();

        // Request persistent storage to prevent Chrome Android & Safari from aggressively clearing IndexedDB/LocalStorage
        if (navigator.storage) {
            if (navigator.storage.persisted) {
                navigator.storage.persisted().then(isPersisted => {
                    console.log(`PWA: Storage persistence is currently ${isPersisted ? 'ACTIVE' : 'INACTIVE'}`);
                    if (!isPersisted && navigator.storage.persist) {
                        navigator.storage.persist().then(granted => {
                            console.log(`PWA: Persistent storage request result: ${granted ? 'GRANTED' : 'DENIED'}`);
                        }).catch(e => console.error("PWA: Failed to request persistent storage:", e));
                    }
                }).catch(e => console.error("PWA: Failed to check storage persistence:", e));
            } else if (navigator.storage.persist) {
                navigator.storage.persist().then(granted => {
                    console.log(`PWA: Persistent storage ${granted ? 'granted' : 'denied'}`);
                }).catch(e => console.error("PWA: Failed to request persistent storage:", e));
            }
        }

        // Clean up legacy vault authentication
        try {
            localStorage.removeItem('pwa_vault_auth');
        } catch (e) { }

        // PWA: Listen for controllerchange to reload the page when a new Service Worker is activated.
        // This ensures the user is always on the latest version after a background or forced update.
        if (!isDemoMode && 'serviceWorker' in navigator) {
            const handleControllerChange = () => {
                console.log("PWA: Service Worker Controller changed. Reloading...");
                window.location.reload();
            };
            navigator.serviceWorker.addEventListener('controllerchange', handleControllerChange);
            return () => navigator.serviceWorker.removeEventListener('controllerchange', handleControllerChange);
        }
    }, []);

    const handleReset = () => {
        if (isDemoMode) {
            setModalConfig({
                title: "DEMO MODE",
                description: "Account deletion and data wipe are disabled in the interactive walkthrough preview.",
                type: "info",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
            return;
        }
        setModalConfig({
            title: "DELETE ACCOUNT & WIPE ALL DATA",
            description: "Are you SURE? This will permanently delete your workout logs, personal PRs, and completely erase your cloud profile and account from the community network! Export a backup first if you wish to keep your data.",
            type: "danger",
            confirmText: "WIPE & DELETE ALL",
            cancelText: "CANCEL",
            onConfirm: async () => {
                setModalConfig(null);
                if (window.isResetting) return;
                window.isResetting = true;
                let deleted = false;
                setHasSocialConsent(false);
                setDeleting(true);
                try {
                    await saveQueueRef.current;
                    deleted = await deleteCloudAccount();
                    setDeletionPending(!deleted);
                    if (!deleted) throw new Error('Pending account deletion');
                    await dbService.resetDatabase();
                    await storage.remove();
                    await Preferences.clear();
                    localStorage.clear();
                    sessionStorage.clear();
                    window.location.reload();
                } catch {
                    window.isResetting = false;
                    setDeleting(false);
                    setModalConfig({
                        title: deleted ? 'Device reset incomplete' : 'Deletion pending',
                        description: deleted
                            ? 'The cloud step finished. Local cleanup failed. Retry Delete Account & Wipe All Data.'
                            : 'Sharing is off. Your training data and recovery details were kept. Connect to the internet and retry Delete Account & Wipe All Data.',
                        type: 'danger', confirmText: 'OK', onConfirm: () => setModalConfig(null)
                    });
                }
            }
        });
    };

    const handleRecalibrateEngine = () => {
        setModalConfig({
            title: "RECALIBRATE ENGINE LIMITS",
            description: "This will reset your engine's genetic limits (Smax) for all exercises to the new population-level data. Your personal performance history (logs) will be preserved, but the engine will 're-learn' your ceiling based on the latest demographics CSV. Continue?",
            type: "warning",
            confirmText: "RECALIBRATE",
            cancelText: "CANCEL",
            onConfirm: async () => {
                setModalConfig(null);
                try {
                    const newMheStates = {};
                    Object.keys(mheStates).forEach(key => {
                        const state = mheStates[key];
                        newMheStates[key] = {
                            ...state,
                            observations: [],
                            sPrior: undefined,
                            globSmax: undefined,
                            globK: undefined,
                            phase: 'linear'
                        };
                    });

                    setMheStates(newMheStates);
                    await dbService.saveSetting('mheStates', newMheStates);

                    const rebuilt1RM = calculateCurrent1RM(logs, {});
                    setUser1RM(rebuilt1RM);
                    await dbService.saveSetting('user1RM', rebuilt1RM);

                    setModalConfig({
                        title: "RECALIBRATION COMPLETE",
                        description: "Engine recalibrated successfully! Your accessory PRs have been rebuilt from your clean history.",
                        type: "success",
                        confirmText: "OK",
                        cancelText: null,
                        onConfirm: () => setModalConfig(null)
                    });
                } catch (e) {
                    console.error("Recalibration failed:", e);
                    setModalConfig({
                        title: "RECALIBRATION FAILED",
                        description: "Recalibration failed: " + e.message,
                        type: "danger",
                        confirmText: "OK",
                        cancelText: null,
                        onConfirm: () => setModalConfig(null)
                    });
                }
            }
        });
    };

    const handleErase1eRMHistory = async () => {
        try {
            const empty1RM = { squat: 0, bench: 0, deadlift: 0 };
            const emptyMhe = {};
            const emptyLifetime = {};

            setUser1RM(empty1RM);
            user1RMRef.current = empty1RM;

            setMheStates(emptyMhe);
            mheStatesRef.current = emptyMhe;

            setLifetimeStats(emptyLifetime);
            lifetimeStatsRef.current = emptyLifetime;

            await dbService.saveSetting('user1RM', empty1RM);
            await dbService.saveSetting('mheStates', emptyMhe);
            await dbService.saveSetting('lifetimeStats', emptyLifetime);

            await saveData({
                user1RM: empty1RM,
                mheStates: emptyMhe,
                lifetimeStats: emptyLifetime
            });

            setModalConfig({
                title: "1eRM HISTORY ERASED",
                description: "1eRM history, MHE baselines, and PR records have been completely erased. All other data (logs, program, profile) remains intact.",
                type: "success",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        } catch (e) {
            console.error("Failed to erase 1eRM history:", e);
            setModalConfig({
                title: "ERASE FAILED",
                description: "Failed to erase 1eRM history: " + e.message,
                type: "danger",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    const handleApplyOutlierFixes = async (newUser1RM, outlierTimestamps, rawCorrections = {}) => {
        try {
            // 1. Update user1RM with the cleaned values
            setUser1RM(newUser1RM);
            user1RMRef.current = newUser1RM;
            await dbService.saveSetting('user1RM', newUser1RM);

            // 2. Update lifetimeStats (Brzycki competitive PRs) for each corrected exercise
            let nextLifetimeStats = { ...lifetimeStatsRef.current };
            for (const [key, corr] of Object.entries(rawCorrections)) {
                const competitiveE1RM = calculateCompetitive1RM(corr.weight, corr.reps);
                nextLifetimeStats[key] = {
                    e1rm: Math.round(competitiveE1RM * 10) / 10,
                    weight: corr.weight,
                    reps: corr.reps,
                    date: Date.now()
                };
            }
            lifetimeStatsRef.current = nextLifetimeStats;
            setLifetimeStats(nextLifetimeStats);
            await dbService.saveSetting('lifetimeStats', nextLifetimeStats);

            // 3. Reset MHE states for affected exercises — seed with synthetic observations
            //    instead of nuking history, so the solver has a stable baseline to extrapolate from.
            const affectedKeys = new Set();
            logs.forEach(l => {
                if (outlierTimestamps.has(l.timestamp)) {
                    affectedKeys.add(getLiftKey(l.exercise));
                }
            });

            const newMheStates = { ...mheStates };
            affectedKeys.forEach(key => {
                const calibratedE1RM = newUser1RM[key] || 0;
                if (calibratedE1RM > 0) {
                    // Seed 3 synthetic observations at the calibrated value
                    // This gives the dual-pipeline solver a clean linear baseline
                    // that will transition naturally as real data flows in.
                    newMheStates[key] = {
                        ...(newMheStates[key] || {}),
                        observations: [
                            { t: 0, z: calibratedE1RM },
                            { t: 1, z: calibratedE1RM },
                            { t: 2, z: calibratedE1RM }
                        ],
                        sPrior: calibratedE1RM, // Anchor global pipeline
                        globSmax: undefined,     // Let solver re-derive ceiling
                        globK: undefined,        // Let solver re-derive rate
                        phase: 'linear'          // Restart phase machine
                    };
                } else {
                    // No calibrated value — full reset
                    newMheStates[key] = {
                        ...(newMheStates[key] || {}),
                        observations: [],
                        sPrior: undefined,
                        globSmax: undefined,
                        globK: undefined,
                        phase: 'linear'
                    };
                }
            });
            setMheStates(newMheStates);
            mheStatesRef.current = newMheStates;
            await dbService.saveSetting('mheStates', newMheStates);

            // 4. Persist all changes atomically
            saveData({ user1RM: newUser1RM, mheStates: newMheStates, lifetimeStats: nextLifetimeStats });

            setModalConfig({
                title: "OUTLIERS RECALIBRATED",
                description: `Outlier corrections applied! ${affectedKeys.size} exercise(s) recalibrated. Your next workout will use the corrected baselines.`,
                type: "success",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        } catch (e) {
            console.error('Outlier fix failed:', e);
            setModalConfig({
                title: "CORRECTIONS FAILED",
                description: 'Failed to apply corrections: ' + e.message,
                type: "danger",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    // DB Initialization Effect
    useEffect(() => {
        const init = async () => {
            try {
                // If already ready, skip
                if (isDemoMode || isDbReady) return;

                // Timeout promise (extended to 15s to prevent premature failure on slow mobile devices)
                const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error("Init Timeout")), 15000));

                await Promise.race([dbService.init(), timeout]);
                await recoverInterruptedRestore({
                    db: dbService, preferences: Preferences, storage, local: localStorage
                });
                setIsDbReady(true);
            } catch (e) {
                console.error("App: DB Init Failed", e);
                setDbError(e.message);
                if ((await Preferences.get({ key: 'backup_restore_pending' }).catch(() => ({ value: 'true' }))).value === 'true') return;
                // Force ready anyway to load UI (will fail on queries but at least not white screen)
                setIsDbReady(true);
            }
        };
        init();
    }, []);

    // Listen for same-origin walkthrough navigation commands when embedded in walkthrough.html
    useEffect(() => {
        if (!isDemoMode || typeof window === 'undefined') return;
        const allowedViews = new Set(['dashboard', 'program', 'analytics', 'gym', 'community', 'settings', 'history']);
        const onMessage = (event) => {
            if (event.source !== window.parent || event.origin !== window.location.origin) return;
            const msg = event.data;
            if (msg?.type === 'WALKTHROUGH_NAV' && allowedViews.has(msg.view)) {
                setViewingFriendGym(null);
                setView(msg.view);
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [isDemoMode]);

    // Load Data Effect (only runs when Db is ready)
    useEffect(() => {
        if (isDemoMode) {
            if (isDbReady) return;
            const seed = createDemoSeed();
            dbService.seed(seed.logs);
            setUserName(seed.userName);
            setUserBodyweight(seed.userBodyweight);
            setUserAge(seed.userAge);
            setUserSex(seed.userSex);
            setExpLevel(seed.expLevel);
            setKBase(seed.kBase);
            setCurrentDay(seed.currentDay);
            setTrueDay(seed.trueDay);
            setOnboardingStep(0);
            setProgram(seed.program);
            setLogs(seed.logs);
            setHistoricalLogs(seed.logs);
            setUser1RM(seed.user1RM);
            setMheStates(seed.mheStates);
            setFatiguePools(seed.fatiguePools);
            setBiologicalParams(seed.biologicalParams);
            setLastFatigueTimestamp(seed.lastFatigueTimestamp);
            setSystemicFatigue(projectPoolsToLegacyFatigue(seed.fatiguePools));
            setUserRunProfile(seed.userRunProfile);
            setPeakXP(seed.peakXP);
            setLifetimeStats(seed.lifetimeStats);
            setHasSocialConsent(false);
            setIsDbReady(true);
            setIsLoaded(true);
            return;
        }
        if (!isDbReady) return;

        let isMounted = true;

        const loadData = async () => {
            try {
                // Initialize consent checking
                const [sharing, pending] = await Promise.all([sharingAllowed(), isCloudDeletionPending()]);
                if (isMounted) {
                    setHasSocialConsent(sharing);
                    setDeletionPending(pending);
                }

                // Ensure DB is truly opened
                if (!isDbReady) return;

                // Load Data from SQLite
                // 1. Settings & Profile
                const keys = [
                    'user1RM', 'mheStates', 'program', 'currentDay', 'trueDay', 'drafts', 'onboardingStep',
                    'kBase', 'systemicFatigue', 'userName', 'userRunProfile', 'goalDist',
                    'allowUltra', 'peakDate', 'peakType', 'priorities', 'programPhase',
                    'programFocus', 'expLevel', 'userBodyweight', 'dailyReadiness',
                    'fatigueParams', 'biologicalParams', 'fatiguePools', 'lastFatigueTimestamp', 'friends', 'lifetimeStats', 'lifetimeStatsVersion', 'dbConsent', 'dbConsentVersion',
                    'hasSeenLibrary', 'sessionId', 'lastAdvanceDate', 'lastRestDayXPDate', 'endurancePhase',
                    'userAge', 'userSex', 'fatigueEnabled', 'weightSuggestionsEnabled', 'preferredRestSec', 'peakXP'
                ];

                // [PERF:BATCH_LOAD] Attempt single-query batch settings load first (1 bridge call instead of 37)
                let data = {};
                try {
                    if (typeof dbService.getAllSettings === 'function') {
                        data = await dbService.getAllSettings() || {};
                    }
                } catch (batchErr) {
                    console.warn("App: getAllSettings failed, falling back to sequential key reads", batchErr);
                    data = {};
                }

                // If getAllSettings returned empty or failed, use sequential fallback for requested keys
                if (!data || Object.keys(data).length === 0) {
                    for (const k of keys) {
                        try {
                            const val = await dbService.getSetting(k);
                            if (val !== null && val !== undefined) data[k] = val;
                        } catch (e) {
                            if (e instanceof SyntaxError) {
                                console.warn(`App: Corrupted JSON for key ${k}, treating as null.`);
                            } else {
                                console.warn(`App: Database read failed for ${k}: ${e.message}`);
                            }
                        }
                    }
                }

                // Seed prevSavedJsonRef so initial saveData does not re-save clean data
                Object.entries(data).forEach(([k, v]) => {
                    try { prevSavedJsonRef.current[k] = JSON.stringify(v); } catch { }
                });

                // [PERSISTENCE FIX] Priority 1: localStorage Mirror (Synchronous/Fast)
                const lsSessionId = localStorage.getItem('pwa_session_id');
                const lsCurrentDay = localStorage.getItem('pwa_current_day');
                const lsTrueDay = localStorage.getItem('pwa_true_day');
                const lsOnboarding = localStorage.getItem('pwa_onboarding_step');

                if (lsSessionId) setSessionId(Number(lsSessionId));
                else if (data.sessionId) setSessionId(data.sessionId);
                else setSessionId(Date.now());


                console.log("App: Keys found in SQLite:", Object.keys(data));

                // 2. Logs
                let allLogs = [];
                try {
                    // Load all historical logs for complete lifetime XP, PR tracking, and lifetime volume
                    allLogs = await dbService.getAllLogs();
                } catch (e) {
                    console.error("Failed to load all logs, falling back to date range", e);
                    try {
                        const endOfDay = new Date();
                        endOfDay.setHours(23, 59, 59, 999);
                        allLogs = await dbService.getLogsByDateRange(0, endOfDay.getTime());
                    } catch (e2) {
                        console.error("Failed to load fallback logs", e2);
                    }
                }

                // [DATA RECOVERY & SELF-HEALING] If DB returned 0 logs, check if LocalStorage has backup logs!
                if (!allLogs || allLogs.length === 0) {
                    try {
                        const lsLogs = localStorage.getItem('pwa_logs_backup');
                        if (lsLogs) {
                            const parsedLogs = JSON.parse(lsLogs);
                            if (Array.isArray(parsedLogs) && parsedLogs.length > 0) {
                                console.warn(`App: IndexedDB had 0 logs! Restoring ${parsedLogs.length} logs from localStorage backup.`);
                                allLogs = parsedLogs;
                                // Asynchronously write restored logs back into IndexedDB
                                for (const log of parsedLogs) {
                                    dbService.saveLog(log).catch(err => console.error("Self-healing log save error:", err));
                                }
                            }
                        }
                    } catch (e) { console.error("LS logs self-heal failed", e); }
                } else {
                    // If DB successfully returned logs, update the LocalStorage rolling backup (200 most recent logs)
                    try {
                        const recentLogs = [...allLogs].sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0)).slice(0, 200);
                        localStorage.setItem('pwa_logs_backup', JSON.stringify(recentLogs));
                    } catch (e) { /* ignore quota */ }
                }

                // DEDUPLICATE EXISTING LOGS: Purge any duplicate exercise/day/session records
                if (allLogs && allLogs.length > 0) {
                    const seenMap = new Map();
                    const uniqueLogs = [];
                    const duplicateIdsToDelete = [];

                    allLogs.forEach(l => {
                        if (l.exercise && l.sessionId && l.programDay != null) {
                            const normEx = (l.exercise || '').trim().toLowerCase();
                            const key = `${normEx}_${String(l.programDay)}_${String(l.sessionId)}`;
                            if (seenMap.has(key)) {
                                const existing = seenMap.get(key);
                                // Prefer committed log or higher timestamp
                                if (l.status === 'committed' && existing.status !== 'committed') {
                                    if (existing.id) duplicateIdsToDelete.push(existing.id);
                                    seenMap.set(key, l);
                                    const idx = uniqueLogs.indexOf(existing);
                                    if (idx !== -1) uniqueLogs[idx] = l;
                                } else {
                                    if (l.id) duplicateIdsToDelete.push(l.id);
                                }
                            } else {
                                seenMap.set(key, l);
                                uniqueLogs.push(l);
                            }
                        } else {
                            uniqueLogs.push(l);
                        }
                    });

                    if (duplicateIdsToDelete.length > 0) {
                        console.warn(`App: Detected and purged ${duplicateIdsToDelete.length} duplicate logs from database`);
                        duplicateIdsToDelete.forEach(id => {
                            if (dbService.deleteLogById) {
                                dbService.deleteLogById(id).catch(() => { });
                            }
                        });
                    }
                    allLogs = uniqueLogs;
                }

                // AUTO-RECOVER orphaned pending logs from killed sessions
                const orphaned = allLogs.filter(l => l.status === 'pending');
                if (orphaned.length > 0) {
                    for (const log of orphaned) {
                        try { await dbService.saveLog({ ...log, status: 'committed' }); } catch (e) { /* ignore */ }
                    }
                    allLogs = allLogs.map(l => l.status === 'pending' ? { ...l, status: 'committed' } : l);
                }

                allLogs = allLogs.map(l => ({ ...l, exercise: normalizeExerciseName(l.exercise) }));
                setLogs(allLogs);

                // 2b. User Stats (Community)
                // [PERF] Removed load-time compileStats — reactive useEffect handles it once state is set
                let savedStats = null;
                try {
                    savedStats = await dbService.getStats();
                    if (savedStats) {
                        const now = new Date();
                        const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
                        if (savedStats.currentMonth?.monthId && savedStats.currentMonth.monthId !== currentMonthId) {
                            // Rollover to new calendar month: archive completed month into lastMonth and reset current month to 0
                            savedStats = {
                                ...savedStats,
                                lastMonth: { ...savedStats.currentMonth },
                                currentMonth: {
                                    monthId: currentMonthId,
                                    powerScore: 0,
                                    tonnage: 0,
                                    workouts: 0,
                                    hardSets: 0,
                                    endurancePts: 0,
                                    skips: 0,
                                    adherence: 100
                                },
                                powerScore: 0,
                                monthlyPowerScore: 0,
                                hardSets: 0,
                                endurancePts: 0
                            };
                            try { await dbService.updateStats(savedStats); } catch (e) { }
                        }
                        setUserStats(savedStats);
                    }
                } catch (e) { console.error("Failed to load user stats", e); }

                // 3. Exercises
                let savedExercises = [];
                try {
                    savedExercises = await dbService.getExercises();
                } catch (e) { console.error("Failed to load exercises", e); }

                const libraryMap = new Map(CORE_EXERCISES.map(ex => [ex.name, ex]));
                savedExercises.forEach(ex => {
                    try {
                        const exData = JSON.parse(ex.data || '{}');
                        const coreEx = libraryMap.get(ex.name) || {};
                        // Merge: Core (Fallback) <- Data (User/Override)
                        libraryMap.set(ex.name, {
                            ...coreEx,
                            ...exData,
                            name: ex.name,
                            category: ex.category || coreEx.category,
                            bodyPart: ex.bodyPart || coreEx.bodyPart,
                            source: exData.source || coreEx.source || 'core'
                        });
                    } catch (e) { console.error(e); }
                });
                setExerciseLibrary(Array.from(libraryMap.values()));


                // Set States with localStorage backup recovery for extra safety against PWA update glitches
                console.log("App: Loaded Data from DB:", data);

                let programData = data.program;
                if (!programData || Object.keys(programData).length === 0) {
                    try {
                        const lsBackup = localStorage.getItem('pwa_program_backup');
                        if (lsBackup) {
                            programData = JSON.parse(lsBackup);
                            console.log("App: Recovered program from localStorage backup");
                        }
                    } catch (e) { console.error("LS Program Recovery Error", e); }
                }

                let friendsData = data.friends;
                if (!friendsData || !Array.isArray(friendsData) || friendsData.length === 0) {
                    try {
                        const lsBackup = localStorage.getItem('pwa_friends_backup');
                        if (lsBackup) {
                            friendsData = JSON.parse(lsBackup);
                            console.log("App: Recovered friends list from localStorage backup");
                        }
                    } catch (e) { console.error("LS Friends Recovery Error", e); }
                }

                if (!friendsData || !Array.isArray(friendsData)) {
                    friendsData = [];
                } else {
                    friendsData = friendsData.map(f => ({
                        ...f,
                        status: f?.status || 'accepted'
                    }));
                }

                let user1RMData = data.user1RM;
                if (!user1RMData || Object.keys(user1RMData).length === 0) {
                    try {
                        const lsBackup = localStorage.getItem('pwa_user1rm_backup');
                        if (lsBackup) {
                            user1RMData = JSON.parse(lsBackup);
                            console.log("App: Recovered user1RM from localStorage backup");
                        }
                    } catch (e) { console.error("LS user1RM Recovery Error", e); }
                }

                let lifetimeStatsData = data.lifetimeStats;
                if (!lifetimeStatsData || Object.keys(lifetimeStatsData).length === 0) {
                    try {
                        const lsBackup = localStorage.getItem('pwa_lifetime_stats_backup');
                        if (lsBackup) {
                            lifetimeStatsData = JSON.parse(lsBackup);
                            console.log("App: Recovered lifetimeStats from localStorage backup");
                        }
                    } catch (e) { console.error("LS lifetimeStats Recovery Error", e); }
                }

                setUser1RM(user1RMData || {});
                const isBioV2ForMhe = data.biologicalParams?.modelVersion === BIOLOGICAL_CONSTANTS.MODEL_VERSION;
                const cleanMheStates = {};
                if (data.mheStates && typeof data.mheStates === 'object') {
                    for (const [mKey, mVal] of Object.entries(data.mheStates)) {
                        if (mVal && typeof mVal === 'object') {
                            let sanitizedMhe = isBioV2ForMhe ? { ...mVal } : (() => {
                                const { fatigue_eta: _dropEta, ...restMhe } = mVal;
                                return restMhe;
                            })();
                            if (sanitizedMhe.k_model_v !== K_MODEL_VERSION) {
                                delete sanitizedMhe.k_pers;
                                delete sanitizedMhe.k_confidence;
                                delete sanitizedMhe.k_samples;
                                delete sanitizedMhe.meanSampleK;
                            }
                            cleanMheStates[mKey] = sanitizedMhe;
                        }
                    }
                }
                setMheStates(cleanMheStates);
                setLifetimeStats(lifetimeStatsData || {});
                lifetimeStatsRef.current = lifetimeStatsData || {};
                setProgram(normalizeProgram(programData || {}));

                let recoveredDay = data.currentDay;
                if (recoveredDay === undefined || recoveredDay === null) {
                    try {
                        const lsDay = localStorage.getItem('pwa_current_day');
                        if (lsDay) recoveredDay = Number(lsDay);
                    } catch (e) { console.error("LS currentDay Recovery Error", e); }
                }
                setCurrentDay(recoveredDay || 1);
                let resolvedPeakXP = 0;
                if (allLogs && allLogs.length > 0) {
                    let lsPeakXP = 0;
                    try {
                        lsPeakXP = Number(localStorage.getItem('pwa_peak_xp') || 0);
                    } catch (e) { }
                    const rawPeakXP = Math.max(
                        Number(data.peakXP) || 0,
                        Number(savedStats?.peakXP) || 0,
                        Number(savedStats?.xp) || 0,
                        lsPeakXP
                    );
                    // O(1) Fast-Path: 1 workout cannot physically yield > 2,000 XP.
                    // If rawPeakXP is within the plausible ceiling based solely on log count,
                    // it is completely valid and we bypass history scanning entirely on boot!
                    const theoreticalMaxXP = allLogs.length * 2000 + 1000;
                    if (rawPeakXP <= theoreticalMaxXP) {
                        resolvedPeakXP = rawPeakXP;
                    } else {
                        // ONLY on impossible zombie carryover do we scan history to self-heal:
                        const groundTruthXP = calculateTotalXP(allLogs, user1RMData || {});
                        console.warn(`[XP AUDIT] loadData: Detected impossible peakXP carryover (${rawPeakXP}) for ${allLogs.length} logs (ground truth: ${groundTruthXP}). Self-healing.`);
                        resolvedPeakXP = groundTruthXP;
                        try {
                            localStorage.setItem('pwa_peak_xp', String(groundTruthXP));
                            localStorage.setItem('pwa_total_xp', String(groundTruthXP));
                        } catch (e) { }
                        dbService.saveSetting('peakXP', groundTruthXP).catch(() => { });
                        if (savedStats) {
                            savedStats.xp = groundTruthXP;
                            savedStats.peakXP = groundTruthXP;
                            dbService.updateStats(savedStats).catch(() => { });
                        }
                    }
                } else {
                    // 0 logs: Fresh account, reset, or brand new install. Zero out any zombie keys.
                    resolvedPeakXP = 0;
                    try {
                        localStorage.removeItem('pwa_peak_xp');
                        localStorage.removeItem('pwa_total_xp');
                        localStorage.removeItem('pwa_lifetime_stats_backup');
                    } catch (e) { }
                    dbService.saveSetting('peakXP', 0).catch(() => { });
                    if (savedStats) {
                        savedStats.xp = 0;
                        savedStats.peakXP = 0;
                        dbService.updateStats(savedStats).catch(() => { });
                    }
                }
                setPeakXP(resolvedPeakXP);

                // Smarter Onboarding Check: Resumable logic with Anti-Overwrite Guard
                const hasProgram = programData && Object.keys(programData).length > 0;
                const hasLogs = allLogs && allLogs.length > 0;
                const has1RM = user1RMData && Object.keys(user1RMData).some(k => Number(user1RMData[k]) > 0);
                const isExistingUser = hasProgram || hasLogs || has1RM;

                let step = data.onboardingStep !== undefined ? data.onboardingStep : (lsOnboarding !== null ? Number(lsOnboarding) : undefined);

                // CRITICAL FIX: If user already has a program, logs, or 1RM lifts, NEVER trap them in Onboarding Step 1!
                if (isExistingUser && (step === 1 || step === undefined || step === null)) {
                    console.log("App: Existing user detected (has program/logs/1RM). Bypassing Step 1 -> Dashboard (0)");
                    step = 0;
                    try {
                        localStorage.setItem('pwa_onboarding_step', '0');
                        dbService.saveSetting('onboardingStep', 0).catch(() => { });
                    } catch (e) { }
                } else if (step === undefined || step === null) {
                    console.log("App: No onboardingStep found, checking profile...");
                    // If we have a program, we are definitely done -> Dashboard (0)
                    if (hasProgram) {
                        step = 0;
                    }
                    // If we have 1RM but no program, we likely finished Step 1 -> Step 2
                    else if (has1RM) {
                        step = 2;
                    }
                    // Default to Step 1
                    else {
                        step = 1;
                    }
                }

                console.log(`App: Selected Onboarding Step: ${step}`);
                setOnboardingStep(Number(step));

                setKBase(data.kBase || 34);
                const loadedLegacyFatigue = data.systemicFatigue || { peripheral: {}, cns: 0, axial: 0 };
                const isBioV2 = data.biologicalParams?.modelVersion === BIOLOGICAL_CONSTANTS.MODEL_VERSION;
                const loadedBioParams = hydrateBiologicalParams(data.biologicalParams);
                let restoredPools = isBioV2
                    ? (data.fatiguePools
                        ? createPoolState(data.fatiguePools)
                        : liftPoolsFromLegacyFatigue(loadedLegacyFatigue))
                    : createPoolState();
                const nowMs = Date.now();
                const prevTs = Number(data.lastFatigueTimestamp || 0);
                const bioPoolsAlreadyDecayedByWallClock = isBioV2 && prevTs > 0 && nowMs > prevTs;
                const bioPoolsCoveredByTimestamp = isBioV2 && prevTs > 0;
                if (bioPoolsAlreadyDecayedByWallClock) {
                    const elapsedSec = Math.min(14 * 86400, (nowMs - prevTs) / 1000);
                    restoredPools = advancePools(restoredPools, elapsedSec, loadedBioParams, { enduranceProfile: data.userRunProfile });
                }
                const restoredTs = (isBioV2 && prevTs > nowMs) ? prevTs : nowMs;
                biologicalParamsRef.current = loadedBioParams;
                fatiguePoolsRef.current = restoredPools;
                lastFatigueTimestampRef.current = restoredTs;
                setBiologicalParams(loadedBioParams);
                setFatiguePools(restoredPools);
                setLastFatigueTimestamp(restoredTs);
                setSystemicFatigue(projectPoolsToLegacyFatigue(restoredPools));
                let recoveredUserName = (data.userName && data.userName !== "Lifter") ? data.userName : null;
                if (!recoveredUserName) {
                    try {
                        const lsName = localStorage.getItem('pwa_user_name_backup');
                        if (lsName && lsName.trim() && lsName.trim() !== 'Lifter') recoveredUserName = lsName.trim();
                    } catch (e) { }
                }
                if (!recoveredUserName && savedStats?.name && savedStats.name !== 'Lifter' && savedStats.name !== 'Anonymous Lifter') {
                    recoveredUserName = savedStats.name;
                }
                setUserName(recoveredUserName || data.userName || "Lifter");
                setFatigueParams(isBioV2 && data.fatigueParams ? data.fatigueParams : { sensitivity: getInitialFatigueSensitivity(data.expLevel || 'int'), errorAcc: 0, updateCount: 0 });
                setUserRunProfile(data.userRunProfile || { fiveKTime: 30, weeklyVol: 0, cs: 3.5 });
                setGoalDist(data.goalDist || 10);
                setAllowUltra(data.allowUltra || false);
                setPeakDate(data.peakDate || null);
                setPeakType(data.peakType || "strength");
                setPriorities(data.priorities || null);
                setProgramPhase(data.programPhase || "Build");
                setProgramFocus(data.programFocus || "Volume");
                setExpLevel(data.expLevel || "int");

                let recoveredTrueDay = data.trueDay || data.currentDay;
                if (recoveredTrueDay === undefined || recoveredTrueDay === null) {
                    try {
                        const lsTrueDay = localStorage.getItem('pwa_true_day');
                        if (lsTrueDay) recoveredTrueDay = Number(lsTrueDay);
                    } catch (e) { console.error("LS trueDay Recovery Error", e); }
                }
                setTrueDay(recoveredTrueDay || 1);

                setUserBodyweight(data.userBodyweight || 75);
                setFriends(friendsData || []);
                setEndurancePhase(data.endurancePhase || "base");
                setUserAge(data.userAge || 25);
                setUserSex(data.userSex || 'M');
                if (data.fatigueEnabled !== undefined) setFatigueEnabled(data.fatigueEnabled);
                if (data.weightSuggestionsEnabled !== undefined) setWeightSuggestionsEnabled(data.weightSuggestionsEnabled);
                if (data.preferredRestSec !== undefined) setPreferredRestSec(normalizePreferredRestSec(data.preferredRestSec));

                // MIGRATION BACKFILL for lifetimeStats (handles in-place upgrades)
                // Version 4: Full-history audit to prune purged/orphaned PR phantoms (e.g. 162.3kg)
                // and strictly exclude logs marked with isExcluded.
                let loadedLifetimeStats = data.lifetimeStats || {};
                if (!allLogs || allLogs.length === 0) {
                    // If there are zero logs, prune lifetimeStats to only baseline onboarding lifts to prevent ghost PRs
                    const cleanLifetime = {};
                    Object.entries(user1RMData || {}).forEach(([k, v]) => {
                        const numV = Number(typeof v === 'object' ? (v?.weight || v?.e1rm) : v) || 0;
                        if (numV > 0) cleanLifetime[k] = { e1rm: numV, weight: numV, reps: 1, date: 0 };
                    });
                    loadedLifetimeStats = cleanLifetime;
                    setLifetimeStats(cleanLifetime);
                    lifetimeStatsRef.current = cleanLifetime;
                    dbService.saveSetting('lifetimeStats', cleanLifetime).catch(() => { });
                }
                const lifetimeStatsVersion = data.lifetimeStatsVersion || 0;
                const needsBackfill = Object.keys(loadedLifetimeStats).length === 0
                    || lifetimeStatsVersion < 4;

                if (needsBackfill) {
                    console.log(`App: lifetimeStats audit backfill triggered (version ${lifetimeStatsVersion} → 4)...`);
                    try {
                        const fullLogs = await dbService.getLogsByDateRange(0, Date.now());
                        const activeLogs = (fullLogs && fullLogs.length > 0)
                            ? fullLogs.filter(l => !l.isExcluded)
                            : [];

                        // Reconstruct PRs strictly from actual active non-excluded logs and baseline user1RM
                        const auditedBests = calculateCompetitiveBestSets(activeLogs, data.user1RM || {});

                        loadedLifetimeStats = auditedBests;
                        setLifetimeStats(auditedBests);
                        dbService.saveSetting('lifetimeStats', auditedBests);
                        dbService.saveSetting('lifetimeStatsVersion', 4);
                        console.log("App: lifetimeStats audited and pruned with", Object.keys(auditedBests).length, "entries (v4 scan)");
                    } catch (e) {
                        console.error("App: Failed to backfill lifetimeStats", e);
                    }
                }

                const today = getLocalToday();
                let effectiveLastDate = data.lastAdvanceDate;

                // Backfill for existing users (Migration)
                if (!effectiveLastDate && Number(step) === 0) {
                    if (allLogs.length > 0) {
                        const maxTs = Math.max(...allLogs.map(l => l.timestamp));
                        effectiveLastDate = toLocalDateStr(maxTs);
                        console.log("App: Backfilled lastAdvanceDate from logs:", effectiveLastDate);
                        // Persist immediately
                        dbService.saveSetting('lastAdvanceDate', effectiveLastDate);
                    }
                }

                if (data.lastRestDayXPDate) setLastRestDayXPDate(data.lastRestDayXPDate);

                if (effectiveLastDate) {
                    setLastAdvanceDate(effectiveLastDate);
                }

                // SMART AUTO-ADVANCE & MISSED DAYS RECONCILIATION
                if (data.program && Number(step) === 0) {
                    try {
                        const autoAdvRes = executeAutoAdvance({
                            currentDay: data.currentDay || 1,
                            trueDay: data.trueDay || data.currentDay || 1,
                            logs: allLogs,
                            drafts: data.drafts || {},
                            program: data.program,
                            lastAdvanceDate: effectiveLastDate,
                            sessionId: data.sessionId,
                            peakXP: resolvedPeakXP,
                            userStats: loadedLifetimeStats || {},
                            now: Date.now()
                        });

                        if (autoAdvRes.advanced) {
                            console.log(`[AUTO-ADVANCE] Day ${autoAdvRes.previousDay} auto-advanced to Day ${autoAdvRes.nextCurrentDay} (+${autoAdvRes.earnedXP} XP)`);
                            data.currentDay = autoAdvRes.nextCurrentDay;
                            data.trueDay = autoAdvRes.nextTrueDay;
                            setCurrentDay(autoAdvRes.nextCurrentDay);
                            setTrueDay(autoAdvRes.nextTrueDay);

                            allLogs = autoAdvRes.finalLogs;
                            setLogs(autoAdvRes.finalLogs);
                            logsRef.current = autoAdvRes.finalLogs;

                            data.drafts = autoAdvRes.cleanedDrafts;
                            setDrafts(autoAdvRes.cleanedDrafts);
                            draftsRef.current = autoAdvRes.cleanedDrafts;

                            data.sessionId = autoAdvRes.newSessionId;
                            setSessionId(autoAdvRes.newSessionId);

                            effectiveLastDate = autoAdvRes.newLastAdvanceDate;
                            data.lastAdvanceDate = effectiveLastDate;
                            setLastAdvanceDate(effectiveLastDate);

                            if (autoAdvRes.earnedXP > 0) {
                                setPeakXP(autoAdvRes.nextPeakXP);
                                try {
                                    localStorage.setItem('pwa_peak_xp', String(autoAdvRes.nextPeakXP));
                                    localStorage.setItem('pwa_total_xp', String(autoAdvRes.nextPeakXP));
                                } catch (e) { }
                            }

                            if (!bioPoolsCoveredByTimestamp) {
                                decayFatigue(autoAdvRes.fatigueDecayDays);
                            }
                            data.dailyReadiness = null;

                            // Persist newly converted draft logs and rest logs
                            if (autoAdvRes.allNewLogs && autoAdvRes.allNewLogs.length > 0) {
                                autoAdvRes.allNewLogs.forEach(l => {
                                    dbService.saveLog(l).catch(err => console.error("[AUTO-ADVANCE] Boot log save error:", err));
                                });
                            }

                            dbService.saveSetting('currentDay', autoAdvRes.nextCurrentDay);
                            dbService.saveSetting('trueDay', autoAdvRes.nextTrueDay);
                            dbService.saveSetting('sessionId', autoAdvRes.newSessionId);
                            dbService.saveSetting('lastAdvanceDate', effectiveLastDate);
                            dbService.saveSetting('drafts', autoAdvRes.cleanedDrafts);
                            if (autoAdvRes.earnedXP > 0) {
                                dbService.saveSetting('peakXP', autoAdvRes.nextPeakXP);
                            }

                            setAutoAdvanceNotification(
                                `Previous workout (Day ${autoAdvRes.previousDay}) auto-saved & advanced to Day ${autoAdvRes.nextCurrentDay}${autoAdvRes.earnedXP > 0 ? ` (+${autoAdvRes.earnedXP} XP)` : ''}`
                            );
                        } else if (effectiveLastDate && effectiveLastDate < today) {
                            // If day had no completed workout, still decay fatigue for elapsed calendar days
                            const diffDays = Math.max(0, Math.round((new Date(today) - new Date(effectiveLastDate)) / (1000 * 60 * 60 * 24)));
                            if (diffDays > 0 && !bioPoolsCoveredByTimestamp) {
                                decayFatigue(diffDays);
                            }
                        }
                    } catch (err) {
                        console.error("[AUTO-ADVANCE] Boot error:", err);
                    }
                }

                const currentReadiness = data.dailyReadiness;
                dailyReadinessRef.current = currentReadiness;
                setDailyReadiness(currentReadiness);

                if (data.hasSeenLibrary !== undefined) setHasSeenLibrary(data.hasSeenLibrary);

                const { value: disablePref } = await Preferences.get({ key: 'disable_daily_checkin' });
                const isCheckinDisabled = disablePref === 'true' || data.disableDailyCheckin === true;
                setDisableDailyCheckin(isCheckinDisabled);

                if (!currentReadiness || currentReadiness.date !== today) {
                    // Only show if onboarding is COMPLETELY finished (0) and checkin is not disabled.
                    if (Number(data.onboardingStep) === 0 && !isCheckinDisabled) {
                        setShowReadinessModal(true);
                    }
                }
            } catch (e) {
                console.error("App: Failed to load data", e);
                setDbError(e.message || "Failed to load database");
            } finally {
                setIsLoaded(true);
                try {
                    await SplashScreen.hide();
                } catch (e) {
                    // Ignore if plugin not available
                }
            }
        };
        loadData();
    }, [isDbReady]);

    // Rolling localStorage backup of recent workout logs (dual-engine safety against IndexedDB eviction)
    useEffect(() => {
        if (!logs || logs.length === 0) return;
        const timer = setTimeout(() => {
            try {
                const recent = [...logs].sort((a, b) => (Number(b.timestamp) || 0) - (Number(a.timestamp) || 0)).slice(0, 200);
                localStorage.setItem('pwa_logs_backup', JSON.stringify(recent));
            } catch (e) {
                // Ignore LS quota or private browsing issues
            }
        }, 120);
        return () => clearTimeout(timer);
    }, [logs]);

    // Bench Press Statistical Diagnostic: Sync context to window in DEV only
    useEffect(() => {
        if (!import.meta.env.DEV || !isLoaded) return;
        const diagContext = {
            logs: logsRef.current,
            user1RM: user1RMRef.current,
            mheStates: mheStatesRef.current,
            fatigueParams,
            kBase,
            userAge,
            userSex,
            bodyweight: userBodyweight,
            expLevel
        };
        if (typeof window !== 'undefined') {
            window.__APP_DIAGNOSTIC_CONTEXT__ = diagContext;
        }
    }, [isLoaded, fatigueParams, kBase, userAge, userSex, userBodyweight, expLevel]);

    const syncToLocalStorage = (settings, dirtyJsonMap = null) => {
        try {
            const isDirty = (k) => !dirtyJsonMap || Object.prototype.hasOwnProperty.call(dirtyJsonMap, k);
            // Mirror critical UI control & data backups synchronously (only when dirty)
            if (isDirty('sessionId') && settings.sessionId) localStorage.setItem('pwa_session_id', String(settings.sessionId));
            if (isDirty('currentDay') && settings.currentDay) localStorage.setItem('pwa_current_day', String(settings.currentDay));
            if (isDirty('trueDay') && settings.trueDay) localStorage.setItem('pwa_true_day', String(settings.trueDay));
            if (isDirty('onboardingStep') && settings.onboardingStep !== undefined) localStorage.setItem('pwa_onboarding_step', String(settings.onboardingStep));
            if (isDirty('program') && settings.program && Object.keys(settings.program).length > 0) {
                localStorage.setItem('pwa_program_backup', dirtyJsonMap?.program || JSON.stringify(settings.program));
            }
            if (isDirty('friends') && settings.friends && Array.isArray(settings.friends) && settings.friends.length > 0) {
                localStorage.setItem('pwa_friends_backup', dirtyJsonMap?.friends || JSON.stringify(settings.friends));
            }
            if (isDirty('user1RM') && settings.user1RM && Object.keys(settings.user1RM).length > 0) {
                localStorage.setItem('pwa_user1rm_backup', dirtyJsonMap?.user1RM || JSON.stringify(settings.user1RM));
            }
            if (isDirty('peakXP') && settings.peakXP !== undefined && settings.peakXP !== null) {
                localStorage.setItem('pwa_peak_xp', String(settings.peakXP));
            }
            if (isDirty('lifetimeStats') && settings.lifetimeStats && Object.keys(settings.lifetimeStats).length > 0) {
                localStorage.setItem('pwa_lifetime_stats_backup', dirtyJsonMap?.lifetimeStats || JSON.stringify(settings.lifetimeStats));
            }
            if (isDirty('userName') && settings.userName && typeof settings.userName === 'string' && settings.userName.trim() && settings.userName.trim() !== 'Lifter') {
                localStorage.setItem('pwa_user_name_backup', settings.userName.trim());
            }
        } catch (e) { console.error("LS Sync Failed", e); }
    };

    // [PERF] Pre-built core exercise map for O(1) lookups instead of O(n) find+stringify
    const coreExerciseMap = React.useMemo(() => new Map(CORE_EXERCISES.map(e => [e.name, e])), []);

    const saveData = useCallback((overrides = {}) => {
        if (isDemoMode || !isDbReady || window.isResetting || dbError) return Promise.resolve();

        // Linearize saves through FIFO promise queue to prevent concurrent interleaving
        saveQueueRef.current = saveQueueRef.current.then(async () => {
            try {
                const settings = {
                    user1RM: user1RMRef.current,
                    mheStates: mheStatesRef.current,
                    program, currentDay, trueDay, drafts: draftsRef.current, onboardingStep,
                    kBase, systemicFatigue, userName, userRunProfile: userRunProfileRef.current || userRunProfile, goalDist,
                    allowUltra, peakDate, peakType, priorities, programPhase,
                    programFocus, expLevel, userBodyweight, dailyReadiness: dailyReadinessRef.current,
                    fatigueParams, biologicalParams: biologicalParamsRef.current, fatiguePools: fatiguePoolsRef.current, lastFatigueTimestamp: lastFatigueTimestampRef.current, friends,
                    lifetimeStats: lifetimeStatsRef.current,
                    dbConsent, dbConsentVersion,
                    hasSeenLibrary, lastAdvanceDate, lastRestDayXPDate, endurancePhase,
                    userAge, userSex, fatigueEnabled, weightSuggestionsEnabled, preferredRestSec,
                    peakXP,
                    ...overrides
                };

                // [PERF:DELTA_SAVE] Compare against serialized JSON snapshots
                // Immune to reference mutation blindness and concurrent in-flight races
                const prevMap = prevSavedJsonRef.current;
                const dirtyEntries = [];
                const newJsonMap = {};

                for (const [key, val] of Object.entries(settings)) {
                    try {
                        const jsonVal = JSON.stringify(val);
                        if (prevMap[key] !== jsonVal) {
                            dirtyEntries.push([key, val]);
                            newJsonMap[key] = jsonVal;
                        }
                    } catch {
                        dirtyEntries.push([key, val]);
                    }
                }

                if (dirtyEntries.length > 0) {
                    // Mirror dirty keys to localStorage synchronously, reusing already-serialized JSON
                    syncToLocalStorage(settings, newJsonMap);
                    console.log(`[PERF:DELTA_SAVE] Writing ${dirtyEntries.length}/${Object.keys(settings).length} dirty keys: [${dirtyEntries.map(([k]) => k).join(', ')}]`);
                    // Optimistically update snapshot so rapid subsequent calls know these are in flight
                    Object.assign(prevSavedJsonRef.current, newJsonMap);
                    await Promise.all(dirtyEntries.map(([key, val]) => dbService.saveSetting(key, val)));
                }

                // [PERF] Exercise library: only save when actually modified
                if (exerciseLibraryDirtyRef.current) {
                    const customExercises = exerciseLibrary.filter(ex => !coreExerciseMap.has(ex.name) || ex.source === 'user');
                    if (customExercises.length > 0) {
                        await Promise.all(customExercises.map(ex => dbService.saveExercise(ex)));
                    }
                    exerciseLibraryDirtyRef.current = false;
                }
            } catch (e) {
                console.error("Save Data Error:", e);
            }
        }).catch(err => {
            console.error("Save Queue Error:", err);
        });

        return saveQueueRef.current;
    }, [isDbReady, user1RM, program, currentDay, trueDay, onboardingStep, kBase, systemicFatigue, userName, userRunProfile, goalDist, allowUltra, peakDate, peakType, priorities, programPhase, programFocus, expLevel, userBodyweight, dailyReadiness, fatigueParams, biologicalParams, fatiguePools, lastFatigueTimestamp, userAge, userSex, endurancePhase, friends, lifetimeStats, dbConsent, dbConsentVersion, hasSeenLibrary, lastAdvanceDate, lastRestDayXPDate, exerciseLibrary, coreExerciseMap, fatigueEnabled, weightSuggestionsEnabled, preferredRestSec, peakXP, dbError]);

    const getCombinedDeduplicatedLogs = useCallback((primary = logsRef.current, secondary = historicalLogsRef.current) => {
        const merged = [];
        const seenIds = new Set();
        const seenFallbackKeys = new Set();
        const addList = (list) => {
            if (!Array.isArray(list)) return;
            for (const l of list) {
                if (!l || typeof l !== 'object') continue;
                if (l.id !== undefined && l.id !== null && l.id !== '') {
                    const idKey = String(l.id);
                    if (seenIds.has(idKey)) continue;
                    seenIds.add(idKey);
                } else {
                    const fk = `${l.timestamp}_${normalizeExerciseName(l.exercise || l.type || '')}_${l.programDay ?? ''}_${l.sessionId ?? ''}`;
                    if (seenFallbackKeys.has(fk)) continue;
                    seenFallbackKeys.add(fk);
                }
                merged.push(l);
            }
        };
        addList(primary);
        addList(secondary);
        return merged;
    }, []);

    const combinedLogs = useMemo(
        () => getCombinedDeduplicatedLogs(logs, historicalLogs),
        [logs, historicalLogs, getCombinedDeduplicatedLogs]
    );

    const applyReplayState = useCallback((replayed, extraOverrides = {}) => {
        if (!replayed) return;
        user1RMRef.current = replayed.user1RM;
        mheStatesRef.current = replayed.mheStates;
        lifetimeStatsRef.current = replayed.lifetimeStats;
        userRunProfileRef.current = replayed.userRunProfile;
        fatiguePoolsRef.current = replayed.fatiguePools;
        lastFatigueTimestampRef.current = replayed.lastFatigueTimestamp;
        peakXPRef.current = replayed.peakXP;

        setUser1RM(replayed.user1RM);
        setMheStates(replayed.mheStates);
        setLifetimeStats(replayed.lifetimeStats);
        setUserRunProfile(replayed.userRunProfile);
        setFatiguePools(replayed.fatiguePools);
        setSystemicFatigue(replayed.systemicFatigue);
        setLastFatigueTimestamp(replayed.lastFatigueTimestamp);
        setPeakXP(replayed.peakXP);

        if (replayed.biologicalParams) {
            biologicalParamsRef.current = replayed.biologicalParams;
            setBiologicalParams(replayed.biologicalParams);
        }

        try {
            localStorage.setItem('pwa_peak_xp', String(replayed.peakXP));
            localStorage.setItem('pwa_total_xp', String(replayed.peakXP));
        } catch (e) { }

        saveData({
            user1RM: replayed.user1RM,
            mheStates: replayed.mheStates,
            lifetimeStats: replayed.lifetimeStats,
            userRunProfile: replayed.userRunProfile,
            fatiguePools: replayed.fatiguePools,
            systemicFatigue: replayed.systemicFatigue,
            lastFatigueTimestamp: replayed.lastFatigueTimestamp,
            ...(replayed.biologicalParams ? { biologicalParams: replayed.biologicalParams } : {}),
            peakXP: replayed.peakXP,
            ...extraOverrides
        });
    }, [saveData]);

    const persistEditedLogToDb = useCallback(async (newLog, existingLog = null) => {
        try {
            if (
                existingLog &&
                typeof existingLog.id !== 'number' &&
                (existingLog.programDay == null || existingLog.timestamp !== newLog.timestamp) &&
                existingLog.timestamp &&
                typeof dbService.getLogsByDateRange === 'function' &&
                typeof dbService.deleteLogById === 'function'
            ) {
                const rows = await dbService.getLogsByDateRange(existingLog.timestamp, existingLog.timestamp);
                const targetEx = normalizeExerciseName(existingLog.exercise || '').toLowerCase();
                for (const row of (rows || [])) {
                    const rowEx = normalizeExerciseName(row.exercise || '').toLowerCase();
                    if (rowEx === targetEx && String(row.type || 'lift') === String(existingLog.type || 'lift') && row.id != null) {
                        await dbService.deleteLogById(row.id);
                    }
                }
            }
            await dbService.saveLog(newLog);
        } catch (e) {
            console.error("Failed to save log to SQLite", e);
        }
    }, []);

    const deleteLogFromDbSafely = useCallback(async (item, remainingCombined = []) => {
        if (!item) return;
        try {
            if (typeof item.id === 'number' && dbService.deleteLogById) {
                await dbService.deleteLogById(item.id);
                return;
            }
            const hasSiblingWithSameTs = remainingCombined.some(r => r && r.timestamp === item.timestamp);
            if (!hasSiblingWithSameTs) {
                if (item.id && dbService.deleteLogById) {
                    await dbService.deleteLogById(item.id);
                }
                if (dbService.deleteLog) {
                    await dbService.deleteLog(item.timestamp);
                }
            } else if (dbService.getLogsByDateRange && dbService.deleteLogById) {
                const rows = await dbService.getLogsByDateRange(item.timestamp, item.timestamp);
                const targetExNorm = normalizeExerciseName(item.exercise || '').toLowerCase();
                for (const row of (rows || [])) {
                    const rowExNorm = normalizeExerciseName(row.exercise || '').toLowerCase();
                    if (rowExNorm === targetExNorm && String(row.type || 'lift') === String(item.type || 'lift') && row.id != null) {
                        await dbService.deleteLogById(row.id);
                    }
                }
            }
        } catch (e) {
            console.error("Failed to delete log from DB", e);
        }
    }, []);

    useEffect(() => {
        if (!isLoaded || !isDbReady || window.isResetting) return;

        const timeout = setTimeout(() => {
            saveData();
        }, 1000);

        return () => clearTimeout(timeout);
    }, [logs, user1RM, mheStates, program, currentDay, trueDay, drafts, onboardingStep, kBase, systemicFatigue, userName, userRunProfile, goalDist, allowUltra, peakDate, peakType, priorities, programPhase, programFocus, expLevel, userBodyweight, dailyReadiness, fatigueParams, biologicalParams, fatiguePools, lastFatigueTimestamp, userAge, userSex, endurancePhase, exerciseLibrary, isLoaded, isDbReady, friends, lifetimeStats, dbConsent, fatigueEnabled, weightSuggestionsEnabled, preferredRestSec, saveData]);

    // Auto-advance helper for app resume / foreground transitions
    const triggerAutoAdvanceCheck = useCallback(() => {
        if (!isLoaded || !isDbReady || !program || Number(onboardingStep) !== 0 || editingDateStr || editingDateStrRef.current || currentDay < trueDay) return;

        const currentLogs = logsRef.current || logs;
        const currentDrafts = draftsRef.current || drafts;

        const autoAdvRes = executeAutoAdvance({
            currentDay,
            trueDay,
            logs: currentLogs,
            drafts: currentDrafts,
            program,
            lastAdvanceDate,
            sessionId,
            peakXP: Math.max(userStats?.xp || 0, peakXP || 0),
            userStats,
            now: Date.now()
        });

        if (autoAdvRes.advanced) {
            console.log(`[AUTO-ADVANCE-RESUME] Day ${autoAdvRes.previousDay} auto-advanced to Day ${autoAdvRes.nextCurrentDay} (+${autoAdvRes.earnedXP} XP)`);
            setCurrentDay(autoAdvRes.nextCurrentDay);
            setTrueDay(autoAdvRes.nextTrueDay);
            setLogs(autoAdvRes.finalLogs);
            logsRef.current = autoAdvRes.finalLogs;
            setDrafts(autoAdvRes.cleanedDrafts);
            draftsRef.current = autoAdvRes.cleanedDrafts;
            setSessionId(autoAdvRes.newSessionId);
            setLastAdvanceDate(autoAdvRes.newLastAdvanceDate);

            if (autoAdvRes.earnedXP > 0) {
                setPeakXP(autoAdvRes.nextPeakXP);
                try {
                    localStorage.setItem('pwa_peak_xp', String(autoAdvRes.nextPeakXP));
                    localStorage.setItem('pwa_total_xp', String(autoAdvRes.nextPeakXP));
                } catch (e) { }
            }

            decayFatigue(autoAdvRes.fatigueDecayDays);
            dailyReadinessRef.current = null;
            setDailyReadiness(null);

            if (autoAdvRes.allNewLogs && autoAdvRes.allNewLogs.length > 0) {
                autoAdvRes.allNewLogs.forEach(l => {
                    dbService.saveLog(l).catch(err => console.error("[AUTO-ADVANCE] Resume log save error:", err));
                });
            }

            saveData({
                currentDay: autoAdvRes.nextCurrentDay,
                trueDay: autoAdvRes.nextTrueDay,
                sessionId: autoAdvRes.newSessionId,
                lastAdvanceDate: autoAdvRes.newLastAdvanceDate,
                drafts: autoAdvRes.cleanedDrafts,
                ...(autoAdvRes.earnedXP > 0 ? { peakXP: autoAdvRes.nextPeakXP } : {})
            });

            if (hasSocialConsent === true) {
                try {
                    const flushedStats = compileStats(
                        autoAdvRes.finalLogs.filter(l => l.status !== 'pending'),
                        user1RM,
                        userBodyweight,
                        userName,
                        lifetimeStats,
                        program,
                        autoAdvRes.nextCurrentDay,
                        autoAdvRes.nextPeakXP
                    );
                    if (flushedStats) {
                        setUserStats(flushedStats);
                        publishStats(flushedStats).catch(() => { });
                    }
                } catch (err) {
                    console.warn("[AUTO-ADVANCE-RESUME] Cloud publish warning:", err);
                }
            }

            setAutoAdvanceNotification(
                `Previous workout (Day ${autoAdvRes.previousDay}) auto-saved & advanced to Day ${autoAdvRes.nextCurrentDay}${autoAdvRes.earnedXP > 0 ? ` (+${autoAdvRes.earnedXP} XP)` : ''}`
            );
        }
    }, [isLoaded, isDbReady, program, onboardingStep, editingDateStr, currentDay, trueDay, logs, drafts, lastAdvanceDate, sessionId, peakXP, userStats, saveData, user1RM, userBodyweight, userName, lifetimeStats, hasSocialConsent]);

    // PWA LIFECYCLE: Persist state when app is backgrounded/killed, check auto-advance on resume
    useEffect(() => {
        if (!isLoaded || !isDbReady) return;

        const handleVisibilityChange = () => {
            if (document.visibilityState === 'hidden' && !window.isResetting) {
                saveData(); // Immediate flush on backgrounding
                if (hasSocialConsent === true && userStatsRef.current && Object.keys(userStatsRef.current).length > 0) {
                    const fp = buildPublishFingerprint(userStatsRef.current);
                    if (fp && lastPublishedRef.current !== fp) {
                        publishStats(userStatsRef.current).then(ok => {
                            if (ok) lastPublishedRef.current = fp;
                        }).catch(() => { });
                    }
                }
            } else if (document.visibilityState === 'visible' && !window.isResetting) {
                if (!editingDateStrRef.current && currentDayRef.current >= trueDayRef.current) {
                    triggerAutoAdvanceCheck();
                }
            }
        };

        const handlePageHide = () => {
            if (!window.isResetting) {
                saveData();
            }
        };

        document.addEventListener('visibilitychange', handleVisibilityChange);
        window.addEventListener('pagehide', handlePageHide);
        return () => {
            document.removeEventListener('visibilitychange', handleVisibilityChange);
            window.removeEventListener('pagehide', handlePageHide);
        };
    }, [isLoaded, isDbReady, saveData, triggerAutoAdvanceCheck, hasSocialConsent]);


    const handleSaveReadiness = (metrics) => {
        const { score, penalty } = calculateReadiness(metrics.sleep, metrics.stress, metrics.soreness);

        const today = getLocalToday();
        const nextReadiness = { date: today, score, penalty, metrics };
        dailyReadinessRef.current = nextReadiness;
        setDailyReadiness(nextReadiness);

        if (penalty > 0) {
            // We NO LONGER add to systemicFatigue immediately. 
            // The penalty lives in 'dailyReadiness' and is applied dynamically to TODAY's calcs.
            // It will be cleared when the day advances.
            setModalConfig({
                title: "HIGH STRESS DETECTED",
                description: `Readiness Saved. High stress detected (Penalty: +${penalty.toFixed(1)}). Today's recommended training weights will be adjusted down for safe recovery.`,
                type: "warning",
                confirmText: "UNDERSTOOD",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        } else {
            // Good readiness
        }
        setShowReadinessModal(false);
    };

    const handleCloseReadiness = () => setShowReadinessModal(false);

    const handleDontAskAgainReadiness = async () => {
        setShowReadinessModal(false);
        setDisableDailyCheckin(true);
        try {
            await Preferences.set({ key: 'disable_daily_checkin', value: 'true' });
            await dbService.saveSetting('disableDailyCheckin', true);
        } catch (e) {
            console.error("Failed to persist disable_daily_checkin", e);
        }
    };

    const handleToggleDailyCheckin = async () => {
        const nextVal = !disableDailyCheckin;
        setDisableDailyCheckin(nextVal);
        try {
            await Preferences.set({ key: 'disable_daily_checkin', value: String(nextVal) });
            await dbService.saveSetting('disableDailyCheckin', nextVal);
        } catch (e) {
            console.error("Failed to toggle disable_daily_checkin", e);
        }
    };




    const memoizedExistingExercises = React.useMemo(() => {
        return [...new Set([
            ...logs.map(l => l.exercise).filter(Boolean),
            ...exerciseLibrary.map(e => e.name).filter(Boolean)
        ])];
    }, [logs, exerciseLibrary]);

    // Empirically calibrated 24h recovery retention factors per fatigue channel:
    // Acute intra-session metabolic fatigue clears within hours (~25% local EIMD/glycogen carryover at 24h);
    // CNS clears fast (~15% at 24h), while spinal/axial recovery takes longer (~40% at 24h).
    const DAILY_FATIGUE_DECAY = {
        cns: 0.15,
        axial: 0.40,
        peripheral: 0.25
    };

    const updateDailyStress = useCallback((stress, dayId) => {
        // Calculate day offset if dayId is provided
        const viewedDay = Number(dayId || currentDay);
        const dayOffset = Math.max(0, trueDay - viewedDay);

        const cnsDecay = Math.pow(DAILY_FATIGUE_DECAY.cns, dayOffset);
        const axialDecay = Math.pow(DAILY_FATIGUE_DECAY.axial, dayOffset);
        const peripheralDecay = Math.pow(DAILY_FATIGUE_DECAY.peripheral, dayOffset);

        setSystemicFatigue(prev => {
            const newPeripheral = { ...prev.peripheral };
            if (stress.peripheral) {
                Object.entries(stress.peripheral).forEach(([muscle, val]) => {
                    newPeripheral[muscle] = (newPeripheral[muscle] || 0) + (val * peripheralDecay);
                });
            }

            const newCns = (prev.cns || 0) + ((stress.cns || 0) * cnsDecay);
            const newAxial = (prev.axial || 0) + ((stress.axial || 0) * axialDecay);

            const result = {
                peripheral: newPeripheral,
                cns: newCns < 0.1 ? 0 : newCns,
                axial: newAxial < 0.1 ? 0 : newAxial
            };
            return result;
        });
    }, [currentDay, trueDay]);

    const decayFatigue = useCallback((days = 1) => {
        const safeDays = Math.max(0, Number(days) || 0);
        const nextPools = advancePools(fatiguePoolsRef.current, safeDays * 86400, biologicalParamsRef.current, { enduranceProfile: userRunProfileRef.current });
        const nextTs = Math.max(Date.now(), Number(lastFatigueTimestampRef.current || Date.now())) + safeDays * 86400 * 1000;
        fatiguePoolsRef.current = nextPools;
        lastFatigueTimestampRef.current = nextTs;
        setFatiguePools(nextPools);
        setSystemicFatigue(projectPoolsToLegacyFatigue(nextPools));
        setLastFatigueTimestamp(nextTs);
    }, []);

    const handleUpdateDraft = useCallback((key, sets) => {
        if (sets && typeof sets === 'object') {
            sets._lastModified = Date.now();
        }
        setDrafts(prev => ({ ...prev, [key]: sets }));
    }, []);

    const buildPublishFingerprint = useCallback((s) => {
        if (!s || typeof s !== 'object' || Object.keys(s).length === 0) return '';
        return JSON.stringify({
            name: s.name,
            xp: s.xp,
            lt: s.leagueTier,
            lp: s.lp,
            sk: s.skippedDays,
            adh: s.adherence,
            rs: s.relativeStrength,
            mhe: s.user1RM,
            ps: s.powerScore,
            mps: s.monthlyPowerScore,
            hs: s.hardSets,
            ep: s.endurancePts,
            rd: s.raidDamage,
            tw: s.totalWorkouts,
            tv: s.tonnage ?? s.totalVolume,
            ml: s.mileages || s.mileage,
            cm: s.currentMonth ? {
                id: s.currentMonth.monthId,
                ps: s.currentMonth.powerScore,
                hs: s.currentMonth.hardSets,
                ep: s.currentMonth.endurancePts,
                t: s.currentMonth.tonnage,
                w: s.currentMonth.workouts,
                sk: s.currentMonth.skips,
                ml: s.currentMonth.mileages || s.currentMonth.mileage
            } : null
        });
    }, []);

    // REACTIVE COMMUNITY STATS: Automatically recompute whenever source data changes.
    // Also compiles baseline 0-pt stats when hasSocialConsent is true on fresh test accounts
    // so new users immediately publish to profiles & league_standings and appear in Social Standings.
    useEffect(() => {
        // [PERF] Gate: skip during initial load or while resetting
        if (!isLoaded || window.isResetting) return;
        const hasData = (logs && logs.length > 0) || (user1RM && Object.keys(user1RM).length > 0);
        if (!userName && !hasData && hasSocialConsent !== true) return;

        // Defer full-history stats compilation slightly so UI animations/card collapse paint at 60fps
        const timer = setTimeout(() => {
            if (window.isResetting) return;
            try {
                const committedLogs = logs.filter(l => l.status !== 'pending');
                const stats = compileStats(committedLogs, user1RM, userBodyweight, userName || 'Lifter', lifetimeStats, program, currentDay, peakXP);
                setUserStats(stats);
                dbService.updateStats(stats);

                // FIX Issue 1: Update peakXP if it has increased
                if (stats.peakXP && stats.peakXP > peakXP) {
                    setPeakXP(stats.peakXP);
                    saveData({ peakXP: stats.peakXP });
                    try {
                        localStorage.setItem('pwa_peak_xp', String(stats.peakXP));
                    } catch (e) { }
                }
            } catch (e) { console.error("Failed to update community stats", e); }
        }, 60);
        return () => clearTimeout(timer);
    }, [user1RM, lifetimeStats, logs, userBodyweight, userName, isLoaded, peakXP, saveData, hasSocialConsent]);

    // Re-evaluate inactivity on the same UTC day boundary as the avatar replay.
    const [gymDate, setGymDate] = useState(() => Math.floor(Date.now() / 86400000));
    useEffect(() => {
        let timer;
        const refresh = () => {
            clearTimeout(timer);
            const now = Date.now();
            setGymDate(Math.floor(now / 86400000));
            timer = setTimeout(refresh, 86400000 - now % 86400000 + 100);
        };
        refresh();
        document.addEventListener('visibilitychange', refresh);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', refresh);
        };
    }, []);

    // Keep the owner projection current even if the gym canvas is unmounted.
    useEffect(() => {
        if (!isLoaded || !isDbReady || view === 'gym' || dbError) return;
        let cancelled = false;
        let stop;
        const timer = setTimeout(async () => {
            const [{ buildLocalGymProfile }, { watchGymSync }] = await Promise.all([
                import('./utils/avatar/gymStatsEngine'), import('./utils/avatar/gymSync')
            ]);
            if (cancelled || window.isResetting) return;
            const { requestGymMetrics } = await import('./utils/avatar/gymMetrics');
            if (cancelled || window.isResetting) return;
            const metrics = await requestGymMetrics(combinedLogs, exerciseLibrary, gymDate * 86400000,
                userStats?.bodyweight || userBodyweight);
            if (!metrics || cancelled || window.isResetting || !hasSocialConsent) return;
            stop = watchGymSync(buildLocalGymProfile({
                metrics,
                workoutHistory: combinedLogs, now: gymDate * 86400000,
                exercisesMap: exerciseLibrary,
                userProfile: { ...userStats, bodyweight: userStats?.bodyweight || userBodyweight || 75 },
                rankInfo: userStats?.logoId ? userStats : calculateLevel(Math.max(userStats?.xp || 0, peakXP || 0)),
                leagueInfo: { tierName: userStats?.leagueTier || getCurrentLeagueTier(), standing: userStats?.leagueStanding || userStats?.standing || 1 },
            }));
        }, 500);
        return () => { cancelled = true; clearTimeout(timer); stop?.(); };
    }, [gymDate, combinedLogs, exerciseLibrary, isLoaded, isDbReady, hasSocialConsent, dbError, view, userStats, userBodyweight, peakXP]);

    // AUTOMATED SOCIAL SYNC: Publish to Supabase when stats change meaningfully
    useEffect(() => {
        if (!isLoaded || window.isResetting || !userStats || Object.keys(userStats).length === 0) return;
        if (hasSocialConsent !== true) return;

        // Check if we've already published something very similar recently
        const currentPayload = buildPublishFingerprint(userStats);
        if (!currentPayload || lastPublishedRef.current === currentPayload) return;

        // Debounce publish by 1.5 seconds to handle supersets/rapid commits
        const timer = setTimeout(() => {
            console.log("[AUTO-SYNC] 🚀 Stats changed meaningfully. Publishing to Supabase...");
            publishStats(userStats).then(success => {
                if (success) lastPublishedRef.current = currentPayload;
            });
        }, 1500);

        return () => clearTimeout(timer);
    }, [userStats, isLoaded, hasSocialConsent, buildPublishFingerprint]);

    const friendsRef = useRef(friends);
    useEffect(() => {
        friendsRef.current = friends;
    }, [friends]);

    const friendsStatsRef = useRef(friendsStats);
    useEffect(() => {
        friendsStatsRef.current = friendsStats;
    }, [friendsStats]);

    // Background sync of friends stats on startup / load & periodic polling
    useEffect(() => {
        if (!isLoaded || hasSocialConsent !== true) return;

        let active = true;
        const performBackgroundSync = async () => {
            try {
                const myPk = (await getLocalPubkey()) || (await getIdentity());
                getPendingCommunityExercises(20).then(pendingEx => {
                    if (active && Array.isArray(pendingEx)) setPendingJuryCount(pendingEx.length);
                }).catch(() => { });
                if (myPk && myPk !== 'ERROR_LOADING_IDENTITY' && active) {
                    const cleanMyPk = myPk.trim().toLowerCase();

                    // 0. Compile baseline stats if missing (e.g. fresh test account) or if app crossed a calendar month rollover
                    const nowDate = new Date();
                    const activeMonthId = `${nowDate.getFullYear()}-${String(nowDate.getMonth() + 1).padStart(2, '0')}`;
                    let latestUserStats = userStatsRef.current;
                    const needsCompile = !latestUserStats || Object.keys(latestUserStats).length === 0 ||
                        (latestUserStats?.currentMonth?.monthId && latestUserStats.currentMonth.monthId !== activeMonthId);
                    if (needsCompile) {
                        try {
                            const committedLogs = (logsRef.current || []).filter(l => l.status !== 'pending');
                            const freshStats = compileStats(
                                committedLogs,
                                user1RMRef.current,
                                userBodyweight,
                                userName || 'Lifter',
                                lifetimeStatsRef.current,
                                program,
                                currentDay,
                                peakXPRef.current
                            );
                            latestUserStats = freshStats;
                            userStatsRef.current = freshStats;
                            setUserStats(freshStats);
                            dbService.updateStats(freshStats).catch(() => { });
                        } catch (recompErr) {
                            console.warn('[APP-BACKGROUND-SYNC] Stats compile warning:', recompErr);
                        }
                    }

                    // 0b. Ensure BOTH public.profiles AND public.league_standings catch up only when fingerprint changes
                    if (latestUserStats && Object.keys(latestUserStats).length > 0) {
                        const latestFp = buildPublishFingerprint(latestUserStats);
                        if (latestFp && (lastPublishedRef.current !== latestFp || hasPendingGymRemoval())) {
                            publishStats(latestUserStats).then(ok => {
                                if (ok) {
                                    lastPublishedRef.current = latestFp;
                                    lastLeagueSyncedFpRef.current = latestFp;
                                }
                            }).catch(() => { });
                        } else if (latestFp && lastLeagueSyncedFpRef.current !== latestFp) {
                            syncMyLeagueStanding(latestUserStats, cleanMyPk).then(ok => {
                                if (ok) lastLeagueSyncedFpRef.current = latestFp;
                            }).catch(() => { });
                        }
                    }

                    // 1. Fetch pending inbound requests
                    const inboundReqs = await getPendingFriendRequests(cleanMyPk);
                    if (active) setPendingFriendRequests(inboundReqs || []);

                    // 2. Sync friendships (accepted & outbound pending)
                    const currentFriends = friendsRef.current || [];
                    const {
                        acceptedPubkeys: newAccepted = [],
                        pendingOutbound: newOutbound = [],
                        authoritativeFriends = [],
                        newlyAcceptedProfiles = []
                    } = await syncFriendships(cleanMyPk, currentFriends, { silent: true });

                    if (active) {
                        setAcceptedPubkeys(newAccepted);
                        setPendingOutbound(newOutbound);

                        // NON-DESTRUCTIVE RECONCILIATION:
                        // Server relationships merge into local roster; never wipe local friends on empty response
                        const friendMap = new Map();
                        (currentFriends || []).forEach(f => {
                            if (f && f.pubkey) {
                                const pk = f.pubkey.trim().toLowerCase();
                                friendMap.set(pk, { ...f, status: f.status || 'accepted' });
                            }
                        });
                        (authoritativeFriends || []).forEach(af => {
                            if (af && af.pubkey) {
                                const pk = af.pubkey.trim().toLowerCase();
                                const existing = friendMap.get(pk) || {};
                                const hasCustomLocalName = existing.name && existing.name !== 'Lifter' && existing.name !== 'Anonymous Lifter' && !existing.name.endsWith('...');
                                const isAfGeneric = !af.name || af.name === 'Lifter' || af.name === 'Anonymous Lifter' || af.name.endsWith('...');
                                const preservedName = (hasCustomLocalName && (existing.customNickname || isAfGeneric))
                                    ? existing.name
                                    : (af.name || existing.name);
                                friendMap.set(pk, { ...existing, ...af, name: preservedName, status: 'accepted' });
                            }
                        });
                        const nextFriends = Array.from(friendMap.values());

                        const currentPks = (currentFriends || []).map(f => (f?.pubkey || '').toLowerCase()).sort().join(',');
                        const nextPks = nextFriends.map(f => (f?.pubkey || '').toLowerCase()).sort().join(',');
                        const friendsChanged = currentPks !== nextPks;

                        if (friendsChanged) {
                            console.log(`
================================================================================
🏆🏆🏆 [APP-BACKGROUND-SYNC: FRIENDS-UPDATED] 🏆🏆🏆
================================================================================
PREVIOUS COUNT: ${currentFriends.length}
UPDATED COUNT:  ${nextFriends.length}
ACTIVE ROSTER:
${nextFriends.map((f, i) => `  [${i + 1}] ${f.name || 'Lifter'} (${f.pubkey}) [${f.status}]`).join('\n')}
TIMESTAMP:      ${new Date().toISOString()}
================================================================================`);
                            setFriends(nextFriends);
                            dbService.saveSetting('friends', nextFriends).catch(e => console.error(e));
                        }

                        // 4. Sync stats for accepted friends with bandwidth-preserving delta caching
                        const activeFriends = nextFriends;
                        const pubkeysToSync = (activeFriends || []).map(f => f.pubkey).filter(Boolean);
                        if (pubkeysToSync.length > 0 && active) {
                            const stats = await syncFriends(pubkeysToSync, activeFriends, friendsStatsRef.current);
                            if (active) setFriendsStats(stats);
                        }
                    }
                }
            } catch (e) {
                console.warn("[APP-BACKGROUND-SYNC] ❌ Background friends sync warning:", e);
            }
        };

        performBackgroundSync();

        // Realtime instant push notifications on friend requests / acceptances (<150ms latency)
        let unsubscribeRealtime = () => { };
        Promise.resolve(getLocalPubkey()).then(async (localPk) => {
            const myPk = localPk || (await getIdentity());
            if (!active) return;
            const cleanSelf = (myPk && myPk !== 'ERROR_LOADING_IDENTITY') ? myPk : null;
            if (cleanSelf) {
                unsubscribeRealtime = subscribeFriendRequests(cleanSelf, () => {
                    if (active) performBackgroundSync();
                });
            }
        }).catch(e => console.warn('[REALTIME] Identity resolution warning:', e));

        // Relaxed fallback heartbeat (60s) + instant catch-up on window focus & app foreground resume
        const interval = setInterval(performBackgroundSync, 60000);
        const onFocus = () => performBackgroundSync();
        const onVisibilityChange = () => {
            if (document.visibilityState === 'visible') performBackgroundSync();
        };
        window.addEventListener('focus', onFocus);
        window.addEventListener('online', onFocus);
        document.addEventListener('visibilitychange', onVisibilityChange);

        return () => {
            active = false;
            clearInterval(interval);
            window.removeEventListener('focus', onFocus);
            window.removeEventListener('online', onFocus);
            document.removeEventListener('visibilitychange', onVisibilityChange);
            unsubscribeRealtime();
        };
    }, [isLoaded, hasSocialConsent]);

    const handleAcceptFriendRequest = async (req) => {
        try {
            const targetPubkey = req.pubkey || req.sender_pubkey;
            if (!targetPubkey) return;
            const pkLower = targetPubkey.trim().toLowerCase();
            console.log(`
================================================================================
❇️❇️❇️ [APP-MODAL: ACCEPT-FRIEND-REQUEST] ❇️❇️❇️
================================================================================
REQUEST ID:    ${req.requestId}
FROM:          ${req.name || 'Lifter'} (${targetPubkey})
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);

            const res = await respondFriendRequest(req.requestId, true);
            if (res.success) {
                setPendingFriendRequests(prev => prev.filter(r => r.requestId !== req.requestId));
                const nextAccepted = [...new Set([...acceptedPubkeys, pkLower])];
                setAcceptedPubkeys(nextAccepted);

                const existingIdx = friends.findIndex(f => (f?.pubkey || '').trim().toLowerCase() === pkLower);
                let updatedFriends;
                if (existingIdx === -1) {
                    updatedFriends = [...friends, { pubkey: targetPubkey, name: req.name || 'Lifter', joinedAt: Date.now(), status: 'accepted' }];
                } else {
                    updatedFriends = [...friends];
                    updatedFriends[existingIdx] = { ...updatedFriends[existingIdx], name: req.name || updatedFriends[existingIdx].name, status: 'accepted' };
                }
                setFriends(updatedFriends);
                await dbService.saveSetting('friends', updatedFriends).catch(e => console.error(e));

                if (req.stats && Object.keys(req.stats).length > 0) {
                    setFriendsStats(prev => ({ ...prev, [targetPubkey]: { ...req.stats, name: req.name } }));
                }
                // Always fetch full stats_payload immediately so Raid Boss hardSets, 1RMs, and 3D Gym data populate right away
                syncFriends([targetPubkey], updatedFriends, friendsStatsRef.current).then(newStats => {
                    if (newStats?.[targetPubkey]) {
                        setFriendsStats(prev => ({ ...prev, [targetPubkey]: newStats[targetPubkey] }));
                    }
                }).catch(() => { });
            }
        } catch (e) {
            console.error('[FRIENDS] Modal Accept error:', e);
        }
    };

    const handleDeclineFriendRequest = async (req) => {
        try {
            await respondFriendRequest(req.requestId, false);
            setPendingFriendRequests(prev => prev.filter(r => r.requestId !== req.requestId));
        } catch (e) {
            console.error('[FRIENDS] Modal Decline error:', e);
        }
    };

    const handleDismissFriendRequests = () => {
        setDismissedRequestIds(prev => {
            const next = new Set(prev);
            pendingFriendRequests.forEach(r => next.add(r.requestId));
            return next;
        });
    };

    const handleAddLog = useCallback((newLog) => {
        const committedLog = { ...newLog, status: 'committed' };
        setLogs(prev => [...prev, committedLog]);
        dbService.saveLog(committedLog).catch(e => console.error("Failed to save log", e));

        // INCREMENTAL XP COUNTER: If log grants reward XP (e.g. raid boss victory or pvp win), add to running total
        if (newLog.xp && Number(newLog.xp) > 0) {
            const groundTruthPrevXP = calculateTotalXP(logs, user1RM);
            const maxPlausibleXP = Math.max(groundTruthPrevXP * 1.5 + 3000, logs.length * 2000 + 1000);
            const rawXP = Math.max(userStats?.xp || 0, peakXP || 0);
            const currentXP = (logs.length === 0 || rawXP > maxPlausibleXP) ? groundTruthPrevXP : rawXP;
            const newXP = currentXP + Number(newLog.xp);
            setPeakXP(newXP);
            saveData({ peakXP: newXP });
            try {
                localStorage.setItem('pwa_peak_xp', String(newXP));
                localStorage.setItem('pwa_total_xp', String(newXP));
            } catch (e) { }
        }
    }, [userStats, peakXP, saveData]);

    const handleCommitLog = useCallback((key, logData) => {
        if (logData && logData.exercise) {
            logData = { ...logData, exercise: normalizeExerciseName(logData.exercise) };
        }
        const todayStr = getLocalToday();
        const activeEditingDate = editingDateStrRef.current;
        const isDayHistorical = currentDay < trueDay;
        const combinedBefore = getCombinedDeduplicatedLogs(logsRef.current, historicalLogsRef.current);

        let effectiveDateStr = todayStr;
        if (logData?.targetDateStr && /^\d{4}-\d{2}-\d{2}$/.test(String(logData.targetDateStr).trim())) {
            effectiveDateStr = String(logData.targetDateStr).trim();
        } else if (activeEditingDate && activeEditingDate < todayStr) {
            effectiveDateStr = activeEditingDate;
        } else if (isDayHistorical) {
            effectiveDateStr = resolveHistoricalDateForDay({
                targetDay: currentDay,
                trueDay,
                logs: combinedBefore,
                lastAdvanceDate: lastAdvanceDateRef.current,
                now: Date.now()
            });
        } else if (logData?.timestamp && Number.isFinite(Number(logData.timestamp))) {
            effectiveDateStr = toLocalDateStr(Number(logData.timestamp));
        }

        const isPastTargetDate = effectiveDateStr < todayStr;
        const isHistorical = Boolean(isDayHistorical || (activeEditingDate && activeEditingDate < todayStr) || isPastTargetDate || logData?.isRetroactiveEdit);

        // Search across both active logs and historicalLogs to preserve identity, sessionId, and timestamp when editing
        const existingLog = combinedBefore.find(l => {
            if (logData.id && l.id === logData.id) return true;
            // CRITICAL FIX: Match must strictly verify it's the SAME exercise!
            // Never allow a timestamp or session match to cross-match a different exercise
            const isSameExercise = (l.exercise || '').trim().toLowerCase() === (logData.exercise || '').trim().toLowerCase();
            if (!isSameExercise) return false;
            if (logData.timestamp && l.timestamp === logData.timestamp) return true;
            if (effectiveDateStr && toLocalDateStr(l.timestamp) === effectiveDateStr) {
                if (activeEditingDate && activeEditingDate < todayStr) return true;
                if (isDayHistorical) {
                    return l.programDay != null
                        ? String(l.programDay) === String(currentDay)
                        : String(l.day) === String(currentDay);
                }
                if (isPastTargetDate) return true;
            }
            if (!isHistorical) {
                return (sessionId && String(l.sessionId) === String(sessionId)) ||
                    (String(l.programDay) === String(currentDay) && toLocalDateStr(l.timestamp) === todayStr);
            }
            return false;
        });

        const isEdit = Boolean(logData.id || existingLog);
        const matchingDateLogs = combinedBefore.filter(l =>
            l && l.timestamp && toLocalDateStr(l.timestamp) === effectiveDateStr
        );

        let timestamp;
        if (logData.timestamp && Number.isFinite(Number(logData.timestamp)) && toLocalDateStr(Number(logData.timestamp)) === effectiveDateStr) {
            timestamp = Number(logData.timestamp);
        } else if (existingLog?.timestamp && toLocalDateStr(existingLog.timestamp) === effectiveDateStr) {
            timestamp = Number(existingLog.timestamp);
        } else if (isPastTargetDate || isHistorical) {
            timestamp = resolveTargetSessionTimestamp(effectiveDateStr, matchingDateLogs, Date.now());
        } else {
            timestamp = logData.timestamp || existingLog?.timestamp || Date.now();
        }

        const effectiveLogDateStr = toLocalDateStr(timestamp);
        const isPastLogDate = effectiveLogDateStr < todayStr;
        const isRetroactive = Boolean(
            logData?.isRetroactiveEdit ||
            isPastLogDate ||
            isDayHistorical ||
            (activeEditingDate && activeEditingDate < todayStr)
        );

        const effectiveSessionId = logData.originalSessionId || existingLog?.sessionId || (isRetroactive ? `retro_${effectiveLogDateStr}` : sessionId);

        let resolvedProgramDay;
        if (logData.programDay !== undefined) {
            resolvedProgramDay = logData.programDay;
        } else if (existingLog && existingLog.programDay !== undefined) {
            resolvedProgramDay = existingLog.programDay;
        } else if (isRetroactive && !isDayHistorical) {
            resolvedProgramDay = null;
        } else {
            resolvedProgramDay = currentDay;
        }

        const logId = logData.id || existingLog?.id || (`log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`);

        const newLog = {
            ...(existingLog || {}),
            ...logData,
            id: logId,
            timestamp,
            sessionId: effectiveSessionId,
            programDay: resolvedProgramDay,
            ...(isRetroactive ? { isRetroactiveEdit: true } : {}),
            status: 'committed' // Immediately committed so rivalry, stats, and powerScore update instantly!
        };
        delete newLog.targetDateStr;

        const upsertIntoList = (list) => {
            const existingIdx = list.findIndex(l => {
                if (newLog.id && l.id === newLog.id) return true;
                if (existingLog?.id && l.id === existingLog.id) return true;
                const isSameExercise = (l.exercise || '').trim().toLowerCase() === (newLog.exercise || '').trim().toLowerCase();
                if (!isSameExercise) return false;
                if (newLog.timestamp && l.timestamp === newLog.timestamp) return true;
                if (isDayHistorical) {
                    return (String(l.programDay) === String(currentDay) || String(l.day) === String(currentDay)) &&
                        toLocalDateStr(l.timestamp) === effectiveLogDateStr;
                }
                const matchesSession = l.sessionId && String(l.sessionId) === String(effectiveSessionId);
                const matchesDayAndDate = newLog.programDay != null &&
                    String(l.programDay) === String(newLog.programDay) &&
                    toLocalDateStr(l.timestamp) === effectiveLogDateStr;
                return matchesSession || matchesDayAndDate;
            });
            if (existingIdx >= 0) {
                const copy = [...list];
                copy[existingIdx] = newLog;
                return copy;
            }
            return [...list, newLog];
        };

        // Synchronously update logsRef.current so immediate sequential calls
        // (e.g. from SupersetCard's forEach loop) read up-to-date logs
        const nextLogs = upsertIntoList(logsRef.current || []);
        logsRef.current = nextLogs;
        setLogs(nextLogs);

        const hasInHistorical = (historicalLogsRef.current || []).some(l =>
            (newLog.id && l.id === newLog.id) ||
            (existingLog?.id && l.id === existingLog.id) ||
            ((l.exercise || '').trim().toLowerCase() === (newLog.exercise || '').trim().toLowerCase() && l.timestamp === newLog.timestamp)
        );
        if (hasInHistorical) {
            const nextHist = upsertIntoList(historicalLogsRef.current || []);
            historicalLogsRef.current = nextHist;
            setHistoricalLogs(nextHist);
        }

        // SQLite / Dexie Save
        persistEditedLogToDb(newLog, existingLog);

        const ENDURANCE_MODALITIES = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];
        const isEndurance = ENDURANCE_MODALITIES.includes(logData.type) || !!logData.isRun;

        if (isEdit || isRetroactive || isHistorical || isPastLogDate) {
            // Time-consistent full replay for edits, retroactive logs, and historical sessions
            const combinedAfter = getCombinedDeduplicatedLogs(nextLogs, historicalLogsRef.current);
            const affectedSet = new Set();
            if (!isEndurance && newLog.exercise) affectedSet.add(newLog.exercise);
            if (existingLog?.exercise && existingLog.exercise !== newLog.exercise) {
                const prevEndurance = ENDURANCE_MODALITIES.includes(existingLog.type) || !!existingLog.isRun;
                if (!prevEndurance) affectedSet.add(existingLog.exercise);
            }
            const affectedExercises = isEndurance && affectedSet.size === 0
                ? []
                : (affectedSet.size > 0 ? Array.from(affectedSet) : null);

            const replayed = replayAllTimeDependentState({
                logs: combinedAfter,
                affectedExercises,
                user1RM: user1RMRef.current,
                mheStates: mheStatesRef.current,
                lifetimeStats: lifetimeStatsRef.current,
                biologicalParams: biologicalParamsRef.current,
                userRunProfile: userRunProfileRef.current,
                dailyReadiness: dailyReadinessRef.current,
                fatigueEnabled: fatigueEnabledRef.current,
                kBase,
                demographics: { sex: userSex, age: userAge, bodyweight: userBodyweight },
                previousPeakXP: Math.max(userStatsRef.current?.xp || 0, peakXPRef.current || 0),
                now: Date.now(),
                windowDays: 14,
                experienceLevel: expLevelRef.current || 'int'
            });
            applyReplayState(replayed, { sessionId });
        } else {
            // Fast live-path for brand-new sets on Today
            if (logData?.postPools) {
                const now = Date.now();
                const nextPools = createPoolState(logData.postPools);
                // Un-project today's temporary dailyReadiness discount so multi-exercise sessions
                // never compound the same daily readiness penalty across consecutive cards.
                const activeReadiness = dailyReadinessRef.current;
                if (fatigueEnabledRef.current && Number(activeReadiness?.penalty) > 0) {
                    const unitFactors = applyReadinessToPools(createPoolState(), activeReadiness);
                    const cnsFactor = unitFactors.cnsChronic;
                    const axialFactor = unitFactors.axial;
                    const preCns = Number(logData?.prePools?.cnsChronic);
                    const preAxial = Number(logData?.prePools?.axial);
                    if ((!Number.isFinite(preCns) || preCns <= cnsFactor + 1e-6) && cnsFactor > 0) {
                        nextPools.cnsChronic = Math.min(1.0, Math.max(0.01, nextPools.cnsChronic / cnsFactor));
                    }
                    if ((!Number.isFinite(preAxial) || preAxial <= axialFactor + 1e-6) && axialFactor > 0) {
                        nextPools.axial = Math.min(1.0, Math.max(0.01, nextPools.axial / axialFactor));
                    }
                }
                fatiguePoolsRef.current = nextPools;
                lastFatigueTimestampRef.current = now;
                setFatiguePools(nextPools);
                setLastFatigueTimestamp(now);
                setSystemicFatigue(projectPoolsToLegacyFatigue(nextPools));
            }

            // Process 1RM updates only for strength training that is NOT explicitly excluded
            if (!isEndurance && !logData.isExcluded) {
                let bestSetParams = null;
                let bestE1RM = 0;

                // O(1) Fast-Path: Recursive update of rolling K on Set 1 / first un-fatigued hard set
                const liftKey = getLiftKey(logData.exercise);
                const currentMheState = mheStatesRef.current[liftKey] || {};
                const base1RM = Number(user1RMRef.current[liftKey]) || currentMheState.startingStrength || 100;
                const firstHardSet = (logData.sets || []).find(s =>
                    s.type !== 'warmup' && s.type !== 'drop' && s.type !== 'myo' && s.type !== 'partial' && !s.isAutoSuggested &&
                    Number(s.weight) > 0 && Number(s.reps) > 0 && Number(s.rpe) >= 7.0
                );

                const priorExerciseHistory = logsRef.current
                    .filter(l => l && l.id !== newLog.id && !l.isExcluded && l.exercise === logData.exercise)
                    .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));
                const prevExerciseTs = priorExerciseHistory.length > 0 ? Number(priorExerciseHistory[0].timestamp) : null;
                const isDetrainedCommit = Boolean(
                    logData.isDetrainedReturn ||
                    (prevExerciseTs && (timestamp - prevExerciseTs) >= 14 * 86400000)
                );
                const effectiveLogData = isDetrainedCommit ? { ...logData, isDetrainedReturn: true } : logData;

                let updatedKState;
                if (currentMheState.k_pers && currentMheState.k_model_v === K_MODEL_VERSION && firstHardSet) {
                    updatedKState = updateRollingK(currentMheState, firstHardSet, base1RM, logData.exercise, kBase);
                } else {
                    // Initial bootstrap fallback if never learned yet (or migrating from v1 K model)
                    const fullHistory = [effectiveLogData, ...priorExerciseHistory];
                    const fullK = calculatePersonalizedK(fullHistory, logData.exercise, getExerciseDefaultK(logData.exercise, kBase));
                    updatedKState = {
                        k_pers: fullK.k,
                        k_confidence: fullK.confidence,
                        k_samples: fullK.sampleCount,
                        meanSampleK: fullK.meanSampleK,
                        k_model_v: K_MODEL_VERSION
                    };
                }

                if (engineTelemetry.isRecording) {
                    engineTelemetry.log('LEARNED_CONSTANTS', {
                        lift: logData.exercise,
                        constant: 'K_REP_ENDURANCE',
                        k: updatedKState.k_pers,
                        confidence: updatedKState.k_confidence,
                        sampleCount: updatedKState.k_samples,
                        priorK: getExerciseDefaultK(logData.exercise, kBase)
                    }, `${logData.exercise}: Learned Rep-Discrepancy Factor K = ${updatedKState.k_pers} (Confidence: ${(updatedKState.k_confidence * 100).toFixed(0)}%, Samples: ${updatedKState.k_samples})`);
                }

                logData.sets.forEach(s => {
                    if (s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial') return;
                    if (Number(s.reps) > 20) return;
                    if (!Number(s.weight) || !Number(s.reps) || !Number(s.rpe)) return;
                    // Sub-maximal sets (< RPE 7.0) do not establish or increase 1eRM
                    if (Number(s.rpe) < 7.0 && !s.isPerfectMatch) return;

                    // 1. Calculate the "Internal Optimization" 1RM (Engine: Suggestions, Daily Overload)
                    const opt1RM = calculateOptimization1RM(s, effectiveLogData, updatedKState.k_pers || getExerciseDefaultK(logData.exercise, kBase));

                    if (opt1RM > bestE1RM) {
                        bestE1RM = opt1RM;
                        bestSetParams = { ...s, opt1RM };
                    }
                });

                if (bestSetParams) {
                    const liftKey = getLiftKey(logData.exercise);

                    // Update Coaching Engine 1RM (Internal Optimization)
                    const current1RMMap = user1RMRef.current;
                    const current1RMValue = current1RMMap[liftKey] || 0;
                    let new1RMValue;

                    if (current1RMValue === 0 || priorExerciseHistory.length === 0 || isDetrainedCommit || current1RMValue > bestE1RM * 1.15) {
                        new1RMValue = bestE1RM;
                    } else {
                        const rpe = Number(bestSetParams.rpe);
                        let alpha = 0.25;
                        if (rpe >= 8.5) alpha = 0.35;
                        else if (rpe >= 7) alpha = 0.25;
                        else if (rpe >= 5) alpha = 0.10;
                        else alpha = 0.05;

                        const EMA_result = alpha * bestE1RM + (1 - alpha) * current1RMValue;
                        new1RMValue = Math.max(EMA_result, bestE1RM);
                    }
                    const nextUser1RM = { ...current1RMMap, [liftKey]: Math.round(new1RMValue * 100) / 100 };
                    user1RMRef.current = nextUser1RM;
                    setUser1RM(nextUser1RM);

                    // Update Social/Competitive PRs (Brzycki Standard)
                    const competitiveE1RM = calculateCompetitive1RM(bestSetParams.weight, bestSetParams.reps);
                    const currentLifetime = lifetimeStatsRef.current;
                    const existing = currentLifetime[liftKey];
                    let nextLifetimeStats = currentLifetime;

                    if (!existing || competitiveE1RM > existing.e1rm) {
                        nextLifetimeStats = {
                            ...currentLifetime,
                            [liftKey]: {
                                e1rm: Math.round(competitiveE1RM * 10) / 10,
                                weight: bestSetParams.weight,
                                reps: bestSetParams.reps,
                                date: Date.now()
                            }
                        };
                        lifetimeStatsRef.current = nextLifetimeStats;
                        setLifetimeStats(nextLifetimeStats);
                    }

                    // HIGH-EFFORT GATE: Only push to MHE history if the session was meaningful
                    let nextMheStates = mheStatesRef.current;
                    if (bestE1RM > 0 && (Number(bestSetParams.rpe) > 6.5 || current1RMValue === 0)) {
                        const currentMheState = mheStatesRef.current[liftKey] || {};
                        const sessionIndex = priorExerciseHistory.length + 1;
                        const lastTimestamp = prevExerciseTs;

                        try {
                            const { updatedState } = processSession(
                                liftKey,
                                bestE1RM,
                                sessionIndex,
                                currentMheState,
                                {
                                    sex: userSex,
                                    age: userAge,
                                    bodyweight: userBodyweight,
                                    startingStrength: currentMheState.startingStrength || current1RMValue || bestE1RM
                                },
                                { isCommit: true, lastTimestamp, isAutoSuggested: !!bestSetParams.isAutoSuggested }
                            );
                            const { fatigue_eta: _dropEta, ...cleanUpdatedState } = updatedState || {};
                            nextMheStates = {
                                ...mheStatesRef.current,
                                [liftKey]: {
                                    ...cleanUpdatedState,
                                    k_pers: updatedKState.k_pers,
                                    k_confidence: updatedKState.k_confidence,
                                    k_samples: updatedKState.k_samples,
                                    k_model_v: K_MODEL_VERSION
                                }
                            };
                            mheStatesRef.current = nextMheStates;
                            setMheStates(nextMheStates);
                        } catch (e) {
                            console.error("[MHE UPDATE ERROR]", e);
                        }
                    } else {
                        const { fatigue_eta: _dropEta, ...cleanMhe } = (mheStatesRef.current[liftKey] || {});
                        nextMheStates = {
                            ...mheStatesRef.current,
                            [liftKey]: {
                                ...cleanMhe,
                                k_pers: updatedKState.k_pers,
                                k_confidence: updatedKState.k_confidence,
                                k_samples: updatedKState.k_samples,
                                k_model_v: K_MODEL_VERSION
                            }
                        };
                        mheStatesRef.current = nextMheStates;
                        setMheStates(nextMheStates);
                    }

                    // ATOMIC SAVE: Use the updated ref values immediately
                    saveData({
                        user1RM: nextUser1RM,
                        lifetimeStats: nextLifetimeStats,
                        mheStates: nextMheStates,
                        sessionId: sessionId
                    });
                }
            } else if (isEndurance && !logData.isExcluded) {
                // Endurance progression & run profile autoregulation
                const now = Date.now();
                const sevenDaysAgo = now - 7 * 86400 * 1000;

                // Trailing 7-day endurance volume including newLog
                const allEnduranceLogs = [
                    ...logsRef.current.filter(l => (ENDURANCE_MODALITIES.includes(l.type) || l.isRun) && l.timestamp > sevenDaysAgo && l.id !== newLog.id),
                    newLog
                ];

                const trailing7dVol = allEnduranceLogs.reduce((sum, l) => {
                    const d = Number(l.distance || l.sets?.[0]?.distance || l.sets?.[0]?.weight || 0);
                    return sum + (d > 0 ? d : 0);
                }, 0);

                const curProfile = userRunProfileRef.current || { fiveKTime: 30, weeklyVol: 0, cs: 3.5 };
                let updatedProfile = {
                    ...curProfile,
                    weeklyVol: Math.round(trailing7dVol * 10) / 10
                };

                // If it's a run session with distance >= 1km, autoregulate 5K time and Critical Speed (CS)
                const isRunSession = logData.type === 'run' || (logData.exercise && /run|jog|treadmill|5k|10k/i.test(logData.exercise));
                const dist = Number(logData.distance || logData.sets?.[0]?.distance || logData.sets?.[0]?.weight || 0);
                const durMin = Number(logData.duration || logData.sets?.[0]?.duration || logData.sets?.[0]?.reps || 0);

                if (isRunSession && dist >= 1 && durMin > 0) {
                    // Riegel's formula projection for 5k time: t5k = t * (5 / dist)^1.06
                    const sessionRpe = Number(logData.rpe || logData.sets?.[0]?.rpe || 7);
                    const est5KTime = durMin * Math.pow(5 / dist, 1.06);

                    // If effort was high (RPE >= 7.5) or this pace implies faster 5k than current profile
                    if (est5KTime > 0 && (est5KTime < curProfile.fiveKTime || sessionRpe >= 7.5)) {
                        // Smooth adjustment with EMA (alpha: 0.25 if high effort, 0.15 if moderate)
                        const alpha = sessionRpe >= 8.5 ? 0.25 : 0.15;
                        const new5K = curProfile.fiveKTime > 0
                            ? (alpha * est5KTime + (1 - alpha) * curProfile.fiveKTime)
                            : est5KTime;
                        const bounded5K = Math.max(12, Math.min(60, new5K)); // Keep within sane bounds [12m, 60m]
                        const newCS = (5000 / (bounded5K * 60)) * 0.93;

                        updatedProfile.fiveKTime = Math.round(bounded5K * 10) / 10;
                        updatedProfile.cs = Math.round(newCS * 100) / 100;
                    }
                }

                userRunProfileRef.current = updatedProfile;
                setUserRunProfile(updatedProfile);
                saveData({
                    userRunProfile: updatedProfile,
                    sessionId: sessionId
                });
            }
        }

        // Use functional updater for drafts too
        setDrafts(prevDrafts => {
            const next = { ...prevDrafts };
            delete next[key];
            if (activeEditingDate && newLog.exercise) {
                delete next[`edit-${activeEditingDate}-${newLog.exercise}`];
            }
            return next;
        });

    }, [currentDay, trueDay, sessionId, kBase, userSex, userAge, userBodyweight, saveData, getCombinedDeduplicatedLogs, persistEditedLogToDb, applyReplayState]);

    const handleReturnToToday = useCallback(() => {
        setEditingDateStr(null);
        setCurrentDay(trueDay);
        setView('dashboard');
    }, [trueDay]);

    const handleChangeEditingDate = useCallback((newDateStr) => {
        if (!newDateStr || !/^\d{4}-\d{2}-\d{2}$/.test(newDateStr)) return;
        const todayStr = getLocalToday();
        if (newDateStr >= todayStr) {
            setEditingDateStr(null);
            setCurrentDay(trueDay);
            return;
        }
        const combined = getCombinedDeduplicatedLogs();
        const matchingDateDayLogs = combined.filter(l =>
            l && l.timestamp && l.status !== 'pending' &&
            l.type !== 'skip' && l.type !== 'raid_boss_victory' && l.type !== 'jury_duty' && l.type !== 'versus_battle_win' &&
            toLocalDateStr(l.timestamp) === newDateStr &&
            l.programDay != null && Number.isFinite(Number(l.programDay)) &&
            Number(l.programDay) >= 1 && Number(l.programDay) < trueDay
        );
        const dateMatchWithDay = matchingDateDayLogs.find(l => l.type !== 'rest') || matchingDateDayLogs[0];
        setEditingDateStr(newDateStr);
        setCurrentDay(dateMatchWithDay ? Number(dateMatchWithDay.programDay) : trueDay);
    }, [trueDay, getCombinedDeduplicatedLogs]);

    const handleOpenHistoricalEdit = useCallback((dateStr, programDay = null) => {
        const todayStr = getLocalToday();
        const cleanDate = (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()))
            ? dateStr.trim()
            : todayStr;

        if (cleanDate >= todayStr) {
            if (programDay != null && Number.isFinite(Number(programDay)) && Number(programDay) >= 1 && Number(programDay) < trueDay) {
                setEditingDateStr(todayStr);
                setCurrentDay(Number(programDay));
            } else {
                setEditingDateStr(null);
                setCurrentDay(trueDay);
            }
            setView('dashboard');
            return;
        }

        let targetDay = null;
        if (programDay != null && Number.isFinite(Number(programDay)) && Number(programDay) >= 1 && Number(programDay) < trueDay) {
            targetDay = Number(programDay);
        } else {
            const combined = getCombinedDeduplicatedLogs();
            const dateMatchWithDay = combined.find(l =>
                l && l.timestamp && toLocalDateStr(l.timestamp) === cleanDate &&
                l.programDay != null && Number.isFinite(Number(l.programDay)) &&
                Number(l.programDay) >= 1 && Number(l.programDay) < trueDay
            );
            if (dateMatchWithDay) {
                targetDay = Number(dateMatchWithDay.programDay);
            }
        }

        setEditingDateStr(cleanDate);
        setCurrentDay(targetDay !== null ? targetDay : trueDay);
        setView('dashboard');
    }, [trueDay, getCombinedDeduplicatedLogs]);

    const applyTemplateToRetroactiveDate = useCallback((dateStr, templateDayKey, fallbackDayId = null, forceDateScoped = true) => {
        const todayStr = getLocalToday();
        const cleanDate = (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()))
            ? dateStr.trim()
            : todayStr;
        const currentProg = programRef.current || program;
        const sourceDay = currentProg[String(templateDayKey)];
        if (!sourceDay) return false;

        const prog = { ...currentProg };
        if (!forceDateScoped || cleanDate >= todayStr) {
            const targetDay = fallbackDayId || trueDay;
            const key = 's' + targetDay;
            const exercises = (sourceDay.exercises || sourceDay.lifts || []).map((e, idx) => ({
                ...(typeof e === 'string' ? { name: e } : e),
                id: `s${targetDay}-${Date.now()}-${idx}`
            }));
            prog[key] = {
                ...sourceDay,
                name: sourceDay.name || `Day ${templateDayKey}`,
                exercises
            };
        } else {
            const dateKey = `sdate_${cleanDate}`;
            const exercises = (sourceDay.exercises || sourceDay.lifts || []).map((e, idx) => ({
                ...(typeof e === 'string' ? { name: e } : e),
                id: `sdate-${cleanDate}-${Date.now()}-${idx}`
            }));
            prog[dateKey] = {
                ...sourceDay,
                name: sourceDay.name || `Day ${templateDayKey}`,
                exercises
            };
        }

        const cleanProg = normalizeProgram(prog);
        setProgram(cleanProg);
        saveData({ program: cleanProg });
        return true;
    }, [program, trueDay, saveData]);

    const handleInsertPastWorkout = useCallback((dateStr, templateDayKey) => {
        const todayStr = getLocalToday();
        const cleanDate = (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()))
            ? dateStr.trim()
            : todayStr;
        applyTemplateToRetroactiveDate(cleanDate, templateDayKey, trueDay, true);
        if (cleanDate >= todayStr) {
            setEditingDateStr(null);
            setCurrentDay(trueDay);
        } else {
            const combined = getCombinedDeduplicatedLogs();
            const matchingDateDayLogs = combined.filter(l =>
                l && l.timestamp && l.status !== 'pending' &&
                l.type !== 'skip' && l.type !== 'raid_boss_victory' && l.type !== 'jury_duty' && l.type !== 'versus_battle_win' &&
                toLocalDateStr(l.timestamp) === cleanDate &&
                l.programDay != null && Number.isFinite(Number(l.programDay)) &&
                Number(l.programDay) >= 1 && Number(l.programDay) < trueDay
            );
            const dateMatchWithDay = matchingDateDayLogs.find(l => l.type !== 'rest') || matchingDateDayLogs[0];
            setEditingDateStr(cleanDate);
            setCurrentDay(dateMatchWithDay ? Number(dateMatchWithDay.programDay) : trueDay);
        }
        setView('dashboard');
    }, [applyTemplateToRetroactiveDate, trueDay, getCombinedDeduplicatedLogs]);

    const handleInsertRetroactiveProgramDay = useCallback((dayId, dateStr, templateDayKey) => {
        const todayStr = getLocalToday();
        const activeEditDate = editingDateStrRef.current;
        const isExplicitDate = Boolean(activeEditDate && activeEditDate < todayStr);
        applyTemplateToRetroactiveDate(isExplicitDate ? activeEditDate : dateStr, templateDayKey, dayId, isExplicitDate);
    }, [applyTemplateToRetroactiveDate]);

    const handleSaveHistoricalSession = useCallback(({ day, dateStr } = {}) => {
        const todayStr = getLocalToday();
        const targetDayNum = Number(day ?? currentDayRef.current ?? currentDay);
        const combinedBefore = getCombinedDeduplicatedLogs(logsRef.current, historicalLogsRef.current);
        let effectiveDateStr = (typeof dateStr === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim()))
            ? dateStr.trim()
            : (editingDateStrRef.current || resolveHistoricalDateForDay({
                targetDay: targetDayNum,
                trueDay: trueDayRef.current,
                logs: combinedBefore,
                lastAdvanceDate: lastAdvanceDateRef.current,
                now: Date.now()
            }));
        if (effectiveDateStr > todayStr) effectiveDateStr = todayStr;

        const matchingDateLogs = combinedBefore.filter(l =>
            l && l.timestamp && toLocalDateStr(l.timestamp) === effectiveDateStr
        );
        const targetTs = resolveTargetSessionTimestamp(effectiveDateStr, matchingDateLogs, Date.now());
        const retroSessionId = `retro_${effectiveDateStr}`;
        const editDraftPrefix = `edit-${effectiveDateStr}-`;
        const dayDraftPrefix = targetDayNum < trueDayRef.current ? `${targetDayNum}-` : null;

        const currentDrafts = { ...(draftsRef.current || {}) };
        const convertedDraftLogs = [];
        const updatedDraftLogs = [];
        let draftsChanged = false;

        for (const [dKey, draftVal] of Object.entries(currentDrafts)) {
            let exName = null;
            if (dKey.startsWith(editDraftPrefix)) {
                exName = dKey.slice(editDraftPrefix.length).trim();
            } else if (dayDraftPrefix && dKey.startsWith(dayDraftPrefix)) {
                exName = dKey.slice(dayDraftPrefix.length).trim();
            } else {
                continue;
            }

            delete currentDrafts[dKey];
            draftsChanged = true;
            if (!exName) continue;

            const normEx = normalizeExerciseName(exName);
            const existingLogOnDate = matchingDateLogs.find(l =>
                l.type !== 'skip' && l.type !== 'rest' &&
                normalizeExerciseName(l.exercise || '').toLowerCase() === normEx.toLowerCase()
            );

            const meta = getExerciseMetadata(normEx);
            const cat = String(meta?.category || '').toLowerCase();
            const logType = (cat === 'endurance' || cat === 'isometric' || cat === 'bodyweight') ? cat : 'strength';

            const candidateSets = Array.isArray(draftVal) ? draftVal : (draftVal?.sets || []);
            const validSets = candidateSets.filter(s => {
                if (!s) return false;
                const w = Number(s.weight) || Number(s.suggestion?.load ?? s.suggestion) || 0;
                const r = Number(s.reps) || Number(s.suggestedReps ?? s.originalReps) || 0;
                const dur = Number(s.duration) || 0;
                if (s.isAutoSuggested && !existingLogOnDate && !(Number(s.weight) > 0)) {
                    return w > 0 && (r > 0 || dur > 0);
                }
                if (logType === 'strength' && !existingLogOnDate) {
                    return w > 0 && r > 0;
                }
                return w > 0 || r > 0 || dur > 0;
            }).map(s => {
                const effWeight = Number(s.weight) || Number(s.suggestion?.load ?? s.suggestion) || 0;
                const effReps = Number(s.reps) || Number(s.suggestedReps ?? s.originalReps) || 0;
                const effRpe = Number(s.rpe) || Number(s.suggestedRPE ?? s.originalRPE) || 8;
                return {
                    ...s,
                    weight: effWeight,
                    reps: effReps,
                    rpe: effRpe,
                    type: s.type || 'normal',
                    restTime: Number(s.restTime) || 0,
                    isAutoSuggested: (s.weight === null || s.weight === '' || s.isAutoSuggested) && !(Number(s.weight) > 0)
                        ? true
                        : undefined
                };
            });

            if (validSets.length === 0) continue;

            if (existingLogOnDate) {
                const updatedLog = {
                    ...existingLogOnDate,
                    sets: validSets,
                    isRetroactiveEdit: true,
                    status: 'committed',
                    ...(draftVal?._notes !== undefined ? { notes: draftVal._notes } : {})
                };
                updatedDraftLogs.push({ oldLog: existingLogOnDate, newLog: updatedLog });
            } else {
                convertedDraftLogs.push({
                    id: `log_hist_${Date.now()}_${Math.random().toString(36).substr(2, 7)}`,
                    exercise: normEx,
                    programDay: targetDayNum < trueDayRef.current ? targetDayNum : null,
                    timestamp: targetTs,
                    sessionId: retroSessionId,
                    isRetroactiveEdit: true,
                    status: 'committed',
                    sets: validSets,
                    type: logType,
                    ...(draftVal?._notes !== undefined ? { notes: draftVal._notes } : {})
                });
            }
        }

        if (convertedDraftLogs.length > 0) {
            const slotExs = (programRef.current || program)?.[`sdate_${effectiveDateStr}`]?.exercises || [];
            const orderMap = new Map();
            slotExs.forEach((ex, idx) => {
                const k = normalizeExerciseName(ex?.name || ex || '').toLowerCase();
                if (k && !orderMap.has(k)) orderMap.set(k, idx);
            });
            convertedDraftLogs.sort((a, b) => {
                const ia = orderMap.get(normalizeExerciseName(a.exercise).toLowerCase()) ?? 999999;
                const ib = orderMap.get(normalizeExerciseName(b.exercise).toLowerCase()) ?? 999999;
                return ia - ib;
            });
            const [y, m, d] = effectiveDateStr.split('-').map(Number);
            const dayMaxTs = new Date(y, m - 1, d, 23, 59, 0, 0).getTime();
            convertedDraftLogs.forEach((l, idx) => {
                l.timestamp = Math.min(dayMaxTs, targetTs + idx * 60000);
            });
        }

        let nextLogs = [...(logsRef.current || [])];
        let nextHist = [...(historicalLogsRef.current || [])];
        let histChanged = false;

        if (updatedDraftLogs.length > 0) {
            updatedDraftLogs.forEach(({ oldLog, newLog }) => {
                const replaceIn = (arr) => arr.map(l => {
                    if (!l) return l;
                    if (oldLog.id != null && l.id != null && String(l.id) === String(oldLog.id)) return newLog;
                    if (l === oldLog || (l.timestamp === oldLog.timestamp && normalizeExerciseName(l.exercise || '').toLowerCase() === normalizeExerciseName(oldLog.exercise || '').toLowerCase())) {
                        return newLog;
                    }
                    return l;
                });
                const prevLogsSnapshot = nextLogs;
                nextLogs = replaceIn(nextLogs);
                if (!nextLogs.some((l, idx) => l !== prevLogsSnapshot[idx])) {
                    nextLogs.push(newLog);
                }
                const prevHistSnapshot = nextHist;
                nextHist = replaceIn(nextHist);
                if (nextHist.some((l, idx) => l !== prevHistSnapshot[idx])) {
                    histChanged = true;
                }
                persistEditedLogToDb(newLog, oldLog);
            });
        }

        if (convertedDraftLogs.length > 0) {
            nextLogs = [...nextLogs, ...convertedDraftLogs];
            convertedDraftLogs.forEach(l => {
                dbService.saveLog(l).catch(err => console.error('[HIST-SAVE] Failed to save draft log:', err));
            });
        }

        if (updatedDraftLogs.length > 0 || convertedDraftLogs.length > 0) {
            logsRef.current = nextLogs;
            setLogs(nextLogs);
            if (histChanged) {
                historicalLogsRef.current = nextHist;
                setHistoricalLogs(nextHist);
            }
        }

        if (draftsChanged) {
            draftsRef.current = currentDrafts;
            setDrafts(currentDrafts);
        }

        const combinedAfter = getCombinedDeduplicatedLogs(nextLogs, historicalLogsRef.current);
        const replayed = replayAllTimeDependentState({
            logs: combinedAfter,
            affectedExercises: null,
            user1RM: user1RMRef.current,
            mheStates: mheStatesRef.current,
            lifetimeStats: lifetimeStatsRef.current,
            biologicalParams: biologicalParamsRef.current,
            userRunProfile: userRunProfileRef.current,
            dailyReadiness: dailyReadinessRef.current,
            fatigueEnabled: fatigueEnabledRef.current,
            kBase,
            demographics: { sex: userSex, age: userAge, bodyweight: userBodyweight },
            previousPeakXP: Math.max(userStatsRef.current?.xp || 0, peakXPRef.current || 0),
            now: Date.now(),
            windowDays: 14,
            experienceLevel: expLevelRef.current || 'int'
        });

        applyReplayState(replayed, draftsChanged ? { drafts: currentDrafts } : {});
        setEditingDateStr(null);
        setCurrentDay(trueDayRef.current);
        window.scrollTo(0, 0);
    }, [currentDay, kBase, userSex, userAge, userBodyweight, getCombinedDeduplicatedLogs, applyReplayState]);

    const handleBackdateCurrentSession = useCallback((targetDateStr) => {
        const res = prepareBackdatedSessionCommit({
            currentDay,
            trueDay,
            targetDateStr,
            logs: logsRef.current || logs,
            drafts: draftsRef.current || drafts,
            program: programRef.current || program,
            sessionId,
            userStats: userStatsRef.current,
            peakXP: Math.max(userStatsRef.current?.xp || 0, peakXPRef.current || 0),
            user1RM: user1RMRef.current,
            now: Date.now()
        });
        if (!res.committed) {
            console.warn('[BACKDATE] Rejected:', res.reason);
            return;
        }

        logsRef.current = res.finalLogs;
        setLogs(res.finalLogs);
        draftsRef.current = res.cleanedDrafts;
        setDrafts(res.cleanedDrafts);
        setEditingDateStr(null);
        setCurrentDay(res.nextCurrentDay);
        setTrueDay(res.nextTrueDay);
        setSessionId(res.newSessionId);
        setLastAdvanceDate(res.newLastAdvanceDate);

        const todayStr = getLocalToday();
        if (dailyReadinessRef.current && dailyReadinessRef.current.date !== todayStr) {
            dailyReadinessRef.current = null;
            setDailyReadiness(null);
        }

        if (Array.isArray(res.modifiedLogs) && res.modifiedLogs.length > 0) {
            res.modifiedLogs.forEach(l => {
                dbService.saveLog(l).catch(err => console.error('[BACKDATE] saveLog error:', err));
            });
        }

        const combinedAfter = getCombinedDeduplicatedLogs(res.finalLogs, historicalLogsRef.current);
        const replayed = replayAllTimeDependentState({
            logs: combinedAfter,
            affectedExercises: null,
            user1RM: user1RMRef.current,
            mheStates: mheStatesRef.current,
            lifetimeStats: lifetimeStatsRef.current,
            biologicalParams: biologicalParamsRef.current,
            userRunProfile: userRunProfileRef.current,
            dailyReadiness: dailyReadinessRef.current,
            fatigueEnabled: fatigueEnabledRef.current,
            kBase,
            demographics: { sex: userSex, age: userAge, bodyweight: userBodyweight },
            previousPeakXP: Math.max(userStatsRef.current?.xp || 0, peakXPRef.current || 0),
            now: Date.now(),
            windowDays: 14,
            experienceLevel: expLevelRef.current || 'int'
        });

        applyReplayState(replayed, {
            currentDay: res.nextCurrentDay,
            trueDay: res.nextTrueDay,
            sessionId: res.newSessionId,
            lastAdvanceDate: res.newLastAdvanceDate,
            drafts: res.cleanedDrafts
        });

        window.scrollTo(0, 0);
    }, [currentDay, trueDay, logs, drafts, program, sessionId, kBase, userSex, userAge, userBodyweight, getCombinedDeduplicatedLogs, applyReplayState]);

    const handleSwapProgramDay = useCallback((dayA, dayBKey) => {
        const currentProg = programRef.current || program;
        const resolvedDayB = resolveCycleSlotForTemplate(dayA, dayBKey, currentProg);
        const nextProg = swapCycleDays({
            program: currentProg,
            dayA,
            dayB: resolvedDayB
        });
        setProgram(nextProg);
        saveData({ program: nextProg });
    }, [program, saveData]);

    const resolveEditableSessionSlot = useCallback((prog, dayId, isSession) => {
        const activeEditDate = editingDateStrRef.current;
        const todayStr = getLocalToday();
        const combined = getCombinedDeduplicatedLogs();
        // Only write date-scoped overrides (sdate_YYYY-MM-DD) in Explicit Calendar-Date Edit Mode.
        // Historical Program-Day browsing uses s<dayId> so edits stay isolated to that specific Program Day.
        const resolvedRetroDate = (activeEditDate && activeEditDate < todayStr) ? activeEditDate : null;

        const isRetroDateSession = Boolean(isSession && resolvedRetroDate);
        const key = isRetroDateSession
            ? `sdate_${resolvedRetroDate}`
            : (isSession ? (`s${dayId}`) : String(dayId));

        const META_TYPES = new Set(['skip', 'rest', 'raid_boss_victory', 'jury_duty', 'versus_battle_win']);
        const isNonRestEx = (ex) => Boolean(ex && ex.type !== 'rest' && !String(ex.name || ex).toLowerCase().includes('rest'));
        const normalizeExList = (list, idPrefix) => (Array.isArray(list) ? list : [])
            .filter(isNonRestEx)
            .map((e, i) => ({
                ...(typeof e === 'string'
                    ? { name: normalizeExerciseName(e), sets: 3 }
                    : { ...e, name: normalizeExerciseName(e.name || e) }),
                id: e?.id || `temp-${idPrefix}-${i}`
            }));

        const sessionLogs = isSession
            ? combined.filter(l => {
                if (!l || META_TYPES.has(l.type) || !l.timestamp) return false;
                if (isRetroDateSession) {
                    return toLocalDateStr(l.timestamp) === resolvedRetroDate;
                }
                return (String(l.programDay) === String(dayId) || String(l.day) === String(dayId)) &&
                    ((sessionId && String(l.sessionId) === String(sessionId)) || toLocalDateStr(l.timestamp) === todayStr);
            }).sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0))
            : [];

        const seenLogged = new Set();
        const loggedExs = [];
        sessionLogs.forEach((l, idx) => {
            const exName = normalizeExerciseName(l.exercise || (l.type === 'run' ? 'Running' : String(l.type || '')));
            if (exName && !seenLogged.has(exName)) {
                seenLogged.add(exName);
                loggedExs.push({
                    name: exName,
                    sets: Array.isArray(l.sets) ? l.sets.length : 3,
                    superSetId: l.superSetId,
                    id: l.id || `hist-${key}-${idx}`
                });
            }
        });

        const cycleLength = Object.keys(prog || {}).filter(k => !k.startsWith('s') && !isNaN(Number(k))).length || 7;
        const scheduleDay = getScheduleDay(dayId, cycleLength);

        let resolvedName = isRetroDateSession ? 'Past Session' : `Day ${dayId}`;
        let finalExercises = [];

        if (prog[key]) {
            const existing = prog[key];
            const planned = normalizeExList(existing.exercises || existing.lifts, key);
            const plannedNames = new Set(planned.map(ex => normalizeExerciseName(ex.name)));
            const extra = isSession
                ? loggedExs.filter(le => !plannedNames.has(normalizeExerciseName(le.name)))
                : [];
            finalExercises = [...planned, ...extra];
            resolvedName = existing.name || resolvedName;
            if (isRetroDateSession && finalExercises.length > 0 && resolvedName.toLowerCase().includes('rest')) {
                resolvedName = 'Past Session';
            }
        } else if (isRetroDateSession) {
            const templateData = Number(dayId) < trueDayRef.current
                ? (prog[`s${dayId}`] || prog[String(scheduleDay)] || null)
                : null;
            const templateExs = templateData ? normalizeExList(templateData.exercises || templateData.lifts, key) : [];
            const templateNames = new Set(templateExs.map(ex => normalizeExerciseName(ex.name)));
            const hasOverlap = loggedExs.some(le => templateNames.has(normalizeExerciseName(le.name)));

            if (loggedExs.length > 0 && (!templateExs.length || !hasOverlap)) {
                finalExercises = loggedExs;
                resolvedName = (templateData?.name && !templateData.name.toLowerCase().includes('rest'))
                    ? templateData.name
                    : 'Logged Past Session';
            } else {
                const extra = loggedExs.filter(le => !templateNames.has(normalizeExerciseName(le.name)));
                finalExercises = [...templateExs, ...extra];
                resolvedName = (templateData?.name && !templateData.name.toLowerCase().includes('rest'))
                    ? templateData.name
                    : 'Past Session';
            }
        } else if (isSession) {
            const templateData = prog[String(scheduleDay)] || { name: `Day ${scheduleDay}`, exercises: [] };
            const templateExs = normalizeExList(templateData.exercises || templateData.lifts, key);
            const templateNames = new Set(templateExs.map(ex => normalizeExerciseName(ex.name)));
            const extra = loggedExs.filter(le => !templateNames.has(normalizeExerciseName(le.name)));
            finalExercises = [...templateExs, ...extra];
            resolvedName = templateData.name || `Day ${scheduleDay}`;
        }

        const existingBase = prog[key] || {};
        return {
            key,
            isRetroDateSession,
            activeEditDate: resolvedRetroDate || activeEditDate,
            dayObj: {
                ...existingBase,
                name: resolvedName,
                exercises: finalExercises
            }
        };
    }, [getCombinedDeduplicatedLogs, sessionId]);

    const handleAdvanceDay = useCallback((earnedSessionXP) => {
        const todayStr = getLocalToday();
        if ((editingDateStrRef.current && editingDateStrRef.current < todayStr) || currentDay < trueDay) {
            handleSaveHistoricalSession({ day: currentDay, dateStr: editingDateStrRef.current || undefined });
            return;
        }
        const cycleLength = Object.keys(program).filter(k => !k.startsWith('s')).length || 7;
        const scheduleDay = getScheduleDay(currentDay, cycleLength);
        const dayData = program["s" + currentDay] || program[String(scheduleDay)];
        const isRestDay = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');
        const hasLogsToday = (logs || []).some(l =>
            (String(l.programDay) === String(currentDay) || (sessionId && String(l.sessionId) === String(sessionId))) &&
            toLocalDateStr(l.timestamp) === todayStr &&
            l.type !== 'skip' && l.type !== 'rest' && l.type !== 'raid_boss_victory'
        );
        const isHistorical = (currentDay < trueDay) && !hasLogsToday;

        // HISTORICAL GUARD: Zero out earned XP when saving/editing pure historical workouts
        let effectiveEarnedXP = isHistorical ? 0 : earnedSessionXP;

        if (isRestDay) {
            // REST DAY XP EXPLOIT GUARD:
            // 1. If today is already marked as having received Rest XP or a rest log already exists for today:
            const hasRestXPAlreadyToday = (lastRestDayXPDate === todayStr) || (logs || []).some(l => l.type === 'rest' && toLocalDateStr(l.timestamp) === todayStr);

            if (hasRestXPAlreadyToday || isHistorical) {
                effectiveEarnedXP = 0;
            } else if (typeof effectiveEarnedXP === 'number' && effectiveEarnedXP > 0) {
                setLastRestDayXPDate(todayStr);
                saveData({ lastRestDayXPDate: todayStr });
                try {
                    localStorage.setItem('pwa_last_rest_xp_date', todayStr);
                } catch (e) { }
                dbService.saveSetting('lastRestDayXPDate', todayStr).catch(() => { });
            }
        }

        // INCREMENTAL XP COUNTER: Add earned workout XP directly to running total (guarded against historical)
        if (!isHistorical && typeof effectiveEarnedXP === 'number' && effectiveEarnedXP > 0) {
            const groundTruthPrevXP = calculateTotalXP(logs, user1RM);
            const maxPlausibleXP = Math.max(groundTruthPrevXP * 1.5 + 3000, logs.length * 2000 + 1000);
            const rawXP = Math.max(userStats?.xp || 0, peakXP || 0);
            const currentXP = (logs.length === 0 || rawXP > maxPlausibleXP) ? groundTruthPrevXP : rawXP;
            const newXP = currentXP + effectiveEarnedXP;
            setPeakXP(newXP);
            saveData({ peakXP: newXP });
            try {
                localStorage.setItem('pwa_peak_xp', String(newXP));
                localStorage.setItem('pwa_total_xp', String(newXP));
            } catch (e) { }
        }

        // COMMIT PENDING LOGS
        // Find logs with current sessionId and status='pending'
        const pending = logs.filter(l => String(l.sessionId) === String(sessionId) && l.status === 'pending');
        if (pending.length > 0) {
            // Update DB
            pending.forEach(l => {
                dbService.saveLog({ ...l, status: 'committed' }).catch(e => console.error("Failed to commit log", e));
            });

            // Update local state — community stats will reactively recompute via useEffect
            const nextLogs = logs.map(l => {
                if (String(l.sessionId) === String(sessionId) && l.status === 'pending') {
                    return { ...l, status: 'committed' };
                }
                return l;
            });

            setLogs(nextLogs);
        }

        // IMMEDIATE CLOUD FLUSH: When advancing day / completing workout session,
        // publish immediately to Supabase so stats sync even if the user locks phone or closes app instantly
        if (hasSocialConsent === true) {
            try {
                const committedLogs = (logs || []).map(l => (sessionId && String(l.sessionId) === String(sessionId)) ? { ...l, status: 'committed' } : l).filter(l => l.status !== 'pending');
                const runningXP = Math.max(userStats?.xp || 0, peakXP || 0) + (effectiveEarnedXP || 0);
                const flushedStats = compileStats(
                    committedLogs,
                    user1RM,
                    userBodyweight,
                    userName,
                    lifetimeStats,
                    program,
                    currentDay,
                    runningXP
                );
                if (flushedStats) {
                    setUserStats(flushedStats);
                    publishStats(flushedStats).then(success => {
                        if (success) {
                            lastPublishedRef.current = buildPublishFingerprint(flushedStats);
                        }
                    }).catch(err => console.warn("[ADVANCE-DAY] Immediate publish warning:", err));
                }
            } catch (err) {
                console.warn("[ADVANCE-DAY] Pre-publish compile warning:", err);
            }
        }

        // Clean up drafts for this day
        setDrafts(prev => {
            const cleaned = { ...prev };
            Object.keys(cleaned).forEach(k => {
                if (k.startsWith(`${currentDay}-`)) delete cleaned[k];
            });
            return cleaned;
        });

        // If it's a rest day and they finished it, log a rest entry (only for active live day)
        if (isRestDay && !isHistorical) {
            const hasLogsToday = logs.some(l => toLocalDateStr(l.timestamp) === todayStr);
            if (!hasLogsToday) {
                const newLog = {
                    timestamp: Date.now(),
                    type: 'rest',
                    day: currentDay,
                    programDay: currentDay
                };
                setLogs(prev => [...prev, newLog]);
                dbService.saveLog(newLog).catch(e => console.error("Failed to save rest log", e));
            }
        }

        // Only decay fatigue and reset readiness when advancing live active day
        if (!isHistorical) {
            decayFatigue();
            dailyReadinessRef.current = null;
            setDailyReadiness(null);
        }

        const nextDay = currentDay + 1;
        setCurrentDay(nextDay);
        if (!isHistorical && (nextDay > trueDay || trueDay < 1)) {
            setTrueDay(nextDay);
        }

        // Endurance Phase Trigger: If it's a new week and we're in the Base phase
        if (!isHistorical && nextDay % cycleLength === 1 && endurancePhase === "base" && priorities?.includes("Endurance")) {
            // Check trailing 7-day mileage
            const sevenDaysAgo = Date.now() - (7 * 24 * 60 * 60 * 1000);
            const ENDURANCE_MODS = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];
            const recentRuns = logs.filter(l => (ENDURANCE_MODS.includes(l.type) || l.isRun) && l.timestamp > sevenDaysAgo);

            let weeklyDist = 0;
            recentRuns.forEach(r => {
                const dist = Number(r.distance || r.sets?.[0]?.distance || r.sets?.[0]?.weight || 0);
                if (dist > 0) {
                    weeklyDist += dist;
                } else if (r.sets && Array.isArray(r.sets)) {
                    r.sets.forEach(s => {
                        weeklyDist += Number(s.distance || s.weight || 0);
                    });
                }
            });

            // Trigger if volume is 80% of goalDist (e.g. they held 16km on a 20km goal)
            const targetDist = goalDist || 20;
            if (weeklyDist >= (targetDist * 0.8)) {
                setShowTempoPrompt(true);
            }
        }

        // Only generate new sessionId and update lastAdvanceDate when completing live active day
        if (!isHistorical) {
            const sid = Date.now();
            setSessionId(sid);

            const today = getLocalToday();
            setLastAdvanceDate(today);

            saveData({ sessionId: sid, lastAdvanceDate: today });
        }
        window.scrollTo(0, 0);
    }, [logs, sessionId, currentDay, program, trueDay, endurancePhase, priorities, goalDist, decayFatigue, saveData, userStats, peakXP, lastRestDayXPDate, handleSaveHistoricalSession]);

    const handleSkipDay = useCallback(() => {
        if ((editingDateStrRef.current && editingDateStrRef.current < getLocalToday()) || currentDay < trueDay) {
            return;
        }
        const newLog = {
            timestamp: Date.now(),
            type: 'skip',
            day: currentDay,
            programDay: currentDay
        };
        // Batch log addition with day advance
        setLogs(prev => [...prev, newLog]);
        dbService.saveLog(newLog).catch(e => console.error("Failed to save skip log", e));
        handleAdvanceDay();
    }, [currentDay, trueDay, handleAdvanceDay]);



    const saveStep1 = async (lifts, name, runData, goal, bw, options = {}) => {

        // 1. Update State
        if (lifts) {
            setUser1RM(lifts);
            user1RMRef.current = lifts;
        }
        if (bw) setUserBodyweight(bw);
        setUserName(name);

        // Persist demographic data for MHE priors
        const userAge = options.age || 25;
        const userSexVal = options.sex || 'M';
        setUserAge(userAge);
        setUserSex(userSexVal);

        let cs = 3.5;
        if (runData.fiveKTime > 0) {
            cs = (5000 / (runData.fiveKTime * 60)) * 0.93;
        }

        const modality = options.modality || 'run';
        const newRunProfile = { ...runData, cs, modality };
        setUserRunProfile(newRunProfile);
        setGoalDist(goal);

        let level = 'int';
        try {
            level = deriveExperienceLevel(lifts, runData, bw);
            setExpLevel(level);
            setFatigueParams({ sensitivity: getInitialFatigueSensitivity(level), errorAcc: 0, updateCount: 0 });
        } catch (err) { console.error(err); }

        // 2. Persist IMMEDIATELY
        let initialLifetime = {};
        try {
            await dbService.saveSetting('user1RM', lifts || user1RM);
            await dbService.saveSetting('userRunProfile', newRunProfile);

            // Seed lifetimeStats with onboarding lifts (reps=1, weight=1RM, e1rm=1RM)
            const sourceLifts = lifts || user1RM || {};
            Object.entries(sourceLifts).forEach(([key, val]) => {
                const v = Number(val) || 0;
                if (v > 0) {
                    initialLifetime[key] = {
                        e1rm: v,
                        weight: v,
                        reps: 1,
                        date: Date.now()
                    };
                }
            });
            setLifetimeStats(initialLifetime);
            lifetimeStatsRef.current = initialLifetime;
            await dbService.saveSetting('lifetimeStats', initialLifetime);

            await dbService.saveSetting('onboardingStep', 2);
            await dbService.saveSetting('userName', name || 'Lifter');
            await dbService.saveSetting('userBodyweight', bw);
            await dbService.saveSetting('goalDist', goal);
            await dbService.saveSetting('userAge', userAge);
            await dbService.saveSetting('userSex', userSexVal);
            await dbService.saveSetting('peakXP', 0);
            setPeakXP(0);
            setUserStats(null);
            try {
                if (name && name.trim() && name.trim() !== 'Lifter') {
                    localStorage.setItem('pwa_user_name_backup', name.trim());
                }
                localStorage.removeItem('pwa_peak_xp');
                localStorage.removeItem('pwa_total_xp');
            } catch (e) { }
            console.log("App: Step 1 Data Saved Securely");
        } catch (e) {
            console.error("App: Critical Save Failed Step 1", e);
            setModalConfig({
                title: "SAVE FAILED",
                description: "Failed to save onboarding progress. Please try again.",
                type: "danger",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
            return;
        }

        setOnboardingStep(2);
        saveData({ onboardingStep: 2, user1RM: lifts, userRunProfile: newRunProfile, lifetimeStats: initialLifetime, peakXP: 0 });
    };

    const saveStep2 = async (selectedPriorities) => {
        setPriorities(selectedPriorities);
        try {
            const targetDist = goalDist || 20;
            const initPhase = (userRunProfile.weeklyVol >= targetDist * 0.8) ? 'tempo' : 'base';
            setEndurancePhase(initPhase);

            const { program: newProg, phase, focus } = generateHybridProgram(
                goalDist,
                userRunProfile.weeklyVol,
                userRunProfile.cs,
                expLevel,
                selectedPriorities,
                peakDate,
                allowUltra,
                user1RM,
                userRunProfile,
                userBodyweight,
                initPhase
            );

            try {
                await dbService.saveSetting('priorities', selectedPriorities);
                await dbService.saveSetting('program', newProg);
                await dbService.saveSetting('onboardingStep', 3);
                console.log("App: Step 2 Data Saved Securely");
            } catch (e) {
                console.error("App: Critical Save Failed Step 2", e);
                setModalConfig({
                    title: "SAVE FAILED",
                    description: "Failed to save program.",
                    type: "danger",
                    confirmText: "OK",
                    cancelText: null,
                    onConfirm: () => setModalConfig(null)
                });
                return;
            }

            // State Updates (UI)
            setProgram(newProg);
            setProgramPhase(phase);
            setProgramFocus(focus);
            setOnboardingStep(3);

            saveData({
                priorities: selectedPriorities,
                program: newProg,
                programPhase: phase,
                programFocus: focus,
                onboardingStep: 3
            });
        } catch (err) {
            console.error("App: Generation Failed", err);
        }
    };

    const finishOnboarding = async () => {
        setOnboardingStep(0);
        setView('dashboard');
        // Force immediate save with the correct final step
        await saveData({ onboardingStep: 0 });
    };

    const handleManualSetup = async () => {
        // Create Blank 7-Day Program
        const blankProgram = {};
        for (let i = 1; i <= 7; i++) {
            blankProgram[i] = { name: `Day ${i}: Rest / Custom`, exercises: [] };
        }
        setProgram(blankProgram);
        setProgramPhase("Manual Build");
        setProgramFocus("Custom");

        // Skip Onboarding Step 3, go straight to Planner view
        setOnboardingStep(0);
        setView('program');

        // Force immediate save with correct final step
        await saveData({ onboardingStep: 0, program: blankProgram });
    };

    const handleSelectProgram = async (programData, metadata) => {
        setProgram(programData);
        setProgramPhase(metadata.title);
        setProgramFocus(metadata.metadata?.goal || "Template");
        setOnboardingStep(0);
        saveData({
            program: programData,
            programPhase: metadata.title,
            programFocus: metadata.metadata?.goal || "Template",
            onboardingStep: 0
        });
    };

    const handleExport = async (passphrase = null) => {
        if (window.isResetting || !isDbReady || dbError) return;
        try {
            await saveQueueRef.current;
            const [settings, allLogs, customDbExercises] = await Promise.all([
                dbService.getAllSettings(), dbService.getAllLogs(), dbService.getExercises()
            ]);
            const transfer = passphrase === null ? null : { passphrase, stored: await storage.get() };
            const json = await createBackupJSON({ ...settings, logs: allLogs, customDbExercises }, transfer);
            const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
            const link = document.createElement('a');
            link.href = url;
            link.download = `strengthopti_${transfer ? 'transfer' : 'training'}_${new Date().toISOString().slice(0, 10)}.json`;
            document.body.appendChild(link);
            try {
                link.click();
            } finally {
                link.remove();
                setTimeout(() => URL.revokeObjectURL(url), 30000);
            }
            setModalConfig({
                title: 'Backup ready',
                description: transfer
                    ? 'Keep the encrypted backup and passphrase separate. You need both to transfer your account.'
                    : 'This JSON file contains private training data. Store it securely.',
                type: 'success',
                confirmText: 'OK',
                onConfirm: () => setModalConfig(null)
            });
        } catch {
            setModalConfig({
                title: 'Export failed',
                description: passphrase === null
                    ? 'Check that your training database is available and the backup fits within 50MB.'
                    : 'Account transfer requires a complete recovery identity, WebCrypto and a backup under 50MB.',
                type: 'danger',
                confirmText: 'OK',
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    const executeImportData = async (backup) => {
        if (window.isResetting) return;
        window.isResetting = true;
        window.isRestoringBackup = true;
        setIsLoaded(false);
        setModalConfig(null);
        try {
            await saveQueueRef.current;
            await restoreBackup(backup, {
                db: dbService, preferences: Preferences, storage, local: localStorage, prepareIdentityRestore
            });
            clearIdentityCache();
            // The previous React state must never write over the committed backup.
            window.location.reload();
        } catch {
            if ((await Preferences.get({ key: 'backup_restore_pending' }).catch(() => ({ value: 'true' }))).value === 'true') {
                window.location.reload();
                return;
            }
            if (backup.identity) {
                const { value } = await Preferences.get({ key: 'raid_sharing_consent' }).catch(() => ({}));
                setHasSocialConsent(value === 'true');
            }
            window.isRestoringBackup = false;
            window.isResetting = false;
            setIsLoaded(true);
            setModalConfig({
                title: 'Restore failed',
                description: 'Check pending account deletion, network access for account transfers and available storage before retrying.',
                type: 'danger',
                confirmText: 'OK',
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    const processImportJsonString = async (json, passphrase) => {
        try {
            if (passphrase === undefined && safeParseBackupJSON(json)?.encrypted === true) {
                const input = React.createRef();
                setModalConfig({
                    title: 'Unlock account transfer',
                    description: (
                        <input
                            ref={input}
                            type="password"
                            autoComplete="off"
                            aria-label="Backup passphrase"
                            placeholder="Backup passphrase"
                            className="w-full rounded-xl bg-slate-950 p-3 text-white"
                        />
                    ),
                    confirmText: 'Unlock',
                    cancelText: 'Cancel',
                    onConfirm: () => {
                        const value = input.current?.value;
                        setModalConfig(null);
                        processImportJsonString(json, value || '');
                    }
                });
                return;
            }
            const backup = await readBackupJSON(json, passphrase);
            await assertRestoreAllowed(Preferences);
            setModalConfig({
                title: backup.identity ? 'Transfer account and restore' : 'Restore training data',
                description: backup.identity
                    ? 'This replaces your local workout history, settings and account keys. Your current account will be signed out. Enable community sharing again after the transfer.'
                    : 'This replaces your local workout history and training settings. Your current account stays active and may sync the restored data. Older backups can contain credentials. Protect them like passwords.',
                type: 'warning',
                details: [
                    { label: 'Backup lifter', value: backup.settings.userName || 'Lifter' },
                    { label: 'Workout logs', value: String(backup.logs.length) },
                    ...(backup.identity ? [{ label: 'Account', value: backup.identity.nostrKeys.pk.slice(0, 12) }] : [])
                ],
                confirmText: 'Replace data',
                cancelText: 'Cancel',
                onConfirm: () => executeImportData(backup)
            });
        } catch {
            setModalConfig({
                title: 'Backup unavailable',
                description: 'Check the backup format, passphrase and any pending account deletion.',
                type: 'danger',
                confirmText: 'OK',
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    const handleImport = async (eventOrString) => {
        if (typeof eventOrString === 'string') return processImportJsonString(eventOrString);
        const input = eventOrString?.target;
        const file = input?.files?.[0];
        if (!file) return;
        input.value = '';
        try {
            if (file.size > MAX_BACKUP_BYTES) throw new Error('File too large.');
            await processImportJsonString(await file.text());
        } catch {
            setModalConfig({
                title: 'File read error',
                description: 'Select a JSON backup under 50MB or paste its contents directly.',
                type: 'danger',
                confirmText: 'OK',
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    const handleDeleteLog = useCallback((ts, targetLog = null) => {
        setModalConfig({
            title: "DELETE WORKOUT LOG",
            description: "Are you sure you want to delete this workout log? This will remove the recorded sets from your history.",
            type: "danger",
            confirmText: "DELETE LOG",
            cancelText: "CANCEL",
            onConfirm: async () => {
                setModalConfig(null);
                const combinedBefore = getCombinedDeduplicatedLogs(logsRef.current, historicalLogsRef.current);
                const matchesTarget = (l) => {
                    if (!l) return false;
                    if (targetLog?.id != null && l.id != null) {
                        return String(l.id) === String(targetLog.id);
                    }
                    if (targetLog) {
                        return l === targetLog || (
                            l.timestamp === ts &&
                            normalizeExerciseName(l.exercise || '') === normalizeExerciseName(targetLog.exercise || '') &&
                            String(l.type || 'lift') === String(targetLog.type || 'lift') &&
                            String(l.programDay ?? '') === String(targetLog.programDay ?? '')
                        );
                    }
                    return l.timestamp === ts;
                };

                const matchedLogs = combinedBefore.filter(matchesTarget);
                const logToDelete = targetLog || matchedLogs[0] || null;

                const nextLogs = (logsRef.current || []).filter(l => !matchesTarget(l));
                const nextHist = (historicalLogsRef.current || []).filter(l => !matchesTarget(l));
                logsRef.current = nextLogs;
                historicalLogsRef.current = nextHist;
                setLogs(nextLogs);
                setHistoricalLogs(nextHist);

                if (nextLogs.length === 0) {
                    try { localStorage.removeItem('pwa_logs_backup'); } catch (e) { }
                }

                const remainingCombined = getCombinedDeduplicatedLogs(nextLogs, nextHist);
                const itemsToDelete = matchedLogs.length > 0 ? matchedLogs : (logToDelete ? [logToDelete] : []);
                for (const item of itemsToDelete) {
                    await deleteLogFromDbSafely(item, remainingCombined);
                }
                if (itemsToDelete.length === 0 && ts != null && dbService.deleteLog) {
                    await dbService.deleteLog(ts);
                }

                const ENDURANCE_MODALITIES = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];
                const deletedStrengthExercises = [...new Set(
                    itemsToDelete
                        .filter(l => l?.exercise && !ENDURANCE_MODALITIES.includes(l.type) && !l.isRun)
                        .map(l => l.exercise)
                )];
                const deletedAnyEndurance = itemsToDelete.some(l => ENDURANCE_MODALITIES.includes(l?.type) || l?.isRun);
                const affectedExercises = deletedStrengthExercises.length > 0
                    ? deletedStrengthExercises
                    : (deletedAnyEndurance && itemsToDelete.length > 0 ? [] : null);

                const replayed = replayAllTimeDependentState({
                    logs: remainingCombined,
                    affectedExercises,
                    user1RM: user1RMRef.current,
                    mheStates: mheStatesRef.current,
                    lifetimeStats: lifetimeStatsRef.current,
                    biologicalParams: biologicalParamsRef.current,
                    userRunProfile: userRunProfileRef.current,
                    dailyReadiness: dailyReadinessRef.current,
                    fatigueEnabled: fatigueEnabledRef.current,
                    kBase,
                    demographics: { sex: userSex, age: userAge, bodyweight: userBodyweight },
                    previousPeakXP: Math.max(userStatsRef.current?.xp || 0, peakXPRef.current || 0),
                    now: Date.now(),
                    windowDays: 14,
                    experienceLevel: expLevelRef.current || 'int'
                });
                applyReplayState(replayed);
            }
        });
    }, [kBase, userSex, userAge, userBodyweight, getCombinedDeduplicatedLogs, deleteLogFromDbSafely, applyReplayState]);

    const handleApplyImportedProgram = useCallback(async (internalProgram, title, rawProgramJson) => {
        const cleanProg = normalizeProgram(internalProgram || {});
        setProgram(cleanProg);
        setCurrentDay(1);
        setTrueDay(1);
        const goalLabel = rawProgramJson?.metadata?.goal;
        if (goalLabel) setProgramFocus(goalLabel);
        if (title) setProgramPhase(title);
        await saveData({
            program: cleanProg,
            currentDay: 1,
            trueDay: 1,
            ...(goalLabel ? { programFocus: goalLabel } : {}),
            ...(title ? { programPhase: title } : {})
        });
    }, [saveData]);

    const handleSaveImportedProgramTemplate = useCallback(async (internalProgram, title) => {
        const cleanProg = normalizeProgram(internalProgram || {});
        const existingTemplates = (await dbService.getSetting('custom_templates')) || [];
        const newTemplate = {
            id: `custom-${Date.now()}`,
            name: (title || 'AI Coach Program').trim(),
            isMultiDay: true,
            program: cleanProg,
            timestamp: Date.now()
        };
        await dbService.saveSetting('custom_templates', [...existingTemplates, newTemplate]);
    }, []);

    const handleResetProgram = () => {
        setModalConfig({
            title: "START NEW PROGRAM",
            description: "Start a new program? Your detailed workout logs and lifetime PRs will be kept intact, but your active training schedule will be cleared.",
            type: "warning",
            confirmText: "START NEW PROGRAM",
            cancelText: "CANCEL",
            onConfirm: async () => {
                setModalConfig(null);
                // Clear Program Data but keep profile/stats
                setProgram({});
                setDrafts({});
                setProgramPhase("Reset");
                setProgramFocus("None");

                // Reset Onboarding to Step 2 (Priorities/Generator) 
                setOnboardingStep(2);

                if (typeof saveData === 'function') {
                    await saveData({
                        program: {},
                        drafts: {},
                        programPhase: "Reset",
                        programFocus: "None",
                        onboardingStep: 2
                    });
                } else {
                    await dbService.saveSetting('program', {});
                    await dbService.saveSetting('drafts', {});
                    await dbService.saveSetting('programPhase', 'Reset');
                    await dbService.saveSetting('programFocus', 'None');
                    await dbService.saveSetting('onboardingStep', 2);
                }
            }
        });
    };

    const handleNavigateDay = useCallback((direction) => {
        const activeEditDate = editingDateStrRef.current;
        const todayStr = getLocalToday();

        // If viewing a standalone past calendar date (Past Log without a pinned historical programDay),
        // step backward/forward by calendar day instead of jumping back to live programDay.
        if (activeEditDate && activeEditDate < todayStr && currentDay >= trueDay) {
            const d = fromLocalDateStr(activeEditDate);
            d.setDate(d.getDate() + direction);
            const nextDateStr = toLocalDateStr(d);
            if (nextDateStr >= todayStr) {
                setEditingDateStr(null);
                setCurrentDay(trueDay);
            } else {
                const combined = getCombinedDeduplicatedLogs();
                const matchingDateDayLogs = combined.filter(l =>
                    l && l.timestamp && l.status !== 'pending' &&
                    l.type !== 'skip' && l.type !== 'raid_boss_victory' && l.type !== 'jury_duty' && l.type !== 'versus_battle_win' &&
                    toLocalDateStr(l.timestamp) === nextDateStr &&
                    l.programDay != null && Number.isFinite(Number(l.programDay)) &&
                    Number(l.programDay) >= 1 && Number(l.programDay) < trueDay
                );
                const dateMatchWithDay = matchingDateDayLogs.find(l => l.type !== 'rest') || matchingDateDayLogs[0];
                setEditingDateStr(nextDateStr);
                setCurrentDay(dateMatchWithDay ? Number(dateMatchWithDay.programDay) : trueDay);
            }
            return;
        }

        // Standard Program-Day navigation (< / > on Home View):
        // Keep editingDateStr null so each historical Program Day strictly resolves its own
        // programDay logs & template instead of letting date-only sdate_* overrides or unrelated
        // calendar-date logs duplicate across multiple days.
        const newDay = Math.max(1, currentDay + direction);
        setCurrentDay(newDay);
        setEditingDateStr(null);
    }, [currentDay, trueDay, getCombinedDeduplicatedLogs]);

    const handleAddExercise = (dayId, isSession = false) => {
        setAddingExerciseDayId(dayId);
        setAddingExerciseIsSession(isSession);
        setShowAddExerciseModal(true);
    };

    const handleSaveNewExercise = (name, customConfig, overrideDayId = null, overrideIsSession = null) => {
        if (!name) return;

        const dayId = overrideDayId ?? addingExerciseDayId ?? currentDay;
        const isSession = overrideIsSession !== null ? overrideIsSession : addingExerciseIsSession;
        const prog = { ...(programRef.current || program) };
        const { key, dayObj } = resolveEditableSessionSlot(prog, dayId, isSession);
        prog[key] = { ...dayObj, exercises: [...dayObj.exercises] };

        let derivedGroup = 'accessory';
        if (customConfig && customConfig.muscles) {
            const m = customConfig.muscles;
            if (m.quads || m.hamstrings || m.calves || m.glutes) derivedGroup = 'lower';
            else if (m.chest || m.lats || m.shoulders || m.front_delt) derivedGroup = 'upper';
        }

        // Detect type: prefer explicit type from AddExerciseModal, then keyword fallback
        const detectedType = (() => {
            // 1. Trust explicit type from the AddExerciseModal selector
            if (customConfig?.type && customConfig.type !== 'strength') return customConfig.type;

            const n = (name || '').toLowerCase();
            // 2. Endurance keywords
            if (/\b(rowing|concept2|erg|indoor row|row erg)\b/i.test(n)) return 'row';
            if (/\b(swim|swimming|pool|lap)\b/i.test(n)) return 'swim';
            if (/\b(cycle|cycling|bike|biking|ride|spinning)\b/i.test(n)) return 'cycle';
            if (/\b(hike|hiking|ruck|rucking|walk|walking)\b/i.test(n)) return 'hike';
            if (/\b(run|running|jog|sprint)\b/i.test(n)) return 'run';
            if (/\b(elliptical|cross trainer|stair|stepper|climber|skipping|jump rope)\b/i.test(n)) return 'run';
            if (n.includes('endurance')) return 'run';
            // 3. Isometric keywords
            if (/\b(plank|hold|iso|isometric|wall sit|l-sit|dead hang|hang|static)\b/i.test(n)) return 'isometric';
            // 4. Rest
            if (n.includes('rest')) return 'rest';
            // 5. Explicit strength for ambiguous terms
            if (n.includes('row') || n.includes('lat')) return 'strength';
            // 6. Fallback: use customConfig.type if set (handles 'strength' and 'bodyweight')
            return customConfig?.type || 'strength';
        })();
        const isEnduranceType = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(detectedType);
        const isIsoType = detectedType === 'isometric';
        const isBwType = detectedType === 'bodyweight';

        prog[key].exercises.push({
            id: Date.now() + Math.random(),
            name: name,
            sets: isEnduranceType ? 1 : isIsoType ? 3 : 3,
            defaultReps: isEnduranceType ? 30 : isIsoType ? 30 : 10,
            targetRpe: isEnduranceType ? 2 : isIsoType ? 7 : 8,
            rest: isEnduranceType ? 0 : 90,
            group: derivedGroup,
            type: detectedType,
            cns: customConfig?.cns || 0.5,
            axial: customConfig?.axial || 0.0,
            muscles: customConfig?.muscles || { unknown: 100 },
            increment: customConfig?.increment || 2.5
        });
        programRef.current = prog;
        setProgram(prog);
        saveData({ program: prog }); // Immediate persistence for safety
        handleUpdateExerciseLibrary(name, customConfig);
        setShowAddExerciseModal(false);
    };

    const handleUpdateExerciseLibrary = (name, customConfig) => {
        if (!name) return;
        const normName = normalizeExerciseName(name);
        const lower = normName.toLowerCase().trim();

        setExerciseLibrary(prev => {
            exerciseLibraryDirtyRef.current = true;
            const existsIndex = prev.findIndex(ex => (ex.name || '').toLowerCase().trim() === lower);

            let derivedGroup = 'accessory';
            if (customConfig && customConfig.muscles) {
                const m = customConfig.muscles;
                if (m.quads || m.hamstrings || m.calves || m.glutes) derivedGroup = 'lower';
                else if (m.chest || m.lats || m.shoulders || m.front_delt) derivedGroup = 'upper';
            }

            const newInc = Number(customConfig?.increment);
            const validInc = (!isNaN(newInc) && newInc > 0) ? newInc : 2.5;

            const entryPayload = {
                name: normName,
                group: derivedGroup,
                category: customConfig?.category || customConfig?.type || derivedGroup,
                type: customConfig?.type || 'strength',
                source: customConfig?.source || 'user',
                cns: customConfig?.cns !== undefined ? customConfig.cns : 0.5,
                axial: customConfig?.axial !== undefined ? customConfig.axial : 0.0,
                muscles: customConfig?.muscles || { unknown: 100 },
                scalar: customConfig?.scalar,
                increment: validInc
            };

            let newLib;
            if (existsIndex >= 0) {
                const old = prev[existsIndex];
                const updated = {
                    ...old,
                    ...entryPayload,
                    instructions: old.instructions || customConfig?.instructions,
                    increment: (!isNaN(newInc) && newInc > 0) ? newInc : (old.increment || 2.5)
                };
                newLib = [...prev];
                newLib[existsIndex] = updated;
                dbService.saveExercise(updated).catch(e => console.error("Failed to save exercise", e));
            } else {
                newLib = [...prev, entryPayload];
                dbService.saveExercise(entryPayload).catch(e => console.error("Failed to save exercise", e));
            }
            return newLib;
        });

        // Synchronize increment across active program days for this exercise
        if (customConfig && customConfig.increment) {
            const incVal = Number(customConfig.increment);
            if (!isNaN(incVal) && incVal > 0) {
                setProgram(prevProg => {
                    let changed = false;
                    const newProg = { ...prevProg };
                    Object.keys(newProg).forEach(k => {
                        if (newProg[k] && Array.isArray(newProg[k].exercises)) {
                            const updatedExs = newProg[k].exercises.map(ex => {
                                const exName = normalizeExerciseName(ex.name || ex).toLowerCase().trim();
                                if (exName === lower && ex.increment !== incVal) {
                                    changed = true;
                                    return { ...(typeof ex === 'string' ? { name: ex } : ex), increment: incVal };
                                }
                                return ex;
                            });
                            if (changed) {
                                newProg[k] = { ...newProg[k], exercises: updatedExs };
                            }
                        }
                    });
                    if (changed) {
                        saveData({ program: newProg });
                        return newProg;
                    }
                    return prevProg;
                });
            }
        }
    };

    const handleRenameExercise = useCallback((dayId, index, newName, isSession = false) => {
        const prog = { ...(programRef.current || program) };
        const { key, dayObj } = resolveEditableSessionSlot(prog, dayId, isSession);
        prog[key] = dayObj;

        if (prog[key] && prog[key].exercises) {
            const newExercises = [...prog[key].exercises];
            if (newExercises[index]) {
                newExercises[index] = { ...newExercises[index], name: newName };
                prog[key] = { ...prog[key], exercises: newExercises };
                programRef.current = prog;
                setProgram(prog);
                saveData({ program: prog });
            }
        }
    }, [program, saveData, resolveEditableSessionSlot]);

    const handleReorderExercise = useCallback((dayId, fromIndex, toIndex, isSession = false) => {
        const prog = { ...(programRef.current || program) };
        const { key, isRetroDateSession, activeEditDate, dayObj } = resolveEditableSessionSlot(prog, dayId, isSession);
        prog[key] = dayObj;

        if (!prog[key] || !prog[key].exercises) return;
        const newExercises = [...prog[key].exercises];
        if (fromIndex < 0 || fromIndex >= newExercises.length || toIndex < 0 || toIndex >= newExercises.length) return;
        const [moved] = newExercises.splice(fromIndex, 1);
        newExercises.splice(toIndex, 0, moved);
        prog[key] = { ...prog[key], exercises: newExercises };
        programRef.current = prog;
        setProgram(prog);
        saveData({ program: prog });

        if (!isSession) return;

        const META_TYPES = new Set(['skip', 'rest', 'raid_boss_victory', 'jury_duty', 'versus_battle_win']);
        const todayStr = getLocalToday();
        const combined = getCombinedDeduplicatedLogs(logsRef.current, historicalLogsRef.current);
        const matchesSessionLog = (l) => {
            if (!l || META_TYPES.has(l.type) || l.status === 'pending' || !l.timestamp) return false;
            if (isRetroDateSession && activeEditDate) {
                return toLocalDateStr(l.timestamp) === activeEditDate;
            }
            return (String(l.programDay) === String(dayId) || String(l.day) === String(dayId)) &&
                ((sessionId && String(l.sessionId) === String(sessionId)) || toLocalDateStr(l.timestamp) === todayStr);
        };

        const matchingLogs = combined.filter(matchesSessionLog);
        if (matchingLogs.length < 2) return;

        const orderMap = new Map();
        newExercises.forEach((ex, idx) => {
            const exKey = normalizeExerciseName(ex?.name || ex || '').toLowerCase();
            if (exKey && !orderMap.has(exKey)) orderMap.set(exKey, idx);
        });

        const sortedSessionLogs = [...matchingLogs].sort((a, b) => {
            const ka = normalizeExerciseName(a.exercise || (a.type === 'run' ? 'Running' : '')).toLowerCase();
            const kb = normalizeExerciseName(b.exercise || (b.type === 'run' ? 'Running' : '')).toLowerCase();
            const ia = orderMap.has(ka) ? orderMap.get(ka) : 999999;
            const ib = orderMap.has(kb) ? orderMap.get(kb) : 999999;
            if (ia !== ib) return ia - ib;
            return (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0);
        });

        const targetLocalDateStr = (isRetroDateSession && activeEditDate)
            ? activeEditDate
            : toLocalDateStr(sortedSessionLogs[0].timestamp);
        const [y, m, d] = targetLocalDateStr.split('-').map(Number);
        const dayStart = new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
        const dayMaxEnd = new Date(y, m - 1, d, 23, 59, 0, 0).getTime();
        const minTs = Math.min(...sortedSessionLogs.map(l => Number(l.timestamp) || dayStart));
        const baseSessionTs = Math.max(
            dayStart,
            Math.min(minTs, dayMaxEnd - Math.max(0, sortedSessionLogs.length - 1) * 60000)
        );

        const replacements = new Map();
        let didAnyTsChange = false;
        sortedSessionLogs.forEach((origLog, orderIdx) => {
            const newTs = Math.min(dayMaxEnd, baseSessionTs + orderIdx * 60000);
            if (newTs !== Number(origLog.timestamp)) {
                didAnyTsChange = true;
            }
            replacements.set(origLog, { ...origLog, timestamp: newTs });
        });

        if (!didAnyTsChange) return;

        const matchOriginal = (candidate, origLog) => {
            if (candidate === origLog) return true;
            if (candidate?.id != null && origLog?.id != null && String(candidate.id) === String(origLog.id)) return true;
            return candidate?.timestamp === origLog?.timestamp &&
                normalizeExerciseName(candidate?.exercise || '').toLowerCase() === normalizeExerciseName(origLog?.exercise || '').toLowerCase() &&
                String(candidate?.programDay ?? '') === String(origLog?.programDay ?? '');
        };

        const applyTimestampReplacements = (list) => (list || []).map((item) => {
            for (const [origLog, updatedLog] of replacements.entries()) {
                if (matchOriginal(item, origLog)) return updatedLog;
            }
            return item;
        });

        const nextLogs = applyTimestampReplacements(logsRef.current);
        const nextHist = applyTimestampReplacements(historicalLogsRef.current);
        logsRef.current = nextLogs;
        historicalLogsRef.current = nextHist;
        setLogs(nextLogs);
        setHistoricalLogs(nextHist);

        for (const [origLog, updatedLog] of replacements.entries()) {
            if (origLog.timestamp !== updatedLog.timestamp) {
                persistEditedLogToDb(updatedLog, origLog);
            }
        }

        const affectedExerciseNames = Array.from(new Set(
            sortedSessionLogs
                .filter(l => l && l.exercise && !['run', 'cycle', 'swim', 'row', 'hike', 'endurance'].includes(l.type) && !l.isRun)
                .map(l => l.exercise)
        ));
        const remainingCombined = getCombinedDeduplicatedLogs(nextLogs, nextHist);
        setTimeout(() => {
            if (window.isResetting) return;
            const replayed = replayAllTimeDependentState({
                logs: remainingCombined,
                affectedExercises: affectedExerciseNames,
                user1RM: user1RMRef.current,
                mheStates: mheStatesRef.current,
                lifetimeStats: lifetimeStatsRef.current,
                biologicalParams: biologicalParamsRef.current,
                userRunProfile: userRunProfileRef.current,
                dailyReadiness: dailyReadinessRef.current,
                fatigueEnabled: fatigueEnabledRef.current,
                kBase,
                demographics: { sex: userSex, age: userAge, bodyweight: userBodyweight },
                previousPeakXP: Math.max(userStatsRef.current?.xp || 0, peakXPRef.current || 0),
                now: Date.now(),
                windowDays: 14,
                experienceLevel: expLevelRef.current || 'int'
            });
            applyReplayState(replayed);
        }, 0);
    }, [program, saveData, resolveEditableSessionSlot, sessionId, getCombinedDeduplicatedLogs, persistEditedLogToDb, kBase, userSex, userAge, userBodyweight, applyReplayState]);

    const handleDeleteExercise = useCallback((dayId, index, isSession = false, exerciseIdentifier = null) => {
        setModalConfig({
            title: "DELETE EXERCISE",
            description: "Remove this exercise from your workout schedule?",
            type: "danger",
            confirmText: "DELETE",
            cancelText: "CANCEL",
            onConfirm: async () => {
                setModalConfig(null);
                const prog = { ...(programRef.current || program) };
                const { key, isRetroDateSession, activeEditDate, dayObj } = resolveEditableSessionSlot(prog, dayId, isSession);
                prog[key] = dayObj;

                if (prog[key] && prog[key].exercises) {
                    const newExercises = prog[key].exercises.filter((e, i) => {
                        if (exerciseIdentifier) {
                            if (e.id && String(e.id) === String(exerciseIdentifier)) return false;
                            if (normalizeExerciseName(e.name || e) === normalizeExerciseName(exerciseIdentifier)) return false;
                        }
                        return i !== index;
                    });
                    prog[key] = { ...prog[key], exercises: newExercises };
                    setProgram(prog);
                    saveData({ program: prog });
                }

                // Clean draft for this exercise
                if (exerciseIdentifier) {
                    const cleanName = normalizeExerciseName(exerciseIdentifier);
                    setDrafts(prev => {
                        const cleaned = { ...prev };
                        delete cleaned[`${dayId}-${cleanName}`];
                        delete cleaned[`${dayId}-${exerciseIdentifier}`];
                        if (activeEditDate) {
                            delete cleaned[`edit-${activeEditDate}-${cleanName}`];
                            delete cleaned[`edit-${activeEditDate}-${exerciseIdentifier}`];
                        }
                        return cleaned;
                    });

                    const matchesDeletedExerciseLog = (l) => {
                        if (!l) return false;
                        const matchesEx = normalizeExerciseName(l.exercise) === cleanName || String(l.id) === String(exerciseIdentifier);
                        if (!matchesEx) return false;
                        if (isRetroDateSession) {
                            return l.timestamp && toLocalDateStr(l.timestamp) === activeEditDate;
                        }
                        return String(l.programDay) === String(dayId) || String(l.day) === String(dayId);
                    };

                    const combinedBefore = getCombinedDeduplicatedLogs(logsRef.current, historicalLogsRef.current);
                    const removedLogs = combinedBefore.filter(matchesDeletedExerciseLog);
                    if (removedLogs.length > 0) {
                        const nextLogs = (logsRef.current || []).filter(l => !matchesDeletedExerciseLog(l));
                        const nextHist = (historicalLogsRef.current || []).filter(l => !matchesDeletedExerciseLog(l));
                        logsRef.current = nextLogs;
                        historicalLogsRef.current = nextHist;
                        setLogs(nextLogs);
                        setHistoricalLogs(nextHist);

                        const remainingCombined = getCombinedDeduplicatedLogs(nextLogs, nextHist);
                        for (const item of removedLogs) {
                            await deleteLogFromDbSafely(item, remainingCombined);
                        }

                        if (removedLogs.some(l => l.status !== 'pending')) {
                            const replayed = replayAllTimeDependentState({
                                logs: remainingCombined,
                                affectedExercises: cleanName ? [cleanName] : null,
                                user1RM: user1RMRef.current,
                                mheStates: mheStatesRef.current,
                                lifetimeStats: lifetimeStatsRef.current,
                                biologicalParams: biologicalParamsRef.current,
                                userRunProfile: userRunProfileRef.current,
                                dailyReadiness: dailyReadinessRef.current,
                                fatigueEnabled: fatigueEnabledRef.current,
                                kBase,
                                demographics: { sex: userSex, age: userAge, bodyweight: userBodyweight },
                                previousPeakXP: Math.max(userStatsRef.current?.xp || 0, peakXPRef.current || 0),
                                now: Date.now(),
                                windowDays: 14,
                                experienceLevel: expLevelRef.current || 'int'
                            });
                            applyReplayState(replayed);
                        }
                    }
                }
            }
        });
    }, [program, saveData, resolveEditableSessionSlot, getCombinedDeduplicatedLogs, deleteLogFromDbSafely, kBase, userSex, userAge, userBodyweight, applyReplayState]);

    const handleClearPlannedExercises = useCallback((dayId) => {
        const prog = { ...program };
        const todayStr = getLocalToday();
        const { key, isRetroDateSession, activeEditDate, dayObj } = resolveEditableSessionSlot(prog, dayId, true);
        const combined = getCombinedDeduplicatedLogs();
        const loggedNames = new Set(
            combined.filter(l => {
                if (!l || !l.exercise) return false;
                if (isRetroDateSession) {
                    return l.timestamp && toLocalDateStr(l.timestamp) === activeEditDate;
                }
                return (String(l.programDay) === String(dayId) || String(l.day) === String(dayId)) &&
                    ((sessionId && String(l.sessionId) === String(sessionId)) || toLocalDateStr(l.timestamp) === todayStr);
            }).map(l => normalizeExerciseName(l.exercise))
        );

        const keptExercises = (dayObj.exercises || []).filter(ex => loggedNames.has(normalizeExerciseName(ex.name || ex)));
        prog[key] = { ...dayObj, exercises: keptExercises };

        const cleanProg = normalizeProgram(prog);
        setProgram(cleanProg);
        saveData({ program: cleanProg });
    }, [program, sessionId, saveData, resolveEditableSessionSlot, getCombinedDeduplicatedLogs]);

    const handleUpdateProfile = async (newLifts, newRun, newName) => {
        const dataToSave = {};

        // 1. Independent Name Update
        let effectiveName = userName;
        let nameToUpdate = null;
        if (newName !== undefined && newName !== null) {
            const trimmedName = (typeof newName === 'string' && newName.trim()) ? newName.trim() : userName;
            if (trimmedName) {
                setUserName(trimmedName);
                dataToSave.userName = trimmedName;
                effectiveName = trimmedName;
                nameToUpdate = trimmedName;
            }
        }

        // 2. Independent Baseline Lifts Update
        const effectiveLifts = (newLifts !== undefined && newLifts !== null) ? newLifts : user1RM;
        if (newLifts !== undefined && newLifts !== null) {
            setUser1RM(newLifts);
            dataToSave.user1RM = newLifts;
        }

        // 3. Independent Running Profile Update
        const effectiveRun = (newRun !== undefined && newRun !== null) ? newRun : userRunProfile;
        if (newRun !== undefined && newRun !== null) {
            setUserRunProfile(newRun);
            dataToSave.userRunProfile = newRun;
        }

        // Synchronize manual overrides with lifetimeStats if newLifts was updated
        const updatedLifetime = { ...lifetimeStats };
        let modifiedLifetime = false;
        if (newLifts) {
            Object.entries(newLifts).forEach(([key, val]) => {
                const v = Number(val) || 0;
                if (v > 0) {
                    const existing = updatedLifetime[key];
                    if (!existing || v > existing.e1rm) {
                        updatedLifetime[key] = {
                            e1rm: v,
                            weight: v,
                            reps: 1,
                            date: Date.now()
                        };
                        modifiedLifetime = true;
                    }
                }
            });
        }

        if (modifiedLifetime) {
            setLifetimeStats(updatedLifetime);
            lifetimeStatsRef.current = updatedLifetime;
            dataToSave.lifetimeStats = updatedLifetime;
        }

        if (Object.keys(dataToSave).length > 0) {
            saveData(dataToSave);
        }

        // 4. Update cloud name directly in Supabase only when social consent is enabled
        if (nameToUpdate && hasSocialConsent === true) {
            try {
                if (import.meta.env.DEV) {
                    console.log("[PROFILE] Updating Supabase cloud profile name to:", nameToUpdate);
                }
                await updateCloudProfileName(nameToUpdate);
            } catch (cloudErr) {
                console.warn("[PROFILE] Direct cloud name update warning:", cloudErr);
            }
        }

        // 5. Immediate cloud profile republish with current effective state
        try {
            const committedLogs = (logs || []).filter(l => l.status !== 'pending');
            const stats = compileStats(
                committedLogs,
                effectiveLifts,
                userBodyweight,
                effectiveName,
                modifiedLifetime ? updatedLifetime : lifetimeStats,
                program,
                currentDay,
                peakXP
            );
            if (stats) {
                setUserStats(stats);
                if (hasSocialConsent === true) {
                    await publishStats(stats);
                }
            }
        } catch (err) {
            console.error("[PROFILE] Failed to republish stats after profile update:", err);
        }
    };

    const handleRegenerate = (newSettings) => {
        // Update State from Settings
        if (newSettings.priorities) setPriorities(newSettings.priorities);
        if (newSettings.peakDate !== undefined) setPeakDate(newSettings.peakDate);
        if (newSettings.peakType !== undefined) setPeakType(newSettings.peakType);
        if (newSettings.allowUltra !== undefined) setAllowUltra(newSettings.allowUltra);
        if (newSettings.goalDist !== undefined) setGoalDist(newSettings.goalDist);

        // Regenerate
        const p = newSettings.priorities || priorities;
        const peak = newSettings.peakDate !== undefined ? newSettings.peakDate : peakDate;
        const ultra = newSettings.allowUltra !== undefined ? newSettings.allowUltra : allowUltra;
        const goal = newSettings.goalDist !== undefined ? newSettings.goalDist : goalDist;

        const currentLifts = newSettings.lifts || user1RM;
        const currentRun = newSettings.run || userRunProfile;

        const targetD = goal || 20;
        const regenPhase = (currentRun.weeklyVol >= targetD * 0.8) ? 'tempo' : 'base';
        setEndurancePhase(regenPhase);

        const { program: newProg, phase, focus } = generateHybridProgram(
            goal,
            currentRun.weeklyVol,
            currentRun.cs,
            expLevel,
            p,
            peak,
            ultra,
            currentLifts,
            currentRun,
            userBodyweight,
            regenPhase
        );
        setProgram(newProg);
        setProgramPhase(phase);
        setProgramFocus(focus);
        setModalConfig({
            title: "PROGRAM REGENERATED",
            description: "Your training program has been successfully recalculated and updated.",
            type: "success",
            confirmText: "OK",
            cancelText: null,
            onConfirm: () => setModalConfig(null)
        });
    };

    const handleInsertRestDay = (dayId) => {
        const prog = { ...program };
        const activeEditDate = editingDateStrRef.current;
        const todayStr = getLocalToday();
        const key = (activeEditDate && activeEditDate < todayStr) ? `sdate_${activeEditDate}` : ("s" + dayId);
        prog[key] = { name: "Rest Day", exercises: [] };
        const cleanProg = normalizeProgram(prog);
        setProgram(cleanProg);
        saveData({ program: cleanProg });
    };

    const handleInsertProgramDay = (dayId, sourceDayKey) => {
        const prog = { ...program };
        const sourceDay = prog[String(sourceDayKey)];
        if (!sourceDay) return;

        const activeEditDate = editingDateStrRef.current;
        const todayStr = getLocalToday();
        const isRetroDate = Boolean(activeEditDate && activeEditDate < todayStr);
        const key = isRetroDate ? `sdate_${activeEditDate}` : ("s" + dayId);
        const exercises = (sourceDay.exercises || sourceDay.lifts || []).map((e, idx) => ({
            ...(typeof e === 'string' ? { name: e } : e),
            id: `${key}-${Date.now()}-${idx}`
        }));

        prog[key] = {
            ...sourceDay,
            name: sourceDay.name || `Day ${sourceDayKey}`,
            exercises
        };
        const cleanProg = normalizeProgram(prog);
        setProgram(cleanProg);
        saveData({ program: cleanProg });
    };

    const handleInsertDay = (atIndex) => {
        handleInsertRestDay(atIndex);
    };

    const handleRenameDay = (dayId, newName, isSession = false) => {
        const prog = { ...program };
        const { key, dayObj } = resolveEditableSessionSlot(prog, dayId, isSession);
        prog[key] = {
            ...dayObj,
            name: newName
        };
        setProgram(prog);
        saveData({ program: prog });
    };

    const handleMoveDay = (fromIndex, toIndex) => {
        const keys = Object.keys(program)
            .filter(k => !String(k).startsWith('s') && !isNaN(Number(k)))
            .map(Number)
            .sort((a, b) => a - b);
        if (!keys.includes(fromIndex) || toIndex < 1) return;

        const newProgram = {};
        // Preserve session overrides
        Object.keys(program).forEach(k => {
            if (String(k).startsWith('s')) {
                newProgram[k] = program[k];
            }
        });

        const daysArray = keys.map(k => ({ ...program[k], originalKey: k }));
        const fromIdxInArray = daysArray.findIndex(d => d.originalKey === fromIndex);
        if (fromIdxInArray === -1) return;

        const [movedDay] = daysArray.splice(fromIdxInArray, 1);
        const insertIdx = Math.min(daysArray.length, Math.max(0, toIndex - 1));
        daysArray.splice(insertIdx, 0, movedDay);

        const newDraft = {};
        daysArray.forEach((day, idx) => {
            const { originalKey, ...dayData } = day;
            const newKey = idx + 1;
            newProgram[newKey] = dayData;
            if (programDraft && programDraft[originalKey]) {
                newDraft[newKey] = programDraft[originalKey];
            }
        });

        setProgramDraft(newDraft);
        setProgram(newProgram);
        saveData({ program: newProgram });
    };

    const [activeOutdoorExercise, setActiveOutdoorExercise] = useState(null); // { name: 'Run', type: 'run' }

    // ... (existing helper methods)

    const handleStartOutdoorSession = (exercise) => {
        backgroundRunner.start().catch((err) => console.warn('[BackgroundRunner] Gesture start error:', err));
        setActiveOutdoorExercise(exercise);
        setShowRunTracker(true);
    };

    const handleFinishRun = (runData) => {
        // Immediate UI feedback
        setShowRunTracker(false);

        try {
            // Fix: Use stored activeOutdoorExercise or runData payload for exercise and sport identification
            const exerciseName = runData.exercise || activeOutdoorExercise?.name || (typeof activeOutdoorExercise === 'string' ? activeOutdoorExercise : "Run");
            const sportType = runData.sportType || runData.type || activeOutdoorExercise?.type || 'run';
            const meta = getExerciseMetadata(exerciseName);

            // Final Effort Calculation with Moving vs Elapsed Time
            const rpe = runData.rpe || 5;
            const movingSecs = Number(runData.movingTime ?? runData.durationSeconds ?? (runData.duration ? runData.duration * 60 : 0));
            const elapsedSecs = Number(runData.elapsedTime ?? runData.durationSeconds ?? movingSecs);
            const durSeconds = movingSecs;
            const durMinutes = durSeconds > 0 ? Math.round(durSeconds / 60) : 0;
            const distKm = Number(runData.distance) || 0;
            const paceMinPerKm = runData.avgPace || (distKm > 0 && durMinutes > 0 ? durMinutes / distKm : 0);
            const avgSpeedVal = runData.avgSpeed || (durSeconds > 0 ? distKm / (durSeconds / 3600) : 0);
            const stationary = runData.isStationary || false;
            const inclineVal = runData.incline || 0;
            const eFactor = meta?.effortFactor || 1.0;
            const splitsArray = runData.splits || [];
            const elevGain = Math.round(Number(runData.elevationGain) || 0);
            const avgGapVal = Number(runData.avgGap) || 0;
            const routeArray = runData.route || [];

            const nowMs = Date.now();
            const activeBioParams = biologicalParamsRef.current || biologicalParams;
            const activeRunProfile = userRunProfileRef.current || userRunProfile;
            let preRunPools = createPoolState(fatiguePoolsRef.current || fatiguePools);
            if (lastFatigueTimestampRef.current > 0 && nowMs > lastFatigueTimestampRef.current) {
                const elapsedSec = Math.min(14 * 86400, (nowMs - lastFatigueTimestampRef.current) / 1000);
                preRunPools = advancePools(preRunPools, elapsedSec, activeBioParams, { enduranceProfile: activeRunProfile });
            }
            const effectivePreRunPools = fatigueEnabled
                ? applyReadinessToPools(preRunPools, dailyReadinessRef.current || dailyReadiness)
                : preRunPools;
            const runEnduranceRpe = Math.min(10, Math.max(4, Number(rpe) <= 5 ? 3.5 + Number(rpe) * 1.2 : Number(rpe)));
            const postRunPools = fatigueEnabled
                ? depletePoolsFromSet(
                    effectivePreRunPools,
                    { duration: Math.max(1, durMinutes), reps: Math.max(1, durMinutes), rpe: runEnduranceRpe, type: sportType },
                    100,
                    exerciseName,
                    activeBioParams,
                    { experienceLevel: expLevel, type: 'endurance', sportType, bodyweight: Number(userBodyweight) || 75 }
                )
                : effectivePreRunPools;

            // Commit to logs with standardized unified schema
            const activeEditDate = editingDateStrRef.current;
            const todayStr = getLocalToday();
            const isRetroRun = Boolean((activeEditDate && activeEditDate < todayStr) || (currentDay < trueDay));
            const targetRunDateStr = isRetroRun
                ? (activeEditDate && activeEditDate < todayStr
                    ? activeEditDate
                    : resolveHistoricalDateForDay({
                        targetDay: currentDay,
                        trueDay,
                        logs: getCombinedDeduplicatedLogs(),
                        lastAdvanceDate: lastAdvanceDateRef.current,
                        now: nowMs
                    }))
                : todayStr;
            const runTimestamp = isRetroRun
                ? resolveTargetSessionTimestamp(targetRunDateStr, getCombinedDeduplicatedLogs(), nowMs)
                : nowMs;

            const newLog = {
                exercise: exerciseName,
                timestamp: runTimestamp,
                sessionId: isRetroRun ? `retro_${targetRunDateStr}` : sessionId,
                distance: distKm,
                duration: durMinutes,
                durationSeconds: durSeconds,
                movingTime: movingSecs,
                elapsedTime: elapsedSecs,
                pace: paceMinPerKm,
                avgPace: paceMinPerKm,
                avgSpeed: avgSpeedVal,
                rpe: rpe,
                isStationary: stationary,
                incline: inclineVal,
                effortFactor: eFactor,
                elevationGain: elevGain,
                avgGap: avgGapVal,
                splits: splitsArray,
                route: routeArray,
                sportType: sportType,
                type: sportType,
                prePools: effectivePreRunPools,
                postPools: postRunPools,
                sets: [{
                    duration: durMinutes,
                    durationSeconds: durSeconds,
                    movingTime: movingSecs,
                    elapsedTime: elapsedSecs,
                    distance: distKm,
                    weight: distKm, // Backward compatibility for legacy consumers reading s.weight
                    reps: durMinutes, // Backward compatibility for legacy consumers reading s.reps
                    pace: paceMinPerKm,
                    avgSpeed: avgSpeedVal,
                    rpe: rpe,
                    isStationary: stationary,
                    incline: inclineVal,
                    effortFactor: eFactor,
                    type: sportType,
                    elevationGain: elevGain,
                    avgGap: avgGapVal,
                    splits: splitsArray,
                    route: routeArray
                }],
                programDay: (isRetroRun && currentDay >= trueDay) ? null : currentDay,
                ...(isRetroRun ? { targetDateStr: targetRunDateStr, isRetroactiveEdit: true } : {})
            };

            const runDraftKey = (activeEditDate && activeEditDate < todayStr)
                ? `edit-${activeEditDate}-${exerciseName}`
                : `${currentDay}-${exerciseName}`;
            handleCommitLog(runDraftKey, newLog);
            setLastRunData({
                ...runData,
                ...newLog,
                exercise: exerciseName,
                sportType: sportType,
                distance: distKm,
                pace: paceMinPerKm,
                avgPace: paceMinPerKm,
                avgSpeed: avgSpeedVal,
                duration: durSeconds,
                durationSeconds: durSeconds,
                durationMinutes: durMinutes,
                movingTime: movingSecs,
                elapsedTime: elapsedSecs,
                elevationGain: elevGain,
                avgGap: avgGapVal,
                splits: splitsArray,
                route: routeArray
            });
            setShowRunSummary(true);
        } catch (e) {
            console.error("App: handleFinishRun failed", e);
            setModalConfig({
                title: "ACTIVITY SAVE ERROR",
                description: "Error finishing activity. Technical details logged to console.",
                type: "danger",
                confirmText: "OK",
                cancelText: null,
                onConfirm: () => setModalConfig(null)
            });
        }
    };

    const handleSaveAsTemplate = (dayData) => {
        if (!dayData) return;

        const isFullProgram = dayData._fullProgram === true;
        const defaultName = isFullProgram ? "My Program" : (dayData.name || "Custom Workout");

        setModalConfig({
            title: isFullProgram ? "SAVE PROGRAM TEMPLATE" : "SAVE WORKOUT TEMPLATE",
            description: "Enter a name for this custom template to save it to your library:",
            type: "info",
            inputConfig: {
                defaultValue: defaultName,
                placeholder: "Template name..."
            },
            confirmText: "SAVE TEMPLATE",
            cancelText: "CANCEL",
            onConfirm: async (templateName) => {
                const finalName = (templateName || defaultName).trim();
                if (!finalName) return;
                setModalConfig(null);

                try {
                    const existingTemplates = await dbService.getSetting('custom_templates') || [];
                    let newTemplate;

                    if (isFullProgram) {
                        const programData = { ...dayData };
                        delete programData._fullProgram;
                        newTemplate = {
                            id: `custom-${Date.now()}`,
                            name: finalName,
                            isMultiDay: true,
                            program: programData,
                            timestamp: Date.now()
                        };
                    } else {
                        newTemplate = {
                            id: `custom-${Date.now()}`,
                            name: finalName,
                            exercises: dayData.exercises || dayData.lifts || [],
                            timestamp: Date.now()
                        };
                    }

                    const updatedTemplates = [...existingTemplates, newTemplate];
                    await dbService.saveSetting('custom_templates', updatedTemplates);
                    setModalConfig({
                        title: "TEMPLATE SAVED",
                        description: `Template "${finalName}" saved to library!`,
                        type: "success",
                        confirmText: "OK",
                        cancelText: null,
                        onConfirm: () => setModalConfig(null)
                    });
                } catch (err) {
                    console.error("Failed to save template", err);
                    setModalConfig({
                        title: "SAVE FAILED",
                        description: "Error saving template: " + (err.message || err),
                        type: "danger",
                        confirmText: "OK",
                        cancelText: null,
                        onConfirm: () => setModalConfig(null)
                    });
                }
            }
        });
    };




    const handleFetchHistoricalLogs = async (startDate, endDate) => {
        try {
            const newLogs = await dbService.getLogsByDateRange(startDate, endDate);
            setHistoricalLogs(prev => {
                const existingIds = new Set(prev.map(l => l.id));
                // Also check against main `logs` to avoid dupes if ranges overlap
                const mainLogIds = new Set(logs.map(l => l.id));

                const uniqueNew = newLogs.filter(l => !existingIds.has(l.id) && !mainLogIds.has(l.id));
                if (uniqueNew.length === 0) return prev;
                return [...prev, ...uniqueNew].sort((a, b) => b.timestamp - a.timestamp);
            });
        } catch (e) {
            console.error("Failed to fetch historical logs", e);
        }
    };

    // --- RENDER HELPERS ---
    const handleGrantSocialConsent = async () => {
        if (isDemoMode) {
            setModalConfig({
                title: 'Demo Mode', type: 'info', confirmText: 'OK',
                description: 'Cloud community sync is disabled in the interactive walkthrough preview.',
                onConfirm: () => setModalConfig(null)
            });
            return;
        }
        if (window.isResetting || deleting) return;
        if (await isCloudDeletionPending()) {
            setDeletionPending(true);
            setModalConfig({
                title: 'Deletion pending', type: 'warning', confirmText: 'OK',
                description: 'Finish account deletion in Settings before enabling community features.',
                onConfirm: () => setModalConfig(null)
            });
            return;
        }
        await Preferences.set({ key: 'raid_sharing_consent', value: 'true' });
        setHasSocialConsent(true);
        try {
            let statsToPublish = userStats;
            if (!statsToPublish || Object.keys(statsToPublish).length === 0) {
                const committedLogs = (logsRef.current || logs || []).filter(l => l.status !== 'pending');
                statsToPublish = compileStats(
                    committedLogs,
                    user1RMRef.current || user1RM,
                    userBodyweight,
                    userName || 'Lifter',
                    lifetimeStatsRef.current || lifetimeStats,
                    program,
                    currentDay,
                    peakXPRef.current || peakXP
                );
                if (statsToPublish) {
                    userStatsRef.current = statsToPublish;
                    setUserStats(statsToPublish);
                    dbService.updateStats(statsToPublish).catch(() => { });
                }
            }
            if (statsToPublish && Object.keys(statsToPublish).length > 0) {
                const ok = await publishStats(statsToPublish);
                if (ok) {
                    lastPublishedRef.current = buildPublishFingerprint(statsToPublish);
                }
            }
        } catch (err) {
            console.warn("[SocialConsent] Failed to publish initial stats after consent:", err);
        }
    };

    const handleDeclineSocialConsent = async () => {
        if (deleting || window.isResetting) return;
        setHasSocialConsent(false);
        setDeleting(true);
        const complete = await deleteCloudAccount();
        setDeleting(false);
        setDeletionPending(!complete);
        if (!complete) {
            setModalConfig({
                title: 'Deletion pending', type: 'warning', confirmText: 'OK',
                description: 'Sharing is off. Cloud deletion could not be confirmed. Keep this app installed and retry in Settings when online.',
                onConfirm: () => setModalConfig(null)
            });
            return;
        }
        lastPublishedRef.current = null;
        lastLeagueSyncedFpRef.current = null;
        setFriends([]);
        setFriendsStats({});
        setAcceptedPubkeys([]);
        setPendingOutbound([]);
        setPendingFriendRequests([]);
    };

    // HEADLESS AGENT CONTROL PLANE (DEV / TEST ONLY)
    const agentStateRef = useRef({});
    const agentHandlersRef = useRef({});
    useLayoutEffect(() => {
        if (!import.meta.env.DEV) return;
        agentStateRef.current = {
            isDbReady, isLoaded, dbError, onboardingStep, view, currentDay, trueDay, editingDateStr,
            sessionId, lastAdvanceDate, lastRestDayXPDate, program, userName, userAge,
            userSex, userBodyweight, expLevel, goalDist, allowUltra, peakDate, peakType,
            programPhase, programFocus, endurancePhase, hasSocialConsent, user1RM,
            mheStates, lifetimeStats, userRunProfile, peakXP, userStats, systemicFatigue,
            fatiguePools, biologicalParams, historicalLogs,
            fatigueParams, dailyReadiness, drafts, logs: combinedLogs, modalConfig, showReadinessModal,
            showRunTracker, showRunSummary, showAddExerciseModal, showTempoPrompt, infoExercise,
            friends, friendsStats, acceptedPubkeys, pendingOutbound, pendingFriendRequests,
            pendingJuryCount, exerciseLibrary, isScoreLabOpen, isGym3DLabOpen, isAvatarLabOpen
        };
        agentHandlersRef.current = {
            setView, saveStep1, saveStep2, finishOnboarding, handleGrantSocialConsent,
            handleDeclineSocialConsent, handleSaveReadiness, handleCloseReadiness,
            setModalConfig, setShowRunSummary, setShowAddExerciseModal, setInfoExercise,
            handleUpdateDraft, handleCommitLog, handleFinishRun, handleAdvanceDay,
            handleSkipDay, handleNavigateDay, handleReturnToToday, handleChangeEditingDate,
            handleOpenHistoricalEdit, handleInsertPastWorkout, handleInsertRetroactiveProgramDay,
            handleSaveHistoricalSession, handleBackdateCurrentSession, handleSwapProgramDay,
            handleAddExercise, setAddingExerciseDayId,
            setAddingExerciseIsSession, handleSaveNewExercise, handleRenameExercise,
            handleReorderExercise, handleDeleteExercise, handleInsertRestDay,
            handleInsertProgramDay, handleRenameDay, handleMoveDay,
            handleClearPlannedExercises, handleDeleteLog, handleUpdateProfile,
            handleRegenerate, handleRecalibrateEngine,
            handleErase1eRMHistory, handleApplyOutlierFixes, triggerAutoAdvanceCheck,
            handleImport, setFatigueEnabled, setWeightSuggestionsEnabled,
            handleToggleDailyCheckin, setLogs, logsRef, setHistoricalLogs, historicalLogsRef,
            setProgram, programRef, decayFatigue, setMheStates, mheStatesRef, setLastAdvanceDate,
            setLastRestDayXPDate, setFriends, setFriendsStats, setAcceptedPubkeys,
            setPendingOutbound, setPendingFriendRequests, setPendingJuryCount,
            setCommunityInitialTab, handleAcceptFriendRequest, handleDeclineFriendRequest,
            handleAddLog, setShowTempoPrompt, setIsScoreLabOpen, setIsGym3DLabOpen, setIsAvatarLabOpen
        };
    });

    useEffect(() => {
        if (!import.meta.env.DEV) return;
        attachAgentBridge({
            getState: () => agentStateRef.current,
            getHandlers: () => agentHandlersRef.current
        });
    }, []);

    if (!isDbReady && !dbError) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-neutral-950 text-white p-4">
                <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-emerald-500 mb-4"></div>
                <h2 className="text-xl font-bold mb-2">Initializing Database...</h2>
                <p className="text-neutral-400 text-sm text-center">First load may take a moment.</p>
            </div>
        );
    }

    if (dbError) {
        return (
            <div className="flex flex-col items-center justify-center min-h-screen bg-red-950 text-white p-6">
                <Icons.AlertCircle className="w-16 h-16 text-red-500 mb-4" />
                <h2 className="text-2xl font-bold mb-2">Database Error</h2>
                <p className="text-red-200 text-center mb-6">{dbError}</p>
                <button
                    onClick={() => window.location.reload()}
                    className="px-6 py-3 bg-red-600 rounded-lg font-bold hover:bg-red-700 transition-colors"
                >
                    Retry
                </button>
            </div>
        );
    }

    return (
        <>
            {onboardingStep === 1 ? (
                <OnboardingStep1 onSave={saveStep1} />
            ) : onboardingStep === 2 ? (
                <OnboardingStep2
                    onSave={saveStep2}
                    onManual={handleManualSetup}
                    onProgramSelect={handleSelectProgram}
                    user1RM={user1RM}
                    onBack={() => setOnboardingStep(1)}
                />
            ) : onboardingStep === 3 ? (
                <OnboardingStep3
                    program={program}
                    setProgram={setProgram}
                    onFinish={finishOnboarding}
                    draft={programDraft}
                    setDraft={setProgramDraft}
                />
            ) : (
                <div className="min-h-screen bg-neutral-950 text-neutral-100 font-sans select-none overflow-hidden fixed inset-0">
                    <div className="max-w-md mx-auto h-full flex flex-col relative shadow-2xl">
                        {showRunSummary && lastRunData && <RunSummary runData={lastRunData} onClose={() => setShowRunSummary(false)} />}
                        {showRunTracker && (
                            <RunTracker
                                sportType={activeOutdoorExercise?.type || 'run'}
                                exerciseName={activeOutdoorExercise?.name || (typeof activeOutdoorExercise === 'string' ? activeOutdoorExercise : 'Outdoor Session')}
                                onFinish={handleFinishRun}
                                onCancel={() => setShowRunTracker(false)}
                            />
                        )}
                        {showReadinessModal && <ReadinessModal onSave={handleSaveReadiness} onClose={handleCloseReadiness} onDontAskAgain={handleDontAskAgainReadiness} />}
                        {showAddExerciseModal && <AddExerciseModal
                            existingExercises={memoizedExistingExercises}
                            onClose={() => setShowAddExerciseModal(false)}
                            onSave={handleSaveNewExercise}
                        />}

                        {/* TEMPO PROMPT MODAL */}
                        {showTempoPrompt && (
                            <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-fade-in">
                                <div className="bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl p-6 w-full max-w-sm relative">
                                    <div className="w-12 h-12 rounded-full bg-blue-500/20 text-blue-400 flex items-center justify-center mx-auto mb-4 border border-blue-500/30 shadow-[0_0_15px_rgba(59,130,246,0.5)]">
                                        <Icons.Run size={24} />
                                    </div>
                                    <h2 className="text-xl font-bold text-center mb-2">Base Built!</h2>
                                    <p className="text-slate-400 text-sm text-center mb-6">
                                        You've held solid mileage and built a aerobic base. Are you ready to introduce tempo work and intervals to increase your speed?
                                    </p>
                                    <div className="flex gap-4">
                                        <button
                                            onClick={() => setShowTempoPrompt(false)}
                                            className="flex-1 py-3 text-sm font-bold text-slate-400 bg-slate-800 hover:bg-slate-700 rounded-xl transition-colors"
                                        >
                                            Not Yet
                                        </button>
                                        <button
                                            onClick={async () => {
                                                setEndurancePhase('tempo');
                                                const { program: newProg, phase, focus } = generateHybridProgram(
                                                    goalDist, userRunProfile.weeklyVol, userRunProfile.cs, expLevel, priorities, peakDate, allowUltra, user1RM, userRunProfile, userBodyweight, 'tempo'
                                                );
                                                setProgram(newProg);
                                                setProgramPhase(phase);
                                                setProgramFocus(focus);
                                                await saveData({ endurancePhase: 'tempo', program: newProg, programPhase: phase, programFocus: focus });
                                                setShowTempoPrompt(false);
                                            }}
                                            className="flex-1 py-3 text-sm font-bold text-white bg-blue-600 hover:bg-blue-500 shadow-[0_0_15px_rgba(59,130,246,0.3)] rounded-xl transition-colors"
                                        >
                                            Let's Go!
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Navigation Bar (Top) */}
                        <nav className="flex-none w-full bg-black/85 backdrop-blur-md border-b border-white/10 safe-area-top flex justify-around items-center min-h-16 h-[calc(4rem+env(safe-area-inset-top,0px))] z-40">
                            <button onClick={() => setView('dashboard')} className={`flex flex-col items-center gap-1 ${view === 'dashboard' ? 'text-blue-400' : 'text-slate-500 hover:text-white'}`}>
                                <Icons.Home />
                                <span className="text-[10px] font-medium">Home</span>
                            </button>
                            <button onClick={() => setView('program')} className={`flex flex-col items-center gap-1 ${view === 'program' ? 'text-blue-400' : 'text-slate-500 hover:text-white'}`}>
                                <Icons.Dumbbell />
                                <span className="text-[10px] font-medium">Program</span>
                            </button>

                            <button onClick={() => setView('analytics')} className={`flex flex-col items-center gap-1 ${view === 'analytics' ? 'text-blue-400' : 'text-slate-500 hover:text-white'}`}>
                                <Icons.Activity />
                                <span className="text-[10px] font-medium">Stats</span>
                            </button>
                            <button
                                id="nav-tab-gym"
                                onClick={() => {
                                    setViewingFriendGym(null);
                                    setView('gym');
                                }}
                                className={`flex flex-col items-center gap-1 ${view === 'gym' ? 'text-blue-400' : 'text-slate-500 hover:text-white'}`}
                            >
                                <Warehouse className="w-5 h-5" />
                                <span className="text-[10px] font-medium">Gym</span>
                            </button>
                            <button id="nav-tab-social" onClick={() => setView('community')} className={`relative flex flex-col items-center gap-1 transition-transform ${view === 'community' ? 'text-blue-400' : 'text-slate-500 hover:text-white'}`}>
                                <div className="relative">
                                    <Icons.Users />

                                    {pendingFriendRequests && pendingFriendRequests.length > 0 ? (
                                        <span className="absolute -top-1.5 -right-3 min-w-[16px] h-4 px-1 bg-rose-500 text-white text-[9px] font-black rounded-full flex items-center justify-center animate-pulse shadow-md shadow-rose-500/60 ring-2 ring-black">
                                            {pendingFriendRequests.length}
                                        </span>
                                    ) : pendingJuryCount > 0 ? (
                                        <span className="absolute -top-1 -right-2 w-2.5 h-2.5 bg-amber-400 rounded-full shadow-sm shadow-amber-400/60 ring-2 ring-black" title={`${pendingJuryCount} exercises awaiting Jury Duty`} />
                                    ) : null}
                                </div>
                                <span className="text-[10px] font-medium">Social</span>
                            </button>
                        </nav>

                        <main className={view === 'gym' ? 'flex-1 overflow-hidden p-0 relative' : 'flex-1 overflow-y-auto px-4 py-8 scroll-smooth hide-scrollbar'}>
                            {view === 'dashboard' && <Dashboard
                                currentDay={currentDay}
                                logs={combinedLogs}
                                drafts={drafts}
                                sessionId={sessionId}
                                peakDate={peakDate}
                                peakType={peakType}
                                onUpdateDraft={handleUpdateDraft}
                                onCommitLog={handleCommitLog}
                                user1RM={user1RM}
                                mheStates={mheStates}
                                userRunProfile={userRunProfile}
                                onAdvanceDay={handleAdvanceDay}
                                onSkipDay={handleSkipDay}
                                onNavigateDay={handleNavigateDay}
                                onAddExercise={handleAddExercise}
                                onRenameExercise={handleRenameExercise}
                                onReorderExercise={handleReorderExercise}
                                onDeleteExercise={handleDeleteExercise}
                                onClearPlannedExercises={handleClearPlannedExercises}
                                program={program}
                                kBase={kBase}
                                systemicFatigue={systemicFatigue}
                                fatigueEnabled={fatigueEnabled}
                                weightSuggestionsEnabled={weightSuggestionsEnabled}
                                preferredRestSec={preferredRestSec}
                                onUpdatePreferredRest={handleUpdatePreferredRest}
                                updateDailyStress={updateDailyStress}
                                expLevel={expLevel}
                                programPhase={programPhase}
                                programFocus={programFocus}
                                dailyReadiness={dailyReadiness}
                                trueDay={trueDay}
                                onStartRun={(exercise) => handleStartOutdoorSession(exercise)}
                                onInsertDay={handleInsertDay}
                                onInsertRestDay={handleInsertRestDay}
                                onInsertProgramDay={handleInsertProgramDay}
                                onRenameDay={handleRenameDay}
                                fatigueParams={fatigueParams}
                                fatiguePools={fatiguePools}
                                biologicalParams={biologicalParams}
                                onUpdateBiologicalParams={handleUpdateBiologicalParams}
                                onDevResetBio={handleDevResetBio}
                                onUpdateFatigueParams={setFatigueParams}
                                onSaveAsTemplate={handleSaveAsTemplate}
                                exerciseLibrary={exerciseLibrary}
                                hasSocialConsent={hasSocialConsent}
                                onGrantConsent={handleGrantSocialConsent}
                                onDeclineConsent={handleDeclineSocialConsent}
                                userStats={userStats}
                                lastAdvanceDate={lastAdvanceDate}
                                lastRestDayXPDate={lastRestDayXPDate}
                                userBodyweight={userBodyweight}
                                userAge={userAge}
                                userSex={userSex}
                                friends={friends}
                                setFriends={setFriends}
                                friendsStats={friendsStats}
                                setFriendsStats={setFriendsStats}
                                lifetimeStats={lifetimeStats}
                                pendingFriendRequests={pendingFriendRequests}
                                acceptedPubkeys={acceptedPubkeys}
                                setAcceptedPubkeys={setAcceptedPubkeys}
                                pendingOutbound={pendingOutbound}
                                setPendingOutbound={setPendingOutbound}
                                onNavigateToCommunity={() => setView('community')}
                                onReviewFriendRequests={() => {
                                    setDismissedRequestIds(new Set());
                                    setCommunityInitialTab('friends');
                                    setView('community');
                                }}
                                editingDateStr={editingDateStr}
                                onChangeEditingDate={handleChangeEditingDate}
                                onReturnToToday={handleReturnToToday}
                                onSaveHistoricalSession={handleSaveHistoricalSession}
                                onBackdateCurrentSession={handleBackdateCurrentSession}
                                onSwapProgramDay={handleSwapProgramDay}
                                onInsertRetroactiveProgramDay={handleInsertRetroactiveProgramDay}
                            />}
                            {view === 'program' && <ProgramEditor
                                program={program}
                                currentDay={currentDay}
                                setProgram={setProgram}
                                draft={programDraft}
                                setDraft={setProgramDraft}
                                onMoveDay={handleMoveDay}
                                onRenameDay={handleRenameDay}
                                onAddExerciseToLibrary={handleUpdateExerciseLibrary}
                                exerciseLibrary={exerciseLibrary}
                                onSaveAsTemplate={handleSaveAsTemplate}
                                onSelectProgram={handleSelectProgram}
                                onResetProgram={handleResetProgram}
                                user1RM={user1RM}
                                programPhase={programPhase}
                                programFocus={programFocus}
                            />}
                            {view === 'history' && <HistoryView
                                logs={logs.filter(l => l.status !== 'pending')}
                                historicalLogs={historicalLogs}
                                onFetchLogs={handleFetchHistoricalLogs}
                                deleteLog={handleDeleteLog}
                                program={program}
                                onOpenHistoricalEdit={handleOpenHistoricalEdit}
                                onInsertPastWorkout={handleInsertPastWorkout}
                                onViewAnalysis={(runLog) => {
                                    setLastRunData(runLog);
                                    setShowRunSummary(true);
                                }}
                            />}
                            {view === 'analytics' && <Analytics
                                logs={combinedLogs}
                                user1RM={user1RM}
                                mheStates={mheStates}
                                userStats={userStats}
                                kBase={kBase}
                                userRunProfile={userRunProfile}
                                program={program}
                                expLevel={expLevel}
                                userGoalDist={goalDist}
                                lifetimeStats={lifetimeStats}
                                userBodyweight={userBodyweight}
                                userAge={userAge}
                                userSex={userSex}
                                systemicFatigue={systemicFatigue}
                                exerciseLibrary={exerciseLibrary}
                            />}
                            {view === 'settings' && <SettingsView
                                logs={logs}
                                historicalLogs={historicalLogs}
                                program={program}
                                deleteLog={handleDeleteLog}
                                handleExport={handleExport}
                                handleImport={handleImport}
                                onReset={handleReset}
                                onResetProgram={handleResetProgram}
                                onRecalibrate={handleRecalibrateEngine}
                                onApplyOutlierFixes={handleApplyOutlierFixes}
                                onErase1eRMHistory={handleErase1eRMHistory}
                                currentGoal={goalDist}
                                currentUltra={allowUltra}
                                currentPeak={peakDate}
                                currentPeakType={peakType}
                                onUpdateGoal={handleRegenerate}
                                user1RM={user1RM}
                                userRunProfile={userRunProfile}
                                currentUserName={userName}
                                onUpdateProfile={handleUpdateProfile}
                                fatigueEnabled={fatigueEnabled}
                                setFatigueEnabled={setFatigueEnabled}
                                weightSuggestionsEnabled={weightSuggestionsEnabled}
                                setWeightSuggestionsEnabled={setWeightSuggestionsEnabled}
                                preferredRestSec={preferredRestSec}
                                setPreferredRestSec={handleUpdatePreferredRest}
                                disableDailyCheckin={disableDailyCheckin}
                                onToggleDailyCheckin={handleToggleDailyCheckin}
                                hasSocialConsent={hasSocialConsent}
                                onGrantSocialConsent={handleGrantSocialConsent}
                                onDeclineSocialConsent={handleDeclineSocialConsent}
                                deleting={deleting}
                                deletionPending={deletionPending}
                                mheStates={mheStates}
                                fatigueParams={fatigueParams}
                                fatiguePools={fatiguePools}
                                systemicFatigue={systemicFatigue}
                                dailyReadiness={dailyReadiness}
                                biologicalParams={biologicalParams}
                                onUpdateBiologicalParams={handleUpdateBiologicalParams}
                                onDevResetBio={handleDevResetBio}
                                kBase={kBase}
                                userBodyweight={userBodyweight}
                                userAge={userAge}
                                userSex={userSex}
                                expLevel={expLevel}
                                onApplyImportedProgram={handleApplyImportedProgram}
                                onSaveProgramTemplate={handleSaveImportedProgramTemplate}
                            />}
                            {view === 'library' && <ExerciseLibrary
                                library={exerciseLibrary}
                                onUpdateLibrary={setExerciseLibrary}
                                onAddExerciseToLibrary={handleUpdateExerciseLibrary}
                                onShowInfo={(ex) => setInfoExercise(ex)}
                                onClose={() => setView('dashboard')}
                                dbConsent={dbConsent}
                                pendingJuryCount={pendingJuryCount}
                                onNavigateToJury={() => {
                                    setCommunityInitialTab('jury');
                                    setView('community');
                                }}
                            />}
                            {view === 'community' && <CommunityView
                                userStats={userStats}
                                lifetimeStats={lifetimeStats}
                                friends={friends}
                                setFriends={setFriends}
                                acceptedPubkeys={acceptedPubkeys}
                                setAcceptedPubkeys={setAcceptedPubkeys}
                                pendingOutbound={pendingOutbound}
                                setPendingOutbound={setPendingOutbound}
                                onAddLog={handleAddLog}
                                logs={logs}
                                hasSocialConsent={hasSocialConsent}
                                onGrantConsent={handleGrantSocialConsent}
                                friendsStats={friendsStats}
                                setFriendsStats={setFriendsStats}
                                onPendingRequestsChange={setPendingFriendRequests}
                                exerciseLibrary={exerciseLibrary}
                                onAddExerciseToLibrary={handleUpdateExerciseLibrary}
                                pendingFriendRequests={pendingFriendRequests}
                                initialTab={communityInitialTab}
                                onClearInitialTab={() => setCommunityInitialTab(null)}
                                pendingJuryCount={pendingJuryCount}
                                onPendingJuryCountChange={setPendingJuryCount}
                                onOpenFriendRequestModal={() => setDismissedRequestIds(new Set())}
                                onVisitFriendGym={(friendObj) => {
                                    if (!friendObj) return;
                                    setViewingFriendGym(friendObj);
                                    setView('gym');
                                }}
                            />}
                            {view === 'gym' && (
                                <React.Suspense
                                    fallback={
                                        <div className="w-full h-full min-h-[460px] bg-slate-950 flex items-center justify-center">
                                            <div className="px-4 py-2.5 rounded-2xl bg-slate-900/90 border border-cyan-500/30 text-cyan-200 text-xs font-bold flex items-center gap-2.5">
                                                <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
                                                <span>Loading 3D Gym...</span>
                                            </div>
                                        </div>
                                    }
                                >
                                    <MyGymTab
                                        isActive={view === 'gym'}
                                        workoutHistory={combinedLogs}
                                        now={gymDate * 86400000}
                                        exercisesMap={exerciseLibrary}
                                        userProfile={{
                                            name: userStats?.name || userName || 'You',
                                            bodyweight: Number(userStats?.bodyweight || userBodyweight || 75) || 75,
                                            gender: userStats?.gender || userStats?.userSex || 'male'
                                        }}
                                        rankInfo={(() => {
                                            const xp = Math.max(userStats?.xp || 0, peakXP || 0);
                                            const lvl = userStats?.logoId ? userStats : calculateLevel(xp);
                                            const logoId = lvl?.logoId ? String(lvl.logoId) : '1';
                                            return {
                                                id: logoId,
                                                name: lvl?.fullTitle || lvl?.rankName || lvl?.species || 'Lifter',
                                                imageUrl: publicUrl(`ranks/${logoId}.webp`)
                                            };
                                        })()}
                                        leagueInfo={(() => {
                                            const tierName = userStats?.leagueTier || getCurrentLeagueTier() || 'Bronze';
                                            const colorMap = { bronze: '#cd7f32', silver: '#cbd5e1', gold: '#f59e0b', platinum: '#38bdf8', diamond: '#a78bfa' };
                                            return {
                                                tierName,
                                                standing: Number(userStats?.leagueStanding || userStats?.standing || 1) || 1,
                                                colorHex: colorMap[String(tierName).toLowerCase()] || '#cd7f32'
                                            };
                                        })()}
                                        viewingFriend={viewingFriendGym}
                                        friends={friends}
                                        friendsStats={friendsStats}
                                        onSelectFriend={(friendObj) => setViewingFriendGym(friendObj)}
                                        onClearFriend={() => {
                                            setViewingFriendGym(null);
                                            setView('community');
                                        }}
                                    />
                                </React.Suspense>
                            )}


                            {infoExercise && (
                                <ExerciseInfoModal
                                    exerciseName={infoExercise.name}
                                    customInstructions={infoExercise.instructions}
                                    video={infoExercise.video}
                                    source={infoExercise.source}
                                    muscles={infoExercise.muscles}
                                    cns={infoExercise.cns}
                                    axial={infoExercise.axial}
                                    increment={infoExercise.increment}
                                    dbConsent={dbConsent}
                                    onConsent={() => {
                                        setDbConsent(true);
                                        setDbConsentVersion(2);
                                    }}
                                    onClose={() => setInfoExercise(null)}
                                    onSaveCustomMeta={(newText, newIncrement) => {
                                        const cleanTarget = (infoExercise.name || '').trim().toLowerCase();
                                        const exists = exerciseLibrary.some(ex => (ex.name || '').trim().toLowerCase() === cleanTarget);
                                        const numInc = Number(newIncrement) || 2.5;
                                        let newLib;
                                        let updatedItem;
                                        if (exists) {
                                            newLib = exerciseLibrary.map(ex => {
                                                if ((ex.name || '').trim().toLowerCase() === cleanTarget) {
                                                    updatedItem = { ...ex, instructions: newText, increment: numInc };
                                                    return updatedItem;
                                                }
                                                return ex;
                                            });
                                        } else {
                                            updatedItem = {
                                                name: infoExercise.name,
                                                instructions: newText,
                                                increment: numInc,
                                                source: infoExercise.source || 'core'
                                            };
                                            newLib = [...exerciseLibrary, updatedItem];
                                        }
                                        exerciseLibraryDirtyRef.current = true;
                                        setExerciseLibrary(newLib);
                                        if (updatedItem) {
                                            dbService.saveExercise(updatedItem).catch(e => console.error("Failed to save exercise", e));
                                        }
                                        setInfoExercise({ ...infoExercise, instructions: newText, increment: numInc });

                                        // Propagate increment update to active program
                                        setProgram(prevProg => {
                                            let changed = false;
                                            const newProg = { ...prevProg };
                                            Object.keys(newProg).forEach(k => {
                                                if (newProg[k] && Array.isArray(newProg[k].exercises)) {
                                                    const updatedExs = newProg[k].exercises.map(ex => {
                                                        const exName = normalizeExerciseName(ex.name || ex).trim().toLowerCase();
                                                        if (exName === cleanTarget && ex.increment !== numInc) {
                                                            changed = true;
                                                            return { ...(typeof ex === 'string' ? { name: ex } : ex), increment: numInc };
                                                        }
                                                        return ex;
                                                    });
                                                    if (changed) {
                                                        newProg[k] = { ...newProg[k], exercises: updatedExs };
                                                    }
                                                }
                                            });
                                            if (changed) {
                                                saveData({ program: newProg });
                                                return newProg;
                                            }
                                            return prevProg;
                                        });
                                    }}
                                />
                            )}
                        </main>

                        {/* Bottom Utility / Brand Bar (flipped horizontally so app name sits bottom-right) */}
                        {view !== 'gym' && (
                            <header className="flex-none w-full bg-black/80 backdrop-blur-md border-t border-white/10 p-4 py-5 safe-area-bottom flex justify-between items-center z-40">
                                <div className="flex gap-4">
                                    <button
                                        onClick={() => {
                                            setView('library');
                                            setHasSeenLibrary(true);
                                        }}
                                        className={`p-2 rounded-full transition-colors relative ${view === 'library' ? 'bg-slate-800 text-blue-400' : 'text-slate-400 hover:text-white'}`}
                                    >
                                        <Icons.Library />
                                        {!hasSeenLibrary && (
                                            <span className="absolute top-1.5 right-1.5 w-2 h-2 bg-blue-500 rounded-full border border-black animate-pulse" />
                                        )}
                                    </button>
                                    <button onClick={() => setView('history')} className={`p-2 rounded-full transition-colors ${view === 'history' ? 'bg-slate-800 text-blue-400' : 'text-slate-400 hover:text-white'}`}><Icons.Table /></button>
                                    <button aria-label="Settings" onClick={() => setView('settings')} className={`p-2 rounded-full transition-colors ${view === 'settings' ? 'bg-slate-800 text-blue-400' : 'text-slate-400 hover:text-white'}`}><Icons.Settings /></button>
                                </div>
                                <div className="font-bold text-xl tracking-tight bg-gradient-to-r from-blue-400 to-indigo-400 bg-clip-text text-transparent">StrengthOpti</div>
                            </header>
                        )}
                    </div>
                </div>
            )}
            {pendingFriendRequests && pendingFriendRequests.length > 0 && (
                <FriendRequestModal
                    requests={pendingFriendRequests.filter(r => !dismissedRequestIds.has(r.requestId))}
                    onAccept={handleAcceptFriendRequest}
                    onDecline={handleDeclineFriendRequest}
                    onClose={() => {
                        setDismissedRequestIds(new Set([...dismissedRequestIds, ...pendingFriendRequests.map(r => r.requestId)]));
                    }}
                />
            )}
            {modalConfig && (
                <AppModal
                    isOpen={!!modalConfig}
                    title={modalConfig.title}
                    description={modalConfig.description}
                    type={modalConfig.type || 'info'}
                    details={modalConfig.details}
                    inputConfig={modalConfig.inputConfig}
                    confirmText={modalConfig.confirmText}
                    cancelText={modalConfig.cancelText}
                    onConfirm={modalConfig.onConfirm}
                    onCancel={() => {
                        if (modalConfig.onCancel) modalConfig.onCancel();
                        setModalConfig(null);
                    }}
                />
            )}

            {/* Floating Dev Button for Score Flight & Overtake Skeleton Sandbox */}
            {import.meta.env.DEV && view !== 'gym' && (
                <button
                    onClick={() => setIsScoreLabOpen(true)}
                    className="fixed bottom-32 right-4 z-50 bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-white font-black text-[11px] uppercase tracking-wider px-3.5 py-2 rounded-full shadow-2xl border border-amber-300/50 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95"
                    title="Open Score Flight & Overtake Skeleton Lab"
                >
                    <span className="text-sm">🎯</span> Score Lab
                </button>
            )}

            {/* Standalone Full-Screen Score Flight Skeleton Overlay - DEV ONLY */}
            {import.meta.env.DEV && isScoreLabOpen && (
                <div className="fixed inset-0 z-[9999] bg-slate-950 overflow-y-auto">
                    <React.Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-xs font-mono text-slate-400">Loading Skeleton...</div>}>
                        <ScoreFlightSkeleton
                            onBack={() => {
                                try {
                                    const url = new URL(window.location.href);
                                    url.searchParams.delete('lab');
                                    window.history.replaceState({}, '', url.toString());
                                } catch (e) { }
                                setIsScoreLabOpen(false);
                            }}
                        />
                    </React.Suspense>
                </div>
            )}

            {/* Floating Dev Button for 3D Equipment Sandbox */}
            {import.meta.env.DEV && view !== 'gym' && (
                <button
                    onClick={() => setIsGym3DLabOpen(true)}
                    className="fixed bottom-32 right-4 z-50 bg-gradient-to-r from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 text-white font-black text-[11px] uppercase tracking-wider px-3.5 py-2 rounded-full shadow-2xl border border-amber-400/50 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95"
                    title="Open 3D Equipment Lab Sandbox"
                >
                    <span className="text-sm">🏋️</span> 3D Lab
                </button>
            )}

            {/* Floating Dev Button for Character Studio Sandbox */}
            {import.meta.env.DEV && view !== 'gym' && (
                <button
                    onClick={() => setIsAvatarLabOpen(true)}
                    className="fixed bottom-20 right-4 z-50 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-500 hover:to-indigo-500 text-white font-black text-[11px] uppercase tracking-wider px-3.5 py-2 rounded-full shadow-2xl border border-purple-400/50 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95"
                    title="Open Character Designer Sandbox"
                >
                    <span className="text-sm">⚡</span> Avatar Lab
                </button>
            )}

            {/* Standalone Full-Screen 3D Equipment Studio Overlay - DEV ONLY */}
            {import.meta.env.DEV && isGym3DLabOpen && (
                <div className="fixed inset-0 z-[9999] bg-slate-950 overflow-hidden">
                    <React.Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-xs font-mono text-slate-400">Loading 3D Studio...</div>}>
                        <Gym3DLab
                            onBack={() => {
                                try {
                                    const url = new URL(window.location.href);
                                    url.searchParams.delete('lab');
                                    window.history.replaceState({}, '', url.toString());
                                } catch (e) { }
                                setIsGym3DLabOpen(false);
                            }}
                        />
                    </React.Suspense>
                </div>
            )}

            {/* Floating Dev Button for Biological Budgets Telemetry (DEV ONLY) */}
            {import.meta.env.DEV && view !== 'gym' && (
                <button
                    onClick={() => setIsBioLabOpen((v) => !v)}
                    className="fixed bottom-44 right-4 z-50 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black text-[11px] uppercase tracking-wider px-3.5 py-2 rounded-full shadow-2xl border border-emerald-300/50 flex items-center gap-1.5 cursor-pointer transition-all hover:scale-105 active:scale-95"
                    title="Open Bio-Budgets Telemetry & Workout Stress Simulator (DEV ONLY)"
                >
                    <span className="text-sm">🧬</span> Bio Lab
                </button>
            )}

            {/* Bio-Budgets Dev Telemetry Modal Overlay - DEV ONLY */}
            {import.meta.env.DEV && isBioLabOpen && BiologicalDebugPanel && (
                <div className="fixed inset-0 z-[9999] bg-black/80 backdrop-blur-sm p-3 sm:p-6 overflow-y-auto flex items-start justify-center">
                    <div className="w-full max-w-2xl mt-4 mb-16">
                        <React.Suspense fallback={<div className="p-6 bg-slate-950 rounded-xl border border-slate-800 text-xs font-mono text-slate-400 text-center">Loading Bio-Budgets Telemetry...</div>}>
                            <BiologicalDebugPanel
                                fatiguePools={fatiguePools}
                                biologicalParams={biologicalParams}
                                systemicFatigue={systemicFatigue}
                                fatigueEnabled={fatigueEnabled}
                                defaultOpen={true}
                                onDevResetBio={handleDevResetBio}
                                onClose={() => {
                                    try {
                                        const url = new URL(window.location.href);
                                        if (url.searchParams.get('lab') === 'bio') {
                                            url.searchParams.delete('lab');
                                            window.history.replaceState({}, '', url.toString());
                                        }
                                    } catch (e) { }
                                    setIsBioLabOpen(false);
                                }}
                            />
                        </React.Suspense>
                    </div>
                </div>
            )}

            {/* Standalone Full-Screen Avatar Studio Overlay - DEV ONLY */}
            {import.meta.env.DEV && isAvatarLabOpen && (
                <div className="fixed inset-0 z-[9999] bg-slate-950 overflow-y-auto">
                    <React.Suspense fallback={<div className="min-h-screen bg-slate-950 flex items-center justify-center text-xs font-mono text-slate-400">Loading Studio...</div>}>
                        <AvatarStudioLab
                            onBack={() => {
                                try {
                                    const url = new URL(window.location.href);
                                    url.searchParams.delete('lab');
                                    window.history.replaceState({}, '', url.toString());
                                } catch (e) { }
                                setIsAvatarLabOpen(false);
                            }}
                        />
                    </React.Suspense>
                </div>
            )}
            {/* Auto-Advance Completed Day Banner / Toast */}
            {autoAdvanceNotification && (
                <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[100] max-w-md w-[92%] bg-zinc-900/95 border border-cyan-500/50 text-white px-4 py-3 rounded-2xl shadow-2xl backdrop-blur-md flex items-center justify-between gap-3 text-sm animate-in fade-in slide-in-from-top-4 duration-300">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center flex-shrink-0 text-cyan-400 font-bold text-sm">
                            ⚡
                        </div>
                        <div className="min-w-0">
                            <p className="font-bold text-[10px] tracking-wider uppercase text-cyan-400">Workout Auto-Advanced</p>
                            <p className="text-xs text-zinc-200 truncate">{autoAdvanceNotification}</p>
                        </div>
                    </div>
                    <button
                        onClick={() => setAutoAdvanceNotification(null)}
                        className="text-zinc-400 hover:text-white p-1 text-sm font-bold flex-shrink-0 cursor-pointer"
                        aria-label="Dismiss"
                    >
                        ✕
                    </button>
                </div>
            )}
        </>
    );
}

export default App;
// export default PrototypeViewer;
