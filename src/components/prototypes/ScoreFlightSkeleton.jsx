import React, { useState, useRef, useEffect, useCallback } from 'react';
import { ScoreFlightPortal } from '../Community/ScoreFlightPortal';
import { RivalImpulseBeam } from '../Community/RivalImpulseBeam';

/**
 * ScoreFlightSkeleton v3.0
 * Interactive sandbox testing the full 7-phase gamified scoring & rivalry sequence:
 * Phase 1: Button Morph (+XP)
 * Phase 2: Card Collapse & Origin Pin
 * Phase 3: Quadratic Bezier Flight
 * Phase 4: Target Impact & Shockwave
 * Phase 5: Live Score Count-Up Merge
 * Phase 6: Horizontal Impulse Surge (Score -> Gap)
 * Phase 7: Gap Reduction / Physical Rival Overtaking Shunt & Next Target Reveal
 */
export default function ScoreFlightSkeleton({ onBack }) {
    // --- Rival Roster Simulation ---
    const INITIAL_RIVAL = {
        name: 'IronPacer',
        level: 42,
        speciesIcon: '🐺',
        score: 3500,
        rank: '#3',
        tier: 'Gold'
    };
    const DEFAULT_NEXT_RIVAL = {
        name: 'HighWarlord',
        level: 65,
        speciesIcon: '⚔️',
        score: 3750,
        rank: '#2',
        tier: 'Gold'
    };

    // --- Sandbox Tuning Parameters ---
    const [earnedScore, setEarnedScore] = useState(145);
    const [baselineScore, setBaselineScore] = useState(3420);
    const [displayScore, setDisplayScore] = useState(3420);
    const [flightDuration, setFlightDuration] = useState(650);
    const [pinnedDelay, setPinnedDelay] = useState(130);
    const [arcOffset, setArcOffset] = useState(-45);
    const [countDuration, setCountDuration] = useState(850);
    const [speedMultiplier, setSpeedMultiplier] = useState(1.0);
    const [showTrajectoryPath, setShowTrajectoryPath] = useState(true);
    const [autoLoop, setAutoLoop] = useState(false);

    // --- Dynamic Rival & Gap States ---
    const [currentRival, setCurrentRival] = useState(INITIAL_RIVAL);
    const [nextRivalTarget, setNextRivalTarget] = useState(DEFAULT_NEXT_RIVAL);
    const [displayGap, setDisplayGap] = useState(INITIAL_RIVAL.score - 3420); // 80 pts
    const [isGapImpactActive, setIsGapImpactActive] = useState(false);
    const [floatingGapText, setFloatingGapText] = useState(null);
    const [isImpulseActive, setIsImpulseActive] = useState(false);
    const [isOvertaking, setIsOvertaking] = useState(false);
    const [overtakePhase, setOvertakePhase] = useState('none'); // 'none' | 'shunting' | 'revealed'
    const [isClaimingLeader, setIsClaimingLeader] = useState(false);

    // --- Animation State Machine ---
    // 'idle' | 'phase1_morph' | 'phase2_collapse' | 'phase3_flight' | 'phase4_impact' | 'phase5_countup' | 'phase6_impulse' | 'phase7_gap_impact' | 'phase8_overtake'
    const [animPhase, setAnimPhase] = useState('idle');
    const [cardExpanded, setCardExpanded] = useState(true);
    const [scoreReveal, setScoreReveal] = useState(null);
    const [flightPayload, setFlightPayload] = useState(null);
    const [isImpactActive, setIsImpactActive] = useState(false);
    const [isCountingUp, setIsCountingUp] = useState(false);
    const [floatingImpactText, setFloatingImpactText] = useState(null);

    // Coordinate telemetry for SVG trajectory guide
    const [trajectoryCoords, setTrajectoryCoords] = useState(null);

    const logButtonRef = useRef(null);
    const rivalScoreRef = useRef(null);
    const gapScoreRef = useRef(null);
    const countAnimRef = useRef(null);
    const gapAnimRef = useRef(null);
    const autoLoopTimerRef = useRef(null);
    const overtakeTimersRef = useRef([]);

    // Sync display score when baseline changes in idle
    useEffect(() => {
        if (animPhase === 'idle') {
            setDisplayScore(baselineScore);
            setDisplayGap(Math.max(0, currentRival.score - baselineScore));
        }
    }, [baselineScore, animPhase, currentRival.score]);

    // Cleanup animation frame & timers
    useEffect(() => {
        return () => {
            if (countAnimRef.current) cancelAnimationFrame(countAnimRef.current);
            if (gapAnimRef.current) cancelAnimationFrame(gapAnimRef.current);
            if (autoLoopTimerRef.current) clearTimeout(autoLoopTimerRef.current);
            overtakeTimersRef.current.forEach(t => clearTimeout(t));
        };
    }, []);

    // Helper: Reset all states to initial
    const handleReset = useCallback(() => {
        if (countAnimRef.current) cancelAnimationFrame(countAnimRef.current);
        if (gapAnimRef.current) cancelAnimationFrame(gapAnimRef.current);
        if (autoLoopTimerRef.current) clearTimeout(autoLoopTimerRef.current);
        overtakeTimersRef.current.forEach(t => clearTimeout(t));
        overtakeTimersRef.current = [];
        setAnimPhase('idle');
        setCardExpanded(true);
        setScoreReveal(null);
        setFlightPayload(null);
        setIsImpactActive(false);
        setIsCountingUp(false);
        setFloatingImpactText(null);
        setIsImpulseActive(false);
        setIsGapImpactActive(false);
        setFloatingGapText(null);
        setIsOvertaking(false);
        setOvertakePhase('none');
        setCurrentRival(INITIAL_RIVAL);
        setDisplayScore(baselineScore);
        setDisplayGap(Math.max(0, INITIAL_RIVAL.score - baselineScore));
    }, [baselineScore, INITIAL_RIVAL]);

    // Measure trajectory path for debug curve
    const measureTrajectory = useCallback(() => {
        if (!logButtonRef.current || !rivalScoreRef.current) return null;
        const bRect = logButtonRef.current.getBoundingClientRect();
        const tRect = rivalScoreRef.current.getBoundingClientRect();

        const sX = bRect.left + bRect.width / 2;
        const sY = bRect.top + bRect.height / 2;
        const eX = tRect.left + tRect.width / 2;
        const eY = tRect.top + tRect.height / 2;

        const midX = (sX + eX) / 2;
        const midY = (sY + eY) / 2 + arcOffset;

        const coords = {
            sX, sY, eX, eY, midX, midY,
            pathD: `M ${sX} ${sY} Q ${midX} ${midY} ${eX} ${eY}`
        };
        setTrajectoryCoords(coords);
        return coords;
    }, [arcOffset]);

    useEffect(() => {
        if (animPhase === 'idle') {
            measureTrajectory();
        }
        window.addEventListener('resize', measureTrajectory);
        return () => window.removeEventListener('resize', measureTrajectory);
    }, [measureTrajectory, cardExpanded, animPhase]);

    // ----------------------------------------------------
    // Trigger the full sequence
    // ----------------------------------------------------
    const triggerSequence = useCallback(() => {
        if (animPhase !== 'idle' && animPhase !== 'phase5_countup') {
            handleReset();
        }

        if (!logButtonRef.current || !rivalScoreRef.current) return;
        const bRect = logButtonRef.current.getBoundingClientRect();
        const tRect = rivalScoreRef.current.getBoundingClientRect();

        const sX = bRect.left + bRect.width / 2;
        const sY = bRect.top + bRect.height / 2;
        const eX = tRect.left + tRect.width / 2;
        const eY = tRect.top + tRect.height / 2;

        // PHASE 1: Button morphs into score badge
        setAnimPhase('phase1_morph');
        setScoreReveal(earnedScore);

        const morphDelay = 360 / speedMultiplier;

        setTimeout(() => {
            // PHASE 2: Card collapses beneath while score badge stays pinned
            setAnimPhase('phase2_collapse');
            setCardExpanded(false);

            // Dispatch flight data
            setFlightPayload({
                score: earnedScore,
                startRect: {
                    left: bRect.left,
                    top: bRect.top,
                    width: bRect.width,
                    height: bRect.height
                },
                startCoords: { x: sX, y: sY },
                targetCoords: { x: eX, y: eY },
                targetEl: rivalScoreRef.current
            });

            setScoreReveal(null);
            setAnimPhase('phase3_flight');
        }, morphDelay);
    }, [animPhase, earnedScore, speedMultiplier, handleReset]);

    // ----------------------------------------------------
    // Land on Target (PHASE 4: Impact & PHASE 5: Count-Up Merge)
    // ----------------------------------------------------
    const handleFlightImpact = useCallback((scoreVal) => {
        const added = Number(scoreVal) || earnedScore;
        setFlightPayload(null);
        setAnimPhase('phase4_impact');
        setIsImpactActive(true);
        setFloatingImpactText(added);

        // Haptic feedback
        try {
            if (navigator.vibrate) navigator.vibrate([15, 30, 20]);
        } catch (e) {}

        // Numerical Count-up over countDuration
        setAnimPhase('phase5_countup');
        setIsCountingUp(true);

        const startScore = displayScore;
        const targetScore = startScore + added;
        const startTime = performance.now();
        const duration = countDuration / speedMultiplier;

        if (countAnimRef.current) cancelAnimationFrame(countAnimRef.current);

        const countStep = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / duration);
            // easeOutCubic
            const ease = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(startScore + (targetScore - startScore) * ease);
            setDisplayScore(current);

            if (progress < 1) {
                countAnimRef.current = requestAnimationFrame(countStep);
            } else {
                setDisplayScore(targetScore);
                setIsCountingUp(false);
                setIsImpactActive(false);
                setFloatingImpactText(null);

                // --- PHASE 6: TRIGGER HORIZONTAL IMPULSE SURGE ---
                setTimeout(() => {
                    setAnimPhase('phase6_impulse');
                    setIsImpulseActive(true);
                }, 140 / speedMultiplier);
            }
        };

        countAnimRef.current = requestAnimationFrame(countStep);
    }, [earnedScore, displayScore, countDuration, speedMultiplier]);

    // ----------------------------------------------------
    // PHASE 6 & 7: IMPULSE LANDS ON GAP -> LEAD REDUCTION OR OVERTAKE
    // ----------------------------------------------------
    const handleImpulseImpact = useCallback(() => {
        setIsImpulseActive(false);
        setIsGapImpactActive(true);

        const myFinalScore = displayScore;
        const currentRivalScore = currentRival.score;
        const wasAlreadyLeader = (baselineScore >= currentRivalScore);
        const willOvertake = !wasAlreadyLeader && myFinalScore >= currentRivalScore;

        overtakeTimersRef.current.forEach(t => clearTimeout(t));
        overtakeTimersRef.current = [];
        const addTimer = (fn, ms) => {
            const t = setTimeout(fn, ms);
            overtakeTimersRef.current.push(t);
            return t;
        };

        if (willOvertake) {
            // =========================================================================
            // 3-STAGE OVERTAKE SEQUENCE:
            // 1. First reduce gap score to 0 smoothly.
            // 2. Switch the target with the current shunt-out and drop-in animation.
            // 3. Reduce the score further against NEXT_RIVAL.
            // =========================================================================
            setIsOvertaking(true);
            const oldGap = Math.max(0, currentRivalScore - baselineScore);
            const pointsToPass = oldGap;
            const surplus = Math.max(0, earnedScore - pointsToPass);
            const hasNextRival = Boolean(nextRivalTarget && nextRivalTarget.score > myFinalScore);

            const initialNextGap = hasNextRival ? Math.max(0, nextRivalTarget.score - currentRivalScore) : 0;
            const finalNextGap = hasNextRival ? Math.max(0, nextRivalTarget.score - myFinalScore) : surplus;

            // STAGE 1: Reduce gap score to 0
            setFloatingGapText(`-${pointsToPass} GAP!`);
            try {
                if (navigator.vibrate) navigator.vibrate([20, 35]);
            } catch (e) {}

            const stage1Start = oldGap;
            const stage1End = 0;
            const stage1Duration = 400 / speedMultiplier;
            const stage1StartTime = performance.now();

            if (gapAnimRef.current) cancelAnimationFrame(gapAnimRef.current);

            const finishOvertake = () => {
                setOvertakePhase('none');
                setIsOvertaking(false);
                setIsGapImpactActive(false);
                setFloatingGapText(null);
                setAnimPhase('idle');

                if (autoLoop) {
                    autoLoopTimerRef.current = setTimeout(() => {
                        handleReset();
                        setTimeout(triggerSequence, 300);
                    }, 1200 / speedMultiplier);
                }
            };

            const stage1Step = (now) => {
                const elapsed = now - stage1StartTime;
                const p = Math.min(1, elapsed / stage1Duration);
                const ease = 1 - Math.pow(1 - p, 3);
                setDisplayGap(Math.round(stage1Start + (stage1End - stage1Start) * ease));

                if (p < 1) {
                    gapAnimRef.current = requestAnimationFrame(stage1Step);
                } else {
                    setDisplayGap(0);
                    try {
                        if (navigator.vibrate) navigator.vibrate([35, 55]);
                    } catch (e) {}

                    // Brief beat at 0 / Tied! before shunting
                    addTimer(() => {
                        // STAGE 2: Target switch animation
                        setAnimPhase('phase8_overtake');
                        setOvertakePhase('shunting');
                        try {
                            if (navigator.vibrate) navigator.vibrate([40, 60, 50, 70]);
                        } catch (e) {}

                        addTimer(() => {
                            if (hasNextRival) {
                                setCurrentRival(nextRivalTarget);
                                setDisplayGap(initialNextGap);
                                setIsClaimingLeader(false);
                            } else {
                                setDisplayGap(0);
                                setIsClaimingLeader(true);
                            }
                            setOvertakePhase('revealed');

                            // STAGE 3: Reduce score further against next rival (or count up lead)
                            addTimer(() => {
                                if (surplus > 0) {
                                    if (hasNextRival) {
                                        setFloatingGapText(`-${surplus} GAP!`);
                                    } else {
                                        setFloatingGapText(`+${surplus} LEAD!`);
                                    }
                                    try {
                                        if (navigator.vibrate) navigator.vibrate([20, 35]);
                                    } catch (e) {}

                                    const stage3Start = hasNextRival ? initialNextGap : 0;
                                    const stage3End = finalNextGap;
                                    const stage3Duration = 420 / speedMultiplier;
                                    const stage3StartTime = performance.now();

                                    const stage3Step = (tNow) => {
                                        const tElapsed = tNow - stage3StartTime;
                                        const tp = Math.min(1, tElapsed / stage3Duration);
                                        const tEase = 1 - Math.pow(1 - tp, 3);
                                        setDisplayGap(Math.round(stage3Start + (stage3End - stage3Start) * tEase));

                                        if (tp < 1) {
                                            gapAnimRef.current = requestAnimationFrame(stage3Step);
                                        } else {
                                            setDisplayGap(stage3End);
                                            addTimer(finishOvertake, 1000 / speedMultiplier);
                                        }
                                    };
                                    gapAnimRef.current = requestAnimationFrame(stage3Step);
                                } else {
                                    setDisplayGap(finalNextGap);
                                    addTimer(finishOvertake, 1000 / speedMultiplier);
                                }
                            }, 120 / speedMultiplier);
                        }, 460 / speedMultiplier);
                    }, 140 / speedMultiplier);
                }
            };

            gapAnimRef.current = requestAnimationFrame(stage1Step);
        } else if (wasAlreadyLeader) {
            // --- IN THE LEAD -> LEAD INCREASES (COUNTS UP) ---
            setAnimPhase('phase7_gap_impact');
            const oldLead = displayGap;
            const newLead = Math.max(0, myFinalScore - currentRivalScore);
            const increasedBy = Math.max(0, newLead - oldLead) || earnedScore;
            setFloatingGapText(increasedBy > 0 ? `+${increasedBy} LEAD!` : `+${earnedScore} LEAD!`);

            try {
                if (navigator.vibrate) navigator.vibrate([20, 35]);
            } catch (e) {}

            // Count-UP the lead
            const gStartTime = performance.now();
            const gDuration = 450 / speedMultiplier;
            const gStart = oldLead;
            const gEnd = newLead;

            if (gapAnimRef.current) cancelAnimationFrame(gapAnimRef.current);

            const gStep = (now) => {
                const elapsed = now - gStartTime;
                const p = Math.min(1, elapsed / gDuration);
                const ease = 1 - Math.pow(1 - p, 3);
                setDisplayGap(Math.round(gStart + (gEnd - gStart) * ease));
                if (p < 1) {
                    gapAnimRef.current = requestAnimationFrame(gStep);
                } else {
                    setDisplayGap(gEnd);
                    setTimeout(() => {
                        setIsGapImpactActive(false);
                        setFloatingGapText(null);
                        setAnimPhase('idle');

                        if (autoLoop) {
                            autoLoopTimerRef.current = setTimeout(() => {
                                handleReset();
                                setTimeout(triggerSequence, 300);
                            }, 1200);
                        }
                    }, 800 / speedMultiplier);
                }
            };
            gapAnimRef.current = requestAnimationFrame(gStep);
        } else {
            // --- NORMAL GAP REDUCTION WHILE TRAILING -> COUNTS DOWN ---
            setAnimPhase('phase7_gap_impact');
            const oldGap = displayGap;
            const newGap = Math.max(0, currentRivalScore - myFinalScore);
            const reducedBy = Math.max(0, oldGap - newGap) || earnedScore;
            setFloatingGapText(reducedBy > 0 ? `-${reducedBy} GAP!` : '0 GAP');

            try {
                if (navigator.vibrate) navigator.vibrate([20, 35]);
            } catch (e) {}

            // Count-down the gap to pass
            const gStartTime = performance.now();
            const gDuration = 450 / speedMultiplier;
            const gStart = oldGap;
            const gEnd = newGap;

            if (gapAnimRef.current) cancelAnimationFrame(gapAnimRef.current);

            const gStep = (now) => {
                const elapsed = now - gStartTime;
                const p = Math.min(1, elapsed / gDuration);
                const ease = 1 - Math.pow(1 - p, 3);
                setDisplayGap(Math.round(gStart + (gEnd - gStart) * ease));
                if (p < 1) {
                    gapAnimRef.current = requestAnimationFrame(gStep);
                } else {
                    setDisplayGap(gEnd);
                    setTimeout(() => {
                        setIsGapImpactActive(false);
                        setFloatingGapText(null);
                        setAnimPhase('idle');

                        if (autoLoop) {
                            autoLoopTimerRef.current = setTimeout(() => {
                                handleReset();
                                setTimeout(triggerSequence, 300);
                            }, 1200);
                        }
                    }, 500 / speedMultiplier);
                }
            };
            gapAnimRef.current = requestAnimationFrame(gStep);
        }
    }, [displayScore, currentRival.score, displayGap, speedMultiplier, nextRivalTarget, autoLoop, handleReset, triggerSequence, baselineScore, earnedScore]);

    // Preset configurations for testing
    const loadPreset = (type) => {
        handleReset();
        if (type === 'overtake') {
            setBaselineScore(3420);
            setDisplayScore(3420);
            setEarnedScore(150); // 3420 + 150 = 3570 > 3500 (Overtakes IronPacer -> Chases HighWarlord)
            setCurrentRival(INITIAL_RIVAL);
            setNextRivalTarget(DEFAULT_NEXT_RIVAL);
            setIsClaimingLeader(false);
            setDisplayGap(80);
        } else if (type === 'claim_leader') {
            setBaselineScore(3420);
            setDisplayScore(3420);
            setEarnedScore(160); // 3420 + 160 = 3580 > 3500 (Overtakes IronPacer -> Claims #1 Pack Leader!)
            setCurrentRival(INITIAL_RIVAL);
            setNextRivalTarget(null);
            setIsClaimingLeader(false);
            setDisplayGap(80);
        } else {
            setBaselineScore(3420);
            setDisplayScore(3420);
            setEarnedScore(45); // 3420 + 45 = 3465 < 3500 (Triggers Lead Reduction!)
            setCurrentRival(INITIAL_RIVAL);
            setNextRivalTarget(DEFAULT_NEXT_RIVAL);
            setIsClaimingLeader(false);
            setDisplayGap(80);
        }
    };

    const formatPoints = (n) => Number(n || 0).toLocaleString();

    const isVisuallyLeading = (
        isOvertaking || overtakePhase !== 'none'
            ? (overtakePhase === 'revealed' ? isClaimingLeader : false)
            : (animPhase !== 'idle' ? baselineScore >= currentRival.score : displayScore >= currentRival.score)
    );

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 pb-24 select-none relative font-sans">
            {/* Header Title & Exit Action */}
            <div className="max-w-md mx-auto mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                    {onBack && (
                        <button
                            onClick={onBack}
                            className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold border border-white/10 transition-all active:scale-95 cursor-pointer flex items-center gap-1 shadow-md"
                            title="Return to Main App"
                        >
                            <span>←</span>
                            <span>Exit</span>
                        </button>
                    )}
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-amber-400 text-lg">⚡</span>
                            <h1 className="text-base sm:text-lg font-black tracking-tight text-white uppercase">Score & Overtake Lab</h1>
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 font-bold border border-emerald-500/30">
                                Sandbox
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                            Countdown to 0 &rarr; Target Shunt &rarr; Surplus Reduction
                        </p>
                    </div>
                </div>
                <button
                    onClick={handleReset}
                    className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-slate-300 text-xs font-bold border border-white/10 transition-colors cursor-pointer"
                >
                    Reset
                </button>
            </div>

            {/* Trajectory Guide Overlay (SVG) */}
            {showTrajectoryPath && trajectoryCoords && (
                <svg className="fixed inset-0 pointer-events-none z-20 w-full h-full">
                    <defs>
                        <linearGradient id="trajGrad" x1="0%" y1="100%" x2="0%" y2="0%">
                            <stop offset="0%" stopColor="#10B981" stopOpacity="0.8" />
                            <stop offset="50%" stopColor="#3B82F6" stopOpacity="0.9" />
                            <stop offset="100%" stopColor="#F59E0B" stopOpacity="1" />
                        </linearGradient>
                    </defs>
                    <path
                        d={trajectoryCoords.pathD}
                        fill="none"
                        stroke="url(#trajGrad)"
                        strokeWidth="2.5"
                        strokeDasharray="6 4"
                        className="animate-pulse"
                    />
                    <circle cx={trajectoryCoords.sX} cy={trajectoryCoords.sY} r="5" fill="#10B981" />
                    <circle cx={trajectoryCoords.midX} cy={trajectoryCoords.midY} r="4" fill="#3B82F6" />
                    <circle cx={trajectoryCoords.eX} cy={trajectoryCoords.eY} r="6" fill="#F59E0B" />
                </svg>
            )}

            <div className="max-w-md mx-auto space-y-4">
                {/* Status Ticker */}
                <div className="p-3 rounded-xl bg-slate-900/90 border border-white/10 flex items-center justify-between text-xs">
                    <span className="text-slate-400 font-bold uppercase tracking-wider text-[10px]">Active Phase:</span>
                    <span className={`font-mono font-bold px-2 py-0.5 rounded-md ${
                        animPhase === 'idle' ? 'bg-slate-800 text-slate-300' :
                        animPhase === 'phase1_morph' ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40' :
                        animPhase === 'phase2_collapse' ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40' :
                        animPhase === 'phase3_flight' ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40' :
                        animPhase === 'phase4_impact' || animPhase === 'phase5_countup' ? 'bg-teal-500/20 text-teal-300 border border-teal-500/40' :
                        animPhase === 'phase6_impulse' ? 'bg-amber-500/30 text-amber-300 border border-amber-400 animate-pulse' :
                        animPhase === 'phase7_gap_impact' ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/40' :
                        'bg-rose-500/20 text-rose-300 border border-rose-500/40 animate-pulse'
                    }`}>
                        {animPhase === 'idle' && '🟢 Idle (Ready)'}
                        {animPhase === 'phase1_morph' && '⚡ 1: Button Morph'}
                        {animPhase === 'phase2_collapse' && '📦 2: Card Pin'}
                        {animPhase === 'phase3_flight' && '🚀 3: Bezier Flight'}
                        {animPhase === 'phase4_impact' && '💥 4: Target Impact'}
                        {animPhase === 'phase5_countup' && '🔢 5: Score Merge'}
                        {animPhase === 'phase6_impulse' && '⚡ 6: Impulse Surge ➔'}
                        {animPhase === 'phase7_gap_impact' && '📉 7: Lead Reduction'}
                        {animPhase === 'phase8_overtake' && '👑 8: OVERTAKE SHUNT!'}
                    </span>
                </div>

                {/* ---------------------------------------------------- */}
                {/* 1. TOP MOCK SCOREBOARD (RivalCard replica)            */}
                {/* ---------------------------------------------------- */}
                <div className="rounded-2xl border border-blue-500/30 bg-gradient-to-br from-blue-950/40 via-slate-900/80 to-slate-950 p-4 shadow-xl relative overflow-hidden">
                    <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-1.5">
                            <span className="text-blue-400 text-sm">⚔️</span>
                            <span className="text-xs font-bold text-blue-300 uppercase tracking-wider">Rivalry Scoreboard</span>
                            <span className="text-[9px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-200 font-bold border border-white/10">
                                🏆 Gold League #4
                            </span>
                        </div>
                        <span className="text-[10px] text-amber-300 font-mono font-bold">Target Locked</span>
                    </div>

                    {/* Rival Target Banner (Animates shunt-out and drop-in!) */}
                    <div className="relative overflow-hidden mb-2">
                        <div
                            className={`flex items-center justify-between transition-all ${
                                overtakePhase === 'shunting' ? 'animate-rival-shunt-out' :
                                overtakePhase === 'revealed' ? 'animate-rival-drop-in' : ''
                            }`}
                        >
                            <div className="flex items-center gap-2">
                                <span className="text-base shrink-0">{currentRival.speciesIcon}</span>
                                <div className={`text-sm font-black flex items-center gap-1.5 truncate ${
                                    isVisuallyLeading ? 'text-emerald-400' : 'text-rose-400'
                                }`}>
                                    <span>{isVisuallyLeading ? `Leading ${currentRival.name}` : `Trailing ${currentRival.name}`}</span>
                                    <span className="text-[10px] text-slate-400 font-normal font-mono">({formatPoints(currentRival.score)} pts)</span>
                                </div>
                            </div>
                            <span className="text-[10px] font-mono font-bold text-slate-400">
                                {currentRival.rank}
                            </span>
                        </div>
                    </div>

                    {/* Dual Scoreboard Row */}
                    <div id="skeleton-rival-score-target" className="relative flex items-end justify-between pt-2 border-t border-white/10">
                        {/* Floating Impact Text on My Points */}
                        {floatingImpactText && (
                            <div className="absolute -top-4 left-1/4 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500 text-white font-black text-xs shadow-[0_0_20px_rgba(16,185,129,0.9)] border border-emerald-300 animate-float-up-fade">
                                <span>⚡</span>
                                <span>+{floatingImpactText} PTS!</span>
                            </div>
                        )}

                        {/* Lifter's Own Score (TARGET DESTINATION FOR FLIGHT) */}
                        <div
                            id="skeleton-rival-my-score"
                            ref={rivalScoreRef}
                            className={`transition-all duration-300 rounded-xl p-2 -m-1 ${isImpactActive ? 'animate-score-impact bg-emerald-500/20' : ''}`}
                        >
                            <div className={`text-2xl font-black text-blue-400 tabular-nums tracking-tight transition-colors ${isCountingUp ? 'text-emerald-400 animate-score-count-glow' : ''}`}>
                                {formatPoints(displayScore)} <span className="text-xs text-blue-400/80 uppercase font-bold">pts</span>
                            </div>
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center gap-1">
                                <span>My Points</span>
                                {isCountingUp && <span className="text-xs text-emerald-400 font-bold animate-pulse">▲</span>}
                            </div>
                        </div>

                        {/* Gap to Pass / Lead Over #2 (TARGET DESTINATION FOR IMPULSE SURGE) */}
                        <div
                            id="skeleton-rival-gap-score"
                            ref={gapScoreRef}
                            className={`text-right p-2 -m-1 rounded-xl transition-all duration-300 relative ${
                                isGapImpactActive ? (isVisuallyLeading ? 'animate-gap-impact bg-emerald-500/20' : 'animate-gap-impact bg-amber-500/20') : ''
                            }`}
                        >
                            {/* Floating Gap Reduced / Lead Increased Text */}
                            {floatingGapText && (
                                <div className={`absolute -top-4 right-0 z-30 pointer-events-none flex items-center gap-1 px-2.5 py-0.5 rounded-full text-slate-950 font-black text-[11px] shadow-lg border animate-float-up-fade ${
                                    isVisuallyLeading
                                        ? 'bg-emerald-500 border-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.9)]'
                                        : 'bg-amber-500 border-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.9)]'
                                }`}>
                                    <span>⚡</span>
                                    <span>{floatingGapText}</span>
                                </div>
                            )}

                            <div className={`text-3xl font-black tabular-nums tracking-tight transition-colors ${
                                isGapImpactActive 
                                    ? (isVisuallyLeading ? 'text-emerald-300' : 'text-amber-300') 
                                    : 'text-white'
                            }`}>
                                {displayGap > 0 ? (
                                    <>{formatPoints(displayGap)} <span className="text-xs text-slate-400 font-bold uppercase">pts</span></>
                                ) : (
                                    <span className="text-2xl text-emerald-400">Tied!</span>
                                )}
                            </div>
                            <div className="text-[10px] font-bold text-slate-400 uppercase tracking-widest flex items-center justify-end gap-1">
                                <span>{isVisuallyLeading ? 'Lead Over #2' : 'Gap to Pass'}</span>
                                {isGapImpactActive && (
                                    <span className={`text-xs font-bold animate-pulse ${
                                        isVisuallyLeading ? 'text-emerald-400' : 'text-amber-400'
                                    }`}>
                                        {isVisuallyLeading ? '▲' : '▼'}
                                    </span>
                                )}
                            </div>
                        </div>
                    </div>
                </div>

                {/* ---------------------------------------------------- */}
                {/* 2. MIDDLE MOCK EXERCISE CARD                         */}
                {/* ---------------------------------------------------- */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/80 p-4 shadow-lg transition-all duration-300">
                    <div className="flex items-center justify-between mb-2">
                        <div>
                            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Exercise 1 of 3</span>
                            <h3 className="text-base font-black text-white">Barbell Bench Press</h3>
                        </div>
                        <button
                            onClick={() => setCardExpanded(prev => !prev)}
                            className="text-xs text-blue-400 hover:text-blue-300 font-bold cursor-pointer"
                        >
                            {cardExpanded ? 'Collapse' : 'Expand'}
                        </button>
                    </div>

                    {/* Collapsible Content */}
                    <div className={`transition-all duration-300 overflow-hidden ${cardExpanded ? 'max-h-96 opacity-100 mt-3' : 'max-h-0 opacity-0 mt-0'}`}>
                        <div className="space-y-1.5 mb-4 text-xs font-mono">
                            <div className="flex justify-between p-2 rounded-lg bg-white/5 text-slate-300">
                                <span>Set 1</span>
                                <span>100.0 kg × 8 reps</span>
                                <span className="text-emerald-400">@ RPE 8.0</span>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-white/5 text-slate-300">
                                <span>Set 2</span>
                                <span>100.0 kg × 8 reps</span>
                                <span className="text-emerald-400">@ RPE 8.5</span>
                            </div>
                            <div className="flex justify-between p-2 rounded-lg bg-white/5 text-slate-300">
                                <span>Set 3</span>
                                <span>100.0 kg × 7 reps</span>
                                <span className="text-amber-400">@ RPE 9.0</span>
                            </div>
                        </div>
                    </div>

                    {/* Action Button: morphs to score badge on click */}
                    <div className="mt-3">
                        {scoreReveal ? (
                            <div
                                ref={logButtonRef}
                                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-emerald-500 via-teal-500 to-blue-600 text-white font-black text-sm tracking-wide shadow-[0_0_25px_rgba(16,185,129,0.7)] border border-emerald-300/80 flex items-center justify-center gap-2 animate-score-pop select-none"
                            >
                                <span className="text-amber-300 text-base drop-shadow-sm">⚡</span>
                                <span>+{scoreReveal} PTS EARNED!</span>
                            </div>
                        ) : (
                            <button
                                ref={logButtonRef}
                                onClick={triggerSequence}
                                disabled={animPhase !== 'idle'}
                                className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-blue-600 via-indigo-600 to-blue-700 hover:from-blue-500 hover:to-indigo-500 active:scale-[0.98] text-white font-black text-sm uppercase tracking-wider shadow-lg shadow-blue-950/60 border border-blue-400/30 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                <span>⚡</span>
                                <span>Log Session</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* ---------------------------------------------------- */}
                {/* 3. TEST PRESETS & TUNING SLIDERS                     */}
                {/* ---------------------------------------------------- */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-4 text-xs">
                    <div className="flex items-center justify-between pb-2 border-b border-white/10">
                        <span className="font-bold uppercase tracking-wider text-slate-300">Scenario Presets</span>
                        <div className="flex gap-1">
                            {[0.25, 0.5, 1.0].map((spd) => (
                                <button
                                    key={spd}
                                    onClick={() => setSpeedMultiplier(spd)}
                                    className={`px-2 py-0.5 rounded-lg text-[10px] font-bold font-mono transition-colors cursor-pointer ${
                                        speedMultiplier === spd
                                            ? 'bg-blue-600 text-white'
                                            : 'bg-white/5 text-slate-400 hover:text-white'
                                    }`}
                                >
                                    {spd}x
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Quick Preset Buttons */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <button
                            onClick={() => loadPreset('overtake')}
                            className="p-2.5 rounded-xl bg-gradient-to-r from-amber-600/30 to-rose-600/30 border border-amber-500/40 hover:border-amber-400 text-left transition-all active:scale-95 cursor-pointer"
                        >
                            <div className="font-black text-amber-300 flex items-center gap-1 text-[11px]">
                                <span>👑</span>
                                <span>Overtake to #2</span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                                80 &rarr; 0 &rarr; Shunt &rarr; 250 &rarr; 180
                            </div>
                        </button>

                        <button
                            onClick={() => loadPreset('claim_leader')}
                            className="p-2.5 rounded-xl bg-gradient-to-r from-emerald-600/30 to-teal-600/30 border border-emerald-500/40 hover:border-emerald-400 text-left transition-all active:scale-95 cursor-pointer"
                        >
                            <div className="font-black text-emerald-300 flex items-center gap-1 text-[11px]">
                                <span>🥇</span>
                                <span>Claim #1 Leader</span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                                80 &rarr; 0 &rarr; Shunt &rarr; 0 &rarr; +80 Lead
                            </div>
                        </button>

                        <button
                            onClick={() => loadPreset('reduce')}
                            className="p-2.5 rounded-xl bg-gradient-to-r from-blue-600/30 to-cyan-600/30 border border-cyan-500/40 hover:border-cyan-400 text-left transition-all active:scale-95 cursor-pointer"
                        >
                            <div className="font-black text-cyan-300 flex items-center gap-1 text-[11px]">
                                <span>⚡</span>
                                <span>Reduce Gap Only</span>
                            </div>
                            <div className="text-[10px] text-slate-400 mt-0.5">
                                80 &rarr; 35 pts (no pass)
                            </div>
                        </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3 pt-1">
                        {/* Earned Score */}
                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-slate-400">Earned Score</span>
                                <span className="font-mono text-emerald-400 font-bold">+{earnedScore} pts</span>
                            </div>
                            <input
                                type="range"
                                min="20"
                                max="400"
                                step="5"
                                value={earnedScore}
                                onChange={(e) => setEarnedScore(Number(e.target.value))}
                                className="w-full accent-emerald-500 cursor-pointer"
                            />
                        </div>

                        {/* Flight Duration */}
                        <div>
                            <div className="flex justify-between text-[11px] mb-1">
                                <span className="text-slate-400">Flight Duration</span>
                                <span className="font-mono text-blue-400 font-bold">{flightDuration}ms</span>
                            </div>
                            <input
                                type="range"
                                min="300"
                                max="1400"
                                step="50"
                                value={flightDuration}
                                onChange={(e) => setFlightDuration(Number(e.target.value))}
                                className="w-full accent-blue-500 cursor-pointer"
                            />
                        </div>
                    </div>

                    {/* Toggles */}
                    <div className="flex items-center justify-between pt-2 border-t border-white/5 text-[11px]">
                        <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                            <input
                                type="checkbox"
                                checked={showTrajectoryPath}
                                onChange={(e) => setShowTrajectoryPath(e.target.checked)}
                                className="rounded accent-blue-500"
                            />
                            <span>Show Arc Trajectory</span>
                        </label>

                        <label className="flex items-center gap-2 cursor-pointer text-slate-300">
                            <input
                                type="checkbox"
                                checked={autoLoop}
                                onChange={(e) => setAutoLoop(e.target.checked)}
                                className="rounded accent-emerald-500"
                            />
                            <span>Auto-Loop Replay</span>
                        </label>
                    </div>
                </div>

                {/* Primary Action Button */}
                <div className="flex gap-2">
                    <button
                        onClick={triggerSequence}
                        disabled={animPhase !== 'idle'}
                        className="flex-1 py-3.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 active:scale-95 text-white font-black text-xs uppercase tracking-wider shadow-lg shadow-emerald-950/60 transition-all cursor-pointer flex items-center justify-center gap-2 disabled:opacity-50"
                    >
                        <span>▶️</span>
                        <span>Play Full Animation</span>
                    </button>
                    <button
                        onClick={handleReset}
                        className="px-4 py-3.5 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 text-slate-300 font-bold text-xs uppercase tracking-wider transition-all cursor-pointer"
                    >
                        Reset
                    </button>
                </div>
            </div>

            {/* 60fps Score Trajectory Flight Portal */}
            <ScoreFlightPortal
                flightData={flightPayload}
                customDuration={flightDuration}
                customPinnedDelay={pinnedDelay}
                customArcOffset={arcOffset}
                speedMultiplier={speedMultiplier}
                onFlightComplete={handleFlightImpact}
            />

            {/* Horizontal Impulse Surge Beam (My Score -> Gap to Pass) */}
            {isImpulseActive && (
                <RivalImpulseBeam
                    sourceEl={rivalScoreRef.current}
                    targetEl={gapScoreRef.current}
                    onImpact={handleImpulseImpact}
                    speedMultiplier={speedMultiplier}
                    colorTheme="amber"
                />
            )}
        </div>
    );
}
