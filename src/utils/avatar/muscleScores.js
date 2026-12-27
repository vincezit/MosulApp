// Frozen wire order for the version 1 extension of g2. Never sort these keys.
export const MUSCLES = Object.freeze([
    'chest', 'front_delt', 'side_delt', 'rear_delt', 'traps', 'sternocleidomastoid',
    'biceps', 'triceps', 'forearms', 'lats', 'rhomboids', 'erectors', 'core',
    'obliques', 'glutes', 'quads', 'hamstrings', 'adductors', 'calves', 'abductors', 'hip_flexors',
]);

const delts = { front_delt: .34, side_delt: .33, rear_delt: .33 };
const aliases = {
    abs: { core: 1 }, abdominals: { core: 1 }, shoulders: delts, delts,
    upper_back: { rhomboids: .5, traps: .3, rear_delt: .2 },
    lower_back: { erectors: 1 }, back: { lats: .5, rhomboids: .25, erectors: .25 },
    arms: { biceps: .4, triceps: .4, forearms: .2 },
    legs: { quads: .35, hamstrings: .25, glutes: .25, calves: .15 },
    neck: { sternocleidomastoid: 1 }, quadriceps: { quads: 1 }, calf: { calves: 1 },
    pecs: { chest: 1 }, lateral_delt: { side_delt: 1 }, anterior_delt: { front_delt: 1 },
    posterior_delt: { rear_delt: 1 }, spinal_erectors: { erectors: 1 },
};

export function validScores(scores) {
    return !!scores && MUSCLES.every(k => Number.isFinite(scores[k]) && scores[k] >= 0 && scores[k] <= 100);
}

export function muscleWeights({ hypertrophy: h, upperStep, lowerStep }) {
    const region = (score, step) => Number.isFinite(score) && (score > 0 || !(step > 1))
        ? Math.min(1, Math.max(0, score / 100)) : Math.min(1, Math.max(0, ((Number(step) || 1) - 1) / 9));
    const upper = region(h?.upperScore, upperStep);
    const lower = region(h?.lowerScore, lowerStep);
    const scores = validScores(h?.muscleScores) ? h.muscleScores : null;
    return Object.fromEntries(MUSCLES.map((k, i) => [
        'muscle_' + k, scores ? scores[k] / 100 : i < 11 ? upper : i < 14 ? (upper + lower) / 2 : lower,
    ]));
}

// Overlapping descriptions (e.g. shoulders and front_delt) use their largest contribution.
export function muscleShares(metadata) {
    const credit = {};
    for (const [label, raw] of Object.entries(metadata || {})) {
        const key = label.trim().toLowerCase().replace(/[-\s]+/g, '_');
        const pct = Number(raw);
        if (!Number.isFinite(pct) || pct <= 0 || pct > 100) continue;
        const split = MUSCLES.includes(key) ? { [key]: 1 } : aliases[key];
        for (const [k, share] of Object.entries(split || {})) {
            credit[k] = Math.max(credit[k] || 0, pct * share);
        }
    }
    const total = Math.max(100, Object.values(credit).reduce((a,b) => a+b, 0));
    return Object.entries(credit).map(([k, pct]) => [k, Math.min(1, pct / (.6 * total))]);
}
