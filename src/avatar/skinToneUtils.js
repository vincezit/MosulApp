/**
 * skinToneUtils.js
 * Shared real-time skin tone ramp & WebGL shader tint for both the TRELLIS.2 bodies
 * and the MPFB2 parametric head. Only tints warm skin pixels on body textures so
 * dark shorts and sports bras remain pure neutral charcoal.
 */

import * as THREE from 'three';

// 7-stop melanin/warmth ramp relative to our unified neutral base skin (0.56, 0.43, 0.36).
// Value 0.45 = 1.0x neutral base skin.
export const SKIN_TONE_STOPS = [
  { t: 0.00, label: 'Porcelain',  mult: [1.34, 1.32, 1.32], swatch: '#f0d5c4' },
  { t: 0.18, label: 'Light',      mult: [1.20, 1.18, 1.16], swatch: '#e2baa2' },
  { t: 0.36, label: 'Light Warm', mult: [1.06, 1.04, 1.02], swatch: '#cfa085' },
  { t: 0.50, label: 'Medium',     mult: [0.95, 0.90, 0.85], swatch: '#b8866b' },
  { t: 0.68, label: 'Tan / Olive',mult: [0.80, 0.72, 0.63], swatch: '#986a4e' },
  { t: 0.84, label: 'Brown',      mult: [0.60, 0.50, 0.42], swatch: '#724933' },
  { t: 1.00, label: 'Deep',       mult: [0.40, 0.32, 0.27], swatch: '#4a2e20' },
];

/**
 * Interpolates a linear RGB multiplier [r, g, b] for any skinTone01 in [0, 1].
 */
export function getSkinToneMultiplier(skinTone01) {
  const t = Math.max(0, Math.min(1, Number(skinTone01 ?? 0.36)));
  for (let i = 0; i < SKIN_TONE_STOPS.length - 1; i++) {
    const a = SKIN_TONE_STOPS[i];
    const b = SKIN_TONE_STOPS[i + 1];
    if (t >= a.t && t <= b.t) {
      const f = (t - a.t) / Math.max(1e-5, b.t - a.t);
      return [
        a.mult[0] + (b.mult[0] - a.mult[0]) * f,
        a.mult[1] + (b.mult[1] - a.mult[1]) * f,
        a.mult[2] + (b.mult[2] - a.mult[2]) * f,
      ];
    }
  }
  return [...SKIN_TONE_STOPS[SKIN_TONE_STOPS.length - 1].mult];
}

/**
 * Attaches a lightweight fragment-shader hook to a MeshStandardMaterial so `uSkinMult`
 * tints ONLY skin pixels (leaving dark shorts/sports bra untouched when maskClothing=true).
 */
export function attachSkinToneShader(material, { maskClothing = true, initialMult = [1, 1, 1] } = {}) {
  if (!material || !material.isMeshStandardMaterial) return null;
  if (material.userData._skinUniform) {
    material.userData._skinUniform.value.set(initialMult[0], initialMult[1], initialMult[2]);
    return material.userData._skinUniform;
  }

  const uniform = { value: new THREE.Vector3(initialMult[0], initialMult[1], initialMult[2]) };
  material.userData._skinUniform = uniform;

  const prevCompile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    if (typeof prevCompile === 'function') prevCompile(shader, renderer);
    shader.uniforms.uSkinMult = uniform;
    shader.fragmentShader = `uniform vec3 uSkinMult;\n` + shader.fragmentShader;
    const snippet = maskClothing
      ? `
        #include <map_fragment>
        {
          // Soft mask: only tint warm/mid-bright skin pixels; keep dark shorts/sports bra pure neutral
          vec3 srgbApprox = pow(max(diffuseColor.rgb, vec3(0.0001)), vec3(1.0 / 2.2));
          float luma = dot(srgbApprox, vec3(0.299, 0.587, 0.114));
          float wLum = smoothstep(0.18, 0.30, luma);
          float wWarm = smoothstep(0.015, 0.055, srgbApprox.r - srgbApprox.b);
          float skinMask = wLum * wWarm;
          vec3 tinted = clamp(srgbApprox * uSkinMult, 0.0, 1.0);
          vec3 tintedLin = pow(tinted, vec3(2.2));
          diffuseColor.rgb = mix(diffuseColor.rgb, tintedLin, skinMask);
        }
      `
      : `
        #include <map_fragment>
        {
          vec3 srgbApprox = pow(max(diffuseColor.rgb, vec3(0.0001)), vec3(1.0 / 2.2));
          vec3 tinted = clamp(srgbApprox * uSkinMult, 0.0, 1.0);
          diffuseColor.rgb = pow(tinted, vec3(2.2));
        }
      `;
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', snippet);
  };
  material.customProgramCacheKey = () => (maskClothing ? 'skin_tint_masked_v1' : 'skin_tint_full_v1');
  material.needsUpdate = true;
  return uniform;
}

export function updateSkinToneUniform(material, mult) {
  if (material?.userData?._skinUniform) {
    material.userData._skinUniform.value.set(mult[0], mult[1], mult[2]);
  }
}

