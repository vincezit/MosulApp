import * as THREE from 'three';

// Shared by the training scene, physique lab and comparison sheets.
export function addGymLighting(scene, shadowSize = 2048) {
  // Underground Iron Cellar Lighting (proven setup from Gym3DLab, mobile-tuned shadow maps)
  const hemiLight = new THREE.HemisphereLight(0xb8c4d4, 0x384051, 1.2);
  scene.add(hemiLight);
  const fill = new THREE.DirectionalLight(0xb7d2fa, .68);
  fill.position.set(-2, 1.5, 3);
  scene.add(fill);

  const dirLight = new THREE.DirectionalLight(0xffe0b8, 2.75);
  dirLight.position.set(2.8, 3.8, 3.2);
  dirLight.castShadow = true;
  dirLight.shadow.mapSize.set(shadowSize, shadowSize);
  dirLight.shadow.camera.near = 0.5;
  dirLight.shadow.camera.far = 14;
  dirLight.shadow.camera.left = -4.0;
  dirLight.shadow.camera.right = 4.0;
  dirLight.shadow.camera.top = 4.0;
  dirLight.shadow.camera.bottom = -4.0;
  dirLight.shadow.bias = -0.0004;
  dirLight.shadow.normalBias = 0.012;
  scene.add(dirLight);

  const rimLight = new THREE.PointLight(0xffad74, 1.55, 11, 1.3);
  rimLight.position.set(-1.5, 2.35, -0.8);
  scene.add(rimLight);

  // Single shadow-casting key light; keep overhead SpotLight shadow-free
  // to cut mobile GPU shadow-pass cost in half while preserving the warm cellar glow pool.
  const overheadPoolLight = new THREE.SpotLight(0xffcb88, 4.5, 9.0, Math.PI / 2.5, 0.65, 1.3);
  overheadPoolLight.position.set(0.70, 2.48, 0.15);
  overheadPoolLight.target.position.set(0.55, 0.5, 0.05);
  overheadPoolLight.castShadow = false;
  scene.add(overheadPoolLight);
  scene.add(overheadPoolLight.target);

  // Reposition the same lights for portraits. Keeping the light count stable
  // avoids a new shader variant when opening or closing the editor.
  return (portrait) => {
    hemiLight.color.set(portrait ? 0xfff8ef : 0xb8c4d4);
    hemiLight.groundColor.set(portrait ? 0xb7b6c4 : 0x384051);
    hemiLight.intensity = portrait ? 1.65 : 1.2;
    fill.position.set(-2, portrait ? .4 : 1.5, 3);
    fill.intensity = portrait ? .88 : .68;
    dirLight.position.set(2.8, portrait ? 1.6 : 3.8, 3.2);
    dirLight.color.set(portrait ? 0xffeadb : 0xffe0b8);
    dirLight.intensity = portrait ? 1.9 : 2.75;
    overheadPoolLight.intensity = portrait ? 0 : 4.5;
    if (portrait) rimLight.position.set(.03, 2.1, -.62);
    else rimLight.position.set(-1.5, 2.35, -.8);
    rimLight.intensity = portrait ? 2.1 : 1.55;
  };
}
