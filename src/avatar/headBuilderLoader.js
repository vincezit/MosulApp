/**
 * headBuilderLoader.js
 * Real-time MakeHuman / MPFB2 (CC0) parametric 3D Head Builder for Three.js.
 * Loads head_base.glb (with 14 glTF Morph Targets + eyes + eyebrows),
 * swappable 3D hairstyles (/avatars/head/hair/<id>.glb), and snaps onto
 * the exact throat socket of all 20 headless TRELLIS.2 bodies via neck_anchors.json.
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

export const HAIR_STYLES_3D = [
  { id: 'none', label: 'Bald / None' },
  { id: 'short01', label: 'Short Classic' },
  { id: 'short02', label: 'Short Textured' },
  { id: 'short03', label: 'Short Swept' },
  { id: 'short04', label: 'Buzz / Crop' },
  { id: 'bob01', label: 'Bob Cut' },
  { id: 'bob02', label: 'Layered Bob' },
  { id: 'ponytail01', label: 'Ponytail' },
  { id: 'braid01', label: 'Braid' },
  { id: 'long01', label: 'Long Flowing' },
  { id: 'afro01', label: 'Afro' },
];

export const HAIR_COLOR_PRESETS = [
  { name: 'Jet Black', hex: '#1a1a1c' },
  { name: 'Espresso', hex: '#38251a' },
  { name: 'Chestnut', hex: '#633c24' },
  { name: 'Auburn', hex: '#8c3b22' },
  { name: 'Golden Blonde', hex: '#c8a25a' },
  { name: 'Platinum', hex: '#dcd6c8' },
  { name: 'Silver', hex: '#9aa0a8' },
];

export const EYE_COLOR_PRESETS = [
  { name: 'Natural', hex: '#ffffff' },
  { name: 'Warm Hazel', hex: '#f2e4cc' },
  { name: 'Cool Blue', hex: '#d4e8ff' },
  { name: 'Soft Green', hex: '#d4f0dc' },
  { name: 'Amber', hex: '#ffe3bd' },
];

export const HEAD_MORPH_SLIDERS = [
  { key: 'masculine', label: 'Masculine', min: 0, max: 1 },
  { key: 'feminine', label: 'Feminine', min: 0, max: 1 },
  { key: 'head_square', label: 'Square Head', min: 0, max: 1 },
  { key: 'head_round', label: 'Round Head', min: 0, max: 1 },
  { key: 'jaw_wide', label: 'Jaw Width', min: -0.4, max: 1 },
  { key: 'chin_strong', label: 'Chin Strength', min: -0.4, max: 1 },
  { key: 'cheekbones', label: 'Cheekbones', min: 0, max: 1 },
  { key: 'nose_wide', label: 'Nose Width', min: -0.4, max: 1 },
  { key: 'nose_long', label: 'Nose Bridge', min: -0.4, max: 1 },
  { key: 'eye_size', label: 'Eye Size', min: -0.4, max: 1 },
  { key: 'mouth_wide', label: 'Mouth Width', min: -0.4, max: 1 },
  { key: 'lips_full', label: 'Lip Fullness', min: -0.4, max: 1 },
];

export const DEFAULT_HEAD_CONFIG = {
  enabled: true,
  hairStyle: 'short02',
  hairColor: '#38251a',
  eyeColor: '#ffffff',
  morphs: {
    masculine: 0.55,
    feminine: 0.0,
    head_square: 0.2,
    head_round: 0.0,
    jaw_wide: 0.25,
    chin_strong: 0.2,
    cheekbones: 0.25,
    nose_wide: 0.0,
    nose_long: 0.0,
    eye_size: 0.0,
    mouth_wide: 0.0,
    lips_full: 0.0,
  },
};

export const DEFAULT_FEMALE_HEAD_CONFIG = {
  enabled: true,
  hairStyle: 'ponytail01',
  hairColor: '#633c24',
  eyeColor: '#ffffff',
  morphs: {
    masculine: 0.0,
    feminine: 0.85,
    head_square: 0.0,
    head_round: 0.15,
    jaw_wide: -0.15,
    chin_strong: -0.1,
    cheekbones: 0.35,
    nose_wide: -0.05,
    nose_long: 0.0,
    eye_size: 0.15,
    mouth_wide: -0.05,
    lips_full: 0.15,
  },
};

export function createHeadBuilderController(parentGroup, { dracoPath = publicUrl('draco/gltf/') } = {}) {
  const dracoLoader = getSharedDracoLoader(dracoPath);

  const gltfLoader = new GLTFLoader();
  gltfLoader.setDRACOLoader(dracoLoader);

  const headRoot = new THREE.Group();
  headRoot.name = 'MPFBHeadBuilderRoot';
  parentGroup.add(headRoot);

  const hairAnchor = new THREE.Group();
  hairAnchor.name = 'MPFBHairAnchor';
  headRoot.add(hairAnchor);

  let anchors = null;
  let headScene = null;
  let headMeshes = [];
  let eyesMesh = null;
  let browsMesh = null;
  const hairCache = new Map();
  const hairPending = new Map();
  let activeHairId = 'none';
  let currentHairColor = DEFAULT_HEAD_CONFIG.hairColor;
  let currentEyeColor = DEFAULT_HEAD_CONFIG.eyeColor;
  let currentMorphs = { ...DEFAULT_HEAD_CONFIG.morphs };
  let currentNeckThick = 0.0;
  let currentNeckWidthX = 0.0;
  let currentNeckDepthZ = 0.0;
  let currentNeckBackTrap = 0.0;
  let currentSkinTone01 = 0.36;
  let wireframeEnabled = false;
  let disposed = false;
  let initPromise = null;

  const applyHairTint = (rootObj, hex) => {
    if (!rootObj) return;
    const col = new THREE.Color(hex);
    rootObj.traverse((c) => {
      if (c.isMesh && c.material) {
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => {
          m.color?.copy(col);
          m.alphaTest = m.transparent ? 0.08 : 0.0;
          m.side = THREE.DoubleSide;
          m.needsUpdate = true;
        });
      }
    });
  };

  const applyEyeTint = (hex) => {
    if (!eyesMesh) return;
    const col = new THREE.Color(hex);
    eyesMesh.traverse((c) => {
      if (c.isMesh && c.material) {
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => {
          m.color?.copy(col);
          m.needsUpdate = true;
        });
      }
    });
  };

  const applyMorphs = () => {
    if (!headMeshes.length) return;
    for (const mesh of headMeshes) {
      if (!mesh.morphTargetDictionary || !mesh.morphTargetInfluences) continue;
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      for (const [k, v] of Object.entries(currentMorphs)) {
        if (dict[k] !== undefined) {
          inf[dict[k]] = Number(v) || 0;
        }
      }
      if (dict['neck_thick'] !== undefined) {
        inf[dict['neck_thick']] = currentNeckThick;
      }
      if (dict['neck_width_x'] !== undefined) {
        inf[dict['neck_width_x']] = currentNeckWidthX;
      }
      if (dict['neck_depth_z'] !== undefined) {
        inf[dict['neck_depth_z']] = currentNeckDepthZ;
      }
      if (dict['neck_back_trap'] !== undefined) {
        inf[dict['neck_back_trap']] = currentNeckBackTrap;
      }
    }
  };

  const applyWireframeTo = (obj) => {
    if (!obj) return;
    obj.traverse((c) => {
      if (c.isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => {
          m.wireframe = wireframeEnabled;
          m.needsUpdate = true;
        });
      }
    });
  };

  async function ensureInit() {
    if (initPromise) return initPromise;
    initPromise = (async () => {
      const [anchorRes, gltf] = await Promise.all([
        fetch(publicUrl('avatars/head/neck_anchors.json')).then((r) => (r.ok ? r.json() : null)).catch(() => null),
        gltfLoader.loadAsync(publicUrl('avatars/head/head_base.glb')),
      ]);
      if (disposed) return;
      anchors = anchorRes;
      headScene = gltf.scene;
      headMeshes = [];
      const skinMult = getSkinToneMultiplier(currentSkinTone01);
      headScene.traverse((child) => {
        if (child.isMesh) {
          const n = (child.name || '').toLowerCase();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          if (child.morphTargetDictionary || n.includes('headmesh') || n.includes('base')) {
            headMeshes.push(child);
            // Force strictly opaque depth-writing matte skin matching TRELLIS.2 body PBR exactly
            mats.forEach((m) => {
              if (!m) return;
              m.transparent = false;
              m.opacity = 1.0;
              m.depthWrite = true;
              m.alphaTest = 0;
              m.side = THREE.FrontSide;
              m.roughness = 0.72;
              m.metalness = 0.0;
              if ('clearcoat' in m) m.clearcoat = 0.0;
              if ('specularIntensity' in m) m.specularIntensity = 0.35;
              attachSkinToneShader(m, { maskClothing: false, initialMult: skinMult });
              updateSkinToneUniform(m, skinMult);
              m.needsUpdate = true;
            });
          } else if (n.includes('eyebrow')) {
            browsMesh = child;
          } else if (n.includes('eye') || n.includes('low-poly')) {
            eyesMesh = child;
            mats.forEach((m) => {
              if (!m) return;
              m.transparent = false;
              m.opacity = 1.0;
              m.depthWrite = true;
              m.alphaTest = 0;
              m.side = THREE.FrontSide;
              m.needsUpdate = true;
            });
          }
        }
      });
      headRoot.add(headScene);
      applyWireframeTo(headScene);
      applyMorphs();
      applyHairTint(browsMesh, currentHairColor);
      applyEyeTint(currentEyeColor);
    })();
    return initPromise;
  }

  let currentAnchorStep = 5;
  let currentAnchorGender = 'male';
  let manualOffset = { x: 0, y: 0, z: 0, scale: 1.0 };

  const applyAnchorTransform = () => {
    const a = anchors?.[currentAnchorGender]?.[String(currentAnchorStep)];
    if (!a) return;
    const baseY = a.baked ? 0 : (currentAnchorGender === 'female' ? -0.014 : -0.015);
    const baseZ = a.baked ? 0 : (currentAnchorGender === 'female' ? -0.010 : -0.020);
    const baseScale = a.baked && a.scale ? a.scale : (currentAnchorGender === 'female' ? 0.94 : 1.03);
    headRoot.position.set(
      a.x + manualOffset.x,
      a.y + baseY + manualOffset.y,
      a.z + baseZ + manualOffset.z
    );
    headRoot.scale.setScalar(baseScale * manualOffset.scale);
  };

  async function setAnchor(step, gender = 'male') {
    await ensureInit();
    if (disposed) return;
    currentAnchorGender = gender === 'female' ? 'female' : 'male';
    currentAnchorStep = Math.min(10, Math.max(1, Math.round(step)));
    applyAnchorTransform();
    const a = anchors?.[currentAnchorGender]?.[String(currentAnchorStep)];
    if (a && a.neckWidthX !== undefined) {
      currentNeckThick = 0.0;
      currentNeckWidthX = Number(a.neckWidthX) || 0.0;
      currentNeckDepthZ = Number(a.neckDepthZ) || 0.0;
      currentNeckBackTrap = Number(a.neckBackTrap) || 0.0;
    } else {
      currentNeckThick = currentAnchorGender === 'male'
        ? Math.max(0, (currentAnchorStep - 5) / 5) * 0.95
        : Math.max(0, (currentAnchorStep - 6) / 4) * 0.50;
      currentNeckWidthX = 0.0;
      currentNeckDepthZ = 0.0;
      currentNeckBackTrap = 0.0;
    }
    applyMorphs();
  }

  function setManualOffset(offset) {
    manualOffset = {
      x: Number(offset?.x) || 0,
      y: Number(offset?.y) || 0,
      z: Number(offset?.z) || 0,
      scale: Number(offset?.scale) || 1.0,
    };
    applyAnchorTransform();
  }

  function getComputedAnchor() {
    const a = anchors?.[currentAnchorGender]?.[String(currentAnchorStep)];
    if (!a) return null;
    const baseY = a.baked ? 0 : (currentAnchorGender === 'female' ? -0.014 : -0.015);
    const baseZ = a.baked ? 0 : (currentAnchorGender === 'female' ? -0.010 : -0.020);
    const baseScale = a.baked && a.scale ? a.scale : (currentAnchorGender === 'female' ? 0.94 : 1.03);
    return {
      x: +(a.x + manualOffset.x).toFixed(4),
      y: +(a.y + baseY + manualOffset.y).toFixed(4),
      z: +(a.z + baseZ + manualOffset.z).toFixed(4),
      scale: +(baseScale * manualOffset.scale).toFixed(3),
    };
  }

  async function setHair(styleId) {
    const rawId = typeof styleId === 'string' ? styleId.trim() : 'none';
    const isAllowed = HAIR_STYLES_3D.some(s => s.id === rawId);
    const requestedId = isAllowed ? rawId : 'none';
    activeHairId = requestedId;
    await ensureInit();
    if (disposed) return;

    const syncHairVisibility = () => {
      for (const [id, grp] of hairCache.entries()) {
        grp.visible = id === activeHairId;
      }
    };

    syncHairVisibility();
    if (requestedId === 'none' || hairCache.has(requestedId)) return;

    // Deduplicate concurrent loads of the same hairstyle so no duplicate mesh is ever orphaned!
    if (!hairPending.has(requestedId)) {
      const url = publicUrl(`avatars/head/hair/${requestedId}.glb`);
      const p = gltfLoader.loadAsync(url).then((gltf) => {
        hairPending.delete(requestedId);
        if (disposed) return null;
        if (hairCache.has(requestedId)) return hairCache.get(requestedId);
        const hairObj = gltf.scene;
        hairObj.name = `Hair_${requestedId}`;
        applyWireframeTo(hairObj);
        applyHairTint(hairObj, currentHairColor);
        hairAnchor.add(hairObj);
        hairCache.set(requestedId, hairObj);
        return hairObj;
      }).catch((err) => {
        hairPending.delete(requestedId);
        throw err;
      });
      hairPending.set(requestedId, p);
    }

    await hairPending.get(requestedId);
    if (disposed) return;
    syncHairVisibility();
  }

  function setMorphs(morphMap) {
    currentMorphs = { ...currentMorphs, ...morphMap };
    applyMorphs();
  }

  function setHairColor(hex) {
    currentHairColor = hex;
    applyHairTint(browsMesh, hex);
    for (const grp of hairCache.values()) {
      applyHairTint(grp, hex);
    }
  }

  function setEyeColor(hex) {
    currentEyeColor = hex;
    applyEyeTint(hex);
  }

  function setSkinTone(value01) {
    currentSkinTone01 = Math.max(0, Math.min(1, Number(value01 ?? 0.36)));
    const mult = getSkinToneMultiplier(currentSkinTone01);
    for (const mesh of headMeshes) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => updateSkinToneUniform(m, mult));
    }
  }

  function setVisible(visible) {
    headRoot.visible = Boolean(visible);
  }

  function setWireframe(enabled) {
    wireframeEnabled = Boolean(enabled);
    applyWireframeTo(headRoot);
  }

  function dispose() {
    disposed = true;
    parentGroup.remove(headRoot);
    headRoot.traverse((c) => {
      if (c.isMesh) {
        c.geometry?.dispose?.();
        const mats = Array.isArray(c.material) ? c.material : [c.material];
        mats.forEach((m) => m?.dispose?.());
      }
    });
    hairCache.clear();
  }

  function getRawAnchor(step = currentAnchorStep, gender = currentAnchorGender) {
    const g = gender === 'female' ? 'female' : 'male';
    const s = Math.min(10, Math.max(1, Math.round(step)));
    return anchors?.[g]?.[String(s)] || null;
  }

  return {
    ensureInit,
    setAnchor,
    setManualOffset,
    getComputedAnchor,
    getRawAnchor,
    setMorphs,
    setHair,
    setHairColor,
    setEyeColor,
    setSkinTone,
    setVisible,
    setWireframe,
    dispose,
  };
}
