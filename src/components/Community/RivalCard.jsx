import React, { useState, useMemo, useEffect, useRef, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { Icons } from '../Icons';
import { getGlobalTierProfiles, sendFriendRequest, getIdentity, getLocalPubkey, resolveLifterName, syncFriendships, syncFriends, syncMyLeagueStanding, sanitizeLogoId } from '../../utils/supabase';
import { getSimulatedRequests, getSimulatedTierProfiles, isSimulatedPubkey, isSimulatedRequestPending } from '../../utils/simulatedLifters';
import { LEAGUE_TIERS, getCurrentLeagueTier, getLeagueStanding, checkAndSettleMonthlyLeague, getPendingSettlement } from '../../utils/leagueSystem';
import { Preferences } from '@capacitor/preferences';
import { RivalImpulseBeam } from './RivalImpulseBeam';
import { dbService } from '../../services/db';
import { publicUrl } from '../../utils/publicUrl';

export function RivalCard({ myStats, friends = [], setFriends = null, friendsStats = {}, setFriendsStats = null, program, currentDay, allowMinimize = true, scoreImpactEvent = null, isFlightPending = false, onMinimize, acceptedPubkeys: propAcceptedPubkeys = [], setAcceptedPubkeys: propSetAcceptedPubkeys = null, pendingOutbound: propPendingOutbound = [], setPendingOutbound: propSetPendingOutbound = null, onVisitGym = null }) {
    const cardRef = useRef(null);
    const flyingCardRef = useRef(null);
    const animFrameRef = useRef(null);
    const isAnimatingRef = useRef(false);

    const [showTierModal, setShowTierModal] = useState(false);
    const [showScoreInfo, setShowScoreInfo] = useState(false);
    const [globalProfiles, setGlobalProfiles] = useState([]);
    const [hasLoadedGlobalProfiles, setHasLoadedGlobalProfiles] = useState(false);
    const [loadingProfiles, setLoadingProfiles] = useState(false);
    const [myPubkey, setMyPubkey] = useState('');
    const [localPendingOutbound, setLocalPendingOutbound] = useState([]);
    const [localAcceptedPubkeys, setLocalAcceptedPubkeys] = useState([]);

    const acceptedPubkeys = useMemo(() => {
        const set = new Set();
        (propAcceptedPubkeys || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (localAcceptedPubkeys || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (friends || []).forEach(f => {
            if (f?.status === 'accepted' && f?.pubkey) set.add(f.pubkey.trim().toLowerCase());
        });
        return Array.from(set);
    }, [propAcceptedPubkeys, localAcceptedPubkeys, friends]);

    const pendingOutbound = useMemo(() => {
        const set = new Set();
        (propPendingOutbound || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (localPendingOutbound || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        const simRequests = getSimulatedRequests();
        Object.keys(simRequests).forEach(k => {
            if (simRequests[k] === 'pending' && k) set.add(k.trim().toLowerCase());
        });
        acceptedPubkeys.forEach(k => set.delete(k));
        return Array.from(set);
    }, [propPendingOutbound, localPendingOutbound, acceptedPubkeys]);
    const [requestedMap, setRequestedMap] = useState({});
    const [expandedBelowTiers, setExpandedBelowTiers] = useState({});
    const [isMinimized, setIsMinimized] = useState(false);
    const [isMinimizing, setIsMinimizing] = useState(false);
    const [animationData, setAnimationData] = useState(null);
    const [settlementEvent, setSettlementEvent] = useState(null);

    // Gamified Score Animation State (Sketched Flying Score Merge & Count-Up)
    const [displayScore, setDisplayScore] = useState(0);
    const [isImpactActive, setIsImpactActive] = useState(false);
    const [floatingEarnedScore, setFloatingEarnedScore] = useState(null);
    const [isCountingUp, setIsCountingUp] = useState(false);
    const countAnimRef = useRef(null);
    const gapAnimRef = useRef(null);
    const lastImpactTimestamp = useRef(null);
    const lastCompletedImpactTimestamp = useRef(null);
    const isAnimationSequenceActive = useRef(false);
    const preGapRef = useRef(null);
    const preScoreRef = useRef(null);
    const preRivalInfoRef = useRef(null);
    const lastSyncedMonthRef = useRef(null);
    const overtakeTimersRef = useRef([]);

    // Impulse & Overtaking States
    const [displayGap, setDisplayGap] = useState(0);
    const [isVisualLeader, setIsVisualLeader] = useState(false);
    const [isImpulsePending, setIsImpulsePending] = useState(false);
    const [isImpulseActive, setIsImpulseActive] = useState(false);
    const [isGapImpactActive, setIsGapImpactActive] = useState(false);
    const [floatingGapText, setFloatingGapText] = useState(null);
    const [isOvertaking, setIsOvertaking] = useState(false);
    const [overtakePhase, setOvertakePhase] = useState('none'); // 'none' | 'shunting' | 'revealed'
    const [overtakenRivalName, setOvertakenRivalName] = useState(null);
    const gapScoreRef = useRef(null);

    const clearOvertakeTimers = useCallback(() => {
        overtakeTimersRef.current.forEach(t => clearTimeout(t));
        overtakeTimersRef.current = [];
    }, []);

    const addOvertakeTimer = useCallback((fn, ms) => {
        const t = setTimeout(fn, ms);
        overtakeTimersRef.current.push(t);
        return t;
    }, []);

    // Resolve identity on mount so myPubkey is immediately available for accurate standings mapping
    useEffect(() => {
        getLocalPubkey().then(pk => {
            if (pk) setMyPubkey(pk);
        }).catch(() => {});
        getIdentity().then(pk => {
            if (pk && pk !== 'ERROR_LOADING_IDENTITY') {
                setMyPubkey(pk);
            }
        }).catch(() => {});
    }, []);

    // Automatically load division profiles on mount, sync own standing to league_standings,
    // subscribe to live Supabase updates, AND poll on focus / visibility / interval so standings never stagnate
    useEffect(() => {
        let isMounted = true;

        const refreshDivisionProfiles = async (shouldSyncOwnStanding = false) => {
            try {
                if (shouldSyncOwnStanding && myStats && typeof myStats === 'object' && Object.keys(myStats).length > 0) {
                    await syncMyLeagueStanding(myStats, myPubkey);
                }
                const profiles = await getGlobalTierProfiles(myStats);
                if (isMounted && Array.isArray(profiles) && profiles.length > 0) {
                    setGlobalProfiles(profiles);
                }
            } catch (e) {
                console.warn('[RIVAL-CARD] Live division profile refresh failed:', e);
            } finally {
                if (isMounted) setHasLoadedGlobalProfiles(true);
            }
        };

        refreshDivisionProfiles(true);

        const pollMs = showTierModal ? 8000 : 20000;
        const pollTimer = setInterval(() => {
            refreshDivisionProfiles(false);
        }, pollMs);

        const onWindowFocus = () => refreshDivisionProfiles(false);
        const onVisibility = () => {
            if (document.visibilityState === 'visible') refreshDivisionProfiles(false);
        };
        window.addEventListener('focus', onWindowFocus);
        document.addEventListener('visibilitychange', onVisibility);

        return () => {
            isMounted = false;
            clearInterval(pollTimer);
            window.removeEventListener('focus', onWindowFocus);
            document.removeEventListener('visibilitychange', onVisibility);
        };
    }, [myStats?.leagueTier, myStats?.monthlyPowerScore, myStats?.currentMonth?.powerScore, myPubkey, friends.length, acceptedPubkeys.length, showTierModal]);

    // Clean up animation frames & timers on unmount
    useEffect(() => {
        return () => {
            if (gapAnimRef.current) cancelAnimationFrame(gapAnimRef.current);
            if (countAnimRef.current) cancelAnimationFrame(countAnimRef.current);
            clearOvertakeTimers();
        };
    }, [clearOvertakeTimers]);

    // Check for monthly promotion / demotion settlement only after division profiles finish loading
    useEffect(() => {
        if (!hasLoadedGlobalProfiles || !myStats || typeof myStats !== 'object') return;
        const ev = checkAndSettleMonthlyLeague(myStats, globalProfiles) || getPendingSettlement();
        if (ev && ev.type !== 'retained') {
            setSettlementEvent(ev);
        }
    }, [myStats, globalProfiles, hasLoadedGlobalProfiles]);

    useEffect(() => {
        if (!allowMinimize) return;
        // Clean up legacy persistent preference so reopening the app always shows full size
        try {
            Preferences.remove({ key: 'rivalry_minimized_dashboard' });
        } catch (e) {}

        // In-session minimize only (resets upon reopening the app)
        try {
            const isSessionMinimized = sessionStorage.getItem('rivalry_minimized_session');
            if (isSessionMinimized === 'true') {
                setIsMinimized(true);
            }
        } catch (e) {}
    }, [allowMinimize]);

    useEffect(() => {
        return () => {
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
            }
        };
    }, []);

    // 60fps Trajectory minimization flight loop: card glides and scales down directly into Social tab
    useEffect(() => {
        if (!animationData) return;

        const {
            startX, startY, startW, startH,
            endX, endY, endW, endH,
            targetEl
        } = animationData;

        const startTime = performance.now();
        const duration = 600; // ms duration

        const step = (currentTime) => {
            const elapsed = currentTime - startTime;
            const rawProgress = Math.min(1, elapsed / duration);

            // Smooth ease-in-out quadratic curve
            const p = rawProgress < 0.5 
                ? 2 * rawProgress * rawProgress 
                : 1 - Math.pow(-2 * rawProgress + 2, 2) / 2;

            // Current card geometry
            const curX = startX + (endX - startX) * p;
            const curY = startY + (endY - startY) * p;
            const curW = startW + (endW - startW) * p;
            const curH = startH + (endH - startH) * p;

            // Update flying card DOM position, dimensions and fade directly without React re-render
            if (flyingCardRef.current) {
                const cardOpacity = rawProgress > 0.85 ? Math.max(0, (1 - rawProgress) / 0.15) : 1;
                flyingCardRef.current.style.transform = `translate3d(${curX}px, ${curY}px, 0)`;
                flyingCardRef.current.style.width = `${curW}px`;
                flyingCardRef.current.style.height = `${curH}px`;
                flyingCardRef.current.style.opacity = cardOpacity;
            }

            // Pulse Social Tab icon at impact (~82% through flight)
            if (rawProgress >= 0.82 && targetEl && !targetEl.classList.contains('animate-tab-absorb')) {
                targetEl.classList.add('animate-tab-absorb');
                setTimeout(() => targetEl.classList.remove('animate-tab-absorb'), 700);
            }

            if (rawProgress < 1) {
                animFrameRef.current = requestAnimationFrame(step);
            } else {
                // Flight completed: card disappears from training tab for this session
                isAnimatingRef.current = false;
                setAnimationData(null);
                setIsMinimizing(false);
                setIsMinimized(true);
                try {
                    sessionStorage.setItem('rivalry_minimized_session', 'true');
                } catch (e) {}
                onMinimize?.();
            }
        };

        animFrameRef.current = requestAnimationFrame(step);

        return () => {
            if (animFrameRef.current) {
                cancelAnimationFrame(animFrameRef.current);
            }
        };
    }, [animationData, onMinimize]);

    const handleToggleMinimize = (minimized) => {
        if (minimized) {
            if (isAnimatingRef.current) return;

            const cardEl = cardRef.current;
            const targetEl = document.getElementById('nav-tab-social') || document.querySelector('nav button:last-child');

            if (cardEl) {
                isAnimatingRef.current = true;
                const cardRect = cardEl.getBoundingClientRect();
                const targetRect = targetEl 
                    ? targetEl.getBoundingClientRect() 
                    : { left: window.innerWidth - 75, top: window.innerHeight - 45, width: 44, height: 44 };

                const startX = cardRect.left;
                const startY = cardRect.top;
                const startW = cardRect.width;
                const startH = cardRect.height;

                const targetCenterX = targetRect.left + targetRect.width / 2;
                const targetCenterY = targetRect.top + targetRect.height / 2;
                const endW = 44;
                const endH = 28;
                const endX = targetCenterX - endW / 2;
                const endY = targetCenterY - endH / 2;

                // Hide original card smoothly
                setIsMinimizing(true);

                // Start trajectory flight into Social tab
                setAnimationData({
                    startX, startY, startW, startH,
                    endX, endY, endW, endH,
                    targetEl
                });
                return;
            }

            setIsMinimized(true);
            try {
                sessionStorage.setItem('rivalry_minimized_session', 'true');
            } catch (e) {}
            onMinimize?.();
        } else {
            setIsMinimized(false);
            try {
                sessionStorage.removeItem('rivalry_minimized_session');
            } catch (e) {}
        }
    };

    // 1. Identify Rival and Pack Leader logic
    const rivalInfo = useMemo(() => {
        const now = new Date();
        const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;

        const dayOfMonth = now.getDate();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const monthProgress = Math.min(1.0, Math.max(0.04, dayOfMonth / daysInMonth));

        // Primary metric: Exact Power Score for the current month
        const getScore = (s) => {
            if (!s) return 0;
            const monthId = s.currentMonth?.monthId;
            if (monthId === currentMonthId && s.currentMonth?.powerScore !== undefined) {
                return Number(s.currentMonth.powerScore) || 0;
            }
            // If stats belong to a prior calendar month (for self OR any friend/rival), their current month score is 0!
            if (monthId && monthId !== currentMonthId) {
                return 0;
            }
            if (s === myStats) {
                return 0;
            }
            // Only for simulated profiles or live current-month rows without nested monthId
            const baseline = Number(s.monthlyPowerScore ?? s.powerScore ?? s.power_score ?? 0) || 0;
            return baseline;
        };

        const currentLeague = myStats?.leagueTier || getCurrentLeagueTier() || 'Bronze';
        const currentLeagueLower = currentLeague.toLowerCase().trim();

        const isFriend = (pubkey) => {
            if (!pubkey || (myPubkey && pubkey.toLowerCase().trim() === myPubkey.toLowerCase().trim())) return false;
            const pkLower = pubkey.toLowerCase().trim();
            return acceptedPubkeys.includes(pkLower) || (friends || []).some(f => (f?.pubkey || '').toLowerCase().trim() === pkLower && f.status === 'accepted');
        };

        // Build lookup map of authoritative globalProfiles (league_standings) by lowercase pubkey
        const globalProfileByPk = new Map();
        if (Array.isArray(globalProfiles)) {
            globalProfiles.forEach(gp => {
                if (gp?.pubkey) {
                    globalProfileByPk.set(gp.pubkey.toLowerCase().trim(), gp);
                }
            });
        }

        const getFriendStatsByPk = (pk) => {
            if (!pk || !friendsStats || typeof friendsStats !== 'object') return null;
            return friendsStats[pk] || friendsStats[pk.toLowerCase().trim()] || null;
        };

        const resolvePlayerLeague = (pubkey, statsObj) => {
            const pkClean = (pubkey || '').toLowerCase().trim();
            const gp = globalProfileByPk.get(pkClean);
            const statsTs = Date.parse(statsObj?._standing_updated_at || statsObj?._updated_at || '') || 0;
            const gpTs = Date.parse(gp?.updated_at || '') || 0;
            const preferStatsTier = Boolean(statsObj?.leagueTier && statsTs >= gpTs);
            const rawTier = preferStatsTier
                ? (statsObj.leagueTier || gp?.leagueTier || gp?.tierName || 'Bronze')
                : (gp?.leagueTier || gp?.tierName || statsObj?.leagueTier || statsObj?.competitiveTier || 'Bronze');
            return String(rawTier).toLowerCase().trim();
        };

        const playerMap = new Map();
        const myCleanPk = (myPubkey || 'me').toLowerCase().trim();

        // 1. Add current user
        playerMap.set(myCleanPk, {
            pubkey: myPubkey || 'me',
            name: myStats?.name || 'You',
            isMe: true,
            isFriend: true,
            stats: myStats || {}
        });

        // 2. Map local friends ONLY if they compete in the SAME league division (currentLeague)
        if (Array.isArray(friends)) {
            friends.forEach(f => {
                if (!f?.pubkey) return;
                const fClean = f.pubkey.toLowerCase().trim();
                if (myPubkey && fClean === myCleanPk) return;
                const stats = getFriendStatsByPk(f.pubkey) || {};
                if (resolvePlayerLeague(f.pubkey, stats) !== currentLeagueLower) return;

                const gp = globalProfileByPk.get(fClean);
                const mergedStats = gp?.stats ? { ...stats, ...gp.stats } : stats;
                const inFriends = isFriend(f.pubkey);
                const resolvedName = inFriends
                    ? resolveLifterName(f.pubkey, mergedStats.name || gp?.name || f.name, friends, acceptedPubkeys)
                    : 'Anonymous Lifter';
                playerMap.set(fClean, {
                    pubkey: f.pubkey,
                    name: resolvedName,
                    isMe: false,
                    isFriend: inFriends,
                    stats: mergedStats
                });
            });
        }

        // 3. Map any additional friends from friendsStats ONLY if they compete in currentLeague
        if (friendsStats && typeof friendsStats === 'object') {
            Object.entries(friendsStats).forEach(([pk, stats]) => {
                const pkClean = (pk || '').toLowerCase().trim();
                if (!pkClean || playerMap.has(pkClean) || (myPubkey && pkClean === myCleanPk)) return;
                if (resolvePlayerLeague(pk, stats) !== currentLeagueLower) return;

                const gp = globalProfileByPk.get(pkClean);
                const mergedStats = gp?.stats ? { ...(stats || {}), ...gp.stats } : (stats || {});
                const inFriends = isFriend(pk);
                const resolvedName = inFriends
                    ? resolveLifterName(pk, mergedStats?.name || gp?.name, friends, acceptedPubkeys)
                    : 'Anonymous Lifter';
                playerMap.set(pkClean, {
                    pubkey: pk,
                    name: resolvedName,
                    isMe: false,
                    isFriend: inFriends,
                    stats: mergedStats
                });
            });
        }

        // 4. Merge real division lifters from globalProfiles for this league tier
        if (Array.isArray(globalProfiles)) {
            globalProfiles.forEach(gp => {
                if (!gp?.pubkey) return;
                const gpClean = gp.pubkey.toLowerCase().trim();
                if (myPubkey && gpClean === myCleanPk) return;
                const gpLeague = (gp.leagueTier || gp.tierName || gp.stats?.leagueTier || 'Bronze').toLowerCase().trim();
                if (gpLeague !== currentLeagueLower) return;
                if (!playerMap.has(gpClean)) {
                    const inFriends = isFriend(gp.pubkey);
                    const fStats = getFriendStatsByPk(gp.pubkey);
                    const resolvedName = inFriends
                        ? resolveLifterName(gp.pubkey, fStats?.name || gp.rawName || gp.name, friends, acceptedPubkeys)
                        : 'Anonymous Lifter';
                    playerMap.set(gpClean, {
                        pubkey: gp.pubkey,
                        name: resolvedName,
                        rawName: gp.rawName || 'Anonymous Lifter',
                        isMe: false,
                        isFriend: inFriends,
                        isSimulated: !!gp.isSimulated,
                        stats: gp.stats || { powerScore: gp.score || 0 }
                    });
                }
            });
        }

        // 5. Always merge the simulated tier competitors and dynamic rivals for this league tier
        const simProfiles = getSimulatedTierProfiles(myStats);
        const tierRivals = simProfiles.filter(p => (p.leagueTier || p.tierName || '').toLowerCase().trim() === currentLeagueLower);
        tierRivals.forEach(r => {
            const rClean = (r.pubkey || '').toLowerCase().trim();
            if (rClean && !playerMap.has(rClean)) {
                const inFriends = isFriend(r.pubkey);
                const fStats = getFriendStatsByPk(r.pubkey);
                const resolvedName = inFriends 
                    ? resolveLifterName(r.pubkey, fStats?.name || r.name, friends, acceptedPubkeys)
                    : 'Anonymous Lifter';
                playerMap.set(rClean, {
                    pubkey: r.pubkey,
                    name: resolvedName,
                    rawName: 'Anonymous Lifter',
                    isMe: false,
                    isFriend: inFriends,
                    isSimulated: true,
                    stats: r.stats
                });
            }
        });

        const allPlayers = Array.from(playerMap.values());
        allPlayers.sort((a, b) => getScore(b.stats) - getScore(a.stats));

        const myIndex = allPlayers.findIndex(p => p.isMe);
        if (myIndex === -1 || allPlayers.length < 2) return null;

        const myScore = getScore(allPlayers[myIndex].stats);
        const packLeader = allPlayers[0];
        const packLeaderScore = getScore(packLeader.stats);
        const isLeader = myIndex === 0;

        // Competitive League Tier Info (Bronze by default, separate from XP prestige)
        const tierName = currentLeague;
        const speciesIcon = myStats?.speciesIcon || '🏆';

        const daysRemaining = Math.max(0, daysInMonth - now.getDate());
        const isSprintPhase = daysRemaining <= 5;

        const getLifterName = (p) => {
            if (!p) return 'Anonymous Lifter';
            if (p.isMe) return myStats?.name || 'You';
            if (p.isFriend) return resolveLifterName(p.pubkey, p.name, friends, acceptedPubkeys);
            return 'Anonymous Lifter';
        };
        const getLifterIcon = (p) => {
            return p?.stats?.speciesIcon || p?.speciesIcon || (p?.isMe ? myStats?.speciesIcon : null) || '🏋️';
        };
        const getLifterRank = (p) => {
            return p?.stats?.rankName || p?.rankName || (p?.isMe ? myStats?.rankName : null) || '';
        };

        if (isLeader) {
            const rival = allPlayers[1];
            const rivalScore = getScore(rival.stats);
            const delta = myScore - rivalScore;
            const rivalDisplayName = getLifterName(rival);
            const rivalSpeciesIcon = getLifterIcon(rival);
            const rivalRankName = getLifterRank(rival);
            const rivalRef = rival.isFriend
                ? rivalDisplayName 
                : 'your rival';

            return {
                isLeader: true,
                myScore,
                rivalName: rivalDisplayName,
                rivalPubkey: rival.pubkey,
                rivalObj: {
                    id: rival.pubkey,
                    pubkey: rival.pubkey,
                    name: rivalDisplayName,
                    leagueTier: tierName,
                    standing: 2,
                    stats: rival.stats || {},
                    ...(rival.stats || {})
                },
                rivalSpeciesIcon,
                rivalRankName,
                isFriend: rival.isFriend,
                rivalScore,
                delta,
                packLeaderName: 'You',
                packLeaderScore: myScore,
                packLeaderSpeciesIcon: myStats?.speciesIcon || '🏆',
                gapToLeader: 0,
                tierName,
                speciesIcon,
                isSprintPhase,
                daysRemaining,
                message: isSprintPhase 
                    ? `🏁 Month-end sprint (${daysRemaining}d left)! Defend your lead over ${rivalRef} to win!`
                    : "You're defending #1 in your pack. Keep pushing!"
            };
        } else {
            const rival = allPlayers[myIndex - 1];
            const rivalScore = getScore(rival.stats);
            const delta = rivalScore - myScore;
            const gapToLeader = packLeaderScore - myScore;
            const rivalDisplayName = getLifterName(rival);
            const rivalSpeciesIcon = getLifterIcon(rival);
            const rivalRankName = getLifterRank(rival);
            const rivalRef = rival.isFriend
                ? rivalDisplayName 
                : 'your rival';
            const leaderDisplayName = getLifterName(packLeader);
            const leaderSpeciesIcon = getLifterIcon(packLeader);

            const nextRival = myIndex >= 2 ? allPlayers[myIndex - 2] : null;
            const nextRivalName = nextRival ? getLifterName(nextRival) : null;
            const nextRivalSpeciesIcon = nextRival ? getLifterIcon(nextRival) : '🏋️';
            const nextRivalRankName = nextRival ? getLifterRank(nextRival) : '';
            const nextRivalScore = nextRival ? getScore(nextRival.stats) : 0;

            return {
                isLeader: false,
                myScore,
                rivalName: rivalDisplayName,
                rivalPubkey: rival.pubkey,
                rivalObj: {
                    id: rival.pubkey,
                    pubkey: rival.pubkey,
                    name: rivalDisplayName,
                    leagueTier: tierName,
                    standing: myIndex,
                    stats: rival.stats || {},
                    ...(rival.stats || {})
                },
                rivalSpeciesIcon,
                rivalRankName,
                isFriend: rival.isFriend,
                rivalScore,
                delta,
                packLeaderName: leaderDisplayName,
                packLeaderScore,
                packLeaderSpeciesIcon: leaderSpeciesIcon,
                gapToLeader,
                nextRivalName,
                nextRivalSpeciesIcon,
                nextRivalRankName,
                nextRivalScore,
                tierName,
                speciesIcon,
                isSprintPhase,
                daysRemaining,
                message: isSprintPhase
                    ? `🏁 Final sprint of the month (${daysRemaining}d left)! Close the gap on ${rivalRef} to claim #1!`
                    : `You're chasing ${rivalRef} for position. Every point counts!`
            };
        }
    }, [myStats, friends, friendsStats, acceptedPubkeys, myPubkey, globalProfiles]);

    // 2. Dynamic Training Recommendation to Close the Gap or Defend Lead
    const trainingAdvice = useMemo(() => {
        if (!rivalInfo) return null;
        const { isLeader, delta, rivalName, isFriend, isSolo, isSprintPhase, daysRemaining } = rivalInfo;

        const ptsPerSet = 140; // Average Power Score per solid working set
        const setsNeeded = Math.max(1, Math.ceil(delta / ptsPerSet));

        // Check if next workout exercises are available from program[currentDay]
        const todaysWorkout = program?.[currentDay];
        const exerciseNames = todaysWorkout?.exercises?.map(e => e.name).filter(Boolean) || [];
        const exercisePreview = exerciseNames.slice(0, 2).join(' & ');
        const rivalLabel = isFriend ? rivalName : 'your rival';
        
        if (isSolo) {
            return {
                type: 'solo',
                title: 'Build Your Foundation',
                icon: '🚀',
                text: 'Every working set logged adds to your monthly Power Score. Browse your tier in the global rankings to find gym buddies and start a rivalry!'
            };
        }

        if (isLeader) {
            return {
                type: 'defense',
                title: isSprintPhase ? 'Championship Defense' : 'Lead Defense Strategy',
                icon: isSprintPhase ? '🏆' : '🛡️',
                text: isSprintPhase
                    ? `Final stretch (${daysRemaining} days left)! Maintain your +${Math.round(delta).toLocaleString()} pt lead over ${rivalLabel} to secure the monthly championship!`
                    : (delta > 2500
                        ? `You hold a comfortable +${Math.round(delta).toLocaleString()} pt lead over ${rivalLabel}. Maintain 3-4 consistent sessions this week to stay on top.`
                        : `Close battle! ${rivalLabel} is only ${Math.round(delta).toLocaleString()} pts behind. Logging your upcoming ${exercisePreview || 'Day ' + (currentDay || 1)} session will solidify your #1 spot.`)
            };
        } else {
            const displaySets = Math.min(setsNeeded, 14);
            const estPts = Math.min(displaySets * ptsPerSet, Math.round(delta) + 180);
            return {
                type: 'attack',
                title: isSprintPhase ? 'Sprint to Overtake & Win' : 'Gap Closer Strategy',
                icon: isSprintPhase ? '⚡' : '🎯',
                text: isSprintPhase
                    ? `Sprint opportunity! Only ${daysRemaining} days left in the monthly league. Performing ~${displaySets} solid working sets will overtake ${rivalLabel} and claim #1!`
                    : (delta <= 2000
                        ? (exercisePreview 
                            ? `You trail ${rivalLabel} by ${Math.round(delta).toLocaleString()} pts. Performing ~${displaySets} solid working sets on ${exercisePreview} will earn ~${estPts.toLocaleString()} pts to take the lead!`
                            : `To overtake ${rivalLabel} (${Math.round(delta).toLocaleString()} pts behind), log ~${displaySets} working sets at RPE 7-9 on your next session.`)
                        : `You trail ${rivalLabel} by ${Math.round(delta).toLocaleString()} pts. Consistent execution over your next 1-2 training sessions will close the gap!`)
            };
        }
    }, [rivalInfo, program, currentDay]);

    // Synchronize or animate displayScore and displayGap on initial load or live updates
    useEffect(() => {
        if (!rivalInfo) return;

        // If a flight is currently pending, lock sequence and snapshot pre-exercise baseline
        if (isFlightPending) {
            isAnimationSequenceActive.current = true;
            if (preGapRef.current === null) preGapRef.current = displayGap;
            if (preScoreRef.current === null) preScoreRef.current = displayScore;
            if (preRivalInfoRef.current === null && rivalInfo) {
                preRivalInfoRef.current = {
                    rivalName: rivalInfo.rivalName,
                    rivalScore: rivalInfo.rivalScore,
                    isLeader: rivalInfo.isLeader,
                    isSolo: rivalInfo.isSolo,
                    nextRivalName: rivalInfo.nextRivalName,
                    nextRivalScore: rivalInfo.nextRivalScore,
                    packLeaderScore: rivalInfo.packLeaderScore,
                };
            }
            return;
        }

        // Check if an impact event is in-flight or actively animating
        const hasPendingImpact = Boolean(scoreImpactEvent?.timestamp && scoreImpactEvent.timestamp !== lastCompletedImpactTimestamp.current);
        const isAnySubPhaseActive = hasPendingImpact || isImpulsePending || isCountingUp || isImpactActive || isImpulseActive || isGapImpactActive || overtakePhase !== 'none';

        // Release stale animation lock if flight ended or cancelled without firing an impact event
        if (!isFlightPending && !isAnySubPhaseActive && isAnimationSequenceActive.current) {
            isAnimationSequenceActive.current = false;
            preGapRef.current = null;
            preScoreRef.current = null;
            preRivalInfoRef.current = null;
        }

        // If in the middle of any phase of the scoring & gap reduction sequence, DO NOT touch displayScore or displayGap
        if (isAnimationSequenceActive.current || isAnySubPhaseActive) {
            return;
        }

        const nowMonth = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
        lastSyncedMonthRef.current = nowMonth;

        // Synchronize displayScore & displayGap whenever no animation sequence is active
        setDisplayScore(rivalInfo.myScore || 0);
        if (rivalInfo.isLeader) {
            setDisplayGap(Math.max(0, (rivalInfo.myScore || 0) - (rivalInfo.rivalScore || 0)));
        } else {
            setDisplayGap(Math.max(0, (rivalInfo.rivalScore || 0) - (rivalInfo.myScore || 0)));
        }
        setIsVisualLeader(rivalInfo.isLeader || false);
    }, [rivalInfo?.myScore, rivalInfo?.rivalScore, rivalInfo?.isLeader, isFlightPending, isImpulsePending, isCountingUp, isImpactActive, isImpulseActive, isGapImpactActive, overtakePhase, scoreImpactEvent, displayScore]);

    // Handle arriving score flight impact event
    useEffect(() => {
        if (!scoreImpactEvent || !scoreImpactEvent.timestamp) return;
        if (lastImpactTimestamp.current === scoreImpactEvent.timestamp) return;
        lastImpactTimestamp.current = scoreImpactEvent.timestamp;

        const earned = Number(scoreImpactEvent.score) || 0;
        if (earned <= 0) {
            isAnimationSequenceActive.current = false;
            lastCompletedImpactTimestamp.current = scoreImpactEvent.timestamp;
            preGapRef.current = null;
            preScoreRef.current = null;
            preRivalInfoRef.current = null;
            return;
        }

        // Lock sequence and gap sync until the full impulse has physically arrived and finished counting down
        isAnimationSequenceActive.current = true;
        setIsImpulsePending(true);

        // 1. Trigger impact visual shockwave and floating indicator
        setIsImpactActive(true);
        setFloatingEarnedScore(earned);

        // Ensure pre-exercise baseline is captured
        if (preGapRef.current === null) preGapRef.current = displayGap;
        if (preScoreRef.current === null) preScoreRef.current = displayScore;
        if (preRivalInfoRef.current === null && rivalInfo) {
            preRivalInfoRef.current = {
                rivalName: rivalInfo.rivalName,
                rivalScore: rivalInfo.rivalScore,
                isLeader: rivalInfo.isLeader,
                isSolo: rivalInfo.isSolo,
                nextRivalName: rivalInfo.nextRivalName,
                nextRivalScore: rivalInfo.nextRivalScore,
                packLeaderScore: rivalInfo.packLeaderScore,
            };
        }

        const startScore = preScoreRef.current;
        const targetScore = startScore + earned;

        // Ensure displayGap stays firmly pinned to the pre-exercise baseline during score count-up
        setDisplayGap(preGapRef.current);

        // 2. Numerical count-up over 850ms
        setIsCountingUp(true);
        const startTime = performance.now();
        const duration = 850;

        if (countAnimRef.current) cancelAnimationFrame(countAnimRef.current);

        const step = (now) => {
            const elapsed = now - startTime;
            const progress = Math.min(1, elapsed / duration);
            // easeOutCubic
            const ease = 1 - Math.pow(1 - progress, 3);
            const current = Math.round(startScore + (targetScore - startScore) * ease);
            setDisplayScore(current);

            if (progress < 1) {
                countAnimRef.current = requestAnimationFrame(step);
            } else {
                setDisplayScore(targetScore);
                setIsCountingUp(false);
                setIsImpactActive(false);
                setFloatingEarnedScore(null);

                // Launch horizontal impulse beam across to Gap
                setTimeout(() => {
                    setIsImpulseActive(true);
                }, 140);
            }
        };

        countAnimRef.current = requestAnimationFrame(step);

        return () => {
            if (countAnimRef.current) cancelAnimationFrame(countAnimRef.current);
        };
    }, [scoreImpactEvent]);

    // Handle impulse arrival on Gap box
    const handleImpulseImpact = useCallback(() => {
        setIsImpulseActive(false);
        setIsGapImpactActive(true);
        clearOvertakeTimers();

        const earned = Number(scoreImpactEvent?.score) || 0;
        const snapRival = preRivalInfoRef.current || rivalInfo;
        const oldGap = preGapRef.current !== null ? preGapRef.current : displayGap;
        const myStartScore = preScoreRef.current !== null ? preScoreRef.current : (displayScore - earned);
        const myFinalScore = myStartScore + earned;
        const currentRivalScore = snapRival?.rivalScore ?? 0;

        // Did the user already lead before this set was logged?
        const wasAlreadyLeader = Boolean(snapRival?.isLeader && myStartScore >= currentRivalScore);
        // Will the user overtake the rival they were chasing?
        const willOvertake = !snapRival?.isSolo && !wasAlreadyLeader && (oldGap > 0 && earned >= oldGap);

        if (willOvertake) {
            // =========================================================================
            // 3-STAGE OVERTAKE SEQUENCE:
            // 1. First reduce gap score to 0 smoothly (showing "Tied!").
            // 2. Switch the target with the current shunt-out and drop-in animation.
            // 3. Reduce the score further against next rival (or count up lead if claiming #1).
            // =========================================================================
            setIsOvertaking(true);
            const pointsToPass = oldGap;
            const surplus = Math.max(0, earned - pointsToPass);

            const nextRivalName = snapRival?.nextRivalName;
            const nextRivalScore = snapRival?.nextRivalScore;
            const hasNextRival = Boolean(nextRivalName && nextRivalScore && nextRivalScore > myFinalScore);

            const initialNextGap = hasNextRival ? Math.max(0, nextRivalScore - currentRivalScore) : 0;
            const finalNextGap = hasNextRival ? Math.max(0, nextRivalScore - myFinalScore) : surplus;

            // STAGE 1: Smoothly count down old gap to 0
            setFloatingGapText(`-${pointsToPass} GAP!`);
            try {
                if (navigator.vibrate) navigator.vibrate([20, 35]);
            } catch (e) {}

            const stage1Start = oldGap;
            const stage1End = 0;
            const stage1Duration = 400;
            const stage1StartTime = performance.now();

            if (gapAnimRef.current) cancelAnimationFrame(gapAnimRef.current);

            const finishOvertake = () => {
                setOvertakePhase('none');
                setIsOvertaking(false);
                setIsGapImpactActive(false);
                setFloatingGapText(null);
                setIsImpulsePending(false);
                isAnimationSequenceActive.current = false;
                setIsVisualLeader(rivalInfo?.isLeader ?? !hasNextRival);
                preGapRef.current = null;
                preScoreRef.current = null;
                preRivalInfoRef.current = null;
                if (scoreImpactEvent?.timestamp) {
                    lastCompletedImpactTimestamp.current = scoreImpactEvent.timestamp;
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

                    // Brief beat at 0 / Tied! before shunting out
                    addOvertakeTimer(() => {
                        // STAGE 2: Target switch animation (shunt out old rival, drop in new)
                        setOvertakePhase('shunting');
                        try {
                            if (navigator.vibrate) navigator.vibrate([40, 60, 50, 70]);
                        } catch (e) {}

                        addOvertakeTimer(() => {
                            // Old rival has shunted out -> Reveal new rival
                            setOvertakenRivalName(snapRival?.rivalName);
                            setOvertakePhase('revealed');

                            if (hasNextRival) {
                                // Chasing next rival: initialize gap to next rival
                                setDisplayGap(initialNextGap);
                                setIsVisualLeader(false);
                            } else {
                                // Claimed #1: no higher rival, lead starts at 0 before counting surplus up
                                setDisplayGap(0);
                                setIsVisualLeader(true);
                            }

                            // STAGE 3: Reduce score further against next rival (or count up lead)
                            addOvertakeTimer(() => {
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
                                    const stage3Duration = 420;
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
                                            addOvertakeTimer(finishOvertake, 1000);
                                        }
                                    };
                                    gapAnimRef.current = requestAnimationFrame(stage3Step);
                                } else {
                                    setDisplayGap(finalNextGap);
                                    addOvertakeTimer(finishOvertake, 1000);
                                }
                            }, 120);
                        }, 460);
                    }, 140);
                }
            };

            gapAnimRef.current = requestAnimationFrame(stage1Step);
        } else if (wasAlreadyLeader) {
            // User is already leading (Lead Over #2) -> count lead UP!
            const oldLead = oldGap;
            const newLead = oldLead + earned;
            setFloatingGapText(`+${earned} LEAD!`);
            setIsVisualLeader(true);

            try {
                if (navigator.vibrate) navigator.vibrate([20, 35]);
            } catch (e) {}

            // Count-UP lead smoothly over 450ms
            const gStartTime = performance.now();
            const gDuration = 450;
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
                        setIsImpulsePending(false);
                        isAnimationSequenceActive.current = false;
                        preGapRef.current = null;
                        preScoreRef.current = null;
                        preRivalInfoRef.current = null;
                        if (scoreImpactEvent?.timestamp) {
                            lastCompletedImpactTimestamp.current = scoreImpactEvent.timestamp;
                        }
                    }, 800);
                }
            };
            gapAnimRef.current = requestAnimationFrame(gStep);
        } else {
            // Trailing behind rival (no overtake) -> count gap DOWN!
            const oldGapVal = oldGap;
            const newGap = Math.max(0, oldGapVal - earned);
            setFloatingGapText(newGap === 0 ? '0 GAP' : `-${earned} GAP!`);
            setIsVisualLeader(false);

            try {
                if (navigator.vibrate) navigator.vibrate([20, 35]);
            } catch (e) {}

            // Count-down gap smoothly over 450ms
            const gStartTime = performance.now();
            const gDuration = 450;
            const gStart = oldGapVal;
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
                        setIsImpulsePending(false);
                        isAnimationSequenceActive.current = false;
                        preGapRef.current = null;
                        preScoreRef.current = null;
                        preRivalInfoRef.current = null;
                        if (scoreImpactEvent?.timestamp) {
                            lastCompletedImpactTimestamp.current = scoreImpactEvent.timestamp;
                        }
                    }, 800);
                }
            };
            gapAnimRef.current = requestAnimationFrame(gStep);
        }
    }, [displayScore, displayGap, rivalInfo, scoreImpactEvent, clearOvertakeTimers, addOvertakeTimer]);

    const handleOpenTierModal = async () => {
        setShowTierModal(true);
        setLoadingProfiles(true);
        try {
            const pk = await getIdentity();
            if (pk && pk !== 'ERROR_LOADING_IDENTITY') {
                setMyPubkey(pk);
                const { 
                    acceptedPubkeys: newAccepted = [], 
                    pendingOutbound: outbound = [], 
                    authoritativeFriends = [],
                    newlyAcceptedProfiles = [] 
                } = await syncFriendships(pk, friends);
                setLocalAcceptedPubkeys(newAccepted);
                setLocalPendingOutbound(outbound);
                propSetAcceptedPubkeys?.(newAccepted);
                propSetPendingOutbound?.(outbound);

                // Reconcile into local storage AND parent App state if any newly accepted friends
                if (newAccepted.length > 0 || newlyAcceptedProfiles.length > 0 || authoritativeFriends.length > 0) {
                    const currentStored = (await dbService.getSetting('friends')) || friends || [];
                    let updated = [...currentStored];
                    let changed = false;

                    for (const np of [...newlyAcceptedProfiles, ...authoritativeFriends]) {
                        if (!np?.pubkey) continue;
                        const npLower = np.pubkey.trim().toLowerCase();
                        const existingIdx = updated.findIndex(f => (f?.pubkey || '').trim().toLowerCase() === npLower);
                        if (existingIdx !== -1) {
                            if (updated[existingIdx].status !== 'accepted' || (!updated[existingIdx].name && np.name)) {
                                updated[existingIdx] = { ...updated[existingIdx], ...np, status: 'accepted' };
                                changed = true;
                            }
                        } else {
                            updated.push({ ...np, status: 'accepted' });
                            changed = true;
                        }
                    }

                    for (const ak of newAccepted) {
                        const existingIdx = updated.findIndex(f => (f?.pubkey || '').trim().toLowerCase() === ak);
                        if (existingIdx !== -1) {
                            if (updated[existingIdx].status !== 'accepted') {
                                updated[existingIdx] = { ...updated[existingIdx], status: 'accepted' };
                                changed = true;
                            }
                        } else {
                            updated.push({
                                pubkey: ak,
                                name: ak.slice(0, 8) + '...',
                                joinedAt: Date.now(),
                                status: 'accepted'
                            });
                            changed = true;
                        }
                    }

                    if (changed) {
                        setFriends?.(updated);
                        await dbService.saveSetting('friends', updated).catch(e => console.error(e));
                    }
                    if (setFriendsStats && updated.length > 0) {
                        const pksToSync = updated.map(f => f.pubkey).filter(Boolean);
                        if (pksToSync.length > 0) {
                            syncFriends(pksToSync, updated, friendsStats).then(freshStats => {
                                if (freshStats && Object.keys(freshStats).length > 0) {
                                    setFriendsStats(freshStats);
                                }
                            }).catch(() => {});
                        }
                    }
                }
            }
            const profiles = await getGlobalTierProfiles(myStats);
            setGlobalProfiles(profiles || []);
            // Also load simulated requests state
            const simRequests = getSimulatedRequests();
            setRequestedMap(prev => ({ ...prev, ...simRequests }));
        } catch (err) {
            console.error('[RIVAL-CARD] Error fetching global tier profiles:', err);
        }
        setLoadingProfiles(false);
    };

    const handleAddFriend = async (targetPubkey, targetName = 'Anonymous Lifter', targetStats = null) => {
        if (!targetPubkey) return;
        const cleanTarget = targetPubkey.toLowerCase().trim();
        if (myPubkey && cleanTarget === myPubkey.toLowerCase().trim()) return;
        if (acceptedPubkeys.some(k => (k || '').toLowerCase().trim() === cleanTarget)) return;
        if (pendingOutbound.some(k => (k || '').toLowerCase().trim() === cleanTarget)) return;

        // Optimistic UI update: mark as pending immediately
        setLocalPendingOutbound(prev => [...new Set([...prev, cleanTarget])]);

        try {
            const res = await sendFriendRequest(targetPubkey, myStats?.name || 'Anonymous Lifter');
            if (res.success) {
                if (res.status === 'accepted') {
                    const currentStored = await dbService.getSetting('friends') || [];
                    if (!currentStored.some(f => (f?.pubkey || '').toLowerCase().trim() === cleanTarget)) {
                        const updated = [...currentStored, {
                            pubkey: targetPubkey,
                            name: targetName || 'Lifter',
                            joinedAt: Date.now(),
                            status: 'accepted'
                        }];
                        await dbService.saveSetting('friends', updated);
                    }
                    setLocalPendingOutbound(prev => prev.filter(k => k !== cleanTarget));
                }
            } else {
                setLocalPendingOutbound(prev => prev.filter(k => k !== cleanTarget));
            }
        } catch (e) {
            console.error('[RIVAL-CARD] Failed to send friend request:', e);
            setLocalPendingOutbound(prev => prev.filter(k => k !== cleanTarget));
        }
    };

    const formatPoints = (pts) => {
        if (pts >= 100000) {
            return `${(pts / 1000).toFixed(1)}k`;
        }
        return Math.round(pts).toLocaleString();
    };

    // Dynamically derive currentDelta and isLeader using animated displayScore
    const snapRival = preRivalInfoRef.current || rivalInfo;
    const targetRivalScore = snapRival?.rivalScore ?? 0;
    const currentDelta = !snapRival?.isSolo ? Math.abs(displayScore - targetRivalScore) : 0;
    const currentIsLeader = isAnimationSequenceActive.current
        ? isVisualLeader
        : (!snapRival?.isSolo ? (snapRival?.isLeader ?? (displayScore >= targetRivalScore)) : false);

    // Group global profiles by competitive league name
    const groupedTiers = useMemo(() => {
        const map = {};
        LEAGUE_TIERS.forEach(t => {
            map[t.name.toLowerCase()] = [];
        });

        const now = new Date();
        const currentMonthId = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const dayOfMonth = now.getDate();
        const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
        const monthProgress = Math.min(1.0, Math.max(0.04, dayOfMonth / daysInMonth));

        const computeStatsScore = (s) => {
            if (!s) return 0;
            const monthId = s.currentMonth?.monthId;
            if (monthId === currentMonthId && s.currentMonth?.powerScore !== undefined) {
                return Number(s.currentMonth.powerScore) || 0;
            }
            // Never carry over last month's monthlyPowerScore/powerScore into the new calendar month
            if (monthId && monthId !== currentMonthId) {
                return 0;
            }
            return Number(s.monthlyPowerScore ?? s.powerScore ?? s.power_score ?? 0) || 0;
        };

        const sourceProfiles = (Array.isArray(globalProfiles) && globalProfiles.length > 0)
            ? globalProfiles
            : getSimulatedTierProfiles(myStats);

        sourceProfiles.forEach(p => {
            const tierKey = (p.leagueTier || p.tierName || 'Bronze').toLowerCase();
            if (map[tierKey]) {
                map[tierKey].push(p);
            }
        });

        // Also ensure all known friends & friendsStats are represented in their respective league tier
        const cleanMyPubkey = (myPubkey || '').trim().toLowerCase();
        const sourceByPk = new Map();
        sourceProfiles.forEach(p => {
            if (p?.pubkey) sourceByPk.set(p.pubkey.trim().toLowerCase(), p);
        });

        const getFriendStatsCaseSafe = (pk) => {
            if (!pk || !friendsStats || typeof friendsStats !== 'object') return {};
            return friendsStats[pk] || friendsStats[pk.trim().toLowerCase()] || {};
        };

        const mergeFriendIntoTier = (pk, fallbackName, statsObj) => {
            if (!pk) return;
            const cleanPk = pk.trim().toLowerCase();
            if (cleanMyPubkey && cleanPk === cleanMyPubkey) return;
            const existingGlobal = sourceByPk.get(cleanPk);
            const statsTs = Date.parse(statsObj?._standing_updated_at || statsObj?._updated_at || '') || 0;
            const gpTs = Date.parse(existingGlobal?.updated_at || '') || 0;
            const tierNameRaw = (statsObj?.leagueTier && statsTs >= gpTs)
                ? (statsObj.leagueTier || existingGlobal?.leagueTier || existingGlobal?.tierName || 'Bronze')
                : (existingGlobal?.leagueTier || existingGlobal?.tierName || statsObj?.leagueTier || 'Bronze');
            const tierKey = tierNameRaw.toLowerCase();
            if (!map[tierKey]) return;

            // Remove from other tiers in case friend recently promoted/demoted
            Object.keys(map).forEach(otherKey => {
                if (otherKey !== tierKey) {
                    map[otherKey] = map[otherKey].filter(p => (p.pubkey || '').trim().toLowerCase() !== cleanPk);
                }
            });

            const existingIdx = map[tierKey].findIndex(p => (p.pubkey || '').trim().toLowerCase() === cleanPk);
            const friendMonthlyScore = computeStatsScore(statsObj);
            const liveScore = existingGlobal?.score !== undefined
                ? Math.max(Number(existingGlobal.score) || 0, friendMonthlyScore)
                : friendMonthlyScore;
            if (existingIdx !== -1) {
                map[tierKey][existingIdx] = {
                    ...map[tierKey][existingIdx],
                    name: resolveLifterName(pk, statsObj?.name || existingGlobal?.name || fallbackName, friends, acceptedPubkeys),
                    score: liveScore,
                    stats: { ...(statsObj || {}), ...(map[tierKey][existingIdx].stats || {}) }
                };
            } else {
                map[tierKey].push({
                    pubkey: pk,
                    name: resolveLifterName(pk, statsObj?.name || existingGlobal?.name || fallbackName, friends, acceptedPubkeys),
                    rawName: statsObj?.name || existingGlobal?.name || fallbackName || 'Anonymous Lifter',
                    tierName: tierNameRaw,
                    leagueTier: tierNameRaw,
                    score: liveScore,
                    isMe: false,
                    stats: statsObj || {}
                });
            }
        };

        if (Array.isArray(friends)) {
            friends.forEach(f => {
                if (f?.pubkey) {
                    mergeFriendIntoTier(f.pubkey, f.name, getFriendStatsCaseSafe(f.pubkey));
                }
            });
        }
        if (friendsStats && typeof friendsStats === 'object') {
            Object.entries(friendsStats).forEach(([pk, s]) => {
                mergeFriendIntoTier(pk, s?.name, s);
            });
        }

        // Ensure user is in their league tier list with live score for accurate ranking display
        const currentTierKey = (rivalInfo?.tierName || getCurrentLeagueTier() || 'Bronze').toLowerCase();

        // Ensure user is not duplicated in other tiers
        if (cleanMyPubkey) {
            Object.keys(map).forEach(tk => {
                if (tk !== currentTierKey) {
                    map[tk] = map[tk].filter(p => (p.pubkey || '').trim().toLowerCase() !== cleanMyPubkey);
                }
            });
        }

        const existingUserIdx = map[currentTierKey].findIndex(p => 
            p.isMe || (cleanMyPubkey && (p.pubkey || '').trim().toLowerCase() === cleanMyPubkey)
        );

        if (existingUserIdx !== -1) {
            map[currentTierKey][existingUserIdx] = {
                ...map[currentTierKey][existingUserIdx],
                name: myStats?.name || 'You',
                score: rivalInfo?.myScore || 0,
                isMe: true,
                stats: myStats
            };
        } else {
            map[currentTierKey].push({
                pubkey: myPubkey || 'me',
                name: myStats?.name || 'You',
                tierName: rivalInfo?.tierName || 'Bronze',
                leagueTier: rivalInfo?.tierName || 'Bronze',
                score: rivalInfo?.myScore || 0,
                isMe: true,
                stats: myStats
            });
        }

        // Sort descending by score
        Object.keys(map).forEach(k => {
            map[k].sort((a, b) => (b.score || 0) - (a.score || 0));
        });

        return map;
    }, [globalProfiles, myPubkey, rivalInfo, myStats, friends, friendsStats, acceptedPubkeys]);

    if (!rivalInfo) return null;

    const myTierName = rivalInfo.tierName || getCurrentLeagueTier() || 'Bronze';
    const myTierObj = LEAGUE_TIERS.find(t => t.name.toLowerCase() === myTierName.toLowerCase()) || LEAGUE_TIERS[0];
    const myTierId = myTierObj.id; // 1 to 5

    // Live promotion / demotion status for current user in their league
    const myLeagueStanding = getLeagueStanding(
        rivalInfo.myScore || 0, 
        groupedTiers[myTierName.toLowerCase()] || [], 
        myTierName
    );

    if (isMinimized && allowMinimize) {
        // When minimized on the training tab, the card completely disappears (no chip or placeholder).
        // If an animation is currently finishing its flight, keep only the flying clone portal active.
        return (
            <>
                {animationData && typeof document !== 'undefined' && createPortal(
                    <div className="fixed inset-0 pointer-events-none z-[99999] overflow-hidden">
                        <div 
                            ref={flyingCardRef}
                            style={{
                                position: 'fixed',
                                top: 0,
                                left: 0,
                                width: `${animationData.startW}px`,
                                height: `${animationData.startH}px`,
                                transform: `translate3d(${animationData.startX}px, ${animationData.startY}px, 0)`,
                                pointerEvents: 'none',
                                zIndex: 99999,
                                willChange: 'transform, width, height, opacity'
                            }}
                            className="rounded-2xl border border-blue-500/40 bg-slate-900/95 shadow-[0_0_25px_rgba(59,130,246,0.35)] overflow-hidden flex flex-col justify-center px-4 py-2 select-none"
                        >
                            <div className="flex items-center justify-between whitespace-nowrap overflow-hidden">
                                <div className="flex items-center gap-2">
                                    <span className="text-base shrink-0">⚔️</span>
                                    <span className="text-xs font-bold text-white uppercase tracking-wider truncate">Active Rivalry</span>
                                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30 shrink-0">
                                        {myTierName} League
                                    </span>
                                </div>
                                <div className="text-xs font-mono font-bold text-blue-400 shrink-0 ml-2">
                                    {formatPoints(displayScore || rivalInfo?.myScore || 0)} pts
                                </div>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
            </>
        );
    }

    return (
        <>
            {/* Trajectory Flight Animation Portal into Social Tab */}
            {animationData && typeof document !== 'undefined' && createPortal(
                <div className="fixed inset-0 pointer-events-none z-[99999] overflow-hidden">
                    <div 
                        ref={flyingCardRef}
                        style={{
                            position: 'fixed',
                            top: 0,
                            left: 0,
                            width: `${animationData.startW}px`,
                            height: `${animationData.startH}px`,
                            transform: `translate3d(${animationData.startX}px, ${animationData.startY}px, 0)`,
                            pointerEvents: 'none',
                            zIndex: 99999,
                            willChange: 'transform, width, height, opacity'
                        }}
                        className="rounded-2xl border border-blue-500/40 bg-slate-900/95 shadow-[0_0_25px_rgba(59,130,246,0.35)] overflow-hidden flex flex-col justify-center px-4 py-2 select-none"
                    >
                        <div className="flex items-center justify-between whitespace-nowrap overflow-hidden">
                            <div className="flex items-center gap-2">
                                <span className="text-base shrink-0">⚔️</span>
                                <span className="text-xs font-bold text-white uppercase tracking-wider truncate">Active Rivalry</span>
                                <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30 shrink-0">
                                    {myTierName} League
                                </span>
                            </div>
                            <div className="text-xs font-mono font-bold text-blue-400 shrink-0 ml-2">
                                {formatPoints(displayScore || rivalInfo?.myScore || 0)} pts
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            <div 
                ref={cardRef}
                id="rival-card-container"
                className={`mb-6 rounded-2xl overflow-hidden border border-blue-500/20 bg-gradient-to-br from-blue-900/15 via-slate-900/50 to-transparent relative shadow-[0_0_20px_rgba(59,130,246,0.06)] transition-opacity duration-200 ${isMinimizing ? 'opacity-0 pointer-events-none' : 'animate-fade-in'}`}
            >
                    {/* Small X Minimize Button: Very right and top of the card */}
                    {allowMinimize && (
                        <button
                            onClick={() => handleToggleMinimize(true)}
                            aria-label="Minimize into Social tab"
                            title="Minimize into Social tab"
                            className="absolute top-2.5 right-2.5 z-20 w-7 h-7 rounded-full bg-slate-900/80 hover:bg-white/15 text-slate-400 hover:text-white border border-white/10 flex items-center justify-center transition-all active:scale-90 cursor-pointer shadow-sm backdrop-blur-sm"
                        >
                            <Icons.X size={13} />
                        </button>
                    )}

                    <div className="absolute top-0 right-0 p-4 opacity-5 pointer-events-none">
                        <Icons.Target size={80} />
                    </div>
                    
                    <div className="p-4 relative z-10 space-y-3">
                        {/* Header: Rank Display, Global Ranking Action & Minimize Button */}
                        <div className={`flex items-center justify-between gap-2 flex-wrap ${allowMinimize ? 'pr-8' : ''}`}>
                            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                                <span className="text-blue-400 shrink-0"><Icons.Activity size={15} /></span>
                                <h3 className="text-xs font-bold text-blue-300 uppercase tracking-widest shrink-0">Rivalry</h3>
                                
                                {/* Explicit League & Standing Badge */}
                                <span className="text-[10px] px-2 py-0.5 rounded-full bg-slate-800/90 border border-white/10 text-slate-200 font-bold flex items-center gap-1 shrink-0">
                                    <span>🏆</span>
                                    <span>{myTierName}</span>
                                </span>

                                {myLeagueStanding && (
                                    <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold border shrink-0 ${myLeagueStanding.badgeClass}`}>
                                        #{myLeagueStanding.rank} • {myLeagueStanding.label}
                                    </span>
                                )}

                                {rivalInfo.isSprintPhase && (
                                    <span className="text-[9px] px-2 py-0.5 rounded-full font-bold bg-amber-500/20 text-amber-300 border border-amber-500/30 animate-pulse flex items-center gap-1 shrink-0">
                                        <span>🏁</span>
                                        <span>Sprint ({rivalInfo.daysRemaining}d)</span>
                                    </span>
                                )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                                {/* Clear, Clickable Global Ranking Action */}
                                <button
                                    onClick={handleOpenTierModal}
                                    className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shadow-md shadow-blue-950 transition-all active:scale-95 cursor-pointer"
                                >
                                    <Icons.Trophy size={12} className="text-amber-300" />
                                    <span>Standings</span>
                                    <Icons.ChevronRight size={12} />
                                </button>
                            </div>
                        </div>

                        {/* Direct Rivalry Matchup Row (Full Width - never truncated) */}
                        <div className="space-y-0.5 pt-0.5 relative overflow-hidden">
                            <div
                                className={`transition-all duration-300 ${
                                    overtakePhase === 'shunting' ? 'animate-rival-shunt-out' :
                                    overtakePhase === 'revealed' ? 'animate-rival-drop-in' : ''
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2 min-w-0">
                                        {!rivalInfo.isSolo && (
                                            <span className="text-base shrink-0 filter drop-shadow">
                                                {overtakePhase === 'revealed' && (snapRival?.nextRivalSpeciesIcon || rivalInfo.nextRivalSpeciesIcon)
                                                    ? (snapRival?.nextRivalSpeciesIcon || rivalInfo.nextRivalSpeciesIcon)
                                                    : currentIsLeader 
                                                        ? '👑'
                                                        : (snapRival?.speciesIcon || rivalInfo.rivalSpeciesIcon || '🏋️')}
                                            </span>
                                        )}
                                        <div className="text-base sm:text-lg font-black leading-snug truncate">
                                            {rivalInfo.isSolo ? (
                                                <span className="text-blue-400">Solo Progress</span>
                                            ) : overtakePhase === 'revealed' && (snapRival?.nextRivalName || rivalInfo.nextRivalName) ? (
                                                <span className="text-rose-400">Now Chasing {snapRival?.nextRivalName || rivalInfo.nextRivalName}</span>
                                            ) : overtakePhase === 'revealed' && !(snapRival?.nextRivalName || rivalInfo.nextRivalName) ? (
                                                <span className="text-amber-400 flex items-center gap-1.5">
                                                    <span>👑</span>
                                                    <span>New League Leader!</span>
                                                </span>
                                            ) : currentIsLeader ? (
                                                <span className="text-emerald-400">Leading {overtakenRivalName || snapRival?.rivalName || rivalInfo.rivalName}</span>
                                            ) : (
                                                <span className="text-rose-400">Trailing {snapRival?.rivalName || rivalInfo.rivalName}</span>
                                            )}
                                        </div>
                                    </div>
                                    {onVisitGym && !rivalInfo.isSolo && rivalInfo.rivalObj && (
                                        <button
                                            type="button"
                                            onClick={() => onVisitGym(rivalInfo.rivalObj)}
                                            className="px-2.5 py-1 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 text-[10px] font-black uppercase tracking-wider flex items-center gap-1 shrink-0 transition-all active:scale-95 cursor-pointer"
                                            title={`Visit ${rivalInfo.rivalName}'s 3D Gym`}
                                        >
                                            <Icons.Dumbbell size={11} />
                                            <span>Visit Gym</span>
                                        </button>
                                    )}
                                </div>
                                <div className="text-[10px] sm:text-[11px] text-slate-400 font-mono">
                                    {overtakePhase === 'revealed' && (snapRival?.nextRivalName || rivalInfo.nextRivalName)
                                        ? `Next target in sight: ${snapRival?.nextRivalName || rivalInfo.nextRivalName}`
                                        : overtakePhase === 'revealed' && !(snapRival?.nextRivalName || rivalInfo.nextRivalName)
                                            ? `You've claimed #1 in your pack. Defend the lead!`
                                            : rivalInfo.message}
                                </div>
                            </div>
                        </div>

                        {/* Dual Scoreboard Row */}
                        <div id="rival-score-target" className="relative flex items-end justify-between pt-1 border-t border-white/5">
                            {/* Floating +score indicator on impact */}
                            {floatingEarnedScore && (
                                <div className="absolute -top-3.5 left-1/4 -translate-x-1/2 z-30 pointer-events-none flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500 text-white font-black text-xs shadow-[0_0_15px_rgba(16,185,129,0.8)] border border-emerald-300 animate-float-up-fade">
                                    <span>⚡</span>
                                    <span>+{floatingEarnedScore} PTS!</span>
                                </div>
                            )}

                            {/* 2nd Biggest Points: Lifter's Own Power Score */}
                            {!rivalInfo.isSolo ? (
                                <div id="rival-my-score" className={`transition-all duration-300 rounded-lg p-1 -m-1 ${isImpactActive ? 'animate-score-impact bg-emerald-500/10' : ''}`}>
                                    <div className={`text-lg sm:text-xl font-black text-blue-400 tabular-nums tracking-tight ${isCountingUp ? 'text-emerald-400 animate-score-count-glow' : ''}`}>
                                        {formatPoints(displayScore)} <span className="text-[11px] text-blue-400/80 uppercase tracking-wider font-bold">pts</span>
                                    </div>
                                    <div className="text-[9px] font-bold text-slate-500 uppercase tracking-widest flex items-center gap-1">
                                        <span>My Points</span>
                                        {isCountingUp && <span className="text-[10px] text-emerald-400 font-bold animate-pulse">▲</span>}
                                    </div>
                                </div>
                            ) : <div />}

                            {/* 1st Biggest Points: Gap to Pass / Lead Over #2 */}
                            <div
                                id="rival-gap-score"
                                ref={gapScoreRef}
                                className={`text-right transition-all duration-300 rounded-lg p-1 -m-1 relative ${
                                    isGapImpactActive 
                                        ? (currentIsLeader ? 'animate-gap-impact bg-emerald-500/20' : 'animate-gap-impact bg-amber-500/20') 
                                        : (rivalInfo.isSolo && isImpactActive ? 'animate-score-impact bg-emerald-500/10' : '')
                                }`}
                            >
                                {/* Floating Gap / Lead Text */}
                                {floatingGapText && (
                                    <div className={`absolute -top-3.5 right-0 z-30 pointer-events-none flex items-center gap-1 px-2.5 py-0.5 rounded-full font-black text-xs shadow-lg border animate-float-up-fade ${
                                        currentIsLeader
                                            ? 'bg-emerald-500 text-slate-950 border-emerald-300 shadow-[0_0_15px_rgba(16,185,129,0.9)]'
                                            : 'bg-amber-500 text-slate-950 border-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.9)]'
                                    }`}>
                                        <span>⚡</span>
                                        <span>{floatingGapText}</span>
                                    </div>
                                )}

                                <div className={`text-2xl sm:text-3xl font-black tabular-nums tracking-tighter ${
                                    isGapImpactActive 
                                        ? (currentIsLeader ? 'text-emerald-300' : 'text-amber-300') 
                                        : 'text-white'
                                }`}>
                                    {rivalInfo.isSolo ? (
                                        <span id="rival-solo-score">
                                            {formatPoints(displayScore)} <span className="text-xs text-slate-500 uppercase tracking-wider font-bold">pts</span>
                                        </span>
                                    ) : displayGap > 0 ? (
                                        <>{formatPoints(displayGap)} <span className="text-xs text-slate-500 uppercase tracking-wider font-bold">pts</span></>
                                    ) : (
                                        <span className="text-base text-emerald-400">Tied!</span>
                                    )}
                                </div>
                                <div className="text-[9px] font-bold text-slate-500 uppercase tracking-widest flex items-center justify-end gap-1">
                                    <span>
                                        {rivalInfo.isSolo 
                                            ? 'My Monthly Score' 
                                            : (overtakePhase === 'revealed' && (snapRival?.nextRivalName || rivalInfo.nextRivalName))
                                                ? 'Gap to Pass'
                                                : currentIsLeader 
                                                    ? 'Lead Over #2' 
                                                    : 'Gap to Pass'}
                                    </span>
                                    {isGapImpactActive && (
                                        <span className={`text-[10px] font-bold animate-pulse ${currentIsLeader ? 'text-emerald-400' : 'text-amber-400'}`}>
                                            {currentIsLeader ? '▲' : '▼'}
                                        </span>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Training Advice & Scoring Info */}
                        {trainingAdvice && (
                            <div className="pt-2 border-t border-white/5 flex items-start justify-between gap-2">
                                <div className="flex items-start gap-2 min-w-0">
                                    <span className="text-amber-400 text-sm mt-0.5 shrink-0">⚡</span>
                                    <div>
                                        <div className="text-[10px] font-bold text-amber-300 uppercase tracking-wider">
                                            Recommended Focus
                                        </div>
                                        <p className="text-[11px] text-slate-400 leading-relaxed mt-0.5">
                                            {trainingAdvice.text}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowScoreInfo(true)}
                                    title="Learn how Power Score points are calculated"
                                    className="px-2 py-1 bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white rounded-lg text-[9px] font-bold shrink-0 transition-colors uppercase tracking-wider flex items-center gap-1 mt-0.5"
                                >
                                    <Icons.Info size={11} />
                                    <span>Scoring</span>
                                </button>
                            </div>
                        )}

                        {/* Second Score: Pack Leader Info */}
                        <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs">
                            {rivalInfo.isLeader ? (
                                <div className="flex items-center gap-1.5 text-emerald-400 font-bold text-[11px]">
                                    <span>👑</span>
                                    <span>Pack Leader (You)</span>
                                    <span className="text-slate-400 font-normal font-mono">• Division Rank #1</span>
                                </div>
                            ) : (
                                <>
                                    <div className="flex items-center gap-1.5 text-[11px] truncate max-w-[65%]">
                                        <span className="shrink-0">{rivalInfo.packLeaderSpeciesIcon || '👑'}</span>
                                        <span className="text-slate-400 font-medium">Leader:</span>
                                        <span className="text-white font-bold truncate">{rivalInfo.packLeaderName}</span>
                                        <span className="text-slate-500 font-mono">({formatPoints(rivalInfo.packLeaderScore)})</span>
                                    </div>
                                    <div className="text-right text-[10px] font-bold text-amber-400/90 font-mono">
                                        -{formatPoints(rivalInfo.gapToLeader)} pts to #1
                                    </div>
                                </>
                            )}
                        </div>
                    </div>
                </div>

            {/* Global Tier Ranking Modal */}
            {showTierModal && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-slate-900 border border-blue-500/30 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl shadow-blue-950/50 max-h-[88vh] flex flex-col">
                        {/* Modal Header */}
                        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-slate-950/70">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center text-lg">
                                    🌐
                                </div>
                                <div>
                                    <h4 className="text-sm font-black text-white uppercase tracking-wider">
                                        Competitive League Standings
                                    </h4>
                                    <p className="text-[10px] text-slate-400">
                                        Your Division: <span className="text-blue-400 font-bold">{myTierName} League</span>
                                    </p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowTierModal(false)}
                                className="w-8 h-8 rounded-xl bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center text-xs transition-colors"
                            >
                                ✕
                            </button>
                        </div>

                        {/* Promotion & Demotion Info Banner */}
                        <div className="px-4 py-2.5 bg-blue-500/10 border-b border-white/5 flex items-center gap-2.5 text-[10px] text-blue-200">
                            <span className="text-base shrink-0">⚡</span>
                            <span>
                                <strong>End-of-Month Standings:</strong> Top 40% are promoted to next league on the 1st • Bottom 25% face demotion. Decoupled from XP.
                            </span>
                        </div>

                        {/* Modal Body */}
                        <div className="p-4 overflow-y-auto flex-1 space-y-3">
                            {loadingProfiles ? (
                                <div className="text-center py-12 text-xs text-slate-500 flex flex-col items-center gap-2">
                                    <Icons.Spinner className="animate-spin text-blue-400" size={24} />
                                    <span>Loading league division rosters...</span>
                                </div>
                            ) : (
                                LEAGUE_TIERS.map(tier => {
                                    const tierKey = tier.name.toLowerCase();
                                    const profilesInTier = groupedTiers[tierKey] || [];
                                    const isCurrent = tier.id === myTierId;
                                    const isAbove = tier.id > myTierId;
                                    const isBelow = tier.id < myTierId;
                                    const isLocked = isAbove;
                                    const isExpanded = !isLocked && (isCurrent || !!expandedBelowTiers[tier.id]);

                                    // Render League Division (Current tier expanded by default, lower tiers expandable, higher tiers locked)
                                    return (
                                        <div
                                            key={tier.id}
                                            className={`rounded-2xl border transition-all overflow-hidden ${
                                                isCurrent 
                                                    ? 'bg-blue-950/20 border-blue-500/30 shadow-md shadow-blue-950/20' 
                                                    : isLocked
                                                        ? 'bg-slate-950/40 border-white/5 opacity-60'
                                                        : 'bg-black/30 border-white/5'
                                            }`}
                                        >
                                            <div
                                                onClick={() => {
                                                    if (!isCurrent && !isLocked) {
                                                        setExpandedBelowTiers(prev => ({
                                                            ...prev,
                                                            [tier.id]: !prev[tier.id]
                                                        }));
                                                    }
                                                }}
                                                className={`p-3.5 flex items-center justify-between ${
                                                    isLocked 
                                                        ? 'cursor-not-allowed' 
                                                        : !isCurrent 
                                                            ? 'cursor-pointer hover:bg-white/5' 
                                                            : ''
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <span className="text-xl shrink-0">
                                                        {isLocked ? '🔒' : isCurrent ? '🏆' : '⬇️'}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <div className="text-xs font-black text-white uppercase tracking-wider flex items-center gap-1.5">
                                                            <span>{tier.name} League</span>
                                                            {isCurrent ? (
                                                                <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500 text-white font-bold tracking-normal uppercase">
                                                                    Your League
                                                                </span>
                                                            ) : isLocked ? (
                                                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-800 text-slate-400 border border-white/10 uppercase font-mono font-bold">
                                                                    🔒 Locked
                                                                </span>
                                                            ) : (
                                                                <span className="text-[9px] px-1.5 py-0.2 rounded bg-slate-700/40 text-slate-400 border border-white/5 uppercase font-mono font-bold">
                                                                    Lower Division
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 mt-0.5">
                                                            {isLocked 
                                                                ? `🔒 Locked • Reach ${tier.name} League to unlock division roster` 
                                                                : `${profilesInTier.length} lifter${profilesInTier.length === 1 ? '' : 's'} • ${isCurrent ? 'Active Division' : (isExpanded ? 'Tap to collapse' : 'Tap to expand & view lifters')}`
                                                            }
                                                        </div>
                                                    </div>
                                                </div>

                                                {!isCurrent && (
                                                    <div className={`transition-transform duration-200 ${isLocked ? 'text-slate-600' : 'text-slate-400'} ${isExpanded ? 'rotate-180' : ''}`}>
                                                        {isLocked ? <span className="text-xs">🔒</span> : <Icons.ChevronDown size={16} />}
                                                    </div>
                                                )}
                                            </div>

                                            {isExpanded && (
                                                <div className="px-3 pb-3 space-y-2 border-t border-white/5 pt-2">
                                                    {profilesInTier.length === 0 ? (
                                                        <div className="text-center py-4 text-xs text-slate-500">
                                                            No other lifters active in this tier yet.
                                                        </div>
                                                    ) : (
                                                        profilesInTier.map((p, idx) => {
                                                            const isMe = p.isMe || (p.pubkey && myPubkey && p.pubkey.toLowerCase() === myPubkey.toLowerCase());
                                                            const pkClean = (p.pubkey || '').toLowerCase().trim();
                                                            const isFriend = !isMe && (
                                                                acceptedPubkeys.includes(pkClean) ||
                                                                (friends || []).some(f => (f?.pubkey || '').toLowerCase().trim() === pkClean && f.status === 'accepted')
                                                            );
                                                            const isPending = !isMe && !isFriend && (pendingOutbound.includes(pkClean) || isSimulatedRequestPending(pkClean));
                                                            const isSim = p.isSimulated || isSimulatedPubkey(p.pubkey);
                                                            const displayName = isMe 
                                                                ? `${myStats?.name || 'You'}`
                                                                : isFriend 
                                                                    ? resolveLifterName(p.pubkey, (friendsStats?.[p.pubkey] || friendsStats?.[pkClean])?.name || p.name, friends, acceptedPubkeys)
                                                                    : 'Anonymous Lifter';

                                                            return (
                                                                <div
                                                                    key={p.pubkey || idx}
                                                                    className={`flex items-center justify-between p-2.5 rounded-xl border transition-all ${
                                                                        isMe
                                                                            ? 'bg-blue-900/30 border-blue-500/40'
                                                                            : 'bg-black/40 border-white/5 hover:border-white/10'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2.5 min-w-0">
                                                                        <div className="flex items-center gap-1 w-9 justify-end shrink-0">
                                                                            <span className="text-[11px] font-mono font-black text-slate-500">
                                                                                #{idx + 1}
                                                                            </span>
                                                                            {isCurrent && idx < myLeagueStanding.promoCutoffRank && (
                                                                                <span className="text-emerald-400 text-[10px]" title="Promotion Zone">
                                                                                    ⬆️
                                                                                </span>
                                                                            )}
                                                                            {isCurrent && myTierName !== 'Bronze' && idx >= myLeagueStanding.demoCutoffRank - 1 && (
                                                                                <span className="text-rose-400 text-[10px]" title="Demotion Danger">
                                                                                    ⬇️
                                                                                </span>
                                                                            )}
                                                                        </div>

                                                                        <div className="w-8 h-8 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center text-sm shrink-0 overflow-hidden">
                                                                            {sanitizeLogoId(p.stats?.logoId) ? (
                                                                                <img 
                                                                                    src={publicUrl(`ranks/${sanitizeLogoId(p.stats?.logoId)}.webp`)} 
                                                                                    className="w-full h-full object-contain p-0.5" 
                                                                                    alt={p.stats?.rankName || ''} 
                                                                                    onError={(e) => { e.currentTarget.style.display = 'none'; }} 
                                                                                />
                                                                            ) : null}
                                                                            <span className={sanitizeLogoId(p.stats?.logoId) ? 'hidden' : ''}>
                                                                                {p.stats?.speciesIcon || p.speciesIcon || (isMe ? myStats?.speciesIcon : null) || '🏋️'}
                                                                            </span>
                                                                        </div>

                                                                        <div className="min-w-0">
                                                                            <div className="font-bold text-xs text-white truncate flex items-center gap-1.5">
                                                                                <span className="truncate">{displayName}</span>
                                                                                {isMe && (
                                                                                    <span className="text-[8px] px-1.5 py-0.2 rounded bg-blue-500/30 text-blue-300 font-mono">
                                                                                        YOU
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <div className="text-[10px] font-mono text-slate-400 mt-0.5 flex items-center gap-1.5">
                                                                                <span className="font-bold text-blue-400">{formatPoints(p.score || 0)} pts</span>
                                                                                {(p.stats?.rankName || p.rankName || (isMe ? myStats?.rankName : null)) && (
                                                                                    <span className="text-slate-500 text-[9px] truncate">• {p.stats?.rankName || p.rankName || (isMe ? myStats?.rankName : null)}</span>
                                                                                )}
                                                                            </div>
                                                                        </div>
                                                                    </div>

                                                                    <div className="shrink-0 flex items-center gap-1.5">
                                                                        {!isMe && onVisitGym && (
                                                                            <button
                                                                                type="button"
                                                                                onClick={() => {
                                                                                    setShowTierModal(false);
                                                                                    onVisitGym({
                                                                                        id: p.pubkey,
                                                                                        pubkey: p.pubkey,
                                                                                        name: displayName,
                                                                                        leagueTier: tier.name,
                                                                                        standing: idx + 1,
                                                                                        stats: p.stats || {},
                                                                                        ...(p.stats || {})
                                                                                    });
                                                                                }}
                                                                                className="px-2 py-1 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/30 rounded-lg text-[9px] font-black uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                                                                                title={`Visit ${displayName}'s 3D Gym`}
                                                                            >
                                                                                <Icons.Dumbbell size={11} />
                                                                                <span>Visit Gym</span>
                                                                            </button>
                                                                        )}
                                                                        {isMe ? (
                                                                            <span className="text-[9px] font-bold text-blue-300 bg-blue-500/10 px-2 py-1 rounded-lg">
                                                                                (You)
                                                                            </span>
                                                                        ) : isFriend ? (
                                                                            <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-1 rounded-lg">
                                                                                ✓ Friend
                                                                            </span>
                                                                        ) : isPending ? (
                                                                            <span className="text-[9px] font-bold text-slate-400 bg-slate-800 border border-white/10 px-2 py-1 rounded-lg">
                                                                                Pending
                                                                            </span>
                                                                        ) : (
                                                                            <button
                                                                                onClick={() => handleAddFriend(p.pubkey, p.name, p.stats)}
                                                                                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-[10px] font-bold transition-all active:scale-95 cursor-pointer"
                                                                            >
                                                                                + Add
                                                                            </button>
                                                                        )}
                                                                    </div>
                                                                </div>
                                                            );
                                                        })
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Score Information Modal */}
            {showScoreInfo && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-slate-900 border border-blue-500/30 w-full max-w-md rounded-2xl overflow-hidden shadow-2xl flex flex-col max-h-[85vh]">
                        <div className="p-4 border-b border-white/10 flex items-center justify-between bg-slate-950/70">
                            <div className="flex items-center gap-2">
                                <span className="text-xl">⚡</span>
                                <h4 className="text-sm font-black text-white uppercase tracking-wider">How Power Score Works</h4>
                            </div>
                            <button
                                onClick={() => setShowScoreInfo(false)}
                                className="w-7 h-7 rounded-lg bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white flex items-center justify-center text-xs transition-colors"
                            >
                                ✕
                            </button>
                        </div>
                        
                        <div className="p-5 overflow-y-auto space-y-4 text-xs text-slate-300 leading-relaxed">
                            <div className="p-3 bg-blue-500/10 border border-blue-500/20 rounded-xl">
                                <div className="font-bold text-blue-300 text-sm mb-1">Equalized Strength & Hypertrophy</div>
                                <p className="text-slate-400 text-[11px]">
                                    Power Score measures true training effort across your rolling 30-day history, balancing heavy strength specialists and higher-rep volume lifters.
                                </p>
                            </div>

                            <div className="space-y-3.5">
                                <div className="flex gap-3">
                                    <span className="text-base shrink-0">⚖️</span>
                                    <div>
                                        <div className="font-bold text-white">Biomechanical Load Normalization</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                            Weights are equalized across movement families: Bench (1.0x baseline), Squats (1.5x), and Deadlifts (1.7x), ensuring fair competition regardless of your strongest lift.
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <span className="text-base shrink-0">🔬</span>
                                    <div>
                                        <div className="font-bold text-white">Hypertrophy Rep Equivalence (Wathan Curve)</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                            Sets from 5–30 reps are normalized for relative stimulus. High-rep sets produce comparable points to heavy sets without unearned tonnage inflation.
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <span className="text-base shrink-0">🤸</span>
                                    <div>
                                        <div className="font-bold text-white">True Bodyweight Resistance</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                            Pull-ups incorporate ~90% bodyweight, push-ups ~64%, and dips ~105%, allowing calisthenics and weighted bodyweight exercises to count toward your ranking.
                                        </div>
                                    </div>
                                </div>

                                <div className="flex gap-3">
                                    <span className="text-base shrink-0">🗓️</span>
                                    <div>
                                        <div className="font-bold text-white">Rolling 30-Day Window</div>
                                        <div className="text-[11px] text-slate-400 mt-0.5">
                                            Points refresh continuously on a 30-day active window, encouraging consistent training and rewarding current momentum over stale historical logs.
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={() => setShowScoreInfo(false)}
                                className="w-full mt-2 py-2.5 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-colors shadow-md shadow-blue-950"
                            >
                                Got It
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Monthly Promotion / Demotion Settlement Notification Modal */}
            {settlementEvent && (
                <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
                    <div className="bg-slate-900 border border-amber-500/40 w-full max-w-sm rounded-2xl p-6 text-center shadow-2xl space-y-4">
                        <div className="text-5xl">
                            {settlementEvent.type === 'promoted' ? '🏆' : settlementEvent.type === 'demoted' ? '⚠️' : '🛡️'}
                        </div>
                        <h3 className="text-lg font-black text-white uppercase tracking-wider">
                            {settlementEvent.type === 'promoted' ? 'LEAGUE PROMOTION!' : settlementEvent.type === 'demoted' ? 'LEAGUE DEMOTION' : 'LEAGUE RETAINED'}
                        </h3>
                        <p className="text-xs text-slate-300 leading-relaxed">
                            {settlementEvent.type === 'promoted' 
                                ? `Congratulations! Based on your end-of-month standings, you have been promoted from ${settlementEvent.fromTier} to ${settlementEvent.toTier} League!`
                                : settlementEvent.type === 'demoted'
                                ? `Your end-of-month standing placed you in the demotion zone. You have moved from ${settlementEvent.fromTier} to ${settlementEvent.toTier} League.`
                                : `You maintained your standing in ${settlementEvent.fromTier} League for this month.`}
                        </p>
                        <button
                            onClick={() => setSettlementEvent(null)}
                            className="w-full py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold text-xs uppercase tracking-wider rounded-xl transition-all shadow-lg"
                        >
                            Continue to Battle
                        </button>
                    </div>
                </div>
            )}

            {/* Horizontal Impulse Surge Beam */}
            {isImpulseActive && (
                <RivalImpulseBeam
                    sourceEl={document.getElementById('rival-my-score')}
                    targetEl={gapScoreRef.current || document.getElementById('rival-gap-score')}
                    onImpact={handleImpulseImpact}
                    speedMultiplier={1}
                    colorTheme="amber"
                />
            )}
        </>
    );
}
