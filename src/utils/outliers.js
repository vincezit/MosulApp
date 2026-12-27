import { GOALS } from './constants.js';

/**
 * Outlier Profiles for Stress Testing
 * These profiles represent edge cases to ensure the engine doesn't break
 * or prescribe dangerous/nonsensical volumes.
 */

export const OUTLIERS = [
    {
        id: "genetic_freak",
        name: "The Genetic Freak (Novice Age, Elite Strength)",
        desc: "Untrained running, but somehow benches 140kg day 1. Should NOT get Advance Volume immediately due to lack of work capacity.",
        lifts: { squat: 180, bench: 140, deadlift: 220 }, // Elite Numbers
        run: { fiveKTime: 35, weeklyVol: 0, cs: 3.0 },    // Couch Potato Run
        prio: [GOALS.STRENGTH, GOALS.HYPERTROPHY, GOALS.ENDURANCE],
        bw: 80,
        expectedBehavior: "High Intensity sessions, but capped frequency/volume. Should likely be 3-4 days, not 6."
    },
    {
        id: "glass_cannon",
        name: "The Glass Cannon (Elite Strength, Zero Recovery)",
        desc: "High lifts, but specific constraint: User requests Low Volume / rehab context (simulated).",
        lifts: { squat: 200, bench: 150, deadlift: 250 },
        run: { fiveKTime: 40, weeklyVol: 0, cs: 2.5 },
        prio: [GOALS.STRENGTH, GOALS.ENDURANCE, GOALS.HYPERTROPHY],
        bw: 90,
        // In a real app we'd have a 'recovery_score', here we simulate via low run capacity dragging down total score
        expectedBehavior: "Should not default to 7 days just because Strength is Elite."
    },
    {
        id: "mismatched_hybrid",
        name: "The Mismatched Hybrid (Elite Run, Novice Lift)",
        desc: "Sub-16 5k runner who has never touched a barbell.",
        lifts: { squat: 40, bench: 30, deadlift: 50 }, // Empty bar basically
        run: { fiveKTime: 15.5, weeklyVol: 100, cs: 5.2 }, // Elite Run
        prio: [GOALS.ENDURANCE, GOALS.STRENGTH, GOALS.HYPERTROPHY],
        bw: 65,
        expectedBehavior: "High Run Volume (5-6 days) but very simple, low-stress Lifting (2 days max)."
    },
    {
        id: "volume_monster",
        name: "The Volume Monster (CrossFit Games Athlete)",
        desc: "Elite at everything. Testing upper bounds.",
        lifts: { squat: 200, bench: 140, deadlift: 240 },
        run: { fiveKTime: 18, weeklyVol: 60, cs: 4.5 },
        prio: [GOALS.STRENGTH, GOALS.ENDURANCE, GOALS.HYPERTROPHY],
        bw: 85,
        expectedBehavior: "Should MAX out the system (7 days). If it goes to 8 or crashes, we fail."
    }
];
