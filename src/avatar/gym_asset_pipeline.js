/**
 * gym_asset_pipeline.js
 * Procedural 3D Asset & Achievement Equipment Pipeline
 * Dependencies: three (r150+)
 *
 * Usage (Browser / Vite / Webpack):
 *   import { initDemoScene, exportAssetToGLB, ProceduralMaterialRegistry, createParametricDumbbell, createBenchStationWithLoad, createParametricLiftingBelt } from './gym_asset_pipeline.js';
 *   initDemoScene(document.getElementById('canvas-container'));
 */


import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

// ============================================================================
// 1. PROCEDURAL TEXTURE & MATERIAL REGISTRY (ENFORCES GLOBAL COHERENCE)
// ============================================================================

export class ProceduralMaterialRegistry {
  constructor() {
    this.cache = new Map();
    this.knurlBump = this._createKnurlBumpTexture();
    this.ironNoiseBump = this._createNoiseTexture(256, 110, 145);
    this.leatherBump = this._createNoiseTexture(256, 120, 136);

    this.materials = {
      chromeHandle: new THREE.MeshStandardMaterial({
        name: 'KnurledChrome',
        color: 0xd8dde6,
        metalness: 0.92,
        roughness: 0.28,
        bumpMap: this.knurlBump,
        bumpScale: 0.0015,
      }),
      machinedSteel: new THREE.MeshStandardMaterial({
        name: 'MachinedSteel',
        color: 0xc4cad4,
        metalness: 0.88,
        roughness: 0.22,
      }),
      powderCoatBlack: new THREE.MeshStandardMaterial({
        name: 'PowderCoatBlack',
        color: 0x1c1e21,
        metalness: 0.35,
        roughness: 0.65,
        bumpMap: this.ironNoiseBump,
        bumpScale: 0.0008,
      }),
      powderCoatRed: new THREE.MeshStandardMaterial({
        name: 'PowderCoatRed',
        color: 0x9e1b1b,
        metalness: 0.3,
        roughness: 0.55,
      }),
      castIron: new THREE.MeshStandardMaterial({
        name: 'CastIron',
        color: 0x26292e,
        metalness: 0.65,
        roughness: 0.58,
        bumpMap: this.ironNoiseBump,
        bumpScale: 0.002,
      }),
      urethaneBlack: new THREE.MeshStandardMaterial({
        name: 'VulcanizedUrethane',
        color: 0x16181a,
        metalness: 0.08,
        roughness: 0.72,
        bumpMap: this.ironNoiseBump,
        bumpScale: 0.001,
        side: THREE.DoubleSide,
      }),
      upholsteryPad: new THREE.MeshStandardMaterial({
        name: 'VinylUpholstery',
        color: 0x141517,
        metalness: 0.05,
        roughness: 0.45,
        bumpMap: this.leatherBump,
        bumpScale: 0.0012,
      }),
    };
  }

  _createKnurlBumpTexture() {
    const size = 128;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#808080';
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;

    const step = 8;
    for (let i = -size; i < size * 2; i += step) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + size, size);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(i, size);
      ctx.lineTo(i + size, 0);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(12, 4);
    tex.needsUpdate = true;
    return tex;
  }

  _createNoiseTexture(size, minVal, maxVal) {
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const imgData = ctx.createImageData(size, size);
    const data = imgData.data;

    // Deterministic LCG PRNG so noise is identical across clients
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) % 4294967296;
      return seed / 4294967296;
    };

    for (let i = 0; i < data.length; i += 4) {
      const v = Math.floor(minVal + rand() * (maxVal - minVal));
      data[i] = v;
      data[i + 1] = v;
      data[i + 2] = v;
      data[i + 3] = 255;
    }
    ctx.putImageData(imgData, 0, 0);

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(4, 4);
    tex.needsUpdate = true;
    return tex;
  }

  /**
   * Generates a cached PBR material with embossed weight typography & IWF color coding
   */
  getWeightCapMaterial(weightKg, isOlympicPlate = false) {
    const key = `cap_${weightKg}_${isOlympicPlate}`;
    if (this.cache.has(key)) return this.cache.get(key);

    const size = 512;
    const diffCanvas = document.createElement('canvas');
    diffCanvas.width = size;
    diffCanvas.height = size;
    const dCtx = diffCanvas.getContext('2d');

    const bumpCanvas = document.createElement('canvas');
    bumpCanvas.width = size;
    bumpCanvas.height = size;
    const bCtx = bumpCanvas.getContext('2d');

    // IWF standard plate colors or dark urethane for dumbbells
    const iwfColors = {
      25: '#b82525', // Red
      20: '#1f4eb8', // Blue
      15: '#d4a017', // Yellow
      10: '#1f8a4c', // Green
      5: '#e0e4eb',  // White
      2.5: '#1c1e22', // Black collar
      1.25: '#383d44', // Micro plate
    };
    const baseHex = (isOlympicPlate && iwfColors[weightKg]) ? iwfColors[weightKg] : '#1c1e22';
    const textHex = (isOlympicPlate && weightKg === 5) ? '#15171a' : '#e6eaf0';

    // Base fill
    dCtx.fillStyle = baseHex;
    dCtx.fillRect(0, 0, size, size);

    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    const cx = size / 2;
    const cy = size / 2;

    // Recessed annulus ring
    dCtx.strokeStyle = textHex;
    dCtx.lineWidth = 10;
    dCtx.beginPath();
    dCtx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
    dCtx.stroke();

    bCtx.strokeStyle = '#ffffff';
    bCtx.lineWidth = 14;
    bCtx.beginPath();
    bCtx.arc(cx, cy, size * 0.38, 0, Math.PI * 2);
    bCtx.stroke();

    // Weight numeral (Top & Bottom radial placement for plates, centered for dumbbells)
    dCtx.fillStyle = textHex;
    dCtx.textAlign = 'center';
    dCtx.textBaseline = 'middle';

    bCtx.fillStyle = '#ffffff';
    bCtx.textAlign = 'center';
    bCtx.textBaseline = 'middle';

    const label = `${weightKg}`;
    if (isOlympicPlate) {
      dCtx.font = 'bold 74px sans-serif';
      bCtx.font = 'bold 74px sans-serif';
      dCtx.fillText(`${label} KG`, cx, cy - size * 0.24);
      dCtx.fillText(`${label} KG`, cx, cy + size * 0.24);
      bCtx.fillText(`${label} KG`, cx, cy - size * 0.24);
      bCtx.fillText(`${label} KG`, cx, cy + size * 0.24);
    } else {
      dCtx.font = 'bold 105px sans-serif';
      bCtx.font = 'bold 105px sans-serif';
      dCtx.fillText(label, cx, cy - 15);
      bCtx.fillText(label, cx, cy - 15);

      dCtx.font = 'bold 48px sans-serif';
      bCtx.font = 'bold 48px sans-serif';
      dCtx.fillText('KG', cx, cy + 58);
      bCtx.fillText('KG', cx, cy + 58);
    }

    const diffTex = new THREE.CanvasTexture(diffCanvas);
    const bumpTex = new THREE.CanvasTexture(bumpCanvas);
    diffTex.needsUpdate = true;
    bumpTex.needsUpdate = true;

    const mat = new THREE.MeshStandardMaterial({
      name: `WeightCap_${weightKg}kg`,
      map: diffTex,
      bumpMap: bumpTex,
      bumpScale: 0.0035,
      metalness: 0.15,
      roughness: 0.55,
      side: THREE.DoubleSide,
    });

    this.cache.set(key, mat);
    return mat;
  }
}

// ============================================================================
// 2. CLASS A GENERATOR: PARAMETRIC DUMBBELL (MASS-VOLUME CONSERVING)
// ============================================================================

/**
 * Generates a physically scaled dumbbell for any weight increment (e.g., 2.5 to 60+ kg).
 * Enforces constant handle length (130mm) & grip diameter (32mm) while scaling heads.
 */
export function createParametricDumbbell(weightKg, registry) {
  const group = new THREE.Group();
  group.name = `Dumbbell_${weightKg}kg`;

  const handleHalfLen = 0.065; // 130mm total handle length
  const handleRadius = 0.016;  // 32mm diameter ergonomic grip
  const chamfer = 0.006;

  // Compute physically plausible head radius and axial width from mass
  // Effective composite density (steel core + urethane shell) ~ 5800 kg/m^3
  const effectiveDensity = 5800;
  const handleMass = 1.1;
  const singleHeadMass = Math.max(0.5, (weightKg - handleMass) * 0.5);
  const headVolume = singleHeadMass / effectiveDensity;

  // Clamp head radius between 45mm (light) and 115mm (heavy commercial dumbbells)
  const headRadius = THREE.MathUtils.clamp(
    0.042 + Math.pow(singleHeadMass, 0.36) * 0.026,
    0.045,
    0.115
  );
  const headWidth = Math.max(0.024, headVolume / (Math.PI * headRadius * headRadius));

  // 1. Knurled Handle (Cylinder)
  const handleGeo = new THREE.CylinderGeometry(
    handleRadius * 1.06,
    handleRadius,
    handleHalfLen * 2,
    32,
    1
  );
  handleGeo.rotateZ(Math.PI / 2);
  const handleMesh = new THREE.Mesh(handleGeo, registry.materials.chromeHandle);
  group.add(handleMesh);

  // 2. Revolved Chamfered Heads (LatheGeometry for outer body + planar cap for weight stamp)
  const profile = [
    new THREE.Vector2(handleRadius, 0),
    new THREE.Vector2(headRadius - chamfer, 0),
    new THREE.Vector2(headRadius, chamfer),
    new THREE.Vector2(headRadius, headWidth - chamfer),
    new THREE.Vector2(headRadius - chamfer, headWidth),
    new THREE.Vector2(0.001, headWidth),
  ];

  const headLatheGeo = new THREE.LatheGeometry(profile, 36);
  headLatheGeo.rotateZ(-Math.PI / 2); // Align revolution axis with X

  const capGeo = new THREE.CircleGeometry(headRadius - chamfer, 36);
  const capMat = registry.getWeightCapMaterial(weightKg, false);

  [-1, 1].forEach((side) => {
    const headMesh = new THREE.Mesh(headLatheGeo, registry.materials.urethaneBlack);
    if (side < 0) {
      headMesh.rotation.y = Math.PI;
      headMesh.position.x = -handleHalfLen;
    } else {
      headMesh.position.x = handleHalfLen;
    }
    group.add(headMesh);

    // Outer stamped weight cap
    const capMesh = new THREE.Mesh(capGeo, capMat);
    capMesh.position.x = side * (handleHalfLen + headWidth + 0.0005);
    capMesh.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(capMesh);
  });

  // Shift group so bottom of dumbbell rests at Y = 0
  group.position.y = headRadius;
  return group;
}

// ============================================================================
// 3. CLASS A + B GENERATOR: OLYMPIC PLATES & ACHIEVEMENT BENCH STATION
// ============================================================================

export const OLYMPIC_PLATE_SPECS = [
  { weight: 25, radius: 0.225, thickness: 0.054 },
  { weight: 20, radius: 0.225, thickness: 0.045 },
  { weight: 15, radius: 0.200, thickness: 0.038 },
  { weight: 10, radius: 0.175, thickness: 0.032 },
  { weight: 5, radius: 0.135, thickness: 0.024 },
  { weight: 2.5, radius: 0.105, thickness: 0.019 },
  { weight: 1.25, radius: 0.085, thickness: 0.015 },
];

/**
 * Greedy solver: decomposes target barbell weight into exact plate array per sleeve
 */
export function decomposeBarbellLoad(totalWeightKg, barWeightKg = 20) {
  let remainingPerSleeve = Math.max(0, (totalWeightKg - barWeightKg) / 2);
  const plates = [];

  for (const spec of OLYMPIC_PLATE_SPECS) {
    while (remainingPerSleeve >= spec.weight - 1e-4) {
      plates.push(spec);
      remainingPerSleeve -= spec.weight;
    }
  }
  return plates;
}

/**
 * Creates a single Olympic plate mesh with central steel bore and stamped faces
 */
export function createOlympicPlate(spec, registry) {
  const group = new THREE.Group();
  const boreRadius = 0.0252; // 50.4mm Olympic sleeve clearance
  const r = spec.radius;
  const t = spec.thickness;
  const bev = 0.004;

  // Revolve plate rim with hub recess
  const profile = [
    new THREE.Vector2(boreRadius, -t / 2),
    new THREE.Vector2(r - bev, -t / 2),
    new THREE.Vector2(r, -t / 2 + bev),
    new THREE.Vector2(r, t / 2 - bev),
    new THREE.Vector2(r - bev, t / 2),
    new THREE.Vector2(boreRadius, t / 2),
  ];

  const rimGeo = new THREE.LatheGeometry(profile, 40);
  rimGeo.rotateZ(Math.PI / 2);
  const rimMesh = new THREE.Mesh(rimGeo, registry.materials.urethaneBlack);
  group.add(rimMesh);

  // Stamped front/back annular faces
  const faceGeo = new THREE.RingGeometry(boreRadius + 0.004, r - bev, 40);
  const faceMat = registry.getWeightCapMaterial(spec.weight, true);

  [-1, 1].forEach((dir) => {
    const face = new THREE.Mesh(faceGeo, faceMat);
    face.position.x = dir * (t / 2 + 0.0004);
    face.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    group.add(face);
  });

  return group;
}

/**
 * Generates a complete Bench Press station loaded with the exact plates for `achievementKg`
 */
export function createBenchStationWithLoad(achievementKg, registry) {
  const station = new THREE.Group();
  station.name = `BenchStation_${achievementKg}kg`;

  const tubeSize = 0.075; // 75x75mm 11-gauge steel uprights
  const rackWidth = 1.22; // Standard Olympic rack spacing
  const rackHeight = 1.35;
  const barHeight = 1.02;

  // 1. Structural Uprights & Base Skids
  const uprightGeo = new THREE.BoxGeometry(tubeSize, rackHeight, tubeSize);
  const skidGeo = new THREE.BoxGeometry(tubeSize, tubeSize, 1.45);
  const crossMemberGeo = new THREE.BoxGeometry(rackWidth - tubeSize, tubeSize, tubeSize);

  [-1, 1].forEach((side) => {
    const x = side * (rackWidth / 2);

    const upright = new THREE.Mesh(uprightGeo, registry.materials.powderCoatRed);
    upright.position.set(x, rackHeight / 2, -0.35);
    station.add(upright);

    const skid = new THREE.Mesh(skidGeo, registry.materials.powderCoatBlack);
    skid.position.set(x, tubeSize / 2, 0.15);
    station.add(skid);

    // J-Cup Assembly
    const jCupBack = new THREE.Mesh(
      new THREE.BoxGeometry(tubeSize + 0.01, 0.12, 0.08),
      registry.materials.powderCoatRed
    );
    jCupBack.position.set(x, barHeight - 0.02, -0.31);
    station.add(jCupBack);

    const jCupLip = new THREE.Mesh(
      new THREE.BoxGeometry(tubeSize + 0.01, 0.05, 0.02),
      registry.materials.powderCoatRed
    );
    jCupLip.position.set(x, barHeight + 0.01, -0.26);
    station.add(jCupLip);
  });

  const crossMember = new THREE.Mesh(crossMemberGeo, registry.materials.powderCoatBlack);
  crossMember.position.set(0, tubeSize / 2, -0.35);
  station.add(crossMember);

  // 2. Upholstered Bench Pad & Spine
  const spineGeo = new THREE.BoxGeometry(0.075, 0.075, 1.25);
  const spine = new THREE.Mesh(spineGeo, registry.materials.powderCoatBlack);
  spine.position.set(0, 0.38, 0.25);
  station.add(spine);

  const frontPost = new THREE.Mesh(
    new THREE.BoxGeometry(0.075, 0.38, 0.075),
    registry.materials.powderCoatBlack
  );
  frontPost.position.set(0, 0.19, 0.80);
  station.add(frontPost);

  // Extruded Beveled Bench Pad (300mm wide, 1250mm long, 65mm thick)
  const padShape = new THREE.Shape();
  const pw = 0.15, pl = 0.62;
  padShape.moveTo(-pw, -pl);
  padShape.lineTo(pw, -pl);
  padShape.lineTo(pw, pl);
  padShape.lineTo(-pw, pl);
  padShape.closePath();

  const padGeo = new THREE.ExtrudeGeometry(padShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.012,
    bevelSegments: 4,
  });
  padGeo.rotateX(Math.PI / 2);
  const padMesh = new THREE.Mesh(padGeo, registry.materials.upholsteryPad);
  padMesh.position.set(0, 0.445, 0.25);
  station.add(padMesh);

  // 3. Olympic Barbell (2200mm total, 1310mm shaft, 415mm sleeves)
  const barbellGroup = new THREE.Group();
  barbellGroup.position.set(0, barHeight, -0.29);

  const shaftGeo = new THREE.CylinderGeometry(0.014, 0.014, 1.31, 24);
  shaftGeo.rotateZ(Math.PI / 2);
  barbellGroup.add(new THREE.Mesh(shaftGeo, registry.materials.chromeHandle));

  const collarFlangeGeo = new THREE.CylinderGeometry(0.038, 0.038, 0.03, 24);
  collarFlangeGeo.rotateZ(Math.PI / 2);

  const sleeveGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.415, 24);
  sleeveGeo.rotateZ(Math.PI / 2);

  const plateStack = decomposeBarbellLoad(achievementKg, 20);

  [-1, 1].forEach((side) => {
    const innerCollarX = side * (0.655 + 0.015);
    const collar = new THREE.Mesh(collarFlangeGeo, registry.materials.machinedSteel);
    collar.position.x = innerCollarX;
    barbellGroup.add(collar);

    const sleeve = new THREE.Mesh(sleeveGeo, registry.materials.machinedSteel);
    sleeve.position.x = side * (0.685 + 0.415 / 2);
    barbellGroup.add(sleeve);

    // Stack decomposed achievement plates flush against inner collar
    let axialCursor = 0.685 + 0.002;
    for (const spec of plateStack) {
      const plateMesh = createOlympicPlate(spec, registry);
      plateMesh.position.x = side * (axialCursor + spec.thickness / 2);
      barbellGroup.add(plateMesh);
      axialCursor += spec.thickness + 0.0015; // 1.5mm air gap between plates
    }
  });

  station.add(barbellGroup);
  return station;
}

// ============================================================================
// 4. CLASS C GENERATOR: PARAMETRIC POWERLIFTING BELT (SPLINE SWEPT)
// ============================================================================

/**
 * Generates a 10mm/13mm powerlifting belt swept along an elliptical waist profile.
 * Can be mounted on a display stand in the gym or directly parented to avatar spine bone.
 */
export function createParametricLiftingBelt({
  waistHalfWidth = 0.17,
  waistHalfDepth = 0.125,
  beltHeight = 0.10,   // 10cm IWF/IPF legal width
  thickness = 0.013,   // 13mm powerlifting thickness
  leatherColor = 0x3b1e12,
} = {}, registry) {
  const beltGroup = new THREE.Group();
  beltGroup.name = 'ParametricLiftingBelt';

  const beltMat = registry.materials.upholsteryPad.clone();
  beltMat.color.setHex(leatherColor);
  beltMat.roughness = 0.4;

  // Build closed elliptical spline with slight overlap at buckle front (angle = 0)
  const curvePoints = [];
  const segments = 64;
  for (let i = 0; i <= segments; i++) {
    const t = (i / segments) * Math.PI * 2;
    // Slight radial offset near t = 0 to simulate overlapping tongue
    const overlapOffset = i > segments - 6 ? thickness * 0.85 : 0;
    const x = (waistHalfWidth + overlapOffset) * Math.cos(t);
    const z = (waistHalfDepth + overlapOffset) * Math.sin(t);
    curvePoints.push(new THREE.Vector3(x, 0, z));
  }
  const waistCurve = new THREE.CatmullRomCurve3(curvePoints, false);

  // Cross-section shape of belt (13mm thick x 100mm tall)
  const crossSection = new THREE.Shape();
  const hw = thickness / 2;
  const hh = beltHeight / 2;
  crossSection.moveTo(-hw, -hh);
  crossSection.lineTo(hw, -hh);
  crossSection.lineTo(hw, hh);
  crossSection.lineTo(-hw, hh);
  crossSection.closePath();

  const extrudeGeo = new THREE.ExtrudeGeometry(crossSection, {
    steps: 72,
    bevelEnabled: false,
    extrudePath: waistCurve,
  });
  const strapMesh = new THREE.Mesh(extrudeGeo, beltMat);
  beltGroup.add(strapMesh);

  // Twin-Prong Stainless Steel Buckle at Front (+X)
  const buckleFrameGeo = new THREE.BoxGeometry(0.016, beltHeight * 1.12, 0.065);
  const buckleMesh = new THREE.Mesh(buckleFrameGeo, registry.materials.machinedSteel);
  buckleMesh.position.set(waistHalfWidth + thickness * 0.9, 0, 0);
  beltGroup.add(buckleMesh);

  // Instanced Twin-Prong Adjustment Holes along front quadrant
  const holeGeo = new THREE.CylinderGeometry(0.004, 0.004, thickness * 2.4, 12);
  holeGeo.rotateZ(Math.PI / 2);
  const holeMat = registry.materials.powderCoatBlack;

  for (let h = 1; h <= 7; h++) {
    const angle = -0.18 - h * 0.075;
    const hx = waistHalfWidth * Math.cos(angle);
    const hz = waistHalfDepth * Math.sin(angle);

    [-0.022, 0.022].forEach((yOff) => {
      const hole = new THREE.Mesh(holeGeo, holeMat);
      hole.position.set(hx, yOff, hz);
      hole.rotation.y = -angle;
      beltGroup.add(hole);
    });
  }

  beltGroup.position.y = beltHeight / 2;
  return beltGroup;
}

// ============================================================================
// 5. AUTOMATED .GLB BATCH EXPORTER & DEMO SCENE INITIALIZER
// ============================================================================

/**
 * Exports any generated THREE.Object3D directly to a binary .glb ArrayBuffer / download
 */
export function exportAssetToGLB(object3D, filename = 'asset.glb') {
  const exporter = new GLTFExporter();
  return new Promise((resolve, reject) => {
    exporter.parse(
      object3D,
      (glbBuffer) => {
        if (typeof window !== 'undefined') {
          const blob = new Blob([glbBuffer], { type: 'application/octet-stream' });
          const link = document.createElement('a');
          link.href = URL.createObjectURL(blob);
          link.download = filename;
          link.click();
        }
        resolve(glbBuffer);
      },
      (err) => reject(err),
      { binary: true }
    );
  });
}

/**
 * Mounts an interactive preview scene demonstrating:
 * 1. A parametric dumbbell row (7.5 kg, 22.5 kg, 40 kg, 60 kg)
 * 2. A bench station dynamically loaded for a 145 kg achievement
 * 3. An unlocked 13mm powerlifting belt on a pedestal
 */
export function initDemoScene(containerElement = document.body) {
  const container = containerElement || document.body;
  const width = container.clientWidth || window.innerWidth || 800;
  const height = container.clientHeight || window.innerHeight || 600;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x121316);

  const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 50);
  camera.position.set(2.4, 1.85, 2.9);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);
  } catch (err) {
    console.warn('WebGL Initialization failed:', err);
    const errBox = document.createElement('div');
    errBox.style.cssText = 'padding: 24px; color: #f59e0b; background: #18191d; border: 1px solid #f59e0b; border-radius: 12px; margin: 20px; font-family: monospace; font-size: 13px; text-align: center;';
    errBox.innerHTML = '<strong>⚠️ WebGL Hardware Acceleration Required</strong><br><br>Could not initialize WebGL context. Please enable hardware acceleration in your browser settings (e.g. chrome://settings/system) and reload.';
    container.appendChild(errBox);
    return { scene, camera, renderer: null, controls: null, registry: new ProceduralMaterialRegistry(), exportAssetToGLB, cleanup: () => { } };
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 0.65, 0);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.update();

  // Lighting Setup
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x222428, 1.4);
  scene.add(hemiLight);

  const dirLight = new THREE.DirectionalLight(0xffffff, 2.2);
  dirLight.position.set(3, 5, 4);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.width = 1024;
  dirLight.shadow.mapSize.height = 1024;
  scene.add(dirLight);

  const rimLight = new THREE.DirectionalLight(0x4488ff, 0.8);
  rimLight.position.set(-3, 3, -4);
  scene.add(rimLight);

  const grid = new THREE.GridHelper(6, 24, 0x3a3f47, 0x22252a);
  grid.position.y = -0.001;
  scene.add(grid);

  // Instantiate Registry
  const registry = new ProceduralMaterialRegistry();

  // 1. Generate Bench Station unlocked at 145 kg Bench Achievement
  const benchStation = createBenchStationWithLoad(145, registry);
  benchStation.position.set(-0.55, 0, 0);
  scene.add(benchStation);

  // 2. Generate Parametric Dumbbells across exact weight increments
  const increments = [7.5, 22.5, 40, 60];
  const dumbbellGroup = new THREE.Group();
  dumbbellGroup.name = 'DumbbellRow';
  increments.forEach((weight, idx) => {
    const db = createParametricDumbbell(weight, registry);
    db.position.set(0.95, 0, -0.6 + idx * 0.42);
    dumbbellGroup.add(db);
  });
  scene.add(dumbbellGroup);

  // 3. Generate Unlocked Deadlifting Belt on small pedestal
  const beltPedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.24, 0.05, 32),
    registry.materials.powderCoatBlack
  );
  beltPedestal.position.set(0.95, 0.025, 1.15);
  scene.add(beltPedestal);

  const belt = createParametricLiftingBelt(
    { waistHalfWidth: 0.17, waistHalfDepth: 0.125, thickness: 0.013 },
    registry
  );
  belt.position.set(0.95, 0.05, 1.15);
  scene.add(belt);

  // Animation Loop
  let animationFrameId = null;
  const animate = () => {
    animationFrameId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  };
  animate();

  // Resize Handler
  const handleResize = () => {
    if (!container) return;
    const w = container.clientWidth || window.innerWidth;
    const h = container.clientHeight || window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  };
  window.addEventListener('resize', handleResize);

  const cleanup = () => {
    if (animationFrameId) cancelAnimationFrame(animationFrameId);
    window.removeEventListener('resize', handleResize);
    controls.dispose();
    renderer.dispose();
    if (renderer.domElement && renderer.domElement.parentNode) {
      renderer.domElement.parentNode.removeChild(renderer.domElement);
    }
  };

  return {
    scene,
    camera,
    renderer,
    controls,
    registry,
    benchStation,
    dumbbellGroup,
    belt,
    exportAssetToGLB,
    cleanup,
  };
}

export * from './gym_room_extension.js';
export * from './gym_mobile_optimizer_and_avatar.js';
