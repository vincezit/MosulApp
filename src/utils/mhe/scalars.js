/**
 * Biomechanical Scalar Matrix (C_m)
 * 
 * Maps specific exercise variations to their parent primary movement.
 * Scalar C represents the relative capacity of the exercise vs the parent (e.g. Front Squat ~ 85% of Squat).
 */

export const SCALAR_MATRIX = {
    // SQUAT family (globalBase = 1.5)
    'squat': { parent: 'squat', scalar: 1.00 },
    'back_squat': { parent: 'squat', scalar: 1.00 },
    'high_bar_squat': { parent: 'squat', scalar: 0.97 },
    'low_bar_squat': { parent: 'squat', scalar: 1.05 },
    'front_squat': { parent: 'squat', scalar: 0.85 },
    'safety_bar_squat': { parent: 'squat', scalar: 0.90 },
    'hack_squat': { parent: 'squat', scalar: 0.80 },
    'goblet_squat': { parent: 'squat', scalar: 0.40 },
    'leg_press': { parent: 'squat', scalar: 1.73 },
    'single_leg_press': { parent: 'squat', scalar: 0.70 },
    'bulgarian_split_squat': { parent: 'squat', scalar: 0.55 },
    'lunge': { parent: 'squat', scalar: 0.55 },
    'lunges': { parent: 'squat', scalar: 0.55 },
    'step_up': { parent: 'squat', scalar: 0.50 },
    'leg_extension': { parent: 'squat', scalar: 0.45 },
    'single_leg_extension': { parent: 'squat', scalar: 0.22 },
    'leg_extensions': { parent: 'squat', scalar: 0.45 },
    'calf_raise': { parent: 'squat', scalar: 0.35 },
    'calf_raises': { parent: 'squat', scalar: 0.35 },
    'standing_calf_raise': { parent: 'squat', scalar: 0.35 },
    'seated_calf_raise': { parent: 'squat', scalar: 0.30 },

    // DEADLIFT family (globalBase = 1.7)
    'deadlift': { parent: 'deadlift', scalar: 1.00 },
    'conventional_deadlift': { parent: 'deadlift', scalar: 1.00 },
    'sumo_deadlift': { parent: 'deadlift', scalar: 1.05 },
    'deadlift_sumo': { parent: 'deadlift', scalar: 1.05 },
    'trap_bar_deadlift': { parent: 'deadlift', scalar: 1.10 },
    'hex_bar_deadlift': { parent: 'deadlift', scalar: 1.10 },
    'rdl': { parent: 'deadlift', scalar: 0.98 },
    'romanian_deadlift': { parent: 'deadlift', scalar: 0.98 },
    'stiff_leg_deadlift': { parent: 'deadlift', scalar: 0.80 },
    'rack_pull': { parent: 'deadlift', scalar: 1.15 },
    'hip_thrust': { parent: 'deadlift', scalar: 1.10 },
    'good_morning': { parent: 'deadlift', scalar: 0.60 },
    'back_extension': { parent: 'deadlift', scalar: 0.40 },
    'leg_curl': { parent: 'deadlift', scalar: 0.40 },
    'leg_curls': { parent: 'deadlift', scalar: 0.40 },
    'lying_leg_curl': { parent: 'deadlift', scalar: 0.40 },
    'seated_leg_curl': { parent: 'deadlift', scalar: 0.40 },

    // BENCH family (globalBase = 1.0)
    'bench': { parent: 'bench', scalar: 1.00 },
    'bench_press': { parent: 'bench', scalar: 1.00 },
    'incline_bench': { parent: 'bench', scalar: 0.82 },
    'incline_bench_press': { parent: 'bench', scalar: 0.82 },
    'decline_bench': { parent: 'bench', scalar: 1.08 },
    'decline_bench_press': { parent: 'bench', scalar: 1.08 },
    'close_grip_bench': { parent: 'bench', scalar: 0.85 },
    'close_grip_bench_press': { parent: 'bench', scalar: 0.85 },
    'bench_press_close_grip': { parent: 'bench', scalar: 0.85 },
    'floor_press': { parent: 'bench', scalar: 0.90 },
    'db_bench': { parent: 'bench', scalar: 0.40 }, // Per-dumbbell weight entry
    'dumbbell_bench': { parent: 'bench', scalar: 0.40 },
    'dumbbell_bench_press': { parent: 'bench', scalar: 0.40 },
    'dumbbell_press': { parent: 'bench', scalar: 0.40 },
    'incline_db_bench': { parent: 'bench', scalar: 0.35 },
    'incline_dumbbell_press': { parent: 'bench', scalar: 0.35 },
    'decline_db_bench': { parent: 'bench', scalar: 0.38 },
    'machine_chest_press': { parent: 'bench', scalar: 0.75 },
    'chest_press_machine': { parent: 'bench', scalar: 0.75 },
    'chest_fly': { parent: 'bench', scalar: 0.32 },
    'chest_flye': { parent: 'bench', scalar: 0.32 },
    'cable_fly': { parent: 'bench', scalar: 0.32 },
    'cable_crossover': { parent: 'bench', scalar: 0.32 },
    'pec_deck': { parent: 'bench', scalar: 0.35 },
    'pec_dec': { parent: 'bench', scalar: 0.35 },
    'machine_fly': { parent: 'bench', scalar: 0.35 },
    'tricep_extension': { parent: 'bench', scalar: 0.25 },
    'tricep_extensions': { parent: 'bench', scalar: 0.25 },
    'tricep_pushdown': { parent: 'bench', scalar: 0.28 },
    'triceps_pushdown': { parent: 'bench', scalar: 0.28 },
    'cable_pushdown': { parent: 'bench', scalar: 0.28 },
    'skull_crushers': { parent: 'bench', scalar: 0.32 },
    'skullcrushers': { parent: 'bench', scalar: 0.32 },
    'overhead_tricep_extension': { parent: 'bench', scalar: 0.25 },
    'overhead_extension': { parent: 'bench', scalar: 0.25 },
    'pushup': { parent: 'bench', scalar: 1.00 },
    'push_up': { parent: 'bench', scalar: 1.00 },
    'dip': { parent: 'bench', scalar: 1.05 },
    'dips': { parent: 'bench', scalar: 1.05 },
    'bicep_curl': { parent: 'bench', scalar: 0.25 },
    'bicep_curls': { parent: 'bench', scalar: 0.25 },
    'dumbbell_curl': { parent: 'bench', scalar: 0.25 },
    'barbell_curl': { parent: 'bench', scalar: 0.45 },
    'hammer_curl': { parent: 'bench', scalar: 0.28 },
    'preacher_curl': { parent: 'bench', scalar: 0.25 },
    'cable_curl': { parent: 'bench', scalar: 0.28 },

    // OHP family - Maps to BENCH parent for consistent derivation
    'ohp': { parent: 'bench', scalar: 0.65 },
    'overhead_press': { parent: 'bench', scalar: 0.65 },
    'military_press': { parent: 'bench', scalar: 0.65 },
    'strict_press': { parent: 'bench', scalar: 0.65 },
    'push_press': { parent: 'bench', scalar: 0.75 },
    'seated_press': { parent: 'bench', scalar: 0.60 },
    'seated_overhead_press': { parent: 'bench', scalar: 0.60 },
    'dumbbell_shoulder_press': { parent: 'bench', scalar: 0.32 }, // Per-dumbbell
    'dumbbell_overhead_press': { parent: 'bench', scalar: 0.32 },
    'arnold_press': { parent: 'bench', scalar: 0.28 },
    'lateral_raise': { parent: 'bench', scalar: 0.192 },
    'lateral_raises': { parent: 'bench', scalar: 0.192 },
    'side_lateral_raise': { parent: 'bench', scalar: 0.192 },
    'side_lateral_raises': { parent: 'bench', scalar: 0.192 },
    'dumbbell_lateral_raise': { parent: 'bench', scalar: 0.192 },
    'cable_lateral_raise': { parent: 'bench', scalar: 0.192 },
    'machine_lateral_raise': { parent: 'bench', scalar: 0.22 },
    'front_raise': { parent: 'bench', scalar: 0.22 },
    'rear_delt_fly': { parent: 'bench', scalar: 0.20 },
    'face_pull': { parent: 'bench', scalar: 0.25 },
    'face_pulls': { parent: 'bench', scalar: 0.25 },
    'shrug': { parent: 'bench', scalar: 0.80 },
    'shrugs': { parent: 'bench', scalar: 0.80 },

    // PULL family - Maps to BENCH parent
    'pullup': { parent: 'bench', scalar: 0.80 },
    'pullups': { parent: 'bench', scalar: 0.80 },
    'chinup': { parent: 'bench', scalar: 0.85 },
    'chinups': { parent: 'bench', scalar: 0.85 },
    'row': { parent: 'bench', scalar: 0.90 },
    'barbell_row': { parent: 'bench', scalar: 0.90 },
    'bent_over_row': { parent: 'bench', scalar: 0.90 },
    'dumbbell_row': { parent: 'bench', scalar: 0.45 }, // Per-dumbbell
    'db_row': { parent: 'bench', scalar: 0.45 },
    'cable_row': { parent: 'bench', scalar: 0.85 },
    'seated_cable_row': { parent: 'bench', scalar: 0.85 },
    'lat_pulldown': { parent: 'bench', scalar: 0.85 },
    't_bar_row': { parent: 'bench', scalar: 0.85 },
    'machine_row': { parent: 'bench', scalar: 0.80 },
    'chest_supported_row': { parent: 'bench', scalar: 0.75 },
    'pendlay_row': { parent: 'bench', scalar: 0.85 }
};

/**
 * Physiological Cross-Sectional Area (PCSA) force-capacity baselines relative to Bench Press (1.0).
 */
export const MUSCLE_PCSA_CAPACITIES = {
    side_delt: 0.192,
    rear_delt: 0.200,
    front_delt: 0.350,
    shoulders: 0.450,
    biceps: 0.250,
    triceps: 0.260,
    forearms: 0.180,
    chest: 0.700,
    lats: 0.650,
    traps: 0.600,
    rhomboids: 0.400,
    erectors: 0.700,
    upper_back: 0.600,
    quads: 0.850,
    glutes: 0.900,
    hamstrings: 0.650,
    calves: 0.350,
    core: 0.250,
    abs: 0.250,
    obliques: 0.250,
    adductors: 0.450
};

/**
 * Dynamically derives an unexploitable, biomechanically sound scalar
 * for ANY custom or unrecognized exercise from its muscle footprint and CNS impact.
 * 
 * @param {Object} muscles - Muscle footprint { muscleName: percentage }
 * @param {number} cns - Systemic CNS factor (0.1 to 1.5)
 * @returns {number} Normalized capacity scalar relative to family parent
 */
export function deriveMuscleVectorScalar(muscles = {}, cns = 0.5) {
    const entries = Object.entries(muscles || {}).filter(([k, v]) => Number(v) > 0);
    if (entries.length === 0) return 0.50;

    let totalWeight = 0;
    let weightedScalar = 0;

    const isHeavyCompound = cns >= 0.8;
    const isModerateCompound = cns >= 0.5 && cns < 0.8;
    const isIsolation = cns < 0.4;

    const hasChest = entries.some(([k]) => k.toLowerCase().trim() === 'chest');

    for (const [muscle, rawPct] of entries) {
        const pct = Number(rawPct) || 0;
        const key = muscle.toLowerCase().trim();
        let baseCap = MUSCLE_PCSA_CAPACITIES[key] || 0.40;

        // Kinematic isolation vs compound adjustments
        if (key === 'chest') {
            baseCap = isIsolation ? 0.32 : isModerateCompound ? 0.85 : 1.00;
        } else if ((key === 'front_delt' || key === 'triceps') && hasChest && !isIsolation) {
            // When participating in a compound chest press, synergists act as part of the unified horizontal press chain
            baseCap = isHeavyCompound ? 1.00 : 0.85;
        } else if (key === 'quads' || key === 'glutes') {
            baseCap = isIsolation ? 0.45 : isHeavyCompound ? 1.65 : 1.20;
        } else if (key === 'hamstrings') {
            baseCap = isIsolation ? 0.40 : isHeavyCompound ? 1.50 : 0.95;
        } else if (key === 'lats') {
            baseCap = isIsolation ? 0.35 : 0.85;
        }

        weightedScalar += baseCap * pct;
        totalWeight += pct;
    }

    if (totalWeight <= 0) return 0.50;
    const rawResult = weightedScalar / totalWeight;
    return Math.max(0.15, Math.min(2.0, Math.round(rawResult * 1000) / 1000));
}
