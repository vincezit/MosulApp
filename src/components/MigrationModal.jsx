import React, { useState } from 'react';
import { Icons } from './Icons';

export default function ProfileMigrationModal({ onSave }) {
    const [bw, setBw] = useState('');
    const [age, setAge] = useState('');
    const [sex, setSex] = useState('M');
    const [error, setError] = useState('');

    const handleSave = () => {
        if (!bw || !age) {
            setError("Please provide your weight and age for accurate calculations.");
            return;
        }
        setError('');
        onSave({
            userBodyweight: Number(bw),
            userAge: Number(age),
            userSex: sex
        });
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/90 backdrop-blur-md animate-fade-in">
            <div className="w-full max-w-md bg-slate-900 border border-white/10 rounded-3xl p-8 shadow-2xl relative overflow-hidden">
                {/* Background Glow */}
                <div className="absolute -top-24 -right-24 w-48 h-48 bg-blue-500/10 rounded-full blur-3xl pointer-events-none" />

                <div className="relative z-10 text-center mb-8">
                    <div className="inline-block p-4 mb-4 rounded-full bg-blue-500/10 border border-blue-500/20">
                        <Icons.Users className="w-8 h-8 text-blue-400" />
                    </div>
                    <h2 className="text-2xl font-black tracking-tight text-white mb-2">Complete Your Profile</h2>
                    <p className="text-slate-400 text-sm leading-relaxed">
                        We've upgraded our progression engine! To provide accurate recommendations, we need a few more details about your physiology.
                    </p>
                </div>

                <div className="space-y-6">
                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Weight (kg)</label>
                            <input
                                type="number"
                                value={bw}
                                onChange={e => setBw(e.target.value)}
                                placeholder="75"
                                className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-2xl p-4 text-white outline-none transition-all font-mono font-bold"
                            />
                        </div>
                        <div className="space-y-2">
                            <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Age</label>
                            <input
                                type="number"
                                value={age}
                                onChange={e => setAge(e.target.value)}
                                placeholder="25"
                                className="w-full bg-slate-950 border border-slate-800 focus:border-blue-500 rounded-2xl p-4 text-white outline-none transition-all font-mono font-bold"
                            />
                        </div>
                    </div>

                    <div className="space-y-2">
                        <label className="text-[10px] font-bold text-slate-500 uppercase tracking-widest pl-1">Sex</label>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setSex('M')}
                                className={`flex-1 py-4 rounded-2xl border font-bold text-sm transition-all flex items-center justify-center gap-2 ${sex === 'M' ? 'bg-blue-500/10 border-blue-500 text-blue-400' : 'bg-slate-950 border-slate-800 text-slate-600'}`}
                            >
                                <span className="w-2 h-2 rounded-full bg-blue-500 shadow-[0_0_8px_rgba(59,130,246,0.6)]" />
                                Male
                            </button>
                            <button
                                onClick={() => setSex('F')}
                                className={`flex-1 py-4 rounded-2xl border font-bold text-sm transition-all flex items-center justify-center gap-2 ${sex === 'F' ? 'bg-pink-500/10 border-pink-500 text-pink-400' : 'bg-slate-950 border-slate-800 text-slate-600'}`}
                            >
                                <span className="w-2 h-2 rounded-full bg-pink-500 shadow-[0_0_8px_rgba(236,72,153,0.6)]" />
                                Female
                            </button>
                        </div>
                    </div>

                    {error && (
                        <p className="text-xs text-rose-400 font-bold text-center bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 animate-fade-in">
                            {error}
                        </p>
                    )}

                    <button
                        onClick={handleSave}
                        className="w-full bg-white text-black font-black uppercase tracking-wider py-5 rounded-2xl hover:bg-slate-200 transition-all active:scale-[0.98] shadow-xl shadow-white/5 mt-4"
                    >
                        Save & Continue
                    </button>

                    <p className="text-[9px] text-center text-slate-600 uppercase font-bold tracking-[0.2em]">
                        Your data is stored locally and securely.
                    </p>
                </div>
            </div>
        </div>
    );
}
