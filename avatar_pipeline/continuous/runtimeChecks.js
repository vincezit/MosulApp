import * as THREE from 'three';
import { createContinuousAvatarController } from '../../src/avatar/continuousAvatarLoader.js';
import { DEFAULT_HEAD_CONFIG, DEFAULT_FEMALE_HEAD_CONFIG, HEAD_MORPH_SLIDERS } from '../../src/avatar/headBuilderLoader.js';
import { MUSCLES } from '../../src/utils/avatar/muscleScores.js';
import contract from '../astra_handoff/morph_contract.json';

function require(ok, message) { if (!ok) throw Error(message); }
const profile = (gender, hairStyle, score, skinTone=.36, extreme=null) => {
  const head = gender === 'female' ? DEFAULT_FEMALE_HEAD_CONFIG : DEFAULT_HEAD_CONFIG;
  return { gender, skinTone, upperStep:4, lowerStep:7,
    headConfig: { ...head, hairStyle, morphs: extreme === null ? head.morphs :
      Object.fromEntries(HEAD_MORPH_SLIDERS.map(s=>[s.key, s[extreme]])) },
    hypertrophy: {muscleScores:Object.fromEntries(MUSCLES.map((k,i)=>[k, typeof score === 'number' ? score : score[i]]))} };
};
const skin = group => group.getObjectByProperty('isMesh',true)?.parent &&
  group.getObjectsByProperty('isMesh',true).find(m=>m.material.name==='Skin');
const influence = (m,k)=>m.morphTargetInfluences[m.morphTargetDictionary[k]];

export async function checkInstances() {
  const a = new THREE.Group(), b = new THREE.Group();
  const host = createContinuousAvatarController(a,{fallback:false});
  const guest = createContinuousAvatarController(b,{fallback:false});
  const t = performance.now();
  await Promise.all([
    host.update(profile('female','braid01',55)),
    host.update(profile('male','short03',33)),
    host.update(profile('male','short01',43,.21,'min')),
    guest.update(profile('male','short01',18,.76,'max')),
  ]);
  const elapsed = Math.round(performance.now()-t);
  require(a.children.length===2 && a.children[1].name==='Continuous-male-short01','stale gender or hair');
  require(skin(a).geometry!==skin(b).geometry && skin(a).material!==skin(b).material,'instance isolation');
  require(influence(skin(a),'jaw_wide')===-.4,'negative face influence');
  require(influence(skin(a),'muscle_biceps')===.43,'named growth');
  for(let i=0;i<30;i++) await host.update(profile('male','short01',45.25,.36,i%2?'min':'max'));
  require(influence(skin(b),'muscle_biceps')===.18 && influence(skin(b),'jaw_wide')===1,'visitor changed');
  require(influence(skin(a),'muscle_biceps')===.4525,'quantized owner');
  const guestSnapshot=skin(b).geometry.attributes.position.array.slice();
  for (const gender of ['male','female']) {
    await host.update(profile(gender,'none',0));
    const geometry=skin(a).geometry;
    const lean=geometry.attributes.position.array.slice();
    const detail=geometry.getAttribute('detail').array;
    const vascular=()=>detail.some((v,i)=>i%4===2 && v>0);
    require(!vascular(),'unexpected lean veins');
    await host.update(profile(gender,'none',100));
    require(vascular(),gender+' missing Peak skin at maximum');
    for (let k=0;k<MUSCLES.length;k++) {
      await host.update(profile(gender,'none',MUSCLES.map((_,i)=>k===i?100:0)));
      const points=geometry.attributes.position.array;
      let distance=0;
      for(let j=0;j<points.length;j++) distance=Math.max(distance,Math.abs(points[j]-lean[j]));
      require(distance>.001, gender+' slider did not deform '+MUSCLES[k]);
    }
    await host.update(profile(gender,'none',0));
    require(lean.every((v,i)=>geometry.attributes.position.array[i]===v), 'slider reset drift');
  }
  require(guestSnapshot.every((v,i)=>skin(b).geometry.attributes.position.array[i]===v),'guest mesh deformed');
  const late=guest.update(profile('female','bob01',45));
  guest.dispose();
  await late;
  require(b.children.length===0,'late completion leak');
  await host.update({ ...profile('male','none',0), hypertrophy:{upperScore:83,lowerScore:12} });
  require(a.children.length===1 && influence(skin(a),'muscle_quads')===.12,'legacy region projection');
  host.dispose();
  require(a.children.length===0,'disposal');
  return elapsed;
}

export async function sheets(sex) {
  const renderer = new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(300,330);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x1e2631);
  const a=new THREE.Group(), ctrl=createContinuousAvatarController(a,{fallback:false});
  const light=new THREE.DirectionalLight(0xffe0b8,2.1);
  light.position.set(2.8,3.8,3.2);
  const rim=new THREE.DirectionalLight(0x8bb6e0,1.35);
  rim.position.set(-1,2,-2);
  scene.add(a,new THREE.HemisphereLight(0xd5e1fc,0x69717d,1.45),light,rim);
  const camera=new THREE.OrthographicCamera(-.21,.21,.23,-.23,.1,10);
  camera.position.set(0,sex==='male'?1.66:1.523,4);
  const sheet=document.createElement('canvas');
  sheet.width=1200; sheet.height=1440;
  const ctx=sheet.getContext('2d');
  ctx.fillStyle='#111721';
  ctx.fillRect(0,0,sheet.width,sheet.height);
  ctx.font='16px sans-serif'; ctx.fillStyle='#d5e1fc';
  const hair=[...contract.hairIds, 'short02','bob02','bob01','long01','afro01'];
  for (let i=0;i<hair.length;i++) {
    const level = i>=12 ? (i>=14?100:0) : i%2*100;
    const extreme=i>=12 ? (i%2?'max':'min') : null;
    const p=profile(sex,hair[i],level,i>=12?.45:[.12,.36,.72,.95][i%4],extreme);
    p.headConfig.eyeColor=['#ffffff','#f2e4cc','#d4e8ff','#d4f0dc','#ffe3bd'][i%5];
    p.headConfig.hairColor=['#38251a','#633c24','#1a1a1c','#c8a25a'][i%4];
    await ctrl.update(p);
    a.rotation.y=i%3===0?.73:.15;
    renderer.render(scene,camera);
    const x=i%4*300, y=Math.floor(i/4)*360;
    ctx.drawImage(renderer.domElement,x,y);
    ctx.fillText(hair[i]+'   /   '+level+'%   '+(extreme||''),x+12,y+351);
  }
  ctrl.dispose();renderer.dispose();
  return sheet.toDataURL('image/jpeg',.94).split(',')[1];
}

export async function checkFallback() {
  const group = new THREE.Group();
  const controller = createContinuousAvatarController(group);
  await controller.update(profile('female','short01',33));
  require(group.getObjectByName('Avatar_female_Upper_04') && group.getObjectByName('Avatar_female_Lower_07'), 'legacy body');
  require(group.getObjectByName('MPFBHeadBuilderRoot')?.children.length>1, 'legacy head');
  controller.dispose();
  require(!group.children.length,'legacy disposal');
}
