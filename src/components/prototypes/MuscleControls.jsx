import React from 'react';
import { physiquePreset } from './physiquePresets';
import { MUSCLES } from '../../utils/avatar/muscleScores';
import { diagnosticProfiles } from '../../../avatar_pipeline/astra_handoff/morph_contract.json';

const groups = [
  ['Chest & shoulders', ['chest', 'front_delt', 'side_delt', 'rear_delt', 'traps', 'sternocleidomastoid']],
  ['Arms', ['biceps', 'triceps', 'forearms']],
  ['Back & core', ['lats', 'rhomboids', 'erectors', 'core', 'obliques']],
  ['Legs & hips', ['quads', 'hamstrings', 'calves', 'glutes', 'adductors', 'abductors', 'hip_flexors']],
];
const labels = {
  sternocleidomastoid: 'Neck (SCM)', erectors: 'Spinal erectors', core: 'Abs',
  lats: 'Lats', front_delt: 'Front delts', side_delt: 'Side delts', rear_delt: 'Rear delts',
};
const presets = {
  beginner: 'Lean', balanced: 'Balanced', maximum: 'Maximum',
  upper_only: 'Upper body', lower_only: 'Lower body', arms_only: 'Arms', back_only: 'Back',
};
const title = k => labels[k] || k[0].toUpperCase() + k.slice(1).replaceAll('_', ' ');
function Slider({ name, label, value, onChange }) {
  return <label className="flex items-center gap-3 text-xs min-h-8 text-slate-200">
    <span className="w-24 shrink-0">{label}</span>
    <input type="range" min="0" max="100" step="1" value={value}
      aria-label={name} aria-valuetext={value + '%'} onChange={e => onChange(e.target.valueAsNumber)}
      className="min-w-0 flex-1 h-6 cursor-pointer accent-cyan-400" />
    <span className="text-right font-mono text-cyan-300 w-9">{value}%</span>
  </label>;
}

export default function MuscleControls({ scores, setScores }) {
  const average = Math.round(MUSCLES.reduce((sum,k) => sum + scores[k], 0) / MUSCLES.length);
  const mixed = MUSCLES.some(k => scores[k] !== average);
  return <section aria-label="Muscle preview" className="space-y-3">
    <div className="text-[11px] leading-4 text-slate-400">Preview only · Your gym follows your training.</div>
    <div className="grid grid-cols-3 gap-1.5">
      {Object.entries(presets).map(([name,label]) => {
        const preset = physiquePreset(name);
        return <button key={name} type="button" onClick={() => setScores(preset)}
          aria-pressed={MUSCLES.every(k => scores[k] === preset[k])}
          className="text-[11px] py-2 rounded-lg bg-white/5 text-slate-200 hover:bg-white/10 aria-pressed:bg-cyan-700 aria-pressed:text-white">
          {label}
        </button>;
      })}
      <select aria-label="Profile" value="" onChange={e => setScores(physiquePreset(e.target.value))}
        className="col-span-2 text-[11px] bg-slate-800 text-slate-200 rounded-lg px-2">
        <option value="" disabled>All presets</option>
        {Object.keys(diagnosticProfiles).map(k => <option value={k} key={k}>{presets[k] || title(k)}</option>)}
      </select>
    </div>
    <div className="bg-cyan-400/5 px-2 rounded-lg border border-cyan-300/15">
      <Slider name="All muscles" label="All muscles" value={average}
        onChange={v => setScores(Object.fromEntries(MUSCLES.map(k => [k,v])))} />
      {mixed && <p className="text-[10px] pb-2 text-slate-400">Showing the average. Drag to set all muscles equally.</p>}
    </div>
    {groups.map(([group,keys]) => <fieldset key={group} className="border-t border-white/10">
      <legend className="text-cyan-400 text-[10px] font-bold uppercase tracking-widest pr-2">{group}</legend>
      {keys.map(k => <Slider key={k} name={k} label={title(k)} value={scores[k]}
        onChange={v => setScores(prev => ({ ...prev, [k]: v }))} />)}
    </fieldset>)}
  </section>;
}
