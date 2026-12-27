import React, { useState } from 'react';
import Design1_Base from './Design1_Base';
import Design2_Obsidian from './Design2_Obsidian';
import Design3_GoldMarble from './Design3_GoldMarble';
import Design4_FracturedGold from './Design4_FracturedGold';
import Design5_TrueGold from './Design5_TrueGold';
import { RaidBossSlayAnimation } from '../Community/RaidBossSlayAnimation';
import AvatarStudioLab from './AvatarStudioLab';
import ScoreFlightSkeleton from './ScoreFlightSkeleton';
import Gym3DLab from './Gym3DLab';

const ALL_BOSSES = [
    { name: "The Iron Golem", hp: 5000, image: "🗿", desc: "A construct forged from skipped leg days." },
    { name: "The Fallen Archangel", hp: 5500, image: "👼", desc: "Cast out from Church of Iron for curling in squat rack." },
    { name: "The Cursed Ogre", hp: 6000, image: "👹", desc: "Hoards all the 20kg plates in his lair." },
    { name: "The Broccoli Troll", hp: 6500, image: "🥦", desc: "Guards the bench press with his tripod." },
    { name: "The Tripod Siren", hp: 7000, image: "🧜‍♀️", desc: "Freezes you in place if you walk into her frame." },
    { name: "The Manager Lord", hp: 7500, image: "👔", desc: "Indestructible armor of corporate greed & fees." },
    { name: "The Ego Lifter", hp: 8000, image: "😤", desc: "Spinal injury risk. Half-reps are his primary weapon." },
    { 
        name: "The Keto Werewolf", 
        hp: 8500, 
        image: "🐺", 
        illustration: "/assets/bosses/keto_werewolf/frame_1.png",
        frames: [
            "/assets/bosses/keto_werewolf/frame_1.png",
            "/assets/bosses/keto_werewolf/frame_2.png",
            "/assets/bosses/keto_werewolf/frame_3.png",
            "/assets/bosses/keto_werewolf/frame_4.png"
        ],
        desc: "Fears nothing but carbohydrates and cardio." 
    },
    { name: "The Toning Witch", hp: 9000, image: "🧙‍♀️", desc: "Hexes forcing 2kg pink dumbbells." },
    { name: "The Testo Vampire", hp: 9500, image: "🧛", desc: "Sucks your wallet dry for proprietary blends." },
    { name: "The Past-Prime Sorcerer", hp: 10000, image: "👴", desc: "Chants 'Back in 99 I benched 4 plates'." },
    { 
        name: "The Roid-Rage Demon", 
        hp: 12000, 
        image: "🤬", 
        illustration: "/assets/bosses/roid_rage_demon/frame_1.png",
        frames: [
            "/assets/bosses/roid_rage_demon/frame_1.png",
            "/assets/bosses/roid_rage_demon/frame_2.png",
            "/assets/bosses/roid_rage_demon/frame_3.png",
            "/assets/bosses/roid_rage_demon/frame_4.png"
        ],
        desc: "Berserker who fights the dumbbells." 
    }
];

export default function PrototypeViewer() {
    const [selectedBossIndex, setSelectedBossIndex] = useState(11);
    const [activeTab, setActiveTab] = useState('gym3dLab');

    return (
        <div className="min-h-screen p-4 sm:p-8" style={{ backgroundColor: '#000000' }}>
            <div className="max-w-4xl mx-auto space-y-8 mb-16">
                {/* Prototype Navigation Bar */}
                <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-slate-900 border border-white/10 overflow-x-auto">
                    <button
                        onClick={() => setActiveTab('gym3dLab')}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5 ${
                            activeTab === 'gym3dLab'
                                ? 'bg-gradient-to-r from-amber-500 to-red-600 text-white shadow-lg shadow-amber-900/40'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        <span>🏋️</span> 3D Equipment Lab
                    </button>
                    <button
                        onClick={() => setActiveTab('avatarStudio')}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                            activeTab === 'avatarStudio'
                                ? 'bg-purple-600 text-white shadow-md shadow-purple-900/40'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        ⚡ 2D Character Studio
                    </button>
                    <button
                        onClick={() => setActiveTab('scoreLab')}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                            activeTab === 'scoreLab'
                                ? 'bg-amber-600 text-white shadow-md shadow-amber-900/40'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        🎯 Score Lab
                    </button>
                    <button
                        onClick={() => setActiveTab('bossSlay')}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                            activeTab === 'bossSlay'
                                ? 'bg-red-600 text-white shadow-md shadow-red-900/40'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        👹 Boss Slay Lab
                    </button>
                    <button
                        onClick={() => setActiveTab('designs')}
                        className={`px-4 py-2 rounded-xl text-xs font-black uppercase tracking-wider transition-all cursor-pointer whitespace-nowrap ${
                            activeTab === 'designs'
                                ? 'bg-blue-600 text-white shadow-md shadow-blue-900/40'
                                : 'text-slate-400 hover:text-white'
                        }`}
                    >
                        🎨 Card Mockups
                    </button>
                </div>

                {/* 3D Avatar Equipment Lab Tab */}
                {activeTab === 'gym3dLab' && (
                    <div className="rounded-3xl overflow-hidden border border-white/10 shadow-2xl h-[85vh]">
                        <Gym3DLab />
                    </div>
                )}

                {/* Score Flight & Overtake Lab Tab */}
                {activeTab === 'scoreLab' && (
                    <div className="rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                        <ScoreFlightSkeleton />
                    </div>
                )}

                {/* Character Studio Tab */}
                {activeTab === 'avatarStudio' && (
                    <div className="rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
                        <AvatarStudioLab />
                    </div>
                )}


                {/* Raid Boss Slay Animation Showcase */}
                {activeTab === 'bossSlay' && (
                <div className="p-6 bg-slate-900/90 border-2 border-red-500/50 rounded-2xl shadow-2xl shadow-red-950">
                    <div className="flex justify-between items-center mb-4">
                        <div>
                            <span className="text-xs uppercase tracking-widest font-black text-red-400">Cinematic Animation Lab</span>
                            <h2 className="text-2xl font-black text-white">Raid Boss Slay Showcase</h2>
                        </div>
                    </div>

                    {/* Boss Select Buttons */}
                    <div className="mb-4">
                        <label className="text-[10px] uppercase tracking-widest font-bold text-slate-400 block mb-2">
                            Select Boss to Slay ({ALL_BOSSES.length} Total):
                        </label>
                        <div className="grid grid-cols-4 sm:grid-cols-6 gap-2">
                            {ALL_BOSSES.map((b, i) => (
                                <button
                                    key={i}
                                    onClick={() => setSelectedBossIndex(i)}
                                    className={`p-2 rounded-xl border flex flex-col items-center gap-1 transition-all ${selectedBossIndex === i ? 'bg-red-600 border-red-400 text-white shadow-lg shadow-red-900/50 scale-105' : 'bg-black/40 border-white/10 text-slate-400 hover:text-white hover:bg-white/5'}`}
                                >
                                    <span className="text-2xl">{b.image}</span>
                                    <span className="text-[8px] font-bold truncate max-w-full">{b.name.replace('The ', '')}</span>
                                </button>
                            ))}
                        </div>
                    </div>

                    {/* Animated Stage */}
                    <RaidBossSlayAnimation
                        key={selectedBossIndex}
                        boss={ALL_BOSSES[selectedBossIndex]}
                        xpReward={2000}
                        isStandalone={true}
                        autoStart={true}
                    />
                </div>
                )}

                {/* Card Mockups Tab */}
                {activeTab === 'designs' && (
                    <div className="space-y-16">
                        <div className="p-4 bg-orange-500/10 border border-orange-500/20 rounded-xl text-orange-400 text-sm">
                            <strong>Note:</strong> These are the 4 final iterations based on the Figma mockup and specific image palettes.
                        </div>

                        <div>
                            <Design1_Base />
                        </div>

                        <div>
                            <Design2_Obsidian />
                        </div>

                        <div>
                            <Design3_GoldMarble />
                        </div>

                        <div>
                            <Design4_FracturedGold />
                        </div>

                        <div>
                            <Design5_TrueGold />
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}
