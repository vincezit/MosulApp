import { FACE_DETAILS } from '../../utils/avatar/faceControls.js';
import { EXPRESSIONS } from '../../utils/avatar/expressions.js';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import { X, Check, RotateCcw, Sparkles, Sliders, Smile } from 'lucide-react';
import {
  HAIR_STYLES_3D,
  HAIR_COLOR_PRESETS,
  EYE_COLOR_PRESETS,
  HEAD_MORPH_SLIDERS,
  DEFAULT_HEAD_CONFIG,
  DEFAULT_FEMALE_HEAD_CONFIG,
} from '../../avatar/headBuilderLoader';
import { SKIN_TONE_STOPS } from '../../avatar/skinToneUtils';

const GROUPS = {
  shape: ['Jaw & cheeks', 'Head'],
  features: ['Eyes', 'Eyelids', 'Brows', 'Nose', 'Mouth'],
};
const ORIGINAL = {
  Head: ['masculine', 'feminine', 'head_square', 'head_round'],
  'Jaw & cheeks': ['jaw_wide', 'chin_strong', 'cheekbones'],
  Eyes: ['eye_size'],
  Nose: ['nose_wide', 'nose_long'],
  Mouth: ['mouth_wide', 'lips_full'],
};
const TABS = [
  { id: 'style', label: 'Style', icon: Sparkles },
  { id: 'shape', label: 'Shape', icon: Sliders },
  { id: 'features', label: 'Features', icon: Smile },
];

function getNearestSkinToneStop(value01) {
  const t = Math.max(0, Math.min(1, Number(value01 ?? 0.36)));
  let nearest = SKIN_TONE_STOPS[0];
  let bestDist = Infinity;
  for (const stop of SKIN_TONE_STOPS) {
    const dist = Math.abs(stop.t - t);
    if (dist < bestDist) {
      bestDist = dist;
      nearest = stop;
    }
  }
  return nearest;
}

function formatMorphValue(val) {
  const n = Number(val || 0);
  const pct = Math.round(n * 100);
  return pct > 0 ? `+${pct}%` : `${pct}%`;
}

export function FaceBuilderSheet({
  isOpen,
  onClose,
  headConfig,
  skinTone = 0.36,
  gender = 'male',
  onChangeHeadConfig,
  onChangeSkinTone,
  onChangeGender,
  onSave,
  isSaving = false,
}) {
  const [activeTab, setActiveTab] = useState('style');
  const [justSaved, setJustSaved] = useState(false);
  const savedTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    };
  }, []);

  const safeHeadConfig = useMemo(
    () => ({
      ...DEFAULT_HEAD_CONFIG,
      ...(headConfig || {}),
      morphs: {
        ...DEFAULT_HEAD_CONFIG.morphs,
        ...(headConfig?.morphs || {}),
      },
    }),
    [headConfig]
  );

  const skinGradient = useMemo(() => {
    const stops = SKIN_TONE_STOPS.map(
      (s) => `${s.swatch} ${Math.round(s.t * 100)}%`
    ).join(', ');
    return `linear-gradient(to right, ${stops})`;
  }, []);

  const [group, setGroup] = useState('');
  const groups = GROUPS[activeTab];
  const selected = groups?.includes(group) ? group : groups?.[0];

  if (!isOpen) return null;

  const currentToneStop = getNearestSkinToneStop(skinTone);
  const activeHairColorObj = HAIR_COLOR_PRESETS.find(
    (c) => c.hex.toLowerCase() === (safeHeadConfig.hairColor || '').toLowerCase()
  );
  const activeEyeColorObj = EYE_COLOR_PRESETS.find(
    (c) => c.hex.toLowerCase() === (safeHeadConfig.eyeColor || '').toLowerCase()
  );

  const updateHeadField = (patch) => {
    onChangeHeadConfig?.({
      ...safeHeadConfig,
      ...patch,
    });
  };

  const updateMorph = (key, value) => {
    onChangeHeadConfig?.({
      ...safeHeadConfig,
      morphs: {
        ...safeHeadConfig.morphs,
        [key]: value,
      },
    });
  };

  const handleResetFace = () => {
    const base = gender === 'female' ? DEFAULT_FEMALE_HEAD_CONFIG : DEFAULT_HEAD_CONFIG;
    onChangeHeadConfig?.({
      ...base,
      morphs: { ...base.morphs },
    });
  };

  const handleGenderSwitch = (targetGender) => {
    if (targetGender === gender) return;
    onChangeGender?.(targetGender);
    const isFemale = targetGender === 'female';
    const targetBase = isFemale ? DEFAULT_FEMALE_HEAD_CONFIG : DEFAULT_HEAD_CONFIG;
    const prevDefaultHair = isFemale ? 'short02' : 'ponytail01';
    onChangeHeadConfig?.({
      ...safeHeadConfig,
      hairStyle:
        !safeHeadConfig.hairStyle || safeHeadConfig.hairStyle === prevDefaultHair
          ? targetBase.hairStyle
          : safeHeadConfig.hairStyle,
      morphs: {
        ...safeHeadConfig.morphs,
        masculine: targetBase.morphs.masculine,
        feminine: targetBase.morphs.feminine,
        jaw_wide: targetBase.morphs.jaw_wide,
        chin_strong: targetBase.morphs.chin_strong,
        cheekbones: targetBase.morphs.cheekbones,
        lips_full: targetBase.morphs.lips_full,
      },
    });
  };

  const handleSaveClick = async () => {
    if (isSaving) return;
    try {
      await onSave?.();
      setJustSaved(true);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      savedTimerRef.current = setTimeout(() => setJustSaved(false), 1800);
    } catch {
      // Parent handles save errors
    }
  };

  const renderSliderRow = (slider) => {
    const val = Number(safeHeadConfig.morphs?.[slider.key] ?? 0);
    return (
      <div key={slider.key} className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-semibold text-slate-200">{slider.label}</span>
          <span className="font-mono text-[10px] text-slate-400 tabular-nums">
            {formatMorphValue(val)}
          </span>
        </div>
        <input
          type="range"
          min={slider.min}
          max={slider.max}
          step={0.01}
          value={val}
          onChange={(e) => updateMorph(slider.key, parseFloat(e.target.value))}
          aria-label={slider.label}
          className="block w-full h-6 cursor-pointer accent-blue-500"
        />
      </div>
    );
  };

  return (
    <div
      className="absolute inset-x-0 bottom-0 z-30 flex flex-col max-h-[45dvh] bg-slate-950/82 backdrop-blur-xl border-t border-white/15 rounded-t-3xl shadow-[0_-12px_40px_rgba(0,0,0,0.65)] text-white select-none"
      role="dialog"
      aria-label="Face Builder"
    >
      {/* Drag Handle */}
      <div className="flex justify-center pt-2 pb-1 shrink-0">
        <div className="w-9 h-1 rounded-full bg-white/20" />
      </div>

      {/* Header */}
      <div className="flex items-center justify-between px-4 pb-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles size={15} className="text-blue-400 shrink-0" />
          <h3 className="text-xs font-black uppercase tracking-wider text-white truncate">
            Face Builder
          </h3>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleSaveClick}
            disabled={isSaving}
            className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase tracking-wider flex items-center gap-1.5 transition-all cursor-pointer ${
              justSaved
                ? 'bg-emerald-500/90 text-white shadow-sm shadow-emerald-500/30'
                : 'bg-blue-600 hover:bg-blue-500 active:scale-95 text-white shadow-sm shadow-blue-500/30'
            } disabled:opacity-60`}
          >
            {justSaved ? (
              <>
                <Check size={13} strokeWidth={3} />
                <span>Saved</span>
              </>
            ) : (
              <span>{isSaving ? 'Saving…' : 'Save'}</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              setJustSaved(false);
              onClose?.();
            }}
            aria-label="Close Face Builder"
            className="w-7 h-7 rounded-xl bg-white/10 hover:bg-white/15 active:scale-95 flex items-center justify-center text-slate-300 hover:text-white transition-all cursor-pointer"
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Editor tabs */}
      <div className="px-4 pb-2 shrink-0">
        <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-900/90 border border-white/10">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                aria-pressed={active}
                onClick={() => setActiveTab(tab.id)}
                className={`py-2 px-0.5 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <Icon size={12} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {groups && (
        <div className="mx-4 flex gap-1 pb-1 shrink-0">
          {groups.map(name => (
            <button
              type="button"
              key={name}
              aria-pressed={selected === name}
              onClick={() => setGroup(name)}
              className="flex-1 rounded-lg py-2 text-[11px] font-semibold text-slate-400 aria-pressed:bg-blue-500/20 aria-pressed:text-blue-200"
            >
              {name}
            </button>
          ))}
        </div>
      )}

      {/* Scrollable Tab Body */}
      <div
        key={selected || activeTab}
        className="flex-1 overflow-y-auto px-4 pb-5 pt-1 space-y-3.5 overscroll-contain"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {activeTab === 'style' && (
          <>
            {/* Gender Toggle */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Physique &amp; Face Base
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {[
                  { id: 'male', label: 'Male' },
                  { id: 'female', label: 'Female' },
                ].map((opt) => {
                  const active = (gender || 'male') === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => handleGenderSwitch(opt.id)}
                      className={`py-1.5 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-500/20 border-blue-400/70 text-white'
                          : 'bg-slate-900/70 border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <fieldset className="space-y-1.5">
              <legend className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Expression
              </legend>
              <div className="grid grid-cols-4 gap-1">
                {EXPRESSIONS.map(expression => (
                  <button
                    key={expression}
                    type="button"
                    aria-pressed={(safeHeadConfig.expression ?? 'neutral') === expression}
                    onClick={() => updateHeadField({ expression })}
                    className="min-h-10 rounded-xl border border-white/10 bg-slate-900/70 text-[11px] font-bold capitalize text-slate-300 aria-pressed:border-blue-400/70 aria-pressed:bg-blue-500/20 aria-pressed:text-white"
                  >
                    {expression}
                  </button>
                ))}
              </div>
            </fieldset>

            {/* Skin Tone Slider */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                <span className="text-slate-400">Skin Tone</span>
                <span className="flex items-center gap-1.5 text-slate-200 normal-case font-semibold">
                  <span
                    className="w-2.5 h-2.5 rounded-full border border-white/30 inline-block"
                    style={{ backgroundColor: currentToneStop.swatch }}
                  />
                  {currentToneStop.label}
                </span>
              </div>
              <div className="relative flex items-center py-1">
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.01}
                  value={Number(skinTone ?? 0.36)}
                  onChange={(e) => onChangeSkinTone?.(parseFloat(e.target.value))}
                  aria-label="Skin Tone"
                  className="w-full h-3 rounded-full appearance-none cursor-pointer border border-white/15 accent-white"
                  style={{ background: skinGradient }}
                />
              </div>
            </div>

            {/* Hairstyle Grid */}
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                Hairstyle
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {HAIR_STYLES_3D.map((style) => {
                  const active = safeHeadConfig.hairStyle === style.id;
                  return (
                    <button
                      key={style.id}
                      type="button"
                      onClick={() => updateHeadField({ hairStyle: style.id })}
                      className={`px-2 py-1.5 rounded-xl text-[11px] font-semibold border truncate transition-all cursor-pointer ${
                        active
                          ? 'bg-blue-500/25 border-blue-400 text-white shadow-sm'
                          : 'bg-slate-900/70 border-white/10 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      {style.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Hair Color Swatches */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                <span className="text-slate-400">Hair Color</span>
                <span className="text-slate-300 normal-case font-semibold">
                  {activeHairColorObj?.name || 'Custom'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {HAIR_COLOR_PRESETS.map((preset) => {
                  const active =
                    (safeHeadConfig.hairColor || '').toLowerCase() ===
                    preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      aria-label={preset.name}
                      onClick={() => updateHeadField({ hairColor: preset.hex })}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        active
                          ? 'border-blue-400 scale-110 ring-2 ring-blue-400/40'
                          : 'border-white/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  );
                })}
              </div>
            </div>

            {/* Eye Color Swatches */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider">
                <span className="text-slate-400">Eye Tint</span>
                <span className="text-slate-300 normal-case font-semibold">
                  {activeEyeColorObj?.name || 'Natural'}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {EYE_COLOR_PRESETS.map((preset) => {
                  const active =
                    (safeHeadConfig.eyeColor || '').toLowerCase() ===
                    preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      title={preset.name}
                      aria-label={preset.name}
                      onClick={() => updateHeadField({ eyeColor: preset.hex })}
                      className={`w-7 h-7 rounded-full border-2 transition-transform cursor-pointer ${
                        active
                          ? 'border-blue-400 scale-110 ring-2 ring-blue-400/40'
                          : 'border-white/25 hover:scale-105'
                      }`}
                      style={{ backgroundColor: preset.hex }}
                    />
                  );
                })}
              </div>
            </div>
          </>
        )}

        {selected && (
          <div className="space-y-3 pt-0.5">
            <div className="space-y-2.5">
              {HEAD_MORPH_SLIDERS.filter(s => ORIGINAL[selected]?.includes(s.key)).map(renderSliderRow)}
              {FACE_DETAILS.filter(s => s.group === selected).map(renderSliderRow)}
            </div>

            <div className="pt-1">
              <button
                type="button"
                onClick={handleResetFace}
                className="w-full py-2 rounded-xl bg-white/5 hover:bg-white/10 active:scale-[0.99] border border-white/10 text-xs font-bold text-slate-300 hover:text-white flex items-center justify-center gap-1.5 transition-all cursor-pointer"
              >
                <RotateCcw size={13} />
                <span>Reset Face</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default FaceBuilderSheet;
