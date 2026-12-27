import React, { useState } from 'react';

export default function MonsterSlashAnimation() {
    const [slain, setSlain] = useState(false);

    return (
        <div className="flex flex-col items-center justify-center p-8 bg-slate-900 min-h-[400px] rounded-2xl relative overflow-hidden">
            <h2 className="text-2xl font-black text-white mb-2 tracking-tighter uppercase relative z-10">Raid Boss Slain</h2>
            <p className="text-slate-400 text-sm mb-8 z-10 relative">Sample Slash Animation (CSS Only)</p>

            {/* Container for the monster */}
            <div className="relative w-48 h-48 mb-12">
                {/* The Slash Line overlay */}
                <div 
                    className={`absolute inset-0 z-20 pointer-events-none ${slain ? 'animate-slash' : 'opacity-0'}`}
                >
                    <div className="w-full h-1 bg-white shadow-[0_0_15px_#fff] absolute top-1/2 left-0 -translate-y-1/2 rotate-[-25deg] origin-center scale-x-0" />
                </div>

                {/* Top Half */}
                <div 
                    className={`absolute inset-0 bg-red-950 border-4 border-red-700/50 rounded-xl flex items-center justify-center text-8xl shadow-xl transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] ${slain ? 'translate-x-[15px] translate-y-[-20px] opacity-0 rotate-[10deg]' : ''}`}
                    style={{ clipPath: 'polygon(0 0, 100% 0, 100% calc(50% - 25px), 0 calc(50% + 25px))', filter: slain ? 'blur(2px)' : 'none' }}
                >
                    👹
                </div>

                {/* Bottom Half */}
                <div 
                    className={`absolute inset-0 bg-red-950 border-4 border-red-700/50 rounded-xl flex items-center justify-center text-8xl shadow-xl transition-transform duration-700 ease-[cubic-bezier(0.25,1,0.5,1)] ${slain ? 'translate-x-[-15px] translate-y-[20px] opacity-0 rotate-[-10deg]' : ''}`}
                    style={{ clipPath: 'polygon(0 calc(50% + 25px), 100% calc(50% - 25px), 100% 100%, 0 100%)', filter: slain ? 'blur(2px)' : 'none' }}
                >
                    👹
                </div>
                
                {/* Flash / Particle effect underneath */}
                {slain && (
                    <div className="absolute inset-0 flex items-center justify-center z-0">
                        <div className="w-64 h-64 bg-red-500/30 rounded-full blur-3xl animate-pulse-fast absolute"></div>
                        <div className="absolute text-5xl font-black italic text-transparent bg-clip-text bg-gradient-to-br from-yellow-300 to-red-500 tracking-widest animate-fade-out" style={{textShadow: '0 0 30px rgba(239, 68, 68, 0.8)'}}>
                            VICTORY!
                        </div>
                    </div>
                )}
            </div>

            <button 
                onClick={() => {
                    setSlain(false); 
                    setTimeout(() => setSlain(true), 50);
                }}
                className="px-6 py-3 bg-red-600 hover:bg-red-500 active:scale-95 text-white font-bold rounded-xl uppercase tracking-widest transition-all shadow-lg shadow-red-900/50 relative z-10"
            >
                Execute Slice
            </button>

            <style dangerouslySetInnerHTML={{__html: `
                @keyframes slash {
                    0% { transform: scaleX(0); opacity: 1; }
                    40% { transform: scaleX(1.5); opacity: 1; }
                    100% { transform: scaleX(1.5); opacity: 0; }
                }
                .animate-slash > div {
                    animation: slash 0.3s cubic-bezier(0.1, 0.9, 0.2, 1) forwards;
                }
                .animate-fade-out {
                    animation: fadeOut 1.5s cubic-bezier(0.1, 0.9, 0.2, 1) forwards;
                }
                .animate-pulse-fast {
                    animation: pulseFast 0.5s ease-out forwards;
                }
                @keyframes fadeOut {
                    0% { opacity: 0; transform: scale(0.5) skewX(-10deg); }
                    15% { opacity: 1; transform: scale(1.1) skewX(-10deg); }
                    100% { opacity: 0; transform: scale(1.3) skewX(-10deg); }
                }
                @keyframes pulseFast {
                    0% { transform: scale(0.8); opacity: 0.8; }
                    100% { transform: scale(1.5); opacity: 0; }
                }
            `}} />
        </div>
    )
}
