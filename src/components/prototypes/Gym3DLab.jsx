/**
 * Gym3DLab.jsx
 * Interactive 3D Avatar Lab & Procedural Equipment Studio
 * Extended with full architectural room, squat cage, deadlift platform,
 * 2-tier dumbbell rack, and articulated FID bench.
 */

import React, { useEffect, useRef, useState, useMemo } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ProceduralMaterialRegistry,
  createParametricDumbbell,
  createBenchStationWithLoad,
  createParametricLiftingBelt,
  decomposeBarbellLoad,
  OLYMPIC_PLATE_SPECS,
  exportAssetToGLB,
  createSquatRackWithBarbell,
  createDeadliftPlatformWithBarbell,
  createAdjustableBench,
  createDumbbellRackWithDumbbells,
  createGymRoomEnvironment,
  extendRegistryWithRoomMaterials,
  optimizeGymEquipmentForMobile
} from '../../avatar/gym_asset_pipeline.js';
import {
  AVATAR_TIERS,
  createSteppedAvatarController
} from '../../avatar/steppedAvatarLoader.js';
import {
  HAIR_STYLES_3D,
  HAIR_COLOR_PRESETS,
  EYE_COLOR_PRESETS,
  HEAD_MORPH_SLIDERS,
  DEFAULT_HEAD_CONFIG, DEFAULT_FEMALE_HEAD_CONFIG,
  createHeadBuilderController
} from '../../avatar/headBuilderLoader.js';
import TrainingPreview from './TrainingPreview';
import { useTrainingPreview } from './useTrainingPreview';
import MuscleControls from './MuscleControls';
import { physiquePreset } from './physiquePresets';
import { createContinuousAvatarController } from '../../avatar/continuousAvatarLoader.js';
import { SKIN_TONE_STOPS } from '../../avatar/skinToneUtils.js';
import {
  Download,
  RotateCw,
  Box,
  Layers,
  ChevronRight,
  Maximize2,
  Sliders,
  Sparkles,
  Info
} from 'lucide-react';

const BELT_COLOR_PRESETS = [
  { name: 'Vintage Chestnut', hex: '#3b1e12', val: 0x3b1e12 },
  { name: 'Obsidian Black', hex: '#151618', val: 0x151618 },
  { name: 'Oxblood Crimson', hex: '#8b1818', val: 0x8b1818 },
  { name: 'Rawhide Tan', hex: '#8c6239', val: 0x8c6239 },
  { name: 'Royal Navy', hex: '#1b283b', val: 0x1b283b },
  { name: 'Emerald Forest', hex: '#163824', val: 0x163824 },
];

const LIGHTING_PRESETS = [
  { id: 'iron_gym', name: 'Iron Cellar', bg: 0x0e1014, fogDensity: 0.018, ambient: 0xb8c4d4, ambInt: 1.05, dir: 0xffe0b8, dirInt: 2.75, rim: 0x8bb6e0, rimInt: 1.75, bunkerPool: 4.5 },
  { id: 'clean_studio', name: 'Clean Studio', bg: 0x1a1d24, fogDensity: 0.0, ambient: 0xffffff, ambInt: 1.65, dir: 0xffffff, dirInt: 2.5, rim: 0xffffff, rimInt: 1.25, bunkerPool: 1.0 },
  { id: 'cyber_neon', name: 'Cyber Neon', bg: 0x06070a, fogDensity: 0.024, ambient: 0x2a1842, ambInt: 1.15, dir: 0x00f0ff, dirInt: 2.8, rim: 0xff0077, rimInt: 2.5, bunkerPool: 1.8 },
];

export default function Gym3DLab({ onBack = null }) {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const registryRef = useRef(null);
  const animFrameIdRef = useRef(null);

  // Group Anchors in the Scene
  const roomGroupRef = useRef(null);
  const squatGroupRef = useRef(null);
  const deadliftGroupRef = useRef(null);
  const benchGroupRef = useRef(null);
  const dbRackGroupRef = useRef(null);
  const adjBenchGroupRef = useRef(null);
  const beltGroupRef = useRef(null);
  const avatarGroupRef = useRef(null);
  const avatarControllerRef = useRef(null);
  const headControllerRef = useRef(null);
  const lightsRef = useRef({});

  // Active Focus Mode: 'room' | 'avatar' | 'squat' | 'deadlift' | 'bench' | 'dumbbells' | 'adjBench' | 'belt'
  const [activeInspector, setActiveInspector] = useState('room');
  const [legacy, setLegacy] = useState(false);
  const [muscleScores, setMuscleScores] = useState(() => physiquePreset('maximum'));
  const [avatarError, setAvatarError] = useState('');
  const [plainBackground, setPlainBackground] = useState(true);
  const studio = activeInspector === 'avatar' && plainBackground;
  const [avatarStep, setAvatarStep] = useState(5);
  const [avatarLowerStep, setAvatarLowerStep] = useState(5);
  const [linkUpperLower, setLinkUpperLower] = useState(false);
  const [avatarGender, setAvatarGender] = useState('male');
  const training = useTrainingPreview(avatarGender);
  const [skinTone, setSkinTone] = useState(0.36);
  const [customAnchors, setCustomAnchors] = useState({});
  const [copiedAnchors, setCopiedAnchors] = useState(false);
  const [headConfig, setHeadConfig] = useState(() => ({
    ...DEFAULT_HEAD_CONFIG,
    morphs: { ...DEFAULT_HEAD_CONFIG.morphs },
  }));
  const [isAvatarLoading, setIsAvatarLoading] = useState(false);
  const [mobileDrawCalls, setMobileDrawCalls] = useState(null);

  // Equipment Parametric States
  const [squatWeight, setSquatWeight] = useState(165);
  const [deadliftWeight, setDeadliftWeight] = useState(205);
  const [benchWeight, setBenchWeight] = useState(145);
  const [benchInclineDeg, setBenchInclineDeg] = useState(35);
  const [dumbbellWeight, setDumbbellWeight] = useState(32.5);
  const [dumbbellViewMode, setDumbbellViewMode] = useState('rack');
  const [beltThickness, setBeltThickness] = useState(0.013);
  const [beltWaistWidth, setBeltWaistWidth] = useState(0.17);
  const [beltColorHex, setBeltColorHex] = useState(0x3b1e12);

  // Viewport Settings
  const [isTurntableActive, setIsTurntableActive] = useState(false);
  const [isWireframe, setIsWireframe] = useState(false);
  const [lightingPreset, setLightingPreset] = useState('iron_gym');
  const [isExporting, setIsExporting] = useState(false);
  const [exportSuccessMsg, setExportSuccessMsg] = useState(null);
  const [webglError, setWebglError] = useState(null);

  // Plate breakdowns
  const squatPlateBreakdown = useMemo(() => decomposeBarbellLoad(squatWeight, 20), [squatWeight]);
  const deadliftPlateBreakdown = useMemo(() => decomposeBarbellLoad(deadliftWeight, 20), [deadliftWeight]);
  const benchPlateBreakdown = useMemo(() => decomposeBarbellLoad(benchWeight, 20), [benchWeight]);

  // Dumbbell physical dimensions
  const dumbbellMetrics = useMemo(() => {
    const handleMass = 1.1;
    const singleHeadMass = Math.max(0.5, (dumbbellWeight - handleMass) * 0.5);
    const effectiveDensity = 5800;
    const headVolume = singleHeadMass / effectiveDensity;
    const headRadius = THREE.MathUtils.clamp(
      0.042 + Math.pow(singleHeadMass, 0.36) * 0.026,
      0.045,
      0.115
    );
    const headWidth = Math.max(0.024, headVolume / (Math.PI * headRadius * headRadius));
    return {
      singleHeadMassKg: singleHeadMass.toFixed(2),
      diameterMm: (headRadius * 2 * 1000).toFixed(1),
      headWidthMm: (headWidth * 1000).toFixed(1),
      volumeCm3: (headVolume * 1e6).toFixed(1)
    };
  }, [dumbbellWeight]);

  // --------------------------------------------------------------------------
  // Initialize Three.js WebGL Scene
  // --------------------------------------------------------------------------
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || 800;
    const height = container.clientHeight || 600;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0d0e11);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 60);
    camera.position.set(4.8, 3.4, 5.8);
    cameraRef.current = camera;

    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance'
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.localClippingEnabled = true;
      rendererRef.current = renderer;
    } catch (e) {
      console.warn('WebGL Initialization failed:', e);
      setWebglError(e.message || 'WebGL context could not be created');
      return;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 1.0, -0.3);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.maxPolarAngle = Math.PI / 2 + 0.02;
    controls.minDistance = 0.5;
    controls.maxDistance = 20.0;
    controlsRef.current = controls;

    // Underground Berlin Bunker / Temple Gym Lighting Setup (bright, readable, crisp real-time shadows)
    scene.fog = new THREE.FogExp2(0x0e1014, 0.018);

    const hemiLight = new THREE.HemisphereLight(0xb8c4d4, 0x1c1e22, 1.05);
    scene.add(hemiLight);

    // Primary angled directional key inside the open cutaway so walls never block shadows
    const dirLight = new THREE.DirectionalLight(0xffe0b8, 2.75);
    dirLight.position.set(2.8, 3.8, 3.2);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 2048);
    dirLight.shadow.camera.near = 0.5;
    dirLight.shadow.camera.far = 14;
    dirLight.shadow.camera.left = -4.0;
    dirLight.shadow.camera.right = 4.0;
    dirLight.shadow.camera.top = 4.0;
    dirLight.shadow.camera.bottom = -4.0;
    dirLight.shadow.bias = -0.0004;
    dirLight.shadow.normalBias = 0.025;
    scene.add(dirLight);

    // Cool cellar fill from back-left / brick wall side
    const rimLight = new THREE.PointLight(0x8bb6e0, 1.75, 11, 1.3);
    rimLight.position.set(-1.5, 2.35, -0.8);
    scene.add(rimLight);

    // Shadow-casting overhead warm tungsten SpotLight directly inside the center bunker pendant
    const bunkerPoolLight = new THREE.SpotLight(0xffcb88, 4.5, 9.0, Math.PI / 2.5, 0.65, 1.3);
    bunkerPoolLight.position.set(0.70, 2.48, 0.15);
    bunkerPoolLight.target.position.set(0.55, 0.5, 0.05);
    bunkerPoolLight.castShadow = true;
    bunkerPoolLight.shadow.mapSize.set(1024, 1024);
    bunkerPoolLight.shadow.bias = -0.0004;
    bunkerPoolLight.shadow.normalBias = 0.02;
    scene.add(bunkerPoolLight);
    scene.add(bunkerPoolLight.target);

    lightsRef.current = { hemiLight, dirLight, rimLight, bunkerPoolLight };

    // Material Registry with Room Materials
    const registry = new ProceduralMaterialRegistry();
    extendRegistryWithRoomMaterials(registry);
    registryRef.current = registry;

    // 1. Tight Underground Bunker Room Shell (6.2m x 5.2m x 2.75m low concrete ceiling)
    const roomGroup = new THREE.Group();
    roomGroup.name = 'RoomShellAnchor';
    scene.add(roomGroup);
    roomGroupRef.current = roomGroup;
    const roomMesh = createGymRoomEnvironment(6.2, 5.2, 2.75, registry);
    roomGroup.add(roomMesh);

    // 2. Squat Rack Anchor (Tight Back-Left against Concrete Wall)
    const squatGroup = new THREE.Group();
    squatGroup.name = 'SquatRackAnchor';
    squatGroup.position.set(-0.85, 0, -1.70);
    scene.add(squatGroup);
    squatGroupRef.current = squatGroup;

    // 3. Deadlift Platform Anchor (Tight Left Brick Wall Zone)
    const deadliftGroup = new THREE.Group();
    deadliftGroup.name = 'DeadliftPlatformAnchor';
    deadliftGroup.rotation.y = Math.PI / 2;
    deadliftGroup.position.set(-2.05, 0, 0.65);
    scene.add(deadliftGroup);
    deadliftGroupRef.current = deadliftGroup;

    // 4. Commercial Dumbbell Rack Anchor (Back-Right under Aged Mirror)
    const dbRackGroup = new THREE.Group();
    dbRackGroup.name = 'DumbbellRackAnchor';
    dbRackGroup.position.set(1.55, 0, -2.12);
    scene.add(dbRackGroup);
    dbRackGroupRef.current = dbRackGroup;

    // 5. Articulated Adjustable Bench Anchor (In front of DB Rack)
    const adjBenchGroup = new THREE.Group();
    adjBenchGroup.name = 'AdjustableBenchAnchor';
    adjBenchGroup.position.set(1.55, 0, -0.82);
    scene.add(adjBenchGroup);
    adjBenchGroupRef.current = adjBenchGroup;

    // 6. Olympic Bench Station Anchor (Foreground Center-Left)
    const benchGroup = new THREE.Group();
    benchGroup.name = 'BenchStationAnchor';
    benchGroup.position.set(-0.45, 0, 1.40);
    scene.add(benchGroup);
    benchGroupRef.current = benchGroup;

    // 7. Powerlifting Belt Anchor (Foreground Pedestal)
    const beltGroup = new THREE.Group();
    beltGroup.name = 'BeltAnchor';
    beltGroup.position.set(2.25, 0, 1.35);
    scene.add(beltGroup);
    beltGroupRef.current = beltGroup;

    const pedestal = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.26, 0.05, 32),
      registry.materials.powderCoatBlack
    );
    pedestal.position.set(2.25, 0.025, 1.35);
    scene.add(pedestal);

    // 8. 3D Physique Avatar Anchor (Center Hero Floor Spot)
    const avatarGroup = new THREE.Group();
    avatarGroup.name = 'LabAvatarAnchor';
    avatarGroup.position.set(0.75, 0, 0.15);
    avatarGroup.rotation.y = 0.25;
    scene.add(avatarGroup);
    avatarGroupRef.current = avatarGroup;

    // Build initial assets (lifting belt removed)
    rebuildSquat(squatWeight);
    rebuildDeadlift(deadliftWeight);
    rebuildBench(benchWeight);
    rebuildAdjBench(benchInclineDeg);
    rebuildDbRack(dumbbellWeight, dumbbellViewMode);

    // Animation Loop
    const animate = () => {
      animFrameIdRef.current = requestAnimationFrame(animate);
      if (controlsRef.current) {
        controlsRef.current.autoRotateSpeed = 1.2;
        controlsRef.current.update();
      }
      renderer.render(scene, camera);
    };
    animate();

    // Resize Observer
    const resizeObserver = new ResizeObserver(() => {
      if (!container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(container);

    return () => {
      if (animFrameIdRef.current) cancelAnimationFrame(animFrameIdRef.current);
      resizeObserver.disconnect();
      controls.dispose();
      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // --------------------------------------------------------------------------
  // Object Rebuilders
  // --------------------------------------------------------------------------
  const clearGroup = (group) => {
    if (!group) return;
    while (group.children.length > 0) {
      group.remove(group.children[0]);
    }
  };

  const rebuildSquat = (weight) => {
    if (!squatGroupRef.current || !registryRef.current) return;
    clearGroup(squatGroupRef.current);
    const rack = createSquatRackWithBarbell(weight, registryRef.current);
    squatGroupRef.current.add(rack);
    applyWireframe(isWireframe);
  };

  const rebuildDeadlift = (weight) => {
    if (!deadliftGroupRef.current || !registryRef.current) return;
    clearGroup(deadliftGroupRef.current);
    const platform = createDeadliftPlatformWithBarbell(weight, registryRef.current);
    deadliftGroupRef.current.add(platform);
    applyWireframe(isWireframe);
  };

  const rebuildBench = (weight) => {
    if (!benchGroupRef.current || !registryRef.current) return;
    clearGroup(benchGroupRef.current);
    const station = createBenchStationWithLoad(weight, registryRef.current);
    benchGroupRef.current.add(station);
    applyWireframe(isWireframe);
  };

  const rebuildAdjBench = (angle) => {
    if (!adjBenchGroupRef.current || !registryRef.current) return;
    clearGroup(adjBenchGroupRef.current);
    const bench = createAdjustableBench({ backrestAngleDeg: angle, seatAngleDeg: 12 }, registryRef.current);
    adjBenchGroupRef.current.add(bench);
    applyWireframe(isWireframe);
  };

  const rebuildDbRack = (selectedWeight, mode) => {
    if (!dbRackGroupRef.current || !registryRef.current) return;
    clearGroup(dbRackGroupRef.current);
    const weights = [5, 7.5, 10, 12.5, 15, 20, 25, 30, 35, 40];
    const rack = createDumbbellRackWithDumbbells(weights, registryRef.current);
    dbRackGroupRef.current.add(rack);
    applyWireframe(isWireframe);
  };

  const rebuildBelt = (waistWidth, thickness, colorHex) => {
    if (!beltGroupRef.current || !registryRef.current) return;
    clearGroup(beltGroupRef.current);
    const waistDepth = waistWidth * 0.735;
    const belt = createParametricLiftingBelt(
      {
        waistHalfWidth: waistWidth,
        waistHalfDepth: waistDepth,
        thickness: thickness,
        leatherColor: colorHex
      },
      registryRef.current
    );
    belt.position.set(0, 0.05, 0);
    beltGroupRef.current.add(belt);
    applyWireframe(isWireframe);
  };

  const applyWireframe = (wireframeState) => {
    if (!sceneRef.current) return;
    sceneRef.current.traverse((child) => {
      if (child.isMesh && child.material) {
        if (Array.isArray(child.material)) {
          child.material.forEach((m) => (m.wireframe = wireframeState));
        } else {
          child.material.wireframe = wireframeState;
        }
      }
    });
  };

  // State synchronization with 3D scene
  useEffect(() => { rebuildSquat(squatWeight); }, [squatWeight]);
  useEffect(() => { rebuildDeadlift(deadliftWeight); }, [deadliftWeight]);
  useEffect(() => { rebuildBench(benchWeight); }, [benchWeight]);
  useEffect(() => { rebuildAdjBench(benchInclineDeg); }, [benchInclineDeg]);
  useEffect(() => { rebuildDbRack(dumbbellWeight, dumbbellViewMode); }, [dumbbellWeight, dumbbellViewMode]);
  useEffect(() => {
    if (controlsRef.current) controlsRef.current.autoRotate = isTurntableActive;
  }, [isTurntableActive]);

  useEffect(() => {
    const group = avatarGroupRef.current;
    if (!group) return;
    const body = legacy ? createSteppedAvatarController(group) : createContinuousAvatarController(group, { fallback: false });
    const face = legacy ? createHeadBuilderController(group) : null;
    avatarControllerRef.current = body;
    headControllerRef.current = face;
    setAvatarError('');
    return () => {
      body.dispose();
      face?.dispose();
      avatarControllerRef.current = null;
      headControllerRef.current = null;
    };
  }, [legacy]);

  useEffect(() => {
    const body = avatarControllerRef.current;
    if (!body || legacy) return;
    let active = true;
    const timer = setTimeout(() => setIsAvatarLoading(true), 150);
    const frame = requestAnimationFrame(() => {
      body.update({
        gender: avatarGender, skinTone, headConfig, hypertrophy: training.result ?? { muscleScores },
      }, isWireframe).then(() => {
        if (active) setAvatarError('');
      }).catch(e => {
        if (active) setAvatarError(e.message);
      }).finally(() => {
        clearTimeout(timer);
        if (active) setIsAvatarLoading(false);
      });
    });
    return () => {
      active = false;
      clearTimeout(timer);
      cancelAnimationFrame(frame);
    };
  }, [training.result, legacy, avatarGender, skinTone, headConfig, muscleScores, isWireframe]);

  useEffect(() => {
    applyWireframe(isWireframe);
    if (!legacy) return;
    avatarControllerRef.current?.setWireframe(isWireframe);
    headControllerRef.current?.setWireframe(isWireframe);
  }, [isWireframe, legacy]);
  useEffect(() => {
    const ctrl = avatarControllerRef.current;
    const hCtrl = headControllerRef.current;
    if (!ctrl || !legacy) return;
    let active = true;
    const effectiveLower = linkUpperLower ? avatarStep : avatarLowerStep;
    setIsAvatarLoading(true);
    Promise.all([
      ctrl.setSplitSteps(avatarStep, effectiveLower, avatarGender),
      hCtrl ? hCtrl.setAnchor(avatarStep, avatarGender) : Promise.resolve(),
    ]).finally(() => {
      if (active) setIsAvatarLoading(false);
    });
    return () => { active = false; };
  }, [avatarStep, avatarLowerStep, linkUpperLower, avatarGender, legacy]);

  // Sync MPFB2 Head Builder state (visibility, hair, colors, real-time morphs)
  useEffect(() => {
    const hCtrl = headControllerRef.current;
    if (!hCtrl) return;
    hCtrl.setVisible(headConfig.enabled);
    hCtrl.setMorphs(headConfig.morphs);
    hCtrl.setHairColor(headConfig.hairColor);
    hCtrl.setEyeColor(headConfig.eyeColor);
    hCtrl.setHair(headConfig.hairStyle);
  }, [headConfig, legacy]);

  // Sync unified Skin Tone slider across BOTH Head and Body
  useEffect(() => {
    if (!legacy) return;
    avatarControllerRef.current?.setSkinTone(skinTone);
    headControllerRef.current?.setSkinTone(skinTone);
  }, [skinTone, legacy]);

  // Sync per-model manual head anchor calibration offset + live Body Neck Cut clipping plane
  useEffect(() => {
    if (!legacy) return;
    const key = `${avatarGender}:${avatarStep}`;
    const off = customAnchors[key] || { x: 0, y: 0, z: 0, scale: 1.0, cutDelta: 0 };
    headControllerRef.current?.setManualOffset(off);
    const raw = headControllerRef.current?.getRawAnchor?.(avatarStep, avatarGender);
    const baseY = raw?.cutY ?? raw?.y ?? (avatarGender === 'female' ? 1.498 : 1.630);
    if (off.cutDelta && off.cutDelta < -0.0005) {
      avatarControllerRef.current?.setNeckCutY(baseY + off.cutDelta);
    } else {
      avatarControllerRef.current?.setNeckCutY(null);
    }
  }, [avatarGender, avatarStep, customAnchors, legacy]);

  const handleOptimizeMobileDrawCalls = () => {
    if (!sceneRef.current) return;
    let initialDrawCalls = 0;
    sceneRef.current.traverse((node) => {
      if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh) initialDrawCalls++;
    });

    if (squatGroupRef.current) optimizeGymEquipmentForMobile(squatGroupRef.current);
    if (deadliftGroupRef.current) optimizeGymEquipmentForMobile(deadliftGroupRef.current);
    if (benchGroupRef.current) optimizeGymEquipmentForMobile(benchGroupRef.current);
    if (dbRackGroupRef.current) optimizeGymEquipmentForMobile(dbRackGroupRef.current);

    let finalDrawCalls = 0;
    sceneRef.current.traverse((node) => {
      if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh) finalDrawCalls++;
    });

    setMobileDrawCalls({ initial: initialDrawCalls, optimized: finalDrawCalls });
    setExportSuccessMsg(`Merged static equipment: ${initialDrawCalls} meshes → ${finalDrawCalls} draw calls!`);
    setTimeout(() => setExportSuccessMsg(null), 4000);
  };

  // Lighting Preset
  useEffect(() => {
    if (!sceneRef.current || !lightsRef.current.hemiLight) return;
    for (const child of sceneRef.current.children) {
      if (child.isGroup && child !== avatarGroupRef.current) child.visible = !studio;
      if (child.isMesh) child.visible = !studio;
    }
    rendererRef.current.shadowMap.enabled = !studio;
    lightsRef.current.hemiLight.groundColor.setHex(studio ? 0x9199af : 0x1c1e22);
    const preset = studio ? {
      bg: 0x202935, fogDensity: 0, ambient: 0xd5e1fc, ambInt: 1.58,
      dir: 0xfff0de, dirInt: 2.25, rim: 0x8bb6e0, rimInt: 2.5, bunkerPool: 0,
    } : LIGHTING_PRESETS.find((p) => p.id === lightingPreset) || LIGHTING_PRESETS[0];
    sceneRef.current.background = new THREE.Color(preset.bg);
    sceneRef.current.fog = preset.fogDensity > 0 ? new THREE.FogExp2(preset.bg, preset.fogDensity) : null;
    lightsRef.current.hemiLight.color.setHex(preset.ambient);
    lightsRef.current.hemiLight.intensity = preset.ambInt;
    lightsRef.current.dirLight.color.setHex(preset.dir);
    lightsRef.current.dirLight.intensity = preset.dirInt;
    lightsRef.current.rimLight.color.setHex(preset.rim);
    lightsRef.current.rimLight.intensity = preset.rimInt;
    if (lightsRef.current.bunkerPoolLight) {
      lightsRef.current.bunkerPoolLight.intensity = preset.bunkerPool ?? 1.5;
    }
  }, [lightingPreset, studio]);

  // --------------------------------------------------------------------------
  // Camera Director
  // --------------------------------------------------------------------------
  const flyTo = (targetX, targetY, targetZ, camX, camY, camZ) => {
    if (!cameraRef.current || !controlsRef.current) return;
    const camera = cameraRef.current;
    const controls = controlsRef.current;

    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(camX, camY, camZ);
    const startTarget = controls.target.clone();
    const endTarget = new THREE.Vector3(targetX, targetY, targetZ);

    let progress = 0;
    const startTime = performance.now();
    const duration = 750;

    const animateFly = (now) => {
      progress = Math.min(1.0, (now - startTime) / duration);
      const ease = progress * progress * (3 - 2 * progress);
      camera.position.lerpVectors(startPos, endPos, ease);
      controls.target.lerpVectors(startTarget, endTarget, ease);
      controls.update();

      if (progress < 1.0) {
        requestAnimationFrame(animateFly);
      }
    };
    requestAnimationFrame(animateFly);
  };

  const setCameraView = (viewKey) => {
    setActiveInspector(viewKey);
    switch (viewKey) {
      case 'avatar':
        flyTo(0.75, .93, 0.15, 1.45, 1.06, 2.90);
        break;
      case 'squat':
        flyTo(-0.65, 1.4, -2.15, -0.65, 2.0, -0.2);
        break;
      case 'deadlift':
        flyTo(-2.85, 0.4, 0.65, -1.2, 1.8, 2.2);
        break;
      case 'bench':
        flyTo(-0.65, 0.85, 1.35, -0.65, 1.7, 3.2);
        break;
      case 'dumbbells':
        flyTo(2.25, 0.6, -2.65, 2.25, 1.6, -1.2);
        break;
      case 'adjBench':
        flyTo(2.25, 0.5, -1.15, 3.6, 1.4, 0.2);
        break;
      case 'belt':
        flyTo(2.25, 0.15, 1.35, 2.25, 0.7, 2.2);
        break;
      case 'room':
      default:
        flyTo(0, 1.0, -0.3, 4.8, 3.4, 5.8);
        break;
    }
  };

  // --------------------------------------------------------------------------
  // .GLB Export Handlers
  // --------------------------------------------------------------------------
  const handleExportGLB = async (targetType) => {
    setIsExporting(true);
    setExportSuccessMsg(null);
    try {
      let exportTarget = null;
      let filename = 'equipment.glb';

      if (targetType === 'squat') {
        exportTarget = squatGroupRef.current;
        filename = `Olympic_SquatRack_${squatWeight}kg.glb`;
      } else if (targetType === 'deadlift') {
        exportTarget = deadliftGroupRef.current;
        filename = `Deadlift_Platform_${deadliftWeight}kg.glb`;
      } else if (targetType === 'bench') {
        exportTarget = benchGroupRef.current;
        filename = `Olympic_BenchStation_${benchWeight}kg.glb`;
      } else if (targetType === 'adjBench') {
        exportTarget = adjBenchGroupRef.current;
        filename = `FID_Adjustable_Bench_${benchInclineDeg}deg.glb`;
      } else if (targetType === 'dumbbells') {
        exportTarget = dbRackGroupRef.current;
        filename = `Commercial_DumbbellRack_FullPairs.glb`;
      } else if (targetType === 'belt') {
        exportTarget = beltGroupRef.current;
        filename = `Powerlifting_Belt_${(beltThickness * 1000).toFixed(0)}mm.glb`;
      } else {
        exportTarget = sceneRef.current;
        filename = 'StrengthOpti_Full_Gym_Room.glb';
      }

      if (!exportTarget) throw new Error('Object not ready for export');
      await exportAssetToGLB(exportTarget, filename);
      setExportSuccessMsg(`Successfully generated ${filename}!`);
      setTimeout(() => setExportSuccessMsg(null), 4000);
    } catch (err) {
      console.error('Export failed:', err);
      alert('GLB Export error: ' + err.message);
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="relative w-full h-full min-h-[90vh] bg-slate-950 text-slate-100 flex flex-col select-none overflow-hidden font-sans">
      {/* Top Header */}
      <header className="px-5 py-3 max-md:p-2 bg-slate-900/90 backdrop-blur-md border-b border-white/10 flex flex-wrap items-center justify-between gap-3 max-md:gap-1 z-20">
        <div className="flex items-center gap-3">
          {onBack && (
            <button
              onClick={onBack}
              className="p-1.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-slate-300 hover:text-white transition-all cursor-pointer"
            >
              ←
            </button>
          )}
          <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-red-600 flex items-center justify-center shadow-lg shadow-amber-500/20">
            <Box className="w-4 h-4 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-sm font-black uppercase tracking-wider text-white">
                3D Avatar Equipment Lab
              </h1>
              <span className="max-lg:hidden px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-widest bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                Architectural Room r186
              </span>
            </div>
            <p className="max-lg:hidden text-[11px] text-slate-400">
              Parametric IWF/IPF Equipment Synthesis & Procedural Architectural Scene Engine
            </p>
          </div>
        </div>

        {/* View Switching Pills */}
        <div className="flex items-center gap-1.5 p-1 max-xl:order-last rounded-xl bg-slate-950/80 border border-white/10 text-xs font-bold overflow-x-auto max-w-full">
          <button
            onClick={() => setCameraView('room')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeInspector === 'room'
                ? 'bg-blue-600 text-white shadow-md shadow-blue-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>🏠</span> Full Room
          </button>
          <button
            aria-label="Avatar" onClick={() => setCameraView('avatar')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeInspector === 'avatar'
                ? 'bg-cyan-600 text-white shadow-md shadow-cyan-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>💪</span> Avatar
          </button>
          <button
            onClick={() => setCameraView('squat')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeInspector === 'squat'
                ? 'bg-red-600 text-white shadow-md shadow-red-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>🏋️</span> Squat Cage
          </button>
          <button
            onClick={() => setCameraView('deadlift')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeInspector === 'deadlift'
                ? 'bg-emerald-600 text-white shadow-md shadow-emerald-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>💥</span> Deadlift
          </button>
          <button
            onClick={() => setCameraView('bench')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeInspector === 'bench'
                ? 'bg-amber-600 text-white shadow-md shadow-amber-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>🏆</span> Bench Press
          </button>
          <button
            onClick={() => setCameraView('dumbbells')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeInspector === 'dumbbells'
                ? 'bg-orange-600 text-white shadow-md shadow-orange-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>🦾</span> DB Rack
          </button>
          <button
            onClick={() => setCameraView('adjBench')}
            className={`px-3 py-1.5 rounded-lg transition-all cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
              activeInspector === 'adjBench'
                ? 'bg-indigo-600 text-white shadow-md shadow-indigo-900/40'
                : 'text-slate-400 hover:text-white'
            }`}
          >
            <span>📐</span> FID Bench
          </button>
        </div>

        {/* Global Action Controls */}
        <div className="flex items-center gap-2">
          <button
            onClick={() => setIsTurntableActive(!isTurntableActive)}
            className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isTurntableActive
                ? 'bg-emerald-600 border-emerald-400 text-white shadow-md shadow-emerald-950'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
            title="Toggle 360 Turntable Orbit"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isTurntableActive ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Orbit</span>
          </button>

          <button
            onClick={() => setIsWireframe(!isWireframe)}
            className={`p-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition-all cursor-pointer ${
              isWireframe
                ? 'bg-indigo-600 border-indigo-400 text-white shadow-md shadow-indigo-950'
                : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
            }`}
            title="Inspect Geometry Wireframe"
          >
            <Layers className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Wireframe</span>
          </button>

          <button
            onClick={() => handleExportGLB(activeInspector)}
            disabled={isExporting}
            className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 text-slate-950 font-black text-xs uppercase tracking-wider flex items-center gap-1.5 shadow-lg shadow-amber-500/25 transition-all hover:scale-105 active:scale-95 disabled:opacity-50 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{isExporting ? 'Exporting...' : 'Export .GLB'}</span>
          </button>
        </div>
      </header>

      {/* Main Studio Workspace: 3D Canvas + Float Inspector Sidebar */}
      <div className="relative flex-1 min-h-0 w-full overflow-hidden">
        {/* WebGL Canvas Container */}
        <div ref={mountRef} className={`absolute inset-0 cursor-grab active:cursor-grabbing ${activeInspector === 'avatar' ? 'md:right-[25rem] max-md:bottom-[46%]' : ''}`} />

        {/* WebGL Context Unavailable Fallback Message */}
        {webglError && (
          <div className="absolute inset-0 z-30 flex items-center justify-center p-6 bg-slate-950/90 backdrop-blur-md">
            <div className="max-w-md p-6 rounded-2xl bg-slate-900 border border-amber-500/40 text-center space-y-4 shadow-2xl">
              <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border border-amber-500/30 flex items-center justify-center mx-auto text-amber-400 text-2xl">
                ⚠️
              </div>
              <div>
                <h3 className="text-base font-black uppercase tracking-wider text-white">WebGL Context Required</h3>
                <p className="text-xs text-slate-400 mt-1.5 leading-relaxed">
                  The 3D procedural engine requires a WebGL-capable browser with hardware acceleration enabled to render Three.js PBR materials in real-time.
                </p>
              </div>
              <div className="p-3 rounded-xl bg-black/50 border border-white/10 text-left text-[11px] font-mono text-slate-300 space-y-1">
                <div className="text-amber-400 font-bold">Quick Resolution:</div>
                <div>• Open in Chrome, Edge, Safari, or Brave</div>
                <div>• Check: <span className="text-slate-100">chrome://settings/system</span> → Enable "Use hardware acceleration when available"</div>
                <div>• Direct URL: <span className="text-indigo-400">http://localhost:5173/?lab=3d</span></div>
              </div>
            </div>
          </div>
        )}

        {/* Orbit Instructions Badge */}
        <div className="absolute top-4 left-4 z-10 max-md:hidden pointer-events-none flex flex-col gap-1">
          <div className="px-3 py-1.5 rounded-lg bg-black/60 backdrop-blur-md border border-white/10 text-[10px] text-slate-400 font-mono flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>DRAG: ORBIT | SCROLL: ZOOM | RIGHT-CLICK: PAN</span>
          </div>
          {exportSuccessMsg && (
            <div className="px-3 py-2 rounded-lg bg-emerald-500/90 text-white font-bold text-xs shadow-xl animate-bounce">
              {exportSuccessMsg}
            </div>
          )}
        </div>

        {/* Floating Parameter Inspector Panel */}
        <aside className={`absolute z-10 overflow-y-auto bg-slate-900/95 backdrop-blur-xl border border-white/15 rounded-2xl shadow-2xl p-4 space-y-4 ${activeInspector === 'avatar'
          ? 'md:top-4 md:right-4 md:w-96 md:max-h-[calc(100%-2rem)] max-md:bottom-0 max-md:inset-x-0 max-md:h-[46%]'
          : 'top-4 right-4 w-80 sm:w-96 max-h-[calc(100%-2rem)]'}`}>
          
          {/* Avatar preview */}
          {activeInspector === 'avatar' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">💪</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      {legacy ? 'Tier comparison' : 'Continuous physique'}
                    </h2>
                    <span className="text-[10px] text-cyan-400 font-semibold">
                      {!legacy ? '21 muscle controls' : linkUpperLower || avatarStep === avatarLowerStep
                        ? `Step ${avatarStep}/10 — ${AVATAR_TIERS[avatarStep - 1]?.label}`
                        : `Upper S${avatarStep} · Legs S${avatarLowerStep}`}
                    </span>
                  </div>
                </div>
                {isAvatarLoading && (
                  <span className="text-[10px] font-mono text-amber-400 animate-pulse">Loading...</span>
                )}
              </div>

              {avatarError && <p role="alert" className="text-rose-300 text-xs">Could not load preview. {avatarError}</p>}
              <div className="flex items-center gap-1 text-[11px] font-semibold">
                {[false,true].map(value => <button key={String(value)} aria-pressed={legacy === value}
                  onClick={() => setLegacy(value)} className="flex-1 rounded-lg py-2 bg-white/5 aria-pressed:bg-cyan-700">
                  {value ? 'Old tiers' : 'Muscle sliders'}
                </button>)}
                <button className="rounded-lg bg-white/5 py-2 px-3" onClick={() => setPlainBackground(b => !b)}>
                  {plainBackground ? 'Show gym' : 'Hide gym'}
                </button>
              </div>

              {/* Gender Toggle */}
              <div className="grid grid-cols-2 gap-1.5">
                {['male', 'female'].map((g) => (
                  <button
                    key={g}
                    onClick={() => {
                      if (avatarGender === g) return;
                      setAvatarGender(g);
                      const defaults = g === 'female' ? DEFAULT_FEMALE_HEAD_CONFIG : DEFAULT_HEAD_CONFIG;
                      setHeadConfig(prev => ({ ...defaults, eyeColor: prev.eyeColor, hairColor: prev.hairColor }));
                    }}
                    className={`py-2 rounded-xl border text-xs font-bold uppercase tracking-wider transition-all cursor-pointer ${
                      avatarGender === g
                        ? 'bg-cyan-600 border-cyan-400 text-white shadow-md shadow-cyan-950'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {g === 'male' ? '♂ Male' : '♀ Female'}
                  </button>
                ))}
              </div>

              {!legacy ? <TrainingPreview preview={training}><MuscleControls scores={muscleScores} setScores={setMuscleScores} /></TrainingPreview> : <>
              {/* Link Toggle + Quick Mix Presets */}
              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="text-[11px] font-semibold text-slate-300">Mix Upper &amp; Legs</span>
                <button
                  onClick={() => {
                    const next = !linkUpperLower;
                    setLinkUpperLower(next);
                    if (next) setAvatarLowerStep(avatarStep);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                    !linkUpperLower
                      ? 'bg-emerald-600/80 border-emerald-400 text-white'
                      : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  {linkUpperLower ? 'Linked' : 'Independent'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-1">
                {[
                  { label: 'Balanced 5/5', u: 5, l: 5 },
                  { label: 'Upper 7 / Leg 3', u: 7, l: 3 },
                  { label: 'Upper 3 / Leg 7', u: 3, l: 7 },
                ].map((preset) => (
                  <button
                    key={preset.label}
                    onClick={() => {
                      setLinkUpperLower(false);
                      setAvatarStep(preset.u);
                      setAvatarLowerStep(preset.l);
                    }}
                    className="py-1.5 px-1 rounded-lg text-[10px] font-bold border bg-white/5 border-white/10 text-slate-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {/* Upper Body Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between items-center text-xs">
                  <span className="font-semibold text-slate-300">
                    {linkUpperLower ? 'Physique Tier' : 'Upper Body (Torso + Arms)'}
                  </span>
                  <span className="font-mono font-bold text-cyan-400">
                    S{avatarStep} / 10
                  </span>
                </div>
                <input
                  type="range"
                  min={1}
                  max={10}
                  step={1}
                  value={avatarStep}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setAvatarStep(val);
                    if (linkUpperLower) setAvatarLowerStep(val);
                  }}
                  className="w-full accent-cyan-500 cursor-pointer"
                />
                <div className="grid grid-cols-5 gap-1">
                  {AVATAR_TIERS.map((tier) => (
                    <button
                      key={`u-${tier.step}`}
                      onClick={() => {
                        setAvatarStep(tier.step);
                        if (linkUpperLower) setAvatarLowerStep(tier.step);
                      }}
                      className={`py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                        avatarStep === tier.step
                          ? 'bg-cyan-600 border-cyan-400 text-white shadow-md shadow-cyan-950'
                          : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                      }`}
                    >
                      S{tier.step}
                    </button>
                  ))}
                </div>
              </div>

              {/* Lower Body Slider (when Independent) */}
              {!linkUpperLower && (
                <div className="space-y-1.5 pt-1 border-t border-white/10">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-semibold text-slate-300">Lower Body (Legs)</span>
                    <span className="font-mono font-bold text-emerald-400">
                      S{avatarLowerStep} / 10
                    </span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={10}
                    step={1}
                    value={avatarLowerStep}
                    onChange={(e) => setAvatarLowerStep(Number(e.target.value))}
                    className="w-full accent-emerald-500 cursor-pointer"
                  />
                  <div className="grid grid-cols-5 gap-1">
                    {AVATAR_TIERS.map((tier) => (
                      <button
                        key={`l-${tier.step}`}
                        onClick={() => setAvatarLowerStep(tier.step)}
                        className={`py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                          avatarLowerStep === tier.step
                            ? 'bg-emerald-600 border-emerald-400 text-white shadow-md shadow-emerald-950'
                            : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                        }`}
                      >
                        S{tier.step}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1 text-[11px] text-slate-400">
                <div className="flex justify-between"><span>• Upper:</span> <span className="text-white font-semibold">S{avatarStep} · {AVATAR_TIERS[avatarStep - 1]?.label}</span></div>
                <div className="flex justify-between"><span>• Lower:</span> <span className="text-emerald-300 font-semibold">S{linkUpperLower ? avatarStep : avatarLowerStep} · {AVATAR_TIERS[(linkUpperLower ? avatarStep : avatarLowerStep) - 1]?.label}</span></div>
                <div className="flex justify-between"><span>• Combos:</span> <span className="text-cyan-400 font-mono">100 / gender (200 total)</span></div>
              </div>

              </>}

              {/* Unified Skin Tone Slider (Head + Body) */}
              <div className="pt-3 border-t border-white/10 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-300">Skin Tone (Head + Body)</span>
                  <span className="font-mono text-[10px] text-amber-300">
                    {Math.round(skinTone * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={1}
                  step={0.02}
                  value={skinTone}
                  onChange={(e) => setSkinTone(Number(e.target.value))}
                  className="w-full accent-amber-500 cursor-pointer"
                />
                <div className="flex items-center justify-between gap-1">
                  {SKIN_TONE_STOPS.map((stop) => (
                    <button
                      key={stop.label}
                      title={stop.label}
                      onClick={() => setSkinTone(stop.t)}
                      style={{ backgroundColor: stop.swatch }}
                      className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                        Math.abs(skinTone - stop.t) < 0.06 ? 'border-white scale-110' : 'border-white/20 hover:scale-105'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {/* MPFB2 (MakeHuman) 3D Head Builder */}
              <div className="pt-3 border-t border-white/10 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <span className="text-base">🧑</span>
                    <span className="text-xs font-black text-white uppercase tracking-wider">
                      Head Builder (MPFB2)
                    </span>
                  </div>
                  {legacy && <button
                    onClick={() => setHeadConfig((p) => ({ ...p, enabled: !p.enabled }))}
                    className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      headConfig.enabled
                        ? 'bg-violet-600 border-violet-400 text-white'
                        : 'bg-white/5 border-white/10 text-slate-400 hover:text-white'
                    }`}
                  >
                    {headConfig.enabled ? 'Head On' : 'Headless'}
                  </button>}
                </div>

                {(!legacy || headConfig.enabled) && (
                  <div className="space-y-3">
                    {/* Hairstyle Picker */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">Hairstyle</span>
                      <div className="grid grid-cols-3 gap-1">
                        {HAIR_STYLES_3D.map((hs) => (
                          <button
                            key={hs.id}
                            onClick={() => setHeadConfig((p) => ({ ...p, hairStyle: hs.id }))}
                            className={`py-1 px-1 rounded-lg text-[10px] font-bold border truncate transition-all cursor-pointer ${
                              headConfig.hairStyle === hs.id
                                ? 'bg-violet-600 border-violet-400 text-white'
                                : 'bg-white/5 border-white/10 text-slate-400 hover:text-white hover:bg-white/10'
                            }`}
                          >
                            {hs.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Hair Color Swatches */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">Hair &amp; Brow Color</span>
                      <div className="flex flex-wrap gap-1.5">
                        {HAIR_COLOR_PRESETS.map((c) => (
                          <button
                            key={c.hex}
                            title={c.name}
                            onClick={() => setHeadConfig((p) => ({ ...p, hairColor: c.hex }))}
                            style={{ backgroundColor: c.hex }}
                            className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                              headConfig.hairColor === c.hex ? 'border-white scale-110' : 'border-white/20 hover:scale-105'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {/* Eye Color Swatches */}
                    <div className="space-y-1">
                      <span className="text-[11px] font-semibold text-slate-300">Eye Color</span>
                      <div className="flex flex-wrap gap-1.5">
                        {EYE_COLOR_PRESETS.map((c) => (
                          <button
                            key={c.hex}
                            title={c.name}
                            onClick={() => setHeadConfig((p) => ({ ...p, eyeColor: c.hex }))}
                            style={{ backgroundColor: c.hex }}
                            className={`w-6 h-6 rounded-full border-2 transition-transform cursor-pointer ${
                              headConfig.eyeColor === c.hex ? 'border-white scale-110' : 'border-white/20 hover:scale-105'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    {legacy && <>
                    {/* Live Head Anchor Calibration (per model) */}
                    <div className="space-y-1.5 pt-2 border-t border-white/10">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-amber-300">
                          Align Head ({avatarGender === 'male' ? 'M' : 'F'} S{avatarStep})
                        </span>
                        <div className="flex gap-1">
                          <button
                            onClick={() => {
                              const key = `${avatarGender}:${avatarStep}`;
                              setCustomAnchors((p) => ({ ...p, [key]: { x: 0, y: 0, z: 0, scale: 1.0, cutDelta: 0 } }));
                            }}
                            className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-300 cursor-pointer"
                          >
                            Reset
                          </button>
                          <button
                            onClick={() => {
                              // Compute absolute cutY per calibrated model alongside offsets
                              const computedCutY = {};
                              Object.entries(customAnchors).forEach(([k, v]) => {
                                const [g, s] = k.split(':');
                                const raw = headControllerRef.current?.getRawAnchor?.(Number(s), g);
                                const baseY = raw?.y ?? (g === 'female' ? 1.498 : 1.630);
                                computedCutY[k] = +(baseY + (Number(v.cutDelta) || 0)).toFixed(4);
                              });
                              const payload = {
                                currentKey: `${avatarGender}:${avatarStep}`,
                                currentComputed: headControllerRef.current?.getComputedAnchor?.(),
                                offsets: customAnchors,
                                computedCutY,
                              };
                              navigator.clipboard?.writeText(JSON.stringify(payload, null, 2));
                              setCopiedAnchors(true);
                              setTimeout(() => setCopiedAnchors(false), 1800);
                            }}
                            className="px-2 py-0.5 rounded bg-amber-600/80 hover:bg-amber-500 text-[10px] font-bold text-white cursor-pointer"
                          >
                            {copiedAnchors ? 'Copied!' : 'Copy JSON'}
                          </button>
                        </div>
                      </div>
                      {(() => {
                        const key = `${avatarGender}:${avatarStep}`;
                        const cur = { x: 0, y: 0, z: 0, scale: 1.0, cutDelta: 0, ...(customAnchors[key] || {}) };
                        const update = (field, val) =>
                          setCustomAnchors((p) => ({
                            ...p,
                            [key]: { x: 0, y: 0, z: 0, scale: 1.0, cutDelta: 0, ...(p[key] || {}), [field]: val },
                          }));
                        return (
                          <div className="space-y-1">
                            {[
                              { f: 'cutDelta', lbl: 'Body Neck Cut (Lower)', min: -0.12, max: 0.0, step: 0.002 },
                              { f: 'y', lbl: 'Head Height (Y)', min: -0.12, max: 0.08, step: 0.002 },
                              { f: 'z', lbl: 'Front / Back (Z)', min: -0.08, max: 0.08, step: 0.002 },
                              { f: 'x', lbl: 'Left / Right (X)', min: -0.05, max: 0.05, step: 0.002 },
                              { f: 'scale', lbl: 'Head Scale', min: 0.80, max: 1.20, step: 0.01 },
                            ].map((sl) => (
                              <div key={sl.f} className="space-y-0.5">
                                <div className="flex justify-between text-[10px]">
                                  <span className="text-slate-400">{sl.lbl}</span>
                                  <span className="font-mono text-amber-300">
                                    {sl.f === 'scale' ? `${cur[sl.f].toFixed(2)}x` : `${(cur[sl.f] * 100).toFixed(1)} cm`}
                                  </span>
                                </div>
                                <input
                                  type="range"
                                  min={sl.min}
                                  max={sl.max}
                                  step={sl.step}
                                  value={cur[sl.f]}
                                  onChange={(e) => update(sl.f, Number(e.target.value))}
                                  className="w-full accent-amber-500 cursor-pointer h-1"
                                />
                              </div>
                            ))}
                          </div>
                        );
                      })()}
                    </div>

                    </>}
                    {/* Facial Morph Sliders */}
                    <div className="space-y-2 pt-1 border-t border-white/10">
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold text-slate-300">Face Morphs</span>
                        <div className="flex gap-1">
                          <button
                            onClick={() => {
                              const rand = {};
                              HEAD_MORPH_SLIDERS.forEach((s) => {
                                if (s.key === 'masculine') rand[s.key] = avatarGender === 'male' ? +(0.4 + Math.random() * 0.6).toFixed(2) : 0;
                                else if (s.key === 'feminine') rand[s.key] = avatarGender === 'female' ? +(0.5 + Math.random() * 0.5).toFixed(2) : 0;
                                else rand[s.key] = +(s.min + Math.random() * (s.max - s.min)).toFixed(2);
                              });
                              setHeadConfig((p) => ({ ...p, morphs: rand }));
                            }}
                            className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-cyan-300 cursor-pointer"
                          >
                            Random
                          </button>
                          <button
                            onClick={() => setHeadConfig((p) => ({
                              ...p,
                              morphs: {
                                ...DEFAULT_HEAD_CONFIG.morphs,
                                masculine: avatarGender === 'male' ? 0.65 : 0.0,
                                feminine: avatarGender === 'female' ? 0.8 : 0.0,
                              },
                            }))}
                            className="px-2 py-0.5 rounded bg-white/10 hover:bg-white/20 text-[10px] font-bold text-slate-300 cursor-pointer"
                          >
                            Reset
                          </button>
                        </div>
                      </div>
                      <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                        {HEAD_MORPH_SLIDERS.map((s) => (
                          <div key={s.key} className="space-y-0.5">
                            <div className="flex justify-between text-[10px]">
                              <span className="text-slate-400">{s.label}</span>
                              <span className="font-mono text-violet-300">{Number(headConfig.morphs[s.key] ?? 0).toFixed(2)}</span>
                            </div>
                            <input
                              type="range"
                              min={s.min}
                              max={s.max}
                              step={0.05}
                              value={headConfig.morphs[s.key] ?? 0}
                              onChange={(e) => {
                                const val = Number(e.target.value);
                                setHeadConfig((p) => ({
                                  ...p,
                                  morphs: { ...p.morphs, [s.key]: val },
                                }));
                              }}
                              className="w-full accent-violet-500 cursor-pointer h-1"
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: FULL GYM ROOM */}
          {activeInspector === 'room' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🏠</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      Full Home Gym Room
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      8.4m x 6.6m Architectural Studio
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2 text-xs">
                <div className="text-[11px] font-bold text-slate-200">Active Gym Room Stations:</div>
                <div className="space-y-1 text-[11px] text-slate-400">
                  <div className="flex justify-between"><span>• Power Squat Cage:</span> <span className="text-amber-400 font-bold">{squatWeight} kg</span></div>
                  <div className="flex justify-between"><span>• Deadlift Platform:</span> <span className="text-emerald-400 font-bold">{deadliftWeight} kg</span></div>
                  <div className="flex justify-between"><span>• Bench Press Station:</span> <span className="text-red-400 font-bold">{benchWeight} kg</span></div>
                  <div className="flex justify-between"><span>• FID Adjustable Bench:</span> <span className="text-indigo-400 font-bold">{benchInclineDeg}° Incline</span></div>
                  <div className="flex justify-between"><span>• 2-Tier DB Rack:</span> <span className="text-orange-400 font-bold">10 Matched Pairs</span></div>
                </div>
              </div>

              {/* Lighting Theme */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 block">
                  Studio Atmosphere:
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  {LIGHTING_PRESETS.map((lp) => (
                    <button
                      key={lp.id}
                      onClick={() => setLightingPreset(lp.id)}
                      className={`py-2 px-1 rounded-xl border text-[10px] font-bold transition-all cursor-pointer ${
                        lightingPreset === lp.id
                          ? 'bg-blue-600 border-blue-400 text-white shadow-md shadow-blue-950'
                          : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      {lp.name}
                    </button>
                  ))}
                </div>
              </div>

              {/* Export Full Room Button */}
              <button
                onClick={() => handleExportGLB('room')}
                disabled={isExporting}
                className="w-full py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-bold text-xs uppercase tracking-wider flex items-center justify-center gap-1.5 shadow-md shadow-blue-900/40 cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Export Entire Room (.glb)</span>
              </button>

              {/* Mobile Draw-Call Batching Optimizer */}
              <div className="p-3 rounded-xl bg-blue-950/40 border border-blue-500/30 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-blue-300">Mobile Draw-Call Optimizer</span>
                  <span className="text-[10px] text-blue-400 font-mono">TBDR GPU</span>
                </div>
                <p className="text-[10px] text-slate-400 leading-relaxed">
                  Batches all static gym equipment sharing materials into single merged geometries for mobile 60 FPS.
                </p>
                {mobileDrawCalls ? (
                  <div className="p-2 rounded-lg bg-black/40 text-[10px] font-mono text-emerald-400 flex justify-between">
                    <span>Draw Calls:</span>
                    <span className="font-bold">{mobileDrawCalls.initial} → {mobileDrawCalls.optimized} calls</span>
                  </div>
                ) : (
                  <button
                    onClick={handleOptimizeMobileDrawCalls}
                    className="w-full py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-bold text-[10px] uppercase tracking-wider transition-all cursor-pointer"
                  >
                    Batch & Merge Equipment Meshes
                  </button>
                )}
              </div>
            </div>
          )}

          {/* TAB: SQUAT CAGE */}
          {activeInspector === 'squat' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🏋️</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      Power Squat Cage
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      Westside Spacing + Lock-Jaw Collars
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-red-500/20 text-red-400 border border-red-500/30">
                  {squatWeight} KG
                </span>
              </div>

              {/* Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-semibold text-slate-300">
                  <span>Squat PR Load:</span>
                  <span className="text-amber-400 font-bold">{squatWeight} kg ({(squatWeight * 2.20462).toFixed(1)} lbs)</span>
                </div>
                <input
                  type="range"
                  min="60"
                  max="380"
                  step="2.5"
                  value={squatWeight}
                  onChange={(e) => setSquatWeight(parseFloat(e.target.value))}
                  className="w-full accent-red-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[9px] text-slate-500 font-mono">
                  <span>60kg</span>
                  <span>165kg (Default)</span>
                  <span>260kg</span>
                  <span>380kg</span>
                </div>
              </div>

              {/* Presets */}
              <div className="grid grid-cols-4 gap-1.5">
                {[100, 140, 165, 180, 220, 260, 300, 340].map((w) => (
                  <button
                    key={w}
                    onClick={() => setSquatWeight(w)}
                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      squatWeight === w
                        ? 'bg-red-600 border-red-400 text-white shadow-md'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {w} KG
                  </button>
                ))}
              </div>

              {/* Plates */}
              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2">
                <div className="text-[11px] font-bold text-slate-300">Plate Breakdown ({squatPlateBreakdown.length} per sleeve):</div>
                <div className="flex flex-wrap gap-1.5">
                  {squatPlateBreakdown.map((s, idx) => (
                    <div key={idx} className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 border border-white/20 text-white">
                      {s.weight} kg
                    </div>
                  ))}
                </div>
                <div className="text-[9px] text-slate-400 font-mono pt-1 border-t border-white/5">
                  Features: 75x75mm 11-ga uprights, sandwich J-cups, pull-up bar, storage horns
                </div>
              </div>
            </div>
          )}

          {/* TAB: DEADLIFT PLATFORM */}
          {activeInspector === 'deadlift' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">💥</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      Deadlift Platform
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      Varnished Oak + Crumb Rubber Drop Zones
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                  {deadliftWeight} KG
                </span>
              </div>

              {/* Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-semibold text-slate-300">
                  <span>Deadlift Target:</span>
                  <span className="text-emerald-400 font-bold">{deadliftWeight} kg ({(deadliftWeight * 2.20462).toFixed(1)} lbs)</span>
                </div>
                <input
                  type="range"
                  min="60"
                  max="420"
                  step="2.5"
                  value={deadliftWeight}
                  onChange={(e) => setDeadliftWeight(parseFloat(e.target.value))}
                  className="w-full accent-emerald-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[9px] text-slate-500 font-mono">
                  <span>60kg</span>
                  <span>205kg (Default)</span>
                  <span>300kg</span>
                  <span>420kg</span>
                </div>
              </div>

              {/* Presets */}
              <div className="grid grid-cols-4 gap-1.5">
                {[140, 180, 205, 220, 260, 300, 340, 380].map((w) => (
                  <button
                    key={w}
                    onClick={() => setDeadliftWeight(w)}
                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      deadliftWeight === w
                        ? 'bg-emerald-600 border-emerald-400 text-white shadow-md'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {w} KG
                  </button>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2">
                <div className="text-[11px] font-bold text-slate-300">Plates per sleeve:</div>
                <div className="flex flex-wrap gap-1.5">
                  {deadliftPlateBreakdown.map((s, idx) => (
                    <div key={idx} className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 border border-white/20 text-emerald-300">
                      {s.weight} kg
                    </div>
                  ))}
                </div>
                <div className="text-[9px] text-slate-400 font-mono pt-1 border-t border-white/5">
                  Platform: 8ft x 6ft (2.44m x 1.83m) with 50mm perimeter steel tube & gussets
                </div>
              </div>
            </div>
          )}

          {/* TAB: ADJUSTABLE FID BENCH */}
          {activeInspector === 'adjBench' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">📐</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      FID Adjustable Bench
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      Articulated Backrest & Support Strut
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-indigo-500/20 text-indigo-400 border border-indigo-500/30">
                  {benchInclineDeg}°
                </span>
              </div>

              {/* Incline Slider */}
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-semibold text-slate-300">
                  <span>Backrest Incline Angle:</span>
                  <span className="text-indigo-400 font-bold">{benchInclineDeg}°</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="85"
                  step="5"
                  value={benchInclineDeg}
                  onChange={(e) => setBenchInclineDeg(parseInt(e.target.value, 10))}
                  className="w-full accent-indigo-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
                <div className="flex justify-between text-[9px] text-slate-500 font-mono">
                  <span>0° (Flat)</span>
                  <span>30° (Incline)</span>
                  <span>45°</span>
                  <span>85° (Military)</span>
                </div>
              </div>

              {/* Angle Presets */}
              <div className="grid grid-cols-4 gap-1.5">
                {[0, 15, 30, 35, 45, 60, 75, 85].map((ang) => (
                  <button
                    key={ang}
                    onClick={() => setBenchInclineDeg(ang)}
                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      benchInclineDeg === ang
                        ? 'bg-indigo-600 border-indigo-400 text-white shadow-md'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {ang}°
                  </button>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-1 text-[10px] font-mono text-slate-300">
                <div className="text-indigo-400 font-bold">Trigonometric Strut Kinematics:</div>
                <div>• Pivot Height: 410mm</div>
                <div>• Laser-Cut Ladder Rail: 460mm stroke</div>
                <div>• Seat Pivot: Synchronized 12° anti-slide tilt</div>
              </div>
            </div>
          )}

          {/* TAB: BENCH PRESS STATION */}
          {activeInspector === 'bench' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🏆</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      Olympic Bench Press
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      Standard 20kg IPF Bar + Dynamic Plate Stack
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-400 border border-amber-500/30">
                  {benchWeight} KG
                </span>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] font-semibold text-slate-300">
                  <span>Bench PR Load:</span>
                  <span className="text-amber-400 font-bold">{benchWeight} kg ({(benchWeight * 2.20462).toFixed(1)} lbs)</span>
                </div>
                <input
                  type="range"
                  min="20"
                  max="320"
                  step="2.5"
                  value={benchWeight}
                  onChange={(e) => setBenchWeight(parseFloat(e.target.value))}
                  className="w-full accent-amber-500 h-2 bg-slate-800 rounded-lg cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {[60, 100, 140, 180, 220, 260, 300].map((w) => (
                  <button
                    key={w}
                    onClick={() => setBenchWeight(w)}
                    className={`py-1.5 rounded-lg text-[10px] font-bold border transition-all cursor-pointer ${
                      benchWeight === w
                        ? 'bg-amber-600 border-amber-400 text-white shadow-md'
                        : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    {w} KG
                  </button>
                ))}
              </div>

              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2">
                <div className="text-[11px] font-bold text-slate-300">Plates per sleeve ({benchPlateBreakdown.length}):</div>
                <div className="flex flex-wrap gap-1.5">
                  {benchPlateBreakdown.map((s, idx) => (
                    <div key={idx} className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-800 border border-white/20 text-amber-300">
                      {s.weight} kg
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* TAB: DUMBBELLS */}
          {activeInspector === 'dumbbells' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🦾</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      Commercial DB Rack
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      2-Tier Angled Saddles + Matched Pairs
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-3 rounded-xl bg-black/40 border border-white/10 space-y-2 text-xs">
                <div className="text-[11px] font-bold text-slate-200">Populated Weight Tiers:</div>
                <div className="text-[10px] font-mono text-slate-300 space-y-1">
                  <div>• Top Tier: 5, 7.5, 10, 12.5, 15 kg pairs</div>
                  <div>• Bottom Tier: 20, 25, 30, 35, 40 kg pairs</div>
                  <div>• Steel Saddle Trays with UHMW Rubber Liners</div>
                  <div>• Stamped Weight Caps Facing Forward (+Z)</div>
                </div>
              </div>
            </div>
          )}

          {/* TAB: BELT */}
          {activeInspector === 'belt' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-xl">🎗️</span>
                  <div>
                    <h2 className="text-sm font-black text-white uppercase tracking-wider">
                      Powerlifting Belt
                    </h2>
                    <span className="text-[10px] text-slate-400">
                      Spline-Swept Elliptical Waist Wrap
                    </span>
                  </div>
                </div>
                <span className="text-xs font-mono font-black px-2.5 py-1 rounded-lg bg-purple-500/20 text-purple-400 border border-purple-500/30">
                  {(beltThickness * 1000).toFixed(0)} MM
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setBeltThickness(0.010)}
                  className={`py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    beltThickness === 0.010
                      ? 'bg-purple-600 border-purple-400 text-white shadow-md'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  10mm Supple
                </button>
                <button
                  onClick={() => setBeltThickness(0.013)}
                  className={`py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                    beltThickness === 0.013
                      ? 'bg-purple-600 border-purple-400 text-white shadow-md'
                      : 'bg-white/5 border-white/10 text-slate-300 hover:bg-white/10'
                  }`}
                >
                  13mm Competition
                </button>
              </div>

              <div className="space-y-1.5">
                <label className="text-[11px] font-semibold text-slate-300 block">Leather Color:</label>
                <div className="grid grid-cols-3 gap-1.5">
                  {BELT_COLOR_PRESETS.map((color) => (
                    <button
                      key={color.name}
                      onClick={() => setBeltColorHex(color.val)}
                      className={`p-1.5 rounded-lg border flex items-center gap-1.5 text-[10px] font-medium transition-all cursor-pointer ${
                        beltColorHex === color.val
                          ? 'border-white bg-white/20 text-white shadow-md'
                          : 'border-white/10 bg-white/5 text-slate-300 hover:bg-white/10'
                      }`}
                    >
                      <span className="w-3.5 h-3.5 rounded-full border border-white/30" style={{ backgroundColor: color.hex }} />
                      <span className="truncate">{color.name.split(' ')[0]}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

        </aside>
      </div>
    </div>
  );
}
