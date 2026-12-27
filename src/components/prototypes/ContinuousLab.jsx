import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { addGymLighting } from '../../avatar/gymLighting';
import { createContinuousAvatarController } from '../../avatar/continuousAvatarLoader';
import { DEFAULT_HEAD_CONFIG, DEFAULT_FEMALE_HEAD_CONFIG, HAIR_STYLES_3D, HEAD_MORPH_SLIDERS } from '../../avatar/headBuilderLoader';
import TrainingPreview from './TrainingPreview';
import { useTrainingPreview } from './useTrainingPreview';
import MuscleControls from './MuscleControls';
import { physiquePreset } from './physiquePresets';

const views = { Front: 0, 'Three-quarter': .72, Side: Math.PI / 2, Back: Math.PI };

export default function ContinuousLab() {
  const mount = useRef(null);
  const stage = useRef(null);
  const [edition, setEdition] = useState('peak');
  const [vascularity, setVascularity] = useState(100);
  const [gym, setGym] = useState(true);
  const [scores, setScores] = useState(() => physiquePreset('maximum'));
  const [gender, setGender] = useState('male');
  const training = useTrainingPreview(gender);
  const [head, setHead] = useState(DEFAULT_HEAD_CONFIG);
  const [tone, setTone] = useState(.36);
  const [view, setView] = useState('Front');
  const [focus, setFocus] = useState('Body');
  const [wire, setWire] = useState(false);
  const [status, setStatus] = useState('Loading');
  useEffect(() => {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1e2631);
    const anchor = new THREE.Group();
    const camera = new THREE.OrthographicCamera(-1,1,1,-1,.01,20);
    const light = new THREE.DirectionalLight(0xfff0de,2.25);
    light.position.set(2.8,3.8,3.2);
    const rim = new THREE.PointLight(0x8bb6e0,1.75,11,1.3);
    rim.position.set(-1.5,2.35,-.8);
    const studioLights = new THREE.Group(), gymLights = new THREE.Group();
    studioLights.add(light, rim, new THREE.HemisphereLight(0xd5e1fc,0x9199af,1.58));
    addGymLighting(gymLights);
    scene.add(anchor, studioLights, gymLights);
    const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    const node = mount.current;
    node.appendChild(renderer.domElement);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    const draw = () => {
      const w = node.clientWidth, h = node.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w,h);
      camera.left = -w/h;
      camera.right = w/h;
      const focus = camera.userData.focus;
      camera.zoom = focus === 'Face' ? 4.1 : Math.min(focus === 'Torso' ? 2.1 : 1, w / h * 2.14);
      camera.updateProjectionMatrix();
      renderer.render(scene,camera);
    };
    const observer = new ResizeObserver(draw);
    observer.observe(node);
    stage.current = { anchor, camera, studioLights, gymLights, draw };
    return () => {
      observer.disconnect();
      renderer.dispose();
      renderer.domElement.remove();
    };
  }, []);
  useEffect(() => {
    const stageNow = stage.current;
    const controller = createContinuousAvatarController(stageNow.anchor, { fallback: false, edition });
    stageNow.avatar = controller;
    return () => controller.dispose();
  }, [edition]);

  useEffect(() => {
    const { anchor, camera, studioLights, gymLights, avatar, draw } = stage.current;
    studioLights.visible = !gym;
    gymLights.visible = gym;
    anchor.position.set(gym ? .75 : 0, 0, gym ? .15 : 0);
    const node = mount.current;
    node.setAttribute('aria-busy', 'true');
    let active = true;
    const timer = setTimeout(() => setStatus('Loading'), 150);
    avatar.update({ gender, skinTone: tone, headConfig: head, hypertrophy: training.result ?? { muscleScores: scores } }, wire, vascularity / 100)
      .then(() => {
        if (!active) return;
        anchor.rotation.y = views[view] + (gym ? .25 : 0);
        camera.userData.focus = focus;
        const height = focus === 'Face' ? 1.65 : focus === 'Torso' ? 1.235 : .93;
        camera.position.set(0, height * (gender === 'female' ? .912 : 1), 4);
        if (gym) {
          camera.position.add(anchor.position);
          camera.position.x += Math.sin(.25) * 4;
          camera.position.z += (Math.cos(.25) - 1) * 4;
        }
        camera.rotation.y = gym ? .25 : 0;
        draw();
        setStatus('Ready');
      }).catch(e => { if (active) setStatus(e.message); }).finally(() => {
        if (active) node.setAttribute('aria-busy', 'false');
        clearTimeout(timer);
      });
    return () => { active = false; clearTimeout(timer); };
  }, [training.result, scores, gender, head, tone, wire, view, focus, edition, gym, vascularity]);

  return <main className="flex h-dvh text-slate-200 bg-slate-950 text-xs max-sm:flex-col">
    <div className="flex-1 min-h-0 min-w-0" ref={mount} />
    <aside className="p-4 space-y-3 overflow-auto w-80 max-sm:w-full max-sm:h-2/5 [&_button]:p-2 [&_button]:bg-slate-800 [&_button]:rounded [&_select]:bg-slate-800 [&_select]:p-2">
      <div className="flex items-center justify-between">
        <h1 className="font-bold text-base">Physique studio</h1>
        <output className="text-slate-400">{status}</output>
      </div>
      <div className="grid grid-cols-3 gap-1.5 [&_button[aria-pressed=true]]:bg-cyan-700">
        <button aria-pressed={edition === 'peak'} onClick={() => setEdition('peak')}>Peak</button>
        <button aria-pressed={edition === 'finish'} onClick={() => setEdition('finish')}>Revised</button>
        <button aria-pressed={edition === 'base'} onClick={() => setEdition('base')}>Previous</button>
      </div>
      <label className="flex items-center gap-3 text-xs min-h-8 has-[:disabled]:opacity-40">
        Vascularity
        <input aria-label="Vascularity" className="flex-1 min-w-0 h-6 cursor-pointer accent-cyan-400"
          type="range" min="0" max="100" step="1" value={vascularity} disabled={edition !== 'peak'}
          aria-valuetext={vascularity + '%'} onChange={e => setVascularity(e.target.valueAsNumber)} />
        <span className="font-mono text-cyan-300 w-9 text-right">{edition === 'peak' ? vascularity + '%' : 'Off'}</span>
      </label>
      <div className="grid grid-cols-2 gap-1.5 [&_button[aria-pressed=true]]:bg-cyan-700">
        <button aria-pressed={gym} onClick={() => setGym(true)}>Gym lighting</button>
        <button aria-pressed={!gym} onClick={() => setGym(false)}>Studio lighting</button>
      </div>
      <div className="flex gap-1 flex-wrap [&_button[aria-pressed=true]]:bg-cyan-700">
        {['male','female'].map(g => <button key={g} aria-pressed={g === gender} onClick={() => {
          setGender(g); setHead(g === 'male' ? DEFAULT_HEAD_CONFIG : DEFAULT_FEMALE_HEAD_CONFIG);
        }}>{g}</button>)}
        {['Body','Torso','Face'].map(k => <button key={k} aria-pressed={focus === k} onClick={() => setFocus(k)}>{k}</button>)}
        <button aria-pressed={wire} onClick={() => setWire(!wire)}>Wire</button>
        {Object.keys(views).map(k => <button key={k} aria-pressed={k === view} onClick={() => setView(k)}>{k}</button>)}
      </div>
      <TrainingPreview preview={training}><MuscleControls scores={scores} setScores={setScores} /></TrainingPreview>
      <select aria-label="Hair" value={head.hairStyle} onChange={e => setHead({ ...head, hairStyle: e.target.value })}>
        {HAIR_STYLES_3D.map(h => <option key={h.id}>{h.id}</option>)}
      </select>
      <label className="block">Skin <input type="range" min="0" max="1" step=".01" value={tone} onChange={e => setTone(+e.target.value)} /></label>
      {HEAD_MORPH_SLIDERS.map(({ key, label, min, max }) => <label key={key} className="flex justify-between">{label}
        <input type="range" min={min} max={max} step=".01" value={head.morphs[key]} onChange={e => setHead({ ...head, morphs: { ...head.morphs, [key]: +e.target.value } })} />
      </label>)}
    </aside>
  </main>;
}
