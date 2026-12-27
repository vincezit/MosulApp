/**
 * Demographic Priors for Strength Progression
 * 
 * S_prior values represent the estimated 90th-percentile drug-free potential ceiling
 * for natural lifters across different demographics. Derived from OpenPowerlifting median advanced data.
 */

const DEMO_TABLE = {
    M: {
        '18-29': {
            under_25: { squat: 170, bench: 120, deadlift: 200, ohp: 75 },
            over_25: { squat: 185, bench: 130, deadlift: 215, ohp: 80 }
        },
        '30-39': {
            under_25: { squat: 160, bench: 115, deadlift: 190, ohp: 70 },
            over_25: { squat: 175, bench: 125, deadlift: 205, ohp: 75 }
        },
        '40-49': {
            under_25: { squat: 145, bench: 105, deadlift: 175, ohp: 65 },
            over_25: { squat: 155, bench: 110, deadlift: 185, ohp: 70 }
        },
        '50_plus': {
            under_25: { squat: 125, bench: 90, deadlift: 155, ohp: 55 },
            over_25: { squat: 135, bench: 95, deadlift: 165, ohp: 60 }
        }
    },
    F: {
        '18-29': {
            under_25: { squat: 95, bench: 60, deadlift: 120, ohp: 40 },
            over_25: { squat: 105, bench: 65, deadlift: 130, ohp: 45 }
        },
        '30-39': {
            under_25: { squat: 85, bench: 55, deadlift: 110, ohp: 35 },
            over_25: { squat: 95, bench: 60, deadlift: 120, ohp: 40 }
        },
        '40_plus': {
            under_25: { squat: 70, bench: 45, deadlift: 95, ohp: 30 },
            over_25: { squat: 80, bench: 50, deadlift: 105, ohp: 35 }
        }
    }
};

/**
 * Returns the base S_prior for a parent movement given user demographics.
 * defaults if profile is incomplete.
 */
export function getBasePrior(profile, parentMovement) {
    const sex = profile.sex || 'M';
    const age = profile.age || 25;
    const bmi = profile.bodyweight ? (profile.bodyweight / Math.pow((profile.height || 175) / 100, 2)) : 24;

    const sexTable = DEMO_TABLE[sex] || DEMO_TABLE.M;

    // Resolve age bracket
    let ageBracket = '18-29';
    if (sex === 'M') {
        if (age >= 50) ageBracket = '50_plus';
        else if (age >= 40) ageBracket = '40-49';
        else if (age >= 30) ageBracket = '30-39';
    } else {
        if (age >= 40) ageBracket = '40_plus';
        else if (age >= 30) ageBracket = '30-39';
    }

    const ageTable = sexTable[ageBracket];
    const bmiKey = bmi < 25 ? 'under_25' : 'over_25';
    const bmiTable = ageTable[bmiKey];

    return bmiTable[parentMovement] || 100;
}
