/**
 * gym_mobile_optimizer_and_avatar.js
 * Mobile GPU Draw-Call Batching Optimizer & WebGL Mobile Configurator
 */

import * as THREE from 'three';
import * as BufferGeometryUtils from 'three/examples/jsm/utils/BufferGeometryUtils.js';

// ============================================================================
// 1. MOBILE DRAW-CALL OPTIMIZER (MERGES STATIC GYM STATIONS BY MATERIAL)
// ============================================================================

/**
 * Traverses any procedural gym station or room Group, extracts all static THREE.Mesh
 * children, transforms their vertices into root-group space, and merges all geometries
 * sharing the same Material into a single BufferGeometry.
 *
 * Reduces a ~240 draw-call gym scene down to ~10-12 draw calls (1 per unique material).
 */
export function optimizeGymEquipmentForMobile(stationGroup) {
  if (!stationGroup) return stationGroup;
  stationGroup.updateMatrixWorld(true);
  const invRootMatrix = stationGroup.matrixWorld.clone().invert();

  // Map<THREE.Material, THREE.BufferGeometry[]>
  const materialBuckets = new Map();
  const meshesToRemove = [];

  stationGroup.traverse((node) => {
    // Skip InstancedMesh or SkinnedMesh; only batch standard static Meshes
    if (node.isMesh && !node.isInstancedMesh && !node.isSkinnedMesh) {
      const mat = node.material;
      if (!mat) return;

      // Clone geometry and convert to non-indexed so all primitives merge cleanly
      let geom = node.geometry.clone();
      if (geom.index) geom = geom.toNonIndexed();

      // Strip tangent or mismatched attributes if present, keep position, normal, uv
      const allowed = new Set(['position', 'normal', 'uv']);
      for (const attrName of Object.keys(geom.attributes)) {
        if (!allowed.has(attrName)) geom.deleteAttribute(attrName);
      }
      if (!geom.attributes.uv) {
        const count = geom.attributes.position.count;
        geom.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
      }

      // Bake node transform relative to stationGroup root
      const relativeMatrix = new THREE.Matrix4().multiplyMatrices(
        invRootMatrix,
        node.matrixWorld
      );
      geom.applyMatrix4(relativeMatrix);

      if (!materialBuckets.has(mat)) {
        materialBuckets.set(mat, []);
      }
      materialBuckets.get(mat).push(geom);
      meshesToRemove.push(node);
    }
  });

  // Remove unmerged child meshes and dispose of their isolated geometries
  for (const mesh of meshesToRemove) {
    if (mesh.parent) mesh.parent.remove(mesh);
    mesh.geometry.dispose();
  }

  // Emit 1 merged Mesh per unique material
  for (const [material, geomList] of materialBuckets.entries()) {
    if (geomList.length === 0) continue;
    const mergedGeo = BufferGeometryUtils.mergeGeometries(geomList, false);
    if (mergedGeo) {
      mergedGeo.computeBoundingSphere();
      mergedGeo.computeBoundingBox();

      const mergedMesh = new THREE.Mesh(mergedGeo, material);
      mergedMesh.name = `Merged_${material.name || 'Mat'}`;
      mergedMesh.castShadow = material.name !== 'EPDMFloorTile' && material.name !== 'LinearLED';
      mergedMesh.receiveShadow = true;
      stationGroup.add(mergedMesh);
    }

    for (const g of geomList) g.dispose();
  }

  return stationGroup;
}

/**
 * Configures WebGLRenderer for mobile thermal/frame-time budgets
 */
export function configureRendererForMobile(renderer, directionalLight) {
  if (!renderer) return;
  // Cap pixel ratio at 1.5 (prevents 3x Retina devices from rendering 9x pixels)
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.type = THREE.PCFShadowMap; // Cheaper than PCFSoftShadowMap on mobile TBDR

  if (directionalLight && directionalLight.shadow) {
    directionalLight.shadow.mapSize.set(1024, 1024);
    directionalLight.shadow.autoUpdate = false; // Static gym only needs shadow update when objects move
    directionalLight.shadow.needsUpdate = true;
  }
}
