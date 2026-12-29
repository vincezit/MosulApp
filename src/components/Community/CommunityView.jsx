import React, { useState, useEffect, useMemo, useRef, Suspense } from 'react';
import { Icons } from '../Icons';
import {
    getIdentity as getPublicKeyHex,
    syncFriends,
    isValidPubkey,
    searchProfiles,
    sendFriendRequest,
    respondFriendRequest,
    getPendingFriendRequests,
    syncFriendships,
    removeFriendship,
    getTierLifters,
    getRecommendedProfiles,
    resolveLifterName,
    subscribeFriendRequests,
    getLocalPubkey,
    sanitizeLogoId
} from '../../utils/supabase';
import { isSimulatedPubkey, isSimulatedRequestPending } from '../../utils/simulatedLifters';
import { LEAGUE_TIERS, getCurrentLeagueTier } from '../../utils/leagueSystem';
import { buildLeaderboard, calculateRelativeStrength } from '../../utils/gamification';
import { calculateLevel } from '../../utils/XPUtils';
import { dbService } from '../../services/db';
import { Leaderboards } from './Leaderboards';
import { publicUrl } from '../../utils/publicUrl';
import { UndefeatedList } from './UndefeatedList';
import { ClassBadge } from './ClassBadge';
import { RaidBoss } from './RaidBoss';
import { MonthlyRecap } from './MonthlyRecap';
import { ClassMasteryGame } from './ClassMasteryGame';
import { EvolutionTree } from './EvolutionTree';
import { AchievementTree } from './AchievementTree';
import { GymSelector } from './GymSelector';
import { RivalCard } from './RivalCard';
import { CommunityJuryPanel } from './CommunityJuryPanel';
import { AppModal } from '../ui/AppModal';
import { Preferences } from '@capacitor/preferences';

export const CommunityView = React.memo(function CommunityView({
    userStats, lifetimeStats, friends, setFriends, onAddLog, logs,
    hasSocialConsent, onGrantConsent, friendsStats, setFriendsStats,
    onPendingRequestsChange, exerciseLibrary = [], onAddExerciseToLibrary,
    acceptedPubkeys: propAccepted, setAcceptedPubkeys: propSetAccepted,
    pendingOutbound: propPendingOutbound, setPendingOutbound: propSetPendingOutbound,
    pendingFriendRequests = [], initialTab = null, onClearInitialTab,
    pendingJuryCount = 0, onPendingJuryCountChange, onOpenFriendRequestModal,
    onVisitFriendGym = null
}) {
    const [myPubkey, setMyPubkey] = useState('');
    const [newFriendKey, setNewFriendKey] = useState('');
    const [searchResults, setSearchResults] = useState([]);
    const [recommendedProfiles, setRecommendedProfiles] = useState([]);
    const [loadingRecommended, setLoadingRecommended] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [hasSearched, setHasSearched] = useState(false);
    const [activeTab, setActiveTab] = useState(() => initialTab || 'games');
    const [syncing, setSyncing] = useState(false);
    const [copied, setCopied] = useState(false);
    const [showRecap, setShowRecap] = useState(false);
    const [showEvolution, setShowEvolution] = useState(false);
    const [showAchievements, setShowAchievements] = useState(false);
    const [pendingInbound, setPendingInbound] = useState(() => Array.isArray(pendingFriendRequests) ? pendingFriendRequests : []);
    const hasSyncedInboundRef = useRef(false);
    const [localPendingOutbound, setLocalPendingOutbound] = useState([]);
    const [localAcceptedPubkeys, setLocalAcceptedPubkeys] = useState([]);

    useEffect(() => {
        if (initialTab) {
            setActiveTab(initialTab);
            onClearInitialTab?.();
        }
    }, [initialTab, onClearInitialTab]);

    // Sync from parent pendingFriendRequests prop so mounting CommunityView never wipes parent requests
    useEffect(() => {
        if (Array.isArray(pendingFriendRequests)) {
            if (pendingFriendRequests.length > 0 || !hasSyncedInboundRef.current) {
                setPendingInbound(pendingFriendRequests);
            }
        }
    }, [pendingFriendRequests]);

    const friendsRef = useRef(friends);
    useEffect(() => {
        friendsRef.current = friends;
    }, [friends]);

    const friendsStatsRef = useRef(friendsStats);
    useEffect(() => {
        friendsStatsRef.current = friendsStats;
    }, [friendsStats]);

    const acceptedPubkeys = useMemo(() => {
        const set = new Set();
        (propAccepted || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (localAcceptedPubkeys || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (friends || []).forEach(f => {
            if (f?.status === 'accepted' && f?.pubkey) set.add(f.pubkey.trim().toLowerCase());
        });
        return Array.from(set);
    }, [propAccepted, localAcceptedPubkeys, friends]);

    const pendingOutbound = useMemo(() => {
        const set = new Set();
        (propPendingOutbound || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        (localPendingOutbound || []).forEach(k => { if (k) set.add(k.trim().toLowerCase()); });
        acceptedPubkeys.forEach(k => set.delete(k));
        return Array.from(set);
    }, [propPendingOutbound, localPendingOutbound, acceptedPubkeys]);

    const setPendingOutbound = (keys) => {
        setLocalPendingOutbound(keys);
        if (propSetPendingOutbound) propSetPendingOutbound(keys);
    };
    const setAcceptedPubkeys = (keys) => {
        setLocalAcceptedPubkeys(keys);
        if (propSetAccepted) propSetAccepted(keys);
    };
    const [tierLifters, setTierLifters] = useState([]);
    const [showTierLifters, setShowTierLifters] = useState(false);
    const [loadingTierLifters, setLoadingTierLifters] = useState(false);
    const [discoveryTier, setDiscoveryTier] = useState(() => userStats?.leagueTier || getCurrentLeagueTier() || 'Bronze');
    const [searchLeagueFilter, setSearchLeagueFilter] = useState('all');
    const [modalConfig, setModalConfig] = useState(null);
    const [toastMessage, setToastMessage] = useState('');

    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(''), 3500);
    };

    const updateInboundRequests = (nextList) => {
        hasSyncedInboundRef.current = true;
        const normalized = Array.isArray(nextList) ? nextList : [];
        setPendingInbound(normalized);
        onPendingRequestsChange?.(normalized);
    };

    useEffect(() => {
        if (hasSocialConsent !== true) return;
        let isMounted = true;

        const loadIdentity = async () => {
            console.log("[COMMUNITY] Attempting to load identity...");
            try {
                const fastPk = await getLocalPubkey();
                if (fastPk && isMounted) {
                    setMyPubkey(fastPk);
                }
                // Timeout after 10 seconds to give generation/storage enough time
                const pubkey = await Promise.race([
                    getPublicKeyHex(),
                    new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 10000))
                ]);
                console.log("[COMMUNITY] Identity loaded successfully:", pubkey ? pubkey.slice(0, 8) : 'NONE');
                if (isMounted && pubkey) setMyPubkey(pubkey);
            } catch (err) {
                console.error("[COMMUNITY] Identity generation failed or timed out:", err);
                if (isMounted) setMyPubkey(prev => prev || 'ERROR_LOADING_IDENTITY');
            }
        };
        loadIdentity();
        return () => { isMounted = false; };
    }, [hasSocialConsent]);

    const myStats = useMemo(() => {
        if (!userStats) return {};
        const base = { ...userStats };

        // OVERRIDE: Use local lifetimeStats (source of truth) for Relative Strength & Maxes
        if (lifetimeStats && Object.keys(lifetimeStats).length > 0) {
            base.user1RM = { ...base.user1RM, ...lifetimeStats };
            const bw = base.bodyweight || 75;
            base.relativeStrength = calculateRelativeStrength(base.user1RM, bw);
        }
        return base;
    }, [userStats, lifetimeStats]);

    const myLeagueTier = myStats?.leagueTier || userStats?.leagueTier || getCurrentLeagueTier() || 'Bronze';

    // Display Stats fallbacks for missing cached data (declared BEFORE myGymRankInfo/myGymUserProfile to prevent TDZ ReferenceError)
    const displayStats = useMemo(() => {
        if (!myStats) return {};
        if (myStats.logoId) return myStats;
        if (myStats.xp !== undefined) {
            const recalc = calculateLevel(myStats.xp);
            return { ...myStats, ...recalc };
        }
        return myStats;
    }, [myStats]);

    const handleVisitFriendGym = (friendObj) => {
        if (!friendObj) return;
        onVisitFriendGym?.(friendObj);
    };

    // Automatic Monthly Recap Trigger
    useEffect(() => {
        const checkRecapTrigger = async () => {
            const lastMonthId = myStats?.lastMonth?.monthId;
            if (!lastMonthId) return;

            const { value } = await Preferences.get({ key: 'last_viewed_recap_month' });
            if (value !== lastMonthId) {
                setShowRecap(true);
            }
        };

        if (myStats?.lastMonth) {
            checkRecapTrigger();
        }
    }, [myStats?.lastMonth]);

    const handleCloseRecap = async () => {
        const lastMonthId = myStats?.lastMonth?.monthId;
        if (lastMonthId) {
            await Preferences.set({
                key: 'last_viewed_recap_month',
                value: lastMonthId
            });
        }
        setShowRecap(false);
    };

    // ... (keep existing effects)

    const handleSync = async (isSilent = false) => {
        setSyncing(true);
        if (!isSilent) console.log('[COMMUNITY-SYNC] 🚀 handleSync starting...');
        try {
            let pk = myPubkey;
            if (!pk || pk === 'ERROR_LOADING_IDENTITY') {
                pk = await getPublicKeyHex().catch(() => null);
                if (pk) setMyPubkey(pk);
            }

            if (pk && pk !== 'ERROR_LOADING_IDENTITY') {
                // Fetch pending incoming requests
                const inboundReqs = await getPendingFriendRequests(pk);
                updateInboundRequests(inboundReqs || []);

                // Fetch friendship states (accepted & outbound pending)
                const currentFriends = friendsRef.current || friends || [];
                const {
                    acceptedPubkeys: newAccepted = [],
                    pendingOutbound: newOutbound = [],
                    authoritativeFriends = [],
                    newlyAcceptedProfiles = []
                } = await syncFriendships(pk, currentFriends, { silent: isSilent });

                setAcceptedPubkeys(newAccepted);
                setPendingOutbound(newOutbound);

                // NON-DESTRUCTIVE RECONCILIATION:
                // Server relationships merge into local roster; never wipe local friends on empty response
                const friendMap = new Map();
                (currentFriends || []).forEach(f => {
                    if (f && f.pubkey) {
                        const pkClean = f.pubkey.trim().toLowerCase();
                        friendMap.set(pkClean, { ...f, status: f.status || 'accepted' });
                    }
                });
                (authoritativeFriends || []).forEach(af => {
                    if (af && af.pubkey) {
                        const pkClean = af.pubkey.trim().toLowerCase();
                        const existing = friendMap.get(pkClean) || {};
                        const hasCustomLocalName = existing.name && existing.name !== 'Lifter' && existing.name !== 'Anonymous Lifter' && !existing.name.endsWith('...');
                        const isAfGeneric = !af.name || af.name === 'Lifter' || af.name === 'Anonymous Lifter' || af.name.endsWith('...');
                        const preservedName = (hasCustomLocalName && (existing.customNickname || isAfGeneric))
                            ? existing.name
                            : (af.name || existing.name);
                        friendMap.set(pkClean, { ...existing, ...af, name: preservedName, status: 'accepted' });
                    }
                });
                const nextFriends = Array.from(friendMap.values());

                const currentPks = (currentFriends || []).map(f => (f?.pubkey || '').toLowerCase()).sort().join(',');
                const nextPks = nextFriends.map(f => (f?.pubkey || '').toLowerCase()).sort().join(',');
                const friendsChanged = currentPks !== nextPks;

                if (friendsChanged) {
                    console.log(`
================================================================================
🏆🏆🏆 [FRIENDS-ROSTER-RECONCILED] 🏆🏆🏆
================================================================================
PREVIOUS COUNT: ${currentFriends.length}
UPDATED COUNT:  ${nextFriends.length}
ACTIVE FRIENDS:
${nextFriends.map((f, i) => `  [${i + 1}] ${f.name || 'Lifter'} (${(f.pubkey || '').slice(0, 16)}...) [${f.status}]`).join('\n')}
TIMESTAMP:      ${new Date().toISOString()}
================================================================================`);
                    setFriends(nextFriends);
                    await dbService.saveSetting('friends', nextFriends).catch(e => console.error(e));
                }

                // FIX STALE CLOSURE: Always sync stats for the authoritative roster (nextFriends), NOT the stale `friends` prop
                const activeFriends = nextFriends;
                if (activeFriends && activeFriends.length > 0) {
                    const pubkeys = activeFriends.map(f => f.pubkey).filter(Boolean);
                    const stats = await syncFriends(pubkeys, activeFriends, friendsStatsRef.current || friendsStats);
                    setFriendsStats(stats);
                }
            } else if (!isSilent) {
                console.warn('[COMMUNITY-SYNC] ⚠️ Identity not available or error:', pk);
            }
        } catch (e) {
            console.error('[SYNC-DIAG] 💥 Sync CRASHED:', e);
        }
        setSyncing(false);
    };

    // Auto-sync friendships and stats when myPubkey resolves on mount, focus, and gentle 5s poll while viewing
    useEffect(() => {
        if (hasSocialConsent === true && myPubkey && myPubkey !== 'ERROR_LOADING_IDENTITY') {
            console.log('[COMMUNITY] 🔄 Active for pubkey:', myPubkey.slice(0, 8));
            handleSync(false);

            // Realtime push notification inside Community tab!
            const unsubRealtime = subscribeFriendRequests(myPubkey, (payload) => {
                console.log('[COMMUNITY-REALTIME] 🔔 Instant friend request event received! Syncing immediately...', payload);
                handleSync(false);
            });

            // 5s quiet poll interval while viewing Community tab
            const pollInterval = setInterval(() => {
                handleSync(true);
            }, 5000);

            const onFocus = () => {
                handleSync(false);
            };
            window.addEventListener('focus', onFocus);

            return () => {
                clearInterval(pollInterval);
                unsubRealtime();
                window.removeEventListener('focus', onFocus);
            };
        }
    }, [myPubkey, hasSocialConsent]);

    // Load recommended profiles for the discovery feed
    useEffect(() => {
        if (!hasSocialConsent) return;
        let active = true;
        const loadRecommended = async () => {
            setLoadingRecommended(true);
            try {
                const recs = await getRecommendedProfiles(myPubkey, myStats, acceptedPubkeys);
                if (active) setRecommendedProfiles(recs || []);
            } catch (e) {
                console.warn('[COMMUNITY] Error loading recommended profiles:', e);
            } finally {
                if (active) setLoadingRecommended(false);
            }
        };
        loadRecommended();
        return () => { active = false; };
    }, [hasSocialConsent, myPubkey, acceptedPubkeys.length, myStats?.leagueTier]);

    const handleSearchFriends = async (term = newFriendKey) => {
        const query = term.trim();
        if (!query) {
            setSearchResults([]);
            setHasSearched(false);
            return;
        }

        setIsSearching(true);
        setHasSearched(true);
        try {
            const results = await searchProfiles(query, myPubkey, myStats);
            setSearchResults(results);
            setSearchLeagueFilter('all');
        } catch (e) {
            console.error('[FRIENDS-SEARCH] Error searching profiles:', e);
            setSearchResults([]);
        } finally {
            setIsSearching(false);
        }
    };

    const handleAddFriendProfile = async (candidate) => {
        const { pubkey, name } = candidate;
        if (!pubkey) return;
        const pkLower = pubkey.trim().toLowerCase();
        const myPkLower = (myPubkey || '').trim().toLowerCase();

        if (pkLower === myPkLower) {
            showToast('Cannot add yourself as a friend!');
            return;
        }

        const isAlreadyFriend = acceptedPubkeys.some(k => (k || '').trim().toLowerCase() === pkLower) ||
            friends.some(f => (f?.pubkey || '').trim().toLowerCase() === pkLower && (!f.status || f.status === 'accepted'));

        if (isAlreadyFriend) {
            showToast('Already in your friend roster!');
            return;
        }

        if (pendingOutbound.some(k => (k || '').trim().toLowerCase() === pkLower)) {
            showToast('Friend request already pending!');
            return;
        }

        // OPTIMISTIC UPDATE: Change button to 'Pending' immediately on click
        setPendingOutbound(prev => [...new Set([...prev, pkLower])]);
        showToast(`Sending friend request to ${name || 'Lifter'}...`);
        console.log(`
================================================================================
☣️☣️☣️ [USER-ACTION: SEND-FRIEND-REQUEST] ☣️☣️☣️
================================================================================
TARGET:        ${name || 'Lifter'} (${pubkey})
SENDER:        ${myPubkey} (${myStats?.name || 'Anonymous Lifter'})
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);

        try {
            const res = await sendFriendRequest(pubkey, myStats?.name || 'Anonymous Lifter');
            if (res.success) {
                if (res.status === 'accepted') {
                    const newFriend = { pubkey, name: name || 'Lifter', joinedAt: Date.now(), status: 'accepted' };
                    const updatedFriends = [...friends.filter(f => (f?.pubkey || '').trim().toLowerCase() !== pkLower), newFriend];
                    setFriends(updatedFriends);
                    dbService.saveSetting('friends', updatedFriends).catch(e => console.error(e));
                    setAcceptedPubkeys(prev => [...new Set([...prev, pkLower])]);
                    setPendingOutbound(prev => prev.filter(k => k !== pkLower));
                    showToast(`🤝 You and ${name || 'Lifter'} are now mutual friends!`);
                } else {
                    showToast(`🤝 Friend request sent to ${name || 'Lifter'}!`);
                }
                handleSync();
            } else {
                setPendingOutbound(prev => prev.filter(k => k !== pkLower));
                showToast(res.error || 'Failed to send request');
            }
        } catch (err) {
            setPendingOutbound(prev => prev.filter(k => k !== pkLower));
            showToast('Error sending friend request');
        }
    };

    const handleAddFriend = async () => {
        const key = newFriendKey.trim();
        if (!key) return;

        if (isValidPubkey(key)) {
            const pkLower = key.toLowerCase();
            const myPkLower = (myPubkey || '').trim().toLowerCase();

            if (pkLower === myPkLower) {
                showToast('Cannot add yourself as a friend!');
                return;
            }

            const isAlreadyFriend = acceptedPubkeys.some(k => (k || '').trim().toLowerCase() === pkLower) ||
                friends.some(f => (f?.pubkey || '').trim().toLowerCase() === pkLower && (!f.status || f.status === 'accepted'));

            if (isAlreadyFriend) {
                showToast('Friend already in roster!');
                return;
            }

            if (pendingOutbound.some(k => (k || '').trim().toLowerCase() === pkLower)) {
                showToast('Friend request already pending!');
                return;
            }

            // OPTIMISTIC UPDATE: Change button to 'Pending' immediately
            setPendingOutbound(prev => [...new Set([...prev, pkLower])]);
            showToast('Sending friend request...');
            console.log(`
================================================================================
☣️☣️☣️ [USER-ACTION: SEND-FRIEND-REQUEST-BY-KEY] ☣️☣️☣️
================================================================================
TARGET PUBKEY: ${key}
SENDER:        ${myPubkey} (${myStats?.name || 'Anonymous Lifter'})
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);

            try {
                const res = await sendFriendRequest(key, myStats?.name || 'Anonymous Lifter');
                if (res.success) {
                    if (res.status === 'accepted') {
                        const newFriend = { pubkey: key, name: key.slice(0, 8) + '...', joinedAt: Date.now(), status: 'accepted' };
                        const updatedFriends = [...friends.filter(f => (f?.pubkey || '').trim().toLowerCase() !== pkLower), newFriend];
                        setFriends(updatedFriends);
                        dbService.saveSetting('friends', updatedFriends).catch(e => console.error(e));
                        setAcceptedPubkeys(prev => [...new Set([...prev, pkLower])]);
                        setPendingOutbound(prev => prev.filter(k => k !== pkLower));
                        showToast('🤝 You are now mutual friends!');
                    } else {
                        showToast('🤝 Friend request sent!');
                    }
                    setNewFriendKey('');
                    setSearchResults([]);
                    setHasSearched(false);
                    handleSync();
                } else {
                    setPendingOutbound(prev => prev.filter(k => k !== pkLower));
                    showToast(res.error || 'Failed to send request');
                }
            } catch (err) {
                setPendingOutbound(prev => prev.filter(k => k !== pkLower));
                showToast('Failed to send request');
            }
        } else {
            // Search by name
            await handleSearchFriends(key);
        }
    };

    const handleAcceptRequest = async (req) => {
        const targetPubkey = req.pubkey || req.sender_pubkey;
        if (!targetPubkey) return;
        const pkLower = targetPubkey.trim().toLowerCase();
        console.log(`
================================================================================
❇️❇️❇️ [USER-ACTION: ACCEPT-FRIEND-REQUEST] ❇️❇️❇️
================================================================================
REQUEST ID:    ${req.requestId}
FROM:          ${req.name || 'Lifter'} (${targetPubkey})
TIMESTAMP:     ${new Date().toISOString()}
================================================================================`);

        const res = await respondFriendRequest(req.requestId, true);
        if (res.success) {
            showToast('🤝 Friend request accepted!');

            // Add to local friends array so they appear everywhere immediately
            const updatedFriends = [
                ...friends.filter(f => (f?.pubkey || '').trim().toLowerCase() !== pkLower),
                { pubkey: targetPubkey, name: req.name || 'Lifter', joinedAt: Date.now(), status: 'accepted' }
            ];
            setFriends(updatedFriends);
            dbService.saveSetting('friends', updatedFriends).catch(e => console.error(e));

            setAcceptedPubkeys(prev => [...new Set([...prev, pkLower])]);
            const nextInbound = pendingInbound.filter(r => r.requestId !== req.requestId);
            updateInboundRequests(nextInbound);

            if (req.stats && Object.keys(req.stats).length > 0) {
                setFriendsStats(prev => ({ ...prev, [targetPubkey]: { ...req.stats, name: req.name } }));
            }
            syncFriends([targetPubkey], updatedFriends, friendsStatsRef.current || friendsStats).then(fresh => {
                if (fresh?.[targetPubkey]) {
                    setFriendsStats(prev => ({ ...prev, [targetPubkey]: fresh[targetPubkey] }));
                }
            }).catch(() => {});
            handleSync();
        } else {
            showToast('Failed to accept request');
        }
    };

    const handleDeclineRequest = async (req) => {
        const res = await respondFriendRequest(req.requestId, false);
        if (res.success) {
            showToast('Friend request declined.');
            const nextInbound = pendingInbound.filter(r => r.requestId !== req.requestId);
            updateInboundRequests(nextInbound);
            handleSync();
        } else {
            showToast('Failed to decline request');
        }
    };

    const handleRemoveFriend = async (pubkey) => {
        const friendObj = friends.find(f => (f?.pubkey || '').toLowerCase() === (pubkey || '').toLowerCase());
        const name = friendObj?.name || 'this friend';

        setModalConfig({
            title: "REMOVE FRIEND",
            description: `Remove ${name} from your friend roster? Both users will stop sharing rivalries and stats.`,
            type: "danger",
            confirmText: "REMOVE FRIEND",
            cancelText: "KEEP",
            onConfirm: async () => {
                setModalConfig(null);
                const pkLower = (pubkey || '').trim().toLowerCase();
                const updatedFriends = friends.filter(f => (f?.pubkey || '').trim().toLowerCase() !== pkLower);
                setFriends(updatedFriends);
                dbService.saveSetting('friends', updatedFriends).catch(e => console.error('[FRIENDS] Failed to persist remove:', e));
                setAcceptedPubkeys(prev => prev.filter(k => (k || '').trim().toLowerCase() !== pkLower));
                const newStats = { ...friendsStats };
                delete newStats[pubkey];
                setFriendsStats(newStats);
                showToast(`Removed ${name} from friends.`);
                if (myPubkey) {
                    await removeFriendship(myPubkey, pubkey).catch(e => console.warn('[FRIENDS] Cloud unfriend error:', e));
                    handleSync();
                }
            }
        });
    };

    const handleLoadTierLifters = async (targetTier = discoveryTier, forceOpen = false) => {
        if (showTierLifters && targetTier === discoveryTier && !forceOpen) {
            setShowTierLifters(false);
            return;
        }
        setShowTierLifters(true);
        setDiscoveryTier(targetTier);
        setLoadingTierLifters(true);
        try {
            const lifters = await getTierLifters(targetTier, myPubkey, 50, myStats);
            setTierLifters(lifters || []);
        } catch (e) {
            console.error('[TIER-LIFTERS] Error loading tier lifters:', e);
        } finally {
            setLoadingTierLifters(false);
        }
    };

    const copyToClipboard = () => {
        navigator.clipboard.writeText(myPubkey);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const agentCommunityRef = React.useRef(null);
    agentCommunityRef.current = {
        activeTab,
        showEvolution,
        showAchievements,
        showRecap,
        showTierLifters,
        tierLiftersCount: (tierLifters || []).length,
        tierLifters,
        recommendedProfiles,
        setRecommendedProfiles,
        discoveryTier,
        myPubkey,
        displayStats,
        modalConfig,
        setActiveTab,
        setShowEvolution,
        setShowAchievements,
        setShowRecap,
        handleLoadTierLifters,
        handleAddFriendProfile,
        handleAcceptRequest,
        handleDeclineRequest,
        handleRemoveFriend,
        confirmCommunityModal: () => {
            if (modalConfig?.onConfirm) modalConfig.onConfirm();
        }
    };
    useEffect(() => {
        if (!import.meta.env.DEV) return;
        window.__AGENT_COMMUNITY__ = {
            getState: () => agentCommunityRef.current
        };
        return () => {
            delete window.__AGENT_COMMUNITY__;
        };
    }, []);

    if (!hasSocialConsent) {
        return (
            <div className="min-h-[100dvh] w-full bg-black text-slate-100 flex flex-col items-center justify-center p-6 animate-fade-in relative overflow-hidden">
                <div className="w-full max-w-md relative z-10">
                    <div className="w-20 h-20 bg-blue-500/10 text-blue-400 rounded-full flex items-center justify-center mx-auto mb-6 shadow-[0_0_30px_rgba(59,130,246,0.2)]">
                        <Icons.Users size={40} />
                    </div>
                    <h3 className="text-3xl font-black text-white text-center uppercase tracking-tighter mb-4">Enter The Arena</h3>
                    <div className="bg-slate-950 border border-slate-800 p-6 rounded-2xl text-slate-300 text-sm leading-relaxed mb-8 shadow-xl">
                        <p className="mb-4">
                            The Social tab allows you to connect with friends via our secure cloud network to compete in challenges, defeat raid bosses, and climb leaderboards. We do not store your set-by-set workout logs or personal notes on our servers. All cloud operations are safeguarded by database Row-Level Security.
                        </p>
                        <p className="font-bold text-white mb-2">Data Sharing Summary:</p>
                        <ul className="list-disc pl-5 space-y-2 text-slate-400">
                            <li>Your public ID goes to the organizer for manual approval. After approval, members see your public ID, level, score and rank. Friend requests show your name.</li>
                            <li>Friends see your name, avatar, physique, lift estimates and relative strength. Together these can reveal approximate bodyweight.</li>
                            <li>Gym visibility makes your name searchable. Visible members of the same gym can see your gym affiliation.</li>
                            <li>Approved members can see shared routes, efforts and exercise submissions.</li>
                            <li>You can withdraw consent or permanently erase your cloud profile at any time in Settings.</li>
                        </ul>
                    </div>
                    <button
                        onClick={onGrantConsent}
                        className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest text-sm rounded-xl transition-all shadow-lg shadow-blue-900/20 active:scale-[0.99] flex items-center justify-center gap-2 mb-3"
                    >
                        I Agree, Connect Me
                    </button>
                    <p className="text-center text-[10px] text-slate-600 font-bold uppercase tracking-widest">You must agree to access Community features</p>
                </div>
            </div>
        );
    }

    return (
        <div className="space-y-6 animate-fade-in relative z-10 pb-20">
            {toastMessage && (
                <div className="fixed top-5 left-1/2 -translate-x-1/2 z-50 bg-slate-900/95 border border-blue-500/60 text-white text-xs font-bold px-4 py-2.5 rounded-xl shadow-2xl shadow-blue-950/80 animate-fade-in flex items-center gap-2 backdrop-blur-md">
                    <span className="text-blue-400">ℹ️</span>
                    <span>{toastMessage}</span>
                </div>
            )}
            {showRecap && <MonthlyRecap myStats={myStats} friendsStats={friendsStats} onClose={handleCloseRecap} />}

            {/* Header & XP Bar Section */}
            <div className="space-y-4 pt-2">
                <div className="flex items-center justify-between border-b border-white/5 pb-4">
                    <div>
                        <div className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-1">Titan Protocol</div>
                        <h1 className="text-3xl font-black tracking-tighter text-white">
                            Community
                        </h1>
                    </div>
                </div>

                {/* XP Bar & Rank */}
                <div className="bg-black/40 border border-white/10 rounded-xl p-4 relative overflow-hidden">
                    <div className="flex justify-between items-end mb-2 relative z-10">
                        <div className="flex items-center gap-4">
                            <div className={`relative w-16 h-16 rounded-xl border-2 flex items-center justify-center overflow-hidden bg-slate-900 shadow-xl ${displayStats.prestigeBorder || 'border-slate-800'}`}>
                                {sanitizeLogoId(displayStats.logoId) ? (
                                    <img src={publicUrl(`ranks/${sanitizeLogoId(displayStats.logoId)}.webp`)} className="w-full h-full object-contain p-1 drop-shadow-lg" alt={displayStats.species} />
                                ) : (
                                    <div className="text-3xl filter drop-shadow-lg">{displayStats.speciesIcon || '🦠'}</div>
                                )}
                            </div>
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <div className="text-[10px] font-bold uppercase tracking-widest text-blue-400 flex items-center gap-1">
                                        Level {displayStats.level || 1} <span className="text-slate-600">•</span> {displayStats.prestigeName || 'Bronze'}
                                    </div>
                                </div>
                                <div className="text-xl font-black text-white leading-none">
                                    {displayStats.fullTitle || 'Dormant Virus'}
                                </div>
                            </div>
                        </div>
                        <div className="text-right">
                            <div className="text-xs font-bold text-blue-400">
                                {displayStats.currentLevelXP?.toLocaleString() || 0} / {displayStats.nextLevelXP?.toLocaleString() || 1000} XP
                            </div>
                        </div>
                    </div>

                    <div className="h-2 bg-white/10 rounded-full overflow-hidden relative z-10 mb-2">
                        <div
                            className="h-full bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500 transition-all duration-1000 ease-out"
                            style={{ width: `${displayStats.levelProgress || 0}%` }}
                        ></div>
                    </div>

                    <div className="text-[10px] text-slate-500 flex justify-between relative z-10 mb-2">
                        <span>Total XP: {displayStats.xp?.toLocaleString() || 0}</span>
                        <span>{Math.round(displayStats.levelProgress || 0)}% to Evolve</span>
                    </div>

                    {/* Expandable Accordion Toggle */}
                    <button
                        onClick={() => setShowEvolution(!showEvolution)}
                        className="w-full py-2 bg-slate-800/50 hover:bg-slate-800 rounded-lg border border-white/5 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-colors relative z-10"
                    >
                        <Icons.Trophy size={14} />
                        {showEvolution ? 'Hide Prestige Gallery' : 'View Prestige Gallery'}
                        <div className={`transition-transform duration-300 ${showEvolution ? 'rotate-180' : ''}`}>
                            <Icons.Expand size={14} />
                        </div>
                    </button>

                    {/* Inline Accordion Content */}
                    {showEvolution && (
                        <div className="relative z-10">
                            <EvolutionTree myStats={displayStats} />
                        </div>
                    )}

                    {/* Achievement Skill Tree Toggle */}
                    <button
                        onClick={() => setShowAchievements(!showAchievements)}
                        className="w-full py-2 mt-2 bg-slate-800/50 hover:bg-slate-800 rounded-lg border border-white/5 flex items-center justify-center gap-2 text-xs font-bold uppercase tracking-widest text-slate-400 hover:text-white transition-colors relative z-10"
                    >
                        <Icons.Trophy size={14} className="text-amber-400" />
                        {showAchievements ? 'Hide Achievement Tree' : 'View Achievement Tree'}
                        <div className={`transition-transform duration-300 ${showAchievements ? 'rotate-180' : ''}`}>
                            <Icons.Expand size={14} />
                        </div>
                    </button>

                    {/* Achievement Skill Tree Content */}
                    {showAchievements && (
                        <div className="relative z-10">
                            <AchievementTree logs={logs || []} stats={myStats} />
                        </div>
                    )}

                    {/* Ambient Background Glow based on Realm? */}
                    <div className="absolute top-0 right-0 w-32 h-32 bg-blue-500/10 blur-3xl rounded-full -mr-16 -mt-16 pointer-events-none"></div>
                </div>
            </div>

            {/* High-Visibility Priority Banners: Incoming Friend Requests & Jury Duty Summons */}
            {pendingInbound.length > 0 && activeTab !== 'friends' && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-rose-950/70 via-blue-950/70 to-slate-900 border border-rose-500/40 shadow-lg flex items-center justify-between gap-3 animate-fade-in">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-lg shrink-0">
                            📬
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs font-black text-white uppercase tracking-wide flex items-center gap-2">
                                <span>{pendingInbound.length} Open Friend Request{pendingInbound.length === 1 ? '' : 's'}</span>
                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-rose-500 text-white font-black uppercase">Action Needed</span>
                            </div>
                            <div className="text-[11px] text-slate-300 truncate">
                                {pendingInbound.map(r => r.name || 'Anonymous Lifter').join(', ')} wants to connect
                            </div>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {onOpenFriendRequestModal && (
                            <button
                                onClick={onOpenFriendRequestModal}
                                className="px-3 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-black text-xs uppercase tracking-wider transition-colors shadow-md cursor-pointer"
                            >
                                Review
                            </button>
                        )}
                        <button
                            onClick={() => setActiveTab('friends')}
                            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 text-slate-200 font-bold text-xs transition-colors cursor-pointer"
                        >
                            Open Roster
                        </button>
                    </div>
                </div>
            )}

            {pendingJuryCount > 0 && activeTab !== 'jury' && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-amber-950/60 via-indigo-950/50 to-slate-900 border border-amber-500/35 shadow-lg flex items-center justify-between gap-3 animate-fade-in">
                    <div className="flex items-center gap-3 min-w-0">
                        <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-lg shrink-0">
                            ⚖️
                        </div>
                        <div className="min-w-0">
                            <div className="text-xs font-black text-white uppercase tracking-wide flex items-center gap-2 flex-wrap">
                                <span>Jury Duty Summons</span>
                                <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 font-black">+50–75 XP / Vote</span>
                            </div>
                            <div className="text-[11px] text-slate-300">
                                {pendingJuryCount} new community exercise{pendingJuryCount === 1 ? ' is' : 's are'} waiting for peer review & calibration!
                            </div>
                        </div>
                    </div>
                    <button
                        onClick={() => setActiveTab('jury')}
                        className="px-3.5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-black text-xs uppercase tracking-wider shrink-0 transition-colors shadow-md cursor-pointer"
                    >
                        Vote ({pendingJuryCount}) →
                    </button>
                </div>
            )}

            {/* Collapsible Category Dropdowns */}
            <div className="space-y-3">
                {/* 1. Active Rivalry & Rankings */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden transition-all shadow-lg shadow-black/20">
                    <button
                        onClick={() => setActiveTab(activeTab === 'rivalry' ? null : 'rivalry')}
                        className={`w-full p-4 flex items-center justify-between transition-colors ${activeTab === 'rivalry' ? 'bg-white/5 border-b border-white/5' : 'hover:bg-white/5'}`}
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-xl">⚔️</span>
                            <div className="text-left">
                                <div className="font-bold text-white tracking-wide text-sm flex items-center gap-2">
                                    <span>Active Rivalry & Rankings</span>
                                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500/20 text-blue-300 border border-blue-500/30 uppercase tracking-widest font-black">PVP</span>
                                </div>
                                <div className="text-[10px] text-slate-400">Direct Rival, Pack Leader, Power Score, Global Rankings</div>
                            </div>
                        </div>
                        <div className={`transition-transform duration-300 text-slate-400 ${activeTab === 'rivalry' ? 'rotate-180' : ''}`}>
                            <Icons.ChevronDown size={18} />
                        </div>
                    </button>
                    {activeTab === 'rivalry' && (
                        <div className="p-4 animate-fade-in">
                            <RivalCard
                                myStats={myStats}
                                friends={friends}
                                setFriends={setFriends}
                                friendsStats={friendsStats}
                                setFriendsStats={setFriendsStats}
                                allowMinimize={false}
                                acceptedPubkeys={acceptedPubkeys}
                                setAcceptedPubkeys={setAcceptedPubkeys}
                                pendingOutbound={pendingOutbound}
                                setPendingOutbound={setPendingOutbound}
                                onVisitGym={handleVisitFriendGym}
                            />
                        </div>
                    )}
                </div>

                {/* 2. Games & Raids (Raid Boss on Top) */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden transition-all shadow-lg shadow-black/20">
                    <button
                        onClick={() => setActiveTab(activeTab === 'games' ? null : 'games')}
                        className={`w-full p-4 flex items-center justify-between transition-colors ${activeTab === 'games' ? 'bg-white/5 border-b border-white/5' : 'hover:bg-white/5'}`}
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-xl">🎮</span>
                            <div className="text-left">
                                <div className="font-bold text-white tracking-wide text-sm flex items-center gap-2">
                                    <span>Games & Raids</span>
                                    <span className="text-[9px] px-2 py-0.5 rounded-full bg-red-500/20 text-red-300 border border-red-500/30 uppercase tracking-widest font-black">Raid</span>
                                </div>
                                <div className="text-[10px] text-slate-400">Raid Boss, Undefeated, Class Mastery, PvP</div>
                            </div>
                        </div>
                        <div className={`transition-transform duration-300 text-slate-400 ${activeTab === 'games' ? 'rotate-180' : ''}`}>
                            <Icons.ChevronDown size={18} />
                        </div>
                    </button>
                    {activeTab === 'games' && (
                        <div className="p-4 space-y-8 animate-fade-in">
                            {/* Game 1: Raid Boss (MOVED TO TOP) */}
                            <RaidBoss myStats={myStats} friendsStats={friendsStats} friends={friends} onAddLog={onAddLog} />

                            {/* Game 2: The Undefeated */}
                            <UndefeatedList myStats={myStats} friendsStats={friendsStats} />

                            {/* Game 3: Class Mastery */}
                            <ClassMasteryGame myStats={myStats} friendsStats={friendsStats} friends={friends} />
                        </div>
                    )}
                </div>

                {/* 3. Leaderboards (friends) */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden transition-all shadow-lg shadow-black/20">
                    <button
                        onClick={() => setActiveTab(activeTab === 'leaderboards' ? null : 'leaderboards')}
                        className={`w-full p-4 flex items-center justify-between transition-colors ${activeTab === 'leaderboards' ? 'bg-white/5 border-b border-white/5' : 'hover:bg-white/5'}`}
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-xl">🏆</span>
                            <div className="text-left">
                                <div className="font-bold text-white tracking-wide text-sm">Leaderboards (friends)</div>
                                <div className="text-[10px] text-slate-400">The Equalizer, Volume Engine, Road Warrior, Wall of Shame</div>
                            </div>
                        </div>
                        <div className={`transition-transform duration-300 text-slate-400 ${activeTab === 'leaderboards' ? 'rotate-180' : ''}`}>
                            <Icons.ChevronDown size={18} />
                        </div>
                    </button>
                    {activeTab === 'leaderboards' && (
                        <div className="p-4 animate-fade-in">
                            <Leaderboards myStats={myStats} friendsStats={friendsStats} />
                        </div>
                    )}
                </div>

                {/* 3. Friends & Identity */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden transition-all shadow-lg shadow-black/20">
                    <button
                        onClick={() => setActiveTab(activeTab === 'friends' ? null : 'friends')}
                        className={`w-full p-4 flex items-center justify-between transition-colors ${activeTab === 'friends' ? 'bg-white/5 border-b border-white/5' : 'hover:bg-white/5'}`}
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-xl">👥</span>
                            <div className="text-left">
                                <div className="font-bold text-white tracking-wide text-sm flex items-center gap-2">
                                    <span>Friends & Identity</span>
                                    <span className="text-[10px] text-blue-400 font-mono">({friends.length})</span>
                                    {pendingInbound.length > 0 && (
                                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-blue-500 text-white uppercase tracking-widest font-black animate-pulse">
                                            📬 {pendingInbound.length} New
                                        </span>
                                    )}
                                </div>
                                <div className="text-[10px] text-slate-400">My Profile ID, Friend Roster & Discovery</div>
                            </div>
                        </div>
                        <div className={`transition-transform duration-300 text-slate-400 ${activeTab === 'friends' ? 'rotate-180' : ''}`}>
                            <Icons.ChevronDown size={18} />
                        </div>
                    </button>
                    {activeTab === 'friends' && (
                        <div className="p-4 space-y-6 animate-fade-in">
                            {/* 1. Inbound Pending Requests Box */}
                            {pendingInbound.length > 0 && (
                                <div className="bg-gradient-to-r from-blue-950/80 via-slate-900 to-indigo-950/80 border border-blue-500/40 rounded-2xl p-4 shadow-xl shadow-blue-950/40">
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-2">
                                            <span className="text-base animate-bounce">📬</span>
                                            <span className="text-xs font-black uppercase tracking-wider text-blue-300">
                                                Incoming Friend Requests ({pendingInbound.length})
                                            </span>
                                        </div>
                                        <span className="text-[10px] text-slate-400 font-medium">Both users share stats & rivalries</span>
                                    </div>
                                    <div className="space-y-2">
                                        {pendingInbound.map(req => (
                                            <div key={req.requestId} className="flex items-center justify-between p-3 bg-black/50 border border-white/10 rounded-xl">
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="w-10 h-10 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center text-lg shrink-0">
                                                        {req.stats?.speciesIcon || '🏋️'}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-sm text-white truncate">{req.name}</div>
                                                        <div className="text-[10px] text-slate-400 flex items-center gap-2">
                                                            <span>{req.stats?.classStats?.name || 'Lifter'}</span>
                                                            <span>•</span>
                                                            <span>Lvl {req.stats?.level || 1}</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button
                                                        onClick={() => handleAcceptRequest(req)}
                                                        className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-lg text-xs font-black tracking-wide flex items-center gap-1 shadow-md shadow-emerald-950 transition-all active:scale-95"
                                                    >
                                                        <Icons.Check size={14} /> Accept
                                                    </button>
                                                    <button
                                                        onClick={() => handleDeclineRequest(req)}
                                                        className="px-2.5 py-1.5 bg-white/5 hover:bg-red-500/20 text-slate-400 hover:text-red-300 border border-white/10 rounded-lg text-xs font-bold transition-all"
                                                        title="Decline"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* 2. Identity Card */}
                            <div className="bg-gradient-to-br from-blue-950/60 via-slate-900 to-purple-950/40 border border-blue-500/30 rounded-2xl p-5 relative overflow-hidden shadow-xl shadow-black/40">
                                <div className="flex items-center justify-between mb-3">
                                    <div>
                                        <div className="text-[10px] font-black uppercase tracking-widest text-blue-400 mb-0.5">My Profile Identity</div>
                                        <div className="text-xl font-black text-white tracking-tight flex items-center gap-2">
                                            <span>{myStats.name || 'Anonymous Lifter'}</span>
                                            {myStats.classStats?.name && (
                                                <span className="text-xs px-2 py-0.5 rounded-full bg-blue-500/20 border border-blue-400/30 text-blue-300 font-medium">
                                                    {myStats.classStats.name}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block">Level</span>
                                        <span className="text-lg font-mono font-black text-yellow-400">{myStats.level || myStats.levelInfo?.level || 1}</span>
                                    </div>
                                </div>

                                {/* ID row with copy button */}
                                <div className="flex items-center gap-2 bg-black/40 rounded-xl p-1.5 pl-3 border border-white/5">
                                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider shrink-0">ID:</span>
                                    <code className="flex-1 text-[10px] font-mono truncate text-slate-400">
                                        {myPubkey === 'ERROR_LOADING_IDENTITY' ? (
                                            <div className="flex items-center justify-between gap-2 text-red-400">
                                                <span>Identity Hang - Please Retry</span>
                                                <button
                                                    onClick={() => {
                                                        setMyPubkey('');
                                                        getPublicKeyHex().then(setMyPubkey).catch(() => setMyPubkey('ERROR_LOADING_IDENTITY'));
                                                    }}
                                                    className="bg-red-500/20 px-2 py-0.5 rounded text-[8px] uppercase font-black"
                                                >
                                                    Retry
                                                </button>
                                            </div>
                                        ) : (
                                            myPubkey || 'Generating Identity...'
                                        )}
                                    </code>
                                    <button
                                        onClick={copyToClipboard}
                                        title="Copy ID to Clipboard"
                                        className="p-2 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white rounded-lg transition-colors shrink-0"
                                    >
                                        {copied ? <Icons.Check className="text-green-400" size={14} /> : <Icons.Copy size={14} />}
                                    </button>
                                </div>

                                {/* Search & Add Friend Section */}
                                <div className="mt-4 pt-4 border-t border-white/10">
                                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center justify-between">
                                        <span>Find & Add Lifters</span>
                                        {isSearching && <span className="text-blue-400 animate-pulse text-[9px]">Searching cloud...</span>}
                                    </div>
                                    <form
                                        onSubmit={(e) => {
                                            e.preventDefault();
                                            handleAddFriend();
                                        }}
                                        className="flex gap-2"
                                    >
                                        <div className="relative flex-1 min-w-0">
                                            <input
                                                type="text"
                                                value={newFriendKey}
                                                onChange={(e) => {
                                                    setNewFriendKey(e.target.value);
                                                    if (!e.target.value.trim()) {
                                                        setSearchResults([]);
                                                        setHasSearched(false);
                                                    }
                                                }}
                                                placeholder="Paste a public ID or search visible names…"
                                                className="w-full bg-black/30 border border-white/10 rounded-xl px-4 py-2.5 text-sm text-white focus:outline-none focus:border-blue-500/60 transition-colors placeholder:text-slate-600"
                                            />
                                            {newFriendKey && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setNewFriendKey('');
                                                        setSearchResults([]);
                                                        setHasSearched(false);
                                                    }}
                                                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-300 text-xs"
                                                >
                                                    ✕
                                                </button>
                                            )}
                                        </div>
                                        <button
                                            type="submit"
                                            disabled={isSearching}
                                            className="shrink-0 px-5 py-2.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white rounded-xl text-xs font-black uppercase tracking-wider transition-all shadow-md shadow-blue-950 active:scale-95 disabled:opacity-50"
                                        >
                                            {isSearching ? 'Searching...' : 'Search / Add'}
                                        </button>
                                    </form>

                                    {/* Candidate Results */}
                                    {hasSearched && (
                                        <div className="mt-3 space-y-2 max-h-60 overflow-y-auto pr-1">
                                            {searchResults.length > 0 && (
                                                <div className="flex items-center gap-1.5 pb-1 text-[10px]">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSearchLeagueFilter('all')}
                                                        className={`px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer ${searchLeagueFilter === 'all'
                                                            ? 'bg-blue-600 text-white shadow-sm shadow-blue-900'
                                                            : 'bg-white/5 text-slate-400 hover:text-white'
                                                            }`}
                                                    >
                                                        All Divisions ({searchResults.length})
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setSearchLeagueFilter('my')}
                                                        className={`px-2 py-0.5 rounded-md font-bold transition-all cursor-pointer ${searchLeagueFilter === 'my'
                                                            ? 'bg-blue-600 text-white shadow-sm shadow-blue-900'
                                                            : 'bg-white/5 text-slate-400 hover:text-white'
                                                            }`}
                                                    >
                                                        {myLeagueTier} Only ({searchResults.filter(c => (c.stats?.leagueTier || c.tierName || 'Bronze').toLowerCase() === myLeagueTier.toLowerCase()).length})
                                                    </button>
                                                </div>
                                            )}

                                            {(() => {
                                                const displayedResults = searchLeagueFilter === 'my'
                                                    ? searchResults.filter(c => (c.stats?.leagueTier || c.tierName || 'Bronze').toLowerCase() === myLeagueTier.toLowerCase())
                                                    : searchResults;

                                                if (searchResults.length === 0) {
                                                    return (
                                                        <div className="text-center py-4 text-xs text-slate-500 bg-black/30 rounded-xl border border-white/5">
                                                            No lifters found matching "{newFriendKey}". Try a different name or full ID.
                                                        </div>
                                                    );
                                                }

                                                if (displayedResults.length === 0) {
                                                    return (
                                                        <div className="text-center py-4 text-xs text-slate-500 bg-black/30 rounded-xl border border-white/5">
                                                            No lifters found in {myLeagueTier} League matching "{newFriendKey}". Tap "All Divisions" above to see results in other leagues.
                                                        </div>
                                                    );
                                                }

                                                return displayedResults.map(candidate => {
                                                    const candPkLower = (candidate.pubkey || '').trim().toLowerCase();
                                                    const isFriend = acceptedPubkeys.some(k => (k || '').trim().toLowerCase() === candPkLower) ||
                                                        (friends || []).some(f => (f?.pubkey || '').trim().toLowerCase() === candPkLower && f.status === 'accepted');
                                                    const isPending = !isFriend && pendingOutbound.some(k => (k || '').trim().toLowerCase() === candPkLower);
                                                    const candLeague = candidate.stats?.leagueTier || candidate.tierName || 'Bronze';
                                                    const isMyLeague = candLeague.toLowerCase() === myLeagueTier.toLowerCase();

                                                    return (
                                                        <div
                                                            key={candidate.pubkey}
                                                            className="flex items-center justify-between p-3 bg-black/40 border border-white/10 rounded-xl hover:border-blue-500/30 transition-all"
                                                        >
                                                            <div className="flex items-center gap-3 min-w-0">
                                                                <div className="relative w-9 h-9 rounded-full bg-slate-800 border overflow-hidden flex items-center justify-center font-bold text-lg text-slate-400 shrink-0" style={{ borderColor: candidate.stats?.prestigeColor ? 'var(--tw-gradient-to)' : 'rgba(255,255,255,0.1)' }}>
                                                                    {sanitizeLogoId(candidate.stats?.logoId) ? (
                                                                        <img src={publicUrl(`ranks/${sanitizeLogoId(candidate.stats?.logoId)}.webp`)} className="w-full h-full object-contain p-0.5" alt="Rank" loading="lazy" />
                                                                    ) : (
                                                                        candidate.stats?.speciesIcon || candidate.name?.[0]?.toUpperCase() || '?'
                                                                    )}
                                                                </div>
                                                                <div className="min-w-0">
                                                                    <div className="font-bold text-sm text-white truncate flex items-center gap-1.5">
                                                                        <span className="truncate">{candidate.name}</span>
                                                                        <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold font-mono shrink-0 ${isMyLeague
                                                                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                                            : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                                                            }`}>
                                                                            {candLeague} League{isMyLeague ? ' (Your League)' : ''}
                                                                        </span>
                                                                    </div>
                                                                    <div className="text-[10px] text-slate-400 flex items-center gap-2">
                                                                        <span>{candidate.stats?.rankName || candidate.stats?.classStats?.name || 'Lifter'}</span>
                                                                        <span>•</span>
                                                                        <span>Lvl {candidate.stats?.levelInfo?.level || candidate.stats?.level || 1}</span>
                                                                    </div>
                                                                </div>
                                                            </div>
                                                            {isFriend ? (
                                                                <span className="text-[10px] font-bold text-green-400 bg-green-500/10 border border-green-500/20 px-2.5 py-1 rounded-lg shrink-0">
                                                                    ✓ Friend
                                                                </span>
                                                            ) : isPending ? (
                                                                <span className="text-[10px] font-bold text-slate-400 bg-slate-800 border border-white/10 px-2.5 py-1 rounded-lg shrink-0">
                                                                    Pending
                                                                </span>
                                                            ) : (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleAddFriendProfile(candidate)}
                                                                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all active:scale-95 shrink-0 flex items-center gap-1"
                                                                >
                                                                    <span>+</span> Add
                                                                </button>
                                                            )}
                                                        </div>
                                                    );
                                                });
                                            })()}
                                        </div>
                                    )}

                                    {/* Recommended Profiles (displayed when not actively searching) */}
                                    {!hasSearched && (
                                        <div className="mt-3 space-y-2">
                                            <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider text-slate-400 pb-1">
                                                <span className="flex items-center gap-1.5">
                                                    <span>⚡ Suggested Lifters</span>
                                                    <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-500/10 text-blue-300 border border-blue-500/20 font-mono">
                                                        {myLeagueTier} & Community
                                                    </span>
                                                </span>
                                                {loadingRecommended && <span className="text-blue-400 animate-pulse text-[9px]">Refreshing...</span>}
                                            </div>
                                            {recommendedProfiles.length === 0 ? (
                                                <div className="text-center py-3 text-xs text-slate-500 bg-black/20 rounded-xl border border-white/5">
                                                    Type a name or paste an ID above to connect with friends.
                                                </div>
                                            ) : (
                                                <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                                                    {recommendedProfiles.map(candidate => {
                                                        const candPkLower = (candidate.pubkey || '').trim().toLowerCase();
                                                        const isFriend = acceptedPubkeys.some(k => (k || '').trim().toLowerCase() === candPkLower) ||
                                                            (friends || []).some(f => (f?.pubkey || '').trim().toLowerCase() === candPkLower && f.status === 'accepted');
                                                        const isPending = !isFriend && pendingOutbound.some(k => (k || '').trim().toLowerCase() === candPkLower);
                                                        const displayName = isFriend ? candidate.name : 'Anonymous Lifter';
                                                        const candLeague = candidate.stats?.leagueTier || candidate.tierName || 'Bronze';
                                                        const isMyLeague = candLeague.toLowerCase() === myLeagueTier.toLowerCase();

                                                        return (
                                                            <div
                                                                key={candidate.pubkey}
                                                                className="flex items-center justify-between p-2.5 bg-black/40 border border-white/10 rounded-xl hover:border-blue-500/30 transition-all"
                                                            >
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className="relative w-8 h-8 rounded-full bg-slate-800 border overflow-hidden flex items-center justify-center font-bold text-base text-slate-400 shrink-0" style={{ borderColor: candidate.stats?.prestigeColor ? 'var(--tw-gradient-to)' : 'rgba(255,255,255,0.1)' }}>
                                                                        {sanitizeLogoId(candidate.stats?.logoId) ? (
                                                                            <img src={publicUrl(`ranks/${sanitizeLogoId(candidate.stats?.logoId)}.webp`)} className="w-full h-full object-contain p-0.5" alt="Rank" loading="lazy" />
                                                                        ) : (
                                                                            candidate.stats?.speciesIcon || (isFriend ? candidate.name?.[0]?.toUpperCase() : '🏋️') || '?'
                                                                        )}
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <div className="font-bold text-xs text-white truncate flex items-center gap-1.5">
                                                                            <span className="truncate">{displayName}</span>
                                                                            <span className={`text-[8px] px-1 py-0.2 rounded font-bold font-mono shrink-0 ${isMyLeague
                                                                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                                                : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                                                                }`}>
                                                                                {candLeague}
                                                                            </span>
                                                                        </div>
                                                                        <div className="text-[9px] text-slate-400 flex items-center gap-1.5">
                                                                            <span>{candidate.stats?.rankName || candidate.stats?.classStats?.name || 'Lifter'}</span>
                                                                            <span>•</span>
                                                                            <span>Lvl {candidate.stats?.levelInfo?.level || candidate.stats?.level || 1}</span>
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                {isFriend ? (
                                                                    <span className="text-[9px] font-bold text-green-400 bg-green-500/10 border border-green-500/20 px-2 py-0.5 rounded-lg shrink-0">
                                                                        ✓ Friend
                                                                    </span>
                                                                ) : isPending ? (
                                                                    <span className="text-[9px] font-bold text-slate-400 bg-slate-800 border border-white/10 px-2 py-0.5 rounded-lg shrink-0">
                                                                        Pending
                                                                    </span>
                                                                ) : (
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleAddFriendProfile(candidate)}
                                                                        className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded-lg text-xs font-bold transition-all active:scale-95 shrink-0 flex items-center gap-1"
                                                                    >
                                                                        <span>+</span> Add
                                                                    </button>
                                                                )}
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* 3. Global League Discovery Card */}
                            <div className="bg-slate-950/60 border border-white/10 rounded-2xl p-4">
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <span className="text-2xl shrink-0">🌐</span>
                                        <div className="min-w-0">
                                            <div className="text-xs font-black text-white uppercase tracking-wider truncate flex items-center gap-1.5">
                                                <span>Find Gym Buddies</span>
                                                <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 border border-blue-500/30">
                                                    {discoveryTier === 'all'
                                                        ? 'All Leagues'
                                                        : discoveryTier.toLowerCase() === myLeagueTier.toLowerCase()
                                                            ? `${discoveryTier} League (Your League)`
                                                            : `${discoveryTier} League`}
                                                </span>
                                            </div>
                                            <div className="text-[10px] text-slate-400 truncate">
                                                {discoveryTier.toLowerCase() === myLeagueTier.toLowerCase()
                                                    ? `Browse lifters competing in your ${myLeagueTier} division`
                                                    : `Browse lifters across ${discoveryTier === 'all' ? 'all divisions' : `${discoveryTier} League`}`}
                                            </div>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleLoadTierLifters(discoveryTier)}
                                        className="px-3 py-1.5 bg-blue-600/20 hover:bg-blue-600/40 text-blue-300 border border-blue-500/30 rounded-xl text-xs font-bold transition-all shrink-0 cursor-pointer"
                                    >
                                        {showTierLifters ? 'Hide' : 'Browse'}
                                    </button>
                                </div>

                                {showTierLifters && (
                                    <div className="mt-3 pt-3 border-t border-white/10 space-y-2.5 animate-fade-in">
                                        {/* League Filter Selector Pills */}
                                        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none text-[10px]">
                                            {(() => {
                                                const myTierObj = LEAGUE_TIERS.find(lt => lt.name.toLowerCase() === myLeagueTier.toLowerCase()) || LEAGUE_TIERS[0];
                                                const myTierId = myTierObj.id;

                                                return ['all', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'].map(t => {
                                                    const isSelected = discoveryTier.toLowerCase() === t.toLowerCase();
                                                    const isMine = t.toLowerCase() === myLeagueTier.toLowerCase();
                                                    const tObj = LEAGUE_TIERS.find(lt => lt.name.toLowerCase() === t.toLowerCase());
                                                    const isLocked = tObj ? tObj.id > myTierId : false;

                                                    const label = t === 'all'
                                                        ? 'All Leagues'
                                                        : isMine
                                                            ? `${t} (Your League)`
                                                            : isLocked
                                                                ? `🔒 ${t}`
                                                                : `${t} League`;
                                                    return (
                                                        <button
                                                            key={t}
                                                            type="button"
                                                            disabled={isLocked}
                                                            onClick={() => {
                                                                if (!isLocked) handleLoadTierLifters(t, true);
                                                            }}
                                                            className={`px-2.5 py-1 rounded-lg font-bold whitespace-nowrap transition-all ${isLocked
                                                                ? 'opacity-40 cursor-not-allowed bg-slate-900 border border-white/5 text-slate-500'
                                                                : isSelected
                                                                    ? 'bg-blue-600 text-white shadow-sm shadow-blue-900 cursor-pointer'
                                                                    : isMine
                                                                        ? 'bg-blue-500/10 text-blue-300 border border-blue-500/30 hover:bg-blue-500/20 cursor-pointer'
                                                                        : 'bg-white/5 text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer'
                                                                }`}
                                                        >
                                                            {label}
                                                        </button>
                                                    );
                                                });
                                            })()}
                                        </div>

                                        <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                                            {loadingTierLifters ? (
                                                <div className="text-center py-6 text-xs text-slate-500 flex items-center justify-center gap-2">
                                                    <Icons.Spinner className="animate-spin text-blue-400" size={14} />
                                                    <span>Loading {discoveryTier === 'all' ? 'all' : discoveryTier} lifters...</span>
                                                </div>
                                            ) : tierLifters.length === 0 ? (
                                                <div className="text-center py-4 text-xs text-slate-500 bg-black/30 rounded-xl border border-white/5">
                                                    No active lifters found in {discoveryTier === 'all' ? 'any league' : `${discoveryTier} League`}.
                                                </div>
                                            ) : (
                                                tierLifters
                                                    .filter(candidate => {
                                                        const myTierObj = LEAGUE_TIERS.find(lt => lt.name.toLowerCase() === myLeagueTier.toLowerCase()) || LEAGUE_TIERS[0];
                                                        const candLeague = candidate.leagueTier || candidate.tierName || candidate.stats?.leagueTier || candidate.stats?.tierName || 'Bronze';
                                                        const candTierObj = LEAGUE_TIERS.find(lt => lt.name.toLowerCase() === candLeague.toLowerCase());
                                                        // Filter out players in higher tiers than myTierId
                                                        return !candTierObj || candTierObj.id <= myTierObj.id;
                                                    })
                                                    .map(candidate => {
                                                        const candPkLower = (candidate.pubkey || '').trim().toLowerCase();
                                                        const isFriend = acceptedPubkeys.some(k => (k || '').trim().toLowerCase() === candPkLower) ||
                                                            (friends || []).some(f => (f?.pubkey || '').trim().toLowerCase() === candPkLower && f.status === 'accepted');
                                                        const isPending = !isFriend && (pendingOutbound.some(k => (k || '').trim().toLowerCase() === candPkLower) || isSimulatedRequestPending(candPkLower));
                                                        const displayName = isFriend ? candidate.name : 'Anonymous Lifter';
                                                        const currentMonthId = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
                                                        const candMonthId = candidate.stats?.currentMonth?.monthId;
                                                        const isStalePriorMonth = Boolean(candMonthId && candMonthId !== currentMonthId);
                                                        const pts = isStalePriorMonth
                                                            ? 0
                                                            : (candMonthId === currentMonthId
                                                                ? Math.round(candidate.stats?.currentMonth?.powerScore ?? candidate.stats?.monthlyPowerScore ?? 0)
                                                                : Math.round(candidate.score ?? candidate.stats?.monthlyPowerScore ?? 0));
                                                        const candLeague = candidate.leagueTier || candidate.tierName || candidate.stats?.leagueTier || candidate.stats?.tierName || 'Bronze';
                                                        const isMyLeague = candLeague.toLowerCase() === myLeagueTier.toLowerCase();

                                                        return (
                                                            <div key={candidate.pubkey} className="flex items-center justify-between p-2.5 bg-black/40 border border-white/5 rounded-xl hover:border-white/10 transition-all">
                                                                <div className="flex items-center gap-2.5 min-w-0">
                                                                    <div className="w-8 h-8 rounded-full bg-slate-800 border border-white/10 flex items-center justify-center text-sm shrink-0 overflow-hidden">
                                                                        {sanitizeLogoId(candidate.stats?.logoId) ? (
                                                                            <img src={publicUrl(`ranks/${sanitizeLogoId(candidate.stats?.logoId)}.webp`)} className="w-full h-full object-contain p-0.5" alt="" onError={(e) => { e.currentTarget.style.display = 'none'; }} />
                                                                        ) : null}
                                                                        <span className={sanitizeLogoId(candidate.stats?.logoId) ? 'hidden' : ''}>
                                                                            {candidate.stats?.speciesIcon || candidate.speciesIcon || '🏋️'}
                                                                        </span>
                                                                    </div>
                                                                    <div className="min-w-0">
                                                                        <div className="flex items-center gap-1.5 flex-wrap">
                                                                            <span className="font-bold text-xs text-white truncate">{displayName}</span>
                                                                            <span className={`text-[9px] px-1.5 py-0.2 rounded font-bold font-mono shrink-0 ${isMyLeague
                                                                                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                                                                                : 'bg-blue-500/20 text-blue-300 border border-blue-500/30'
                                                                                }`}>
                                                                                {candLeague} League{isMyLeague ? ' (Your League)' : ''}
                                                                            </span>
                                                                            <span className="text-[10px] font-mono text-cyan-300 font-bold shrink-0">{pts} pts</span>
                                                                        </div>
                                                                        <div className="text-[9px] text-slate-400 mt-0.5">
                                                                            Lvl {candidate.stats?.level || 1} • {candidate.stats?.rankName || candidate.rankName || candidate.stats?.classStats?.name || 'Lifter'}
                                                                        </div>
                                                                    </div>
                                                                </div>
                                                                <div className="shrink-0 ml-2">
                                                                    {isFriend ? (
                                                                        <span className="text-[9px] font-bold text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2 py-0.5 rounded">
                                                                            ✓ Friend
                                                                        </span>
                                                                    ) : isPending ? (
                                                                        <span className="text-[9px] font-bold text-slate-400 bg-slate-800 border border-white/10 px-2 py-0.5 rounded">
                                                                            Pending
                                                                        </span>
                                                                    ) : (
                                                                        <button
                                                                            onClick={() => handleAddFriendProfile(candidate)}
                                                                            className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white rounded text-[10px] font-bold transition-all shrink-0 cursor-pointer active:scale-95"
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
                                    </div>
                                )}
                            </div>

                            {/* 4. Friends Roster */}
                            <div className="space-y-3">
                                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center justify-between">
                                    <span>My Friend Roster</span>
                                    <span className="text-slate-500 font-mono">({friends.length})</span>
                                </div>
                                {friends.length === 0 ? (
                                    <div className="text-center py-12 text-slate-500 bg-white/5 rounded-2xl border border-dashed border-white/10">
                                        <div className="text-2xl mb-2">👥</div>
                                        No friends added yet. Add friends using ID, search, or tier discovery above!
                                    </div>
                                ) : (
                                    friends.map(f => {
                                        const fStats = friendsStats[f.pubkey] || friendsStats[(f.pubkey || '').toLowerCase()] || {};
                                        const displayName = resolveLifterName(f.pubkey, fStats?.name || f.name, friends, acceptedPubkeys);
                                        const nowMonthId = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`;
                                        const fMonthId = fStats?.currentMonth?.monthId;
                                        const fMonthlyPts = (fMonthId && fMonthId !== nowMonthId)
                                            ? 0
                                            : Math.round(Number(fStats?.currentMonth?.powerScore ?? fStats?.monthlyPowerScore ?? 0) || 0);
                                        const fLeague = fStats?.leagueTier || fStats?.competitiveTier || 'Bronze';

                                        return (
                                            <div
                                                key={f.pubkey}
                                                className="flex items-center justify-between p-4 bg-white/5 border border-white/5 rounded-2xl backdrop-blur-sm"
                                            >
                                                <div className="flex items-center gap-3 min-w-0">
                                                    <div className="relative w-10 h-10 rounded-full bg-slate-800 border-2 overflow-hidden flex items-center justify-center font-bold text-2xl text-slate-400 shrink-0" style={{ borderColor: fStats?.prestigeColor ? 'var(--tw-gradient-to)' : 'rgba(255,255,255,0.1)' }}>
                                                        {sanitizeLogoId(fStats?.logoId) ? (
                                                            <img src={publicUrl(`ranks/${sanitizeLogoId(fStats?.logoId)}.webp`)} className="w-full h-full object-contain p-0.5" alt="Rank" loading="lazy" />
                                                        ) : (
                                                            fStats?.speciesIcon || f.name?.[0]?.toUpperCase() || '?'
                                                        )}
                                                    </div>
                                                    <div className="min-w-0">
                                                        <div className="font-bold text-slate-200 truncate flex items-center gap-1.5">
                                                            <span className="truncate">{displayName}</span>
                                                            <span className="text-[9px] px-1.5 py-0.2 rounded bg-blue-500/15 text-blue-300 border border-blue-500/25 font-mono shrink-0">
                                                                {fLeague}
                                                            </span>
                                                        </div>
                                                        <div className="text-[10px] text-slate-500 font-mono flex items-center gap-2">
                                                            <span className="text-cyan-400 font-bold">{fMonthlyPts.toLocaleString()} pts</span>
                                                            <span>•</span>
                                                            <span className="truncate max-w-[110px]">{f.pubkey.slice(0, 12)}...</span>
                                                        </div>
                                                    </div>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleVisitFriendGym({
                                                            id: f.pubkey,
                                                            pubkey: f.pubkey,
                                                            name: displayName,
                                                            stats: friendsStats[f.pubkey] || {},
                                                            ...(friendsStats[f.pubkey] || {})
                                                        })}
                                                        title={`Visit ${displayName}'s 3D Gym`}
                                                        className="px-2.5 py-1.5 bg-cyan-500/15 hover:bg-cyan-500/25 text-cyan-300 border border-cyan-500/35 rounded-xl text-[10px] font-black uppercase tracking-wider flex items-center gap-1 transition-all active:scale-95 cursor-pointer"
                                                    >
                                                        <Icons.Dumbbell size={12} />
                                                        <span>Visit Gym</span>
                                                    </button>
                                                    <button
                                                        onClick={() => handleRemoveFriend(f.pubkey)}
                                                        title="Remove Friend"
                                                        className="p-2 text-slate-500 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors shrink-0"
                                                    >
                                                        <Icons.Trash size={16} />
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* 4. Gym Clan */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden transition-all shadow-lg shadow-black/20">
                    <button
                        onClick={() => setActiveTab(activeTab === 'clan' ? null : 'clan')}
                        className={`w-full p-4 flex items-center justify-between transition-colors ${activeTab === 'clan' ? 'bg-white/5 border-b border-white/5' : 'hover:bg-white/5'}`}
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-xl">📍</span>
                            <div className="text-left">
                                <div className="font-bold text-white tracking-wide text-sm">Gym Clan</div>
                                <div className="text-[10px] text-slate-400">Local Radar & Gym Alliances</div>
                            </div>
                        </div>
                        <div className={`transition-transform duration-300 text-slate-400 ${activeTab === 'clan' ? 'rotate-180' : ''}`}>
                            <Icons.ChevronDown size={18} />
                        </div>
                    </button>
                    {activeTab === 'clan' && (
                        <div className="p-4 animate-fade-in">
                            <GymSelector
                                myStats={myStats}
                                myPubkey={myPubkey}
                                friends={friends}
                                onAddFriend={(pubkey, name) => handleAddFriendProfile({ pubkey, name })}
                            />
                        </div>
                    )}
                </div>

                {/* 5. Community Exercise Jury */}
                <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden transition-all shadow-lg shadow-black/20">
                    <button
                        onClick={() => setActiveTab(activeTab === 'jury' ? null : 'jury')}
                        className={`w-full p-4 flex items-center justify-between transition-colors ${activeTab === 'jury' ? 'bg-white/5 border-b border-white/5' : 'hover:bg-white/5'}`}
                    >
                        <div className="flex items-center gap-3">
                            <span className="text-xl">⚖️</span>
                            <div className="text-left">
                                <div className="font-bold text-white tracking-wide text-sm flex items-center gap-2 flex-wrap">
                                    <span>Exercise Jury</span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-bold border border-blue-500/30 uppercase tracking-wider">Peer Review</span>
                                    <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-black border border-amber-500/30 uppercase tracking-wider">+50–75 XP</span>
                                    {pendingJuryCount > 0 && (
                                        <span className="text-[9px] px-2 py-0.5 rounded-full bg-amber-500 text-slate-950 font-black uppercase tracking-wider animate-pulse">
                                            {pendingJuryCount} Pending
                                        </span>
                                    )}
                                </div>
                                <div className="text-[10px] text-slate-400">Vote & Calibrate Community Exercises to Earn XP</div>
                            </div>
                        </div>
                        <div className={`transition-transform duration-300 text-slate-400 ${activeTab === 'jury' ? 'rotate-180' : ''}`}>
                            <Icons.ChevronDown size={18} />
                        </div>
                    </button>
                    {activeTab === 'jury' && (
                        <div className="p-4 animate-fade-in">
                            <CommunityJuryPanel
                                exerciseLibrary={exerciseLibrary}
                                onAddExerciseToLibrary={onAddExerciseToLibrary}
                                onAddLog={onAddLog}
                                onPendingCountChange={onPendingJuryCountChange}
                            />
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
});
