import assert from 'assert';
import { shouldAutoAdvanceDay, convertDraftsToLogs, executeAutoAdvance } from '../src/utils/sessionAutoAdvance.js';
import { toLocalDateStr } from '../src/utils/helpers.js';

console.log("=== RUNNING AUTO-ADVANCE COMPLETED DAY TEST SUITE ===");

const sampleProgram = {
    "1": { name: "Push Day", exercises: [{ name: "Bench Press" }, { name: "Incline DB Flye" }] },
    "2": { name: "Rest & Recovery", exercises: [] },
    "3": { name: "Pull Day", exercises: [{ name: "Deadlift" }, { name: "Pull Up" }] },
    "4": { name: "Rest & Recovery", exercises: [] },
    "5": { name: "Leg Day", exercises: [{ name: "Squat" }] },
    "6": { name: "Rest & Recovery", exercises: [] },
    "7": { name: "Rest & Recovery", exercises: [] }
};

// Test 1: Midnight workout protection (training across midnight)
{
    // Monday 23:55 (Oct 26, 2026 23:55:00)
    const setTime = new Date(2026, 9, 26, 23, 55, 0).getTime();
    // Tuesday 00:08 (Oct 27, 2026 00:08:00) -> 13 minutes later
    const openTime = new Date(2026, 9, 27, 0, 8, 0).getTime();

    const logs = [
        {
            id: 'log_bench',
            exercise: 'Bench Press',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const res = shouldAutoAdvanceDay({
        currentDay: 1,
        trueDay: 1,
        logs,
        drafts: {},
        program: sampleProgram,
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, false, "Must NOT auto-advance mid-workout across midnight");
    assert.strictEqual(res.reason, 'session_active_or_too_soon');
    console.log("✓ Test 1 Passed: Midnight lifter protected (13m into new day does not advance)");
}

// Test 2: Morning wake-up after evening workout (next calendar day, > 3.5h)
{
    // Monday 20:30
    const setTime = new Date(2026, 9, 26, 20, 30, 0).getTime();
    // Tuesday 07:15 -> 10.75 hours later
    const openTime = new Date(2026, 9, 27, 7, 15, 0).getTime();

    const logs = [
        {
            id: 'log_bench',
            exercise: 'Bench Press',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const res = shouldAutoAdvanceDay({
        currentDay: 1,
        trueDay: 1,
        logs,
        drafts: {},
        program: sampleProgram,
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, true, "Must auto-advance next morning after evening workout");
    assert.strictEqual(res.nextDay, 2);
    console.log("✓ Test 2 Passed: Morning wake-up auto-advances to Day 2");
}

// Test 3: Morning wake-up after midnight workout (same calendar day, > 5.0h)
{
    // Tuesday 01:15 AM
    const setTime = new Date(2026, 9, 27, 1, 15, 0).getTime();
    // Tuesday 08:30 AM -> 7.25 hours later (SAME calendar day!)
    const openTime = new Date(2026, 9, 27, 8, 30, 0).getTime();

    const logs = [
        {
            id: 'log_bench',
            exercise: 'Bench Press',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const res = shouldAutoAdvanceDay({
        currentDay: 1,
        trueDay: 1,
        logs,
        drafts: {},
        program: sampleProgram,
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, true, "Must auto-advance on same calendar day if sleep window >= 5.0h passed");
    assert.strictEqual(res.nextDay, 2);
    console.log("✓ Test 3 Passed: Same calendar day wake-up (1am -> 8:30am) auto-advances to Day 2");
}

// Test 4: Same calendar day active session (< 5.0h)
{
    // Tuesday 14:00 PM
    const setTime = new Date(2026, 9, 27, 14, 0, 0).getTime();
    // Tuesday 15:30 PM -> 1.5 hours later
    const openTime = new Date(2026, 9, 27, 15, 30, 0).getTime();

    const logs = [
        {
            id: 'log_bench',
            exercise: 'Bench Press',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const res = shouldAutoAdvanceDay({
        currentDay: 1,
        trueDay: 1,
        logs,
        drafts: {},
        program: sampleProgram,
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, false, "Must NOT auto-advance during daytime break under 5h");
    assert.strictEqual(res.reason, 'session_active_or_too_soon');
    console.log("✓ Test 4 Passed: 1.5h daytime break does not falsely auto-advance");
}

// Test 5: Untouched workout day (0 activity)
{
    // Tuesday 10:00 AM. 0 logs, 0 drafts. Opened 2 days later.
    const openTime = new Date(2026, 9, 29, 10, 0, 0).getTime();

    const res = shouldAutoAdvanceDay({
        currentDay: 3, // Pull Day (workout day)
        trueDay: 3,
        logs: [],
        drafts: {},
        program: sampleProgram,
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, false, "Untouched workout day must NEVER auto-advance");
    assert.strictEqual(res.reason, 'untouched_workout_day');
    console.log("✓ Test 5 Passed: Untouched workout day stays waiting for the lifter");
}

// Test 6: Historical day protection (viewing past day)
{
    const setTime = new Date(2026, 9, 20, 10, 0, 0).getTime();
    const openTime = new Date(2026, 9, 27, 10, 0, 0).getTime();

    const logs = [
        {
            id: 'log_old',
            exercise: 'Bench Press',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const res = shouldAutoAdvanceDay({
        currentDay: 1, // Viewing Day 1
        trueDay: 5,    // Live day is Day 5!
        logs,
        drafts: {},
        program: sampleProgram,
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, false, "Viewing historical day must not auto-advance");
    assert.strictEqual(res.reason, 'historical_day');
    console.log("✓ Test 6 Passed: Historical day browsing is protected");
}

// Test 7: Uncommitted draft conversion and full auto-advance execution
{
    const setTime = new Date(2026, 9, 26, 20, 0, 0).getTime();
    const openTime = new Date(2026, 9, 27, 8, 0, 0).getTime();

    const drafts = {
        "1-Bench Press": [
            { weight: 100, reps: 5, rpe: 8, type: 'normal' },
            { weight: 100, reps: 5, rpe: 8.5, type: 'normal' }
        ],
        "1-Incline DB Flye": [
            { weight: 24, reps: 10, rpe: 7.5, type: 'normal' }
        ]
    };
    drafts["1-Bench Press"]._lastModified = setTime;

    const execRes = executeAutoAdvance({
        currentDay: 1,
        trueDay: 1,
        logs: [],
        drafts,
        program: sampleProgram,
        lastAdvanceDate: '2026-10-25',
        sessionId: 1111,
        peakXP: 500,
        userStats: { xp: 500 },
        now: openTime
    });

    assert.strictEqual(execRes.advanced, true, "Must successfully auto-advance");
    assert.strictEqual(execRes.previousDay, 1);
    assert.strictEqual(execRes.nextCurrentDay, 2);
    assert.strictEqual(execRes.newConvertedLogs.length, 2, "Must convert both drafts to committed logs");
    assert.strictEqual(execRes.newConvertedLogs[0].exercise, "Bench Press");
    assert.strictEqual(execRes.newConvertedLogs[1].exercise, "Incline DB Flye");
    assert.strictEqual(execRes.newConvertedLogs[0].status, "committed");
    assert.strictEqual(execRes.newConvertedLogs[1].status, "committed");
    assert.strictEqual(Object.keys(execRes.cleanedDrafts).length, 0, "Day 1 drafts must be cleaned");
    assert.ok(execRes.earnedXP > 0, "Must calculate and award earned session XP");
    assert.strictEqual(execRes.nextPeakXP, 500 + execRes.earnedXP);
    console.log(`✓ Test 7 Passed: Uncommitted drafts converted to logs, awarded +${execRes.earnedXP} XP, advanced to Day 2`);
}

// Test 8: Partial logs (1 saved + 1 in draft) without duplicates
{
    const setTime = new Date(2026, 9, 26, 20, 0, 0).getTime();
    const openTime = new Date(2026, 9, 27, 8, 0, 0).getTime();

    const existingLogs = [
        {
            id: 'log_bench_saved',
            exercise: 'Bench Press',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const drafts = {
        "1-Bench Press": [{ weight: 100, reps: 5, rpe: 8 }], // Stale draft of already committed exercise
        "1-Incline DB Flye": [{ weight: 24, reps: 10, rpe: 8 }] // Uncommitted exercise
    };

    const execRes = executeAutoAdvance({
        currentDay: 1,
        trueDay: 1,
        logs: existingLogs,
        drafts,
        program: sampleProgram,
        lastAdvanceDate: '2026-10-25',
        sessionId: 1111,
        peakXP: 500,
        userStats: { xp: 500 },
        now: openTime
    });

    assert.strictEqual(execRes.advanced, true);
    assert.strictEqual(execRes.newConvertedLogs.length, 1, "Must only convert unlogged Incline DB Flye");
    assert.strictEqual(execRes.newConvertedLogs[0].exercise, "Incline DB Flye");
    assert.strictEqual(execRes.finalLogs.length, 2, "Final logs must have both Bench Press and Incline DB Flye");
    console.log("✓ Test 8 Passed: No duplicate logs created when exercise was already saved");
}

// Test 9: Multi-day gap with scheduled Rest Day
{
    // Monday 20:00 (Day 1: Push Day)
    const setTime = new Date(2026, 9, 26, 20, 0, 0).getTime();
    // Wednesday 08:00 (Tuesday was Day 2: Rest Day)
    const openTime = new Date(2026, 9, 28, 8, 0, 0).getTime();

    const logs = [
        {
            id: 'log_push',
            exercise: 'Bench Press',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const execRes = executeAutoAdvance({
        currentDay: 1,
        trueDay: 1,
        logs,
        drafts: {},
        program: sampleProgram,
        lastAdvanceDate: '2026-10-25',
        sessionId: 1111,
        peakXP: 500,
        userStats: { xp: 500 },
        now: openTime
    });

    assert.strictEqual(execRes.advanced, true);
    assert.strictEqual(execRes.backfilledRestLogs.length, 1, "Must backfill Tuesday's scheduled rest day");
    assert.strictEqual(execRes.backfilledRestLogs[0].type, 'rest');
    assert.strictEqual(execRes.nextCurrentDay, 3, "Advances past Day 2 (rest day) to Day 3 (Wednesday's Pull Day)");
    console.log("✓ Test 9 Passed: Multi-day gap with scheduled rest day correctly backfilled and advanced to Day 3");
}

// Test 10: Multi-day gap with scheduled Workout Day (flexible schedule stops at next workout)
{
    // 4-day push/pull/legs program without rest day between Day 1 and Day 2
    const pushPullProgram = {
        "1": { name: "Push Day", exercises: [{ name: "Bench" }] },
        "2": { name: "Pull Day", exercises: [{ name: "Deadlift" }] },
        "3": { name: "Leg Day", exercises: [{ name: "Squat" }] },
        "4": { name: "Rest", exercises: [] }
    };

    // Monday 20:00 (Day 1: Push Day done)
    const setTime = new Date(2026, 9, 26, 20, 0, 0).getTime();
    // Wednesday 08:00 (2 days later, but Day 2 is Pull Day!)
    const openTime = new Date(2026, 9, 28, 8, 0, 0).getTime();

    const logs = [
        {
            id: 'log_push',
            exercise: 'Bench',
            programDay: 1,
            timestamp: setTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    const execRes = executeAutoAdvance({
        currentDay: 1,
        trueDay: 1,
        logs,
        drafts: {},
        program: pushPullProgram,
        lastAdvanceDate: '2026-10-25',
        sessionId: 1111,
        peakXP: 500,
        userStats: { xp: 500 },
        now: openTime
    });

    assert.strictEqual(execRes.advanced, true);
    assert.strictEqual(execRes.nextCurrentDay, 2, "Must stop at Day 2 (Pull Day) since it was not completed");
    assert.strictEqual(execRes.backfilledRestLogs.length, 0, "No rest logs to backfill");
    console.log("✓ Test 10 Passed: Flexible schedule stops at next uncompleted workout day");
}

// Test 11: Untouched workout day with old logs from 5 months ago (must NEVER auto-advance)
{
    const oldTime = new Date("2026-06-15T10:00:00").getTime();
    const openTime = new Date("2026-11-02T13:00:00").getTime();

    const logsFrom5MonthsAgo = [
        {
            id: 'log_ancient',
            exercise: 'Bench Press',
            programDay: 2,
            day: 2,
            timestamp: oldTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5, rpe: 8 }]
        }
    ];

    // User logged Day 1 today (2026-11-02) and advanced to Day 2 (a workout day in current program)
    const res = shouldAutoAdvanceDay({
        currentDay: 2,
        trueDay: 2,
        logs: logsFrom5MonthsAgo,
        drafts: {},
        program: sampleProgram, // Day 2 is Rest, Day 3 is Pull
        lastAdvanceDate: '2026-11-02',
        now: openTime
    });

    // For Day 3 (Pull Day - workout day) with ancient logs
    const resWorkout = shouldAutoAdvanceDay({
        currentDay: 3,
        trueDay: 3,
        logs: [
            {
                id: 'log_ancient_pull',
                exercise: 'Deadlift',
                programDay: 3,
                day: 3,
                timestamp: oldTime,
                status: 'committed',
                sets: [{ weight: 140, reps: 5, rpe: 8 }]
            }
        ],
        drafts: {},
        program: sampleProgram,
        lastAdvanceDate: '2026-11-02',
        now: openTime
    });

    assert.strictEqual(resWorkout.shouldAdvance, false, "Must NEVER auto-advance workout day based on 5-month-old logs");
    assert.strictEqual(resWorkout.reason, 'untouched_workout_day');
    console.log("✓ Test 11 Passed: Untouched workout day with 5-month-old logs is strictly immune to auto-advance");
}

// Test 12: Scheduled rest day with prior advance date today (must NOT auto-advance while rest day is in progress)
{
    const openTime = new Date("2026-11-02T17:00:00").getTime(); // 5 PM on the day user advanced to rest day

    const res = shouldAutoAdvanceDay({
        currentDay: 2, // Day 2: Rest & Recovery
        trueDay: 2,
        logs: [],
        drafts: {},
        program: sampleProgram,
        lastAdvanceDate: '2026-11-02', // Day 1 was completed today
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, false, "Rest day in progress on current calendar day must NOT auto-advance");
    assert.strictEqual(res.reason, 'rest_day_in_progress');
    console.log("✓ Test 12 Passed: Rest day entered today remains active and in-progress throughout the day");
}

// Test 13: Scheduled rest day with old workout logs from 5 months ago
{
    const oldTime = new Date("2026-06-15T10:00:00").getTime();
    const openTime = new Date("2026-11-02T17:00:00").getTime();

    // In a plan 5 months ago, Day 2 was a workout day, so ancient logs exist for Day 2
    const ancientLogs = [
        {
            id: 'old_push_log',
            exercise: 'Bench Press',
            programDay: 2,
            day: 2,
            timestamp: oldTime,
            status: 'committed',
            sets: [{ weight: 100, reps: 5 }]
        }
    ];

    const res = shouldAutoAdvanceDay({
        currentDay: 2, // Current program: Day 2 is Rest
        trueDay: 2,
        logs: ancientLogs,
        drafts: {},
        program: sampleProgram,
        lastAdvanceDate: '2026-11-02',
        now: openTime
    });

    assert.strictEqual(res.shouldAdvance, false, "Must NOT auto-advance rest day based on ancient workout logs");
    assert.strictEqual(res.reason, 'rest_day_in_progress');
    console.log("✓ Test 13 Passed: Rest day is immune to ancient workout logs from prior programs");
}

console.log("\nALL 13 AUTO-ADVANCE TESTS PASSED PERFECTLY!");
