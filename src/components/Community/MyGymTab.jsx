import { requestGymMetrics } from '../../utils/avatar/gymMetrics.js';
import { watchGymSync } from '../../utils/avatar/gymSync.js';
import React, { useState, useEffect, useMemo, useCallback, Suspense } from 'react';
import { GymStatsOverlay } from './GymStatsOverlay';
import { FaceBuilderSheet } from './FaceBuilderSheet';
import {
    buildLocalGymProfile,
    buildFriendGymProfile
} from '../../utils/avatar/gymStatsEngine';
import {
    getSavedGymAvatarState,
    saveGymAvatarState as saveLocalGymAvatarState,
} from '../../utils/avatar/avatarStore';
import {
    fetchFriendGymState
} from '../../utils/supabase';

const Gym3DScene = React.lazy(() => import('./Gym3DScene'));

export function MyGymTab({
    isActive,
    workoutHistory = [],
    now,
    exercisesMap,
    userProfile = {},
    rankInfo = null,
    leagueInfo = null,
    viewingFriend = null,
    friends = [],
    friendsStats = {},
    onSelectFriend = null,
    onClearFriend = null
}) {
    // STRICT PERFORMANCE GUARD: Never mount Three.js, GLBs, or RAF loops when tab is inactive
    if (!isActive) {
        return null;
    }

    return (
        <MyGymTabActive
            workoutHistory={workoutHistory}
            now={now}
            exercisesMap={exercisesMap}
            userProfile={userProfile}
            rankInfo={rankInfo}
            leagueInfo={leagueInfo}
            viewingFriend={viewingFriend}
            friends={friends}
            friendsStats={friendsStats}
            onSelectFriend={onSelectFriend}
            onClearFriend={onClearFriend}
        />
    );
}

function MyGymTabActive({
    now,
    workoutHistory,
    exercisesMap,
    userProfile,
    rankInfo,
    leagueInfo,
    viewingFriend,
    friends,
    friendsStats,
    onSelectFriend,
    onClearFriend
}) {
    const [avatarState, setAvatarState] = useState(() => getSavedGymAvatarState());
    const [cameraMode, setCameraMode] = useState('gym');
    const [isFaceBuilderOpen, setIsFaceBuilderOpen] = useState(false);
    const [isSavingFace, setIsSavingFace] = useState(false);
    const [isSceneReady, setIsSceneReady] = useState(false);

    // Live draft overrides while Face Builder is open
    const [draftHeadConfig, setDraftHeadConfig] = useState(() => avatarState.headConfig);
    const [draftSkinTone, setDraftSkinTone] = useState(() => avatarState.skinTone);
    const [draftGender, setDraftGender] = useState(() => avatarState.gender);

    // Friend gym synced state
    const [friendSyncedState, setFriendSyncedState] = useState(null);
    const [loadingFriendGym, setLoadingFriendGym] = useState(false);


    const isFriendView = Boolean(viewingFriend);
    const friendId = viewingFriend?.id || viewingFriend?.user_id || viewingFriend?.pubkey || null;

    // Close Face Builder if switching into friend view
    useEffect(() => {
        if (isFriendView && isFaceBuilderOpen) {
            setIsFaceBuilderOpen(false);
            setCameraMode('gym');
        }
    }, [isFriendView, isFaceBuilderOpen]);

    // Fetch friend's synced gym_avatar_state when viewing a friend
    useEffect(() => {
        if (!isFriendView || !friendId) {
            setFriendSyncedState(null);
            setLoadingFriendGym(false);
            return;
        }

        let cancelled = false;
        setLoadingFriendGym(true);
        setFriendSyncedState(null);

        fetchFriendGymState(friendId)
            .then((remoteState) => {
                if (!cancelled && remoteState) {
                    setFriendSyncedState({ friendId, remoteState });
                }
            })
            .catch(() => {})
            .finally(() => {
                if (!cancelled) setLoadingFriendGym(false);
            });

        return () => {
            cancelled = true;
        };
    }, [isFriendView, friendId, viewingFriend]);

    const [snapshot, setSnapshot] = useState(null);
    const weight = userProfile?.bodyweight ?? userProfile?.weight;
    const revision = useMemo(() => [workoutHistory, exercisesMap, now, weight, avatarState.gender],
        [workoutHistory, exercisesMap, now, weight, avatarState.gender]);
    const metrics = snapshot?.metrics;
    useEffect(() => {
        let active = true;
        requestGymMetrics(...revision)
            .then(result => { if (active && result) setSnapshot({revision, metrics: result}); });
        return () => { active = false; };
    }, [revision]);

    const localGymProfile = useMemo(() => {
        return metrics && buildLocalGymProfile({
            metrics,
            now,
            workoutHistory,
            exercisesMap,
            userProfile,
            rankInfo,
            leagueInfo,
            avatarState
        });
    }, [metrics, now, workoutHistory, exercisesMap, userProfile, rankInfo, leagueInfo, avatarState]);

    const friendGymProfile = useMemo(() => {
        if (!isFriendView) return null;
        return buildFriendGymProfile({
            ...viewingFriend,
            gym_avatar_state:
                (friendSyncedState?.friendId === friendId && friendSyncedState.remoteState) ||
                viewingFriend?.gym_avatar_state ||
                viewingFriend?.stats?.gym_avatar_state ||
                null
        });
    }, [isFriendView, viewingFriend, friendSyncedState, friendId]);

    const gymProfile = isFriendView ? friendGymProfile : localGymProfile;

    const friendsList = useMemo(() => {
        const list = Array.isArray(friends) ? friends : [];
        return list
            .map((f) => {
                const fid = f?.id || f?.user_id || f?.pubkey;
                if (!fid) return null;
                const st = friendsStats?.[fid] || friendsStats?.[f?.pubkey] || f?.stats || {};
                return {
                    id: fid,
                    name: f?.name || f?.displayName || f?.username || st?.name || 'Lifter',
                    rankName: st?.fullTitle || st?.rankName || st?.species || 'Lifter',
                    leagueTier: st?.leagueTier || 'Bronze',
                    raw: { ...f, stats: st }
                };
            })
            .filter(Boolean);
    }, [friends, friendsStats]);

    useEffect(() => {
        if (snapshot?.revision === revision) return watchGymSync(localGymProfile);
    }, [snapshot, revision, localGymProfile]);

    const handleOpenFaceBuilder = useCallback(() => {
        if (isFriendView) return;
        setDraftHeadConfig(avatarState.headConfig);
        setDraftSkinTone(avatarState.skinTone);
        setDraftGender(avatarState.gender);
        setIsFaceBuilderOpen(true);
        setCameraMode('face');
    }, [isFriendView, avatarState]);

    const handleCloseFaceBuilder = useCallback(() => {
        setIsFaceBuilderOpen(false);
        setCameraMode('gym');
    }, []);

    const handleSaveFace = useCallback(async () => {
        if (isFriendView || isSavingFace) return;
        setIsSavingFace(true);
        try {
            const savedLocal = saveLocalGymAvatarState({
                gender: draftGender,
                skinTone: draftSkinTone,
                headConfig: draftHeadConfig
            });
            setAvatarState(savedLocal);

        } catch (e) {
            // Fail gracefully without interrupting UX
        } finally {
            setIsSavingFace(false);
        }
    }, [
        isFriendView,
        isSavingFace,
        draftGender,
        draftSkinTone,
        draftHeadConfig
    ]);

    const handleCloseFriendView = useCallback(() => {
        setCameraMode('gym');
        onClearFriend?.();
    }, [onClearFriend]);

    const handleSceneReady = useCallback(() => {
        setIsSceneReady(true);
    }, []);

    return (
        <div className="relative w-full h-full min-h-[460px] bg-slate-950 overflow-hidden select-none">
            {/* 3D Gym WebGL Canvas (Code-split & Lazy-loaded) */}
            <Suspense fallback={null}>
                {localGymProfile && <Gym3DScene
                    gymProfile={gymProfile}
                    visitorProfile={isFriendView ? localGymProfile : null}
                    isActive={true}
                    cameraMode={cameraMode}
                    headConfigOverride={!isFriendView && isFaceBuilderOpen ? draftHeadConfig : null}
                    skinToneOverride={!isFriendView && isFaceBuilderOpen ? draftSkinTone : null}
                    genderOverride={!isFriendView && isFaceBuilderOpen ? draftGender : null}
                    onReady={handleSceneReady}
                />}
            </Suspense>

            {/* Initial Loading Indicator */}
            {(!isSceneReady || loadingFriendGym) && (
                <div className="absolute inset-0 z-20 pointer-events-none flex items-center justify-center bg-slate-950/55 backdrop-blur-[2px]">
                    <div className="px-4 py-2.5 rounded-2xl bg-slate-900/90 border border-cyan-500/30 text-cyan-200 text-xs font-bold flex items-center gap-2.5 shadow-xl">
                        <span className="w-3.5 h-3.5 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin" />
                        <span>{loadingFriendGym ? 'Loading friend gym...' : 'Loading 3D Gym...'}</span>
                    </div>
                </div>
            )}

            {/* Mobile HUD Overlay */}
            {gymProfile && <GymStatsOverlay
                gymProfile={gymProfile}
                cameraMode={cameraMode}
                onChangeCameraMode={setCameraMode}
                onOpenFaceBuilder={!isFriendView ? handleOpenFaceBuilder : undefined}
                onCloseFriendView={isFriendView ? handleCloseFriendView : undefined}
                friendsList={friendsList}
                onSelectFriend={(friendItem) => {
                    if (!friendItem?.raw) return;
                    setCameraMode('gym');
                    onSelectFriend?.(friendItem.raw);
                }}
                isFaceBuilderOpen={!isFriendView && isFaceBuilderOpen}
            />}

            {/* In-App Face Builder Bottom Sheet (Self Only) */}
            {!isFriendView && (
                <FaceBuilderSheet
                    isOpen={isFaceBuilderOpen}
                    onClose={handleCloseFaceBuilder}
                    headConfig={draftHeadConfig}
                    skinTone={draftSkinTone}
                    gender={draftGender}
                    onChangeHeadConfig={setDraftHeadConfig}
                    onChangeSkinTone={setDraftSkinTone}
                    onChangeGender={setDraftGender}
                    onSave={handleSaveFace}
                    isSaving={isSavingFace}
                />
            )}
        </div>
    );
}

export default MyGymTab;
