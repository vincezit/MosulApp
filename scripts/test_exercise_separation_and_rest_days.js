import { normalizeExerciseName, getLiftKey, getLiftFamily, getExerciseFingerprint, normalizeProgram } from '../src/utils/helpers.js';

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`  ✓ ${message}`);
        passed++;
    } else {
        console.error(`  ✗ FAIL: ${message}`);
        failed++;
    }
}

console.log('\n========================================================');
console.log('--- TEST 1: Exercise Name Normalization Scrapped ---');
console.log('========================================================');

const testCases = [
    { input: 'Fly', expected: 'Fly' },
    { input: 'Cable Fly', expected: 'Cable Fly' },
    { input: 'Reverse Fly', expected: 'Reverse Fly' },
    { input: 'Reverse Cable Fly', expected: 'Reverse Cable Fly' },
    { input: 'Pec Deck', expected: 'Pec Deck' },
    { input: 'Pec Fly', expected: 'Pec Fly' },
    { input: 'Incline DB Bench', expected: 'Incline DB Bench' },
    { input: '   Reverse   Fly   ', expected: 'Reverse Fly' }
];

testCases.forEach(({ input, expected }) => {
    const result = normalizeExerciseName(input);
    assert(result === expected, `normalizeExerciseName("${input}") === "${expected}" (got "${result}")`);
});

console.log('\n========================================================');
console.log('--- TEST 2: Disambiguated getLiftKey and Families ---');
console.log('========================================================');

const keyCases = [
    { name: 'Reverse Fly', expectedKey: 'rear_delt_fly', expectedFam: 'ohp' },
    { name: 'Reverse Cable Fly', expectedKey: 'rear_delt_fly', expectedFam: 'ohp' },
    { name: 'Rear Delt Fly', expectedKey: 'rear_delt_fly', expectedFam: 'ohp' },
    { name: 'Cable Fly', expectedKey: 'cable_fly', expectedFam: 'bench' },
    { name: 'Pec Deck', expectedKey: 'pec_deck', expectedFam: 'bench' },
    { name: 'Fly', expectedKey: 'chest_fly', expectedFam: 'bench' },
    { name: 'Chest Fly', expectedKey: 'chest_fly', expectedFam: 'bench' },
];

keyCases.forEach(({ name, expectedKey, expectedFam }) => {
    const key = getLiftKey(name);
    const fam = getLiftFamily(key);
    assert(key === expectedKey, `getLiftKey("${name}") === "${expectedKey}" (got "${key}")`);
    assert(fam === expectedFam, `getLiftFamily("${key}") === "${expectedFam}" (got "${fam}")`);
});

console.log('\n========================================================');
console.log('--- TEST 3: Fingerprint & Search Equivalence ---');
console.log('========================================================');

const fpReverse = getExerciseFingerprint('Reverse Fly');
const fpFlyReverse = getExerciseFingerprint('Fly Reverse');
const fpCableFly = getExerciseFingerprint('Cable Fly');
const fpRevCableFly = getExerciseFingerprint('Reverse Cable Fly');

assert(fpReverse === fpFlyReverse, `Reverse Fly and Fly Reverse share fingerprint "${fpReverse}"`);
assert(fpReverse !== fpCableFly, `Reverse Fly ("${fpReverse}") !== Cable Fly ("${fpCableFly}")`);
assert(fpRevCableFly !== fpCableFly, `Reverse Cable Fly ("${fpRevCableFly}") !== Cable Fly ("${fpCableFly}")`);
assert(fpRevCableFly !== fpReverse, `Reverse Cable Fly ("${fpRevCableFly}") !== Reverse Fly ("${fpReverse}")`);

console.log('\n========================================================');
console.log('--- TEST 4: Program Rest Day Cleanliness ---');
console.log('========================================================');

const dirtyProgram = {
    1: {
        name: 'Day 1 - Push',
        exercises: [
            { name: 'Bench Press', sets: 3 },
            { name: 'Cable Fly', sets: 3 }
        ]
    },
    2: {
        name: 'Rest Day',
        exercises: [
            { name: 'Rest Day', type: 'rest', reps: '1', rpe: '0' }
        ]
    },
    3: {
        name: 'Day 3 - Pull',
        exercises: [
            { name: 'Barbell Row', sets: 3 },
            { name: 'Reverse Fly', sets: 3 }
        ]
    }
};

const cleaned = normalizeProgram(dirtyProgram);

assert(cleaned[1].exercises.length === 2, 'Day 1 keeps 2 strength exercises');
assert(cleaned[1].exercises[1].name === 'Cable Fly', 'Cable Fly kept as Cable Fly');
assert(cleaned[2].exercises.length === 0, 'Rest Day dummy exercise purged -> 0 exercises');
assert(cleaned[3].exercises.length === 2, 'Day 3 keeps 2 strength exercises');
assert(cleaned[3].exercises[1].name === 'Reverse Fly', 'Reverse Fly kept as Reverse Fly');

console.log('\n========================================================');
console.log('--- TEST 5: Rest Day Isolation Against 5-Month-Old Workout Logs ---');
console.log('========================================================');

// Simulate Dashboard displayData resolution for Day 2 (Rest Day) when ancient Day 2 workout logs exist
function resolveDisplayDataExercises({ currentDay, trueDay, dayData, logs, sessionId, lastAdvanceDate, sessionDate, drafts = {}, program = {} }) {
    const isCurrentOrFutureDay = currentDay >= trueDay;
    const todayStr = '2026-11-02';

    const isTemplateRest = !dayData || !dayData.exercises || dayData.exercises.length === 0 || dayData.name?.toLowerCase().includes('rest');
    const hasSessionOverride = !!program["s" + currentDay];

    const rawPlanned = (dayData ? (dayData.exercises || dayData.lifts || []) : [])
        .filter(ex => ex && ex.type !== 'rest' && !String(ex.name || ex).toLowerCase().includes('rest'));
    const plannedExercises = rawPlanned.map((ex, idx) => {
        if (typeof ex === 'string') return { name: normalizeExerciseName(ex), sets: 3, id: `plan-${currentDay}-${idx}` };
        return { ...ex, name: normalizeExerciseName(ex.name || ex), id: ex.id || `plan-${currentDay}-${idx}` };
    });

    if (isTemplateRest && (!hasSessionOverride || plannedExercises.length === 0)) {
        const activeSessionExercises = [];
        if (isCurrentOrFutureDay && Array.isArray(logs)) {
            logs.forEach(l => {
                if (l.type === 'skip' || l.type === 'rest' || l.type === 'raid_boss_victory') return;
                const matchesSession = sessionId && l.sessionId && String(l.sessionId) === String(sessionId);
                const matchesToday = l.timestamp && new Date(l.timestamp).toISOString().slice(0, 10) === todayStr && (String(l.programDay) === String(currentDay) || String(l.day) === String(currentDay));
                if (matchesSession || matchesToday) {
                    const cleanName = normalizeExerciseName(l.exercise || (l.type === 'run' ? 'Running' : String(l.type)));
                    activeSessionExercises.push({ name: cleanName, sets: 3, id: l.id });
                }
            });
        }
        return activeSessionExercises;
    }

    const rawCandidateLogs = (Array.isArray(logs) ? logs : []).filter(l => {
        if (l.type === 'skip' || l.type === 'rest' || l.type === 'raid_boss_victory') return false;
        const matchesDayNum = String(l.programDay) === String(currentDay) || String(l.day) === String(currentDay);
        if (!matchesDayNum) return false;
        const daysOld = (new Date('2026-11-02').getTime() - Number(l.timestamp || 0)) / (1000 * 60 * 60 * 24);
        return daysOld <= 45;
    });

    if (rawCandidateLogs.length === 0) return plannedExercises;
    if (isTemplateRest) return [];
    return rawCandidateLogs;
}

const ancientLogs = [
    {
        id: 'old_bench',
        exercise: 'Bench Press',
        programDay: 2,
        day: 2,
        timestamp: new Date('2026-06-15T10:00:00').getTime(),
        sets: [{ weight: 100, reps: 5 }]
    },
    {
        id: 'old_fly',
        exercise: 'Cable Fly',
        programDay: 2,
        day: 2,
        timestamp: new Date('2026-06-15T10:15:00').getTime(),
        sets: [{ weight: 15, reps: 12 }]
    }
];

// Historical Rest Day view (currentDay: 2, trueDay: 3)
const histRestExercises = resolveDisplayDataExercises({
    currentDay: 2,
    trueDay: 3,
    dayData: { name: 'Day 2 - Rest', exercises: [] },
    logs: ancientLogs,
    sessionId: 99999,
    lastAdvanceDate: '2026-11-02',
    sessionDate: '2026-11-01'
});
assert(histRestExercises.length === 0, 'Historical rest day must have 0 exercises (ancient logs isolated)');

// Current Rest Day view (currentDay: 2, trueDay: 2)
const liveRestExercises = resolveDisplayDataExercises({
    currentDay: 2,
    trueDay: 2,
    dayData: { name: 'Day 2 - Rest', exercises: [] },
    logs: ancientLogs,
    sessionId: 99999,
    lastAdvanceDate: '2026-11-02',
    sessionDate: '2026-11-02'
});
assert(liveRestExercises.length === 0, 'Live rest day entered today must have 0 exercises (ancient logs isolated)');

console.log('\n========================================================');
console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log('========================================================\n');

if (failed > 0) process.exit(1);
