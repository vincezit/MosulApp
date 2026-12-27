import React, { useState } from 'react';
import {
  ArrowLeft,
  Lock,
  Sparkles,
  Trophy,
  Info,
  X,
  Eye,
  Dumbbell,
  Users,
  ChevronRight,
} from 'lucide-react';

const CAMERA_MODES = [
  { id: 'gym', label: 'Gym' },
  { id: 'avatar', label: 'Body' },
  { id: 'face', label: 'Face' },
  { id: 'wall', label: 'Wall' },
];

function formatKg(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return '—';
  const rounded = Math.round(n * 10) / 10;
  return `${rounded} kg`;
}

function getImbalanceStyle(label) {
  const lower = String(label || '').toLowerCase();
  if (lower.includes('skip') || lower.includes('alert') || lower.includes('bird')) {
    return 'bg-rose-500/20 border-rose-400/40 text-rose-200';
  }
  if (lower.includes('balanced')) {
    return 'bg-emerald-500/20 border-emerald-400/40 text-emerald-200';
  }
  return 'bg-amber-500/20 border-amber-400/40 text-amber-200';
}

function formatPillarScore(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return '0';
  return `${Math.round(n)}`;
}

function PillarBar({ label, value, colorClass }) {
  const pct = Math.max(0, Math.min(100, Number(value) || 0));
  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[10px]">
        <span className="text-slate-400">{label}</span>
        <span className="font-mono font-bold text-slate-200 tabular-nums">
          {formatPillarScore(pct)}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
        <div
          className={`h-full rounded-full ${colorClass}`}
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}

export function GymStatsOverlay({
  gymProfile,
  cameraMode = 'gym',
  onChangeCameraMode,
  onOpenFaceBuilder,
  onCloseFriendView,
  friendsList = [],
  onSelectFriend = null,
  isFaceBuilderOpen = false,
}) {
  const [showPhysiquePopover, setShowPhysiquePopover] = useState(false);
  const [showFriendPicker, setShowFriendPicker] = useState(false);
  const isPopoverVisible = showPhysiquePopover && !isFaceBuilderOpen;
  const isFriendPickerVisible = showFriendPicker && !isFaceBuilderOpen;

  const profile = gymProfile || {};
  const isSelf = profile.isSelf !== false;
  const displayName = profile.displayName || 'Lifter';
  const rank = profile.rank || {};
  const league = profile.league || {};
  const provenMaxes = profile.provenMaxes || {};
  const hypertrophy = profile.hypertrophy || {};

  const upperStep = profile.upperStep ?? 1;
  const lowerStep = profile.lowerStep ?? 1;
  const imbalanceLabel = hypertrophy.imbalanceLabel || 'Balanced Physique';
  const upperBreakdown = hypertrophy.upperBreakdown || {};
  const lowerBreakdown = hypertrophy.lowerBreakdown || {};

  const leagueStandingText = league.tierName
    ? `${league.tierName}${league.standing ? ` #${league.standing}` : ''}`
    : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between px-3 pb-2.5 pt-[max(0.75rem,env(safe-area-inset-top))] select-none">
      {/* TOP HUD */}
      <div className="flex flex-col gap-2">
        {/* Top Bar */}
        <div className="flex items-start justify-between gap-1.5">
          {!isSelf ? (
            <>
              <button
                type="button"
                onClick={onCloseFriendView}
                className="pointer-events-auto px-3 py-1.5 rounded-xl bg-slate-950/75 hover:bg-slate-900/90 active:scale-95 backdrop-blur-md border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 shadow-lg transition-all cursor-pointer shrink-0"
              >
                <ArrowLeft size={14} />
                <span>Back</span>
              </button>

              <div className="pointer-events-auto px-3 py-1.5 rounded-xl bg-slate-950/75 backdrop-blur-md border border-blue-400/35 text-xs font-bold text-blue-100 flex items-center gap-1.5 shadow-lg min-w-0">
                <Users size={13} className="text-blue-400 shrink-0" />
                <span className="truncate">You &amp; {displayName}</span>
              </div>
            </>
          ) : (
            <>
              <div className="pointer-events-auto flex flex-col gap-1 min-w-0 flex-1 max-w-[52%]">
                <div className="px-2.5 py-1.5 rounded-xl bg-stone-950/90 border border-white/12 shadow-lg">
                  <div className="text-xs font-black text-white truncate leading-tight">
                    {displayName}&apos;s Gym
                  </div>
                  {(rank.name || leagueStandingText) && (
                    <div className="flex items-center gap-1.5 mt-0.5 text-[10px] font-bold text-slate-300 truncate">
                      {rank.name && (
                        <span className="inline-flex items-center gap-1 text-amber-300 truncate">
                          <Trophy size={10} className="shrink-0" />
                          <span className="truncate">{rank.name}</span>
                        </span>
                      )}
                      {rank.name && leagueStandingText && (
                        <span className="text-slate-500">·</span>
                      )}
                      {leagueStandingText && (
                        <span className="inline-flex items-center gap-1 shrink-0">
                          <span
                            className="w-1.5 h-1.5 rounded-full inline-block"
                            style={{
                              backgroundColor: league.colorHex || '#60a5fa',
                            }}
                          />
                          <span>{leagueStandingText}</span>
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>

              {!isFaceBuilderOpen && (
                <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
                  {onSelectFriend && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowPhysiquePopover(false);
                        setShowFriendPicker((v) => !v);
                      }}
                      className="px-2.5 min-h-[36px] rounded-xl bg-slate-900/85 hover:bg-slate-800 active:scale-95 backdrop-blur-md border border-white/15 text-[11px] font-bold text-slate-100 flex items-center gap-1 shadow-lg transition-all cursor-pointer whitespace-nowrap"
                      title="Visit your friends' gym"
                    >
                      <Users size={13} className="text-cyan-300 shrink-0" />
                      <span>Friends</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setShowPhysiquePopover(false);
                      setShowFriendPicker(false);
                      onOpenFaceBuilder?.();
                    }}
                    className="px-2.5 min-h-[36px] rounded-xl bg-blue-600/90 hover:bg-blue-500 active:scale-95 backdrop-blur-md border border-blue-400/40 text-[11px] font-black uppercase tracking-wider text-white flex items-center gap-1 shadow-lg shadow-blue-950/50 transition-all cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles size={13} className="shrink-0" />
                    <span>Face</span>
                  </button>
                </div>
              )}
            </>
          )}
        </div>

        {/* Friend Gym Picker Popover */}
        {isFriendPickerVisible && (
          <div className="pointer-events-auto bg-slate-950/92 backdrop-blur-xl border border-white/15 rounded-2xl p-3 shadow-2xl text-white max-h-[45dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <Users size={14} className="text-cyan-300" />
                <span className="text-xs font-black uppercase tracking-wider">
                  Visit Your Friends&apos; Gym
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowFriendPicker(false)}
                className="p-1 rounded-lg bg-white/5 hover:bg-white/10 text-slate-300 cursor-pointer"
              >
                <X size={14} />
              </button>
            </div>
            {friendsList.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">
                No friends added yet. Add lifters in the Social tab to visit their 3D gyms side-by-side!
              </div>
            ) : (
              <div className="space-y-1.5">
                {friendsList.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setShowFriendPicker(false);
                      onSelectFriend?.(f);
                    }}
                    className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-white/5 hover:bg-cyan-500/15 border border-white/10 hover:border-cyan-400/35 text-left transition-all cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white truncate">{f.name}</div>
                      <div className="text-[10px] text-slate-400 truncate">
                        {f.rankName} · {f.leagueTier}
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1 text-[10px] font-bold text-cyan-300 shrink-0">
                      Visit <ChevronRight size={13} />
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Camera Quick-Pills (hidden while Face Builder is open so nothing overlaps the face) */}
        {!isFaceBuilderOpen && (
          <div className="flex items-center justify-center">
            <div className="pointer-events-auto inline-flex items-center gap-1 p-1 rounded-full bg-stone-950/90 border border-white/12 shadow-lg">
              {CAMERA_MODES.map((mode) => {
                const active =
                  cameraMode === mode.id ||
                  (mode.id === 'avatar' && cameraMode === 'body');
                return (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => onChangeCameraMode?.(mode.id)}
                    className={`px-3 py-1 rounded-full text-[11px] font-bold transition-all cursor-pointer ${
                      active
                        ? 'bg-red-800 text-amber-50 shadow-sm'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* BOTTOM HUD (Hidden while Face Builder Sheet is open) */}
      {!isFaceBuilderOpen && (
        <div className="flex flex-col gap-2">
          {/* Hypertrophy 3-Pillar Popover Card */}
          {isPopoverVisible && (
            <div className="pointer-events-auto bg-slate-950/92 backdrop-blur-xl border border-white/15 rounded-2xl p-3.5 shadow-2xl text-white">
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Dumbbell size={14} className="text-blue-400 shrink-0" />
                  <span className="text-xs font-black uppercase tracking-wider truncate">
                    Physique Breakdown
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${getImbalanceStyle(
                      imbalanceLabel
                    )}`}
                  >
                    {imbalanceLabel}
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPhysiquePopover(false)}
                    aria-label="Close Physique Breakdown"
                    className="w-6 h-6 rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-300 cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {/* Upper Column */}
                <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wide text-blue-300">
                      Upper
                    </span>
                    <span className="text-xs font-black text-white tabular-nums">
                      {upperStep}/10
                    </span>
                  </div>
                  <PillarBar
                    label={hypertrophy.muscleCondition ? 'Training history' : 'Volume'}
                    value={upperBreakdown.volume}
                    colorClass="bg-blue-500"
                  />
                  <PillarBar
                    label={hypertrophy.muscleCondition ? 'Best benchmark' : 'Strength'}
                    value={upperBreakdown.strength}
                    colorClass="bg-indigo-400"
                  />
                  <PillarBar
                    label={hypertrophy.muscleCondition ? 'Condition' : 'Consistency'}
                    value={upperBreakdown.consistency}
                    colorClass="bg-cyan-400"
                  />
                  <div className="pt-1 border-t border-white/10 flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">Active Weeks</span>
                    <span className="font-mono font-bold text-slate-200 tabular-nums">
                      {upperBreakdown.activeWeeks ?? 0} wks
                    </span>
                  </div>
                </div>

                {/* Lower Column */}
                <div className="p-2.5 rounded-xl bg-white/[0.04] border border-white/10 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wide text-purple-300">
                      Lower
                    </span>
                    <span className="text-xs font-black text-white tabular-nums">
                      {lowerStep}/10
                    </span>
                  </div>
                  <PillarBar
                    label={hypertrophy.muscleCondition ? 'Training history' : 'Volume'}
                    value={lowerBreakdown.volume}
                    colorClass="bg-purple-500"
                  />
                  <PillarBar
                    label={hypertrophy.muscleCondition ? 'Best benchmark' : 'Strength'}
                    value={lowerBreakdown.strength}
                    colorClass="bg-fuchsia-400"
                  />
                  <PillarBar
                    label={hypertrophy.muscleCondition ? 'Condition' : 'Consistency'}
                    value={lowerBreakdown.consistency}
                    colorClass="bg-pink-400"
                  />
                  <div className="pt-1 border-t border-white/10 flex items-center justify-between text-[10px]">
                    <span className="text-slate-400">Active Weeks</span>
                    <span className="font-mono font-bold text-slate-200 tabular-nums">
                      {lowerBreakdown.activeWeeks ?? 0} wks
                    </span>
                  </div>
                </div>
              </div>

              <div className="mt-2.5 text-[10px] text-slate-400 text-center">
                {hypertrophy.muscleCondition
                  ? 'Size follows your training history and current condition. Benchmarks add up to 3 points per muscle.'
                  : 'Earned from training volume, proven lifts and recent consistency.'}
              </div>
            </div>
          )}

          {/* Compact Glassmorphic Bottom Stats Bar */}
          <div className="pointer-events-auto bg-stone-950/90 border border-stone-700 rounded-2xl p-2.5 shadow-xl space-y-2">
            {/* Read-Only Proven Maxes */}
            <div>
              <div className="flex items-center gap-1 text-[9px] font-black uppercase tracking-widest text-slate-400 mb-1 px-0.5">
                <Lock size={9} className="text-amber-400" />
                <span>Proven Maxes</span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {[
                  { label: 'Squat', value: provenMaxes.squatKg },
                  { label: 'Bench', value: provenMaxes.benchKg },
                  { label: 'Deadlift', value: provenMaxes.deadliftKg },
                  { label: 'Max DB', value: provenMaxes.maxDumbbellKg },
                ].map((lift) => (
                  <div
                    key={lift.label}
                    className="px-2 py-1 rounded-xl bg-white/[0.04] border border-white/8 text-center"
                  >
                    <div className="text-[9px] font-semibold uppercase tracking-wider text-slate-400">
                      {lift.label}
                    </div>
                    <div className="text-[11px] font-black text-white tabular-nums">
                      {formatKg(lift.value)}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive Physique Hypertrophy Pill */}
            <button
              type="button"
              onClick={() => setShowPhysiquePopover((v) => !v)}
              aria-expanded={showPhysiquePopover}
              className="w-full px-2.5 py-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] active:scale-[0.99] border border-white/10 flex items-center justify-between gap-2 transition-all cursor-pointer"
            >
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-100 tabular-nums truncate">
                <Info size={12} className="text-blue-400 shrink-0" />
                <span className="truncate">
                  Upper {upperStep}/10 · Lower {lowerStep}/10
                </span>
              </div>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${getImbalanceStyle(
                  imbalanceLabel
                )}`}
              >
                {imbalanceLabel}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default GymStatsOverlay;
