import { FACE_DETAILS } from '../utils/avatar/faceControls.js';

// Keep the sparse typed arrays as views into one shared asset. The two sides
// of a slider use separately sculpted targets, in identities.py export order.
const channels = FACE_DETAILS.flatMap(({ key, min }) => (min < 0 ? [1, -1] : [1]).map(sign =>
    head => Math.min(1, Math.max(0, sign * (head.morphs?.[key] || 0)))));

export function usesFaceShapes(head) {
  return channels.some(weight => weight(head));
}

export function readFaceShapes(buffer, hair = false) {
  const view = new DataView(buffer);
  let cursor = 0;
  function uint() {
    const n = view.getUint32(cursor, true);
    cursor += 4;
    return n;
  }
  const bank = {};
  for (const role of hair ? ['Hair'] : ['Skin', 'Brows', 'Eyes']) {
    const count = uint();
    const shapes = channels.map(() => {
      const start = uint(), n = uint();
      const step = view.getFloat32(cursor, true);
      cursor += 4;
      const indices = new Uint16Array(buffer, cursor, n);
      const vectors = new Int8Array(buffer, cursor + 2*n, 3*n);
      cursor += Math.ceil(n*5/4)*4;
      if (!(step > 0 && step < .00016) || (n && start + indices[n-1] >= count)) {
        throw Error('Invalid face shape');
      }
      return { start, step, indices, vectors };
    });
    bank[role] = { count, shapes };
  }
  if (cursor !== buffer.byteLength) throw Error('Unexpected face shape data');
  return bank;
}

const instances = new WeakMap();

// Skin gets posed with the rest of the body. Accessories retain their existing
// GPU morphs, with a private rest pose allocated only on the first edit.
export function updateFaceShapes(mesh, bank, head) {
  const role = mesh.material.name;
  let state = instances.get(mesh);
  if (!state) {
    if (!bank) return false;
    const source = bank[role];
    if (source.count !== mesh.geometry.attributes.position.count) throw Error('Face mesh mismatch');
    state = { shapes: source.shapes, weights: [] };
    if (role !== 'Skin') {
      state.base = mesh.geometry.attributes.position.array;
      mesh.geometry = mesh.geometry.clone();
    }
    instances.set(mesh, state);
  }
  const { weights, base } = state;
  let changed = false;
  for (let i = 0; i < channels.length; i++) {
    const value = channels[i](head);
    if (weights[i] !== value) changed = true;
    weights[i] = value;
  }
  if (base && changed) {
    const position = mesh.geometry.attributes.position;
    position.array.set(base);
    poseFaceShapes(mesh, position.array);
    position.needsUpdate = true;
  }
  return changed;
}

export function poseFaceShapes(mesh, positions) {
  const state = instances.get(mesh);
  if (!state) return;
  const { weights, shapes } = state;
  for (let k = 0; k < weights.length; k++) {
    if (!weights[k]) continue;
    const { start, indices, vectors, step } = shapes[k];
    const w = step * weights[k];
    for (let j = 0; j < indices.length; j++) {
      const i = 3 * (start + indices[j]);
      positions[i] += w * vectors[3*j];
      positions[i+1] += w * vectors[3*j+1];
      positions[i+2] += w * vectors[3*j+2];
    }
  }
}

export function hasPrivateGeometry(mesh) {
  return mesh.material.name === 'Skin' || instances.has(mesh);
}
