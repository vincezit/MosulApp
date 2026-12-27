import React from 'react';
import { routines, initialTraining } from './trainingSimulation.js';

const sliders = [
  ['weeks','Weeks trained',0,260],
  ['sets','Sets per exercise / week',1,24],
  ['frequency','Training days / week',1,7],
  ['rest','Days off',0,180],
  ['comeback','Weeks back',0,52],
];

export default function TrainingPreview({ preview, children }) {
  const { enabled, setEnabled, config, setConfig, result } = preview;
  const change = patch => setConfig(previous => ({ ...previous, ...patch }));
  return <section className="space-y-3 text-xs text-slate-200">
    <div className="grid grid-cols-2 gap-1.5 [&_button[aria-pressed=true]]:bg-cyan-700">
      <button className="rounded bg-slate-800 p-2" aria-pressed={!enabled} onClick={()=>setEnabled(false)}>Manual</button>
      <button className="rounded bg-slate-800 p-2" aria-pressed={enabled} onClick={()=>setEnabled(true)}>Training history</button>
    </div>
    {!enabled ? children : <div className="space-y-3" aria-label="Training simulator">
      <div className="flex items-center justify-between">
        <select className="rounded bg-slate-800 p-2" aria-label="Routine" value={config.routine}
          onChange={e=>change({routine:e.target.value})}>
          {Object.keys(routines).map(k=><option key={k}>{k}</option>)}
        </select>
        <button className="rounded bg-slate-800 p-2" onClick={()=>setConfig(initialTraining)}>Reset history</button>
      </div>
      <p className="text-slate-400 leading-4">Preview only · {routines[config.routine].join(' · ')}</p>
      <div className="flex justify-around rounded-lg bg-cyan-400/10 p-2 text-cyan-200 font-semibold" aria-live="polite">
        <span>Upper {result.upperScore}%</span><span>Lower {result.lowerScore}%</span>
      </div>
      {sliders.map(([key,label,min,max])=><label key={key} className="block">
        <span className="flex justify-between">{label}<b className="font-mono text-cyan-300">{config[key]}</b></span>
        <input aria-label={label} type="range" className="w-full h-5 accent-cyan-400" min={min}
          max={key==='frequency'?Math.min(max,config.sets):max} value={config[key]}
          onChange={e=>change({[key]:e.target.valueAsNumber,...(key==='sets' && {frequency:Math.min(config.frequency,e.target.valueAsNumber)})})}/>
      </label>)}
      <label className="flex items-center gap-2"><input type="checkbox" checked={config.breaks}
        onChange={e=>change({breaks:e.target.checked})}/>3 weeks off every 13 weeks</label>
      <div className="grid grid-cols-[1fr_auto_auto] gap-x-3 gap-y-1.5 text-right tabular-nums">
        <span className="text-left">Muscle</span><span>Size</span><span>Condition</span>
        {Object.entries(result.muscleScores).map(([k,v])=><React.Fragment key={k}>
          <span className="text-left capitalize">{k==='sternocleidomastoid'?'Neck':k.replaceAll('_',' ')}</span>
          <span className="text-cyan-300">{Math.round(v)}%</span>
          <span>{Math.round(result.muscleCondition[k])}%</span>
        </React.Fragment>)}
      </div>
    </div>}
  </section>;
}
