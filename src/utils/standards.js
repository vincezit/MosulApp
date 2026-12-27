export const STRENGTH_STANDARDS = {
    squat: [
        { level: 'Untrained', ratio: 0.8 },
        { level: 'Novice', ratio: 1.2 },
        { level: 'Intermediate', ratio: 1.5 },
        { level: 'Advanced', ratio: 2.0 },
        { level: 'Elite', ratio: 2.5 }
    ],
    bench: [
        { level: 'Untrained', ratio: 0.5 },
        { level: 'Novice', ratio: 0.8 },
        { level: 'Intermediate', ratio: 1.1 },
        { level: 'Advanced', ratio: 1.5 },
        { level: 'Elite', ratio: 2.0 }
    ],
    deadlift: [
        { level: 'Untrained', ratio: 1.0 },
        { level: 'Novice', ratio: 1.5 },
        { level: 'Intermediate', ratio: 2.0 },
        { level: 'Advanced', ratio: 2.5 },
        { level: 'Elite', ratio: 3.0 }
    ],
    run: [ // 5k times in minutes
        { level: 'Untrained', value: 35 },
        { level: 'Novice', value: 30 },
        { level: 'Intermediate', value: 25 },
        { level: 'Advanced', value: 20 },
        { level: 'Elite', value: 15.5 }
    ]
};

// Alias for backward compatibility
export const STRENGTH_TABLE = STRENGTH_STANDARDS;

export const getStrengthStandard = (bw, lift, levelKey) => {
    // Map 'int' -> 'Intermediate', 'beg' -> 'Novice' etc if needed
    // helpers.js uses 'elite', 'adv', 'int', 'beg'
    const keyMap = {
        'elite': 'Elite',
        'adv': 'Advanced',
        'int': 'Intermediate',
        'beg': 'Novice',
        'untrained': 'Untrained'
    };

    const fullLevel = keyMap[levelKey] || levelKey;
    const standardList = STRENGTH_STANDARDS[lift.toLowerCase()];
    if (!standardList) return 0;

    const std = standardList.find(s => s.level.toLowerCase() === fullLevel.toLowerCase());
    return std ? std.ratio * bw : 0;
};

export const calculateLevel = (lift, weight, bodyweight = 75) => {
    if (!STRENGTH_STANDARDS[lift]) return null;
    const ratio = weight / bodyweight;
    const standards = STRENGTH_STANDARDS[lift];

    // Find the highest level achieved
    let currentLevel = standards[0];
    let nextLevel = standards[1];
    let progress = 0;

    for (let i = 0; i < standards.length; i++) {
        if (ratio >= standards[i].ratio) {
            currentLevel = standards[i];
            nextLevel = standards[i + 1] || { level: 'Legend', ratio: standards[i].ratio * 1.2 };
        }
    }

    // Calculate progress to next level (0-100%)
    if (nextLevel) {
        const range = nextLevel.ratio - currentLevel.ratio;
        const current = ratio - currentLevel.ratio;
        progress = Math.min(100, Math.max(0, (current / range) * 100));
    }

    return {
        level: currentLevel.level,
        ratio: ratio.toFixed(2),
        progress: Math.round(progress),
        nextLevel: nextLevel.level,
        nextTarget: Math.round(nextLevel.ratio * bodyweight)
    };
};

export const calculateRunLevel = (fiveKTime) => {
    const standards = STRENGTH_STANDARDS.run;
    // Lower is better
    let currentLevel = { level: 'Beginner', value: 45 };
    let nextLevel = standards[0];
    let progress = 0;

    for (let i = 0; i < standards.length; i++) {
        if (fiveKTime <= standards[i].value) {
            currentLevel = standards[i];
            nextLevel = standards[i + 1] || { level: 'Olympian', value: 13 };
        }
    }

    // Progress is inverse for running (time goes down)
    const range = currentLevel.value - nextLevel.value;
    const current = currentLevel.value - fiveKTime;
    progress = Math.min(100, Math.max(0, (current / range) * 100)); // Simplified linear approx

    return {
        level: currentLevel.level,
        value: fiveKTime,
        progress: Math.round(progress),
        nextLevel: nextLevel.level,
        nextTarget: nextLevel.value
    };
};
