/**
 * AvatarStudioLab.jsx
 * Standalone Sims-esque Character Designer and Wardrobe Studio.
 * Completely decoupled from production workflows so you can experiment, test,
 * and refine without impacting app releases.
 */

import React, { useState, useMemo, useEffect } from 'react';
import { AvatarRenderer } from '../Avatar/AvatarRenderer.jsx';
import {
    ITEM_CATALOG,
    SKIN_TONES,
    HAIR_COLORS,
    HAIR_STYLES,
    FACIAL_HAIR_STYLES,
    MUSCLE_DEFINITIONS,
    DYE_PALETTES,
    DEFAULT_AVATAR_CONFIG,
    getPlateCountForWeight
} from '../../utils/avatar/avatarConstants.js';
import { evaluateAllCatalogItems } from '../../utils/avatar/unlockEngine.js';
import { getSavedAvatarConfig, saveAvatarConfig } from '../../utils/avatar/avatarStore.js';

const STAGE_METADATA = [
    { id: 1, name: 'Skinny Lifter', sub: 'Baseline build', width: 140, file: 'stage_1_skinny' },
    { id: 2, name: 'Athletic Builder', sub: 'Visible cuts & v-taper', width: 192, file: 'stage_2_athletic' },
    { id: 3, name: 'Bodybuilder', sub: 'Ronnie Coleman tier mass', width: 254, file: 'stage_3_bodybuilder' },
    { id: 4, name: 'Freak Ogre', sub: 'Superhuman mass monster', width: 351, file: 'stage_4_ogre' }
];

const PRE_RENDERED_ANIMATIONS = [
    {
        id: 'silhouette_nonlinear',
        title: 'Onyx Silhouette - Nonlinear Smoothstep',
        desc: 'Cubic acceleration/deceleration between keyframe silhouettes',
        webp: '/assets/avatars/silhouette_morph_nonlinear.webp',
        gif: '/assets/avatars/silhouette_morph_nonlinear.gif',
        easing: 'Smoothstep (3t² - 2t³)',
        style: 'Silhouette'
    },
    {
        id: 'silhouette_linear',
        title: 'Onyx Silhouette - Linear Constant Velocity',
        desc: 'Direct constant-rate interpolation across all 4 keyframe silhouettes',
        webp: '/assets/avatars/silhouette_morph_linear.webp',
        gif: '/assets/avatars/silhouette_morph_linear.gif',
        easing: 'Linear (t)',
        style: 'Silhouette'
    },
    {
        id: 'physique_nonlinear',
        title: '16-Bit Pixel Art - Nonlinear Smoothstep',
        desc: 'Full-color muscular progression with smoothstep ease-in-out',
        webp: '/assets/avatars/physique_morph_nonlinear.webp',
        gif: '/assets/avatars/physique_morph_nonlinear.gif',
        easing: 'Smoothstep (3t² - 2t³)',
        style: 'Full Color 16-Bit'
    },
    {
        id: 'physique_linear',
        title: '16-Bit Pixel Art - Linear Constant Velocity',
        desc: 'Full-color muscular progression with linear velocity',
        webp: '/assets/avatars/physique_morph_linear.webp',
        gif: '/assets/avatars/physique_morph_linear.gif',
        easing: 'Linear (t)',
        style: 'Full Color 16-Bit'
    }
];

export default function AvatarStudioLab({ onBack = null }) {
    // 1. Current Avatar Configuration
    const [avatarConfig, setAvatarConfig] = useState(() => getSavedAvatarConfig());

    // 2. Active Customization Category
    const [activeTab, setActiveTab] = useState('morph'); // 'morph' | 'identity' | 'tops' | 'bottoms' | 'shoes' | 'gear' | 'head' | 'aura' | 'dyes' | 'sim'

    // 2b. Morph & Silhouette Interpolation Studio State
    const [morphStage, setMorphStage] = useState(1.0); // 1.00 to 4.00
    const [morphEasing, setMorphEasing] = useState('nonlinear'); // 'linear' | 'nonlinear'
    const [morphViewMode, setMorphViewMode] = useState('silhouette'); // 'silhouette' | 'color' | 'animation_view'
    const [selectedAnimKey, setSelectedAnimKey] = useState('silhouette_nonlinear');
    const [isMorphPlaying, setIsMorphPlaying] = useState(false);
    const [morphSpeed, setMorphSpeed] = useState(1.0);
    const [pingPongDir, setPingPongDir] = useState(1);

    // Auto-cycle playback loop for live morph preview
    useEffect(() => {
        if (!isMorphPlaying) return;
        const interval = setInterval(() => {
            setMorphStage((prev) => {
                let next = prev + pingPongDir * 0.02 * morphSpeed;
                if (next >= 4.0) {
                    next = 4.0;
                    setPingPongDir(-1);
                } else if (next <= 1.0) {
                    next = 1.0;
                    setPingPongDir(1);
                }
                return Math.round(next * 100) / 100;
            });
        }, 25);
        return () => clearInterval(interval);
    }, [isMorphPlaying, pingPongDir, morphSpeed]);

    // Live mathematical morph calculations
    const morphData = useMemo(() => {
        const stageClamped = Math.min(4.0, Math.max(1.0, morphStage));
        const k = Math.min(3, Math.floor(stageClamped));
        const p = stageClamped >= 4.0 ? 0 : stageClamped - k;
        const stageA = stageClamped >= 4.0 ? 4 : k;
        const stageB = stageClamped >= 4.0 ? 4 : k + 1;

        // Smoothstep: 3t^2 - 2t^3 vs Linear: t
        const alpha = morphEasing === 'nonlinear'
            ? p * p * (3 - 2 * p)
            : p;

        const metaA = STAGE_METADATA[stageA - 1];
        const metaB = STAGE_METADATA[stageB - 1];
        const wA = metaA.width;
        const wB = metaB.width;

        // Horizontal coordinate scaling relative to anchor centerline
        const scaleA = stageA === stageB ? 1.0 : 1.0 + alpha * ((wB / wA) - 1.0);
        const scaleB = stageA === stageB ? 1.0 : (wA / wB) + alpha * (1.0 - (wA / wB));
        const opacityA = stageA === stageB ? 1.0 : 1.0 - alpha;
        const opacityB = stageA === stageB ? 0.0 : alpha;
        const interpolatedWidth = Math.round(wA * (1.0 - alpha) + wB * alpha);

        const suffix = morphViewMode === 'silhouette' ? '_silhouette.png' : '.png';
        const srcA = `/assets/avatars/${metaA.file}${suffix}`;
        const srcB = `/assets/avatars/${metaB.file}${suffix}`;

        return {
            stageClamped,
            stageA,
            stageB,
            metaA,
            metaB,
            p,
            alpha,
            scaleA,
            scaleB,
            opacityA,
            opacityB,
            interpolatedWidth,
            srcA,
            srcB
        };
    }, [morphStage, morphEasing, morphViewMode]);

    // 3. Simulation Context (for testing unlocks and 1RM plates)
    const [simulatedStats, setSimulatedStats] = useState({
        e1rm: 140, // 3 plates (140kg)
        chestWorkouts: 30,
        legWorkouts: 45,
        latWorkouts: 20,
        coreWorkouts: 25,
        totalWorkouts: 60,
        level: 28,
        prestigeTier: 3,
        leagueTier: 'Gold',
        streakDays: 14
    });

    // 4. Notification feedback
    const [toastMessage, setToastMessage] = useState(null);

    const showToast = (msg) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage(null), 2500);
    };

    // Calculate dynamic catalog unlock status based on simulated user stats
    const catalogStatuses = useMemo(() => {
        return evaluateAllCatalogItems({
            muscleSessions: {
                chest: simulatedStats.chestWorkouts,
                quads: simulatedStats.legWorkouts,
                lats: simulatedStats.latWorkouts,
                core: simulatedStats.coreWorkouts
            },
            totalWorkouts: simulatedStats.totalWorkouts,
            level: simulatedStats.level,
            prestigeTier: simulatedStats.prestigeTier,
            leagueTier: simulatedStats.leagueTier,
            streakDays: simulatedStats.streakDays,
            e1rm: simulatedStats.e1rm
        });
    }, [simulatedStats]);

    // Handle equip / try-on
    const handleEquip = (slot, itemId) => {
        const updated = {
            ...avatarConfig,
            equipped: {
                ...avatarConfig.equipped,
                [slot]: itemId
            }
        };
        setAvatarConfig(updated);
        saveAvatarConfig(updated);
        showToast(`Equipped ${catalogStatuses[itemId]?.name || itemId}!`);
    };

    // Handle color dyes
    const handleColorChange = (key, value) => {
        const updated = {
            ...avatarConfig,
            colors: {
                ...avatarConfig.colors,
                [key]: value
            }
        };
        setAvatarConfig(updated);
        saveAvatarConfig(updated);
    };

    // Randomize Outfit (Sims Style!)
    const handleRandomize = () => {
        const randomItem = (arr) => arr[Math.floor(Math.random() * arr.length)];
        const randomSkin = randomItem(SKIN_TONES).id;
        const randomHair = randomItem(HAIR_STYLES).id;
        const randomHairColor = randomItem(HAIR_COLORS).id;
        const randomBeard = randomItem(FACIAL_HAIR_STYLES).id;
        const randomTop = randomItem(ITEM_CATALOG.tops).id;
        const randomBottom = randomItem(ITEM_CATALOG.bottoms).id;
        const randomShoes = randomItem(ITEM_CATALOG.shoes).id;
        const randomHead = randomItem(ITEM_CATALOG.head).id;
        const randomPalette = randomItem(DYE_PALETTES);

        const randomized = {
            ...avatarConfig,
            skinTone: randomSkin,
            hairStyle: randomHair,
            hairColor: randomHairColor,
            facialHair: randomBeard,
            equipped: {
                ...avatarConfig.equipped,
                top: randomTop,
                bottom: randomBottom,
                shoes: randomShoes,
                head: randomHead
            },
            colors: {
                ...avatarConfig.colors,
                topPrimary: randomPalette.primary,
                topSecondary: randomPalette.secondary,
                bottomPrimary: randomPalette.primary,
                bottomSecondary: randomPalette.secondary
            }
        };
        setAvatarConfig(randomized);
        saveAvatarConfig(randomized);
        showToast('🎲 Randomized new lifter look!');
    };

    // Reset to defaults
    const handleReset = () => {
        setAvatarConfig(DEFAULT_AVATAR_CONFIG);
        saveAvatarConfig(DEFAULT_AVATAR_CONFIG);
        showToast('Reset avatar to default.');
    };

    // Barbell details
    const plateTier = getPlateCountForWeight(simulatedStats.e1rm);

    return (
        <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans select-none">
            {/* Top Bar */}
            <div className="bg-slate-900 border-b border-white/10 px-4 py-3 flex items-center justify-between z-20">
                <div className="flex items-center gap-3">
                    {onBack && (
                        <button
                            onClick={onBack}
                            className="bg-white/5 hover:bg-white/10 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-300 border border-white/10 transition-all"
                        >
                            ← Back
                        </button>
                    )}
                    <div>
                        <div className="flex items-center gap-2">
                            <span className="text-xl">🏋️</span>
                            <h1 className="text-base font-black uppercase tracking-wider text-white">
                                Character Studio & Wardrobe
                            </h1>
                            <span className="bg-blue-600/30 text-blue-400 text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border border-blue-500/30">
                                2D Sandbox
                            </span>
                        </div>
                        <p className="text-[11px] text-slate-400">
                            Customizable fitness paper-doll with real workout & 1RM unlocks
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <a
                        href="/?lab=3d"
                        className="bg-gradient-to-r from-amber-500 to-red-600 hover:from-amber-400 hover:to-red-500 text-white text-xs font-bold px-3 py-2 rounded-xl border border-amber-400/30 shadow-lg shadow-amber-950 flex items-center gap-1.5 transition-all cursor-pointer no-underline"
                        title="Switch to 3D Equipment Lab"
                    >
                        <span>🏋️</span> 3D Equipment Studio
                    </a>
                    <button
                        onClick={handleRandomize}
                        className="bg-purple-600 hover:bg-purple-500 text-white text-xs font-bold px-3 py-2 rounded-xl border border-purple-400/30 shadow-lg shadow-purple-950 flex items-center gap-1.5 transition-all cursor-pointer"
                    >
                        <span>🎲</span> Randomize
                    </button>
                    <button
                        onClick={handleReset}
                        className="bg-white/5 hover:bg-white/10 text-slate-400 hover:text-white text-xs font-bold px-3 py-2 rounded-xl border border-white/10 transition-all cursor-pointer"
                    >
                        Reset
                    </button>
                </div>
            </div>

            {/* Toast Feedback */}
            {toastMessage && (
                <div className="fixed top-16 left-1/2 -translate-x-1/2 bg-blue-600 text-white text-xs font-bold px-4 py-2 rounded-full shadow-2xl shadow-blue-900 z-50 animate-bounce border border-blue-400/50">
                    {toastMessage}
                </div>
            )}

            {/* Main Studio Viewport */}
            <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
                {/* ----------------- LEFT STAGE: 2D AVATAR / MORPH PREVIEW ----------------- */}
                <div className="lg:w-1/2 bg-gradient-to-b from-slate-900 via-slate-950 to-black p-6 flex flex-col items-center justify-center relative border-b lg:border-b-0 lg:border-r border-white/10 overflow-hidden">
                    {/* Background gym grid ambience */}
                    <div className="absolute inset-0 bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px] opacity-40 pointer-events-none" />

                    {activeTab === 'morph' ? (
                        /* Dedicated Morph & Silhouette Viewport */
                        <div className="relative z-10 flex flex-col items-center w-full max-w-md">
                            {/* Mode & Stage Badge */}
                            <div className="flex items-center gap-2 mb-3 bg-black/60 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-white/10 shadow-lg">
                                <span className="inline-block w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                                <span className="text-[11px] font-mono font-black uppercase tracking-wider text-white">
                                    Stage {morphStage.toFixed(2)}
                                </span>
                                <span className="text-slate-500">•</span>
                                <span className="text-[10px] font-bold text-blue-400">
                                    {morphEasing === 'nonlinear' ? 'Smoothstep' : 'Linear'}
                                </span>
                                <span className="text-slate-500">•</span>
                                <span className="text-[10px] font-mono text-slate-400">
                                    {morphData.interpolatedWidth}px
                                </span>
                            </div>

                            {/* Center Pedestal Glow */}
                            <div className={`absolute w-72 h-72 rounded-full blur-3xl pointer-events-none transition-all duration-500 ${
                                morphViewMode === 'silhouette'
                                    ? 'bg-cyan-500/15'
                                    : 'bg-amber-500/15'
                            }`} />

                            {/* Viewport Canvas Container */}
                            <div className="relative w-[300px] h-[460px] flex items-end justify-center overflow-hidden">
                                {morphViewMode === 'animation_view' ? (
                                    /* Pre-rendered Animated WebP Loop */
                                    <div className="relative w-full h-full flex flex-col items-center justify-end">
                                        <img
                                            src={PRE_RENDERED_ANIMATIONS.find(a => a.id === selectedAnimKey)?.webp || '/assets/avatars/silhouette_morph_nonlinear.webp'}
                                            alt="Pre-rendered morph loop"
                                            className="h-[430px] w-auto object-contain drop-shadow-[0_10px_25px_rgba(0,0,0,0.8)]"
                                            style={{ imageRendering: 'pixelated' }}
                                        />
                                        <div className="absolute top-2 left-2 bg-black/70 border border-white/10 px-2 py-0.5 rounded text-[9px] font-mono text-cyan-300">
                                            Looping WebP
                                        </div>
                                    </div>
                                ) : (
                                    /* Realtime Interactive Dual-Layer Morph */
                                    <div className="relative w-full h-full flex items-end justify-center">
                                        {/* Layer A */}
                                        <img
                                            src={morphData.srcA}
                                            alt={`Stage ${morphData.stageA}`}
                                            className="absolute bottom-0 max-h-[430px] w-auto select-none pointer-events-none transition-opacity duration-75"
                                            style={{
                                                transform: `scaleX(${morphData.scaleA})`,
                                                opacity: morphData.opacityA,
                                                transformOrigin: '50% 100%',
                                                imageRendering: 'pixelated',
                                                filter: morphViewMode === 'silhouette'
                                                    ? 'drop-shadow(0 0 14px rgba(56, 189, 248, 0.4))'
                                                    : 'drop-shadow(0 10px 20px rgba(0,0,0,0.7))'
                                            }}
                                        />
                                        {/* Layer B */}
                                        <img
                                            src={morphData.srcB}
                                            alt={`Stage ${morphData.stageB}`}
                                            className="absolute bottom-0 max-h-[430px] w-auto select-none pointer-events-none transition-opacity duration-75"
                                            style={{
                                                transform: `scaleX(${morphData.scaleB})`,
                                                opacity: morphData.opacityB,
                                                transformOrigin: '50% 100%',
                                                imageRendering: 'pixelated',
                                                filter: morphViewMode === 'silhouette'
                                                    ? 'drop-shadow(0 0 14px rgba(56, 189, 248, 0.4))'
                                                    : 'drop-shadow(0 10px 20px rgba(0,0,0,0.7))'
                                            }}
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Contact Ground Shadow */}
                            <div className="w-64 h-5 bg-black/80 rounded-full blur-md -mt-1 opacity-90" />

                            {/* Quick Jump Keyframe Buttons */}
                            <div className="mt-4 grid grid-cols-4 gap-1.5 w-full">
                                {STAGE_METADATA.map((s) => {
                                    const isExact = Math.abs(morphStage - s.id) < 0.05;
                                    return (
                                        <button
                                            key={s.id}
                                            onClick={() => {
                                                setIsMorphPlaying(false);
                                                setMorphStage(s.id);
                                            }}
                                            className={`py-1.5 px-2 rounded-xl text-[10px] font-black transition-all cursor-pointer border flex flex-col items-center ${
                                                isExact
                                                    ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-900/50'
                                                    : 'bg-black/40 border-white/5 text-slate-400 hover:text-white hover:bg-white/5'
                                            }`}
                                        >
                                            <span>Stage {s.id}</span>
                                            <span className="text-[9px] font-normal opacity-70 truncate w-full text-center">
                                                {s.name.split(' ')[0]}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    ) : (
                        /* Original Avatar Viewport */
                        <>
                            {/* Pedestal Lighting */}
                            <div className="absolute w-72 h-72 rounded-full bg-blue-500/10 blur-3xl pointer-events-none" />

                            {/* Interactive Click Tip */}
                            <div className="text-[10px] text-slate-400 font-mono uppercase tracking-widest mb-3 bg-black/40 px-3 py-1 rounded-full border border-white/5">
                                Tip: Click body parts directly to switch tabs
                            </div>

                            {/* The Avatar */}
                            <div className="relative z-10 flex flex-col items-center">
                                <AvatarRenderer
                                    avatarConfig={{
                                        ...avatarConfig,
                                        simulated1RM: simulatedStats.e1rm
                                    }}
                                    size="xl"
                                    interactive={true}
                                    onBodyPartClick={(cat) => setActiveTab(cat)}
                                />

                                {/* Pedestal Shadow */}
                                <div className="w-52 h-6 bg-black/80 rounded-full blur-md -mt-2 opacity-80" />
                            </div>

                            {/* Dynamic Barbell e1RM Stats Card */}
                            {avatarConfig.equipped.back === 'back_barbell_dynamic' && (
                                <div className="mt-6 z-10 bg-slate-900/90 border border-white/10 rounded-2xl p-3 flex items-center gap-4 max-w-sm w-full shadow-xl">
                                    <div className="text-3xl">🏋️</div>
                                    <div className="flex-1 min-w-0">
                                        <div className="text-[10px] uppercase tracking-wider text-slate-400 font-bold">
                                            Dynamic Barbell (e1RM Driven)
                                        </div>
                                        <div className="text-xs font-black text-amber-400 truncate">
                                            {plateTier.label}
                                        </div>
                                        <div className="text-[10px] font-mono text-slate-400">
                                            {plateTier.platesPerSide} x 20kg plates per side ({simulatedStats.e1rm}kg e1RM)
                                        </div>
                                    </div>
                                </div>
                            )}
                        </>
                    )}
                </div>

                {/* ----------------- RIGHT PANEL: WARDROBE & CONTROLS ----------------- */}
                <div className="lg:w-1/2 flex flex-col bg-slate-900/60 overflow-hidden">
                    {/* Category Navigation Bar */}
                    <div className="flex items-center gap-1.5 p-2 bg-slate-900 border-b border-white/10 overflow-x-auto shrink-0">
                        {[
                            { id: 'morph', label: '🧬 Morph & Interpolation', highlight: true },
                            { id: 'identity', label: '👤 Identity' },
                            { id: 'tops', label: '👕 Tops' },
                            { id: 'bottoms', label: '👖 Bottoms' },
                            { id: 'shoes', label: '👟 Shoes' },
                            { id: 'gear', label: '🏋️ Belts & Gear' },
                            { id: 'head', label: '🧢 Headwear' },
                            { id: 'aura', label: '✨ Auras' },
                            { id: 'dyes', label: '🎨 Dyes' },
                            { id: 'sim', label: '🧪 Workout Sim' }
                        ].map((cat) => (
                            <button
                                key={cat.id}
                                onClick={() => setActiveTab(cat.id)}
                                className={`px-3 py-2 rounded-xl text-xs font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer flex items-center gap-1.5 ${
                                    activeTab === cat.id
                                        ? 'bg-blue-600 text-white shadow-md shadow-blue-900/50'
                                        : cat.highlight
                                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/20'
                                        : 'text-slate-400 hover:text-white hover:bg-white/5'
                                }`}
                            >
                                {cat.label}
                                {cat.highlight && activeTab !== cat.id && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                                )}
                            </button>
                        ))}
                    </div>

                    {/* Tab Content Drawer */}
                    <div className="flex-1 p-6 overflow-y-auto">
                        {/* 0. MORPH & SILHOUETTE INTERPOLATION */}
                        {activeTab === 'morph' && (
                            <div className="space-y-6">
                                {/* Header Intro */}
                                <div className="bg-gradient-to-r from-blue-900/40 via-cyan-900/30 to-slate-900 border border-blue-500/20 rounded-2xl p-4">
                                    <div className="flex items-center gap-2 mb-1">
                                        <span className="text-xl">🧬</span>
                                        <h3 className="text-sm font-black uppercase tracking-wider text-white">
                                            Physique Silhouette & Morph Engine
                                        </h3>
                                    </div>
                                    <p className="text-xs text-slate-300 leading-relaxed">
                                        High-resolution 16-bit cutouts with ground-pinned coordinates (<span className="font-mono text-cyan-300">Y=652px</span>), 
                                        centerline lock (<span className="font-mono text-cyan-300">X=220px</span>), and real-time linear / smoothstep coordinate scaling.
                                    </p>
                                </div>

                                {/* 1. Scrubbable Progression Slider */}
                                <div className="bg-black/30 border border-white/10 rounded-2xl p-4 space-y-4">
                                    <div className="flex items-center justify-between">
                                        <div>
                                            <div className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                                Physique Progress
                                            </div>
                                            <div className="text-lg font-black text-white flex items-center gap-2">
                                                <span>Stage {morphStage.toFixed(2)}</span>
                                                <span className="text-xs font-bold text-cyan-400 bg-cyan-950/60 px-2.5 py-0.5 rounded-full border border-cyan-500/30">
                                                    {morphData.stageA === morphData.stageB
                                                        ? morphData.metaA.name
                                                        : `${morphData.metaA.name.split(' ')[0]} → ${morphData.metaB.name.split(' ')[0]} (${Math.round(morphData.p * 100)}%)`}
                                                </span>
                                            </div>
                                        </div>

                                        {/* Playback Controls */}
                                        <div className="flex items-center gap-2">
                                            <button
                                                onClick={() => setIsMorphPlaying(!isMorphPlaying)}
                                                className={`px-3 py-1.5 rounded-xl text-xs font-black uppercase tracking-wider transition-all flex items-center gap-1.5 cursor-pointer border ${
                                                    isMorphPlaying
                                                        ? 'bg-amber-600 border-amber-400 text-white shadow-lg shadow-amber-950 animate-pulse'
                                                        : 'bg-emerald-600 border-emerald-400 text-white shadow-lg shadow-emerald-950 hover:bg-emerald-500'
                                                }`}
                                            >
                                                <span>{isMorphPlaying ? '⏸ Pause' : '▶ Auto-Morph'}</span>
                                            </button>

                                            <div className="flex bg-black/40 border border-white/10 rounded-xl p-0.5">
                                                {[0.5, 1.0, 2.0].map((spd) => (
                                                    <button
                                                        key={spd}
                                                        onClick={() => setMorphSpeed(spd)}
                                                        className={`px-2 py-1 rounded-lg text-[10px] font-bold font-mono transition-all cursor-pointer ${
                                                            morphSpeed === spd
                                                                ? 'bg-blue-600 text-white'
                                                                : 'text-slate-400 hover:text-white'
                                                        }`}
                                                    >
                                                        {spd}x
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Continuous Scrubbing Range */}
                                    <div className="space-y-1">
                                        <input
                                            type="range"
                                            min="1.0"
                                            max="4.0"
                                            step="0.01"
                                            value={morphStage}
                                            onChange={(e) => {
                                                setIsMorphPlaying(false);
                                                setMorphStage(parseFloat(e.target.value));
                                            }}
                                            className="w-full accent-cyan-400 cursor-pointer h-2 bg-slate-800 rounded-lg appearance-none"
                                        />
                                        <div className="flex justify-between text-[10px] font-mono font-bold text-slate-400 pt-1">
                                            <span className={morphStage <= 1.5 ? 'text-cyan-400' : ''}>1. Skinny (140px)</span>
                                            <span className={morphStage > 1.5 && morphStage <= 2.5 ? 'text-cyan-400' : ''}>2. Athletic (192px)</span>
                                            <span className={morphStage > 2.5 && morphStage <= 3.5 ? 'text-cyan-400' : ''}>3. Bodybuilder (254px)</span>
                                            <span className={morphStage > 3.5 ? 'text-cyan-400' : ''}>4. Freak Ogre (351px)</span>
                                        </div>
                                    </div>
                                </div>

                                {/* 2. View Mode & Easing Algorithm */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                    {/* View Mode */}
                                    <div className="bg-black/30 border border-white/10 rounded-2xl p-4">
                                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
                                            Visual Mode
                                        </div>
                                        <div className="grid grid-cols-3 gap-1.5">
                                            {[
                                                { id: 'silhouette', label: '👤 Silhouette', desc: 'Onyx Cutout' },
                                                { id: 'color', label: '🎨 16-Bit Art', desc: 'Full Color' },
                                                { id: 'animation_view', label: '🎞️ WebP Loop', desc: 'Pre-rendered' }
                                            ].map((m) => (
                                                <button
                                                    key={m.id}
                                                    onClick={() => setMorphViewMode(m.id)}
                                                    className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                                                        morphViewMode === m.id
                                                            ? 'bg-blue-600 border-blue-400 text-white shadow-md'
                                                            : 'bg-black/40 border-white/5 text-slate-400 hover:bg-white/5'
                                                    }`}
                                                >
                                                    <div className="text-[11px] font-bold">{m.label}</div>
                                                    <div className="text-[9px] opacity-70">{m.desc}</div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>

                                    {/* Easing Algorithm */}
                                    <div className="bg-black/30 border border-white/10 rounded-2xl p-4">
                                        <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
                                            Interpolation Curve
                                        </div>
                                        <div className="grid grid-cols-2 gap-1.5">
                                            {[
                                                { id: 'nonlinear', label: '🌊 Nonlinear', sub: '3t² - 2t³ (Smoothstep)' },
                                                { id: 'linear', label: '📐 Linear', sub: 't (Constant rate)' }
                                            ].map((e) => (
                                                <button
                                                    key={e.id}
                                                    onClick={() => setMorphEasing(e.id)}
                                                    className={`p-2 rounded-xl border text-center transition-all cursor-pointer ${
                                                        morphEasing === e.id
                                                            ? 'bg-cyan-600 border-cyan-400 text-white shadow-md'
                                                            : 'bg-black/40 border-white/5 text-slate-400 hover:bg-white/5'
                                                    }`}
                                                >
                                                    <div className="text-[11px] font-bold">{e.label}</div>
                                                    <div className="text-[9px] opacity-70">{e.sub}</div>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                </div>

                                {/* 3. Keyframe Showcase (The 4 Cutout Milestones) */}
                                <div>
                                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-3 flex items-center justify-between">
                                        <span>Cutout Keyframe Stages (Standardized 440×680 Canvas)</span>
                                        <span className="text-cyan-400 font-mono">Feet Y: 652px | Center X: 220px</span>
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                        {STAGE_METADATA.map((s) => {
                                            const isSelected = Math.abs(morphStage - s.id) < 0.05;
                                            const silSrc = `/assets/avatars/${s.file}_silhouette.png`;
                                            const colSrc = `/assets/avatars/${s.file}.png`;
                                            return (
                                                <div
                                                    key={s.id}
                                                    onClick={() => {
                                                        setIsMorphPlaying(false);
                                                        setMorphStage(s.id);
                                                    }}
                                                    className={`p-3 rounded-2xl border transition-all cursor-pointer flex flex-col items-center justify-between group ${
                                                        isSelected
                                                            ? 'bg-blue-900/30 border-blue-400 ring-2 ring-blue-500/40 shadow-xl'
                                                            : 'bg-black/30 border-white/10 hover:border-white/20'
                                                    }`}
                                                >
                                                    {/* Thumbnail preview */}
                                                    <div className="w-full h-28 flex items-end justify-center relative overflow-hidden bg-slate-950/80 rounded-xl p-1 mb-2">
                                                        <img
                                                            src={morphViewMode === 'silhouette' ? silSrc : colSrc}
                                                            alt={s.name}
                                                            className="h-full w-auto object-contain transition-transform group-hover:scale-105"
                                                            style={{ imageRendering: 'pixelated' }}
                                                        />
                                                    </div>
                                                    <div className="text-center w-full">
                                                        <div className="text-xs font-black text-white leading-tight">
                                                            Stage {s.id}
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 font-bold truncate">
                                                            {s.name}
                                                        </div>
                                                        <div className="text-[9px] font-mono text-cyan-400 mt-1">
                                                            Width: {s.width}px
                                                        </div>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* 4. Pre-rendered Animated Assets Gallery */}
                                <div className="space-y-3">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-[10px] font-black uppercase tracking-wider text-slate-400">
                                            Pre-Rendered Animations (WebP & GIF)
                                        </h4>
                                        <span className="text-[10px] text-slate-400 font-mono">80 frames • 14 fps</span>
                                    </div>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                        {PRE_RENDERED_ANIMATIONS.map((anim) => {
                                            const isSelected = morphViewMode === 'animation_view' && selectedAnimKey === anim.id;
                                            return (
                                                <div
                                                    key={anim.id}
                                                    className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                                                        isSelected
                                                            ? 'bg-blue-900/30 border-blue-400 shadow-xl shadow-blue-950/50'
                                                            : 'bg-black/30 border-white/10 hover:border-white/20'
                                                    }`}
                                                >
                                                    <div>
                                                        <div className="flex items-center justify-between mb-1.5">
                                                            <span className="text-[9px] font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-950/80 text-cyan-300 border border-cyan-500/30">
                                                                {anim.easing}
                                                            </span>
                                                            <span className="text-[9px] font-mono text-slate-400">
                                                                {anim.style}
                                                            </span>
                                                        </div>
                                                        <div className="text-xs font-black text-white mb-1">
                                                            {anim.title}
                                                        </div>
                                                        <div className="text-[10px] text-slate-400 leading-snug mb-3">
                                                            {anim.desc}
                                                        </div>
                                                    </div>

                                                    <div className="flex gap-2 pt-2 border-t border-white/5">
                                                        <button
                                                            onClick={() => {
                                                                setSelectedAnimKey(anim.id);
                                                                setMorphViewMode('animation_view');
                                                            }}
                                                            className={`flex-1 py-1.5 rounded-xl text-[10px] font-black uppercase tracking-wider transition-all cursor-pointer ${
                                                                isSelected
                                                                    ? 'bg-blue-600 text-white'
                                                                    : 'bg-white/10 hover:bg-white/20 text-slate-200'
                                                            }`}
                                                        >
                                                            {isSelected ? '✓ Viewing' : 'Preview WebP'}
                                                        </button>
                                                        <a
                                                            href={anim.gif}
                                                            download
                                                            className="px-2.5 py-1.5 rounded-xl text-[10px] font-mono font-bold bg-white/5 hover:bg-white/10 text-slate-300 border border-white/10 transition-all flex items-center gap-1"
                                                            title="Download GIF"
                                                        >
                                                            GIF ↓
                                                        </a>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                {/* 5. Mathematical Interpolation Readout */}
                                <div className="bg-slate-900/90 border border-white/10 rounded-2xl p-4 font-mono text-[11px] space-y-2">
                                    <div className="text-[10px] font-black uppercase tracking-wider text-slate-400 mb-2">
                                        Realtime Morph Math Diagnostics
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        <div className="bg-black/40 p-2 rounded-xl border border-white/5">
                                            <div className="text-[9px] text-slate-400">Active Interval</div>
                                            <div className="text-xs font-bold text-white">Stage {morphData.stageA} → {morphData.stageB}</div>
                                        </div>
                                        <div className="bg-black/40 p-2 rounded-xl border border-white/5">
                                            <div className="text-[9px] text-slate-400">Raw Progress (t)</div>
                                            <div className="text-xs font-bold text-cyan-300">{morphData.p.toFixed(3)}</div>
                                        </div>
                                        <div className="bg-black/40 p-2 rounded-xl border border-white/5">
                                            <div className="text-[9px] text-slate-400">Eased Factor (α)</div>
                                            <div className="text-xs font-bold text-emerald-300">{morphData.alpha.toFixed(3)}</div>
                                        </div>
                                        <div className="bg-black/40 p-2 rounded-xl border border-white/5">
                                            <div className="text-[9px] text-slate-400">Target Width</div>
                                            <div className="text-xs font-bold text-amber-300">{morphData.interpolatedWidth}px</div>
                                        </div>
                                    </div>
                                    <div className="text-[10px] text-slate-400 pt-1 border-t border-white/5 flex flex-wrap gap-x-4 gap-y-1">
                                        <span>Scale A: <strong className="text-slate-200">{morphData.scaleA.toFixed(3)}</strong></span>
                                        <span>Scale B: <strong className="text-slate-200">{morphData.scaleB.toFixed(3)}</strong></span>
                                        <span>Opacity A: <strong className="text-slate-200">{Math.round(morphData.opacityA * 100)}%</strong></span>
                                        <span>Opacity B: <strong className="text-slate-200">{Math.round(morphData.opacityB * 100)}%</strong></span>
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 1. IDENTITY & BODY ATTRIBUTES */}
                        {activeTab === 'identity' && (
                            <div className="space-y-6">
                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Physique Silhouette
                                    </h3>
                                    <div className="grid grid-cols-2 gap-2">
                                        {['masculine', 'feminine'].map((g) => (
                                            <button
                                                key={g}
                                                onClick={() => {
                                                    const updated = { ...avatarConfig, gender: g };
                                                    setAvatarConfig(updated);
                                                    saveAvatarConfig(updated);
                                                }}
                                                className={`p-3 rounded-xl border text-xs font-bold capitalize transition-all cursor-pointer ${
                                                    avatarConfig.gender === g
                                                        ? 'bg-blue-600 border-blue-400 text-white shadow-lg shadow-blue-950'
                                                        : 'bg-black/30 border-white/5 text-slate-400 hover:bg-white/5'
                                                }`}
                                            >
                                                {g === 'masculine' ? '🏋️‍♂️ Masculine V-Taper' : '🏋️‍♀️ Feminine Athletic'}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Muscular Definition
                                    </h3>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {MUSCLE_DEFINITIONS.map((m) => (
                                            <button
                                                key={m.id}
                                                onClick={() => {
                                                    const updated = { ...avatarConfig, muscleDefinition: m.id };
                                                    setAvatarConfig(updated);
                                                    saveAvatarConfig(updated);
                                                }}
                                                className={`p-2.5 rounded-xl border text-[11px] font-bold transition-all text-center cursor-pointer ${
                                                    avatarConfig.muscleDefinition === m.id
                                                        ? 'bg-blue-600 border-blue-400 text-white'
                                                        : 'bg-black/30 border-white/5 text-slate-400 hover:bg-white/5'
                                                }`}
                                            >
                                                {m.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Skin Tone
                                    </h3>
                                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                        {SKIN_TONES.map((s) => (
                                            <button
                                                key={s.id}
                                                onClick={() => {
                                                    const updated = { ...avatarConfig, skinTone: s.id };
                                                    setAvatarConfig(updated);
                                                    saveAvatarConfig(updated);
                                                }}
                                                className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                                                    avatarConfig.skinTone === s.id
                                                        ? 'border-blue-400 ring-2 ring-blue-500/50 bg-white/10'
                                                        : 'border-white/10 bg-black/20 hover:border-white/20'
                                                }`}
                                            >
                                                <span className="w-7 h-7 rounded-full shadow-inner" style={{ backgroundColor: s.hex }} />
                                                <span className="text-[10px] text-slate-300 font-bold truncate w-full text-center">
                                                    {s.name}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Hairstyle
                                    </h3>
                                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                                        {HAIR_STYLES.map((h) => (
                                            <button
                                                key={h.id}
                                                onClick={() => {
                                                    const updated = { ...avatarConfig, hairStyle: h.id };
                                                    setAvatarConfig(updated);
                                                    saveAvatarConfig(updated);
                                                }}
                                                className={`p-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer ${
                                                    avatarConfig.hairStyle === h.id
                                                        ? 'bg-blue-600 border-blue-400 text-white'
                                                        : 'bg-black/30 border-white/5 text-slate-400 hover:bg-white/5'
                                                }`}
                                            >
                                                {h.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Hair Color
                                    </h3>
                                    <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                                        {HAIR_COLORS.map((hc) => (
                                            <button
                                                key={hc.id}
                                                onClick={() => {
                                                    const updated = { ...avatarConfig, hairColor: hc.id };
                                                    setAvatarConfig(updated);
                                                    saveAvatarConfig(updated);
                                                }}
                                                className={`p-2 rounded-xl border flex flex-col items-center gap-1.5 transition-all cursor-pointer ${
                                                    avatarConfig.hairColor === hc.id
                                                        ? 'border-blue-400 ring-2 ring-blue-500/50 bg-white/10'
                                                        : 'border-white/10 bg-black/20 hover:border-white/20'
                                                }`}
                                            >
                                                <span className="w-6 h-6 rounded-full border border-white/20 shadow-inner" style={{ backgroundColor: hc.hex }} />
                                                <span className="text-[9px] text-slate-300 font-bold truncate w-full text-center">
                                                    {hc.name}
                                                </span>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Facial Hair
                                    </h3>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                        {FACIAL_HAIR_STYLES.map((f) => (
                                            <button
                                                key={f.id}
                                                onClick={() => {
                                                    const updated = { ...avatarConfig, facialHair: f.id };
                                                    setAvatarConfig(updated);
                                                    saveAvatarConfig(updated);
                                                }}
                                                className={`p-2.5 rounded-xl border text-xs font-bold transition-all text-center cursor-pointer ${
                                                    avatarConfig.facialHair === f.id
                                                        ? 'bg-blue-600 border-blue-400 text-white'
                                                        : 'bg-black/30 border-white/5 text-slate-400 hover:bg-white/5'
                                                }`}
                                            >
                                                {f.name}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 2. TOPS (Torso / Chest / Back) */}
                        {activeTab === 'tops' && (
                            <WardrobeGrid
                                slot="top"
                                items={ITEM_CATALOG.tops}
                                catalogStatuses={catalogStatuses}
                                equippedId={avatarConfig.equipped.top}
                                onEquip={(id) => handleEquip('top', id)}
                            />
                        )}

                        {/* 3. BOTTOMS (Legs / Quads / Hamstrings) */}
                        {activeTab === 'bottoms' && (
                            <WardrobeGrid
                                slot="bottom"
                                items={ITEM_CATALOG.bottoms}
                                catalogStatuses={catalogStatuses}
                                equippedId={avatarConfig.equipped.bottom}
                                onEquip={(id) => handleEquip('bottom', id)}
                            />
                        )}

                        {/* 4. SHOES */}
                        {activeTab === 'shoes' && (
                            <WardrobeGrid
                                slot="shoes"
                                items={ITEM_CATALOG.shoes}
                                catalogStatuses={catalogStatuses}
                                equippedId={avatarConfig.equipped.shoes}
                                onEquip={(id) => handleEquip('shoes', id)}
                            />
                        )}

                        {/* 5. GEAR & BELTS */}
                        {activeTab === 'gear' && (
                            <div className="space-y-6">
                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Lifting Belts
                                    </h3>
                                    <WardrobeGrid
                                        slot="belt"
                                        items={ITEM_CATALOG.belt}
                                        catalogStatuses={catalogStatuses}
                                        equippedId={avatarConfig.equipped.belt}
                                        onEquip={(id) => handleEquip('belt', id)}
                                    />
                                </div>
                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Accessories & Wraps
                                    </h3>
                                    <WardrobeGrid
                                        slot="accessory"
                                        items={ITEM_CATALOG.accessory}
                                        catalogStatuses={catalogStatuses}
                                        equippedId={avatarConfig.equipped.accessory}
                                        onEquip={(id) => handleEquip('accessory', id)}
                                    />
                                </div>
                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-3">
                                        Back Gear
                                    </h3>
                                    <WardrobeGrid
                                        slot="back"
                                        items={ITEM_CATALOG.back}
                                        catalogStatuses={catalogStatuses}
                                        equippedId={avatarConfig.equipped.back}
                                        onEquip={(id) => handleEquip('back', id)}
                                    />
                                </div>
                            </div>
                        )}

                        {/* 6. HEADWEAR */}
                        {activeTab === 'head' && (
                            <WardrobeGrid
                                slot="head"
                                items={ITEM_CATALOG.head}
                                catalogStatuses={catalogStatuses}
                                equippedId={avatarConfig.equipped.head}
                                onEquip={(id) => handleEquip('head', id)}
                            />
                        )}

                        {/* 7. AURAS */}
                        {activeTab === 'aura' && (
                            <WardrobeGrid
                                slot="aura"
                                items={ITEM_CATALOG.aura}
                                catalogStatuses={catalogStatuses}
                                equippedId={avatarConfig.equipped.aura}
                                onEquip={(id) => handleEquip('aura', id)}
                            />
                        )}

                        {/* 8. DYE PALETTES & COLORWAYS */}
                        {activeTab === 'dyes' && (
                            <div className="space-y-6">
                                <div>
                                    <h3 className="text-xs font-black uppercase tracking-wider text-slate-400 mb-2">
                                        Quick Outfit Themes
                                    </h3>
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                        {DYE_PALETTES.map((d) => (
                                            <button
                                                key={d.id}
                                                onClick={() => {
                                                    const updated = {
                                                        ...avatarConfig,
                                                        colors: {
                                                            ...avatarConfig.colors,
                                                            topPrimary: d.primary,
                                                            topSecondary: d.accent,
                                                            bottomPrimary: d.secondary,
                                                            bottomSecondary: d.accent
                                                        }
                                                    };
                                                    setAvatarConfig(updated);
                                                    saveAvatarConfig(updated);
                                                    showToast(`Applied ${d.name} dye!`);
                                                }}
                                                className="p-3 rounded-xl border border-white/10 bg-black/30 hover:bg-white/5 flex items-center justify-between cursor-pointer transition-all"
                                            >
                                                <span className="text-xs font-bold text-white">{d.name}</span>
                                                <div className="flex gap-1.5">
                                                    <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: d.primary }} />
                                                    <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: d.secondary }} />
                                                    <span className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: d.accent }} />
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-white/10">
                                    <div>
                                        <label className="text-[11px] font-bold text-slate-300 block mb-1.5">
                                            Top Fabric Primary Color
                                        </label>
                                        <input
                                            type="color"
                                            value={avatarConfig.colors?.topPrimary || '#18181b'}
                                            onChange={(e) => handleColorChange('topPrimary', e.target.value)}
                                            className="w-full h-10 rounded-lg cursor-pointer bg-transparent border border-white/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold text-slate-300 block mb-1.5">
                                            Top Accent / Trim Color
                                        </label>
                                        <input
                                            type="color"
                                            value={avatarConfig.colors?.topSecondary || '#3b82f6'}
                                            onChange={(e) => handleColorChange('topSecondary', e.target.value)}
                                            className="w-full h-10 rounded-lg cursor-pointer bg-transparent border border-white/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold text-slate-300 block mb-1.5">
                                            Bottom Fabric Primary Color
                                        </label>
                                        <input
                                            type="color"
                                            value={avatarConfig.colors?.bottomPrimary || '#27272a'}
                                            onChange={(e) => handleColorChange('bottomPrimary', e.target.value)}
                                            className="w-full h-10 rounded-lg cursor-pointer bg-transparent border border-white/20"
                                        />
                                    </div>
                                    <div>
                                        <label className="text-[11px] font-bold text-slate-300 block mb-1.5">
                                            Bottom Accent / Stripe Color
                                        </label>
                                        <input
                                            type="color"
                                            value={avatarConfig.colors?.bottomSecondary || '#3b82f6'}
                                            onChange={(e) => handleColorChange('bottomSecondary', e.target.value)}
                                            className="w-full h-10 rounded-lg cursor-pointer bg-transparent border border-white/20"
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* 9. WORKOUT SIMULATOR (Test Unlocks Live!) */}
                        {activeTab === 'sim' && (
                            <div className="space-y-6 bg-black/40 p-4 rounded-2xl border border-white/10">
                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-xs font-bold text-white uppercase tracking-wider">
                                            Simulated e1RM (Squat / Deadlift): {simulatedStats.e1rm} kg
                                        </label>
                                        <span className="text-[11px] font-mono text-amber-400 font-bold">
                                            {plateTier.label}
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="20"
                                        max="300"
                                        step="10"
                                        value={simulatedStats.e1rm}
                                        onChange={(e) => setSimulatedStats({ ...simulatedStats, e1rm: Number(e.target.value) })}
                                        className="w-full accent-blue-500 cursor-pointer"
                                    />
                                    <div className="flex justify-between text-[10px] text-slate-500 font-mono">
                                        <span>20kg (Empty)</span>
                                        <span>60kg (1 Pl)</span>
                                        <span>100kg (2 Pl)</span>
                                        <span>140kg (3 Pl)</span>
                                        <span>220kg (5 Pl)</span>
                                        <span>260kg+ (6 Pl)</span>
                                    </div>
                                </div>

                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-xs font-bold text-white uppercase tracking-wider">
                                            Leg Workouts Logged: {simulatedStats.legWorkouts}
                                        </label>
                                        <span className="text-[10px] text-slate-400">
                                            (Unlocks Titan Greaves at 80)
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="120"
                                        value={simulatedStats.legWorkouts}
                                        onChange={(e) => setSimulatedStats({ ...simulatedStats, legWorkouts: Number(e.target.value) })}
                                        className="w-full accent-blue-500 cursor-pointer"
                                    />
                                </div>

                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-xs font-bold text-white uppercase tracking-wider">
                                            Chest Workouts Logged: {simulatedStats.chestWorkouts}
                                        </label>
                                        <span className="text-[10px] text-slate-400">
                                            (Unlocks Steel Cuirass at 80)
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="100"
                                        value={simulatedStats.chestWorkouts}
                                        onChange={(e) => setSimulatedStats({ ...simulatedStats, chestWorkouts: Number(e.target.value) })}
                                        className="w-full accent-blue-500 cursor-pointer"
                                    />
                                </div>

                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-xs font-bold text-white uppercase tracking-wider">
                                            Back / Lat Workouts Logged: {simulatedStats.latWorkouts}
                                        </label>
                                        <span className="text-[10px] text-slate-400">
                                            (Unlocks Dragon Cloak at 60)
                                        </span>
                                    </div>
                                    <input
                                        type="range"
                                        min="0"
                                        max="100"
                                        value={simulatedStats.latWorkouts}
                                        onChange={(e) => setSimulatedStats({ ...simulatedStats, latWorkouts: Number(e.target.value) })}
                                        className="w-full accent-blue-500 cursor-pointer"
                                    />
                                </div>

                                <div>
                                    <div className="flex justify-between items-center mb-1">
                                        <label className="text-xs font-bold text-white uppercase tracking-wider">
                                            Prestige Tier: {simulatedStats.prestigeTier} (Radiant at 5)
                                        </label>
                                    </div>
                                    <input
                                        type="range"
                                        min="1"
                                        max="5"
                                        value={simulatedStats.prestigeTier}
                                        onChange={(e) => setSimulatedStats({ ...simulatedStats, prestigeTier: Number(e.target.value) })}
                                        className="w-full accent-blue-500 cursor-pointer"
                                    />
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}

/**
 * Reusable Wardrobe Grid component displaying item cards, lock status, progress bars, and equip action.
 */
function WardrobeGrid({ items, catalogStatuses, equippedId, onEquip }) {
    const getRarityBadge = (rarity) => {
        switch (rarity) {
            case 'Mythic':
                return 'bg-rose-500/20 text-rose-300 border-rose-500/30';
            case 'Legendary':
                return 'bg-amber-500/20 text-amber-300 border-amber-500/30';
            case 'Epic':
                return 'bg-purple-500/20 text-purple-300 border-purple-500/30';
            case 'Rare':
                return 'bg-blue-500/20 text-blue-300 border-blue-500/30';
            default:
                return 'bg-slate-700/30 text-slate-400 border-slate-700';
        }
    };

    return (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {items.map((item) => {
                const status = catalogStatuses[item.id] || { isUnlocked: true, progressPercent: 100, desc: 'Unlocked' };
                const isEquipped = equippedId === item.id;
                const isUnlocked = status.isUnlocked;

                return (
                    <div
                        key={item.id}
                        className={`p-3.5 rounded-2xl border transition-all flex flex-col justify-between ${
                            isEquipped
                                ? 'bg-blue-900/30 border-blue-500/60 shadow-lg shadow-blue-950/50'
                                : isUnlocked
                                ? 'bg-black/30 border-white/10 hover:border-white/20'
                                : 'bg-black/40 border-white/5 opacity-80'
                        }`}
                    >
                        <div>
                            {/* Header: Rarity & Status */}
                            <div className="flex items-center justify-between mb-2">
                                <span className={`text-[9px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full border ${getRarityBadge(item.rarity)}`}>
                                    {item.rarity}
                                </span>
                                {isEquipped && (
                                    <span className="text-[10px] font-bold text-blue-400 flex items-center gap-1">
                                        ✓ In Use
                                    </span>
                                )}
                            </div>

                            {/* Item Name */}
                            <div className="text-sm font-black text-white leading-tight mb-1">
                                {item.name}
                            </div>

                            {/* Unlock Requirement / Status */}
                            <div className="text-[11px] text-slate-400 mb-3">
                                {status.desc}
                            </div>

                            {/* Progress bar for locked items */}
                            {!isUnlocked && (
                                <div className="space-y-1 mb-3">
                                    <div className="flex justify-between text-[9px] font-mono text-slate-400 font-bold">
                                        <span>Unlock Progress</span>
                                        <span>{status.progressPercent}%</span>
                                    </div>
                                    <div className="w-full h-1.5 bg-black/60 rounded-full overflow-hidden border border-white/5">
                                        <div
                                            className="h-full bg-gradient-to-r from-blue-500 to-amber-500 rounded-full"
                                            style={{ width: `${status.progressPercent}%` }}
                                        />
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Action Buttons: Equip or Try-On */}
                        <div className="pt-2 border-t border-white/5 flex gap-2">
                            {isUnlocked ? (
                                <button
                                    onClick={() => onEquip(item.id)}
                                    disabled={isEquipped}
                                    className={`w-full py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer ${
                                        isEquipped
                                            ? 'bg-blue-600 text-white opacity-90 cursor-default'
                                            : 'bg-white/10 hover:bg-blue-600 text-white'
                                    }`}
                                >
                                    {isEquipped ? 'Equipped' : 'Equip'}
                                </button>
                            ) : (
                                <button
                                    onClick={() => onEquip(item.id)}
                                    className="w-full py-2 rounded-xl text-xs font-bold text-amber-400 hover:text-white bg-amber-500/10 hover:bg-amber-600/30 border border-amber-500/30 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                                >
                                    <span>👁️</span> Try On (Locked)
                                </button>
                            )}
                        </div>
                    </div>
                );
            })}
        </div>
    );
}
