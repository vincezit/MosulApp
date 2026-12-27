import React, { useState, useEffect, useMemo, useRef } from 'react';
import './RaidBossAnimation.css';
import { Icons } from '../Icons';
import { publicUrl } from '../../utils/publicUrl';

// Web Audio API Synthesizer for punchy sword slices, rumbles, and fanfare
class SoundSynth {
    constructor() {
        this.ctx = null;
        this.enabled = true;
    }

    init() {
        if (!this.ctx && typeof window !== 'undefined') {
            const AudioContext = window.AudioContext || window.webkitAudioContext;
            if (AudioContext) {
                this.ctx = new AudioContext();
            }
        }
        if (this.ctx && this.ctx.state === 'suspended') {
            this.ctx.resume();
        }
    }

    playSlash(pitchMultiplier = 1.0) {
        if (!this.enabled) return;
        try {
            this.init();
            if (!this.ctx) return;
            const now = this.ctx.currentTime;

            // White noise blade whoosh
            const bufferSize = Math.floor(this.ctx.sampleRate * 0.22);
            const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = Math.random() * 2 - 1;
            }

            const noise = this.ctx.createBufferSource();
            noise.buffer = buffer;

            const filter = this.ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(2600 * pitchMultiplier, now);
            filter.frequency.exponentialRampToValueAtTime(500 * pitchMultiplier, now + 0.22);
            filter.Q.setValueAtTime(3.5, now);

            const gain = this.ctx.createGain();
            gain.gain.setValueAtTime(0.45, now);
            gain.gain.exponentialRampToValueAtTime(0.01, now + 0.22);

            noise.connect(filter);
            filter.connect(gain);
            gain.connect(this.ctx.destination);

            noise.start(now);
            noise.stop(now + 0.23);
        } catch (e) { /* audio fallback */ }
    }

    playHeavyImpact() {
        if (!this.enabled) return;
        try {
            this.init();
            if (!this.ctx) return;
            const now = this.ctx.currentTime;
            
            // Sub-bass heavy drop + distorted burst
            const osc = this.ctx.createOscillator();
            const gain = this.ctx.createGain();
            osc.type = 'sawtooth';
            osc.frequency.setValueAtTime(140, now);
            osc.frequency.exponentialRampToValueAtTime(25, now + 0.45);
            
            gain.gain.setValueAtTime(0.5, now);
            gain.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
            
            osc.connect(gain);
            gain.connect(this.ctx.destination);
            osc.start(now);
            osc.stop(now + 0.5);
        } catch (e) { /* audio fallback */ }
    }

    playFanfare() {
        if (!this.enabled) return;
        try {
            this.init();
            if (!this.ctx) return;
            const now = this.ctx.currentTime;
            
            // Major triad fanfare arpeggio (C5, E5, G5, C6)
            const notes = [523.25, 659.25, 783.99, 1046.50];
            notes.forEach((freq, i) => {
                const noteTime = now + (i * 0.08);
                const osc = this.ctx.createOscillator();
                const gain = this.ctx.createGain();
                
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(freq, noteTime);
                
                gain.gain.setValueAtTime(0.25, noteTime);
                gain.gain.exponentialRampToValueAtTime(0.001, noteTime + 0.45);
                
                osc.connect(gain);
                gain.connect(this.ctx.destination);
                osc.start(noteTime);
                osc.stop(noteTime + 0.5);
            });
        } catch (e) { /* audio fallback */ }
    }
}

const synth = new SoundSynth();

export function RaidBossSlayAnimation({ 
    boss = { 
        name: "The Roid-Rage Demon", 
        image: "🤬", 
        illustration: publicUrl("assets/bosses/roid_rage_demon.png"),
        hp: 10000, 
        desc: "A red-faced berserker who fights the dumbbells." 
    },
    xpReward = 2000,
    onComplete = () => {},
    isStandalone = false
}) {
    // Hits: 0 (Ready), 1 (Slash 1), 2 (Slash 2), 3 (Heavy Slash 3), 4 (Lethal Severance Finisher)
    const [hitCount, setHitCount] = useState(0);
    const [isSlashing, setIsSlashing] = useState(false);
    const [damageNumber, setDamageNumber] = useState(null);
    const [soundEnabled, setSoundEnabled] = useState(true);
    const [isSlowMo, setIsSlowMo] = useState(false);
    const [screenShake, setScreenShake] = useState(false);
    const [showVictory, setShowVictory] = useState(false);

    synth.enabled = soundEnabled;

    const damagePerHit = useMemo(() => Math.round(boss.hp / 4), [boss.hp]);

    // Precompute random ember drift trajectories for natural flame turbulence
    const embers = useMemo(() => {
        return Array.from({ length: 32 }, (_, i) => ({
            id: i,
            left: `${10 + Math.random() * 80}%`,
            bottom: `${15 + Math.random() * 35}%`,
            size: `${4 + Math.random() * 9}px`,
            driftX: `${(Math.random() - 0.5) * 100}px`,
            duration: `${0.9 + Math.random() * 1.1}s`,
            delay: `${Math.random() * 0.9}s`,
            color: i % 3 === 0 ? '#fbbf24' : i % 2 === 0 ? '#f97316' : '#ef4444'
        }));
    }, []);

    const triggerScreenShake = () => {
        setScreenShake(true);
        setTimeout(() => setScreenShake(false), 400);
    };

    // User Taps to Execute a Strike
    const handleAttack = () => {
        if (hitCount >= 4) return;

        const nextHit = hitCount + 1;
        setHitCount(nextHit);
        setIsSlashing(true);
        triggerScreenShake();

        // Damage Number Pop
        setDamageNumber({
            id: Date.now(),
            text: nextHit === 4 ? `FINAL SLAY! -${damagePerHit.toLocaleString()} DMG` : nextHit === 3 ? `CRITICAL! -${damagePerHit.toLocaleString()} DMG` : `-${damagePerHit.toLocaleString()} DMG`,
            isCrit: nextHit >= 3,
            rot: `${(Math.random() - 0.5) * 20}deg`
        });

        // Sound Effects & Phase Orchestration
        if (nextHit === 1) {
            synth.playSlash(1.0);
        } else if (nextHit === 2) {
            synth.playSlash(1.25);
        } else if (nextHit === 3) {
            synth.playHeavyImpact();
        } else if (nextHit === 4) {
            // Lethal Finisher
            synth.playHeavyImpact();
            setTimeout(() => synth.playSlash(1.5), 100);
            setTimeout(() => {
                synth.playFanfare();
                setShowVictory(true);
                if (onComplete) onComplete();
            }, 1200);
        }

        setTimeout(() => {
            setIsSlashing(false);
        }, 500);
    };

    // Auto Play / Demo Mode
    const handleAutoPlay = () => {
        setHitCount(0);
        setShowVictory(false);
        const speed = isSlowMo ? 1400 : 700;

        [1, 2, 3, 4].forEach((hit, index) => {
            setTimeout(() => {
                setHitCount(hit);
                setIsSlashing(true);
                triggerScreenShake();

                setDamageNumber({
                    id: Date.now() + index,
                    text: hit === 4 ? `FINAL SLAY! -${damagePerHit.toLocaleString()} DMG` : hit === 3 ? `CRITICAL! -${damagePerHit.toLocaleString()} DMG` : `-${damagePerHit.toLocaleString()} DMG`,
                    isCrit: hit >= 3,
                    rot: `${(Math.random() - 0.5) * 20}deg`
                });

                if (hit === 1) synth.playSlash(1.0);
                else if (hit === 2) synth.playSlash(1.25);
                else if (hit === 3) synth.playHeavyImpact();
                else if (hit === 4) {
                    synth.playHeavyImpact();
                    setTimeout(() => synth.playSlash(1.5), 100);
                    setTimeout(() => {
                        synth.playFanfare();
                        setShowVictory(true);
                    }, 1200);
                }

                setTimeout(() => setIsSlashing(false), 450);
            }, (index + 1) * speed);
        });
    };

    const handleReset = () => {
        setHitCount(0);
        setShowVictory(false);
        setDamageNumber(null);
        setIsSlashing(false);
    };

    // Zero-lag asset preloader
    useEffect(() => {
        if (boss.frames && Array.isArray(boss.frames)) {
            boss.frames.forEach(src => {
                if (src) {
                    const img = new Image();
                    img.src = src;
                }
            });
        } else if (boss.illustration) {
            const img = new Image();
            img.src = boss.illustration;
        }
    }, [boss]);

    // Active frame resolution (0: stance, 1: slash1, 2-3: enrage/damaged, 4: severed/vanquished)
    const activeFrameSrc = useMemo(() => {
        if (boss.frames && Array.isArray(boss.frames) && boss.frames.length > 0) {
            const frameIdx = hitCount === 0 ? 0 : hitCount === 1 ? 1 : (hitCount === 2 || hitCount === 3) ? 2 : 3;
            return boss.frames[frameIdx] || boss.frames[0] || boss.illustration;
        }
        return boss.illustration;
    }, [boss, hitCount]);

    // Remaining HP Calculation
    const remainingHP = Math.max(0, boss.hp - (hitCount * damagePerHit));
    const hpPercent = Math.max(0, 100 - (hitCount * 25));

    // Boss Art Renderer (Supports Multi-Frame Sprites, Illustration, or Styled Emoji)
    const renderBossArt = (extraClasses = '', style = {}, forcedSrc = null) => {
        const src = forcedSrc || activeFrameSrc;
        if (src) {
            return (
                <img
                    key={src}
                    src={src}
                    alt={boss.name}
                    className={`w-48 h-48 object-contain select-none pointer-events-none drop-shadow-[0_0_25px_rgba(239,68,68,0.5)] transition-transform duration-200 ${extraClasses}`}
                    style={style}
                    onError={(e) => {
                        // Fallback to emoji if image load fails
                        e.target.style.display = 'none';
                        if (e.target.nextSibling) e.target.nextSibling.style.display = 'block';
                    }}
                />
            );
        }
        return (
            <div className={`text-8xl select-none filter drop-shadow-[0_0_25px_rgba(239,68,68,0.6)] ${extraClasses}`} style={style}>
                {boss.image || '👹'}
            </div>
        );
    };

    return (
        <div className={`relative overflow-hidden rounded-2xl border border-red-500/40 bg-gradient-to-b from-slate-950 via-red-950/40 to-slate-950 p-6 select-none transition-all ${screenShake ? 'animate-hit-rumble' : ''}`}>
            {/* Background Ambient Glow */}
            <div className="absolute inset-0 pointer-events-none overflow-hidden">
                <div className={`absolute inset-0 transition-opacity duration-700 ${hitCount >= 3 ? 'opacity-90 bg-[radial-gradient(ellipse_at_center,_rgba(239,68,68,0.35)_0%,_rgba(245,158,11,0.15)_50%,_transparent_80%)]' : hitCount >= 1 ? 'opacity-40 bg-red-900/20' : 'opacity-20 bg-red-900/10'}`} />
            </div>

            {/* Top Bar / Arena Status */}
            <div className="relative z-20 flex justify-between items-center mb-4 pb-3 border-b border-white/10">
                <div className="flex items-center gap-2">
                    <span className="text-xl animate-pulse">⚔️</span>
                    <div>
                        <div className="text-[10px] uppercase tracking-widest font-black text-red-400">
                            {hitCount === 4 ? 'Vanquished' : `Combo Strike ${hitCount}/4`}
                        </div>
                        <h3 className="font-extrabold text-sm text-white tracking-tight leading-none">
                            {boss.name}
                        </h3>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    <button
                        onClick={() => setSoundEnabled(!soundEnabled)}
                        className={`p-1.5 rounded-lg border text-xs font-bold transition-all ${soundEnabled ? 'bg-amber-500/20 border-amber-400 text-amber-300' : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'}`}
                        title={soundEnabled ? 'Mute Sound FX' : 'Enable Synth Sound FX'}
                    >
                        {soundEnabled ? '🔊 SFX On' : '🔇 SFX Off'}
                    </button>
                    <button
                        onClick={handleAutoPlay}
                        className="px-2.5 py-1 bg-white/10 hover:bg-white/20 border border-white/20 text-white rounded-lg text-xs font-bold uppercase tracking-wider transition-all active:scale-95"
                    >
                        Auto Slay
                    </button>
                    <button
                        onClick={handleReset}
                        className="px-2.5 py-1 bg-red-600/80 hover:bg-red-500 text-white rounded-lg text-xs font-black uppercase tracking-wider transition-all active:scale-95 shadow-md shadow-red-950 flex items-center gap-1"
                    >
                        <Icons.Refresh size={12} /> Reset
                    </button>
                </div>
            </div>

            {/* Interactive Attack Arena */}
            <div 
                onClick={handleAttack}
                className={`relative h-72 w-full flex items-center justify-center my-2 rounded-2xl cursor-pointer transition-all ${hitCount < 4 ? 'hover:bg-red-500/5 active:scale-[0.98]' : ''}`}
            >
                {/* Tap to Attack Prompt (Hits 0-3) */}
                {hitCount < 4 && (
                    <div className="absolute top-2 z-30 px-3 py-1 rounded-full bg-red-600/90 text-white text-xs font-black uppercase tracking-widest animate-tap-pulse shadow-lg pointer-events-none">
                        {hitCount === 0 ? '⚔️ Tap Boss to Strike! (0/4)' : hitCount === 1 ? '⚡ Strike Again! (1/4)' : hitCount === 2 ? '🔥 Break His Armor! (2/4)' : '💥 Tap for Lethal Execution! (3/4)'}
                    </div>
                )}

                {/* Floating Damage Number */}
                {damageNumber && (
                    <div
                        key={damageNumber.id}
                        className={`absolute top-1/3 left-1/2 z-40 text-2xl font-black italic tracking-widest uppercase pointer-events-none animate-damage-pop ${damageNumber.isCrit ? 'text-transparent bg-clip-text bg-gradient-to-r from-yellow-300 via-amber-400 to-red-500 drop-shadow-[0_0_20px_#ef4444]' : 'text-amber-400 drop-shadow-[0_0_15px_#f59e0b]'}`}
                        style={{ '--rot': damageNumber.rot }}
                    >
                        {damageNumber.text}
                    </div>
                )}

                {/* Active Sword Slash Rays */}
                {isSlashing && hitCount === 1 && (
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-2 bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_25px_#ffffff,0_0_50px_#ef4444] pointer-events-none animate-slash-1 z-30" />
                )}

                {isSlashing && hitCount === 2 && (
                    <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-2 bg-gradient-to-r from-transparent via-cyan-200 to-transparent shadow-[0_0_25px_#ffffff,0_0_50px_#38bdf8] pointer-events-none animate-slash-2 z-30" />
                )}

                {isSlashing && hitCount === 3 && (
                    <>
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-80 h-2.5 bg-gradient-to-r from-transparent via-amber-200 to-transparent shadow-[0_0_30px_#ffffff,0_0_60px_#f59e0b] pointer-events-none animate-slash-3 z-30" />
                        <div className="absolute w-44 h-44 rounded-full border-4 border-amber-400 shadow-[0_0_30px_#f59e0b] animate-shockwave-ring pointer-events-none z-25" />
                    </>
                )}

                {hitCount === 4 && (
                    <>
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-2 bg-gradient-to-r from-transparent via-white to-transparent shadow-[0_0_30px_#ffffff,0_0_70px_#ff0055] pointer-events-none animate-finisher-slash-1 z-30" />
                        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-88 h-1.5 bg-gradient-to-r from-transparent via-cyan-200 to-transparent shadow-[0_0_25px_#38bdf8] pointer-events-none animate-finisher-slash-2 z-30" />
                        <div className="absolute top-1/2 left-1/2 w-72 h-3 bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_30px_#f59e0b,0_0_60px_#ef4444] pointer-events-none animate-molten-seam-incinerate z-25">
                            <div className="w-full h-full bg-white blur-[2px] opacity-80" />
                        </div>
                    </>
                )}

                {/* Rising Ember Storm (Hit 3 & 4) */}
                {hitCount >= 3 && (
                    <div className="absolute inset-0 pointer-events-none overflow-hidden z-20">
                        {embers.map(e => (
                            <div
                                key={e.id}
                                className="absolute rounded-full animate-ember-particle"
                                style={{
                                    left: e.left,
                                    bottom: e.bottom,
                                    width: e.size,
                                    height: e.size,
                                    backgroundColor: e.color,
                                    boxShadow: `0 0 10px ${e.color}, 0 0 20px ${e.color}`,
                                    '--drift-x': e.driftX,
                                    '--duration': e.duration,
                                    '--delay': e.delay
                                }}
                            />
                        ))}
                    </div>
                )}

                {/* Boss Body & Start/End Keyframe Rendering */}
                <div className="relative w-52 h-52 flex items-center justify-center">
                    {/* START KEYFRAME: Alive / Menacing Stance (Hits 0 - 3) */}
                    {hitCount < 4 && (
                        <div className={`relative flex items-center justify-center transition-all ${hitCount === 0 ? 'animate-boss-idle' : hitCount === 1 ? 'animate-flinch-1' : hitCount === 2 ? 'animate-flinch-2' : 'animate-flinch-3'}`}>
                            {renderBossArt()}

                            {/* Persistent Slash Scar 1 (Appears on Hit 1+) */}
                            {hitCount >= 1 && (
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-1 bg-gradient-to-r from-transparent via-red-500 to-transparent shadow-[0_0_15px_#ff0000] rotate-[-35deg] pointer-events-none" />
                            )}

                            {/* Persistent Slash Scar 2 (Appears on Hit 2+) */}
                            {hitCount >= 2 && (
                                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-44 h-1 bg-gradient-to-r from-transparent via-cyan-400 to-transparent shadow-[0_0_15px_#00f0ff] rotate-[35deg] pointer-events-none" />
                            )}

                            {/* Armor Fracture Glow (Appears on Hit 3) */}
                            {hitCount >= 3 && (
                                <div className="absolute inset-0 bg-red-600/25 rounded-full blur-xl animate-pulse pointer-events-none" />
                            )}
                        </div>
                    )}

                    {/* END KEYFRAME: Severed Dual Halves (Hit 4) */}
                    {hitCount === 4 && (
                        <>
                            {/* Severed Top Half */}
                            <div 
                                className="absolute inset-0 flex items-center justify-center animate-sever-illustration-top z-10"
                                style={{ 
                                    clipPath: 'polygon(0 0, 100% 0, 100% calc(50% - 24px), 0 calc(50% + 24px))'
                                }}
                            >
                                {renderBossArt('drop-shadow-[0_0_25px_#f59e0b]')}
                            </div>

                            {/* Severed Bottom Half */}
                            <div 
                                className="absolute inset-0 flex items-center justify-center animate-sever-illustration-bottom z-10"
                                style={{ 
                                    clipPath: 'polygon(0 calc(50% + 24px), 100% calc(50% - 24px), 100% 100%, 0 100%)'
                                }}
                            >
                                {renderBossArt('drop-shadow-[0_0_25px_#ef4444]')}
                            </div>
                        </>
                    )}

                    {/* Victory Banner & XP Fanfare Overlay */}
                    {showVictory && (
                        <div className="relative z-30 flex flex-col items-center justify-center text-center animate-victory-banner w-full">
                            <div className="text-5xl mb-2 filter drop-shadow-[0_0_20px_#eab308] animate-bounce">
                                👑
                            </div>

                            {/* 3D Metallic Golden Slain Title */}
                            <div className="relative overflow-hidden px-5 py-2 rounded-xl bg-gradient-to-r from-amber-500 via-yellow-300 to-amber-500 border border-yellow-200 shadow-[0_0_35px_rgba(234,179,8,0.7)]">
                                <div className="text-xl font-black tracking-widest text-slate-950 uppercase italic flex items-center gap-2">
                                    <span>⚔️</span> BOSS SLAIN! <span>⚔️</span>
                                </div>
                                <div className="absolute inset-0 w-1/2 bg-gradient-to-r from-transparent via-white/70 to-transparent animate-sheen pointer-events-none" />
                            </div>

                            <div className="text-xs font-bold text-amber-200 mt-2 uppercase tracking-widest">
                                {boss.name} Vanquished
                            </div>

                            {/* XP Reward Pill */}
                            <div className="mt-3 inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-gradient-to-r from-emerald-950/90 to-slate-900 border border-emerald-500/50 shadow-[0_0_20px_rgba(16,185,129,0.4)] animate-reward-badge">
                                <span className="text-emerald-400 font-bold text-sm">⚡</span>
                                <span className="text-base font-black text-emerald-400 tracking-wider">+{xpReward} XP</span>
                                <span className="text-[10px] text-emerald-300/70 font-semibold uppercase tracking-wider">Claimed</span>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Health Bar Depletion & Combo Meter */}
            <div className="relative z-20 mt-2">
                <div className="flex justify-between items-center text-xs font-mono font-bold mb-1.5">
                    <span className="text-red-300 uppercase tracking-wide">Boss Health</span>
                    <span className={`transition-colors duration-500 ${hitCount === 4 ? 'text-red-500 font-black' : 'text-amber-400'}`}>
                        {remainingHP.toLocaleString()} / {boss.hp.toLocaleString()} HP ({hpPercent}%)
                    </span>
                </div>
                <div className="h-3.5 bg-black/60 rounded-full overflow-hidden border border-white/10 relative">
                    <div 
                        className="h-full bg-gradient-to-r from-red-600 via-orange-500 to-amber-400 transition-all duration-500 ease-out"
                        style={{ width: `${hpPercent}%` }}
                    />
                </div>
            </div>

            {/* Interactive Combo Buttons (Hit Step Selector) */}
            {isStandalone && (
                <div className="relative z-20 mt-5 pt-4 border-t border-white/10 bg-black/40 -mx-6 -mb-6 p-4 rounded-b-2xl">
                    <div className="text-[10px] uppercase font-black tracking-widest text-slate-400 mb-2 flex justify-between items-center">
                        <span>Click / Tap Strike Combo Step</span>
                        <button
                            onClick={() => setIsSlowMo(!isSlowMo)}
                            className={`px-2 py-0.5 rounded text-[9px] font-bold border transition-colors ${isSlowMo ? 'bg-purple-600 border-purple-400 text-white' : 'bg-white/5 border-white/10 text-slate-400'}`}
                        >
                            {isSlowMo ? 'Slow-Mo 0.5x (ON)' : 'Speed: 1.0x (Normal)'}
                        </button>
                    </div>

                    <div className="grid grid-cols-4 gap-2">
                        <button
                            onClick={() => { setHitCount(1); synth.playSlash(1.0); triggerScreenShake(); }}
                            className={`p-2 rounded-lg border text-center transition-all text-xs font-bold ${hitCount === 1 ? 'bg-red-600 border-red-400 text-white shadow-md shadow-red-900/50' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'}`}
                        >
                            1. Slash 1
                        </button>
                        <button
                            onClick={() => { setHitCount(2); synth.playSlash(1.25); triggerScreenShake(); }}
                            className={`p-2 rounded-lg border text-center transition-all text-xs font-bold ${hitCount === 2 ? 'bg-red-600 border-red-400 text-white shadow-md shadow-red-900/50' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'}`}
                        >
                            2. Slash 2
                        </button>
                        <button
                            onClick={() => { setHitCount(3); synth.playHeavyImpact(); triggerScreenShake(); }}
                            className={`p-2 rounded-lg border text-center transition-all text-xs font-bold ${hitCount === 3 ? 'bg-red-600 border-red-400 text-white shadow-md shadow-red-900/50' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'}`}
                        >
                            3. Fracture
                        </button>
                        <button
                            onClick={() => { 
                                setHitCount(4); 
                                triggerScreenShake();
                                synth.playHeavyImpact();
                                setTimeout(() => { synth.playFanfare(); setShowVictory(true); }, 1200);
                            }}
                            className={`p-2 rounded-lg border text-center transition-all text-xs font-bold ${hitCount === 4 ? 'bg-amber-600 border-amber-400 text-white shadow-md shadow-amber-900/50' : 'bg-white/5 border-white/10 text-slate-400 hover:bg-white/10 hover:text-white'}`}
                        >
                            4. Sever Slay
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
