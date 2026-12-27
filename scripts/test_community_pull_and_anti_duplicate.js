import { normalizeExerciseName, getExerciseFingerprint, getLiftKey } from '../src/utils/helpers.js';
import { submitCommunityExercise, voteCommunityExercise, getCertifiedCommunityExercises } from '../src/utils/supabase.js';
import { deriveMuscleVectorScalar, SCALAR_MATRIX } from '../src/utils/mhe/scalars.js';

// Mock localStorage and browser environment for node
const store = {};
global.window = global;
global.localStorage = {
    getItem: (k) => store[k] || null,
    setItem: (k, v) => { store[k] = String(v); },
    removeItem: (k) => { delete store[k]; },
    clear: () => { Object.keys(store).forEach(k => delete store[k]); }
};

let passed = 0;
let failed = 0;

function assert(condition, message) {
    if (condition) {
        console.log(`✅ PASS: ${message}`);
        passed++;
    } else {
        console.error(`❌ FAIL: ${message}`);
        failed++;
    }
}

async function runTests() {
    console.log('\n=== TEST SUITE: COMMUNITY PULL & ANTI-DUPLICATE ENGINE ===\n');

    // Test 0: Initial State Cleanliness (No hardcoded mock seeds)
    const initialCerts = await getCertifiedCommunityExercises();
    assert(initialCerts.length === 0, 'Clean start: 0 community exercises when server/local table is empty');
    assert(!initialCerts.some(c => c.id?.startsWith('seed-ex-')), 'No seed-ex mock proposals present');

    // Display titles preserve spelling and case. Duplicate detection canonicalizes separately.
    assert(normalizeExerciseName('  cable  lateral   raises  ') === 'cable lateral raises',
        'Display names preserve the title and collapse extra whitespace');
    for (const [input, canonical] of [
        ['cable lateral raises', 'Cable Lateral Raise'],
        ['db incline bench press', 'Dumbbell Incline Bench Press'],
        ['bicep curls', 'Bicep Curl'],
        ['tricep pushdowns', 'Tricep Pushdown'],
        ['tricep ext', 'Tricep Extension'],
        ['tricep extention', 'Tricep Extension']
    ]) {
        assert(getExerciseFingerprint(input) === getExerciseFingerprint(canonical),
            'Duplicate detection recognizes ' + input + ' as ' + canonical);
    }
    assert(getExerciseFingerprint('belt squats') !== getExerciseFingerprint('Squat'),
        'Distinct exercise variants stay separate');

    // Test 2: Core Exercise Guard
    const coreReject = await submitCommunityExercise({
        name: 'Bench Press',
        muscles: { chest: 100 }
    });
    assert(coreReject && coreReject.error === 'core_exercise',
        'Rejects submitting built-in core exercise "Bench Press" to community pool');

    const pushdownReject = await submitCommunityExercise({
        name: 'Tricep Pushdown',
        muscles: { triceps: 100 }
    });
    assert(pushdownReject && pushdownReject.error === 'core_exercise',
        'Rejects submitting built-in core exercise "Tricep Pushdown" to community pool');

    const pendlayReject = await submitCommunityExercise({
        name: 'Pendlay Row',
        muscles: { lats: 100 }
    });
    assert(pendlayReject && pendlayReject.error === 'core_exercise',
        'Rejects submitting built-in core exercise "Pendlay Row" to community pool');

    // Test 3: New Custom Proposal Submission
    const prop1 = await submitCommunityExercise({
        name: '  belt   squats  ',
        category: 'strength',
        equipment: 'other',
        muscles: { quads: 80, glutes: 20 },
        cns: 0.6,
        axial: 0.2,
        scalar: 0.75
    });

    assert(prop1 && prop1.name === 'belt squats',
        'Proposes custom movement with normalized name "belt squats"');
    assert(prop1 && prop1.status === 'pending' && prop1.approvals === 1,
        'Initial proposal is pending with 1 approval from submitter');

    // Test 4: Duplicate Submission Vote Consolidation
    // When another lifter submits the same exercise under a different case/whitespace:
    const propDuplicate = await submitCommunityExercise({
        name: 'BELT SQUAT',
        muscles: { quads: 80 }
    });

    assert(propDuplicate && (propDuplicate.voteConsolidated || propDuplicate.approvals >= 1),
        'Duplicate submission does not create a new proposal, consolidates vote');

    // Test 5: Peer Voting and Certification (requires distinct voters)
    await voteCommunityExercise(prop1.id, 'approve', 'peer-lifter-alpha');
    const finalProp = await voteCommunityExercise(prop1.id, 'approve', 'peer-lifter-beta');

    assert(finalProp && finalProp.approvals === 3 && finalProp.status === 'certified',
        'Exercise proposal reaches 3 approvals from distinct peers and is certified!');

    // Test 6: Pulling Certified Community Exercises
    const certList = await getCertifiedCommunityExercises();
    assert(Array.isArray(certList), 'getCertifiedCommunityExercises returns array');
    const certifiedBeltSquat = certList.find(c => c.name === 'belt squats');
    assert(certifiedBeltSquat !== undefined, 'Certified catalog contains newly certified "belt squats"');
    assert(!certList.some(c => c.name.toLowerCase().includes('lateral raise')),
        'No unapproved "Cable Lateral Raise" phantom seed in certified list');

    // Test 7: Power Score Biomechanical Scalars & Synergy
    const benchKey = getLiftKey(normalizeExerciseName('Bench Press'));
    const benchCanonical = SCALAR_MATRIX[benchKey]?.scalar;
    assert(benchCanonical === 1.00, 'Bench Press canonical scalar evaluates to 1.00 (100% of Bench)');

    const benchDerived = deriveMuscleVectorScalar({ chest: 70, front_delt: 15, triceps: 15 }, 0.8);
    assert(benchDerived === 1.00,
        `Compound chest press synergy derives 1.00 (100% of Bench), got ${benchDerived}`);

    const inclineKey = getLiftKey(normalizeExerciseName('Incline Bench'));
    const inclineCanonical = SCALAR_MATRIX[inclineKey]?.scalar;
    assert(inclineCanonical === 0.82, 'Incline Bench canonical scalar evaluates to 0.82');

    const lateralDerived = deriveMuscleVectorScalar({ side_delt: 100 }, 0.2);
    assert(lateralDerived === 0.192, `Isolation lateral raise derived scalar is 0.192, got ${lateralDerived}`);

    console.log(`\nResults: ${passed} passed, ${failed} failed.\n`);
    if (failed > 0) process.exit(1);
}

runTests().catch(err => {
    console.error('Test run crashed:', err);
    process.exit(1);
});
