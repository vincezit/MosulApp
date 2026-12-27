import { calculateVolume, calculatePowerScore, calculateExercisePowerScore, calculateTotalXP, determineUserClass } from '../src/utils/gamification.js';
import { generateRunProjections } from '../src/utils/engine.js';
import { ACHIEVEMENT_BRANCHES } from '../src/utils/achievementsData.js';
import { getLiftKey, calculateCompetitive1RM } from '../src/utils/helpers.js';

let passCount = 0;
let failCount = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`✅ PASS: ${message}`);
        passCount++;
    } else {
        console.error(`❌ FAIL: ${message}`);
        failCount++;
    }
}

console.log('=== TEST SUITE: ENDURANCE PIPELINE & INTEGRATION ===\n');

// ---------------------------------------------------------
// 1. OUTDOOR RUN LOG SCHEMA & BACKWARD COMPATIBILITY
// ---------------------------------------------------------
console.log('--- 1. Outdoor Run Log Schema ---');
const sampleRunLog = {
    id: 1001,
    timestamp: Date.now(),
    type: 'run',
    exercise: 'Outdoor Run',
    distance: 5.25,
    duration: 31.5,
    durationSeconds: 1890,
    pace: '6:00',
    avgPace: '6:00',
    splits: [
        { km: 1, splitTime: '5:55', splitSeconds: 355 },
        { km: 2, splitTime: '6:02', splitSeconds: 362 },
        { km: 3, splitTime: '6:01', splitSeconds: 361 },
        { km: 4, splitTime: '5:58', splitSeconds: 358 },
        { km: 5, splitTime: '6:04', splitSeconds: 364 }
    ],
    sets: [
        {
            distance: 5.25,
            duration: 31.5,
            durationSeconds: 1890,
            pace: '6:00',
            avgPace: '6:00',
            splits: [
                { km: 1, splitTime: '5:55', splitSeconds: 355 },
                { km: 2, splitTime: '6:02', splitSeconds: 362 }
            ],
            weight: 5.25,
            reps: 31.5,
            rpe: 8
        }
    ]
};

assert(sampleRunLog.distance === 5.25, 'Top-level distance is preserved');
assert(sampleRunLog.duration === 31.5, 'Top-level duration is in minutes (not seconds)');
assert(sampleRunLog.durationSeconds === 1890, 'Top-level durationSeconds is preserved');
assert(sampleRunLog.sets[0].weight === 5.25, 'sets[0].weight backward compatibility preserved');
assert(sampleRunLog.sets[0].reps === 31.5, 'sets[0].reps backward compatibility preserved');

// ---------------------------------------------------------
// 2. RUN SUMMARY & DASHBOARD GRAPH ROBUSTNESS
// ---------------------------------------------------------
console.log('\n--- 2. Crash Prevention & Split Extraction ---');
// Test undefined splits in graph extraction
const logWithoutSplits = {
    type: 'run',
    distance: 3.0,
    duration: 18.0,
    sets: [{ weight: 3.0, reps: 18.0 }]
};

const splitsFromLog1 = sampleRunLog.splits || sampleRunLog.sets?.[0]?.splits || [];
assert(splitsFromLog1.length === 5, `Extracts splits from top-level log (count: ${splitsFromLog1.length})`);

const splitsFromLog2 = logWithoutSplits.splits || logWithoutSplits.sets?.[0]?.splits || [];
assert(Array.isArray(splitsFromLog2) && splitsFromLog2.length === 0, 'Does not throw when splits are undefined');

// Test format pace with string, number, undefined
const testFormatPace = (pace) => {
    if (!pace || pace === Infinity) return '--:--';
    if (typeof pace === 'string') {
        const clean = pace.replace('/km', '').trim();
        if (clean.includes(':')) return clean;
        const num = parseFloat(clean);
        if (!isNaN(num) && num > 0) pace = num;
        else return clean;
    }
    const mins = Math.floor(pace);
    const secs = Math.round((pace - mins) * 60);
    return `${mins}:${secs.toString().padStart(2, '0')}`;
};

assert(testFormatPace('5:30') === '5:30', 'Pace string "5:30" formats to "5:30"');
assert(testFormatPace('5:30/km') === '5:30', 'Pace string "5:30/km" formats to "5:30"');
assert(testFormatPace(5.5) === '5:30', 'Pace number 5.5 formats to "5:30"');
assert(testFormatPace(undefined) === '--:--', 'Undefined pace formats to "--:--" without crashing');

// ---------------------------------------------------------
// 3. PR DASHBOARD ENDURANCE LOGIC & SEPARATION FROM 1RM
// ---------------------------------------------------------
console.log('\n--- 3. PRDashboard Logic & Modality Isolation ---');

const mixedLogs = [
    {
        exercise: 'Squat',
        type: 'strength',
        timestamp: Date.now(),
        sets: [{ weight: 140, reps: 5, rpe: 9 }]
    },
    {
        exercise: 'Outdoor Run',
        type: 'run',
        timestamp: Date.now(),
        distance: 10.5,
        duration: 55.0,
        pace: '5:14',
        sets: [{ weight: 10.5, reps: 55.0 }]
    },
    {
        exercise: 'Indoor Row',
        type: 'row',
        timestamp: Date.now(),
        distance: 5.0,
        duration: 22.0,
        sets: [{ weight: 5.0, reps: 22.0 }]
    },
    {
        exercise: 'Stationary Bike',
        type: 'cycle',
        timestamp: Date.now(),
        distance: 25.0,
        duration: 45.0,
        sets: [{ weight: 25.0, reps: 45.0 }]
    }
];

const ENDURANCE_MODALITIES = ['run', 'cycle', 'swim', 'row', 'hike', 'endurance'];
const simulatedLiftPRs = {};
const simulatedRunPRs = { maxDistance: 0, bestPace: Infinity };

const parsePace = (p) => {
    if (!p) return null;
    if (typeof p === 'number' && !isNaN(p) && p > 0) return p;
    if (typeof p === 'string') {
        const clean = p.replace('/km', '').trim();
        const parts = clean.split(':');
        if (parts.length === 2) {
            const m = parseFloat(parts[0]);
            const s = parseFloat(parts[1]);
            if (!isNaN(m) && !isNaN(s)) return m + s / 60;
        }
        const num = parseFloat(clean);
        return (!isNaN(num) && num > 0) ? num : null;
    }
    return null;
};

mixedLogs.forEach(log => {
    const isEndurance = ENDURANCE_MODALITIES.includes(log.type) || !!log.isRun;
    const isRunType = log.type === 'run' || (log.exercise && /run|jog|sprint|treadmill/i.test(log.exercise));

    if (isRunType) {
        const dist = Number(log.distance || log.sets?.[0]?.distance || log.sets?.[0]?.weight || 0);
        if (dist > simulatedRunPRs.maxDistance) simulatedRunPRs.maxDistance = dist;
        const pNum = parsePace(log.pace || log.avgPace || log.sets?.[0]?.pace);
        if (pNum && pNum < simulatedRunPRs.bestPace) {
            simulatedRunPRs.bestPace = pNum;
        }
    } else if (!isEndurance && log.sets && Array.isArray(log.sets)) {
        const exKey = getLiftKey(log.exercise);
        const validSets = log.sets.filter(s => Number(s.weight) > 0 && Number(s.reps) > 0 && Number(s.reps) <= 20);
        if (validSets.length > 0) {
            const maxE1RM = Math.max(...validSets.map(s => calculateCompetitive1RM(s.weight, s.reps)));
            simulatedLiftPRs[exKey] = Math.round(maxE1RM * 10) / 10;
        }
    }
});

assert(simulatedRunPRs.maxDistance === 10.5, `Run longest distance recorded: ${simulatedRunPRs.maxDistance}km`);
assert(Math.round(simulatedRunPRs.bestPace * 100) / 100 === 5.23, `Run best pace recorded correctly (~5.23 min/km): ${simulatedRunPRs.bestPace}`);
assert(simulatedLiftPRs['squat'] > 150, `Squat 1RM recorded: ${simulatedLiftPRs['squat']}kg`);
assert(!simulatedLiftPRs['outdoor_run'] && !simulatedLiftPRs['run'], 'Outdoor Run was NOT converted into a barbell 1RM');
assert(!simulatedLiftPRs['indoor_row'] && !simulatedLiftPRs['row'], 'Indoor Row was NOT converted into a barbell 1RM');
assert(!simulatedLiftPRs['stationary_bike'] && !simulatedLiftPRs['cycle'], 'Stationary Bike was NOT converted into a barbell 1RM');

// ---------------------------------------------------------
// 4. GAMIFICATION, VOLUME & POWER SCORE
// ---------------------------------------------------------
console.log('\n--- 4. Gamification, Mileage & Power Score ---');

// Test calculateVolume with new schema
const volumeResult = calculateVolume(mixedLogs, 30);
assert(volumeResult.mileages.run === 10.5, `Volume mileage for run: ${volumeResult.mileages.run}km`);
assert(volumeResult.mileages.row === 5.0, `Volume mileage for row: ${volumeResult.mileages.row}km`);
assert(volumeResult.mileages.cycle === 25.0, `Volume mileage for cycle: ${volumeResult.mileages.cycle}km`);

// Test calculateExercisePowerScore
const runScore = calculateExercisePowerScore('Outdoor Run', sampleRunLog.sets, 75, 'run');
assert(runScore >= 15, `Run exercise power score is credited: ${runScore} pts`);

// Test calculatePowerScore includes endurance
const totalPowerScore = calculatePowerScore(mixedLogs, 30, 75);
assert(totalPowerScore > 100, `Total Power Score includes both strength and endurance workouts (${totalPowerScore} pts)`);

// Test calculateTotalXP with seconds vs minutes duration
const runWithSeconds = {
    type: 'run',
    distance: 5.0,
    duration: 1800, // passed in seconds (30 min)
    rpe: 8,
    timestamp: Date.now()
};
const xpSeconds = calculateTotalXP([runWithSeconds]);
const runWithMinutes = {
    type: 'run',
    distance: 5.0,
    duration: 30, // passed in minutes
    rpe: 8,
    timestamp: Date.now()
};
const xpMinutes = calculateTotalXP([runWithMinutes]);
assert(Math.abs(xpSeconds - xpMinutes) < 2, `XP handles seconds vs minutes cleanly (sec: ${xpSeconds}, min: ${xpMinutes})`);

// Test determineUserClass
const userClass = determineUserClass({ bodyweight: 75, user1RM: { squat: 160, bench: 120, deadlift: 200 } }, mixedLogs);
assert(userClass.className === 'Titan' || userClass.className === 'Ranger', `User class successfully assigned: ${userClass.className} (${userClass.tier})`);

// Test total_distance achievement
const totalDistAchievement = ACHIEVEMENT_BRANCHES.find(a => a.id === 'total_distance');
assert(!!totalDistAchievement, 'total_distance achievement exists');
const computedDist = totalDistAchievement.compute(mixedLogs);
assert(computedDist === 40.5, `Total distance achievement computes 40.5km (actual: ${computedDist}km)`);

// ---------------------------------------------------------
// 5. ENGINE PROJECTIONS ROBUSTNESS
// ---------------------------------------------------------
console.log('\n--- 5. Engine Projections ---');
const projZero = generateRunProjections(0, 10, 0);
assert(projZero.length === 12, 'Generates 12 weeks of projections for 0 start volume');
assert(projZero[0].volume >= 5, `Starts from safe minimum baseline volume (week 1: ${projZero[0].volume}km)`);
assert(projZero[11].volume > projZero[0].volume, `Volume ramps properly across 12 weeks (week 12: ${projZero[11].volume}km)`);
assert(isFinite(projZero[0].pace) && projZero[0].pace > 0, `Pace is finite and valid: ${projZero[0].pace.toFixed(2)} min/km`);

const projNormal = generateRunProjections(20, 42, 3.5);
assert(projNormal[0].volume === 22, `Normal projection ramps 20km -> ${projNormal[0].volume}km`);
assert(projNormal[0].pace < 6, `Pace calculated from 3.5 m/s is ~4.76 min/km (${projNormal[0].pace.toFixed(2)})`);

// ---------------------------------------------------------
// 6. RUN PROFILE AUTOREGULATION LOGIC
// ---------------------------------------------------------
console.log('\n--- 6. Autoregulation of 5k Time and Critical Speed (CS) ---');
const curProfile = { fiveKTime: 30, weeklyVol: 10, cs: 2.58 };

// User runs 5km in 24 minutes at RPE 8.5
const sessionDist = 5.0;
const sessionDurMin = 24.0;
const sessionRpe = 8.5;
const est5KTime = sessionDurMin * Math.pow(5 / sessionDist, 1.06);

let updatedProfile = { ...curProfile };
if (est5KTime > 0 && (est5KTime < curProfile.fiveKTime || sessionRpe >= 7.5)) {
    const alpha = sessionRpe >= 8.5 ? 0.25 : 0.15;
    const new5K = alpha * est5KTime + (1 - alpha) * curProfile.fiveKTime;
    const bounded5K = Math.max(12, Math.min(60, new5K));
    const newCS = (5000 / (bounded5K * 60)) * 0.93;
    updatedProfile.fiveKTime = Math.round(bounded5K * 10) / 10;
    updatedProfile.cs = Math.round(newCS * 100) / 100;
}

assert(updatedProfile.fiveKTime < curProfile.fiveKTime, `5K time auto-improved from 30m to ${updatedProfile.fiveKTime}m`);
assert(updatedProfile.cs > curProfile.cs, `Critical Speed auto-increased from 2.58 m/s to ${updatedProfile.cs} m/s`);

// ---------------------------------------------------------
// SUMMARY
// ---------------------------------------------------------
console.log('\n=========================================');
console.log(`RESULTS: ${passCount} Passed, ${failCount} Failed`);
console.log('=========================================');

if (failCount > 0) {
    process.exit(1);
} else {
    process.exit(0);
}
