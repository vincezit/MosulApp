/**
 * test_month_rollover_rivals.js
 * Verification test for month rollover edge cases in the rival and league systems.
 */

import { checkAndSettleMonthlyLeague, getCurrentLeagueTier, setCurrentLeagueTier } from '../src/utils/leagueSystem.js';
import { evaluateAdaptiveRivals, getSimulatedTierProfiles } from '../src/utils/simulatedLifters.js';

// Setup Mock LocalStorage
const storage = new Map();
global.localStorage = {
    getItem: (key) => storage.get(key) || null,
    setItem: (key, val) => storage.set(key, String(val)),
    removeItem: (key) => storage.delete(key),
    clear: () => storage.clear()
};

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

function runSection(name) {
    console.log(`\n========================================================`);
    console.log(`--- ${name} ---`);
    console.log(`========================================================`);
}

// ----------------------------------------------------------------------
// TEST 1: App.jsx loadData Rollover Simulation
// ----------------------------------------------------------------------
runSection('TEST 1: App.jsx loadData Stale savedStats Rollover');

const staleOctoberStats = {
    name: 'Vincent',
    currentMonth: {
        monthId: '2026-10',
        powerScore: 16500,
        tonnage: 85000,
        workouts: 16
    },
    lastMonth: {
        monthId: '2026-09',
        powerScore: 12000,
        tonnage: 65000,
        workouts: 12
    },
    powerScore: 16500,
    monthlyPowerScore: 16500
};

// Simulate App.jsx rollover logic on Nov 1st
const testNow = new Date('2026-11-01T04:09:03+01:00');
const currentMonthId = `${testNow.getFullYear()}-${String(testNow.getMonth() + 1).padStart(2, '0')}`;

let rolledStats = { ...staleOctoberStats };
if (rolledStats.currentMonth?.monthId && rolledStats.currentMonth.monthId !== currentMonthId) {
    rolledStats = {
        ...rolledStats,
        lastMonth: { ...rolledStats.currentMonth },
        currentMonth: {
            monthId: currentMonthId,
            powerScore: 0,
            tonnage: 0,
            workouts: 0,
            hardSets: 0,
            endurancePts: 0,
            skips: 0,
            adherence: 100
        },
        powerScore: 0,
        monthlyPowerScore: 0,
        hardSets: 0,
        endurancePts: 0
    };
}

assert(rolledStats.powerScore === 0, 'powerScore resets to 0 for November');
assert(rolledStats.monthlyPowerScore === 0, 'monthlyPowerScore resets to 0 for November');
assert(rolledStats.currentMonth.monthId === '2026-11', 'currentMonth.monthId is 2026-11');
assert(rolledStats.currentMonth.powerScore === 0, 'currentMonth.powerScore is 0');
assert(rolledStats.lastMonth.monthId === '2026-10', 'lastMonth.monthId archives October');
assert(rolledStats.lastMonth.powerScore === 16500, 'lastMonth.powerScore preserves October score (16500)');


// ----------------------------------------------------------------------
// TEST 2: Single, Accurate Monthly Settlement (No Double Demotion/Promotion)
// ----------------------------------------------------------------------
runSection('TEST 2: Accurate Settlement Evaluation');

const realNow = new Date();
const realCurrentMonthId = `${realNow.getFullYear()}-${String(realNow.getMonth() + 1).padStart(2, '0')}`;
const realPrevMonthId = realNow.getMonth() === 0
    ? `${realNow.getFullYear() - 1}-12`
    : `${realNow.getFullYear()}-${String(realNow.getMonth()).padStart(2, '0')}`;
const realTwoMonthsAgoId = (() => {
    const d = new Date(realNow.getFullYear(), realNow.getMonth() - 2, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
})();

const dynamicPreRolloverStats = {
    name: 'Vincent',
    currentMonth: {
        monthId: realPrevMonthId,
        powerScore: 16500,
        tonnage: 85000,
        workouts: 16
    },
    lastMonth: {
        monthId: realTwoMonthsAgoId,
        powerScore: 12000,
        tonnage: 65000,
        workouts: 12
    },
    powerScore: 16500,
    monthlyPowerScore: 16500
};

const dynamicRolledStats = {
    ...dynamicPreRolloverStats,
    lastMonth: { ...dynamicPreRolloverStats.currentMonth },
    currentMonth: {
        monthId: realCurrentMonthId,
        powerScore: 0,
        tonnage: 0,
        workouts: 0,
        hardSets: 0,
        endurancePts: 0,
        skips: 0,
        adherence: 100
    },
    powerScore: 0,
    monthlyPowerScore: 0,
    hardSets: 0,
    endurancePts: 0
};

storage.clear();
// Set user in Bronze tier for previous month evaluation
setCurrentLeagueTier('Bronze');
localStorage.setItem('strengthopti_last_settled_league_month', realPrevMonthId);

// Call settlement with dynamicRolledStats (where completed month is in lastMonth)
const settlementResult = checkAndSettleMonthlyLeague(dynamicRolledStats, []);

assert(settlementResult !== null, 'Settlement runs for month transition');
assert(settlementResult.type === 'promoted', `16.5k in Bronze results in PROMOTION to Silver (got ${settlementResult?.type})`);
assert(settlementResult.toTier === 'Silver', `Promoted to Silver (got ${settlementResult?.toTier})`);
assert(settlementResult.score === 16500, `Evaluated score is 16500, NOT 0 (got ${settlementResult?.score})`);
assert(settlementResult.monthId === realPrevMonthId, `Target settled month is ${realPrevMonthId} (got ${settlementResult?.monthId})`);

// Second call: verify no duplicate settlement
const secondResult = checkAndSettleMonthlyLeague(dynamicRolledStats, []);
assert(secondResult === null, 'Subsequent settlement check returns null (no duplicate popup)');


// ----------------------------------------------------------------------
// TEST 3: Pre-Rollover Fallback Settlement (If called with pre-rollover stats)
// ----------------------------------------------------------------------
runSection('TEST 3: Pre-Rollover Fallback Protection');

storage.clear();
setCurrentLeagueTier('Bronze');
localStorage.setItem('strengthopti_last_settled_league_month', realPrevMonthId);

// If checkAndSettleMonthlyLeague is called BEFORE App.jsx rollover, currentMonth is still realPrevMonthId
const preRolloverStats = { ...dynamicPreRolloverStats };
const preRolloverResult = checkAndSettleMonthlyLeague(preRolloverStats, []);

assert(preRolloverResult !== null, 'Settlement correctly evaluates pre-rollover stats');
assert(preRolloverResult.score === 16500, `Pre-rollover score read as 16500 from currentMonth (got ${preRolloverResult?.score})`);
assert(preRolloverResult.type === 'promoted', 'Promoted to Silver without demotion');


// ----------------------------------------------------------------------
// TEST 4: Adaptive Rival Day 1 Initial Score
// ----------------------------------------------------------------------
runSection('TEST 4: Day 1 Adaptive Rival Lead Scaling');

storage.clear();
const day1Date = new Date('2026-11-01T04:09:03+01:00'); // Day 1
const day1Result = evaluateAdaptiveRivals(rolledStats, day1Date);

assert(day1Result.pacerScore >= 180 && day1Result.pacerScore <= 450,
    `On Day 1 at 4am, Pacer score (${day1Result.pacerScore}) is realistic (~180..450 pts), NOT 4,500 pts`);
assert(day1Result.chaserScore === 0, `On Day 1 with 0 user points, Chaser score is 0 (got ${day1Result.chaserScore})`);


// ----------------------------------------------------------------------
// TEST 5: Self-Healing of Corrupted Day 1 Storage State
// ----------------------------------------------------------------------
runSection('TEST 5: Self-Healing Corrupted Storage State');

// Case A: Exact corrupted state from the bug: activePacerScore was 4479, knownUserScore: 0
const corruptedKey = `strengthopti_adaptive_rivals_state_2026-11`;
storage.set(corruptedKey, JSON.stringify({
    monthId: '2026-11',
    knownUserScore: 0,
    activePacerScore: 4479,
    activeChaserScore: 0,
    pendingUpdate: null,
    frozenPacerScore: null
}));

// Run evaluateAdaptiveRivals on Day 1
const healedResult = evaluateAdaptiveRivals(rolledStats, day1Date);
assert(healedResult.pacerScore < 500, `Corrupted 4,479 pacer score was healed to ${healedResult.pacerScore} pts`);

// Case B: Pre-rollover state where knownUserScore: 16500 and activePacerScore: 20979
storage.set(corruptedKey, JSON.stringify({
    monthId: '2026-11',
    knownUserScore: 16500,
    activePacerScore: 20979,
    activeChaserScore: 14000,
    pendingUpdate: {
        targetUserScore: 16500,
        nextPacerScore: 21500,
        nextChaserScore: 14500,
        workoutTimestamp: Date.now() - 3600000,
        triggerAt: Date.now() + 3600000
    },
    frozenPacerScore: null
}));

const healedFrom16k = evaluateAdaptiveRivals(rolledStats, day1Date);
assert(healedFrom16k.pacerScore < 500, `Pre-rollover 20,979 pacer score was healed to ${healedFrom16k.pacerScore} pts`);
assert(healedFrom16k.chaserScore === 0, `Pre-rollover 14k chaser score was reset to 0 (got ${healedFrom16k.chaserScore})`);
assert(healedFrom16k.state.knownUserScore === 0, `Corrupted knownUserScore (16.5k) was reconciled to 0 (got ${healedFrom16k.state.knownUserScore})`);
assert(healedFrom16k.state.pendingUpdate === null, `Stale pendingUpdate was cleared`);


// ----------------------------------------------------------------------
// TEST 6: Mid-Month Full Band Preservation
// ----------------------------------------------------------------------
runSection('TEST 6: Mid-Month Band Preservation');

storage.clear();
const midMonthDate = new Date('2026-11-15T12:00:00+01:00'); // Day 15
const midMonthResult = evaluateAdaptiveRivals({
    currentMonth: { monthId: '2026-11', powerScore: 5000 }
}, midMonthDate);

const midMonthLead = midMonthResult.pacerScore - 5000;
assert(midMonthLead >= 2500 && midMonthLead <= 5000,
    `Mid-month Pacer lead (${midMonthLead}) maintains full +2500..+5000 band`);


// ----------------------------------------------------------------------
// SUMMARY
// ----------------------------------------------------------------------
console.log(`\n========================================================`);
console.log(`TOTAL TESTS: ${passed + failed} | PASSED: ${passed} | FAILED: ${failed}`);
console.log(`========================================================\n`);

if (failed > 0) process.exit(1);
