import { MathUtils } from 'three';

// Fit the visible area between the top controls and the proven-maxes card.
// Keep the face editor's separate portrait composition.
export function fitLens(camera, mode, visiting, height) {
  const width = camera.aspect * height;
  const minWidth = mode === 'wall' ? 2.64 : mode === 'avatar' && visiting ? 1.94 : mode === 'gym' ? (visiting ? 2.46 : 1.96) : 0;
  const depth = mode === 'wall' ? 2.76 : mode === 'gym' || visiting ? 4.4 : 3.28;
  const span = mode === 'gym' ? 2.36 : mode === 'avatar' ? 1.98 : 0;
  const usable = Math.max(height * .43, height - 250);
  const tangent = Math.max(Math.tan(MathUtils.degToRad(21)),
    minWidth / (2 * depth * camera.aspect), span * height / (2 * depth * usable));
  camera.fov = MathUtils.radToDeg(2 * Math.atan(tangent));
  if (mode === 'face') camera.clearViewOffset();
  else camera.setViewOffset(width, height, 0, Math.min(24, height * .05), width, height);
}

export function getCameraPose(mode, gender = 'male', hasVisitor = false) {
  const isFemale = gender === 'female';
  switch (mode) {
    case 'avatar':
      if (hasVisitor) {
        return {
          target: [0.82, 0.89, 0.18],
          cam: [1.32, 1.15, 4.65],
        };
      }
      return {
        target: [0.75, isFemale ? 0.79 : 0.864, 0.15],
        cam: [1.6, isFemale ? 1.06 : 1.14, isFemale ? 3.35 : 3.58],
      };
    case 'face': {
      // Frame the entire head & hair cleanly in the upper 55% of the screen
      // above the mobile FaceBuilderSheet bottom drawer.
      const avatarYaw = 0.25;
      const dist = isFemale ? .99 : 1.08;
      const targetY = isFemale ? 1.413 : 1.548;
      const camY = isFemale ? 1.56 : 1.70;
      return {
        target: [hasVisitor ? .36 : .75, targetY, 0.15],
        cam: [(hasVisitor ? .36 : .75) + Math.sin(avatarYaw) * dist, camY, 0.15 + Math.cos(avatarYaw) * dist],
      };
    }
    case 'wall':
      // Frame the Back Concrete Wall Trophy Gallery: Rank Poster + 3D League Medal + PR Board
      return {
        target: [1.53, 1.58, -2.56],
        cam: [1.53, 1.70, 0.20],
      };
    case 'gym':
    default:
      return {
        target: [hasVisitor ? .60 : .34, 1.06, 0.05],
        cam: [hasVisitor ? .74 : .84, 1.87, 4.38],
      };
  }
}
