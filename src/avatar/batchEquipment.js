import { InstancedMesh, Matrix4 } from 'three';

// Only batch rigid equipment. Preserve independent materials, shadows and
// anchor transforms so changing a PR only replaces the affected station.
export function batchEquipment(root) {
    const groups = new Map();
    root.updateWorldMatrix(true, true);
    const inverse = new Matrix4().copy(root.matrixWorld).invert();
    root.traverse(node => {
        if (!node.isMesh || node.isInstancedMesh || !node.material?.isMaterial || node.material.transparent) return;
        const geo = node.geometry;
        // Geometry parameters alone miss baked rotations and translated vertices.
        const key = [geo.uuid, node.material.uuid, node.castShadow, node.receiveShadow].join('/');
        if (!groups.has(key)) groups.set(key, []);
        groups.get(key).push(node);
    });
    for (const nodes of groups.values()) {
        if (nodes.length < 2) continue;
        const first = nodes[0];
        const batch = new InstancedMesh(first.geometry, first.material, nodes.length);
        batch.castShadow = first.castShadow;
        batch.receiveShadow = first.receiveShadow;
        nodes.forEach((node, i) => {
            batch.setMatrixAt(i, new Matrix4().multiplyMatrices(inverse, node.matrixWorld));
            node.removeFromParent();
        });
        root.add(batch);
    }
    return root;
}
