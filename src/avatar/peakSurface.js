import * as THREE from 'three';
import { setChampionSurface } from './championBody.js';
import { MUSCLES, validScores } from '../utils/avatar/muscleScores.js';
import maleMap from '../../avatar_pipeline/continuous/champion/peak/maps/male.png?url';
import femaleMap from '../../avatar_pipeline/continuous/champion/peak/maps/female.png?url';
import maleData from '../../avatar_pipeline/continuous/champion/peak/maps/male.bin?url';
import femaleData from '../../avatar_pipeline/continuous/champion/peak/maps/female.bin?url';
import maleFibres from '../../avatar_pipeline/continuous/champion/peak/maps/male-fibres.png?url';
import femaleFibres from '../../avatar_pipeline/continuous/champion/peak/maps/female-fibres.png?url';

function materialLayer(mesh, atlas, fibres) {
  const material = mesh.material;
  const skin = material.onBeforeCompile;
  material.customProgramCacheKey = () => 'champion-peak-v1';
  material.onBeforeCompile = (shader, renderer) => {
    skin(shader, renderer);
    shader.uniforms.fibreMap = { value: fibres };
    shader.uniforms.vesselMap = { value: atlas };
    shader.vertexShader = 'attribute vec4 detail; varying vec4 skinDetail;\n' +
      shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nskinDetail = detail;');
    shader.fragmentShader = 'uniform sampler2D vesselMap, fibreMap; varying vec4 skinDetail;\n' +
      shader.fragmentShader
        .replace('#include <normal_fragment_maps>', `
          #include <normal_fragment_maps>
          vec3 reliefTexel = texture2D(vesselMap,skinDetail.xy).rgb;
          float vein = reliefTexel.b * skinDetail.z;
          // Convert projected crest slopes to a surface gradient in view space.
          // Derivatives follow the current mesh through rotation and deformation.
          vec3 grain = texture2D(fibreMap,skinDetail.xy).rgb;
          vec2 slope = ((reliefTexel.rg*255.0-128.0)*1.39*skinDetail.z
                       +(grain.rg*255.0-128.0)*.91*skinDetail.w)/470.0;
          vec2 mm = skinDetail.xy*vec2(1024.0,1536.0);
          vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
          vec3 rx = cross(dy,normal), ry = cross(normal,dx);
          float det = dot(dx,rx);
          vec3 gradient = dot(slope,dFdx(mm))*rx + dot(slope,dFdy(mm))*ry;
          float intensity = .001;
          normal = normalize(normal - intensity*sign(det)*gradient/max(abs(det),1.e-10));
          diffuseColor.rgb *= 1. - .31 * grain.b * skinDetail.w;
          diffuseColor.rgb *= mix(vec3(1.),vec3(.79,.90,.96),vein);
          roughnessFactor = max(.38,roughnessFactor - .082 * skinDetail.w - .038*vein);
        `);
  };
  material.needsUpdate = true;
}

export async function loadPeakSurface(gender) {
  const female = gender === 'female';
  const response = await fetch(female ? femaleData : maleData);
  if (!response.ok) throw Error('Could not read Peak surface');
  const bytes = await response.arrayBuffer();
  const [version, vertices, stride, count] = new Uint32Array(bytes,0,4);
  const records = new Float32Array(bytes,16);
  if (version !== 1 || stride !== 10 + MUSCLES.length || records.length !== count * stride) {
    throw Error('Invalid Peak surface');
  }
  const loader = new THREE.TextureLoader();
  const [atlas, fibres] = await Promise.all([
    loader.loadAsync(female ? femaleMap : maleMap),
    loader.loadAsync(female ? femaleFibres : maleFibres),
  ]);
  atlas.flipY = fibres.flipY = false;
  return { atlas, fibres, vertices, stride, records };
}

export function bindPeakSurface(mesh, { atlas, fibres, vertices, stride, records }) {
  const g = mesh.geometry;
  if (g.attributes.position.count !== vertices) throw Error('Rebuild peak study for this mesh');
  const attr = new THREE.BufferAttribute(new Float32Array(vertices*4),4).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute('detail',attr);
  const detail = attr.array;
  for (let j=0; j<records.length; j+=stride) {
    const i = records[j]*4;
    detail[i]=records[j+7];
    detail[i+1]=records[j+8];
  }
  materialLayer(mesh,atlas,fibres);
  const channels = MUSCLES.map(k => mesh.morphTargetDictionary['muscle_'+k]);
  const smooth = (v,low) => {
    const t = Math.max(0,Math.min(1,(v-low)/(1-low)));
    return t*t*(3-2*t);
  };
  let strength = -1, conditions = null;
  function apply() {
    const values = channels.map(i => mesh.morphTargetInfluences[i]);
    const p = g.attributes.position.array;
    const shade = g.attributes._cavity.array;
    for (let j=0; j<records.length; j+=stride) {
      let development = 0, condition = conditions ? 0 : 1;
      for (let k=0;k<values.length;k++) {
        const weight = records[j+10+k];
        development += values[k]*weight;
        if (conditions) condition += conditions[k]*weight;
      }
      const definition = smooth(development,.36)*(.45+.55*condition);
      const vascularity = strength*smooth(development,.56)*condition*condition;
      const lift = definition*records[j+4]+vascularity*records[j+5];
      const v=records[j];
      for (let k=0;k<3;k++) p[3*v+k] += lift*records[j+1+k];
      shade[v] *= 1 + definition*records[j+6];
      detail[v*4+2] = vascularity*records[j+9];
      detail[v*4+3] = definition*records[j+9];
    }
    attr.needsUpdate=true;
  }
  return (value, condition) => {
    const next = validScores(condition) ? MUSCLES.map(k=>condition[k]/100) : null;
    if (strength === value && (next === conditions || next?.every((v,i)=>v===conditions?.[i]))) return;
    conditions = next;
    strength = value;
    setChampionSurface(mesh,apply);
  };
}
