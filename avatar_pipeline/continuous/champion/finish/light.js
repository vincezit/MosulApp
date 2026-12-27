import * as THREE from 'three';
import { addGymLighting } from '../../../../src/avatar/gymLighting.js';
import { createContinuousAvatarController } from '../../../../src/avatar/continuousAvatarLoader.js';
import { createSteppedAvatarController } from '../../../../src/avatar/steppedAvatarLoader.js';
import { DEFAULT_HEAD_CONFIG, DEFAULT_FEMALE_HEAD_CONFIG, createHeadBuilderController } from '../../../../src/avatar/headBuilderLoader.js';
import { MUSCLES } from '../../../../src/utils/avatar/muscleScores.js';

import { createPeakPreview } from "../peak/preview.js";

export async function sheet(gender, poses, crop) {
  const renderer = new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});
  renderer.setSize(crop ? 800 : 428, crop ? 764 : 810);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  renderer.localClippingEnabled = true;
  const scene=new THREE.Scene(), parent=new THREE.Group();
  scene.background=new THREE.Color(0x252731);
  addGymLighting(scene);
  scene.add(parent);
  parent.position.set(.75,0,.15);
  const f=gender==='female', r=f?.912:1;
  const camera = new THREE.PerspectiveCamera(crop?14.5:33,renderer.domElement.width/renderer.domElement.height,.01,20);
  camera.position.set(1.6,1.14*r+(crop?.24:0),3.58);
  camera.lookAt(.75,(crop?1.238:.93)*r,.15);
  const canvas=document.createElement('canvas');
  canvas.width=poses.length*renderer.domElement.width; canvas.height=renderer.domElement.height;
  const ctx=canvas.getContext('2d');
  // Reuse the loaded GLB and surface maps for training history sweeps.
  const reuse=poses.every(([version,level])=>version==='peak' && level?.muscleScores);
  const shared=reuse ? createPeakPreview(parent) : null;
  for (const [i,[version,level,angle=0]] of poses.entries()) {
    const group=new THREE.Group();
    parent.rotation.y=.25+angle;
    parent.add(group);
    const head=f?DEFAULT_FEMALE_HEAD_CONFIG:DEFAULT_HEAD_CONFIG;
    const profile={gender,skinTone:.36,headConfig:head,hypertrophy:level?.muscleScores ? level : {muscleScores:Object.fromEntries(MUSCLES.map(k=>[k,level]))}};
    let body,face;
    if (version==='tier') {
      body=createSteppedAvatarController(group);face=createHeadBuilderController(group);
      const n=1+Math.round(.09*level);
      await Promise.all([body.setStep(n,gender),face.setAnchor(n,gender),face.setHair(head.hairStyle)]);
      face.setMorphs(head.morphs);face.setHairColor(head.hairColor);face.setEyeColor(head.eyeColor);face.setSkinTone(.36);
    } else {
      body=shared || (version==="peak"?createPeakPreview(group):createContinuousAvatarController(group,{fallback:false,edition:version}));
      await body.update(profile);
    }
    renderer.render(scene,camera);
    ctx.drawImage(renderer.domElement,i*renderer.domElement.width,0);
    group.removeFromParent(); if (!shared) body.dispose(); face?.dispose();
  }
  shared?.dispose();
  renderer.dispose();
  return canvas.toDataURL('image/png').split(',')[1];
}
