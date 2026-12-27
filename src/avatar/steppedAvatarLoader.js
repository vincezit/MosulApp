/**
 * steppedAvatarLoader.js
 * Loads and caches the 10 stepped semi-realistic physique .glb avatars
 * (TripoSG MIT + Blender 5.2 baked Normal/AO/Roughness, Draco + WebP compressed)
 * using offline local Draco WASM decoders for iOS Capacitor & WebGL.
 */

import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { getSharedDracoLoader } from './sharedDracoLoader.js';
import { publicUrl } from '../utils/publicUrl.js';
import {
  getSkinToneMultiplier,
  attachSkinToneShader,
  updateSkinToneUniform,
} from './skinToneUtils.js';

export const AVATAR_TIERS = [
  { step: 1, label: 'Day 1 Beginner', subtitle: 'Untrained baseline' },
  { step: 2, label: 'Filled-Out Novice', subtitle: 'Early adaptation' },
  { step: 3, label: 'Novice Lifter', subtitle: 'Foundation built' },
  { step: 4, label: 'Lean Athletic', subtitle: 'Defined frame' },
  { step: 5, label: 'Dedicated Lifter', subtitle: 'Clear V-taper & abs' },
  { step: 6, label: 'Classic Physique', subtitle: 'Broad delts & quads' },
  { step: 7, label: 'Heavy Muscular', subtitle: 'Dense hypertrophy' },
  { step: 8, label: 'Pro Bodybuilder', subtitle: 'Cannonball delts' },
  { step: 9, label: 'Mass Monster', subtitle: 'Extreme volume' },
  { step: 10, label: 'Hulk Titan', subtitle: 'Peak final stature' },
];

export function getAvatarUrl(step, gender = 'male') {
  const clamped = Math.min(10, Math.max(1, Math.round(step)));
  const file = `step_${String(clamped).padStart(2, '0')}.glb`;
  return gender === 'female' ? publicUrl(`avatars/female/${file}`) : publicUrl(`avatars/${file}`);
}

export function getAvatarPartUrl(part, step, gender = 'male') {
  const clamped = Math.min(10, Math.max(1, Math.round(step)));
  const normGender = gender === 'female' ? 'female' : 'male';
  const normPart = part === 'lower' ? 'lower' : 'upper';
  const file = `${normPart}_step_${String(clamped).padStart(2, '0')}.glb`;
  return publicUrl(`avatars/parts/${normGender}/${file}`);
}

/**
 * Maps a normalized [0, 1] hypertrophy / progression score to a discrete step 1..10.
 */
export function hypertrophyScoreToStep(score01) {
  const clamped = Math.max(0, Math.min(1, Number(score01) || 0));
  return Math.min(10, Math.max(1, Math.round(1 + clamped * 9)));
}

/**
 * Creates a cached stepped-avatar controller attached to a Three.js parent Group.
 */
export function createSteppedAvatarController(parentGroup, { dracoPath = publicUrl('draco/gltf/') } = {}) {
  const dracoLoader = getSharedDracoLoader(dracoPath);

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  /** @type {Map<string, THREE.Group>} */
  const cache = new Map();
  let activeKey = null;
  let requestSeq = 0;
  let wireframeEnabled = false;
  let skinTone01 = 0.36;
  let disposed = false;
  // Local clipping plane for live Body Neck Cut calibration (clips body above constant Y)
  const neckClipPlane = new THREE.Plane(new THREE.Vector3(0, -1, 0), 10.0);

  const applyMeshSettings = (root) => {
    const mult = getSkinToneMultiplier(skinTone01);
    root.traverse((child) => {
      if (child.isMesh) {
        child.castShadow = true;
        child.receiveShadow = true;
        if (child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => {
            m.wireframe = wireframeEnabled;
            // Prevent any single inverted back triangle (e.g. Male 05 back) from becoming see-through
            m.side = THREE.DoubleSide;
            m.clippingPlanes = [neckClipPlane];
            if (m.name !== 'WaistLiner') {
              attachSkinToneShader(m, { maskClothing: true, initialMult: mult });
              updateSkinToneUniform(m, mult);
            }
            m.needsUpdate = true;
          });
        }
      }
    });
  };

  const showKeys = (visibleKeys) => {
    const visibleSet = new Set(visibleKeys);
    for (const [k, group] of cache.entries()) {
      group.visible = visibleSet.has(k);
    }
    activeKey = visibleKeys.join('+');
  };

  async function ensureLoaded(key, url, name) {
    if (cache.has(key)) return cache.get(key);
    const gltf = await gltfLoader.loadAsync(url);
    if (disposed) {
      disposeObject(gltf.scene);
      return null;
    }
    const model = gltf.scene;
    model.name = name;
    applyMeshSettings(model);
    model.visible = false;
    parentGroup.add(model);
    cache.set(key, model);
    return model;
  }

  async function setStep(step, gender = 'male') {
    const res = await setSplitSteps(step, step, gender);
    return res ? res.upper : null;
  }

  /**
   * Mix-and-match modular Upper Body (1..10) + Lower Body (1..10) seamlessly
   * joined at the canonical shorts waistband. Always loads from modular `parts/`
   * so redundant full-body GLBs are never required in the mobile bundle.
   */
  async function setSplitSteps(upperStep, lowerStep, gender = 'male') {
    const uClamped = Math.min(10, Math.max(1, Math.round(upperStep)));
    const lClamped = Math.min(10, Math.max(1, Math.round(lowerStep)));
    const normGender = gender === 'female' ? 'female' : 'male';
    if (disposed) return null;

    const uKey = `${normGender}:upper:${uClamped}`;
    const lKey = `${normGender}:lower:${lClamped}`;
    const seq = ++requestSeq;

    await Promise.all([
      ensureLoaded(
        uKey,
        getAvatarPartUrl('upper', uClamped, normGender),
        `Avatar_${normGender}_Upper_${String(uClamped).padStart(2, '0')}`
      ),
      ensureLoaded(
        lKey,
        getAvatarPartUrl('lower', lClamped, normGender),
        `Avatar_${normGender}_Lower_${String(lClamped).padStart(2, '0')}`
      ),
    ]);
    if (disposed) return null;

    if (seq === requestSeq) {
      showKeys([uKey, lKey]);
    }
    return {
      upper: AVATAR_TIERS[uClamped - 1],
      lower: AVATAR_TIERS[lClamped - 1],
    };
  }

  function setWireframe(enabled) {
    wireframeEnabled = Boolean(enabled);
    for (const group of cache.values()) {
      applyMeshSettings(group);
    }
  }

  function setSkinTone(value01) {
    skinTone01 = Math.max(0, Math.min(1, Number(value01 ?? 0.36)));
    const mult = getSkinToneMultiplier(skinTone01);
    for (const group of cache.values()) {
      group.traverse((child) => {
        if (child.isMesh && child.material) {
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach((m) => updateSkinToneUniform(m, mult));
        }
      });
    }
  }

  function disposeObject(root) {
    root.traverse((child) => {
      if (child.isMesh) {
        child.geometry?.dispose?.();
        const mats = Array.isArray(child.material) ? child.material : [child.material];
        mats.forEach((m) => {
          m?.map?.dispose?.();
          m?.normalMap?.dispose?.();
          m?.roughnessMap?.dispose?.();
          m?.aoMap?.dispose?.();
          m?.dispose?.();
        });
      }
    });
  }

  function dispose() {
    disposed = true;
    for (const group of cache.values()) {
      parentGroup.remove(group);
      disposeObject(group);
    }
    cache.clear();
  }

  function setNeckCutY(yMeters) {
    // Clips body geometry above yMeters (pass null/undefined/<=0 to disable clipping)
    neckClipPlane.constant = yMeters && yMeters > 0 ? Number(yMeters) : 10.0;
  }

  return {
    setStep,
    setSplitSteps,
    setWireframe,
    setSkinTone,
    setNeckCutY,
    getActiveKey: () => activeKey,
    dispose,
  };
}

