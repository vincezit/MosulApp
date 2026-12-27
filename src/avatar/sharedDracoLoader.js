/**
 * sharedDracoLoader.js
 * App-wide singleton DRACOLoader so body, head, and visitor controllers share
 * a single WASM decoder worker pool instead of spawning 2-4 duplicate pools.
 */
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { publicUrl } from '../utils/publicUrl.js';

let sharedLoader = null;
let currentPath = null;

export function getSharedDracoLoader(dracoPath = publicUrl('draco/gltf/')) {
  if (!sharedLoader || currentPath !== dracoPath) {
    sharedLoader = new DRACOLoader();
    sharedLoader.setDecoderPath(dracoPath);
    sharedLoader.setWorkerLimit(2);
    sharedLoader.preload();
    currentPath = dracoPath;
  }
  return sharedLoader;
}
