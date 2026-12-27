/**
 * Biomechanical Scalar Matrix (C_m)
 * 
 * Maps specific exercise variations to their parent primary movement.
 * Scalar C represents the relative capacity of the exercise vs the parent (e.g. Front Squat ~ 85% of Squat).
 */

import { SCALAR_MATRIX } from './scalars.js';

export { SCALAR_MATRIX };

/**
 * Velocity Thresholds (absolute kg increase per session)
 * When gains drop below this over an N=15 window, Pipeline 2 triggers state transition.
 */
export const VELOCITY_THRESHOLDS = {
    squat: 0.40,
    deadlift: 0.35,
    bench: 0.25,
    ohp: 0.15,
    other: 0.20
};

/**
 * Resolves exercise config including parent movement, scalar, and velocity threshold.
 */
export function getExerciseConfig(liftKey) {
    const config = SCALAR_MATRIX[liftKey] || { parent: 'bench', scalar: 0.5 };
    const threshold = VELOCITY_THRESHOLDS[config.parent] || VELOCITY_THRESHOLDS.other;

    return {
        ...config,
        velocityThreshold: threshold
    };
}
