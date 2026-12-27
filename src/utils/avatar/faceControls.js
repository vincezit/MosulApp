import controls from './faceControls.json' with { type: 'json' };

// Order is shared by the Blender exports and the optional public token suffix.
export const FACE_DETAILS = controls.map(([key, label, group, min = -1]) => ({
    key: 'detail_' + key, label, group, min, max: 1,
}));
