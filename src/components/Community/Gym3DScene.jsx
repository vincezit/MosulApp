import { fitLens, getCameraPose } from '../../avatar/gymCamera.js';
/**
 * Gym3DScene.jsx
 * Production mobile-friendly 3D Gym canvas component.
 *
 * Strict WebGL lifecycle:
 * - Zero GPU/CPU overhead when `isActive` is false or unmounted
 *   (immediately cancels RAF, disposes renderer, geometries, materials,
 *   textures, steppedAvatarLoader, headBuilderLoader, and removes canvas).
 * - Pixel ratio capped at 1.75 for smooth mobile frame rates.
 * - Barbells (Squat, Bench, Deadlift) & Dumbbell Rack are strictly read-only
 *   and locked to `gymProfile.provenMaxes`.
 * - Wall trophies (Player Rank Poster, 3D League Standing Medal, PR Chalkboard)
 *   update dynamically from `gymProfile`.
 */

import React, { useEffect, useRef, useState } from 'react';
import { batchEquipment } from '../../avatar/batchEquipment.js';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import {
  ProceduralMaterialRegistry,
  createBenchStationWithLoad,
  createSquatRackWithBarbell,
  createDeadliftPlatformWithBarbell,
  createAdjustableBench,
  createGymRoomEnvironment,
  extendRegistryWithRoomMaterials,
  updateGymWallTrophies,
  updateDumbbellRackMax,
} from '../../avatar/gym_asset_pipeline.js';
import { addGymLighting } from '../../avatar/gymLighting.js';
import { createContinuousAvatarController } from '../../avatar/continuousAvatarLoader.js';
import {
  DEFAULT_HEAD_CONFIG,
  DEFAULT_FEMALE_HEAD_CONFIG,
} from '../../avatar/headBuilderLoader.js';

function safeBarbellWeightKg(kg) {
  const n = Number(kg) || 0;
  return n >= 20 ? n : 20;
}

function normalizeHeadConfig(raw, gender = 'male') {
  const isFemale = gender === 'female';
  const baseDefault = isFemale ? DEFAULT_FEMALE_HEAD_CONFIG : DEFAULT_HEAD_CONFIG;
  const cfg = raw && typeof raw === 'object' ? raw : {};
  const rawMorphs = cfg.morphs && typeof cfg.morphs === 'object' ? cfg.morphs : {};
  return { ...baseDefault, ...cfg, morphs: { ...baseDefault.morphs, ...rawMorphs } };
}

function disposeGroupGeometries(group) {
  if (!group) return;
  while (group.children.length > 0) {
    const child = group.children[0];
    child.traverse((node) => {
      if (node.isInstancedMesh) node.dispose();
      if (node.isMesh && node.geometry) {
        node.geometry.dispose();
      }
    });
    group.remove(child);
  }
}

function disposeFullScene(scene, registry) {
  const disposedGeometries = new Set();
  const disposedMaterials = new Set();
  const disposedTextures = new Set();

  const disposeTexture = (tex) => {
    if (tex && typeof tex.dispose === 'function' && !disposedTextures.has(tex)) {
      disposedTextures.add(tex);
      tex.dispose();
    }
  };

  const disposeMaterial = (mat) => {
    if (!mat || disposedMaterials.has(mat)) return;
    disposedMaterials.add(mat);
    const texKeys = [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'aoMap',
      'bumpMap',
      'emissiveMap',
      'alphaMap',
      'envMap',
    ];
    for (const key of texKeys) {
      if (mat[key]) disposeTexture(mat[key]);
    }
    if (typeof mat.dispose === 'function') {
      mat.dispose();
    }
  };

  if (scene) {
    scene.traverse((node) => {
      if (node.isInstancedMesh) node.dispose();
      if (node.isMesh || node.isInstancedMesh) {
        if (node.geometry && !disposedGeometries.has(node.geometry)) {
          disposedGeometries.add(node.geometry);
          node.geometry.dispose();
        }
        if (node.material) {
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          mats.forEach(disposeMaterial);
        }
      }
    });
    scene.clear();
  }

  if (registry) {
    if (registry.materials) {
      Object.values(registry.materials).forEach(disposeMaterial);
    }
    if (registry.cache instanceof Map) {
      for (const val of registry.cache.values()) {
        if (val?.isTexture) disposeTexture(val);
        else if (val?.isMaterial) disposeMaterial(val);
      }
      registry.cache.clear();
    }
    disposeTexture(registry.knurlBump);
    disposeTexture(registry.ironNoiseBump);
    disposeTexture(registry.leatherBump);
  }
}

export default function Gym3DScene({
  gymProfile = null,
  visitorProfile = null,
  isActive = true,
  cameraMode = 'gym',
  headConfigOverride = null,
  skinToneOverride = null,
  genderOverride = null,
  onReady = null,
}) {
  const mountRef = useRef(null);
  const sceneRef = useRef(null);
  const portraitRef = useRef(null);
  const rendererRef = useRef(null);
  const cameraRef = useRef(null);
  const controlsRef = useRef(null);
  const registryRef = useRef(null);
  const animFrameIdRef = useRef(null);
  const flyFrameIdRef = useRef(null);
  const requestRenderRef = useRef(null);

  const roomGroupRef = useRef(null);
  const squatGroupRef = useRef(null);
  const deadliftGroupRef = useRef(null);
  const benchGroupRef = useRef(null);
  const dbRackGroupRef = useRef(null);
  const adjBenchGroupRef = useRef(null);
  const avatarGroupRef = useRef(null);
  const avatarControllerRef = useRef(null);
  const visitorGroupRef = useRef(null);
  const visitorControllerRef = useRef(null);

  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;

  const [isSceneReady, setIsSceneReady] = useState(false);
  const [isAvatarLoading, setIsAvatarLoading] = useState(false);
  const [webglError, setWebglError] = useState(null);

  // Derived effective values (read-only proven maxes + optional live face overrides)
  const effectiveUpperStep = Math.min(10, Math.max(1, Math.round(gymProfile?.upperStep ?? 3)));
  const effectiveLowerStep = Math.min(10, Math.max(1, Math.round(gymProfile?.lowerStep ?? 3)));
  const effectiveGender = (genderOverride ?? gymProfile?.gender) === 'female' ? 'female' : 'male';
  const effectiveSkinTone = Math.max(
    0,
    Math.min(1, Number(skinToneOverride ?? gymProfile?.skinTone ?? 0.36))
  );
  const effectiveHeadConfig = normalizeHeadConfig(headConfigOverride ?? gymProfile?.headConfig, effectiveGender);

  const hasVisitor = Boolean(visitorProfile && gymProfile?.isSelf === false);
  const visitorUpperStep = Math.min(10, Math.max(1, Math.round(visitorProfile?.upperStep ?? 3)));
  const visitorLowerStep = Math.min(10, Math.max(1, Math.round(visitorProfile?.lowerStep ?? 3)));
  const visitorGender = visitorProfile?.gender === 'female' ? 'female' : 'male';
  const visitorSkinTone = Math.max(0, Math.min(1, Number(visitorProfile?.skinTone ?? 0.36)));
  const visitorHeadConfig = normalizeHeadConfig(visitorProfile?.headConfig, visitorGender);

  const squatKg = safeBarbellWeightKg(gymProfile?.provenMaxes?.squatKg);
  const benchKg = safeBarbellWeightKg(gymProfile?.provenMaxes?.benchKg);
  const deadliftKg = safeBarbellWeightKg(gymProfile?.provenMaxes?.deadliftKg);
  const maxDumbbellKg = Number(gymProfile?.provenMaxes?.maxDumbbellKg) || 0;

  const rankId = gymProfile?.rank?.id ?? '';
  const rankName = gymProfile?.rank?.name ?? '';
  const rankImageUrl = gymProfile?.rank?.imageUrl ?? '';
  const leagueTierName = gymProfile?.league?.tierName ?? '';
  const leagueStanding = gymProfile?.league?.standing ?? 0;
  const leagueColorHex = gymProfile?.league?.colorHex ?? '#eab308';
  const displayName = gymProfile?.displayName ?? '';

  // Keep latest values in a ref for initial mount setup
  const initialPropsRef = useRef(null);
  initialPropsRef.current = { effectiveGender, cameraMode, hasVisitor };

  // --------------------------------------------------------------------------
  // Strict Lifecycle: Mount & Dispose Three.js WebGL Scene strictly on `isActive`
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isActive) {
      setIsSceneReady(false);
      return undefined;
    }

    const container = mountRef.current;
    if (!container) return undefined;

    let cancelled = false;
    setWebglError(null);

    const width = container.clientWidth || window.innerWidth || 390;
    const height = container.clientHeight || window.innerHeight || 640;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0e1014);
    scene.fog = new THREE.FogExp2(0x0e1014, 0.018);
    sceneRef.current = scene;

    const initPose = getCameraPose(initialPropsRef.current.cameraMode, initialPropsRef.current.effectiveGender, hasVisitor);
    const camera = new THREE.PerspectiveCamera(42, width / height, 0.1, 45);
    fitLens(camera, initialPropsRef.current.cameraMode, hasVisitor, height);
    camera.position.set(...initPose.cam);
    cameraRef.current = camera;

    const mobile = matchMedia('(pointer: coarse)').matches || width < 600;
    const pixelRatio = (w, h) => Math.min(devicePixelRatio || 1, 1.75,
      Math.sqrt((mobile ? 700000 : 2400000) / (w * h)));
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance',
      });
      renderer.setSize(width, height);
      renderer.setPixelRatio(pixelRatio(width, height));
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.1;
      renderer.localClippingEnabled = true;
      rendererRef.current = renderer;
    } catch (err) {
      console.warn('Gym3DScene WebGL initialization failed:', err);
      setWebglError(err?.message || 'Unable to start 3D view on this device.');
      return undefined;
    }

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(...initPose.target);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minPolarAngle = 0.22;
    controls.maxPolarAngle = Math.PI / 2 - 0.04;
    controls.minAzimuthAngle = -0.45;
    controls.maxAzimuthAngle = Math.PI / 2 + 0.30;
    controls.minDistance = 0.45;
    controls.maxDistance = 8.8;
    controls.update();
    controlsRef.current = controls;

    // Cancel camera fly animation immediately when user touches/drags
    const handleControlStart = () => {
      if (flyFrameIdRef.current) {
        cancelAnimationFrame(flyFrameIdRef.current);
        flyFrameIdRef.current = null;
      }
    };
    controls.addEventListener('start', handleControlStart);

    const lightPortrait = addGymLighting(scene, mobile ? 1024 : 2048);

    // Material Registry
    const registry = new ProceduralMaterialRegistry();
    extendRegistryWithRoomMaterials(registry);
    registryRef.current = registry;

    // 1. Room Shell (6.2m x 5.2m x 2.75m)
    const roomGroup = new THREE.Group();
    roomGroup.name = 'RoomShellAnchor';
    scene.add(roomGroup);
    roomGroupRef.current = roomGroup;
    const roomMesh = createGymRoomEnvironment(6.2, 5.2, 2.75, registry, () => requestRenderRef.current?.());
    roomGroup.add(roomMesh);

    // 2. Squat Rack Anchor
    const squatGroup = new THREE.Group();
    squatGroup.name = 'SquatRackAnchor';
    squatGroup.position.set(-1.85, 0, -1.70);
    scene.add(squatGroup);
    squatGroupRef.current = squatGroup;

    // 3. Deadlift Platform Anchor
    const deadliftGroup = new THREE.Group();
    deadliftGroup.name = 'DeadliftPlatformAnchor';
    deadliftGroup.rotation.y = Math.PI / 2;
    deadliftGroup.position.set(-2.05, 0, 0.65);
    scene.add(deadliftGroup);
    deadliftGroupRef.current = deadliftGroup;

    // 4. Dumbbell Rack Anchor (Back-Right below Trophy Wall)
    const dbRackGroup = new THREE.Group();
    dbRackGroup.name = 'DumbbellRackAnchor';
    dbRackGroup.position.set(1.55, 0, -2.12);
    scene.add(dbRackGroup);
    dbRackGroupRef.current = dbRackGroup;

    // 5. Articulated Adjustable Bench Anchor
    const adjBenchGroup = new THREE.Group();
    adjBenchGroup.name = 'AdjustableBenchAnchor';
    adjBenchGroup.position.set(1.55, 0, -0.82);
    scene.add(adjBenchGroup);
    adjBenchGroupRef.current = adjBenchGroup;
    adjBenchGroup.add(createAdjustableBench({ backrestAngleDeg: 35, seatAngleDeg: 12 }, registry));

    // 6. Olympic Bench Station Anchor
    const benchGroup = new THREE.Group();
    benchGroup.name = 'BenchStationAnchor';
    benchGroup.position.set(-0.45, 0, 1.40);
    scene.add(benchGroup);
    benchGroupRef.current = benchGroup;

    const roomBackground = scene.background;
    let portraitBackground;
    const setPieces = [roomGroup, squatGroup, deadliftGroup, dbRackGroup, adjBenchGroup, benchGroup];
    portraitRef.current = portrait => {
      lightPortrait(portrait);
      for (const group of setPieces) group.visible = !portrait;
      if (portrait && !portraitBackground) {
        const panel = document.createElement('canvas');
        panel.width = panel.height = 128;
        const ctx = panel.getContext('2d');
        const wash = ctx.createRadialGradient(64, 42, 0, 64, 42, 76);
        wash.addColorStop(0, '#58616c');
        wash.addColorStop(.65, '#242932');
        wash.addColorStop(1, '#10131a');
        ctx.fillStyle = wash;
        ctx.fillRect(0,0,128,128);
        portraitBackground = new THREE.CanvasTexture(panel);
        portraitBackground.colorSpace = THREE.SRGBColorSpace;
      }
      scene.background = portrait ? portraitBackground : roomBackground;
      requestRenderRef.current?.(true);
    };

    // 7. Continuous avatar
    const avatarGroup = new THREE.Group();
    avatarGroup.name = 'GymAvatarAnchor';
    avatarGroup.position.set(hasVisitor ? 0.48 : 0.75, 0, hasVisitor ? 0.14 : 0.15);
    avatarGroup.rotation.y = hasVisitor ? 0.18 : 0.25;
    scene.add(avatarGroup);
    avatarGroupRef.current = avatarGroup;

    avatarControllerRef.current = createContinuousAvatarController(avatarGroup);

    // 7b. Optional Visitor Avatar Anchor (stands right next to host when visiting a friend's gym)
    const visitorGroup = new THREE.Group();
    visitorGroup.name = 'VisitorAvatarAnchor';
    visitorGroup.position.set(1.28, 0, 0.22);
    visitorGroup.rotation.y = -0.18;
    scene.add(visitorGroup);
    visitorGroupRef.current = visitorGroup;

    // Demand-driven Render Loop (0 fps when idle -> massive mobile battery & GPU savings!)
    // Guard against re-entrant 'change' events from controls.update() to prevent exponential RAF duplication.
    let isInRenderFrame = false;
    const renderFrame = () => {
      animFrameIdRef.current = null;
      if (cancelled) return;
      isInRenderFrame = true;
      const moved = controls.update();
      isInRenderFrame = false;
      renderer.render(scene, camera);
      // Keep coasting only while OrbitControls damping is still settling
      if (moved) {
        requestRender(false);
      }
    };
    const requestRender = (updateShadows = false) => {
      if (updateShadows === true) {
        renderer.shadowMap.needsUpdate = true;
      }
      if (cancelled || isInRenderFrame || animFrameIdRef.current !== null) return;
      animFrameIdRef.current = requestAnimationFrame(renderFrame);
    };
    const handleControlChange = () => requestRender(false);
    requestRenderRef.current = requestRender;
    controls.addEventListener('change', handleControlChange);
    requestRender(true);

    // Responsive ResizeObserver
    const resizeObserver = new ResizeObserver(() => {
      if (cancelled || !container || !renderer || !camera) return;
      const w = container.clientWidth;
      const h = container.clientHeight;
      if (w === 0 || h === 0) return;
      camera.aspect = w / h;
      const current = initialPropsRef.current;
      fitLens(camera, current.cameraMode, current.hasVisitor, h);
      renderer.setDrawingBufferSize(w, h, pixelRatio(w, h));
      renderer.domElement.style.width = w + 'px';
      renderer.domElement.style.height = h + 'px';
      requestRender();
    });
    resizeObserver.observe(container);

    return () => {
      cancelled = true;
      requestRenderRef.current = null;
      if (animFrameIdRef.current) {
        cancelAnimationFrame(animFrameIdRef.current);
        animFrameIdRef.current = null;
      }
      if (flyFrameIdRef.current) {
        cancelAnimationFrame(flyFrameIdRef.current);
        flyFrameIdRef.current = null;
      }
      resizeObserver.disconnect();
      controls.removeEventListener('start', handleControlStart);
      controls.removeEventListener('change', handleControlChange);

      avatarControllerRef.current?.dispose();
      avatarControllerRef.current = null;
      visitorControllerRef.current?.dispose();
      visitorControllerRef.current = null;

      controls.dispose();
      controlsRef.current = null;

      portraitRef.current = null;
      portraitBackground?.dispose();
      disposeFullScene(scene, registry);
      sceneRef.current = null;
      registryRef.current = null;
      roomGroupRef.current = null;
      squatGroupRef.current = null;
      deadliftGroupRef.current = null;
      benchGroupRef.current = null;
      dbRackGroupRef.current = null;
      adjBenchGroupRef.current = null;
      avatarGroupRef.current = null;
      visitorGroupRef.current = null;

      renderer.dispose();
      if (container.contains(renderer.domElement)) {
        container.removeChild(renderer.domElement);
      }
      rendererRef.current = null;
      cameraRef.current = null;
      setIsSceneReady(false);
    };
  }, [isActive]);

  // --------------------------------------------------------------------------
  // Sync Read-Only Proven Max Equipment
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isActive || !squatGroupRef.current || !registryRef.current) return;
    disposeGroupGeometries(squatGroupRef.current);
    squatGroupRef.current.add(createSquatRackWithBarbell(squatKg, registryRef.current));
    batchEquipment(squatGroupRef.current);
    requestRenderRef.current?.(true);
  }, [isActive, squatKg]);

  useEffect(() => {
    if (!isActive || !deadliftGroupRef.current || !registryRef.current) return;
    disposeGroupGeometries(deadliftGroupRef.current);
    deadliftGroupRef.current.add(createDeadliftPlatformWithBarbell(deadliftKg, registryRef.current));
    batchEquipment(deadliftGroupRef.current);
    requestRenderRef.current?.(true);
  }, [isActive, deadliftKg]);

  useEffect(() => {
    if (!isActive || !benchGroupRef.current || !registryRef.current) return;
    disposeGroupGeometries(benchGroupRef.current);
    benchGroupRef.current.add(createBenchStationWithLoad(benchKg, registryRef.current));
    batchEquipment(benchGroupRef.current);
    requestRenderRef.current?.(true);
  }, [isActive, benchKg]);

  useEffect(() => {
    if (!isActive || !dbRackGroupRef.current || !registryRef.current) return;
    batchEquipment(updateDumbbellRackMax(dbRackGroupRef.current, registryRef.current, maxDumbbellKg));
    requestRenderRef.current?.(true);
  }, [isActive, maxDumbbellKg]);

  // --------------------------------------------------------------------------
  // Sync Wall Trophies (Rank Poster, 3D League Medal, PR Chalkboard)
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isActive || !roomGroupRef.current || !registryRef.current) return;
    updateGymWallTrophies(roomGroupRef.current, registryRef.current, {
      rank: { id: rankId, name: rankName, imageUrl: rankImageUrl },
      league: { tierName: leagueTierName, standing: leagueStanding, colorHex: leagueColorHex },
      provenMaxes: {
        squatKg: gymProfile?.provenMaxes?.squatKg ?? 0,
        benchKg: gymProfile?.provenMaxes?.benchKg ?? 0,
        deadliftKg: gymProfile?.provenMaxes?.deadliftKg ?? 0,
        maxDumbbellKg,
      },
      displayName,
    }, () => requestRenderRef.current?.());
    requestRenderRef.current?.(true);
  }, [
    isActive,
    rankId,
    rankName,
    rankImageUrl,
    leagueTierName,
    leagueStanding,
    leagueColorHex,
    squatKg,
    benchKg,
    deadliftKg,
    maxDumbbellKg,
    displayName,
  ]);

  // --------------------------------------------------------------------------
  // The same effect handles initial loading, live drafts, cancellation and refreshed scores.
  const hostKey = JSON.stringify({
    gender: effectiveGender, upperStep: effectiveUpperStep, lowerStep: effectiveLowerStep,
    skinTone: effectiveSkinTone, headConfig: effectiveHeadConfig, hypertrophy: gymProfile?.hypertrophy,
  });
  const guestKey = hasVisitor && JSON.stringify({
    gender: visitorGender, upperStep: visitorUpperStep, lowerStep: visitorLowerStep,
    skinTone: visitorSkinTone, headConfig: visitorHeadConfig, hypertrophy: visitorProfile.hypertrophy,
  });
  useEffect(() => {
    const host = avatarControllerRef.current;
    if (!isActive || !host) return;
    let active = true;
    const timer = setTimeout(() => { if (active) setIsAvatarLoading(true); }, 180);
    host.update(JSON.parse(hostKey)).then(() => {
      if (!active) return;
      setWebglError(null);
      requestRenderRef.current?.(true);
    }).catch(() => {
      if (active) setWebglError('Could not load the gym character. Reopen My Gym to retry.');
    }).finally(() => {
      clearTimeout(timer);
      if (!active) return;
      setIsAvatarLoading(false);
      setIsSceneReady(true);
      onReadyRef.current?.();
    });
    return () => { active = false; clearTimeout(timer); };
  }, [isActive, hostKey]);

  useEffect(() => {
    const anchor = avatarGroupRef.current;
    if (!isActive || !anchor || !visitorGroupRef.current) return;
    anchor.position.set(guestKey ? .36 : .75, 0, guestKey ? .14 : .15);
    anchor.rotation.y = guestKey ? .18 : .25;
    // Keep the bench sleeve out of the side-by-side body camera.
    if (benchGroupRef.current) benchGroupRef.current.position.x = guestKey ? -1.05 : -.45;
    if (!guestKey) {
      visitorControllerRef.current?.dispose();
      visitorControllerRef.current = null;
      requestRenderRef.current?.(true);
      return;
    }
    let active = true;
    visitorControllerRef.current ??= createContinuousAvatarController(visitorGroupRef.current);
    visitorControllerRef.current.update(JSON.parse(guestKey))
      .then(() => { if (active) requestRenderRef.current?.(true); })
      .catch(error => console.warn('Gym visitor load failed', error));
    return () => { active = false; };
  }, [isActive, guestKey]);

  useEffect(() => {
    if (isActive) portraitRef.current?.(cameraMode === 'face' && !hasVisitor);
  }, [isActive, cameraMode, hasVisitor]);

  // Smooth Camera Mode Transitions ('gym' | 'avatar' | 'face' | 'wall')
  // --------------------------------------------------------------------------
  useEffect(() => {
    if (!isActive || !cameraRef.current || !controlsRef.current) return;

    const camera = cameraRef.current;
    const controls = controlsRef.current;

    if (flyFrameIdRef.current) {
      cancelAnimationFrame(flyFrameIdRef.current);
      flyFrameIdRef.current = null;
    }

    // Adjust orbit bounds subtly for face close-up vs full room
    if (cameraMode === 'face') {
      controls.minDistance = 0.42;
      controls.maxDistance = 2.4;
      controls.minAzimuthAngle = -Math.PI / 2;
      controls.maxAzimuthAngle = Math.PI / 2 + 0.5;
    } else {
      controls.minDistance = 0.75;
      controls.maxDistance = 8.8;
      controls.minAzimuthAngle = -0.45;
      controls.maxAzimuthAngle = Math.PI / 2 + 0.30;
    }

    fitLens(camera, cameraMode, hasVisitor, mountRef.current.clientHeight || window.innerHeight);
    const { target, cam } = getCameraPose(cameraMode, effectiveGender, hasVisitor);
    const startPos = camera.position.clone();
    const endPos = new THREE.Vector3(...cam);
    const startTarget = controls.target.clone();
    const endTarget = new THREE.Vector3(...target);

    if (startPos.distanceToSquared(endPos) < 1e-8 && startTarget.distanceToSquared(endTarget) < 1e-8) {
      requestRenderRef.current?.();
      return;
    }
    const startTime = performance.now();
    const duration = 620;

    const animateFly = (now) => {
      if (!cameraRef.current || !controlsRef.current) return;
      const progress = Math.min(1.0, (now - startTime) / duration);
      const ease = progress * progress * (3 - 2 * progress);
      camera.position.lerpVectors(startPos, endPos, ease);
      controls.target.lerpVectors(startTarget, endTarget, ease);
      controls.update();
      requestRenderRef.current?.();

      if (progress < 1.0) {
        flyFrameIdRef.current = requestAnimationFrame(animateFly);
      } else {
        flyFrameIdRef.current = null;
      }
    };

    flyFrameIdRef.current = requestAnimationFrame(animateFly);

    return () => {
      if (flyFrameIdRef.current) {
        cancelAnimationFrame(flyFrameIdRef.current);
        flyFrameIdRef.current = null;
      }
    };
  }, [isActive, cameraMode, effectiveGender, hasVisitor]);

  if (!isActive) {
    return <div className="w-full h-full bg-slate-950" />;
  }

  return (
    <div className="relative w-full h-full bg-[#0e1014] overflow-hidden select-none">
      <div
        ref={mountRef}
        className="w-full h-full"
        style={{ touchAction: 'none' }}
      />

      {webglError && (
        <div className="absolute inset-0 flex items-center justify-center p-6 bg-slate-950/95 text-center z-20">
          <div className="max-w-xs space-y-2">
            <p className="text-sm font-bold text-slate-200">3D Gym Unavailable</p>
            <p className="text-xs text-slate-400">{webglError}</p>
          </div>
        </div>
      )}

      {!webglError && (!isSceneReady || isAvatarLoading) && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center z-10">
          <div className="px-3.5 py-2 rounded-full bg-slate-950/75 backdrop-blur-md border border-white/10 flex items-center gap-2 shadow-lg">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="text-[11px] font-semibold tracking-wide text-slate-200">
              {isSceneReady ? 'Updating physique...' : 'Loading 3D Gym...'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}
