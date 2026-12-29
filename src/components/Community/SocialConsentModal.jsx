import React from 'react';
import { Icons } from '../Icons';

export function SocialConsentModal({ onGrant, onDecline }) {
    return (
        <div className="fixed inset-0 z-50 bg-black/90 backdrop-blur-md flex items-center justify-center p-6 animate-fade-in">
            <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-3xl max-h-[90vh] overflow-y-auto shadow-2xl animate-slide-up">
                {/* Header */}
                <div className="bg-gradient-to-br from-blue-600 to-indigo-800 p-8 text-center relative overflow-hidden">
                    <div className="absolute top-0 left-0 w-full h-full bg-[url('data:image/svg+xml;base64,PHN2ZyB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHdpZHRoPSIyMCIgaGVpZ2h0PSIyMCI+PGNpcmNsZSBjeD0iMiIgY3k9IjIiIHI9IjEiIGZpbGw9InJnYmEoMjU1LDI1NSwyNTUsMC4xKSIvPjwvc3ZnPg==')] opacity-30"></div>
                    <div className="w-20 h-20 bg-white/10 text-white rounded-full flex items-center justify-center mx-auto mb-4 backdrop-blur-sm relative z-10 shadow-lg border border-white/20">
                        <Icons.GlobeLock size={40} />
                    </div>
                    <h3 className="text-2xl font-black text-white uppercase tracking-tight relative z-10">Mosul Community</h3>
                    <p className="text-blue-200 mt-2 text-sm font-medium relative z-10">Secure Community Cloud Sync</p>
                </div>

                {/* Content */}
                <div className="p-6">
                    <p className="text-slate-300 text-sm leading-relaxed mb-6 font-medium">
                        Compete in challenges, defeat raid bosses, and climb leaderboards with your friends using our secure cloud network.
                    </p>
                    
                    <div className="space-y-4 mb-8">
                        <div className="flex gap-4">
                            <div className="mt-1 text-green-400"><Icons.ShieldCheck size={24} /></div>
                            <div>
                                <h4 className="text-white font-bold mb-1">Protected by Row-Level Security</h4>
                                <p className="text-xs text-slate-400">Your profile data is protected via database-level security policies. Connect with friends and gym mates using your unique Public ID.</p>
                            </div>
                        </div>
                        
                        <div className="flex gap-4">
                            <div className="mt-1 text-blue-400"><Icons.FileText size={24} /></div>
                            <div>
                                <h4 className="text-white font-bold mb-1">Workout Privacy</h4>
                                <p className="text-xs text-slate-400">Your public ID goes to the organizer for approval. Approved members see your public ID, level, score and rank. Requests show your name. Friends see your avatar, physique, lifts and relative strength, which can reveal approximate bodyweight. Gym visibility makes your name searchable and shows your gym to visible members of the same gym.</p>
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <div className="mt-1 text-indigo-400"><Icons.Zap size={24} /></div>
                            <div>
                                <h4 className="text-white font-bold mb-1">Automatic Background Sync</h4>
                                <p className="text-xs text-slate-400">After approval, your progress and raid boss damage sync automatically after workouts. You can disable this anytime or wipe your cloud profile in Settings.</p>
                            </div>
                        </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-col gap-3">
                        <button
                            onClick={onGrant}
                            className="w-full py-4 bg-blue-600 hover:bg-blue-500 text-white font-black uppercase tracking-widest text-sm rounded-xl transition-all shadow-lg active:scale-[0.98] flex items-center justify-center gap-2"
                        >
                            Request Community Access
                        </button>
                        <button
                            onClick={onDecline}
                            className="w-full py-3 text-slate-500 hover:text-slate-300 font-bold uppercase tracking-widest text-xs transition-colors"
                        >
                            No Thanks, Keep Offline
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
