import React, { useMemo, useState, useEffect } from 'react';
import { Icons } from '../Icons';
import { Preferences } from '@capacitor/preferences';
import { RaidBossSlayAnimation } from './RaidBossSlayAnimation';
import { publicUrl } from '../../utils/publicUrl';

export function RaidBoss({ myStats, friendsStats, friends, onAddLog }) {
    // Current Boss Config (Hardcoded for this month)
    // Monthly Boss Roster
    const MONTHLY_BOSSES = [
        {
            name: "The Iron Golem", // JAN
            hp: 2500,
            image: "🗿",
            desc: "A construct forged from skipped leg days. Only high intensity effort can crack its armor.",
            weakness: "Hard Sets & Squats",
            lore: "Ancient legends speak of a gym bro who skipped leg day for 1,000 years. His unused potential calcified into the Iron Golem, a creature that can only be defeated by the deep squat. He haunts the squat racks, whispering 'upper body only' to the weak-willed."
        },
        {
            name: "The Fallen Archangel", // FEB
            hp: 2500,
            image: "👼",
            desc: "Cast out from the Church of Iron for curling in the squat rack. Heavily armoured with excuses.",
            weakness: "Perfect Form",
            lore: "Once a devout follower of the Iron Path, he fell from grace when he chose vanity over compound movements. Now he wanders the purgatory of the smith machine, tempting lifters to perform bicep curls in power racks. His wings are made of unused lifting belts."
        },
        {
            name: "The Cursed Ogre", // MAR
            hp: 2500,
            image: "👹",
            desc: "Hoards all the 20kg plates in his lair. Returns nothing. His cardio is terrible.",
            weakness: "Re-racking Weights",
            lore: "Born from the frustration of finding an empty plate tree, the Cursed Ogre consumes 20kg plates to grow his mass. He never re-racks, leaving a trail of chaos. Defeating him requires the discipline to clean up after your set."
        },
        {
            name: "The Broccoli Troll", // APR
            hp: 2500,
            image: "🥦",
            desc: "Guards the bench press with his tripod. Demands a toll of 'No Cap' to let you lift.",
            weakness: "Boomer Energy",
            lore: "A creature of the new age, thriving on likes and engagement. He sets up camp on the only flat bench for 45 minutes to film a single set. His power draws from TikTok trends, but he crumbles when faced with old-school grit and no-nonsense lifting."
        },
        {
            name: "The Tripod Siren", // MAY
            hp: 2500,
            image: "🧜‍♀️",
            desc: "Freezes you in place if you walk into her frame. Disrupts workouts with 45-minute setups.",
            weakness: "Walking Through The Shot",
            lore: "Her song is the ring light's hum. She lures lifters into her background, then banishes them for 'ruining the aesthetic'. To defeat her, one must be indifferent to the camera lens and focus solely on the iron."
        },
        {
            name: "The Manager Lord", // JUN
            hp: 2500,
            image: "👔",
            desc: "Protects his dungeon with an indestructible armor of corporate greed and cancellation fees.",
            weakness: "Reading The Contract",
            lore: "He feeds on forgotten subscriptions and impossible cancellation policies. His lair is built from fine print. He fears the educated consumer and the lifter who actually reads the terms and conditions."
        },
        {
            name: "The Ego Lifter", // JUL
            hp: 2500,
            image: "😤",
            desc: "Radiates a chaotic aura of spinal injury risk. Half-reps are his primary weapon.",
            weakness: "Full Range of Motion",
            lore: "He believes 1 rep with poor form is worth 10 with good form. His spine is a ticking time bomb. His roar shakes the gym, but his range of motion is microscopic. Only the full depth of a true rep can shatter his delusion."
        },
        {
            name: "The Keto Werewolf", // AUG
            hp: 2500,
            image: "🐺",
            illustration: publicUrl("assets/bosses/keto_werewolf/frame_1.png"),
            frames: [
                publicUrl("assets/bosses/keto_werewolf/frame_1.png"),
                publicUrl("assets/bosses/keto_werewolf/frame_2.png"),
                publicUrl("assets/bosses/keto_werewolf/frame_3.png"),
                publicUrl("assets/bosses/keto_werewolf/frame_4.png")
            ],
            desc: "Attacks with breath smelling of bacon. Fears nothing but carbohydrates and sustained cardio.",
            weakness: "Pasta & Zone 2",
            lore: "Bitten by a guru in a dark alley, he transforms whenever the moon is full (or when someone eats bread). He preaches the evils of insulin while consuming nothing but butter. A bowl of pasta acts like silver to this beast."
        },
        {
            name: "The Toning Witch", // SEP
            hp: 2500,
            image: "🧙‍♀️",
            desc: "Casts hexes forcing you to use 2kg pink dumbbells 'so you don't get bulky'.",
            weakness: "Heavy Compounds",
            lore: "She brews potions of 'long lean muscles' and spreads the myth that touching a barbell instantly turns you into a bodybuilder. Her coven gathers around the adductor machine. Break her spell by lifting heavy things."
        },
        {
            name: "The Testo Vampire", // OCT
            hp: 2500,
            image: "🧛",
            desc: "Sucks your wallet dry for 'proprietary blends' and useless boosters. Looks unnaturally red.",
            weakness: "Whole Foods",
            lore: "He does not drink blood, but your liquidity. He sells powders that promise the world but deliver only expensive urine. He fears the sunlight of peer-reviewed studies and the holy water of a balanced diet."
        },
        {
            name: "The Past-Prime Sorcerer", // NOV
            hp: 2500,
            image: "👴",
            desc: "Chants 'Back in '99 I benched 4 plates' to dispel your current achievements.",
            weakness: "Video Evidence",
            lore: "He lives in a glorious past that may or may not have existed. He interrupts your sets to tell you how it used to be done. His power fades if you ask for proof of his legendary lifts."
        },
        {
            name: "The Roid-Rage Demon", // DEC
            hp: 2500, // End of year boss
            image: "🤬",
            illustration: publicUrl("assets/bosses/roid_rage_demon/frame_1.png"),
            frames: [
                publicUrl("assets/bosses/roid_rage_demon/frame_1.png"),
                publicUrl("assets/bosses/roid_rage_demon/frame_2.png"),
                publicUrl("assets/bosses/roid_rage_demon/frame_3.png"),
                publicUrl("assets/bosses/roid_rage_demon/frame_4.png")
            ],
            desc: "A red-faced berserker who fights the dumbbells. Terrorizes the free weight section.",
            weakness: "Therapy & Zen",
            lore: "Consumed by synthetic hormones, he has lost his humanity. He screams at the weights and throws dumbbells through walls. He is a tragic figure, powerful yet fragile. Defeat him with the calm focus of a monk."
        }
    ];

    const currentMonth = new Date().getMonth();
    const currentBoss = MONTHLY_BOSSES[currentMonth] || MONTHLY_BOSSES[0];
    const [showInfo, setShowInfo] = useState(false);
    const [viewArchive, setViewArchive] = useState(false);
    const [selectedBoss, setSelectedBoss] = useState(null); // For viewing in archive
    const [showSlayAnimation, setShowSlayAnimation] = useState(false);

    const activeBoss = selectedBoss || currentBoss; // Display selected or current in info

    const [localDamageCache, setLocalDamageCache] = useState(0);
    const [hasReadCache, setHasReadCache] = useState(false);
    const victoryLoggedRef = React.useRef(false);

    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth();
    const currentMonthId = `${year}-${String(month + 1).padStart(2, '0')}`;
    const partySig = useMemo(() => {
        if (!Array.isArray(friends)) return 'solo';
        const pks = friends
            .filter(f => f && (!f.status || f.status === 'accepted') && f.pubkey)
            .map(f => String(f.pubkey).trim().toLowerCase())
            .sort();
        if (pks.length === 0) return 'solo';
        let h = 2166136261;
        const raw = pks.join(',');
        for (let i = 0; i < raw.length; i++) {
            h ^= raw.charCodeAt(i);
            h = Math.imul(h, 16777619);
        }
        return `${pks.length}_${(h >>> 0).toString(36)}`;
    }, [friends]);
    const cacheKey = `raid_damage_cache_${year}_${month}_${partySig}`;
    const victoryStorageKey = `raid_victory_logged_${year}_${month}`;

    // Initial Load: Check Month-Scoped Cache (resetting state first on month rollover)
    useEffect(() => {
        let isMounted = true;
        setHasReadCache(false);
        setLocalDamageCache(0);
        victoryLoggedRef.current = false;

        const init = async () => {
            try {
                const { value: cachedDmg } = await Preferences.get({ key: cacheKey });
                if (isMounted) {
                    const parsed = cachedDmg ? parseInt(cachedDmg, 10) : 0;
                    setLocalDamageCache(Number.isFinite(parsed) && parsed > 0 ? parsed : 0);
                }
            } catch (e) {
                console.warn('[RAID-BOSS] Failed to read damage cache:', e);
            } finally {
                if (isMounted) setHasReadCache(true);
            }
        };
        init();
        return () => { isMounted = false; };
    }, [cacheKey]);

    // Dynamic HP Scaling Logic:
    // 2500 HP for EVERY lifter taking part in the raid: User (1) + Accepted Friends (N)
    const bossHP = useMemo(() => {
        const validFriendsCount = Array.isArray(friends)
            ? friends.filter(f => f && (!f.status || f.status === 'accepted')).length
            : 0;
        const liftersCount = 1 + validFriendsCount;
        return liftersCount * 2500;
    }, [friends]);

    const contributors = useMemo(() => {
        const list = [];

        // Helper to safely extract current-month stats without NaN or stale month bleed
        const extractMonthMetrics = (stats, isSelf = false) => {
            if (!stats || typeof stats !== 'object') {
                return { hardSets: 0, endurance: 0, damage: 0 };
            }
            const rawMonth = stats.currentMonth;
            const hasValidCurrentMonth = rawMonth && typeof rawMonth === 'object' &&
                (!rawMonth.monthId || rawMonth.monthId === currentMonthId);

            // For friends with a stale monthId from a previous month, mask monthly damage to 0
            if (!isSelf && rawMonth?.monthId && rawMonth.monthId !== currentMonthId) {
                return { hardSets: 0, endurance: 0, damage: 0 };
            }

            const rawHardSets = hasValidCurrentMonth && rawMonth.hardSets !== undefined
                ? rawMonth.hardSets
                : (stats.hardSets || 0);
            const rawEndurance = hasValidCurrentMonth && rawMonth.endurancePts !== undefined
                ? rawMonth.endurancePts
                : (stats.endurancePts || 0);

            const hardSets = Math.max(0, Number.isFinite(Number(rawHardSets)) ? Number(rawHardSets) : 0);
            const endurance = Math.max(0, Number.isFinite(Number(rawEndurance)) ? Number(rawEndurance) : 0);

            // Formula: 1 Hard Set = 10 DMG. 1 Endurance Pt = 1 DMG.
            const damage = Math.round((hardSets * 10) + endurance);
            return { hardSets, endurance, damage };
        };

        if (myStats) {
            const myMetrics = extractMonthMetrics(myStats, true);
            list.push({
                name: 'You',
                isMe: true,
                damage: myMetrics.damage,
                hardSets: myMetrics.hardSets,
                endurance: myMetrics.endurance
            });
        }

        if (friendsStats && typeof friendsStats === 'object') {
            Object.values(friendsStats).forEach(f => {
                if (!f || typeof f !== 'object') return;
                const fMetrics = extractMonthMetrics(f, false);
                list.push({
                    name: f.name || 'Friend',
                    isMe: false,
                    damage: fMetrics.damage,
                    hardSets: fMetrics.hardSets,
                    endurance: fMetrics.endurance
                });
            });
        }

        return list.sort((a, b) => b.damage - a.damage || (a.isMe ? -1 : 1));
    }, [myStats, friendsStats, currentMonthId]);

    const currentSum = useMemo(() => {
        return contributors.reduce((sum, c) => sum + (Number.isFinite(c.damage) ? c.damage : 0), 0);
    }, [contributors]);

    useEffect(() => {
        if (hasReadCache && currentSum > localDamageCache && currentSum > 0) {
            Preferences.set({ key: cacheKey, value: String(currentSum) }).catch(() => {});
            setLocalDamageCache(currentSum);
        }
    }, [hasReadCache, currentSum, localDamageCache, cacheKey]);

    const totalDamage = useMemo(() => {
        const safeCache = hasReadCache ? localDamageCache : 0;
        return Math.max(currentSum, safeCache);
    }, [currentSum, localDamageCache, hasReadCache]);

    const progress = bossHP > 0 ? Math.min(100, (totalDamage / bossHP) * 100) : 0;
    const remaining = Math.max(0, bossHP - totalDamage);

    const isDefeated = progress >= 100;

    // Automatic Victory Logging & Slay Cinema Trigger (Idempotent)
    useEffect(() => {
        if (isDefeated && hasReadCache) {
            const victoryId = `raid_victory_${year}_${month}`;

            // Auto-trigger Slay Cinema once when enough HP has been gathered for the slay
            const cinemaSeenKey = `raid_slay_cinema_seen_${year}_${month}`;
            try {
                if (!localStorage.getItem(cinemaSeenKey)) {
                    setShowSlayAnimation(true);
                    localStorage.setItem(cinemaSeenKey, 'true');
                }
            } catch (e) {}

            let alreadyLoggedInStorage = false;
            try {
                alreadyLoggedInStorage = localStorage.getItem(victoryStorageKey) === 'true';
            } catch (e) {}

            if (
                onAddLog &&
                !myStats?.currentMonth?.raidVictory &&
                !victoryLoggedRef.current &&
                !alreadyLoggedInStorage
            ) {
                victoryLoggedRef.current = true;
                try {
                    localStorage.setItem(victoryStorageKey, 'true');
                } catch (e) {}
                console.log('[RAID-BOSS] Victory detected! Logging reward...');
                onAddLog({
                    type: 'raid_boss_victory',
                    name: currentBoss.name,
                    timestamp: Date.now(),
                    victoryId: victoryId,
                    xp: 2000
                });
            }
        }
    }, [isDefeated, myStats?.currentMonth?.raidVictory, onAddLog, currentBoss.name, hasReadCache, year, month, victoryStorageKey]);

    return (
        <div className="space-y-4 animate-fade-in relative">
            {/* Boss Card Encapsulated */}
            <div className={`relative overflow-hidden rounded-2xl border p-6 transition-all duration-1000 ${isDefeated ? 'border-yellow-500/50 bg-gradient-to-br from-yellow-900/30 to-green-900/30' : 'border-red-900/50 bg-gradient-to-br from-red-950 to-neutral-900'}`}>
                {/* Background Art */}
                <div className={`absolute -right-8 -top-8 text-9xl opacity-20 rotate-12 select-none transition-all duration-1000 ${isDefeated ? 'grayscale-0 scale-110 blur-sm' : 'grayscale'}`}>
                    {currentBoss.image}
                </div>

                {/* Integrated Header */}
                <div className="relative z-10 mb-4 border-b border-white/5 pb-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <span className="text-xl">👹</span>
                            <div>
                                <h3 className={`font-bold leading-none ${isDefeated ? 'text-yellow-400' : 'text-white'}`}>Raid Boss</h3>
                                <div className={`text-[10px] font-bold uppercase tracking-widest mt-0.5 ${isDefeated ? 'text-green-400' : 'text-red-400 animate-pulse'}`}>
                                    {isDefeated ? 'Event Cleared' : 'Active Event'}
                                </div>
                            </div>
                        </div>
                        <div className="flex items-center gap-2">
                            {isDefeated && (
                                <button
                                    onClick={() => setShowSlayAnimation(true)}
                                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border bg-gradient-to-r from-red-600 to-orange-600 text-white border-red-400/50 hover:brightness-110 shadow-md shadow-red-950 transition-all active:scale-95 animate-pulse"
                                >
                                    <span className="text-xs">⚔️</span>
                                    <span className="text-[10px] font-bold uppercase tracking-wide">Slay Cinema</span>
                                </button>
                            )}
                            <button
                                onClick={() => setShowInfo(!showInfo)}
                                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg border transition-all ${showInfo
                                    ? 'bg-red-500 text-white border-red-400 shadow-lg shadow-red-900/50'
                                    : 'bg-white/10 text-white/70 border-white/20 hover:bg-white/20'
                                    }`}
                            >
                                <Icons.Library size={12} />
                                <span className="text-[10px] font-bold uppercase tracking-wide">Lore</span>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Info / Lore Section */}
                {showInfo && (
                    <div className="relative z-20 bg-black/80 border border-red-500/20 rounded-xl p-4 mb-4 backdrop-blur-md animate-slide-down">
                        {!viewArchive ? (
                            <>
                                {/* Default View: Current Boss Lore */}
                                <div className="flex justify-between items-start mb-2">
                                    <h4 className="text-red-400 font-bold uppercase text-xs tracking-widest">Archive Entry: {currentBoss.name}</h4>
                                    <button
                                        onClick={() => setViewArchive(true)}
                                        className="text-[10px] bg-white/5 hover:bg-white/10 text-slate-300 px-2 py-1 rounded border border-white/10 transition-colors uppercase font-bold flex items-center gap-1.5"
                                    >
                                        <Icons.Users size={12} /> View Other Villains
                                    </button>
                                </div>
                                <p className="text-sm text-red-100 italic leading-relaxed mb-3">"{currentBoss.lore}"</p>
                                <div className="flex items-center justify-between border-t border-white/5 pt-2">
                                    <div className="flex flex-col gap-1 text-xs text-red-300">
                                        <div className="flex items-center gap-2">
                                            <span className="font-bold uppercase tracking-wide text-red-500">Weakness:</span>
                                            <span>{currentBoss.weakness}</span>
                                        </div>
                                        <div className="mt-2 pt-2 border-t border-white/5">
                                            <div className="font-bold uppercase tracking-wide text-red-500 mb-1">How to Damage:</div>
                                            <ul className="list-disc list-inside text-[10px] text-red-300/80 space-y-0.5">
                                                <li><span className="text-white">Hard Set (RPE 7+)</span> = <span className="text-red-400 font-bold">10 DMG</span></li>
                                                <li><span className="text-white">Endurance Point</span> = <span className="text-red-400 font-bold">1 DMG</span></li>
                                            </ul>
                                        </div>
                                    </div>
                                </div>
                            </>
                        ) : (
                            <>
                                {/* Archive View */}
                                <div className="flex justify-between items-center mb-4 border-b border-white/5 pb-2">
                                    <h4 className="text-red-400 font-bold uppercase text-xs tracking-widest">
                                        {selectedBoss ? 'Boss Details' : 'Raid Boss Roster'}
                                    </h4>
                                    <button
                                        onClick={() => {
                                            if (selectedBoss) setSelectedBoss(null);
                                            else setViewArchive(false);
                                        }}
                                        className="text-[10px] text-slate-400 hover:text-white flex items-center gap-1 uppercase font-bold"
                                    >
                                        <Icons.Back size={12} /> {selectedBoss ? 'Back' : 'Close'}
                                    </button>
                                </div>

                                {selectedBoss ? (
                                    <div className="animate-fade-in">
                                        <div className="flex items-center gap-3 mb-3">
                                            <span className="text-3xl">{selectedBoss.image}</span>
                                            <div>
                                                <h3 className="text-white font-bold text-sm">{selectedBoss.name}</h3>
                                                <div className="text-[10px] text-red-400 uppercase tracking-widest font-bold">{MONTHLY_BOSSES.indexOf(selectedBoss) + 1} / 12</div>
                                            </div>
                                        </div>
                                        <p className="text-sm text-red-100 italic leading-relaxed mb-3">"{selectedBoss.lore}"</p>
                                        <div className="text-xs text-red-300 border-t border-white/5 pt-2">
                                            <span className="font-bold uppercase tracking-wide text-red-500 block mb-1">Weakness</span>
                                            {selectedBoss.weakness}
                                        </div>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-4 gap-2">
                                        {MONTHLY_BOSSES.map((b, i) => (
                                            <button
                                                key={i}
                                                onClick={() => setSelectedBoss(b)}
                                                className={`aspect-square rounded-lg border flex flex-col items-center justify-center gap-1 transition-all ${b === currentBoss
                                                    ? 'bg-red-900/40 border-red-500 text-white shadow-lg shadow-red-900/20'
                                                    : 'bg-white/5 border-white/5 text-slate-500 hover:bg-white/10 hover:text-white'
                                                    }`}
                                            >
                                                <span className="text-xl filter grayscale-[0.5]">{b.image}</span>
                                                <span className="text-[8px] font-bold uppercase tracking-widest">{new Date(2024, i, 1).toLocaleString('default', { month: 'short' })}</span>
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                )}

                <div className="relative z-10">
                    <div className="flex justify-between items-start mb-4">
                        <div>
                            <h2 className={`text-2xl font-black tracking-tight ${isDefeated ? 'text-yellow-400 drop-shadow-md' : 'text-red-100'}`}>
                                {isDefeated ? <s>{currentBoss.name}</s> : currentBoss.name}
                            </h2>
                            <p className="text-xs text-red-300/60 max-w-[70%] mt-1">{currentBoss.desc}</p>
                        </div>
                        <div className="text-right">
                            <div className={`text-3xl font-black tabular-nums ${isDefeated ? 'text-green-400' : 'text-white'}`}>
                                {(progress).toFixed(1)}%
                            </div>
                            <div className="text-[10px] text-red-400 font-bold uppercase tracking-widest">
                                Defeated
                            </div>
                        </div>
                    </div>

                    {isDefeated ? (
                        <div className="bg-gradient-to-r from-yellow-500/20 via-green-500/20 to-transparent border border-yellow-500/50 rounded-xl p-4 mb-6 animate-pulse">
                            <div className="flex justify-between items-start">
                                <div>
                                    <div className="text-lg font-black text-yellow-400 uppercase tracking-widest mb-1 flex items-center gap-2">
                                        <span>🏆</span> Boss Slain!
                                    </div>
                                    <div className="text-xs text-green-300">
                                        {currentBoss.name} has been defeated. All participating raid members receive +2000 XP!
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowSlayAnimation(true)}
                                    className="px-3 py-1.5 bg-yellow-500 hover:bg-yellow-400 text-slate-950 font-black text-xs uppercase tracking-wider rounded-lg shadow-md transition-all active:scale-95 flex items-center gap-1.5 shrink-0 ml-3"
                                >
                                    <span>🎬</span> Replay
                                </button>
                            </div>
                        </div>
                    ) : (
                        <>
                            {/* Health Bar */}
                            <div className="h-4 bg-black/50 rounded-full overflow-hidden border border-white/5 mb-2 relative">
                                <div
                                    className="h-full bg-gradient-to-r from-red-600 via-orange-500 to-red-500 transition-all duration-1000 ease-out relative"
                                    style={{ width: `${progress}%` }}
                                >
                                    <div className="absolute inset-0 bg-white/20 animate-pulse"></div>
                                </div>
                            </div>

                            <div className="flex justify-between text-xs font-mono font-bold text-red-200/50 mb-6 border-b border-white/5 pb-4">
                                <span>{totalDamage.toLocaleString()} DMG Dealt</span>
                                <span>{remaining.toLocaleString()} HP Remaining</span>
                            </div>
                        </>
                    )}

                    {/* Contributors List - Merged Inside */}
                    <div className="space-y-2">
                        <div className="flex justify-between items-end px-1 mb-2">
                            <div className="text-[10px] uppercase tracking-widest text-red-300/70 font-bold">Raid Party</div>
                            <div className="text-[9px] text-yellow-500 font-bold uppercase tracking-wide border border-yellow-500/30 px-2 py-0.5 rounded bg-yellow-500/10">
                                Victory Reward: +2000 XP (All)
                            </div>
                        </div>

                        {contributors.map((c, i) => (
                            <div key={i} className="flex items-center justify-between p-2.5 bg-black/40 border border-white/5 rounded-lg backdrop-blur-md">
                                <div className="flex items-center gap-3">
                                    <div className={`w-5 h-5 rounded flex items-center justify-center text-[10px] font-bold ${i === 0 ? 'bg-yellow-500/20 text-yellow-500' :
                                        i === 1 ? 'bg-slate-400/20 text-slate-400' :
                                            i === 2 ? 'bg-orange-700/20 text-orange-700' : 'text-slate-600'
                                        }`}>
                                        {i + 1}
                                    </div>
                                    <div>
                                        <div className={`text-xs font-bold leading-tight ${c.isMe ? 'text-blue-400' : 'text-slate-300'}`}>
                                            {c.name}
                                        </div>
                                        <div className="text-[9px] text-slate-500 flex gap-2">
                                            <span>{c.hardSets} Sets</span>
                                            <span>{c.endurance} Pts</span>
                                        </div>
                                    </div>
                                </div>
                                <div className="text-right">
                                    <div className="text-xs font-black text-red-400">{c.damage}</div>
                                    <div className="text-[8px] text-slate-600 uppercase">DMG</div>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Slay Cinema Modal */}
            {isDefeated && showSlayAnimation && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-md animate-fade-in">
                    <div className="relative w-full max-w-lg">
                        <button
                            onClick={() => setShowSlayAnimation(false)}
                            className="absolute -top-10 right-0 text-white/70 hover:text-white text-xs font-bold uppercase tracking-widest flex items-center gap-1 bg-white/10 px-3 py-1 rounded-full border border-white/10"
                        >
                            ✕ Close Cinema
                        </button>
                        <RaidBossSlayAnimation
                            boss={activeBoss}
                            xpReward={2000}
                            isStandalone={true}
                            autoStart={true}
                        />
                    </div>
                </div>
            )}
        </div>
    );
}
