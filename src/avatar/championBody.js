import { poseFaceShapes } from './faceShapes.js';
import { preparePortrait, posePortrait } from './portrait.js';
import * as THREE from 'three';
import { attachSkinToneShader } from './skinToneUtils.js';

// GLTFLoader expands sparse accessors. Retain the offsets just once per
// source and evaluate on changes, avoiding a 33-layer GPU texture per body.
const sources = new WeakMap();
const instances = new WeakMap();

function compact({ array }) {
  let size = 0;
  for (let i = 0; i < array.length; i += 3) {
    if (array[i] || array[i + 1] || array[i + 2]) size++;
  }
  const offsets = new Uint32Array(size);
  const vectors = new Float32Array(3 * size);
  for (let i = 0, j = 0; i < array.length; i += 3) {
    if (!array[i] && !array[i + 1] && !array[i + 2]) continue;
    offsets[j] = i;
    vectors[3 * j] = array[i];
    vectors[3 * j + 1] = array[i + 1];
    vectors[3 * j + 2] = array[i + 2];
    j++;
  }
  return { offsets, vectors };
}

export function prepareChampion(mesh, portrait) {
  const g = mesh.geometry;
  if (!g.index || !g.morphTargetsRelative || !g.attributes._sourceid ||
      !g.attributes._faceblend || !g.attributes.color || !mesh.material.map ||
      !mesh.userData.hairOffset || !mesh.userData.hairScale) throw Error('Incomplete Champion asset');
  const shapes = g.morphAttributes.position.map(compact);
  // Local occlusion grows with the muscle displacements at each vertex.
  // Normalizing contributions also handles vertices shared by several muscles.
  const cavity = g.attributes._cavity?.array;
  if (cavity) {
    const total = new Float32Array(cavity.length);
    for (const [name,k] of Object.entries(mesh.morphTargetDictionary)) {
      if (!name.startsWith('muscle_')) continue;
      const shape = shapes[k];
      const { offsets, vectors } = shape;
      shape.amount = new Float32Array(offsets.length);
      for (let j = 0; j < offsets.length; j++) {
        const i = offsets[j] / 3;
        if (cavity[i] === 1) continue;
        shape.amount[j] = Math.hypot(vectors[3*j], vectors[3*j+1], vectors[3*j+2]);
        total[i] += shape.amount[j];
      }
    }
    for (const { offsets, amount } of shapes) {
      if (!amount) continue;
      for (let j = 0; j < offsets.length; j++) {
        const i = offsets[j] / 3;
        if (total[i]) amount[j] *= (1 - cavity[i]) / total[i];
      }
    }
  }
  g.morphAttributes = {};
  // GPU vertices duplicated at UV boundaries share one Blender normal.
  const sourceIds = g.attributes._sourceid.array;
  const first = new Map(), seams = [];
  for (let i = 0; i < sourceIds.length; i++) {
    const id = sourceIds[i];
    if (first.has(id)) seams.push([3 * first.get(id), 3 * i]);
    else first.set(id, i);
  }
  g.deleteAttribute('_sourceid');
  if (portrait?.vertices !== g.attributes.position.count) portrait = null;
  preparePortrait(g, portrait);
  const bodyKeys = [], headKeys = [];
  for (const [name, k] of Object.entries(mesh.morphTargetDictionary)) {
    (name.startsWith('muscle_') ? bodyKeys : headKeys).push(k);
  }
  // The welded head is at the end of the GLB. Include the whole tail so
  // duplicates along texture seams are restored alongside their originals.
  const base = g.attributes.position.array;
  const start = Math.min(...headKeys.map(k => shapes[k].offsets[0] ?? base.length),
    portrait?.indices.length ? 3 * portrait.indices[0] : base.length);
  sources.set(g, { shapes, seams, portrait, base, bodyKeys, headKeys, start });
}

export function bindChampion(mesh) {
  const source = sources.get(mesh.geometry);
  mesh.geometry = mesh.geometry.clone();
  mesh.geometry.attributes.position.setUsage(THREE.DynamicDrawUsage);
  mesh.geometry.attributes.normal.setUsage(THREE.DynamicDrawUsage);
  instances.set(mesh, { ...source, last: [] });

  const material = mesh.material;
  const defined = Boolean(mesh.geometry.attributes._cavity);
  if (defined) mesh.geometry.attributes._cavity.setUsage(THREE.DynamicDrawUsage);
  attachSkinToneShader(material);
  const tint = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    tint(shader, renderer);
    if (defined) {
      shader.vertexShader = 'attribute float _cavity; varying float occlusion;\n' +
        shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nocclusion = _cavity;');
      shader.fragmentShader = 'varying float occlusion;\n' + shader.fragmentShader
        .replace('#include <roughnessmap_fragment>', `
          #include <roughnessmap_fragment>
          roughnessFactor = mix(.84, .57, smoothstep(.032, .10, vColor.r));
        `);
    }
    shader.vertexShader = 'attribute vec4 _faceblend; varying vec4 faceDetail;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nfaceDetail = _faceblend;');
    shader.fragmentShader = 'varying vec4 faceDetail;\n' + shader.fragmentShader
      .replace('#include <map_fragment>', `
        vec3 face = texture2D(map, vMapUv).rgb * vec3(.74, .676, .62) * ${defined ? '0.74' : '1.0'};
        vec3 pigment = vec3(1.) + faceDetail.y * vec3(.12,-.12,-.09)
                                + faceDetail.z * vec3(.055,-.33,-.25);
        face *= pigment * (1. - max(0.,-faceDetail.w) * vec3(.85,.89,.87));
        diffuseColor.rgb = mix(vColor.rgb, face, faceDetail.x) * ${defined ? 'occlusion' : '1.0'};
      `)
      .replace('#include <color_fragment>', '')
      .replace('#include <normal_fragment_begin>', `
        #include <normal_fragment_begin>
        // Fade fine texture out as the face recedes. No extra texture reads.
        float closeUp = 1. - smoothstep(.0012,.0045,length(fwidth(vMapUv)));
        if (faceDetail.x > .0) {
          vec3 grainSeed = fract(vec3(floor(vMapUv*2600.),.5)*.1031);
          grainSeed += dot(grainSeed,grainSeed.yzx+33.33);
          float grain = fract((grainSeed.x+grainSeed.y)*grainSeed.z)-.5;
          float wetness = max(0.,faceDetail.w);
          roughnessFactor = mix(roughnessFactor, .57 - wetness*.20 + grain*.14*closeUp, faceDetail.x);
          diffuseColor.rgb *= 1. + grain*.055*faceDetail.x*closeUp;
        }
      `);
  };
  material.customProgramCacheKey = () => defined ? 'champion-skin-v2' : 'champion-skin-v1';
}

// Displace the posed skin before recomputing shared normals.
export function setChampionSurface(mesh, surface) {
  const state = instances.get(mesh);
  state.surface = surface;
  state.last.length = 0;
  poseChampion(mesh);
}

function applyShapes(p, cavity, shapes, keys, values, last) {
  for (const k of keys) {
    const w = last[k] = values[k];
    if (!w) continue;
    const { offsets, vectors, amount } = shapes[k];
    for (let j = 0; j < offsets.length; j++) {
      const i = offsets[j];
      if (amount) cavity.array[i / 3] -= w * amount[j];
      p[i] += w * vectors[3 * j];
      p[i + 1] += w * vectors[3 * j + 1];
      p[i + 2] += w * vectors[3 * j + 2];
    }
  }
}

export function poseChampion(mesh, expression, faceChanged = false) {
  const state = instances.get(mesh);
  const { base, shapes, seams, last, portrait } = state;
  // Surface-only refreshes retain the expression selected by the editor.
  expression ??= state.expression ?? 0;
  const values = mesh.morphTargetInfluences;
  if (!faceChanged && expression === state.expression && values.every((v, i) => v === last[i])) return;
  state.expression = expression;
  const geometry = mesh.geometry;
  const { position, normal } = geometry.attributes;
  const p = position.array;
  const { bodyKeys, headKeys, start } = state;
  const cavity = geometry.attributes._cavity;
  // Face edits reuse the posed neck and head. Muscle, condition and surface
  // changes invalidate this snapshot through their weights or setChampionSurface.
  if (!state.rest || bodyKeys.some(k => values[k] !== last[k])) {
    p.set(base);
    if (cavity) {
      cavity.array.fill(1);
      cavity.needsUpdate = true;
    }
    applyShapes(p, cavity, shapes, bodyKeys, values, last);
    state.surface?.();
    state.rest ??= new Float32Array(p.length - start);
    state.rest.set(p.subarray(start));
  } else {
    p.set(state.rest, start);
  }
  applyShapes(p, cavity, shapes, headKeys, values, last);
  poseFaceShapes(mesh, p);
  posePortrait(p, portrait, expression);
  position.needsUpdate = true;
  geometry.computeVertexNormals();
  const n = normal.array;
  for (const [a, b] of seams) {
    n[a] += n[b]; n[a + 1] += n[b + 1]; n[a + 2] += n[b + 2];
  }
  for (const [a, b] of seams) {
    const length = Math.hypot(n[a], n[a + 1], n[a + 2]) || 1;
    for (let j = 0; j < 3; j++) n[b + j] = n[a + j] /= length;
  }
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
}
