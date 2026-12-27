import assert from 'node:assert/strict';
import process from 'node:process';
import { adaptProgramToInternal } from '../src/utils/programLoader.js';
import {
    buildTrainingOverview,
    buildCoachSystemPrompt,
    buildProgramJsonPrompt,
    extractRecentExerciseNames,
    extractJsonFromText,
    validateAndParseProgramJson,
    estimateTokens
} from '../src/utils/aiCoachExport.js';

let passed = 0;
let failed = 0;

function test(name, fn) {
    try {
        fn();
        console.log(`  PASS: ${name}`);
        passed += 1;
    } catch (err) {
        console.error(`  FAIL: ${name}`);
        console.error(`        ${err.message}`);
        failed += 1;
    }
}

console.log('Running AI Coach Export & Program Import Logic Suite...\n');

const NOW = new Date('2026-12-26T12:00:00Z').getTime();
const DAY_MS = 86400 * 1000;

const sampleLogs = [
    // Inside 28d window - Day 1 (20 days ago)
    {
        id: 'log-1',
        timestamp: NOW - 20 * DAY_MS,
        exercise: 'Squat (Low Bar)',
        type: 'lift',
        sets: [
            { weight: 60, reps: 5, setType: 'warmup' },
            { weight: 135, reps: 3, rpe: 8 },
            { weight: 135, reps: 3, rpe: 8.5 }
        ]
    },
    // Duplicate of log-1 (should be deduplicated)
    {
        id: 'log-1',
        timestamp: NOW - 20 * DAY_MS,
        exercise: 'Squat (Low Bar)',
        type: 'lift',
        sets: [{ weight: 135, reps: 3, rpe: 8 }]
    },
    // Inside 28d window - Day 2 (10 days ago, progressed)
    {
        id: 'log-2',
        timestamp: NOW - 10 * DAY_MS,
        exercise: 'Squat (Low Bar)',
        type: 'lift',
        sets: [
            { weight: 145, reps: 1, rpe: 8 },
            { weight: 140, reps: 3, rpe: 8.5 },
            { weight: 140, reps: 3, rpe: 8.5 }
        ]
    },
    {
        id: 'log-3',
        timestamp: NOW - 10 * DAY_MS + 1000,
        exercise: 'Bench Press',
        type: 'lift',
        sets: [
            { weight: 100, reps: 3, rpe: 9 },
            { weight: 95, reps: 5, rpe: 8.5 }
        ]
    },
    // Endurance log with sensitive GPS route (route must NEVER leak)
    {
        id: 'log-4',
        timestamp: NOW - 5 * DAY_MS,
        exercise: 'Tempo Run',
        type: 'run',
        sportType: 'run',
        distance: 10.5,
        duration: 52.5,
        pace: 5.0,
        rpe: 7.5,
        route: [{ lat: 48.1351, lng: 11.5820 }, { lat: 48.1400, lng: 11.5900 }]
    },
    // Rest & skip logs + non-training community jury log (must NOT leak into exercise names)
    { id: 'log-5', timestamp: NOW - 4 * DAY_MS, type: 'rest' },
    { id: 'log-6', timestamp: NOW - 2 * DAY_MS, type: 'skip' },
    { id: 'log-jury', timestamp: NOW - 1 * DAY_MS, exercise: 'Community Jury Review', type: 'jury' },
    // Outside 28d window (40 days ago) - should be excluded for 28d window, included for 56d
    {
        id: 'log-old',
        timestamp: NOW - 40 * DAY_MS,
        exercise: 'Deadlift',
        type: 'lift',
        sets: [{ weight: 190, reps: 2, rpe: 9 }]
    }
];

const sampleProgram = {
    1: {
        name: 'Heavy Lower',
        exercises: [
            { name: 'Squat (Low Bar)', sets: 4, reps: '1,3,3,3', rpe: '8,8.5,8.5,8.5' },
            { name: 'Bench Press', sets: 3, reps: '5', rpe: '8' }
        ]
    },
    2: { name: 'Rest Day', exercises: [] }
};

test('1. Empty/new-user overview handles missing data gracefully', () => {
    const overview = buildTrainingOverview({ logs: [], program: {}, now: NOW });
    assert.match(overview, /WINDOW\(28d\): no logged sessions yet/);
    assert.ok(estimateTokens(overview) > 0);
});

test('2. Overview aggregates strength, cardio, rest/skip, deduplicates, and filters window', () => {
    const overview28 = buildTrainingOverview({
        logs: sampleLogs,
        program: sampleProgram,
        user1RM: { squat: 165, bench: 115, deadlift: 210 },
        mheStates: { squat: { e1rm: 168.4 } },
        userRunProfile: { fiveKTime: 22.5, weeklyVol: 25 },
        includeDemographics: true,
        userBodyweight: 82,
        userAge: 28,
        userSex: 'M',
        expLevel: 'adv',
        preferredRestSec: 180,
        fatiguePools: { cnsChronic: 0.24, axial: 0.35, muscles: { quads: { structural: 0.42 }, chest: { structural: 0.02 } } },
        dailyReadiness: { sleep: 7, stress: 3, soreness: 4, score: 78 },
        windowDays: 28,
        now: NOW
    });

    // Profile & active program
    assert.match(overview28, /PROFILE:.*bw=82kg.*exp=adv.*rest_cap=180s/);
    assert.match(overview28, /1rm_kg\[sq=165,bp=115,dl=210\]/);
    assert.match(overview28, /run_base\[5k=22:30,wk=25km\]/);
    assert.match(overview28, /ACTIVE_PROGRAM:/);
    assert.match(overview28, /d1\(Heavy Lower\): Squat \(Low Bar\) 4x1,3,3,3@8,8\.5,8\.5,8\.5/);
    assert.match(overview28, /d2:rest/);

    // Window filtering: Deadlift (40d ago) excluded in 28d, Squat warm-up excluded (5 working sets total)
    assert.doesNotMatch(overview28, /Deadlift:/);
    assert.match(overview28, /Squat \(Low Bar\): 2d\/5s/);
    assert.match(overview28, /CARDIO_DIGEST: sessions=1 \| vol=10\.5km/);
    assert.match(overview28, /rest=1 skip=1/);

    // Fatigue & readiness
    assert.match(overview28, /FATIGUE_NOW: cns=0\.24 axial=0\.35 \| muscles\[quads:0\.42\] \| readiness\(sleep=7,stress=3,sore=4,score=78\)/);

    // Privacy check: no GPS coordinates leaked
    assert.doesNotMatch(overview28, /48\.1351|11\.5820/);

    // 56d window DOES include Deadlift
    const overview56 = buildTrainingOverview({ logs: sampleLogs, windowDays: 56, now: NOW });
    assert.match(overview56, /Deadlift: 1d\/1s/);
});

test('3. Step 1 system prompt includes roleplay, bounded workflow, intake, anti-generic rules, and mandatory Step 2 handoff', () => {
    const overview = buildTrainingOverview({ logs: sampleLogs, program: sampleProgram, now: NOW });
    const step1 = buildCoachSystemPrompt(overview);

    assert.match(step1, /personal trainer/i);
    assert.match(step1, /reply 1:.*do NOT output a full program or JSON/i);
    assert.match(step1, /reply 2:.*complete proposed training program/i);
    assert.match(step1, /paste the Step 2 JSON formatting prompt/i);
    assert.match(step1, /NEVER output JSON before receiving the Step 2 formatting prompt/i);
    assert.match(step1, /sleep/i);
    assert.match(step1, /nutrition/i);
    assert.match(step1, /cookie-cutter|least-variance/i);
    assert.match(step1, /equipment/i);
    assert.match(step1, /\[TRAINING_DATA\]/);
    assert.doesNotMatch(step1, /"weeks":\[/); // Schema must NOT pollute Step 1
    assert.ok(estimateTokens(step1) < 900, `Expected compact Step 1 (<900 tokens), got ${estimateTokens(step1)}`);
});

test('4. Step 2 JSON prompt includes exact schema, rest_sec, integer reps rule, and filters non-training logs', () => {
    const recent = extractRecentExerciseNames(sampleLogs, [], sampleProgram);
    assert.ok(recent.includes('Squat (Low Bar)'));
    assert.ok(recent.includes('Bench Press'));
    assert.equal(recent.includes('Community Jury Review'), false, 'Non-training jury logs must not leak into exercise hints');

    const step2 = buildProgramJsonPrompt({ recentExercises: recent });
    assert.match(step2, /do NOT use a setScheme array/i);
    assert.match(step2, /rest_sec/);
    assert.match(step2, /not hyphen ranges/i);
    assert.match(step2, /Squat \(Low Bar\)/);
    assert.match(step2, /"weeks":\[/);
    assert.ok(estimateTokens(step2) < 420, `Expected compact Step 2 (<420 tokens), got ${estimateTokens(step2)}`);
});

test('5. Round-trip import: fenced LLM JSON parses, validates, and adapts via adaptProgramToInternal', () => {
    const llmReply = [
        'Here is your finalized StrengthOpti program:',
        '```json',
        JSON.stringify({
            id: 'coach_hybrid_4d',
            metadata: {
                title: 'Coach Hybrid 4-Day',
                author: 'AI Coach',
                level: 'Advanced',
                goal: 'Hybrid',
                description: 'Strength + aerobic base',
                tags: ['hybrid']
            },
            configuration: { duration_weeks: 1, frequency: 4 },
            weeks: [
                {
                    name: 'Week 1',
                    days: [
                        {
                            day_number: 1,
                            name: 'Heavy Lower & Bench',
                            exercises: [
                                { name: 'Squat (Low Bar)', sets: 4, reps: '1,3,3,3', rpe: '8,8.5,8.5,8.5', rest_sec: 210, group: 'lower_squat', type: 'strength' },
                                { name: 'Bench Press', sets: 3, reps: '5', rpe: '8', rest_sec: 180, group: 'upper_push', type: 'strength' }
                            ]
                        },
                        {
                            day_number: 2,
                            name: 'Rest',
                            exercises: []
                        },
                        {
                            day_number: 3,
                            name: 'Threshold Run',
                            exercises: [
                                { name: 'Tempo Run', sets: 1, reps: '8km', rpe: '7.5', group: 'cardio', type: 'run' }
                            ]
                        }
                    ]
                }
            ]
        }, null, 2),
        '```',
        'Let me know how Week 1 feels!'
    ].join('\n');

    const extracted = extractJsonFromText(llmReply);
    assert.ok(extracted.startsWith('{') && extracted.endsWith('}'));

    const result = validateAndParseProgramJson(llmReply, { squat: 165, bench: 115 });
    assert.equal(result.valid, true, `Expected valid, got errors: ${JSON.stringify(result.errors)}`);
    assert.equal(result.summary.title, 'Coach Hybrid 4-Day');
    assert.equal(result.summary.weeksCount, 1);
    assert.equal(result.summary.trainingDays, 2);
    assert.equal(result.summary.totalExercises, 3);

    // Check adapted internalProgram structure
    const day1 = result.internalProgram[1];
    assert.equal(day1.name, 'Heavy Lower & Bench');
    assert.equal(day1.exercises.length, 2);
    assert.equal(day1.exercises[0].setScheme.length, 4);
    assert.equal(day1.exercises[0].setScheme[0].type, 'primer');
    assert.equal(day1.exercises[0].setScheme[0].targetRest, 210);
    assert.equal(day1.exercises[0].restSec, 210);
    assert.equal(day1.exercises[0].setScheme[1].reps, 3);
    assert.equal(day1.exercises[0].setScheme[1].rpe, 8.5);
    assert.ok(day1.exercises[0].targetLoad > 0, 'Expected targetLoad computed from user1RM');

    const day2 = result.internalProgram[2];
    assert.equal(day2.exercises.length, 0);
});

test('6. Rejects malformed JSON, missing weeks, empty exercises, and strips prototype pollution keys', () => {
    assert.equal(validateAndParseProgramJson('').valid, false);
    assert.equal(validateAndParseProgramJson('{bad json').valid, false);
    assert.equal(validateAndParseProgramJson('{"metadata":{"title":"No weeks"}}').valid, false);
    assert.equal(validateAndParseProgramJson('{"weeks":[{"days":[{"day_number":1,"exercises":[]}]}]}').valid, false);

    // Prototype pollution check
    const polluted = '{"__proto__":{"polluted":true},"weeks":[{"days":[{"day_number":1,"name":"D1","exercises":[{"name":"Squat","sets":3,"reps":"5","rpe":"8"}]}]}]}';
    const res = validateAndParseProgramJson(polluted);
    assert.equal(res.valid, true);
    assert.equal(({}).polluted, undefined);
    assert.equal(Object.prototype.hasOwnProperty.call(res.programJson, '__proto__'), false);
});

test('Demographics require explicit opt-in independently of other toggles', () => {
    const profile = { userAge: 28, userSex: 'M', userBodyweight: 82, includeProgram: false, includeFatigue: false };
    assert.doesNotMatch(buildTrainingOverview(profile), /age=|sex=|bw=/);
    assert.match(buildTrainingOverview({ ...profile, includeDemographics: true }), /sex=m.*age=28.*bw=82kg/);
});

test('Reject oversized input, deep metadata, invalid days and excessive set lists before conversion', () => {
    const day = { day_number: 1, exercises: [{ name: 'Squat', sets: 3, reps: '5' }] };
    const plan = { weeks: [{ days: [day] }] };
    const excessiveSets = { weeks: Array(7).fill({ days: [{
        exercises: Array(32).fill({ name: 'Squat', sets: 50 })
    }] }) };
    const invalid = [
        JSON.stringify(excessiveSets),
        ' '.repeat(256 * 1024) + JSON.stringify(plan),
        JSON.stringify({ ...plan, metadata: { nested: Array.from({ length: 16 }).reduce(value => [value], 0) } }),
        ...[0, -1, 1.5, '2', 10, 1e9].map(day_number => JSON.stringify({ weeks: [{ days: [{ ...day, day_number }] }] })),
        JSON.stringify({ weeks: [{ days: [day, day] }] }),
        JSON.stringify({ weeks: Array(53).fill(plan.weeks[0]) }),
        ...[{ sets: 51 }, { reps: '1,2' }, { rpe: [] }, { name: {} }, { note: 123 }].map(fields =>
            JSON.stringify({ weeks: [{ days: [{ exercises: [{ ...day.exercises[0], ...fields }] }] }] }))
    ];
    assert.deepEqual(adaptProgramToInternal(excessiveSets), {});
    assert.deepEqual(adaptProgramToInternal({ weeks: [{ days: [{ ...day, day_number: 1e9 }] }] }), {});
    for (const text of invalid) {
        const result = validateAndParseProgramJson(text);
        assert.equal(result.valid, false);
        assert.ok(result.errors.length);
    }
});

console.log(`\nResults: ${passed} passed, ${failed} failed.`);
if (failed > 0) process.exit(1);
