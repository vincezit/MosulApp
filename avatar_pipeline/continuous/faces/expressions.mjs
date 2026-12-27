import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { addBrowShapes, readPortrait } from '../../../src/avatar/portrait.js';
import { bindChampion, poseChampion, prepareChampion, setChampionSurface } from '../../../src/avatar/championBody.js';
import { readFaceShapes, updateFaceShapes, usesFaceShapes } from '../../../src/avatar/faceShapes.js';
import { FACE_DETAILS } from '../../../src/utils/avatar/faceControls.js';
import { MUSCLES } from '../../../src/utils/avatar/muscleScores.js';
import { EXPRESSIONS } from '../../../src/utils/avatar/expressions.js';
import { saveGymAvatarState, getSavedGymAvatarState, encodeGymAvatarToken, decodeGymAvatarToken } from '../../../src/utils/avatar/avatarStore.js';
import { buildFriendGymProfile } from '../../../src/utils/avatar/gymStatsEngine.js';

const storage = new Map();
globalThis.localStorage = {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
const config = {morphs:{jaw_wide:.31, nose_long:.12}, hairStyle:'short01'};
for (const expression of EXPRESSIONS) {
  const saved = saveGymAvatarState({gender:'female',headConfig:{...config,expression}});
  assert.equal(getSavedGymAvatarState().headConfig.expression,expression);
  const token = encodeGymAvatarToken(saved);
  const old = encodeGymAvatarToken({...saved,headConfig:config});
  assert.equal(old.length,token.length);
  assert.equal(decodeGymAvatarToken(old).headConfig.expression,'neutral');
  if (expression==='neutral') assert.equal(old,token);
  const friend = buildFriendGymProfile({id:'alex',gym_avatar_state:token});
  assert.equal(friend.headConfig.expression,expression);
  assert.equal(friend.headConfig.morphs.jaw_wide,.31);
}
const scores = Object.fromEntries(MUSCLES.map(k => [k,70]));
const morphs = Object.fromEntries(FACE_DETAILS.map(({ key, min }, i) => [key, i%2 && min < 0 ? -.48 : .65]));
assert.equal(usesFaceShapes(config),false);
for (const hypertrophy of [{}, {muscleScores:scores}, {muscleScores:scores,muscleCondition:scores}]) {
  const saved = saveGymAvatarState({gender:'female',headConfig:{preset:8,morphs,expression:'smirk'}});
  assert.deepEqual(getSavedGymAvatarState().headConfig, saved.headConfig);
  assert.ok(!('preset' in saved.headConfig));
  const token = encodeGymAvatarToken({...saved,hypertrophy});
  const friend = buildFriendGymProfile({id:'alex',gym_avatar_state:token});
  assert.deepEqual(friend.headConfig, saved.headConfig);
  const bytes = Buffer.from(token.slice(3),'base64url');
  assert.equal(bytes[bytes.length - FACE_DETAILS.length - 1],0);
  const oldFace = Buffer.from(bytes);
  oldFace[oldFace.length - FACE_DETAILS.length - 1] = 8;
  assert.deepEqual(decodeGymAvatarToken('g2:'+oldFace.toString('base64url')).headConfig,saved.headConfig);
  for (const [offset,bad] of [[0,0],[1,9],[2,201]]) {
    const malformed = Buffer.from(bytes);
    malformed[bytes.length - FACE_DETAILS.length - 2 + offset] = bad;
    assert.equal(decodeGymAvatarToken('g2:'+malformed.toString('base64url')),null);
  }
}
// Decode real mesh buffers. No image decoding or renderer required.
globalThis.self = globalThis;
globalThis.createImageBitmap = async () => ({width:1,height:1});
async function load(path) {
  const b = await readFile(new URL(path,import.meta.url));
  return b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength);
}
for (const sex of ['male','female']) {
  const bank = readPortrait(await load('packs/'+sex+'.bin'));
  const {scene} = await new GLTFLoader().parseAsync(await load('../champion/finish/packs/'+sex+'.glb'),'');
  const body = scene.getObjectByName('Champion_'+sex);
  const brow = scene.getObjectByName('Brows_eyebrow004');
  addBrowShapes(brow,bank);
  assert.ok(Number.isInteger(brow.morphTargetDictionary.jaw_wide));
  assert.equal(body.geometry.attributes.position.count, bank.vertices);
  prepareChampion(body,bank);
  bindChampion(body);
  body.morphTargetInfluences[body.morphTargetDictionary.muscle_chest] = .83;
  body.morphTargetInfluences[body.morphTargetDictionary.jaw_wide] = .3;
  poseChampion(body,0);
  const p = body.geometry.attributes.position.array;
  const neutral = p.slice();
  let surfaceCalls = 0;
  setChampionSurface(body, () => { surfaceCalls++; });
  const faces = readFaceShapes(await load('identities/'+sex+'.bin'));
  const eyes = scene.getObjectByName('Eyes_low-poly');
  const originals = [brow,eyes].map(m=>m.geometry.attributes.position.array);
  const heads = [
    ...FACE_DETAILS.flatMap(({key,min})=>(min<0?[-1,1]:[1]).map(value=>({morphs:{[key]:value}}))),
  ];
  for (const head of heads) {
    assert.ok(usesFaceShapes(head));
    for (const mesh of [body,brow,eyes]) {
      assert.ok(updateFaceShapes(mesh,faces,head));
      assert.ok(!updateFaceShapes(mesh,faces,head));
    }
    poseChampion(body,0,true);
    let count = 0;
    for (let j=0; j<p.length; j+=3) {
      if (p[j]===neutral[j] && p[j+1]===neutral[j+1] && p[j+2]===neutral[j+2]) continue;
      assert.ok(neutral[j+1]>1.4 && Math.abs(neutral[j])<.15);
      count++;
    }
    assert.ok(count>0, JSON.stringify(head));
    if (head.morphs.detail_width) {
      [brow,eyes].forEach((m,i)=>assert.ok(m.geometry.attributes.position.array.some((v,j)=>v!==originals[i][j])));
    }
  }
  for (const mesh of [body,brow,eyes]) updateFaceShapes(mesh,null,{});
  poseChampion(body,0,true);
  assert.deepEqual(p,neutral);
  assert.equal(surfaceCalls,1);
  body.morphTargetInfluences[body.morphTargetDictionary.muscle_chest] = .25;
  poseChampion(body,0);
  assert.equal(surfaceCalls,2);
  body.morphTargetInfluences[body.morphTargetDictionary.muscle_chest] = .83;
  poseChampion(body,0);
  assert.deepEqual(p,neutral);
  [brow,eyes].forEach((m,i)=>assert.deepEqual(m.geometry.attributes.position.array,originals[i]));
  console.log(sex, FACE_DETAILS.length, 'controls passed');
  for (let i=1;i<EXPRESSIONS.length;i++) {
    poseChampion(body,i);
    let count=0;
    for(let j=0;j<p.length;j+=3) {
      if(p[j]===neutral[j] && p[j+1]===neutral[j+1] && p[j+2]===neutral[j+2]) continue;
      assert.ok(neutral[j+1]>1.4 && Math.abs(neutral[j])<.1);
      count++;
    }
    assert.ok(count>100);
    const copy=p.slice();
    setChampionSurface(body,()=>{});
    assert.deepEqual(p,copy);
    assert.ok(brow.geometry.morphAttributes.position[brow.morphTargetDictionary[EXPRESSIONS[i]]].array.some(v=>v!==0));
    poseChampion(body,0);
    assert.deepEqual(p,neutral);
    console.log(sex, EXPRESSIONS[i],count,'affected skin vertices');
  }
}

for (const sex of ['male','female']) {
  for (const style of ['short01','short02','short03','short04','bob01','bob02','ponytail01','braid01','long01','afro01']) {
    const id = sex+'-'+style;
    const bank = readFaceShapes(await load('identities/'+id+'.bin'),true);
    const {scene} = await new GLTFLoader().parseAsync(await load('../packs/'+id+'.glb'),'');
    const original = scene.getObjectByName('Hair_'+style);
    const hair = original.clone();
    const base = original.geometry.attributes.position.array.slice();
    updateFaceShapes(hair,bank,{morphs:{detail_width:1}});
    assert.ok(hair.geometry.attributes.position.array.some((v,i)=>v!==base[i]));
    assert.deepEqual(original.geometry.attributes.position.array,base);
    updateFaceShapes(hair,null,{});
    assert.deepEqual(hair.geometry.attributes.position.array,base);
  }
  console.log(sex,'10 hairstyles passed');
}
