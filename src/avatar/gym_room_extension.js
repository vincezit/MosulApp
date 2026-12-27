/**
 * gym_room_extension.js
 * Extends gym_asset_pipeline.js with:
 *  - Procedural architectural materials (Oak deck, EPDM rubber tiles, Mirror, LED)
 *  - createAdaptiveBarbell(targetWeightKg, registry)
 *  - createSquatRackWithBarbell(squatWeightKg, registry)
 *  - createDeadliftPlatformWithBarbell(deadliftWeightKg, registry)
 *  - createDumbbellRackWithDumbbells(unlockedWeightsKg, registry)
 *  - createAdjustableBench({ backrestAngleDeg, seatAngleDeg }, registry)
 *  - createGymRoomEnvironment(width, depth, height, registry)
 *  - initFullHomeGymScene(containerElement, achievements)
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { publicUrl } from '../utils/publicUrl.js';
import {
  ProceduralMaterialRegistry,
  createParametricDumbbell,
  createOlympicPlate,
  decomposeBarbellLoad,
  OLYMPIC_PLATE_SPECS,
  exportAssetToGLB
} from './gym_asset_pipeline.js';

// ============================================================================
// 6. EXTEND MATERIAL REGISTRY FOR ROOM & PLATFORM SURFACES
// ============================================================================

export function extendRegistryWithRoomMaterials(registry) {
  if (registry.materials.oakWood) return;

  // 1. Procedural Tongue-and-Groove Varnished Oak Texture (Deadlift Platform & Slats)
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wCtx = woodCanvas.getContext('2d');
  wCtx.fillStyle = '#b8864c';
  wCtx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankW = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    // Subtle per-plank tone variation
    const toneShift = (p % 2 === 0 ? 1 : -1) * 8;
    wCtx.fillStyle = `rgb(${184 + toneShift}, ${134 + toneShift}, ${76 + toneShift})`;
    wCtx.fillRect(p * plankW, 0, plankW, 512);

    // Wood grain fibers
    wCtx.strokeStyle = 'rgba(95, 58, 24, 0.18)';
    wCtx.lineWidth = 2;
    for (let g = 0; g < 18; g++) {
      const gx = p * plankW + ((g * 17) % plankW);
      wCtx.beginPath();
      wCtx.moveTo(gx, 0);
      wCtx.bezierCurveTo(gx + 4, 170, gx - 4, 340, gx, 512);
      wCtx.stroke();
    }

    // Plank seam line
    wCtx.strokeStyle = 'rgba(60, 35, 12, 0.55)';
    wCtx.lineWidth = 2;
    wCtx.beginPath();
    wCtx.moveTo(p * plankW, 0);
    wCtx.lineTo(p * plankW, 512);
    wCtx.stroke();
  }

  const woodTex = new THREE.CanvasTexture(woodCanvas);
  woodTex.wrapS = THREE.RepeatWrapping;
  woodTex.wrapT = THREE.RepeatWrapping;
  woodTex.repeat.set(2, 2);
  woodTex.needsUpdate = true;

  // 2. Procedural Scuffed & Chalk-Dusted Underground Rubber Floor Texture
  const tileCanvas = document.createElement('canvas');
  tileCanvas.width = 512;
  tileCanvas.height = 512;
  const tCtx = tileCanvas.getContext('2d');
  tCtx.fillStyle = '#131416';
  tCtx.fillRect(0, 0, 512, 512);

  let seed = 42;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };
  for (let i = 0; i < 5000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = rand();
    tCtx.fillStyle = r > 0.72 ? '#2b2d30' : r > 0.3 ? '#1e2022' : '#3a3834';
    tCtx.fillRect(x, y, 2, 2);
  }
  // Subtle magnesium chalk dust smudges & boot scuffs
  for (let c = 0; c < 14; c++) {
    const cx = rand() * 512;
    const cy = rand() * 512;
    const rad = 18 + rand() * 48;
    const grad = tCtx.createRadialGradient(cx, cy, 2, cx, cy, rad);
    grad.addColorStop(0, 'rgba(215, 212, 205, 0.09)');
    grad.addColorStop(1, 'rgba(215, 212, 205, 0.0)');
    tCtx.fillStyle = grad;
    tCtx.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
  }
  tCtx.strokeStyle = '#090a0b';
  tCtx.lineWidth = 6;
  tCtx.strokeRect(0, 0, 512, 512);

  const floorTex = new THREE.CanvasTexture(tileCanvas);
  floorTex.wrapS = THREE.RepeatWrapping;
  floorTex.wrapT = THREE.RepeatWrapping;
  floorTex.repeat.set(10, 9);
  floorTex.colorSpace = THREE.SRGBColorSpace;
  floorTex.needsUpdate = true;

  const matTileTex = floorTex.clone();
  matTileTex.repeat.set(2, 4);
  matTileTex.needsUpdate = true;

  // 3. Procedural Raw Poured Bunker Concrete Wall Texture (formwork seams + tie-rod holes + grime)
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 512;
  concCanvas.height = 512;
  const cCtx = concCanvas.getContext('2d');
  cCtx.fillStyle = '#343638';
  cCtx.fillRect(0, 0, 512, 512);

  // Faded oxide-red paint beneath the aggregate, seams and tie holes.
  cCtx.fillStyle = '#852922';
  cCtx.fillRect(0, 266, 512, 38);
  cCtx.fillStyle = '#b39b74';
  cCtx.fillRect(0, 309, 512, 3);

  // Mottled concrete aggregate noise
  for (let i = 0; i < 9000; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const shade = 38 + Math.floor(rand() * 34);
    cCtx.fillStyle = `rgba(${shade}, ${shade + 1}, ${shade - 1}, 0.35)`;
    cCtx.fillRect(x, y, 3 + rand() * 5, 3 + rand() * 5);
  }
  // Horizontal & vertical formwork seams
  cCtx.strokeStyle = 'rgba(18, 19, 20, 0.55)';
  cCtx.lineWidth = 3;
  [128, 256, 384].forEach((y) => {
    cCtx.beginPath(); cCtx.moveTo(0, y); cCtx.lineTo(512, y); cCtx.stroke();
  });
  [256].forEach((x) => {
    cCtx.beginPath(); cCtx.moveTo(x, 0); cCtx.lineTo(x, 512); cCtx.stroke();
  });
  // Tie-rod dimples
  cCtx.fillStyle = 'rgba(14, 15, 16, 0.72)';
  [64, 192, 320, 448].forEach((y) => {
    [64, 192, 320, 448].forEach((x) => {
      cCtx.beginPath(); cCtx.arc(x, y, 4.5, 0, Math.PI * 2); cCtx.fill();
    });
  });
  // Damp basement grime rising from the bottom
  const grimeGrad = cCtx.createLinearGradient(0, 320, 0, 512);
  grimeGrad.addColorStop(0, 'rgba(15, 14, 12, 0.0)');
  grimeGrad.addColorStop(1, 'rgba(15, 14, 12, 0.62)');
  cCtx.fillStyle = grimeGrad;
  cCtx.fillRect(0, 320, 512, 192);

  const concreteTex = new THREE.CanvasTexture(concCanvas);
  concreteTex.wrapS = THREE.RepeatWrapping;
  concreteTex.wrapT = THREE.RepeatWrapping;
  concreteTex.repeat.set(3, 1);
  concreteTex.colorSpace = THREE.SRGBColorSpace;
  concreteTex.needsUpdate = true;

  // 4. Procedural Weathered Underground Cellar Brick Wall Texture
  const brickCanvas = document.createElement('canvas');
  brickCanvas.width = 512;
  brickCanvas.height = 512;
  const bCtx = brickCanvas.getContext('2d');
  bCtx.fillStyle = '#1f1e1d'; // dark recessed mortar
  bCtx.fillRect(0, 0, 512, 512);
  const rows = 16;
  const cols = 8;
  const bh = 512 / rows;
  const bw = 512 / cols;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = -1; c <= cols; c++) {
      const bx = c * bw + offset;
      const by = r * bh;
      const v = Math.floor(rand() * 24);
      const red = 62 + v;
      const grn = 44 + Math.floor(v * 0.75);
      const blu = 39 + Math.floor(v * 0.65);
      bCtx.fillStyle = `rgb(${red}, ${grn}, ${blu})`;
      bCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      // Subtle soot/chalk wash on some bricks
      if (rand() > 0.72) {
        bCtx.fillStyle = 'rgba(20, 18, 16, 0.35)';
        bCtx.fillRect(bx + 2, by + 2, bw - 4, bh - 4);
      }
    }
  }
  const brickGrime = bCtx.createLinearGradient(0, 340, 0, 512);
  brickGrime.addColorStop(0, 'rgba(10, 10, 10, 0.0)');
  brickGrime.addColorStop(1, 'rgba(10, 10, 10, 0.65)');
  bCtx.fillStyle = brickGrime;
  bCtx.fillRect(0, 340, 512, 172);

  const brickTex = new THREE.CanvasTexture(brickCanvas);
  brickTex.wrapS = THREE.RepeatWrapping;
  brickTex.wrapT = THREE.RepeatWrapping;
  brickTex.repeat.set(3.2, 1.8);
  brickTex.colorSpace = THREE.SRGBColorSpace;
  brickTex.needsUpdate = true;

  // 5. Procedural Chalkboard PR Wall Texture (dynamically updatable via updateGymWallTrophies)
  const chalkboardTex = createPRChalkboardTexture({
    provenMaxes: { squatKg: 0, benchKg: 0, deadliftKg: 0, maxDumbbellKg: 0 },
    displayName: null,
  });

  Object.assign(registry.materials, {
    oakWood: new THREE.MeshStandardMaterial({
      name: 'VarnishedOak',
      map: woodTex,
      color: 0xb89c7a, // Slightly aged/darker oak for bunker vibe
      roughness: 0.48,
      metalness: 0.04,
    }),
    gymFloorTile: new THREE.MeshStandardMaterial({
      name: 'EPDMFloorTile',
      map: floorTex,
      bumpMap: registry.ironNoiseBump,
      bumpScale: 0.0022,
      roughness: 0.84,
      metalness: 0.04,
    }),
    crumbRubberMat: new THREE.MeshStandardMaterial({
      name: 'CrumbRubberMat',
      map: matTileTex,
      bumpMap: registry.ironNoiseBump,
      bumpScale: 0.0028,
      roughness: 0.88,
      metalness: 0.03,
    }),
    uhmwPlastic: new THREE.MeshStandardMaterial({
      name: 'UHMWWearLiner',
      color: 0x111214,
      roughness: 0.55,
      metalness: 0.0,
    }),
    wallMatte: new THREE.MeshStandardMaterial({
      name: 'BunkerConcreteWall',
      map: concreteTex,
      bumpMap: registry.ironNoiseBump,
      bumpScale: 0.004,
      roughness: 0.93,
      metalness: 0.03,
    }),
    bunkerBrick: new THREE.MeshStandardMaterial({
      name: 'BunkerCellarBrick',
      map: brickTex,
      bumpMap: registry.ironNoiseBump,
      bumpScale: 0.006,
      roughness: 0.94,
      metalness: 0.02,
    }),
    rustedSteel: new THREE.MeshStandardMaterial({
      name: 'RustedBunkerSteel',
      color: 0x3b2c24,
      bumpMap: registry.ironNoiseBump,
      bumpScale: 0.003,
      roughness: 0.78,
      metalness: 0.62,
    }),
    galvanizedSteel: new THREE.MeshStandardMaterial({
      name: 'GalvanizedDuct',
      color: 0x5c6268,
      bumpMap: registry.ironNoiseBump,
      bumpScale: 0.0015,
      roughness: 0.48,
      metalness: 0.78,
    }),
    chalkboardMat: new THREE.MeshStandardMaterial({
      name: 'BunkerChalkboard',
      map: chalkboardTex,
      roughness: 0.92,
      metalness: 0.02,
    }),
    chalkWhite: new THREE.MeshStandardMaterial({
      name: 'MagnesiumChalk',
      color: 0xe6e4dc,
      roughness: 0.98,
      metalness: 0.0,
    }),
    mirrorSurface: new THREE.MeshStandardMaterial({
      name: 'AgedGymMirror',
      color: 0xbcc6d0,
      metalness: 0.94,
      roughness: 0.09,
    }),
    ledEmissive: new THREE.MeshStandardMaterial({
      name: 'ShopFluorescent',
      color: 0xdceeff,
      emissive: 0xb8d8ff,
      emissiveIntensity: 2.2,
      roughness: 0.15,
    }),
    tungstenEmissive: new THREE.MeshStandardMaterial({
      name: 'BunkerTungstenBulb',
      color: 0xffe4b8,
      emissive: 0xffae52,
      emissiveIntensity: 3.4,
      roughness: 0.1,
    }),
  });
}

// ============================================================================
// 7. REUSABLE ADAPTIVE OLYMPIC BARBELL (WITH LOCK-JAW COLLARS)
// ============================================================================

/**
 * Generates an Olympic 20kg barbell dynamically loaded to `targetWeightKg`.
 * Stores `barbell.userData.maxRadius` for exact floor/platform resting elevation.
 */
export function createAdaptiveBarbell(targetWeightKg, registry) {
  const barbellGroup = new THREE.Group();
  barbellGroup.name = `AdaptiveBarbell_${targetWeightKg}kg`;

  const shaftLength = 1.31;
  const shaftRadius = 0.014;    // 28mm diameter
  const sleeveLength = 0.415;
  const sleeveRadius = 0.025;   // 50mm diameter
  const flangeWidth = 0.03;
  const flangeRadius = 0.038;

  // 1. Knurled Shaft
  const shaftGeo = new THREE.CylinderGeometry(shaftRadius, shaftRadius, shaftLength, 24);
  shaftGeo.rotateZ(Math.PI / 2);
  barbellGroup.add(new THREE.Mesh(shaftGeo, registry.materials.chromeHandle));

  // Smooth grip rings (IWF 910mm / IPF 810mm markings)
  const ringGeo = new THREE.CylinderGeometry(shaftRadius * 1.015, shaftRadius * 1.015, 0.006, 24);
  ringGeo.rotateZ(Math.PI / 2);
  [-0.455, -0.405, 0.405, 0.455].forEach((rx) => {
    const ring = new THREE.Mesh(ringGeo, registry.materials.machinedSteel);
    ring.position.x = rx;
    barbellGroup.add(ring);
  });

  // 2. Sleeves & Inner Flanges
  const flangeGeo = new THREE.CylinderGeometry(flangeRadius, flangeRadius, flangeWidth, 24);
  flangeGeo.rotateZ(Math.PI / 2);

  const sleeveGeo = new THREE.CylinderGeometry(sleeveRadius, sleeveRadius, sleeveLength, 24);
  sleeveGeo.rotateZ(Math.PI / 2);

  // Lock-jaw competition collar geometry
  const collarWidth = 0.048;
  const collarGeo = new THREE.CylinderGeometry(0.039, 0.039, collarWidth, 20);
  collarGeo.rotateZ(Math.PI / 2);
  const latchGeo = new THREE.BoxGeometry(collarWidth * 0.85, 0.022, 0.018);

  const plateStack = decomposeBarbellLoad(targetWeightKg, 20);
  let maxRadius = flangeRadius;

  [-1, 1].forEach((side) => {
    const flange = new THREE.Mesh(flangeGeo, registry.materials.machinedSteel);
    flange.position.x = side * (shaftLength / 2 + flangeWidth / 2);
    barbellGroup.add(flange);

    const sleeve = new THREE.Mesh(sleeveGeo, registry.materials.machinedSteel);
    sleeve.position.x = side * (shaftLength / 2 + flangeWidth + sleeveLength / 2);
    barbellGroup.add(sleeve);

    // Stack decomposed achievement plates
    let axialCursor = shaftLength / 2 + flangeWidth + 0.002;
    for (const spec of plateStack) {
      const plateMesh = createOlympicPlate(spec, registry);
      plateMesh.position.x = side * (axialCursor + spec.thickness / 2);
      barbellGroup.add(plateMesh);
      axialCursor += spec.thickness + 0.0015;
      if (spec.radius > maxRadius) maxRadius = spec.radius;
    }

    // Clamp lock-jaw collar flush against outermost plate
    const collarGroup = new THREE.Group();
    const collarBody = new THREE.Mesh(collarGeo, registry.materials.powderCoatRed);
    const collarLatch = new THREE.Mesh(latchGeo, registry.materials.uhmwPlastic || registry.materials.powderCoatBlack);
    collarLatch.position.y = 0.036;
    collarGroup.add(collarBody, collarLatch);

    collarGroup.position.x = side * (axialCursor + collarWidth / 2);
    barbellGroup.add(collarGroup);
  });

  barbellGroup.userData.maxRadius = maxRadius;
  return barbellGroup;
}

// ============================================================================
// 8. FULL POWER SQUAT CAGE WITH WESTSIDE SPACING & ADAPTIVE BARBELL
// ============================================================================

export function createSquatRackWithBarbell(squatWeightKg, registry) {
  extendRegistryWithRoomMaterials(registry);
  const rack = new THREE.Group();
  rack.name = `PowerSquatRack_${squatWeightKg}kg`;

  const tube = 0.075;           // 75x75mm 11-gauge steel uprights
  const innerWidth = 1.07;      // 1.22m outer width (standard Olympic fit)
  const halfX = (innerWidth + tube) / 2;
  const rackDepth = 1.15;
  const frontZ = rackDepth / 2;
  const backZ = -rackDepth / 2;
  const height = 2.28;

  const barbellY = 1.42;        // Racked squat height
  const safetyY = 0.78;         // Safety spotter height

  // 1. 4 Vertical Uprights + 2 Base Skids + 2 Top Side Rails
  const uprightGeo = new THREE.BoxGeometry(tube, height, tube);
  const sideRailGeo = new THREE.BoxGeometry(tube, tube, rackDepth + tube * 2.4);
  const crossMemberGeo = new THREE.BoxGeometry(innerWidth, tube, tube);

  [-1, 1].forEach((sx) => {
    const x = sx * halfX;

    // Front & Rear Uprights
    [frontZ, backZ].forEach((z) => {
      const up = new THREE.Mesh(uprightGeo, registry.materials.powderCoatRed);
      up.position.set(x, height / 2, z);
      up.castShadow = true;
      up.receiveShadow = true;
      rack.add(up);
    });

    // Bottom Skids & Top Depth Rails
    const bottomSkid = new THREE.Mesh(sideRailGeo, registry.materials.powderCoatBlack);
    bottomSkid.position.set(x, tube / 2, 0);
    rack.add(bottomSkid);

    const topRail = new THREE.Mesh(sideRailGeo, registry.materials.powderCoatBlack);
    topRail.position.set(x, height - tube / 2, 0);
    rack.add(topRail);

    // Pin-and-Pipe Safety Spotters spanning front-to-back upright
    const safetyBeam = new THREE.Mesh(
      new THREE.BoxGeometry(tube * 0.85, 0.05, rackDepth - tube),
      registry.materials.machinedSteel
    );
    safetyBeam.position.set(x, safetyY, 0);
    rack.add(safetyBeam);

    const safetyWearPad = new THREE.Mesh(
      new THREE.BoxGeometry(tube * 0.9, 0.012, rackDepth - tube - 0.02),
      registry.materials.uhmwPlastic
    );
    safetyWearPad.position.set(x, safetyY + 0.031, 0);
    rack.add(safetyWearPad);

    // Sandwich J-Cups on Front Uprights (facing +Z for walkout or inside cage)
    const jCupGroup = new THREE.Group();
    const bracket = new THREE.Mesh(
      new THREE.BoxGeometry(tube + 0.014, 0.14, tube + 0.014),
      registry.materials.powderCoatRed
    );
    const hookArm = new THREE.Mesh(
      new THREE.BoxGeometry(tube * 0.9, 0.035, 0.095),
      registry.materials.powderCoatRed
    );
    hookArm.position.set(0, -0.04, 0.065);
    const hookLip = new THREE.Mesh(
      new THREE.BoxGeometry(tube * 0.9, 0.065, 0.022),
      registry.materials.uhmwPlastic
    );
    hookLip.position.set(0, -0.015, 0.105);

    jCupGroup.add(bracket, hookArm, hookLip);
    jCupGroup.position.set(x, barbellY - 0.01, frontZ);
    rack.add(jCupGroup);

    // Rear Weight Storage Horns (with stored 20kg & 10kg plates)
    [0.42, 0.95].forEach((hornY, idx) => {
      const hornLen = 0.26;
      const hornGeo = new THREE.CylinderGeometry(0.024, 0.024, hornLen, 16);
      hornGeo.rotateZ(Math.PI / 2);
      const horn = new THREE.Mesh(hornGeo, registry.materials.machinedSteel);
      horn.position.set(x + sx * (tube / 2 + hornLen / 2), hornY, backZ);
      rack.add(horn);

      const storedSpec = idx === 0 ? OLYMPIC_PLATE_SPECS[1] : OLYMPIC_PLATE_SPECS[3];
      for (let p = 0; p < 2; p++) {
        const stPlate = createOlympicPlate(storedSpec, registry);
        stPlate.position.set(
          x + sx * (tube / 2 + 0.03 + p * (storedSpec.thickness + 0.004)),
          hornY,
          backZ
        );
        rack.add(stPlate);
      }
    });
  });

  // 2. Rear Base Crossmember, Upper Logo Crossmember & Knurled Pull-up Bar
  const rearBase = new THREE.Mesh(crossMemberGeo, registry.materials.powderCoatBlack);
  rearBase.position.set(0, tube / 2, backZ);
  rack.add(rearBase);

  const rearTop = new THREE.Mesh(
    new THREE.BoxGeometry(innerWidth, tube * 1.6, tube),
    registry.materials.powderCoatRed
  );
  rearTop.position.set(0, height - tube * 0.8, backZ);
  rack.add(rearTop);

  const pullupBarGeo = new THREE.CylinderGeometry(0.016, 0.016, innerWidth, 24);
  pullupBarGeo.rotateZ(Math.PI / 2);
  const pullupBar = new THREE.Mesh(pullupBarGeo, registry.materials.chromeHandle);
  pullupBar.position.set(0, height - tube * 0.7, frontZ);
  rack.add(pullupBar);

  // 3. Instanced Westside Hole Array across all 4 Uprights (1 Draw Call)
  const holeYCoords = [];
  for (let y = 0.25; y <= 2.05; y += (y >= 0.55 && y <= 1.45 ? 0.025 : 0.05)) {
    holeYCoords.push(y);
  }
  const holeGeo = new THREE.CylinderGeometry(0.008, 0.008, tube + 0.004, 10);
  holeGeo.rotateX(Math.PI / 2);
  const totalHoles = holeYCoords.length * 4;
  const instancedHoles = new THREE.InstancedMesh(
    holeGeo,
    registry.materials.uhmwPlastic,
    totalHoles
  );

  const dummy = new THREE.Object3D();
  let instanceIdx = 0;
  [-halfX, halfX].forEach((ux) => {
    [frontZ, backZ].forEach((uz) => {
      for (const hy of holeYCoords) {
        dummy.position.set(ux, hy, uz);
        dummy.updateMatrix();
        instancedHoles.setMatrixAt(instanceIdx++, dummy.matrix);
      }
    });
  });
  instancedHoles.instanceMatrix.needsUpdate = true;
  rack.add(instancedHoles);

  // 4. Adaptive Barbell Racked on Front J-Cups
  const barbell = createAdaptiveBarbell(squatWeightKg, registry);
  barbell.position.set(0, barbellY, frontZ + 0.072);
  rack.add(barbell);

  return rack;
}

// ============================================================================
// 9. OLYMPIC DEADLIFTING PLATFORM WITH ADAPTIVE BARBELL
// ============================================================================

export function createDeadliftPlatformWithBarbell(deadliftWeightKg, registry) {
  extendRegistryWithRoomMaterials(registry);
  const platform = new THREE.Group();
  platform.name = `DeadliftPlatform_${deadliftWeightKg}kg`;

  const totalWidth = 2.44;    // 8 ft standard width
  const totalDepth = 1.83;    // 6 ft standard depth
  const thickness = 0.05;     // 50mm shock-absorbing frame thickness
  const frameTube = 0.05;
  const oakWidth = 1.06;      // Central hardwood strip width
  const rubberWidth = (totalWidth - oakWidth - frameTube * 2) / 2;

  // 1. Center Varnished Oak Deck
  const oakGeo = new THREE.BoxGeometry(oakWidth, thickness, totalDepth - frameTube * 2);
  const oakMesh = new THREE.Mesh(oakGeo, registry.materials.oakWood);
  oakMesh.position.y = thickness / 2;
  oakMesh.receiveShadow = true;
  platform.add(oakMesh);

  // 2. Left & Right Crumb Rubber Drop Zones
  const rubberGeo = new THREE.BoxGeometry(rubberWidth, thickness, totalDepth - frameTube * 2);
  [-1, 1].forEach((side) => {
    const rMesh = new THREE.Mesh(rubberGeo, registry.materials.crumbRubberMat);
    rMesh.position.set(side * (oakWidth / 2 + rubberWidth / 2), thickness / 2, 0);
    rMesh.receiveShadow = true;
    platform.add(rMesh);
  });

  // 3. Mitered Steel Perimeter Tube Frame & Corner Gussets
  const frontBackFrameGeo = new THREE.BoxGeometry(totalWidth, thickness + 0.002, frameTube);
  [-1, 1].forEach((sz) => {
    const fb = new THREE.Mesh(frontBackFrameGeo, registry.materials.powderCoatBlack);
    fb.position.set(0, thickness / 2, sz * (totalDepth / 2 - frameTube / 2));
    platform.add(fb);
  });

  const sideFrameGeo = new THREE.BoxGeometry(frameTube, thickness + 0.002, totalDepth - frameTube * 2);
  [-1, 1].forEach((sx) => {
    const sf = new THREE.Mesh(sideFrameGeo, registry.materials.powderCoatBlack);
    sf.position.set(sx * (totalWidth / 2 - frameTube / 2), thickness / 2, 0);
    platform.add(sf);

    // Brushed Steel Corner Gussets
    [-1, 1].forEach((sz) => {
      const gusset = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.004, 0.16),
        registry.materials.machinedSteel
      );
      gusset.position.set(
        sx * (totalWidth / 2 - 0.08),
        thickness + 0.003,
        sz * (totalDepth / 2 - 0.08)
      );
      platform.add(gusset);
    });
  });

  // 4. Adaptive Barbell resting directly on the platform at exact plate radius height
  const barbell = createAdaptiveBarbell(deadliftWeightKg, registry);
  const restingRadius = barbell.userData.maxRadius || 0.225;
  barbell.position.set(0, thickness + restingRadius, 0.12);
  platform.add(barbell);

  return platform;
}

// ============================================================================
// 10. COMMERCIAL 2-TIER DUMBBELL RACK & ARTICULATED ADJUSTABLE BENCH
// ============================================================================

/**
 * Generates an articulated FID Adjustable Bench parameterized by backrest & seat angles
 */
export function createAdjustableBench(
  { backrestAngleDeg = 35, seatAngleDeg = 12 } = {},
  registry
) {
  extendRegistryWithRoomMaterials(registry);
  const bench = new THREE.Group();
  bench.name = `AdjustableBench_${backrestAngleDeg}deg`;

  const tube = 0.065;
  const baseHeight = 0.16;
  const hingeY = 0.41;
  const hingeZ = -0.05;

  // 1. Main Base Frame, Rear Stabilizer, & Front Foot Post
  const mainSpine = new THREE.Mesh(
    new THREE.BoxGeometry(tube, tube, 1.18),
    registry.materials.powderCoatBlack
  );
  mainSpine.position.set(0, baseHeight, 0.04);
  bench.add(mainSpine);

  const rearStabilizer = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, tube, tube),
    registry.materials.powderCoatBlack
  );
  rearStabilizer.position.set(0, tube / 2, -0.52);
  bench.add(rearStabilizer);

  const rearPillar = new THREE.Mesh(
    new THREE.BoxGeometry(tube, baseHeight, tube),
    registry.materials.powderCoatBlack
  );
  rearPillar.position.set(0, baseHeight / 2, -0.52);
  bench.add(rearPillar);

  const frontPost = new THREE.Mesh(
    new THREE.BoxGeometry(tube, hingeY - 0.04, tube),
    registry.materials.powderCoatBlack
  );
  frontPost.position.set(0, (hingeY - 0.04) / 2, 0.46);
  bench.add(frontPost);

  const frontFoot = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.025, 0.12),
    registry.materials.powderCoatBlack
  );
  frontFoot.position.set(0, 0.0125, 0.48);
  bench.add(frontFoot);

  const centerPillar = new THREE.Mesh(
    new THREE.BoxGeometry(tube * 1.2, hingeY - baseHeight, tube * 1.4),
    registry.materials.powderCoatBlack
  );
  centerPillar.position.set(0, (hingeY + baseHeight) / 2, hingeZ);
  bench.add(centerPillar);

  // Laser-cut adjustment ladder rails on top of mainSpine
  [-0.045, 0.045].forEach((lx) => {
    const ladderRail = new THREE.Mesh(
      new THREE.BoxGeometry(0.008, 0.045, 0.46),
      registry.materials.machinedSteel
    );
    ladderRail.position.set(lx, baseHeight + tube / 2 + 0.02, -0.28);
    bench.add(ladderRail);
  });

  // Helper to build beveled upholstery pads
  const makePadMesh = (halfWidth, length) => {
    const shape = new THREE.Shape();
    shape.moveTo(-halfWidth, -length / 2);
    shape.lineTo(halfWidth, -length / 2);
    shape.lineTo(halfWidth, length / 2);
    shape.lineTo(-halfWidth, length / 2);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth: 0.052,
      bevelEnabled: true,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 4,
    });
    geo.rotateX(Math.PI / 2);
    return new THREE.Mesh(geo, registry.materials.upholsteryPad);
  };

  // 2. Articulated Seat Pad (pivots upward toward +Z)
  const seatPivot = new THREE.Group();
  seatPivot.position.set(0, hingeY, hingeZ);
  const seatLen = 0.36;
  const seatPad = makePadMesh(0.145, seatLen);
  seatPad.position.set(0, 0.04, seatLen / 2 + 0.025);
  const seatSubframe = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.035, seatLen * 0.85),
    registry.materials.powderCoatBlack
  );
  seatSubframe.position.set(0, -0.01, seatLen / 2 + 0.02);
  seatPivot.add(seatPad, seatSubframe);
  seatPivot.rotation.x = -THREE.MathUtils.degToRad(seatAngleDeg);
  bench.add(seatPivot);

  // 3. Articulated Backrest Pad (pivots upward toward -Z)
  const backPivot = new THREE.Group();
  backPivot.position.set(0, hingeY, hingeZ);
  const backLen = 0.86;
  const backPad = makePadMesh(0.148, backLen);
  backPad.position.set(0, 0.04, -(backLen / 2 + 0.025));
  const backSubframe = new THREE.Mesh(
    new THREE.BoxGeometry(0.055, 0.04, backLen * 0.9),
    registry.materials.powderCoatBlack
  );
  backSubframe.position.set(0, -0.01, -(backLen / 2 + 0.02));
  backPivot.add(backPad, backSubframe);

  const theta = THREE.MathUtils.degToRad(backrestAngleDeg);
  backPivot.rotation.x = theta;
  bench.add(backPivot);

  // 4. Trigonometric Support Strut linking backrest subframe to adjustment ladder
  if (backrestAngleDeg > 3) {
    const attachDistAlongBack = 0.46;
    const topPinY = hingeY + attachDistAlongBack * Math.sin(theta);
    const topPinZ = hingeZ - attachDistAlongBack * Math.cos(theta);

    const botPinY = baseHeight + tube / 2 + 0.02;
    const botPinZ = THREE.MathUtils.clamp(topPinZ - 0.12, -0.48, -0.10);

    const dy = topPinY - botPinY;
    const dz = topPinZ - botPinZ;
    const strutLen = Math.hypot(dy, dz);

    const strutGeo = new THREE.BoxGeometry(0.06, strutLen, 0.035);
    const strut = new THREE.Mesh(strutGeo, registry.materials.powderCoatRed);
    strut.position.set(0, (topPinY + botPinY) / 2, (topPinZ + botPinZ) / 2);
    strut.rotation.x = Math.atan2(dz, dy);
    bench.add(strut);
  }

  return bench;
}

/**
 * Computes a 10-slot dumbbell rack progression (5 pairs upper tier + 5 pairs lower tier)
 * reflecting the lifter's exact `maxDumbbellKg`, capped visually at 80 kg so geometry stays clean.
 * Higher slots above `effectiveMaxKg` are returned as `null` so they render visibly empty.
 */
export function computeDumbbellRackSlots(maxDumbbellKg = 0) {
  const raw = Number(maxDumbbellKg) || 0;
  const effectiveMaxKg = Math.min(80, Math.max(10, Math.round(raw / 2.5) * 2.5));

  let baseProgression;
  if (effectiveMaxKg <= 40) {
    baseProgression = [5, 7.5, 10, 12.5, 15, 20, 25, 30, 35, 40];
  } else if (effectiveMaxKg <= 60) {
    baseProgression = [10, 15, 20, 25, 30, 35, 40, 45, 50, 60];
  } else {
    baseProgression = [10, 15, 20, 25, 30, 35, 40, 50, 65, 80];
  }

  // Build 10 slots; slots above effectiveMaxKg remain null (visibly empty)
  const slots = baseProgression.map((w) => (w <= effectiveMaxKg ? w : null));

  // If effectiveMaxKg falls between two standard slot weights, snap the next empty slot
  // (or highest populated slot) so the player's exact proven max is visibly on the rack
  let lastPopulatedIdx = -1;
  for (let i = 0; i < slots.length; i++) {
    if (slots[i] !== null) lastPopulatedIdx = i;
  }
  if (lastPopulatedIdx >= 0 && slots[lastPopulatedIdx] < effectiveMaxKg) {
    const targetIdx = lastPopulatedIdx + 1 < slots.length ? lastPopulatedIdx + 1 : lastPopulatedIdx;
    slots[targetIdx] = effectiveMaxKg;
  }

  return {
    slots,
    unlockedWeightsKg: slots.filter((w) => w !== null),
    effectiveMaxKg,
  };
}

/**
 * Generates a 2-tier commercial dumbbell rack populated with matched pairs of
 * parametric dumbbells from `unlockedWeightsKg` (up to 10 pairs / 20 dumbbells).
 * Null entries in `unlockedWeightsKg` render as visibly empty saddle slots.
 */
export function createDumbbellRackWithDumbbells(
  unlockedWeightsKg = [5, 7.5, 10, 12.5, 15, 20, 25, 30, 35, 40],
  registry,
  { totalSlots = null } = {}
) {
  extendRegistryWithRoomMaterials(registry);
  const rackGroup = new THREE.Group();
  rackGroup.name = 'CommercialDumbbellRack';

  const slotCount = Math.max(totalSlots || unlockedWeightsKg.length || 10, unlockedWeightsKg.length);
  const paddedSlots = Array.from({ length: slotCount }, (_, i) =>
    i < unlockedWeightsKg.length ? unlockedWeightsKg[i] : null
  );

  const colsPerTier = Math.ceil(slotCount / 2);
  const pairSlotWidth = 0.46; // 460mm per dumbbell pair
  const rackWidth = Math.max(1.8, colsPerTier * pairSlotWidth + 0.22);
  const rackDepth = 0.58;

  // 1. Angled A-Frame Structural Support Legs (Left, Center, Right)
  const legXPositions = [-rackWidth / 2 + 0.05, 0, rackWidth / 2 - 0.05];
  legXPositions.forEach((lx) => {
    const baseFoot = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.05, rackDepth),
      registry.materials.powderCoatBlack
    );
    baseFoot.position.set(lx, 0.025, 0);
    rackGroup.add(baseFoot);

    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.07, 0.80, 0.09),
      registry.materials.powderCoatBlack
    );
    pillar.position.set(lx, 0.40, -0.06);
    pillar.rotation.x = 0.12;
    rackGroup.add(pillar);
  });

  // 2. Upper & Lower Angled Saddle Trays + Populated Parametric Dumbbell Pairs
  const tiers = [
    { y: 0.76, z: -0.08, tiltRad: 0.20, weights: paddedSlots.slice(0, colsPerTier) },
    { y: 0.38, z: 0.08,  tiltRad: 0.20, weights: paddedSlots.slice(colsPerTier) },
  ];

  tiers.forEach((tier) => {
    const tierContainer = new THREE.Group();
    tierContainer.position.set(0, tier.y, tier.z);
    tierContainer.rotation.x = tier.tiltRad;

    // Steel Shelf & Front Retention Lip
    const trayBed = new THREE.Mesh(
      new THREE.BoxGeometry(rackWidth, 0.025, 0.34),
      registry.materials.powderCoatBlack
    );
    const rubberLiner = new THREE.Mesh(
      new THREE.BoxGeometry(rackWidth - 0.02, 0.008, 0.32),
      registry.materials.uhmwPlastic
    );
    rubberLiner.position.y = 0.0165;

    const frontLip = new THREE.Mesh(
      new THREE.BoxGeometry(rackWidth, 0.042, 0.018),
      registry.materials.powderCoatBlack
    );
    frontLip.position.set(0, 0.022, 0.165);

    tierContainer.add(trayBed, rubberLiner, frontLip);

    // Populate matched pairs of adaptive dumbbells on the tier (leaving null slots visibly empty)
    const startX = -((colsPerTier - 1) * pairSlotWidth) / 2;
    tier.weights.forEach((wKg, colIdx) => {
      const slotCenterX = startX + colIdx * pairSlotWidth;

      // Subtle rubber saddle dividers so empty slots read clearly as unoccupied bays
      const divider = new THREE.Mesh(
        new THREE.BoxGeometry(0.014, 0.014, 0.28),
        registry.materials.powderCoatBlack
      );
      divider.position.set(slotCenterX, 0.024, 0.0);
      tierContainer.add(divider);

      if (wKg === null || wKg === undefined || Number(wKg) <= 0) {
        return;
      }

      const pair = createParametricDumbbell(wKg, registry);
      [pair, pair.clone()].forEach((db, i) => {
        const pairOffset = i ? 0.105 : -0.105;
        // Rotate 90 deg around Y so the stamped weight cap faces outward (+Z)
        db.rotation.y = Math.PI / 2;
        // `createParametricDumbbell` already offsets db.position.y = headRadius
        db.position.x = slotCenterX + pairOffset;
        db.position.y += 0.020; // Rest directly on top of rubber liner
        db.position.z = 0.01;
        tierContainer.add(db);
      });
    });

    rackGroup.add(tierContainer);
  });

  return rackGroup;
}

/**
 * Dynamically updates the dumbbell rack inside `targetGroup` (either the DumbbellRackAnchor
 * or a parent room/scene group containing it) to display dumbbell pairs up to `maxDumbbellKg`,
 * leaving higher slots visibly empty.
 */
export function updateDumbbellRackMax(targetGroup, registry, maxDumbbellKg = 0) {
  if (!targetGroup || !registry) return null;
  extendRegistryWithRoomMaterials(registry);

  // Support passing either the DumbbellRackAnchor directly or a parent group containing it
  const anchor =
    targetGroup.name === 'DumbbellRackAnchor'
      ? targetGroup
      : targetGroup.getObjectByName('DumbbellRackAnchor') || targetGroup;

  // Dispose geometries of any existing CommercialDumbbellRack before replacing
  const existing = anchor.getObjectByName('CommercialDumbbellRack');
  if (existing) {
    existing.traverse((child) => {
      if (child.isInstancedMesh) child.dispose();
      if (child.isMesh && child.geometry) {
        child.geometry.dispose();
      }
    });
    existing.parent?.remove(existing);
  } else if (anchor.name === 'DumbbellRackAnchor') {
    while (anchor.children.length > 0) {
      const child = anchor.children[0];
      child.traverse((c) => {
        if (c.isMesh && c.geometry) c.geometry.dispose();
      });
      anchor.remove(child);
    }
  }

  const { slots, effectiveMaxKg } = computeDumbbellRackSlots(maxDumbbellKg);
  const rack = createDumbbellRackWithDumbbells(slots, registry, { totalSlots: 10 });
  rack.userData.maxDumbbellKg = effectiveMaxKg;
  anchor.add(rack);
  return rack;
}

// ============================================================================
// 10B. DYNAMIC WALL TROPHY TEXTURE GENERATORS (RANK POSTER, MEDAL, PR BOARD)
// ============================================================================

function formatProvenKg(value) {
  const n = Number(value) || 0;
  if (n <= 0) return '—';
  return `${Number.isInteger(n) ? n : Number(n.toFixed(1))} KG`;
}

function createPRChalkboardTexture({ provenMaxes = {}, displayName = null } = {}) {
  const boardCanvas = document.createElement('canvas');
  boardCanvas.width = 512;
  boardCanvas.height = 384;
  const ctx = boardCanvas.getContext('2d');

  ctx.fillStyle = '#171a18';
  ctx.fillRect(0, 0, 512, 384);

  // Subtle deterministic chalk dust haze
  let s = 1337;
  const r = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  for (let i = 0; i < 12; i++) {
    const gx = 40 + r() * 432;
    const gy = 40 + r() * 300;
    const gr = ctx.createRadialGradient(gx, gy, 4, gx, gy, 72);
    gr.addColorStop(0, 'rgba(235, 235, 230, 0.065)');
    gr.addColorStop(1, 'rgba(235, 235, 230, 0)');
    ctx.fillStyle = gr;
    ctx.fillRect(gx - 72, gy - 72, 144, 144);
  }

  const cleanName = displayName ? String(displayName).trim().toUpperCase().slice(0, 14) : '';
  const titleText = cleanName ? `${cleanName} • PRs` : 'PROVEN PR BOARD';

  ctx.fillStyle = 'rgba(242, 240, 230, 0.92)';
  ctx.font = 'bold 30px monospace';
  ctx.fillText(titleText, 34, 54);

  ctx.strokeStyle = 'rgba(242, 240, 230, 0.45)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(34, 70);
  ctx.lineTo(478, 70);
  ctx.stroke();

  const rows = [
    ['SQUAT', formatProvenKg(provenMaxes?.squatKg)],
    ['BENCH', formatProvenKg(provenMaxes?.benchKg)],
    ['DEADLIFT', formatProvenKg(provenMaxes?.deadliftKg)],
    ['MAX DB', formatProvenKg(provenMaxes?.maxDumbbellKg)],
  ];

  ctx.font = 'bold 26px monospace';
  rows.forEach(([label, val], idx) => {
    const y = 122 + idx * 52;
    ctx.fillStyle = 'rgba(220, 224, 218, 0.84)';
    ctx.textAlign = 'left';
    ctx.fillText(label, 38, y);

    ctx.fillStyle = val === '—' ? 'rgba(160, 165, 160, 0.55)' : 'rgba(248, 214, 122, 0.96)';
    ctx.textAlign = 'right';
    ctx.fillText(val, 474, y);
  });

  ctx.textAlign = 'left';
  ctx.strokeStyle = 'rgba(242, 240, 230, 0.22)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(34, 312);
  ctx.lineTo(478, 312);
  ctx.stroke();

  ctx.fillStyle = 'rgba(215, 220, 214, 0.68)';
  ctx.font = 'bold 18px monospace';
  ctx.fillText('VERIFIED PROVEN LIFTS', 38, 348);

  const tex = new THREE.CanvasTexture(boardCanvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isDynamicTrophyTex: true };
  tex.needsUpdate = true;
  return tex;
}

function createRankFallbackTexture(rank = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 640;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 640);
  grad.addColorStop(0, '#161b26');
  grad.addColorStop(0.5, '#0f131c');
  grad.addColorStop(1, '#1b1622');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 640);

  // Subtle decorative border
  ctx.strokeStyle = 'rgba(245, 198, 92, 0.55)';
  ctx.lineWidth = 6;
  ctx.strokeRect(22, 22, 468, 596);

  ctx.strokeStyle = 'rgba(245, 198, 92, 0.2)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 440, 568);

  // Emblem shield
  ctx.save();
  ctx.translate(256, 265);
  ctx.beginPath();
  ctx.moveTo(0, -120);
  ctx.lineTo(100, -70);
  ctx.lineTo(86, 55);
  ctx.lineTo(0, 122);
  ctx.lineTo(-86, 55);
  ctx.lineTo(-100, -70);
  ctx.closePath();
  const shieldGrad = ctx.createLinearGradient(-90, -110, 90, 110);
  shieldGrad.addColorStop(0, '#f5c65c');
  shieldGrad.addColorStop(0.5, '#b67d24');
  shieldGrad.addColorStop(1, '#6b4412');
  ctx.fillStyle = shieldGrad;
  ctx.fill();
  ctx.lineWidth = 6;
  ctx.strokeStyle = '#fde7a7';
  ctx.stroke();

  ctx.fillStyle = '#0f1218';
  ctx.font = 'bold 64px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const badgeNum = rank?.id !== undefined && rank?.id !== null ? `#${rank.id}` : '★';
  ctx.fillText(badgeNum, 0, 4);
  ctx.restore();

  ctx.fillStyle = 'rgba(245, 198, 92, 0.85)';
  ctx.font = 'bold 22px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('PLAYER RANK', 256, 445);

  const rankName = (rank?.name || 'IRON LIFTER').toUpperCase();
  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 34px sans-serif';
  ctx.fillText(rankName.slice(0, 20), 256, 500);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isDynamicTrophyTex: true };
  tex.needsUpdate = true;
  return tex;
}

function createRankPlaqueTexture(rank = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d');

  const grad = ctx.createLinearGradient(0, 0, 512, 112);
  grad.addColorStop(0, '#2a241a');
  grad.addColorStop(0.5, '#1b1814');
  grad.addColorStop(1, '#2a241a');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 512, 112);

  ctx.strokeStyle = '#c89e4b';
  ctx.lineWidth = 5;
  ctx.strokeRect(6, 6, 500, 100);

  const label = (rank?.name || 'UNRANKED').toUpperCase();
  ctx.fillStyle = '#f3d489';
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label.slice(0, 22), 256, 44);

  ctx.fillStyle = 'rgba(226, 214, 185, 0.72)';
  ctx.font = 'bold 18px monospace';
  const sub = rank?.id !== undefined && rank?.id !== null ? `RANK TIER ${rank.id}` : 'RANK EMBLEM';
  ctx.fillText(sub, 256, 82);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isDynamicTrophyTex: true };
  tex.needsUpdate = true;
  return tex;
}

function createLeagueMedalFaceTexture(league = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');

  const baseHex = league?.colorHex || '#eab308';
  const baseCol = new THREE.Color(baseHex);
  const lightCol = baseCol.clone().lerp(new THREE.Color(0xffffff), 0.35);
  const darkCol = baseCol.clone().multiplyScalar(0.38);

  const cx = 256;
  const cy = 256;

  // Radial brushed metallic medallion face
  const grad = ctx.createRadialGradient(cx - 55, cy - 55, 20, cx, cy, 252);
  grad.addColorStop(0, `#${lightCol.getHexString()}`);
  grad.addColorStop(0.55, `#${baseCol.getHexString()}`);
  grad.addColorStop(1, `#${darkCol.getHexString()}`);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 252, 0, Math.PI * 2);
  ctx.fill();

  // Concentric engraved rings
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle laurel notch ticks around inner ring
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 4;
  for (let i = 0; i < 36; i++) {
    const angle = (i / 36) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(angle) * 210, Math.sin(angle) * 210);
    ctx.lineTo(Math.cos(angle) * 220, Math.sin(angle) * 220);
    ctx.stroke();
  }
  ctx.restore();

  // Standing number (e.g. #1)
  const standingNum = Number(league?.standing);
  const standingStr = standingNum > 0 ? `#${standingNum}` : '—';
  const tierName = (league?.tierName || 'LEAGUE').toUpperCase().slice(0, 12);

  // Embossed shadow + crisp highlight text
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  ctx.font = '900 124px sans-serif';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillText(standingStr, cx + 3, cy - 22 + 4);
  ctx.fillStyle = '#14110c';
  ctx.fillText(standingStr, cx, cy - 22);

  ctx.font = 'bold 42px monospace';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.4)';
  ctx.fillText(tierName, cx + 2, cy + 78 + 2);
  ctx.fillStyle = '#1b160e';
  ctx.fillText(tierName, cx, cy + 78);

  ctx.font = 'bold 20px monospace';
  ctx.fillStyle = 'rgba(20, 16, 10, 0.72)';
  ctx.fillText('LEAGUE STANDING', cx, cy + 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData = { isDynamicTrophyTex: true };
  tex.needsUpdate = true;
  return tex;
}

// ============================================================================
// 11. ARCHITECTURAL GYM ROOM ENVIRONMENT
// ============================================================================

export function createGymRoomEnvironment(
  width = 8.4,
  depth = 6.6,
  height = 3.2,
  registry,
  onTextureReady
) {
  extendRegistryWithRoomMaterials(registry);
  const room = new THREE.Group();
  room.name = 'GymRoomEnvironment';

  const wallThickness = 0.18;
  const texLoader = new THREE.TextureLoader();

  // 1. Scuffed Chalk-Dusted Heavy Bunker Rubber Floor
  const floorGeo = new THREE.PlaneGeometry(width, depth);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(floorGeo, registry.materials.gymFloorTile);
  floorMesh.receiveShadow = true;
  room.add(floorMesh);

  // 2. Back Concrete Wall (-Z) and Left Weathered Cellar Brick Wall (-X)
  const backWall = new THREE.Mesh(
    new THREE.BoxGeometry(width + wallThickness, height, wallThickness),
    registry.materials.wallMatte
  );
  backWall.position.set(0, height / 2, -depth / 2 - wallThickness / 2);
  backWall.receiveShadow = true;
  room.add(backWall);

  // The three screen prints share a single 512px sheet and one draw.
  const legends = texLoader.load(publicUrl('gym/legends.webp'), onTextureReady);
  legends.colorSpace = THREE.SRGBColorSpace;
  const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.24, 1.20),
    new THREE.MeshStandardMaterial({ map: legends, roughness: 1,
      emissiveMap: legends, emissive: 0x888078 }));
  banner.position.set(-0.49, 1.69, -depth / 2 + 0.012);
  room.add(banner);
  const strip = new THREE.Mesh(new THREE.BoxGeometry(1.18, .032, .055),
    registry.materials.tungstenEmissive);
  strip.position.set(-.49, 2.34, -depth / 2 + .05);
  room.add(strip);


  const leftWall = new THREE.Mesh(
    new THREE.BoxGeometry(wallThickness, height, depth + wallThickness),
    registry.materials.bunkerBrick || registry.materials.wallMatte
  );
  leftWall.position.set(-width / 2 - wallThickness / 2, height / 2, 0);
  leftWall.receiveShadow = true;
  room.add(leftWall);

  // Heavy Concrete Base Curb & Corner Pilaster Column (true underground bunker feel)
  const backBaseboard = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.14, 0.04),
    registry.materials.rustedSteel || registry.materials.powderCoatBlack
  );
  backBaseboard.position.set(0, 0.07, -depth / 2 + 0.02);
  room.add(backBaseboard);

  const leftBaseboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.04, 0.14, depth),
    registry.materials.rustedSteel || registry.materials.powderCoatBlack
  );
  leftBaseboard.position.set(-width / 2 + 0.02, 0.07, 0);
  room.add(leftBaseboard);

  const cornerColumn = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, height, 0.28),
    registry.materials.wallMatte
  );
  cornerColumn.position.set(-width / 2 + 0.12, height / 2, -depth / 2 + 0.12);
  cornerColumn.castShadow = true;
  cornerColumn.receiveShadow = true;
  room.add(cornerColumn);

  // Low poured-concrete ceiling slab (single-sided facing down so top-down orbit stays cutaway,
  // while eye-level camera feels the low, heavy underground bunker ceiling!)
  const ceilingGeo = new THREE.PlaneGeometry(width, depth);
  ceilingGeo.rotateX(Math.PI / 2);
  const ceilingMesh = new THREE.Mesh(
    ceilingGeo,
    new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.95, metalness: 0.02, side: THREE.FrontSide })
  );
  ceilingMesh.position.set(0, height, 0);
  room.add(ceilingMesh);

  // 3. Exposed Rusted Steel Ceiling I-Beams & Overhead Pipes (low tight bunker ceiling!)
  const beamMat = registry.materials.rustedSteel || registry.materials.powderCoatBlack;
  [-depth * 0.34, 0, depth * 0.34].forEach((bz) => {
    const web = new THREE.Mesh(new THREE.BoxGeometry(width, 0.16, 0.03), beamMat);
    web.position.set(0, height - 0.10, bz);
    web.castShadow = true;
    room.add(web);
    const flangeBot = new THREE.Mesh(new THREE.BoxGeometry(width, 0.025, 0.14), beamMat);
    flangeBot.position.set(0, height - 0.18, bz);
    room.add(flangeBot);
  });

  // Industrial galvanized ventilation duct + iron water pipes along back upper wall
  const duct = new THREE.Mesh(
    new THREE.BoxGeometry(width - 0.4, 0.22, 0.24),
    registry.materials.machinedSteel || beamMat
  );
  duct.position.set(0.1, height - 0.22, -depth / 2 + 0.14);
  room.add(duct);

  [height - 0.38, height - 0.48].forEach((py, idx) => {
    const pipeGeo = new THREE.CylinderGeometry(0.022 - idx * 0.004, 0.022 - idx * 0.004, depth, 12);
    pipeGeo.rotateX(Math.PI / 2);
    const pipe = new THREE.Mesh(pipeGeo, beamMat);
    pipe.position.set(-width / 2 + 0.055, py, 0);
    room.add(pipe);
  });

  // 4. Wall-Mounted Raw Steel Olympic Plate Storage Rail on Left Brick Wall (above Deadlift Platform)
  const plateRailGroup = new THREE.Group();
  plateRailGroup.name = 'WallPlateStorageRail';
  plateRailGroup.position.set(-width / 2 + 0.025, 1.50, 0.62);
  plateRailGroup.rotation.y = Math.PI / 2;

  const railBar = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.045), beamMat);
  railBar.castShadow = true;
  railBar.receiveShadow = true;
  plateRailGroup.add(railBar);

  const pegGeo = new THREE.CylinderGeometry(0.023, 0.023, 0.24, 14);
  pegGeo.rotateX(Math.PI / 2);
  [
    { px: -0.50, weights: [20, 20] },
    { px: 0,     weights: [15, 10] },
    { px: 0.50,  weights: [10, 5] },
  ].forEach(({ px, weights }) => {
    const peg = new THREE.Mesh(pegGeo, registry.materials.machinedSteel || beamMat);
    peg.position.set(px, 0, 0.115);
    peg.castShadow = true;
    plateRailGroup.add(peg);
    let zCursor = 0.04;
    weights.forEach((wKg) => {
      const spec = OLYMPIC_PLATE_SPECS.find((s) => s.weightKg === wKg);
      if (!spec) return;
      const plate = createOlympicPlate(spec, registry);
      plate.rotation.y = Math.PI / 2;
      plate.position.set(px, 0, zCursor + spec.thickness / 2);
      plate.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } });
      plateRailGroup.add(plate);
      zCursor += spec.thickness + 0.004;
    });
  });
  room.add(plateRailGroup);

  // 5. Subtle Vintage Anatomical Wall Chart on Left Brick Wall
  const chartGrp = new THREE.Group();
  const chartTex = texLoader.load(publicUrl('gym/posters/poster_04.jpg'), onTextureReady);
  chartTex.colorSpace = THREE.SRGBColorSpace;
  const chartMat = new THREE.MeshStandardMaterial({
    map: chartTex,
    roughness: 0.85,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  const chartW = 0.62;
  const chartH = 0.90;
  const chartSheet = new THREE.Mesh(new THREE.PlaneGeometry(chartW, chartH), chartMat);
  chartSheet.receiveShadow = true;
  chartGrp.add(chartSheet);
  const dowelGeo = new THREE.CylinderGeometry(0.011, 0.011, chartW + 0.05, 10);
  dowelGeo.rotateZ(Math.PI / 2);
  [chartH / 2, -chartH / 2].forEach((dy) => {
    const dowel = new THREE.Mesh(dowelGeo, beamMat);
    dowel.position.set(0, dy, 0.008);
    chartGrp.add(dowel);
  });
  chartGrp.position.set(-width / 2 + 0.02, 1.52, -0.82);
  chartGrp.rotation.y = Math.PI / 2;
  chartGrp.rotation.z = -0.045;
  room.add(chartGrp);

  // 6A. Player Rank Poster mounted on Back Concrete Wall (-Z)
  const rankPosterGroup = new THREE.Group();
  rankPosterGroup.name = 'RankPosterGroup';
  rankPosterGroup.position.set(0.66, 1.62, -depth / 2 + 0.02);

  const posterFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.64, 0.86, 0.032),
    registry.materials.powderCoatBlack || beamMat
  );
  posterFrame.castShadow = true;
  posterFrame.receiveShadow = true;
  rankPosterGroup.add(posterFrame);

  const posterTrimMat = new THREE.MeshStandardMaterial({
    name: 'RankPosterBrassTrim',
    color: 0xc89e4b,
    metalness: 0.78,
    roughness: 0.32,
  });
  const posterTrim = new THREE.Mesh(new THREE.BoxGeometry(0.585, 0.805, 0.034), posterTrimMat);
  rankPosterGroup.add(posterTrim);

  const posterArtMat = new THREE.MeshStandardMaterial({
    name: 'RankPosterArtMat',
    map: createRankFallbackTexture({}),
    roughness: 0.55,
    metalness: 0.08,
  });
  const posterArtMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.64), posterArtMat);
  posterArtMesh.name = 'RankPosterArtMesh';
  posterArtMesh.position.set(0, 0.065, 0.019);
  rankPosterGroup.add(posterArtMesh);

  const posterPlaqueMat = new THREE.MeshStandardMaterial({
    name: 'RankPosterPlaqueMat',
    map: createRankPlaqueTexture({}),
    roughness: 0.42,
    metalness: 0.45,
  });
  const posterPlaqueMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.12), posterPlaqueMat);
  posterPlaqueMesh.name = 'RankPosterPlaqueMesh';
  posterPlaqueMesh.position.set(0, -0.335, 0.020);
  rankPosterGroup.add(posterPlaqueMesh);

  room.add(rankPosterGroup);

  // 6B. Sculpted 3D League Standing Medal mounted beside Rank Poster & PR Board
  const leagueMedalGroup = new THREE.Group();
  leagueMedalGroup.name = 'LeagueMedalGroup';
  leagueMedalGroup.position.set(1.32, 1.56, -depth / 2 + 0.025);

  const medalMountBar = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.024, 0.024),
    registry.materials.powderCoatBlack || beamMat
  );
  medalMountBar.position.set(0, 0.37, 0.008);
  leagueMedalGroup.add(medalMountBar);

  const ribbonMat = new THREE.MeshStandardMaterial({
    name: 'LeagueMedalRibbonMat',
    color: 0x7f1d1d,
    roughness: 0.78,
    metalness: 0.08,
  });
  const ribbonGeo = new THREE.BoxGeometry(0.052, 0.22, 0.008);
  const ribbonLeft = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonLeft.name = 'LeagueMedalRibbonLeft';
  ribbonLeft.position.set(-0.032, 0.275, 0.014);
  ribbonLeft.rotation.z = -0.22;
  const ribbonRight = new THREE.Mesh(ribbonGeo, ribbonMat);
  ribbonRight.name = 'LeagueMedalRibbonRight';
  ribbonRight.position.set(0.032, 0.275, 0.014);
  ribbonRight.rotation.z = 0.22;
  leagueMedalGroup.add(ribbonLeft, ribbonRight);

  const medalMetalMat = new THREE.MeshStandardMaterial({
    name: 'LeagueMedalMetalMat',
    color: 0xeab308,
    metalness: 0.88,
    roughness: 0.24,
  });

  const jumpRing = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 10, 20), medalMetalMat);
  jumpRing.name = 'LeagueMedalJumpRing';
  jumpRing.position.set(0, 0.185, 0.022);
  leagueMedalGroup.add(jumpRing);

  const medalBodyGeo = new THREE.CylinderGeometry(0.172, 0.172, 0.028, 40);
  medalBodyGeo.rotateX(Math.PI / 2);
  const medalBody = new THREE.Mesh(medalBodyGeo, medalMetalMat);
  medalBody.name = 'LeagueMedalBodyMesh';
  medalBody.position.set(0, 0, 0.022);
  medalBody.castShadow = true;
  leagueMedalGroup.add(medalBody);

  const medalRim = new THREE.Mesh(new THREE.TorusGeometry(0.172, 0.016, 14, 48), medalMetalMat);
  medalRim.name = 'LeagueMedalRimMesh';
  medalRim.position.set(0, 0, 0.026);
  medalRim.castShadow = true;
  leagueMedalGroup.add(medalRim);

  const medalFaceMat = new THREE.MeshStandardMaterial({
    name: 'LeagueMedalFaceMat',
    map: createLeagueMedalFaceTexture({}),
    metalness: 0.62,
    roughness: 0.30,
  });
  const medalFace = new THREE.Mesh(new THREE.CircleGeometry(0.160, 40), medalFaceMat);
  medalFace.name = 'LeagueMedalFaceMesh';
  medalFace.position.set(0, 0, 0.038);
  leagueMedalGroup.add(medalFace);

  room.add(leagueMedalGroup);

  // 6C. Chalk-Dusted Proven PR Board mounted on Back Concrete Wall (-Z) beside the League Medal
  const prBoardGroup = new THREE.Group();
  prBoardGroup.name = 'PRChalkboardGroup';
  prBoardGroup.position.set(2.20, 1.60, -depth / 2 + 0.02);

  const cbFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.78, 0.035), beamMat);
  cbFrame.castShadow = true;
  cbFrame.receiveShadow = true;
  prBoardGroup.add(cbFrame);

  const cbTray = new THREE.Mesh(new THREE.BoxGeometry(0.98, 0.022, 0.055), beamMat);
  cbTray.position.set(0, -0.39, 0.025);
  prBoardGroup.add(cbTray);

  const cbFace = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.72), registry.materials.chalkboardMat);
  cbFace.name = 'PRChalkboardFaceMesh';
  cbFace.position.set(0, 0, 0.019);
  prBoardGroup.add(cbFace);

  room.add(prBoardGroup);

  // 7. Standing Iron Chalk Bucket (classic gym detail next to the deadlift/squat zone)
  const chalkStand = new THREE.Group();
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.20, 0.025, 16), beamMat);
  standBase.position.y = 0.0125;
  const standPole = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.72, 12), beamMat);
  standPole.position.y = 0.37;
  const bowlOuter = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.12, 0.16, 18), beamMat);
  bowlOuter.position.y = 0.78;
  const chalkMound = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 14, 10),
    registry.materials.chalkDustMat || registry.materials.chalkWhite
  );
  chalkMound.scale.set(1.0, 0.45, 1.0);
  chalkMound.position.y = 0.85;
  chalkStand.add(standBase, standPole, bowlOuter, chalkMound);
  chalkStand.position.set(-width / 2 + 0.48, 0, -depth / 2 + 0.65);
  room.add(chalkStand);

  // 8. Hanging Industrial Caged Pendant Lamps (warm tungsten pools!)
  [
    [-1.15, -0.85],
    [0.75, 0.05],
    [1.45, -1.55],
  ].forEach(([lx, lz]) => {
    const pendant = new THREE.Group();
    const rodH = 0.34;
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, rodH, 8), beamMat);
    rod.position.y = height - 0.18 - rodH / 2;
    const shade = new THREE.Mesh(
      new THREE.ConeGeometry(0.22, 0.13, 18, 1, true),
      new THREE.MeshStandardMaterial({ color: 0x1e2022, roughness: 0.55, metalness: 0.7, side: THREE.DoubleSide })
    );
    shade.position.y = height - 0.18 - rodH;
    const bulb = new THREE.Mesh(
      new THREE.SphereGeometry(0.048, 12, 10),
      registry.materials.tungstenBulb || registry.materials.tungstenEmissive
    );
    bulb.position.y = height - 0.18 - rodH - 0.05;
    pendant.add(rod, shade, bulb);
    pendant.position.set(lx, 0, lz);
    room.add(pendant);
  });

  return room;
}

// ============================================================================
// 11B. DYNAMIC WALL TROPHIES UPDATER
// ============================================================================

let _rankPosterLoadSeq = 0;

/**
 * Dynamically updates the Player Rank Poster, 3D League Standing Medal, and PR Chalkboard
 * mounted on the gym wall. Safely disposes replaced dynamic textures to avoid GPU leaks.
 *
 * @param {THREE.Object3D} roomGroup - Room group or anchor containing the gym environment
 * @param {ProceduralMaterialRegistry} registry - Material registry
 * @param {{ rank?: { id?: number|string, name?: string, imageUrl?: string }, league?: { tierName?: string, standing?: number, colorHex?: string }, provenMaxes?: { squatKg?: number, benchKg?: number, deadliftKg?: number, maxDumbbellKg?: number }, displayName?: string }} data
 */
export function updateGymWallTrophies(
  roomGroup,
  registry,
  { rank = {}, league = {}, provenMaxes = {}, displayName = null } = {},
  onTextureReady
) {
  if (!roomGroup) return;

  const replaceMap = (mat, nextTex) => {
    if (!mat) return;
    const prev = mat.map;
    mat.map = nextTex;
    mat.needsUpdate = true;
    if (prev && prev !== nextTex && prev.userData?.isDynamicTrophyTex) {
      prev.dispose();
    }
  };

  // 1. Update Rank Poster Artwork + Plaque
  const artMesh = roomGroup.getObjectByName('RankPosterArtMesh');
  if (artMesh && artMesh.material) {
    const fallbackTex = createRankFallbackTexture(rank);
    replaceMap(artMesh.material, fallbackTex);

    const imageUrl = rank?.imageUrl;
    if (typeof imageUrl === 'string' && /^\/ranks\/\d{1,3}\.webp$/.test(imageUrl)) {
      const seq = ++_rankPosterLoadSeq;
      artMesh.userData.loadSeq = seq;
      const loader = new THREE.TextureLoader();
      loader.load(
        imageUrl,
        (loadedTex) => {
          // Guard against stale async callbacks or disposed materials
          if (artMesh.userData.loadSeq !== seq || !artMesh.parent) {
            loadedTex.dispose();
            return;
          }
          loadedTex.colorSpace = THREE.SRGBColorSpace;
          loadedTex.userData = { isDynamicTrophyTex: true };
          loadedTex.needsUpdate = true;
          replaceMap(artMesh.material, loadedTex);
          onTextureReady?.();
        },
        undefined,
        () => {
          // Image missing or failed to load — fallback canvas texture is already applied cleanly
        }
      );
    }
  }

  const plaqueMesh = roomGroup.getObjectByName('RankPosterPlaqueMesh');
  if (plaqueMesh && plaqueMesh.material) {
    replaceMap(plaqueMesh.material, createRankPlaqueTexture(rank));
  }

  // 2. Update 3D League Standing Medal (metallic PBR color + ribbon accent + engraved face)
  const medalHex = league?.colorHex || '#eab308';
  const medalColor = new THREE.Color(medalHex);

  const medalBody = roomGroup.getObjectByName('LeagueMedalBodyMesh');
  if (medalBody && medalBody.material) {
    medalBody.material.color.copy(medalColor);
    medalBody.material.needsUpdate = true;
  }

  const ribbonLeft = roomGroup.getObjectByName('LeagueMedalRibbonLeft');
  if (ribbonLeft && ribbonLeft.material) {
    // Deep rich ribbon tone derived from league color so it always harmonizes
    const ribbonColor = medalColor.clone().multiplyScalar(0.32);
    ribbonLeft.material.color.copy(ribbonColor);
    ribbonLeft.material.needsUpdate = true;
  }

  const medalFace = roomGroup.getObjectByName('LeagueMedalFaceMesh');
  if (medalFace && medalFace.material) {
    replaceMap(medalFace.material, createLeagueMedalFaceTexture(league));
  }

  // 3. Update PR Chalkboard with player's actual proven lifts
  const cbFace = roomGroup.getObjectByName('PRChalkboardFaceMesh');
  if (cbFace && cbFace.material) {
    const nextBoardTex = createPRChalkboardTexture({ provenMaxes, displayName });
    replaceMap(cbFace.material, nextBoardTex);
  }
}

// ============================================================================
// 12. COMPLETE HOME GYM SCENE ASSEMBLER
// ============================================================================

export function initFullHomeGymScene(
  containerElement = document.body,
  achievements = {
    squatKg: 165,
    deadliftKg: 205,
    unlockedDumbbellsKg: [5, 7.5, 10, 12.5, 15, 20, 25, 30, 35, 40],
    benchInclineDeg: 35,
  }
) {
  const container = containerElement || document.body;
  const width = container.clientWidth || window.innerWidth || 800;
  const height = container.clientHeight || window.innerHeight || 600;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0d0e11);

  const camera = new THREE.PerspectiveCamera(
    42,
    width / height,
    0.1,
    60
  );
  camera.position.set(4.8, 3.4, 5.8);

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    container.appendChild(renderer.domElement);
  } catch (err) {
    console.warn('WebGL initialization failed in initFullHomeGymScene:', err);
    return { scene, camera, renderer: null, controls: null, cleanup: () => {} };
  }

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.set(0, 1.0, -0.3);
  controls.enableDamping = true;
  controls.dampingFactor = 0.05;
  controls.update();

  // Room Lighting
  scene.add(new THREE.HemisphereLight(0xeef4ff, 0x181a1f, 0.85));

  const keyLight = new THREE.DirectionalLight(0xfffbf2, 2.2);
  keyLight.position.set(3.5, 5.5, 4.0);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.left = -5.5;
  keyLight.shadow.camera.right = 5.5;
  keyLight.shadow.camera.top = 5.5;
  keyLight.shadow.camera.bottom = -5.5;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const fillPoint = new THREE.PointLight(0xdce8ff, 1.4, 12);
  fillPoint.position.set(-2.2, 2.9, 0.5);
  scene.add(fillPoint);

  const registry = new ProceduralMaterialRegistry();
  extendRegistryWithRoomMaterials(registry);

  // 1. Surrounding Room Shell (8.4m x 6.6m)
  const room = createGymRoomEnvironment(8.4, 6.6, 3.2, registry);
  scene.add(room);

  // 2. Squat Rack with Adaptive Barbell (Back-Left of Mirror)
  const squatRack = createSquatRackWithBarbell(achievements.squatKg || 165, registry);
  squatRack.position.set(-0.65, 0, -2.15);
  scene.add(squatRack);

  // 3. Commercial Dumbbell Rack + Adaptive Dumbbells (Back-Right against Mirror)
  const dbRack = createDumbbellRackWithDumbbells(
    achievements.unlockedDumbbellsKg || [5, 7.5, 10, 12.5, 15, 20, 25, 30, 35, 40],
    registry
  );
  dbRack.position.set(2.25, 0, -2.65);
  scene.add(dbRack);

  // 4. Articulated Adjustable Bench positioned directly in front of Dumbbell Rack
  const adjBench = createAdjustableBench(
    { backrestAngleDeg: achievements.benchInclineDeg ?? 35, seatAngleDeg: 12 },
    registry
  );
  adjBench.position.set(2.25, 0, -1.15);
  scene.add(adjBench);

  // 5. Olympic Deadlifting Platform with Adaptive Barbell (Left Zone, rotated 90 deg)
  const dlPlatform = createDeadliftPlatformWithBarbell(
    achievements.deadliftKg || 205,
    registry
  );
  dlPlatform.rotation.y = Math.PI / 2;
  dlPlatform.position.set(-2.85, 0, 0.65);
  scene.add(dlPlatform);

  let animId = null;
  const animate = () => {
    animId = requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
  };
  animate();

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
    if (animId) cancelAnimationFrame(animId);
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
    room,
    squatRack,
    dbRack,
    adjBench,
    dlPlatform,
    cleanup
  };
}
