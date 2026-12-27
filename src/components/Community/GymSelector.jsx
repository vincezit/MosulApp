import React, { useState, useEffect, useRef } from 'react';
import { Icons } from '../Icons';
import { Geolocation } from '@capacitor/geolocation';
import { searchNearbyGyms, getGymClan, publishStats, hasPendingGymRemoval, getOwnGym, sanitizeLogoId } from '../../utils/supabase';
import { GymMap } from './GymMap';
import { publicUrl } from '../../utils/publicUrl';

export function GymSelector({ myStats, myPubkey, onAddFriend, friends }) {
    const storedGymStr = localStorage.getItem('pwa_gym_details');
    const storedVisStr = localStorage.getItem('pwa_gym_visible');
    let initialGym = null;
    try {
        initialGym = storedGymStr ? JSON.parse(storedGymStr) : null;
    } catch (e) {
        initialGym = null;
    }
    const initialVis = storedVisStr === 'true';

    const [pendingRemoval, setPendingRemoval] = useState(hasPendingGymRemoval);
    const gymChanged = useRef(false);
    const [loadingGyms, setLoadingGyms] = useState(false);
    const [gyms, setGyms] = useState([]);
    const [selectedGym, setSelectedGym] = useState(initialGym);
    const [isGymVisible, setIsGymVisible] = useState(initialVis);
    const [clanMembers, setClanMembers] = useState([]);
    const [loadingClan, setLoadingClan] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');
    const [showMap, setShowMap] = useState(false);
    const [mapCenter, setMapCenter] = useState(null);

    useEffect(() => {
        const refresh = () => setPendingRemoval(hasPendingGymRemoval());
        window.addEventListener('gym-visibility-updated', refresh);
        return () => window.removeEventListener('gym-visibility-updated', refresh);
    }, []);

    // Initial load of clan members on mount if we have a gym, or fetch from cloud if missing locally
    useEffect(() => {
        let active = true;
        if (initialGym && initialVis && !hasPendingGymRemoval()) {
            fetchClanMembers(initialGym.id);
        } else if (myPubkey && !initialGym && !hasPendingGymRemoval()) {
            getOwnGym(myPubkey).then(data => {
                if (!active || gymChanged.current || hasPendingGymRemoval() || !data) return;
                const gym = { id: data.gym_id, name: data.gym_name };
                setSelectedGym(gym);
                setIsGymVisible(true);
                localStorage.setItem('pwa_gym_details', JSON.stringify(gym));
                localStorage.setItem('pwa_gym_visible', 'true');
                fetchClanMembers(gym.id);
            }).catch(() => setErrorMsg('Unable to check gym visibility.'));
        }
        return () => { active = false; };
    }, [myPubkey]);

    const fetchClanMembers = async (gymId) => {
        setLoadingClan(true);
        try {
            const members = await getGymClan(gymId, myPubkey);
            setClanMembers(members);
        } catch (e) {
            console.error("Failed to load clan members", e);
        }
        setLoadingClan(false);
    };

    const handleSearchNearby = async () => {
        setLoadingGyms(true);
        setErrorMsg('');
        try {
            // On web, checkPermissions throws "Not implemented on web". 
            // getCurrentPosition automatically handles the browser prompt.
            // Add a timeout and disable high accuracy on web to prevent infinite hanging
            const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: false, timeout: 10000 });
            setMapCenter({ lat: pos.coords.latitude, lon: pos.coords.longitude });
            setShowMap(true);
        } catch (e) {
            setErrorMsg(e.message || "Failed to get location.");
        }
        setLoadingGyms(false);
    };

    const updateGym = async (gym, visible) => {
        gymChanged.current = true;
        const saved = await publishStats(myStats, gym, visible);
        setPendingRemoval(hasPendingGymRemoval());
        setErrorMsg(!saved && visible ? 'Gym sync failed. Try again when online.' : '');
        if (saved && visible) fetchClanMembers(gym.id);
    };

    const handleSelectGym = async (gym) => {
        gymChanged.current = true;
        setSelectedGym(gym);
        setShowMap(false);
        // Only upload gym coordinates/ID to cloud if Clan Visibility is enabled
        if (isGymVisible) {
            await updateGym(gym, true);
        } else {
            localStorage.setItem('pwa_gym_details', JSON.stringify(gym));
            localStorage.setItem('pwa_gym_visible', 'false');
        }
    };

    const handleToggleVisibility = async () => {
        const newVal = !isGymVisible;
        setIsGymVisible(newVal);
        if (!newVal) setClanMembers([]);
        if (selectedGym) await updateGym(selectedGym, newVal);
    };

    const handleRemoveGym = async () => {
        setSelectedGym(null);
        setIsGymVisible(false);
        setClanMembers([]);
        await updateGym(null, false);
    };

    return (
        <div className="space-y-6 animate-fade-in">
            {pendingRemoval && (
                <div role="status" className="rounded-xl border border-amber-700 p-3 text-xs text-amber-200">
                    Your gym may still be visible online until removal is confirmed.
                    <button className="ml-2 underline" onClick={() => updateGym(selectedGym, false)}>Retry removal</button>
                </div>
            )}
            {errorMsg && (
                <div role="alert" className="text-xs text-red-400 bg-red-500/10 p-3 rounded-lg border border-red-500/20">
                    {errorMsg}
                </div>
            )}
            {/* Header Card */}
            <div className="bg-gradient-to-br from-indigo-900/40 via-blue-900/20 to-slate-900/40 border border-blue-500/20 rounded-2xl p-5 relative overflow-hidden group">
                <div className="flex items-start justify-between mb-4">
                    <div>
                        <div className="text-xs font-bold text-blue-400 uppercase tracking-widest mb-1">Local Arena</div>
                        <h2 className="text-xl font-black text-white">Gym Clan</h2>
                    </div>
                    <div className="w-10 h-10 bg-blue-500/10 text-blue-400 rounded-xl flex items-center justify-center">
                        <Icons.MapPin size={20} />
                    </div>
                </div>

                {!selectedGym ? (
                    <div className="space-y-4">
                        <p className="text-sm text-slate-300">
                            Find your local gym and connect with other lifters in your area. Participate in local leaderboards.
                        </p>
                        
                        {!showMap ? (
                            <button
                                onClick={handleSearchNearby}
                                disabled={loadingGyms}
                                className="w-full py-3 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 disabled:opacity-50 shadow-lg shadow-blue-500/20"
                            >
                                {loadingGyms ? <Icons.Spinner className="animate-spin" /> : <Icons.Search size={18} />}
                                {loadingGyms ? 'Locating...' : 'Explore Map'}
                            </button>
                        ) : (
                            <div className="mt-4 animate-fade-in relative z-10">
                                <GymMap 
                                    initialLat={mapCenter?.lat} 
                                    initialLon={mapCenter?.lon} 
                                    onSelectGym={handleSelectGym} 
                                />
                                <button 
                                    onClick={() => setShowMap(false)}
                                    className="mt-4 w-full py-3 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold uppercase tracking-widest rounded-xl transition-all"
                                >
                                    Close Map
                                </button>
                            </div>
                        )}

                    </div>
                ) : (
                    <div className="space-y-4">
                        <div className="bg-black/40 border border-white/10 rounded-xl p-4 flex justify-between items-center">
                            <div>
                                <div className="text-[10px] text-slate-500 uppercase tracking-wider mb-1">Current Gym</div>
                                <div className="font-bold text-white text-lg">{selectedGym.name}</div>
                            </div>
                            <button onClick={handleRemoveGym} className="p-2 text-slate-500 hover:text-red-400 transition-colors">
                                <Icons.Trash size={18} />
                            </button>
                        </div>

                        {/* Privacy Toggle */}
                        <div className="flex items-center justify-between p-4 bg-white/5 border border-white/5 rounded-xl">
                            <div>
                                <div className="font-bold text-slate-200 mb-1">Clan Visibility</div>
                                <div className="text-xs text-slate-400 max-w-[200px]">Show your name in community search and your gym to visible members of the same gym.</div>
                            </div>
                            <button
                                onClick={handleToggleVisibility}
                                className={`relative w-12 h-6 rounded-full transition-colors ${isGymVisible ? 'bg-blue-500' : 'bg-slate-700'}`}
                            >
                                <div className={`absolute top-1 left-1 w-4 h-4 rounded-full bg-white transition-transform ${isGymVisible ? 'translate-x-6' : 'translate-x-0'}`}></div>
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* Clan Roster */}
            {selectedGym && (
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h3 className="font-bold text-slate-200 flex items-center gap-2">
                            <Icons.Users size={18} className="text-blue-400" />
                            Local Lifters
                        </h3>
                        <button onClick={() => fetchClanMembers(selectedGym.id)} className="text-blue-400 hover:text-blue-300">
                            <Icons.Refresh size={16} className={loadingClan ? 'animate-spin' : ''} />
                        </button>
                    </div>

                    {!isGymVisible ? (
                        <div className="text-center py-8 bg-white/5 border border-dashed border-white/10 rounded-2xl">
                            <Icons.EyeOff size={32} className="mx-auto text-slate-600 mb-3" />
                            <div className="text-slate-400 text-sm">Turn on Clan Visibility to see other members!</div>
                        </div>
                    ) : loadingClan ? (
                        <div className="text-center py-8">
                            <Icons.Spinner className="animate-spin text-blue-500 mx-auto" size={24} />
                        </div>
                    ) : clanMembers.length === 0 ? (
                        <div className="text-center py-8 bg-white/5 border border-dashed border-white/10 rounded-2xl">
                            <Icons.Users size={32} className="mx-auto text-slate-600 mb-3" />
                            <div className="text-slate-400 text-sm">No one else is visible here yet.</div>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {clanMembers.map(member => {
                                const isFriend = friends.some(f => f.pubkey === member.pubkey);
                                const displayName = isFriend ? (member.name || 'Anonymous Lifter') : 'Anonymous Lifter';
                                return (
                                    <div key={member.pubkey} className="flex items-center justify-between p-4 bg-white/5 border border-white/5 rounded-2xl backdrop-blur-sm group">
                                        <div className="flex items-center gap-3">
                                            <div className="relative w-10 h-10 rounded-full bg-slate-800 border-2 overflow-hidden flex items-center justify-center font-bold text-2xl text-slate-400 shrink-0" style={{ borderColor: member.prestigeColor ? 'var(--tw-gradient-to)' : 'rgba(255,255,255,0.1)' }}>
                                                {sanitizeLogoId(member.logoId) ? (
                                                    <img src={publicUrl(`ranks/${sanitizeLogoId(member.logoId)}.webp`)} className="w-full h-full object-contain p-0.5" alt="Rank" loading="lazy" />
                                                ) : (
                                                    member.speciesIcon || displayName[0]?.toUpperCase() || '?'
                                                )}
                                            </div>
                                            <div>
                                                <div className="font-bold text-slate-200">{displayName}</div>
                                                <div className="text-[10px] text-blue-400 font-bold uppercase tracking-widest">Level {member.level || 1} • {member.prestigeName || 'Bronze'}</div>
                                            </div>
                                        </div>
                                        <button
                                            onClick={() => onAddFriend(member.pubkey, member.name)}
                                            disabled={isFriend}
                                            className="px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 text-white text-xs font-bold rounded-lg transition-colors"
                                        >
                                            {isFriend ? 'Added' : 'Add Friend'}
                                        </button>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
