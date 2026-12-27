import { hasPrivateGeometry, readFaceShapes, updateFaceShapes, usesFaceShapes } from './faceShapes.js';
import { addBrowShapes, readPortrait } from './portrait.js';
import { EXPRESSIONS, expressionIndex } from '../utils/avatar/expressions.js';
import malePortrait from '../../avatar_pipeline/continuous/faces/packs/male.bin?url';
import femalePortrait from '../../avatar_pipeline/continuous/faces/packs/female.bin?url';
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MUSCLES, muscleWeights } from '../utils/avatar/muscleScores.js';
import { HAIR_STYLES_3D, HEAD_MORPH_SLIDERS, createHeadBuilderController } from './headBuilderLoader.js';
import { createSteppedAvatarController } from './steppedAvatarLoader.js';
import { loadPeakSurface, bindPeakSurface } from './peakSurface.js';
import { prepareChampion, bindChampion, poseChampion } from './championBody.js';
import { getSkinToneMultiplier, updateSkinToneUniform } from './skinToneUtils.js';

const urls = import.meta.glob([
  '../../avatar_pipeline/continuous/packs/*-*.glb',
  '../../avatar_pipeline/continuous/faces/identities/*.bin',
  '../../avatar_pipeline/continuous/champion/finish/packs/*.glb',
], {
  eager: true, query: '?url', import: 'default',
});
// The previous continuous generation is only needed for local art comparisons.
// Keep lazy (eager: false) so Rollup tree-shakes these ~81 MB packs from production builds.
const previousLoaders = import.meta.env.DEV ? import.meta.glob('../../avatar_pipeline/continuous/champion/packs/*.glb', {
  query: '?url', import: 'default',
}) : {};
const loaded = new Map();
const loader = new GLTFLoader();
const faceKeys = HEAD_MORPH_SLIDERS.map(s => s.key);
const bodyKeys = MUSCLES.map(k => 'muscle_' + k);

function check(root, hair, portrait) {
  const roles = new Set();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    const role = mesh.material.name;
    roles.add(role);
    if (role === 'Skin') prepareChampion(mesh, portrait);
    if (role === 'Brows') addBrowShapes(mesh, portrait);
    const required = role === 'Skin' ? [...faceKeys, ...bodyKeys] : faceKeys;
    for (const name of required) {
      if (!Number.isInteger(mesh.morphTargetDictionary?.[name])) throw Error(role + ' missing ' + name);
    }
  });
  for (const name of hair ? ['Hair'] : ['Skin', 'Eyes', 'Brows']) {
    if (!roles.has(name)) throw Error('Missing material ' + name);
  }
  return root;
}

function releaseSource(root) {
  const textures = new Set();
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const value of Object.values(mesh.material)) if (value?.isTexture) textures.add(value);
    mesh.material.dispose();
  });
  for (const texture of textures) {
    texture.dispose();
    texture.image?.close?.();
  }
}

// Share immutable GLTF data only while there are consumers, including pending loads.
async function acquire(id, hair, edition) {
  const prior = import.meta.env.DEV && !hair && edition === 'base';
  const folder = hair ? '' : prior ? 'champion/' : 'champion/finish/';
  const assetPath = '../../avatar_pipeline/continuous/' + folder + 'packs/' + id + '.glb';
  const url = prior ? await previousLoaders[assetPath]?.() : urls[assetPath];
  if (!url) throw Error('Missing gym asset ' + id);
  const peak = !hair && edition === 'peak';
  const key = peak ? 'peak:' + url : url;
  let entry = loaded.get(key);
  if (!entry) {
    const portrait = hair || prior ? null : fetch(id === 'female' ? femalePortrait : malePortrait)
      .then(response => response.arrayBuffer()).then(readPortrait)
      .catch(error => { console.warn('Portrait detail unavailable', error); return null; });
    entry = { refs: 0, pending: loader.loadAsync(url).then(async ({ scene }) => {
      try { return check(scene, hair, await portrait); }
      catch (err) { releaseSource(scene); throw err; }
    }) };
    if (peak) {
      // Share the maps and regional weights, keeping pose state per avatar.
      const surface = loadPeakSurface(id).catch(error => {
        console.warn('Peak detail unavailable, retaining the continuous sculpt', error);
        return null;
      });
      entry.pending = entry.pending.then(async root => {
        entry.surface = await surface;
        return root;
      });
    }
    loaded.set(key, entry);
  }
  entry.refs++;
  let source;
  try { source = await entry.pending; }
  catch (error) {
    if (--entry.refs === 0) loaded.delete(key);
    throw error;
  }
  const root = source.clone(true);
  let adjustSurface;
  root.name = 'Continuous-' + id;
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    mesh.material = mesh.material.clone();
    mesh.morphTargetInfluences = mesh.morphTargetInfluences.slice();
    // The cellar rig casts hard fixture shadows across the portrait area.
    // Keep floor contact shadows and let direct studio lighting model skin.
    mesh.castShadow = true;
    mesh.receiveShadow = false;
    const m = mesh.material;
    if (m.name === 'Skin') {
      bindChampion(mesh);
      if (entry.surface) {
        try { adjustSurface = bindPeakSurface(mesh, entry.surface); }
        catch (error) { console.warn('Peak detail incompatible, retaining the continuous sculpt', error); }
      }
    }
    if (m.name === 'Eyes') {
      // The MakeHuman eye atlas has two irises on diagonal thirds. Leave
      // the sclera neutral even with very warm or cool editor swatches.
      m.roughness = .20;
      m.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          #ifdef USE_MAP
            vec4 eye = texture2D(map, vMapUv);
            vec2 iris = abs(vMapUv - 0.5) - 0.206;
            float coverage = 1.0 - smoothstep(.099, .121, length(iris));
            vec3 tint = pow(diffuseColor.rgb, vec3(3.0)) * .43;
            // Keep a defined dark limbal ring around the iris.
            tint *= 1. - .44 * smoothstep(.072,.103,length(iris));
            diffuseColor = eye * vec4(mix(vec3(.76), tint, coverage), 1.0);
            // Small reflected softbox on both irises. Work in atlas space,
            // keeping the highlights aligned in the two diagonal UV islands.
            vec2 eyeLocal = vMapUv - mix(vec2(.294),vec2(.706),step(vec2(.5),vMapUv));
            float glint = 1. - smoothstep(.009,.025,length(eyeLocal-vec2(-.037,-.039)));
            diffuseColor.rgb += vec3(1.2,1.28,1.32) * glint;
          #endif
        `);
      };
      m.customProgramCacheKey = () => 'gym-eyes-v1';
    }
    if (m.name === 'Hair' || m.name === 'Brows') {
      m.side = THREE.DoubleSide;
      m.transparent = true;
      if (m.name === 'Brows') m.opacity = .78;
      m.alphaTest = .12;
      m.depthWrite = false;
      m.roughness = .79;
      // Preserve the diffuse strand pattern without double-tinting the dark source.
      m.onBeforeCompile = shader => {
        shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `
          #ifdef USE_MAP
            vec4 strand = texture2D(map, vMapUv);
            float lightness = dot(strand.rgb, vec3(.299, .587, .114));
            diffuseColor *= vec4(vec3(.48 + 2.8 * lightness), strand.a);
          #endif
        `);
      };
      m.customProgramCacheKey = () => 'gym-hair-v1';
    }
  });
  function loadFaceShapes() {
    if (prior) return null;
    const path = '../../avatar_pipeline/continuous/faces/identities/' + id + '.bin';
    entry.faces ??= fetch(urls[path]).then(response => {
      if (!response.ok) throw Error('Missing face shapes ' + id);
      return response.arrayBuffer();
    }).then(buffer => readFaceShapes(buffer, hair)).catch(error => {
      entry.faces = null;
      console.warn('Face shapes unavailable', error);
      return null;
    });
    return entry.faces;
  }
  return { id, root, adjustSurface, loadFaceShapes, release() {
    root.removeFromParent();
    root.traverse(m => {
      if (!m.isMesh) return;
      if (hasPrivateGeometry(m)) m.geometry.dispose();
      m.material.dispose();
    });
    if (--entry.refs === 0) {
      loaded.delete(key);
      entry.surface?.atlas.dispose();
      entry.surface?.fibres.dispose();
      releaseSource(source);
    }
  } };
}

function apply(root, profile, wireframe, faces) {
  const { headConfig: head } = profile;
  const values = muscleWeights(profile);
  const expression = expressionIndex(head.expression);
  values[EXPRESSIONS[expression]] = 1;
  for (const { key, min, max } of HEAD_MORPH_SLIDERS) {
    values[key] = Math.max(min, Math.min(max, Number(head.morphs?.[key]) || 0));
  }
  const tint = getSkinToneMultiplier(profile.skinTone);
  root.traverse(mesh => {
    if (!mesh.isMesh) return;
    for (const [k, i] of Object.entries(mesh.morphTargetDictionary)) {
      mesh.morphTargetInfluences[i] = values[k] ?? 0;
    }
    const m = mesh.material;
    const changed = updateFaceShapes(mesh, faces, head);
    m.wireframe = wireframe;
    if (m.name === 'Skin') {
      poseChampion(mesh, expression, changed);
      updateSkinToneUniform(m, tint);
    }
    if (m.name === 'Eyes') m.color.set(head.eyeColor);
    if (m.name === 'Hair' || m.name === 'Brows') m.color.set(head.hairColor);
  });
}

function legacy(parent) {
  const group = new THREE.Group();
  parent.add(group);
  const body = createSteppedAvatarController(group);
  const face = createHeadBuilderController(group);
  return {
    async update(p, wire) {
      const h = p.headConfig;
      body.setSkinTone(p.skinTone);
      face.setSkinTone(p.skinTone);
      face.setMorphs(h.morphs);
      face.setHairColor(h.hairColor);
      face.setEyeColor(h.eyeColor);
      face.setVisible(h.enabled !== false);
      body.setWireframe(wire);
      face.setWireframe(wire);
      await Promise.all([body.setSplitSteps(p.upperStep, p.lowerStep, p.gender),
        face.setAnchor(p.upperStep, p.gender), face.setHair(h.hairStyle)]);
    },
    dispose() { body.dispose(); face.dispose(); group.removeFromParent(); },
  };
}

export function createContinuousAvatarController(parent, { fallback = true, edition = 'peak' } = {}) {
  let seq = 0, disposed = false, previous = null;
  const assets = new Map();
  function get(id, hair = false) {
    if (!assets.has(id)) {
      const slot = {};
      slot.pending = acquire(id, hair, edition).then(part => {
        if (assets.get(id) !== slot) part.release();
        else slot.part = part;
        return part;
      });
      assets.set(id, slot);
    }
    return assets.get(id).pending;
  }
  function drop(id) {
    // Detach synchronously before the scene walks its remaining resources.
    // In-flight loads release themselves in the continuation above.
    assets.get(id)?.part?.release();
    assets.delete(id);
  }
  async function update(profile, wire = false, vascularity = 1) {
    if (disposed) return;
    const request = ++seq;
    const gender = profile.gender === 'female' ? 'female' : 'male';
    const hair = profile.headConfig.hairStyle;
    const style = hair !== 'none' && HAIR_STYLES_3D.some(s => s.id === hair) ? gender + '-' + hair : null;
    const stale = () => disposed || seq !== request;
    try {
      const [body, cut] = await Promise.all([get(gender), style && get(style, true)]);
      if (stale()) return;
      const [face, hairFace] = usesFaceShapes(profile.headConfig)
        ? await Promise.all([body.loadFaceShapes(), cut?.loadFaceShapes()]) : [];
      if (stale()) return;
      previous?.dispose();
      previous = null;
      for (const id of assets.keys()) if (id !== gender && id !== style) drop(id);
      if (cut) {
        const { hairScale, hairOffset } = body.root.getObjectByName('Champion_' + gender).userData;
        cut.root.position.fromArray(hairOffset);
        cut.root.scale.setScalar(hairScale);
      }
      for (const part of [body, cut]) {
        if (!part) continue;
        apply(part.root, profile, wire, part === body ? face : hairFace);
        part.adjustSurface?.(vascularity, profile.hypertrophy?.muscleCondition);
        if (!part.root.parent) parent.add(part.root);
      }
    } catch (error) {
      if (stale()) return;
      for (const id of assets.keys()) drop(id);
      if (!fallback) throw error;
      if (!previous) {
        console.warn('Using legacy gym assets', error);
        previous = legacy(parent);
      }
      await previous.update(profile, wire);
    }
  }
  return {
    update,
    dispose() {
      disposed = true;
      for (const id of assets.keys()) drop(id);
      previous?.dispose();
    },
  };
}
