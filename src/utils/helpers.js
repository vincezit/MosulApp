import { STRENGTH_TABLE, getStrengthStandard } from './standards.js';
import { CORE_EXERCISES } from './constants.js';
import { processSession } from './mhe/mheProgression.js';
import { SCALAR_MATRIX } from './mhe/scalars.js';

/**
 * Returns today's date as YYYY-MM-DD in the user's LOCAL timezone.
 */
export const getLocalToday = () => {
    const d = new Date();
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

/**
 * Converts a timestamp or date string to a local YYYY-MM-DD date string.
 */
export const toLocalDateStr = (input) => {
    const d = new Date(input);
    const rawYear = d.getFullYear();
    const year = rawYear > 2400 ? rawYear - 543 : rawYear;
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

/**
 * Formats a timestamp or Date into a Gregorian display string (preventing Buddhist Era year 2569 on th-TH/Buddhist locales).
 */
export const formatDisplayDate = (input, options = { month: 'short', day: 'numeric', year: 'numeric' }) => {
    if (input === null || input === undefined || input === '') return '';
    const d = new Date(input);
    if (isNaN(d.getTime())) return '';
    if (d.getFullYear() > 2400) {
        d.setFullYear(d.getFullYear() - 543);
    }
    try {
        return d.toLocaleDateString('en-US-u-ca-gregory', { ...options, calendar: 'gregory' });
    } catch {
        return d.toLocaleDateString('en-US', options);
    }
};

/**
 * Creates a Date object at midnight local time from a YYYY-MM-DD string.
 * This avoids the UTC shift issue.
 */
export const fromLocalDateStr = (dateStr) => {
    if (!dateStr || typeof dateStr !== 'string') return new Date();
    const [year, month, day] = dateStr.split('-').map(Number);
    return new Date(year, month - 1, day);
};

// STRICT KEY MAPPING
// Used for 1RM Tracking, History, and Recommendations
export const getLiftKey = (n) => {
    if (!n || typeof n !== 'string') return '';
    const name = n.trim().toLowerCase();

    // 1. SQUAT FAMILY (Canonical: 'squat')
    if (name.includes('single') && name.includes('leg press')) return 'single_leg_press';
    if (name.includes('single') && name.includes('leg extension')) return 'single_leg_extension';
    if (name === 'squat' || name === 'back squat' || name === 'barbell squat') return 'squat';
    if (name.includes('squat') && (name.includes('low bar') || name.includes('high bar'))) return 'squat';
    if (name === 'front squat') return 'front_squat';
    if (name.includes('safety bar') || name.includes('ssb')) return 'safety_bar_squat';
    if (name.includes('hack squat')) return 'hack_squat';
    if (name.includes('leg press')) return 'leg_press';
    if (name.includes('split squat') || name.includes('bulgarian')) return 'bulgarian_split_squat';
    if (name.includes('lunge')) return 'lunge';
    if (name.includes('leg extension')) return 'leg_extension';
    if (name.includes('calf raise')) return 'calf_raise';

    // 2. BENCH FAMILY (Canonical: 'bench')
    if (name.includes('close grip') && (name.includes('bench') || name.includes('press'))) return 'close_grip_bench';
    if (name.includes('incline') && (name.includes('bench') || name.includes('press'))) {
        return (name.includes('db') || name.includes('dumbbell')) ? 'incline_db_bench' : 'incline_bench';
    }
    if (name.includes('decline') && (name.includes('bench') || name.includes('press'))) {
        return (name.includes('db') || name.includes('dumbbell')) ? 'decline_db_bench' : 'decline_bench';
    }
    if (name.includes('floor press')) return 'floor_press';
    if (name.includes('machine') && (name.includes('chest') || name.includes('press') || name.includes('bench'))) return 'machine_chest_press';
    if ((name.includes('db') || name.includes('dumbbell')) && (name.includes('bench') || name.includes('press') || name.includes('chest'))) return 'db_bench';
    if (name === 'bench' || name === 'bench press' || name === 'flat bench' || name === 'barbell bench' || name.includes('bench press')) return 'bench';
    if (name.includes('pushup') || name.includes('push up') || name.includes('press up')) return 'pushup';
    if (name.includes('dip')) return 'dip';
    if (name.includes('rear delt') || name.includes('rear fly') || name.includes('reverse fly') || name.includes('reverse cable fly') || name.includes('reverse pec deck') || name.includes('reverse pec dec')) return 'rear_delt_fly';
    if (name.includes('pec deck') || name.includes('pec dec') || name.includes('machine fly')) return 'pec_deck';
    if (name.includes('cable fly') || name.includes('crossover')) return 'cable_fly';
    if (name.includes('fly') || name.includes('flye')) return 'chest_fly';
    if (name.includes('tricep') || name.includes('triceps') || name.includes('skull crusher') || name.includes('skullcrusher')) {
        if (name.includes('skull crusher') || name.includes('skullcrusher')) return 'skull_crushers';
        if (name.includes('pushdown') || name.includes('push down')) return 'tricep_pushdown';
        if (name.includes('overhead')) return 'overhead_tricep_extension';
        return 'tricep_extension';
    }
    if (name.includes('leg curl')) {
        if (name.includes('lying')) return 'lying_leg_curl';
        if (name.includes('seated')) return 'seated_leg_curl';
        return 'leg_curl';
    }
    if (name.includes('curl')) {
        if (name.includes('hammer')) return 'hammer_curl';
        if (name.includes('preacher')) return 'preacher_curl';
        if (name.includes('cable')) return 'cable_curl';
        if (name.includes('db') || name.includes('dumbbell')) return 'dumbbell_curl';
        if (name.includes('barbell') || name.includes('bb')) return 'barbell_curl';
        return 'bicep_curl';
    }

    // 3. DEADLIFT FAMILY (Canonical: 'deadlift')
    if (name.includes('sumo') && name.includes('deadlift')) return 'sumo_deadlift';
    if (name === 'deadlift' || name === 'conventional deadlift') return 'deadlift';
    if (name.includes('trap bar') || name.includes('hex bar')) return 'trap_bar_deadlift';
    if (name.includes('rdl') || name.includes('romanian')) return 'rdl';
    if (name.includes('stiff leg')) return 'stiff_leg_deadlift';
    if (name.includes('rack pull')) return 'rack_pull';
    if (name.includes('hip thrust')) return 'hip_thrust';
    if (name.includes('good morning')) return 'good_morning';
    if (name.includes('back extension')) return 'back_extension';

    if (name.includes('lateral raise') || name.includes('side raise')) {
        if (name.includes('cable')) return 'cable_lateral_raise';
        if (name.includes('machine')) return 'machine_lateral_raise';
        return 'lateral_raise';
    }
    if (name.includes('front raise')) return 'front_raise';
    if (name.includes('face pull')) return 'face_pull';
    if (name.includes('shrug')) return 'shrug';
    if (name.includes('push press')) return 'push_press';
    if (name.includes('arnold press')) return 'arnold_press';
    if ((name.includes('dumbbell') || name.includes('db')) && (name.includes('shoulder press') || name.includes('overhead press'))) return 'dumbbell_shoulder_press';
    if (name === 'ohp' || name === 'overhead press' || name === 'military press' || name === 'strict press' || name === 'press' || name.includes('shoulder press')) return 'ohp';

    // 5. PULL FAMILY (Canonical: 'pullup')
    if (name.includes('pull') && (name.includes('up') || name.includes('down'))) {
        if (name.includes('down')) return 'lat_pulldown';
        return 'pullup';
    }
    if (name.includes('chin') && name.includes('up')) return 'pullup';
    if (name.includes('row')) {
        if (name.includes('dumbbell') || name.includes('db')) return 'dumbbell_row';
        if (name.includes('cable') || name.includes('seated cable')) return 'cable_row';
        if (name.includes('t-bar') || name.includes('t bar')) return 't_bar_row';
        if (name.includes('pendlay')) return 'pendlay_row';
        if (name.includes('chest supported') || name.includes('chest-supported')) return 'chest_supported_row';
        if (name.includes('machine')) return 'machine_row';
        if (name.includes('barbell') || name.includes('bb') || name.includes('bent over')) return 'barbell_row';
        return 'row';
    }

    // Default: Slugify the trimmed name
    const slug = name.replace(/\s+/g, '_').replace(/[^\w_]/g, '');
    if (slug === 'lateral_raises' || slug === 'side_lateral_raise' || slug === 'side_lateral_raises') return 'lateral_raise';
    if (slug === 'pec_dec' || slug === 'pec_deck' || slug === 'machine_fly' || slug === 'pec_fly') return 'pec_deck';
    if (slug === 'chest_fly' || slug === 'chest_flye') return 'chest_fly';
    if (slug === 'cable_fly' || slug === 'cable_crossover') return 'cable_fly';
    if (slug === 'reverse_fly' || slug === 'rear_delt_fly') return 'rear_delt_fly';
    if (slug === 'tricep_extensions' || slug === 'triceps_extension' || slug === 'tricep_ext' || slug === 'tricep_extention') return 'tricep_extension';
    if (slug === 'tricep_pushdown' || slug === 'triceps_pushdown' || slug === 'tricep_pushdowns' || slug === 'cable_pushdown') return 'tricep_pushdown';
    return slug;
};

// ============================================================================
// CANONICAL EXERCISE NORMALIZATION & FINGERPRINT ENGINE
// ============================================================================

export const TOKEN_SYNONYM_MAP = {
    // Equipment abbreviations
    'db': 'Dumbbell',
    'dbs': 'Dumbbell',
    'dumbell': 'Dumbbell',
    'dumbells': 'Dumbbell',
    'dumbbell': 'Dumbbell',
    'dumbbells': 'Dumbbell',
    'bb': 'Barbell',
    'barbells': 'Barbell',
    'kb': 'Kettlebell',
    'kettlebells': 'Kettlebell',
    'ez': 'EZ-Bar',
    'ezbar': 'EZ-Bar',
    'bw': 'Bodyweight',
    'cable': 'Cable',
    'cables': 'Cable',
    'machine': 'Machine',
    'machines': 'Machine',
    'band': 'Band',
    'bands': 'Band',
    'smith': 'Smith',

    // Movement & anatomical corrections / singularizations
    'ext': 'Extension',
    'exts': 'Extension',
    'extention': 'Extension',
    'extentions': 'Extension',
    'extension': 'Extension',
    'extensions': 'Extension',
    'triceps': 'Tricep',
    'tricep': 'Tricep',
    'tri': 'Tricep',
    'biceps': 'Bicep',
    'bicep': 'Bicep',
    'bi': 'Bicep',
    'delts': 'Delt',
    'deltoid': 'Delt',
    'deltoids': 'Delt',
    'lats': 'Lat',
    'glutes': 'Glute',
    'quads': 'Quad',
    'hamstrings': 'Hamstring',
    'calves': 'Calf',
    'abs': 'Ab',
    'abdominal': 'Ab',
    'abdominals': 'Ab',
    'pecs': 'Pec',

    // Plural movements -> Singular
    'raises': 'Raise',
    'raise': 'Raise',
    'curls': 'Curl',
    'curl': 'Curl',
    'presses': 'Press',
    'press': 'Press',
    'pushdowns': 'Pushdown',
    'pushdown': 'Pushdown',
    'pulldowns': 'Pulldown',
    'pulldown': 'Pulldown',
    'shrugs': 'Shrug',
    'shrug': 'Shrug',
    'pulls': 'Pull',
    'pull': 'Pull',
    'rows': 'Row',
    'row': 'Row',
    'squats': 'Squat',
    'squat': 'Squat',
    'deadlifts': 'Deadlift',
    'deadlift': 'Deadlift',
    'lunges': 'Lunge',
    'lunge': 'Lunge',
    'flys': 'Fly',
    'flyes': 'Fly',
    'flies': 'Fly',
    'fly': 'Fly',
    'dips': 'Dip',
    'dip': 'Dip',
    'pushups': 'Push-Up',
    'pushup': 'Push-Up',
    'pullups': 'Pull-Up',
    'pullup': 'Pull-Up',
    'chinups': 'Chin-Up',
    'chinup': 'Chin-Up',
    'kickbacks': 'Kickback',
    'kickback': 'Kickback',
    'thrusters': 'Thruster',
    'thrusts': 'Thrust',
    'crunches': 'Crunch',
    'situps': 'Sit-Up',
    'situp': 'Sit-Up',
    'planks': 'Plank',
    'walk': 'Walk',
    'walks': 'Walk',
    'runs': 'Run',
    'run': 'Run'
};

// Whole-phrase canonical overrides (evaluated after token cleanup & lowercasing)
export const CANONICAL_PHRASE_MAP = {
    // Squat family
    'bb squat': 'Barbell Squat',
    'barbell back squat': 'Back Squat',
    'high bar back squat': 'High-Bar Squat',
    'high bar squat': 'High-Bar Squat',
    'low bar back squat': 'Low-Bar Squat',
    'low bar squat': 'Low-Bar Squat',
    'bss': 'Bulgarian Split Squat',
    'split squat': 'Bulgarian Split Squat',

    // Deadlift family
    'rdl': 'Romanian Deadlift',
    'romanian deadlift': 'Romanian Deadlift',
    'romanian deadlift rdl': 'Romanian Deadlift',
    'romanian deadlift (rdl)': 'Romanian Deadlift',
    'bb rdl': 'Barbell Romanian Deadlift',
    'barbell rdl': 'Barbell Romanian Deadlift',
    'barbell romanian deadlift': 'Barbell Romanian Deadlift',
    'db rdl': 'Dumbbell Romanian Deadlift',
    'dumbbell rdl': 'Dumbbell Romanian Deadlift',
    'dumbbell romanian deadlift': 'Dumbbell Romanian Deadlift',
    'sldl': 'Stiff-Leg Deadlift',
    'stiff leg deadlift': 'Stiff-Leg Deadlift',
    'stiff legged deadlift': 'Stiff-Leg Deadlift',

    // Press family
    'bench': 'Bench Press',
    'flat bench': 'Bench Press',
    'flat bench press': 'Bench Press',
    'barbell bench': 'Bench Press',
    'barbell bench press': 'Bench Press',
    'bb bench': 'Bench Press',
    'bb bench press': 'Bench Press',
    'db bench': 'Dumbbell Bench Press',
    'dumbbell bench': 'Dumbbell Bench Press',
    'flat dumbbell bench': 'Dumbbell Bench Press',
    'flat dumbbell press': 'Dumbbell Bench Press',
    'incline db bench': 'Incline Dumbbell Press',
    'incline dumbbell bench': 'Incline Dumbbell Press',
    'incline db press': 'Incline Dumbbell Press',
    'dumbbell incline press': 'Incline Dumbbell Press',
    'dumbbell incline bench press': 'Incline Dumbbell Press',
    'incline bb bench': 'Incline Bench Press',
    'incline barbell bench': 'Incline Bench Press',
    'incline barbell bench press': 'Incline Bench Press',
    'cgbp': 'Close-Grip Bench Press',
    'close grip bench': 'Close-Grip Bench Press',
    'close grip bench press': 'Close-Grip Bench Press',
    'ohp': 'Overhead Press',
    'overhead press ohp': 'Overhead Press',
    'standing overhead press': 'Overhead Press',
    'barbell overhead press': 'Overhead Press',
    'bb overhead press': 'Overhead Press',
    'db shoulder press': 'Dumbbell Shoulder Press',
    'seated db shoulder press': 'Seated Dumbbell Shoulder Press',

    // Pull & Back family
    'lat pull down': 'Lat Pulldown',
    'lat pulldown': 'Lat Pulldown',
    'wide grip lat pulldown': 'Lat Pulldown',
    'pull up': 'Pull-Up',
    'pull-up': 'Pull-Up',
    'chin up': 'Chin-Up',
    'chin-up': 'Chin-Up',
    'v pull up': 'V-Bar Pull-Up',
    'v pull-up': 'V-Bar Pull-Up',
    'v pullup': 'V-Bar Pull-Up',
    'v bar pull up': 'V-Bar Pull-Up',
    'v bar pull-up': 'V-Bar Pull-Up',
    'v bar pullup': 'V-Bar Pull-Up',
    'v-bar pull up': 'V-Bar Pull-Up',
    'v-bar pull-up': 'V-Bar Pull-Up',
    'v-bar pullup': 'V-Bar Pull-Up',
    'v grip pull up': 'V-Bar Pull-Up',
    'v grip pull-up': 'V-Bar Pull-Up',
    'v grip pullup': 'V-Bar Pull-Up',
    'v-grip pull up': 'V-Bar Pull-Up',
    'v-grip pull-up': 'V-Bar Pull-Up',
    'v-grip pullup': 'V-Bar Pull-Up',
    'bb row': 'Barbell Row',
    'bent over row': 'Barbell Row',
    'bent over barbell row': 'Barbell Row',
    'db row': 'Dumbbell Row',
    'one arm dumbbell row': 'Single-Arm Dumbbell Row',
    'single arm db row': 'Single-Arm Dumbbell Row',

    // Arm & Isolation family
    'tricep ext': 'Tricep Extension',
    'tricep extention': 'Tricep Extension',
    'tricep extension': 'Tricep Extension',
    'overhead tricep ext': 'Overhead Tricep Extension',
    'overhead tricep extention': 'Overhead Tricep Extension',
    'cable tricep ext': 'Cable Tricep Extension',
    'cable tricep extention': 'Cable Tricep Extension',
    'tricep push down': 'Tricep Pushdown',
    'tricep pushdown': 'Tricep Pushdown',
    'cable pushdown': 'Tricep Pushdown',
    'cable tricep pushdown': 'Tricep Pushdown',
    'tricep pushdown (cable)': 'Tricep Pushdown',
    'rope pushdown': 'Rope Tricep Pushdown',
    'skullcrusher': 'Skull Crusher',
    'skullcrushers': 'Skull Crusher',
    'skull crushers': 'Skull Crusher',
    'bicep curl': 'Bicep Curl',
    'bb curl': 'Barbell Curl',
    'db curl': 'Dumbbell Bicep Curl',
    'dumbbell curl': 'Dumbbell Bicep Curl',
    'side lateral raise': 'Lateral Raise',
    'lateral raise': 'Lateral Raise',
    'db lateral raise': 'Dumbbell Lateral Raise',
    'pec dec': 'Pec Deck',
    'pec deck': 'Pec Deck',
    'pec fly': 'Pec Deck',
    'machine fly': 'Pec Deck',
    'chest fly': 'Chest Fly',
    'dip': 'Dips',
    'dips': 'Dips'
};

const FINGERPRINT_STOPWORDS = new Set(['with', 'on', 'the', 'and', 'a', 'an', 'to', 'of', 'for']);

/**
 * Cleans whitespace for an exercise name without altering the user's chosen title.
 * Idempotent: normalizeExerciseName(normalizeExerciseName(x)) === normalizeExerciseName(x)
 */
export const normalizeExerciseName = (name) => {
    if (!name || typeof name !== 'string') return name || '';
    return name.trim().replace(/\s+/g, ' ');
};

/**
 * Generates an order-independent canonical fingerprint for fuzzy duplicate detection.
 * Equates "Incline Dumbbell Press", "Dumbbell Incline Press", and "DB Incline Presses"
 * to the exact same canonical hash: "dumbbell_incline_press".
 */
export const getExerciseFingerprint = (name) => {
    if (!name || typeof name !== 'string') return '';
    const canonical = normalizeExerciseName(name);
    if (!canonical) return '';

    const rawTokens = canonical
        .toLowerCase()
        .replace(/[()[\]{},./\\-]/g, ' ')
        .split(/\s+/)
        .filter(Boolean);

    const normalizedTokens = [];
    const seen = new Set();

    for (const token of rawTokens) {
        if (FINGERPRINT_STOPWORDS.has(token)) continue;
        const mapped = (TOKEN_SYNONYM_MAP[token] || token).toLowerCase();
        // Collapse "dips" -> "dip" at the fingerprint level
        const root = mapped === 'dips' ? 'dip' : mapped;
        if (!seen.has(root)) {
            seen.add(root);
            normalizedTokens.push(root);
        }
    }

    normalizedTokens.sort();
    return normalizedTokens.join('_');
};

/**
 * Converts internal lift keys / slugs (e.g., 'incline_db_bench', 'lat_pulldown', 'rdl')
 * or raw exercise names into clean, user-friendly display titles (e.g., 'Incline Dumbbell Bench', 'Lat Pulldown', 'Romanian Deadlift (RDL)').
 */
export const formatLiftDisplayName = (key, rawExerciseName = null) => {
    if (rawExerciseName && typeof rawExerciseName === 'string') {
        const trimmed = rawExerciseName.trim();
        // If rawExerciseName is already clean text (not a snake_case slug), return normalized
        if (!trimmed.includes('_') && trimmed.length > 0) {
            return normalizeExerciseName(trimmed);
        }
    }

    const cleanKey = (key || '').toLowerCase().trim();
    if (!cleanKey) return '';

    const KNOWN_LIFT_TITLES = {
        squat: 'Squat',
        back_squat: 'Back Squat',
        high_bar_squat: 'High-Bar Squat',
        low_bar_squat: 'Low-Bar Squat',
        bench: 'Bench Press',
        bench_press: 'Bench Press',
        deadlift: 'Deadlift',
        conventional_deadlift: 'Conventional Deadlift',
        ohp: 'Overhead Press',
        overheadpress: 'Overhead Press',
        overhead_press: 'Overhead Press',
        military_press: 'Military Press',
        strict_press: 'Strict Press',
        front_squat: 'Front Squat',
        safety_bar_squat: 'Safety Bar Squat',
        hack_squat: 'Hack Squat',
        goblet_squat: 'Goblet Squat',
        leg_press: 'Leg Press',
        bulgarian_split_squat: 'Bulgarian Split Squat',
        lunge: 'Lunge',
        lunges: 'Lunges',
        step_up: 'Step-Up',
        leg_extension: 'Leg Extension',
        leg_extensions: 'Leg Extension',
        leg_curl: 'Leg Curl',
        leg_curls: 'Leg Curl',
        lying_leg_curl: 'Lying Leg Curl',
        seated_leg_curl: 'Seated Leg Curl',
        calf_raise: 'Calf Raise',
        calf_raises: 'Calf Raise',
        standing_calf_raise: 'Standing Calf Raise',
        seated_calf_raise: 'Seated Calf Raise',
        close_grip_bench: 'Close-Grip Bench Press',
        close_grip_bench_press: 'Close-Grip Bench Press',
        incline_bench: 'Incline Bench Press',
        incline_bench_press: 'Incline Bench Press',
        incline_db_bench: 'Incline Dumbbell Bench',
        incline_dumbbell_press: 'Incline Dumbbell Bench',
        decline_bench: 'Decline Bench Press',
        decline_bench_press: 'Decline Bench Press',
        floor_press: 'Floor Press',
        db_bench: 'Dumbbell Bench Press',
        dumbbell_bench: 'Dumbbell Bench Press',
        dumbbell_bench_press: 'Dumbbell Bench Press',
        dumbbell_press: 'Dumbbell Press',
        pushup: 'Push-Up',
        push_up: 'Push-Up',
        dip: 'Dips',
        dips: 'Dips',
        pec_deck: 'Pec Deck',
        pec_dec: 'Pec Deck',
        machine_fly: 'Machine Fly',
        chest_fly: 'Chest Fly',
        chest_flye: 'Chest Fly',
        cable_fly: 'Cable Fly',
        cable_crossover: 'Cable Crossover',
        tricep_extension: 'Tricep Extension',
        tricep_extensions: 'Tricep Extension',
        tricep_pushdown: 'Tricep Pushdown',
        triceps_pushdown: 'Tricep Pushdown',
        cable_pushdown: 'Cable Pushdown',
        skull_crushers: 'Skull Crushers',
        skullcrushers: 'Skull Crushers',
        overhead_tricep_extension: 'Overhead Tricep Extension',
        overhead_extension: 'Overhead Tricep Extension',
        bicep_curl: 'Bicep Curl',
        bicep_curls: 'Bicep Curl',
        dumbbell_curl: 'Dumbbell Curl',
        barbell_curl: 'Barbell Curl',
        hammer_curl: 'Hammer Curl',
        preacher_curl: 'Preacher Curl',
        cable_curl: 'Cable Curl',
        sumo_deadlift: 'Sumo Deadlift',
        trap_bar_deadlift: 'Trap Bar Deadlift',
        hex_bar_deadlift: 'Trap Bar Deadlift',
        rdl: 'Romanian Deadlift (RDL)',
        romanian_deadlift: 'Romanian Deadlift (RDL)',
        stiff_leg_deadlift: 'Stiff-Leg Deadlift',
        rack_pull: 'Rack Pull',
        hip_thrust: 'Hip Thrust',
        good_morning: 'Good Morning',
        back_extension: 'Back Extension',
        lateral_raise: 'Lateral Raise',
        lateral_raises: 'Lateral Raise',
        side_lateral_raise: 'Lateral Raise',
        side_lateral_raises: 'Lateral Raise',
        dumbbell_lateral_raise: 'Dumbbell Lateral Raise',
        cable_lateral_raise: 'Cable Lateral Raise',
        machine_lateral_raise: 'Machine Lateral Raise',
        front_raise: 'Front Raise',
        rear_delt_fly: 'Rear Delt Fly',
        face_pull: 'Face Pull',
        face_pulls: 'Face Pull',
        shrug: 'Shrug',
        shrugs: 'Shrugs',
        push_press: 'Push Press',
        arnold_press: 'Arnold Press',
        seated_press: 'Seated Overhead Press',
        seated_overhead_press: 'Seated Overhead Press',
        dumbbell_shoulder_press: 'Dumbbell Shoulder Press',
        dumbbell_overhead_press: 'Dumbbell Shoulder Press',
        lat_pulldown: 'Lat Pulldown',
        pullup: 'Pull-Up',
        pullups: 'Pull-Up',
        chinup: 'Chin-Up',
        chinups: 'Chin-Up',
        row: 'Barbell Row',
        barbell_row: 'Barbell Row',
        bent_over_row: 'Bent-Over Row',
        dumbbell_row: 'Dumbbell Row',
        db_row: 'Dumbbell Row',
        cable_row: 'Cable Row',
        seated_cable_row: 'Seated Cable Row',
        t_bar_row: 'T-Bar Row'
    };

    if (KNOWN_LIFT_TITLES[cleanKey]) {
        return KNOWN_LIFT_TITLES[cleanKey];
    }

    // Fallback: replace underscores with spaces, standardize abbreviations, and Title Case
    const spaced = cleanKey.replace(/_/g, ' ');
    return normalizeExerciseName(spaced);
};

const CORE_ALIASES = new Set([
    'squat (high bar)', 'high bar squat', 'back squat', 'barbell squat', 'squat',
    'squat (low bar)', 'low bar squat', 'front squat', 'safety bar squat', 'goblet squat',
    'deadlift (conventional)', 'conventional deadlift', 'deadlift', 'deadlift (sumo)', 'sumo deadlift',
    'rdl', 'romanian deadlift', 'stiff leg deadlift', 'trap bar deadlift',
    'bench press', 'bench press (close grip)', 'close grip bench', 'close grip bench press', 'flat bench', 'flat bench press', 'barbell bench',
    'bench press (competition)', 'competition bench press', 'competition bench', 'paused bench press', 'pause bench press',
    'competition squat', 'paused squat', 'competition deadlift', 'paused deadlift',
    'incline bench', 'incline bench press', 'decline bench', 'floor press', 'dumbbell press', 'incline dumbbell press',
    'overhead press', 'ohp', 'military press', 'strict press', 'seated press', 'dumbbell shoulder press', 'arnold press', 'push press',
    'pull up', 'pull ups', 'pullup', 'pullups', 'chin up', 'chin ups', 'lat pulldown', 'close grip pulldown', 'straight arm pulldown',
    'row', 'barbell row', 'pendlay row', 'dumbbell row', 'cable row',
    'dips', 'push up', 'pushups',
    'lateral raise', 'lateral raises', 'side lateral raise', 'side lateral raises', 'front raise', 'face pull', 'face pulls',
    'bicep curl', 'bicep curls', 'biceps curl', 'biceps curls', 'hammer curl', 'preacher curl',
    'tricep extension', 'tricep extensions', 'triceps extension', 'triceps extensions', 'tricep ext', 'tricep extention', 'triceps ext',
    'tricep pushdown', 'tricep pushdowns', 'triceps pushdown', 'triceps pushdowns', 'tricep push down', 'cable pushdown', 'cable pushdowns',
    'leg press', 'hack squat', 'bulgarian split squat', 'lunge', 'lunges', 'leg extension', 'leg extensions', 'leg curl', 'leg curls', 'calf raise', 'calf raises',
    'hip thrust', 'back extension', 'good morning', 'crunches', 'sit ups', 'plank', 'wall sit', 'dead hang',
    'outdoor run', 'treadmill run', 'base run', 'long run', 'tempo run', 'threshold run', 'recovery run',
    'stationary bike', 'cycling', 'lap swimming', 'rowing machine', 'outdoor walk', 'treadmill walk', 'walking', 'incline walk'
]);

/**
 * Checks whether an exercise name belongs to the built-in core database, standard
 * lift taxonomies, or built-in cardio/endurance modalities.
 */
export const isCoreExercise = (name) => {
    if (!name || typeof name !== 'string') return false;
    const raw = name.trim().toLowerCase();
    if (!raw) return false;
    const clean = normalizeExerciseName(name).trim().toLowerCase();

    // 1. Direct match in canonical core aliases
    if (CORE_ALIASES.has(raw) || CORE_ALIASES.has(clean)) return true;

    // 2. Direct or normalized match in CORE_EXERCISES (LOCAL_EXERCISES)
    const inCore = (CORE_EXERCISES || []).some(c => {
        const cName = (c.name || '').toLowerCase().trim();
        return cName === raw ||
            cName === clean ||
            normalizeExerciseName(cName).toLowerCase().trim() === clean ||
            cName.replace(/[()]/g, '').trim() === clean.replace(/[()]/g, '').trim();
    });
    if (inCore) return true;

    // 3. Built-in standard cardio running/cycling/swimming/walking
    const CARDIO_PREFIXES = [
        'base run', 'long run', 'tempo run', 'threshold run', 'recovery run', 'outdoor run', 'treadmill run',
        'outdoor walk', 'treadmill walk', 'incline walk', 'walk', 'run', 'cycling', 'bike'
    ];
    if (CARDIO_PREFIXES.some(prefix => raw.startsWith(prefix) || clean.startsWith(prefix))) return true;

    return false;
};

/**
 * Checks whether an exercise is officially verified:
 * either in the built-in Core database, canonical scalar taxonomies,
 * or certified by the community jury.
 */
const _exerciseApprovalCache = new Map();
let _lastCertCacheRaw = null;
let _lastProposalsRaw = null;

export const isExerciseApproved = (name) => {
    if (!name || typeof name !== 'string') return false;
    const cleanName = name.trim();
    if (!cleanName) return false;
    const lowerName = cleanName.toLowerCase();

    let certCache = null;
    let localProps = null;
    try {
        if (typeof localStorage !== 'undefined') {
            certCache = localStorage.getItem('pwa_community_certified_cache');
            localProps = localStorage.getItem('pwa_community_exercise_proposals');
            if (certCache !== _lastCertCacheRaw || localProps !== _lastProposalsRaw) {
                _exerciseApprovalCache.clear();
                _lastCertCacheRaw = certCache;
                _lastProposalsRaw = localProps;
            }
        }
    } catch {
        // storage unreadable
    }

    if (_exerciseApprovalCache.has(lowerName)) {
        return _exerciseApprovalCache.get(lowerName);
    }

    // 1. Core built-in or standard cardio
    if (isCoreExercise(cleanName)) {
        _exerciseApprovalCache.set(lowerName, true);
        return true;
    }

    // 2. Canonical calibrated scalar matrix
    const key = getLiftKey(cleanName);
    if (key && SCALAR_MATRIX[key]?.scalar !== undefined) {
        _exerciseApprovalCache.set(lowerName, true);
        return true;
    }

    // 3. Certified Community Catalog (from offline cache or stored proposals)
    try {
        if (certCache) {
            const list = JSON.parse(certCache);
            if (Array.isArray(list) && list.some(c => (c.name || '').toLowerCase().trim() === lowerName)) {
                _exerciseApprovalCache.set(lowerName, true);
                return true;
            }
        }
        if (localProps) {
            const list = JSON.parse(localProps);
            if (Array.isArray(list) && list.some(p => p.status === 'certified' && Number(p.approvals || 0) >= 3 && !p.id?.startsWith('seed-ex-') && (p.name || '').toLowerCase().trim() === lowerName)) {
                _exerciseApprovalCache.set(lowerName, true);
                return true;
            }
        }
    } catch {
        // storage unreadable
    }

    _exerciseApprovalCache.set(lowerName, false);
    return false;
};

export const normalizeProgram = (prog) => {
    if (!prog || typeof prog !== 'object') return prog;
    const cleanProg = {};

    // Detect if there are rogue orphaned numeric keys from past buggy inserts (e.g. keys: 1, 2, 3, 4, 11)
    const rawKeys = Object.keys(prog);
    const numKeys = rawKeys
        .filter(k => !k.startsWith('s') && !isNaN(Number(k)))
        .map(Number)
        .sort((a, b) => a - b);

    // Find the end of the continuous template sequence starting from 1 (e.g. 1..N)
    let maxConsecutive = 0;
    for (let i = 0; i < numKeys.length; i++) {
        if (numKeys[i] === i + 1) {
            maxConsecutive = i + 1;
        } else {
            break;
        }
    }

    rawKeys.forEach(rawDayKey => {
        const dayData = prog[rawDayKey];
        if (!dayData || typeof dayData !== 'object') {
            cleanProg[rawDayKey] = dayData;
            return;
        }

        // If this key is numeric and comes AFTER a gap (e.g. "11" when template is 1..4),
        // migrate it to a session key "s11" so cycleLength is not corrupted.
        let targetKey = rawDayKey;
        const numVal = Number(rawDayKey);
        if (!rawDayKey.startsWith('s') && !isNaN(numVal) && maxConsecutive > 0 && numVal > maxConsecutive) {
            targetKey = "s" + rawDayKey;
        }

        const exercises = Array.isArray(dayData.exercises)
            ? dayData.exercises
            : (Array.isArray(dayData.lifts) ? dayData.lifts : []);

        const cleanedExercises = [];
        const seenNames = new Set();

        exercises.forEach(ex => {
            if (!ex) return;
            const originalName = typeof ex === 'string' ? ex : ex.name;
            if (!originalName) return;
            // Purge any dummy rest day exercise placeholder
            if (ex.type === 'rest' || originalName.trim().toLowerCase() === 'rest day' || originalName.trim().toLowerCase() === 'rest') {
                return;
            }
            const cleanName = normalizeExerciseName(originalName);

            // Deduplicate if identical cleanName appears multiple times in template day
            if (seenNames.has(cleanName.toLowerCase())) return;
            seenNames.add(cleanName.toLowerCase());

            if (typeof ex === 'string') {
                cleanedExercises.push(cleanName);
            } else {
                cleanedExercises.push({
                    ...ex,
                    name: cleanName
                });
            }
        });

        cleanProg[targetKey] = {
            ...dayData,
            exercises: cleanedExercises
        };
    });
    return cleanProg;
};

// FAMILY MAPPING
// Used for Analytics, Standards, and Gamification
export const getLiftFamily = (strictKey) => {
    if (!strictKey) return 'other';

    // Squat Family (Note: leg_press, hack_squat, leg_extension are squat family, NOT ohp!)
    if (strictKey === 'squat' || strictKey.includes('squat') || strictKey.includes('leg_press') || strictKey.includes('lunge') || strictKey.includes('leg_extension') || strictKey.includes('calf_raise')) return 'squat';

    // Deadlift Family
    if (strictKey === 'deadlift' || strictKey.includes('deadlift') || strictKey === 'rack_pull' || strictKey === 'rdl' || strictKey.includes('leg_curl') || strictKey === 'hip_thrust' || strictKey === 'good_morning' || strictKey === 'back_extension') return 'deadlift';

    // Bench Family (Chest + Arms)
    if (strictKey === 'bench' || strictKey.includes('bench') || strictKey === 'floor_press' || strictKey.includes('chest_press') || strictKey.includes('pushup') || strictKey.includes('dip') || strictKey.includes('deck') || strictKey.includes('chest_fly') || strictKey.includes('cable_fly') || strictKey === 'pec_deck' || strictKey.includes('curl') || strictKey.includes('tricep') || strictKey.includes('skull_crushers')) return 'bench';

    // OHP Family (Shoulders)
    if (strictKey === 'ohp' || strictKey === 'rear_delt_fly' || strictKey.includes('rear_delt') || strictKey.includes('shoulder_press') || strictKey.includes('arnold_press') || strictKey.includes('push_press') || strictKey.includes('lateral_raise') || strictKey.includes('front_raise') || strictKey.includes('shrug') || strictKey.includes('face_pull')) return 'ohp';

    // Pull Family (Back)
    if (strictKey.includes('row') || strictKey.includes('pull') || strictKey.includes('chinup') || strictKey.includes('chin_up') || strictKey === 'chin' || strictKey.includes('lat_pulldown')) return 'pull';

    return strictKey;
};

// STRICT CORE SBD QUALIFICATION
// Prevents machines, cables, dumbbells, curls, dips, and leg presses from corrupting Barbell SBD PRs
export const isTrueCoreSBD = (rawNameOrKey, targetFamily = null) => {
    if (!rawNameOrKey) return false;
    const rawLower = String(rawNameOrKey).toLowerCase().trim();
    const strictKey = getLiftKey(rawLower);
    const family = targetFamily || getLiftFamily(strictKey);

    // Explicitly disqualify non-barbell modalities, machines, cables, unilateral, and isolation movements
    if (
        /machine|cable|smith|dumbbell|\bdb\b|kettlebell|\bkb\b|band|pec_deck|deck|fly|curl|tricep|extension|dip|pushup|push_up|pulldown|leg_press|hack|lunge|split|step_up|calf|raise|shrug|face_pull|hip_thrust|glute_bridge|good_morning|rack_pull|romanian|\brdl\b|stiff_leg|deficit|block_pull|floor_press|incline|decline|arnold|seated_dumbbell|chest_press/i.test(rawLower) ||
        /machine|cable|smith|dumbbell|kettlebell|pec_deck|fly|curl|tricep|extension|dip|pushup|leg_press|hack|lunge|split|calf|raise|shrug|face_pull|hip_thrust|good_morning|rack_pull|rdl|floor_press|incline|decline|chest_press/i.test(strictKey)
    ) {
        // Exception: If an exercise is explicitly in SCALAR_MATRIX with scalar <= 1.0 (harder barbell variation like Pause Squat, Front Squat, Close-Grip Bench)
        const config = SCALAR_MATRIX?.[strictKey];
        if (config && typeof config.scalar === 'number' && config.scalar <= 1.0 && !/machine|cable|dumbbell|\bdb\b|leg_press|hack|curl|tricep|extension|fly|deck|dip|raise/i.test(rawLower)) {
            return true;
        }
        return false;
    }

    if (family === 'squat') {
        return (
            strictKey === 'squat' ||
            strictKey === 'back_squat' ||
            strictKey === 'barbell_squat' ||
            strictKey === 'front_squat' ||
            strictKey === 'pause_squat' ||
            strictKey === 'paused_squat' ||
            strictKey === 'low_bar_squat' ||
            strictKey === 'high_bar_squat' ||
            strictKey === 'safety_bar_squat' ||
            strictKey === 'box_squat' ||
            /^(barbell\s+|back\s+|front\s+|pause[d]?\s+|low\s+bar\s+|high\s+bar\s+|competition\s+)?squat$/i.test(rawLower)
        );
    }

    if (family === 'bench') {
        return (
            strictKey === 'bench' ||
            strictKey === 'bench_press' ||
            strictKey === 'barbell_bench' ||
            strictKey === 'barbell_bench_press' ||
            strictKey === 'flat_bench_press' ||
            strictKey === 'close_grip_bench' ||
            strictKey === 'close_grip_bench_press' ||
            strictKey === 'pause_bench' ||
            strictKey === 'paused_bench_press' ||
            strictKey === 'larsen_press' ||
            strictKey === 'spoto_press' ||
            /^(barbell\s+|flat\s+|pause[d]?\s+|close[\s-]grip\s+|competition\s+)?bench(\s+press)?$/i.test(rawLower)
        );
    }

    if (family === 'deadlift') {
        return (
            strictKey === 'deadlift' ||
            strictKey === 'conventional_deadlift' ||
            strictKey === 'sumo_deadlift' ||
            strictKey === 'barbell_deadlift' ||
            strictKey === 'pause_deadlift' ||
            strictKey === 'paused_deadlift' ||
            strictKey === 'deficit_deadlift' ||
            /^(barbell\s+|conventional\s+|sumo\s+|pause[d]?\s+|deficit\s+|competition\s+)?deadlift$/i.test(rawLower)
        );
    }

    if (family === 'ohp') {
        return (
            strictKey === 'ohp' ||
            strictKey === 'overhead_press' ||
            strictKey === 'barbell_overhead_press' ||
            strictKey === 'military_press' ||
            strictKey === 'strict_press' ||
            strictKey === 'push_press' ||
            /^(barbell\s+|strict\s+|standing\s+)?(overhead\s+press|ohp|military\s+press|shoulder\s+press|push\s+press)$/i.test(rawLower)
        );
    }

    return false;
};

export const getExerciseMetadata = (input) => {
    // New Default Granular Meta
    const defaultMeta = {
        cns: 0.1,
        axial: 0.0,
        muscles: { unknown: 100 },
        effortFactor: 1.0,
        category: 'strength'
    };

    // 1. Direct Object (from Custom Exercise or Template)
    if (typeof input === 'object' && input !== null) {
        if (input.muscles || input.cns !== undefined) {
            return {
                cns: input.cns !== undefined ? Number(input.cns) : 0.1,
                axial: input.axial !== undefined ? Number(input.axial) : 0.0,
                muscles: input.muscles || { unknown: 100 },
                effortFactor: input.effortFactor !== undefined ? Number(input.effortFactor) : 1.0,
                category: input.category || 'strength'
            };
        }
    }

    // 2. Lookup Core Database
    const name = typeof input === 'string' ? input : (input?.name || '');
    if (!name) return defaultMeta;

    const normLookup = (s) => String(s || '').toLowerCase().replace(/[-_\s]+/g, ' ').trim();
    const targetNorm = normLookup(name);
    const match = CORE_EXERCISES.find(e => e.name.toLowerCase() === name.toLowerCase())
        || CORE_EXERCISES.find(e => normLookup(e.name) === targetNorm);
    if (match) return {
        cns: match.cns !== undefined ? match.cns : 0.1,
        axial: match.axial !== undefined ? match.axial : 0.0,
        muscles: match.muscles || { unknown: 100 },
        effortFactor: match.effortFactor || 1.0,
        category: match.category || 'strength'
    };

    // 3. Keyword Fallbacks for unrecognized custom exercises
    const lower = name.toLowerCase();
    if (/\b(plank|wall sit|dead hang|hollow hold|l-sit|isometric hold)\b/i.test(name)) {
        return { cns: 0.25, axial: 0.15, muscles: lower.includes('hang') ? { forearms: 60, lats: 25, core: 15 } : lower.includes('sit') ? { quads: 65, glutes: 25, core: 10 } : { core: 80, shoulders: 20 }, category: 'isometric' };
    }
    if (/\b(pull[-_\s]?ups?|chin[-_\s]?ups?|push[-_\s]?ups?|dips?)\b/i.test(name)) {
        if (lower.includes('push')) return { cns: 0.4, axial: 0.0, muscles: { chest: 55, triceps: 25, front_delt: 20 }, category: 'bodyweight' };
        if (lower.includes('dip')) return { cns: 0.5, axial: 0.0, muscles: { chest: 45, triceps: 35, front_delt: 20 }, category: 'bodyweight' };
        return { cns: 0.6, axial: 0.1, muscles: { lats: 50, biceps: 30, forearms: 20 }, category: 'bodyweight' };
    }
    if (lower.includes('squat') || lower.includes('leg')) return { cns: 1.0, axial: 1.2, muscles: { quads: 60, glutes: 40 } };
    if (lower.includes('bench') || lower.includes('press')) {
        if (lower.includes('overhead') || lower.includes('ohp')) return { cns: 0.7, axial: 0.5, muscles: { shoulders: 70, triceps: 30 } };
        return { cns: 0.6, axial: 0.0, muscles: { chest: 70, triceps: 30 } };
    }
    if (lower.includes('deadlift')) return { cns: 1.3, axial: 1.8, muscles: { hamstrings: 50, glutes: 30, erectors: 10, forearms: 10 } };
    if (lower.includes('pull') || lower.includes('row')) return { cns: 0.6, axial: 0.5, muscles: { lats: 45, biceps: 35, forearms: 20 } };

    // Endurance manual fallbacks (use strict word boundaries to avoid 'crunch' matching 'run')
    if (/\b(run|running|jog|sprint|elliptical)\b/i.test(name)) return { cns: 0.4, axial: 0.2, muscles: { quads: 50, hamstrings: 30, calves: 20 }, category: 'Endurance' };
    if (/\b(cycle|cycling|bike|biking|ride|spinning)\b/i.test(name)) return { cns: 0.2, axial: 0.0, muscles: { quads: 80, hamstrings: 10, calves: 10 }, category: 'Endurance' };
    if (/\b(swim|swimming|pool|lap)\b/i.test(name)) return { cns: 0.3, axial: 0.0, muscles: { lats: 40, shoulders: 40, chest: 20 }, category: 'Endurance' };

    return defaultMeta;
};

/**
 * Maps a continuous Program Day (e.g., -5, 1, 15) to a specific day in the program cycle (usually 1-7).
 */

export const getScheduleDay = (day, cycleLength = 7) => {
    // JavaScript % operator can return negative values for negative inputs.
    // We want a positive index between 1 and cycleLength.
    const mod = ((day - 1) % cycleLength + cycleLength) % cycleLength;
    return mod + 1;
};

export const formatPace = (minPerKm) => {
    if (!minPerKm || !isFinite(minPerKm)) return "0:00";
    const mins = Math.floor(minPerKm);
    const secs = Math.round((minPerKm - mins) * 60);
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
};

export const formatPaceTooltip = (value) => {
    return `${formatPace(value)}/km`;
};


// ADAPTIVE FATIGUE HELPERS
export const getInitialFatigueSensitivity = (expLevel) => {
    // Beginners recover fast but are "sensitive" to volume changes in a non-linear way? 
    // Actually, Elite lifters are MORE resilient to volume (work capacity) but generate MORE central fatigue.
    // However, for Auto-Regulation, we want to know: "If I do X work, how much should I drop?"
    // Beginners: Drop less? (Inconsistent).
    // Elite: Drop more? (Closer to limit).
    // Let's invert for Work Capacity.
    // Elite = High Capacity (Lower Sensitivity to volume).
    // Beg = Low Capacity (Higher Sensitivity).
    switch (expLevel) {
        case 'elite': return 0.015;
        case 'adv': return 0.018;
        case 'int': return 0.02; // Default
        case 'beg': return 0.025;
        default: return 0.02;
    }
};

export const K_MODEL_VERSION = 2;

export const getExerciseDefaultK = (exerciseName, kBase = 36) => {
    const meta = getExerciseMetadata(exerciseName);
    const isIsolation = (meta.cns || 0) <= 0.4 && (meta.axial || 0) <= 0.2;
    if (isIsolation) return Math.min(33, Number(kBase) || 33);
    return Number(kBase) || 36;
};

export const getExerciseDefaultFatigueSensitivity = (exerciseName, expLevel = 'int') => {
    return getInitialFatigueSensitivity(expLevel);
};

const FATIGUE_MODEL_PARAMS = {
    threshold: 0.3,
    pow: 1.18,
    etaScale: 1.65,
    maxDrop: 0.38,
    floor: 0.55
};

const computeFatigueDiscountFromRelevant = (relevantFatigue, sensitivity = 0.02) => {
    const { threshold, pow, etaScale, maxDrop, floor } = FATIGUE_MODEL_PARAMS;
    if (relevantFatigue <= threshold) return 1.0;
    const delta = relevantFatigue - threshold;
    const u = Math.pow(delta, pow) * sensitivity * etaScale;
    const drop = u / (1 + (u / maxDrop));
    return Math.max(floor, 1 - drop);
};

export const calculateRelevantFatigue = (exerciseSource, fatigueState = { peripheral: {}, cns: 0, axial: 0 }) => {
    if (!fatigueState) return { relevantFatigue: 0, aggregateLocalStress: 0, cnsFatigue: 0, axialFatigue: 0, meta: getExerciseMetadata(exerciseSource) };
    const meta = getExerciseMetadata(exerciseSource);

    let footprintSum = 0;
    for (let m in meta.muscles) footprintSum += meta.muscles[m];

    let aggregateLocalStress = 0;
    if (footprintSum > 0) {
        for (let m in meta.muscles) {
            const percentage = meta.muscles[m] / footprintSum;
            const muscleFatigue = fatigueState?.peripheral?.[m] || 0;
            aggregateLocalStress += (muscleFatigue * percentage);
        }
    }

    const cnsFatigue = (fatigueState.cns || 0) * (meta.cns || 0.1);
    const axialFatigue = (fatigueState.axial || 0) * (meta.axial || 0.0);
    const relevantFatigue = (aggregateLocalStress * 1.0) + (cnsFatigue * 0.45) + (axialFatigue * 0.25);

    return { relevantFatigue, aggregateLocalStress, cnsFatigue, axialFatigue, meta };
};

export const updateFatigueSensitivity = (currentParams = {}, predictedLoad, actualLoad, context = {}) => {
    let sensitivity = typeof currentParams === 'number'
        ? currentParams
        : (Number(currentParams?.sensitivity) || Number(currentParams?.fatigue_eta) || 0.02);
    let updateCount = typeof currentParams === 'object' ? (currentParams?.updateCount || currentParams?.sampleCount || 0) : 0;

    const actual = Number(actualLoad);
    const pred = Number(predictedLoad);
    if (!actual || !pred || pred <= 0 || actual <= 0) return currentParams;

    const error = actual - pred;
    if (Math.abs(error) < 1.5) return currentParams; // Noise deadband for micro plate rounding

    const MIN_SENS = 0.005;
    const MAX_SENS = 0.050;

    const relevantFatigue = Number(context?.relevantFatigue) || 0;
    const currentDiscount = computeFatigueDiscountFromRelevant(relevantFatigue, sensitivity);
    const freshLoad = Number(context?.freshLoad) || (pred / Math.max(0.5, currentDiscount));
    const rpe = Number(context?.rpe) || 8.0;
    const reps = Number(context?.reps) || 5;

    const conf = calculateRPEConfidence(rpe, reps).totalWeight;

    const { threshold, pow, etaScale, maxDrop } = FATIGUE_MODEL_PARAMS;
    let impliedEta = sensitivity;

    if (relevantFatigue > threshold + 0.1 && freshLoad > 0) {
        const delta = relevantFatigue - threshold;
        const dropRatio = (freshLoad - actual) / freshLoad;
        if (delta > 0.05 && dropRatio > 0.0) {
            const safeDrop = Math.min(maxDrop * 0.92, dropRatio);
            const impliedU = safeDrop / Math.max(0.05, 1 - (safeDrop / maxDrop));
            impliedEta = impliedU / (Math.pow(delta, pow) * etaScale);
        } else if (dropRatio <= 0.0) {
            // Actual exceeded fresh load (zero fatigue drop experienced) -> drive sensitivity down
            impliedEta = sensitivity * 0.75;
        }
    } else {
        // Fallback proportional shift if exact relevantFatigue not provided
        const relativeError = error / pred;
        impliedEta = sensitivity * (1 - relativeError * 0.7);
    }

    const clampedImpliedEta = Math.max(MIN_SENS, Math.min(MAX_SENS, impliedEta));

    // Fast-reacting Exponential Moving Average (EMA) with alpha = 0.18 * conf
    // Adapts reliably in 2-3 sessions without erratic single-set spikes
    const alpha = Math.min(0.35, Math.max(0.08, 0.18 * conf));
    const newSensitivity = Number(((1 - alpha) * sensitivity + alpha * clampedImpliedEta).toFixed(4));

    return {
        sensitivity: Math.max(MIN_SENS, Math.min(MAX_SENS, newSensitivity)),
        fatigue_eta: Math.max(MIN_SENS, Math.min(MAX_SENS, newSensitivity)),
        updateCount: updateCount + 1,
        lastObservedEta: Number(clampedImpliedEta.toFixed(4)),
        lastUpdate: Date.now()
    };
};


// TAPER LOGIC
export const applyTaper = (dayData, daysOut, peakType = 'strength') => {
    if (!daysOut || daysOut > 14 || daysOut < 0) return dayData;
    if (!dayData || !dayData.exercises) return dayData;

    // Deep clone to safely modify
    const taperedExercises = JSON.parse(JSON.stringify(dayData.exercises));

    const isFinalWeek = daysOut <= 7;
    const isPeakWeek = daysOut <= 3;

    // Filter and Modify
    const finalExercises = taperedExercises.map(ex => {
        const name = ex.name || ex; // Handle string vs object
        const lowerName = typeof name === 'string' ? name.toLowerCase() : '';

        const isCore = lowerName.includes('squat') || lowerName.includes('bench') || lowerName.includes('deadlift');
        const isRun = ex.type === 'run' || lowerName.includes('run');

        // STRENGTH TAPER
        if (peakType === 'strength') {
            if (isCore) {
                // Core Lifts: Reduce Volume, Maintain Intensity
                if (isPeakWeek) {
                    // Force Rest / Light Primer
                    // If it's literally days 0-2 before meet, usually total rest.
                    // Let's assume day 0 is Meet Day.
                    if (daysOut <= 1) return null; // Rest
                    // Primer
                    return { ...ex, sets: 2, reps: 3, rpe: 6, msg: "Taper: Primer Only" };
                } else if (isFinalWeek) {
                    // 50% Volume
                    let s = ex.sets || 3;
                    let r = ex.reps || 5;
                    return { ...ex, sets: Math.max(1, Math.round(s * 0.5)), reps: Math.max(1, Math.round(r * 0.6)), msg: "Taper: 50% Vol" };
                } else {
                    // 2 Weeks Out: 70% Volume
                    let s = ex.sets || 3;
                    return { ...ex, sets: Math.max(1, Math.round(s * 0.7)), msg: "Taper: 70% Vol" };
                }
            } else {
                // Accessories: Kill them
                if (isFinalWeek) return null; // Remove
                // 2 Weeks Out: 50%
                let s = ex.sets || 3;
                return { ...ex, sets: Math.max(1, Math.round(s * 0.5)), msg: "Taper: Accessory Redux" };
            }
        }

        // ENDURANCE TAPER (Simple Logic)
        if (peakType === 'run' || peakType === 'endurance') {
            if (isRun) {
                if (isPeakWeek) {
                    return { ...ex, weight: (ex.weight || 5) * 0.3, msg: "Taper: Shakeout" };
                } else if (isFinalWeek) {
                    return { ...ex, weight: (ex.weight || 10) * 0.6, msg: "Taper: 60% Dist" };
                } else {
                    return { ...ex, weight: (ex.weight || 10) * 0.8, msg: "Taper: 80% Dist" };
                }
            }
            // Strength during Run Taper: Maintenance
            if (isFinalWeek) return null; // No lifting in race week? Or very light.
            return ex;
        }

        return ex;
    }).filter(e => e !== null); // Remove deleted exercises

    return { ...dayData, exercises: finalExercises, name: `${dayData.name} (Taper)` };
};

/*
 * FUTURE RESEARCH / DESIGN NOTE — BIOLOGICAL BUDGETS MODEL (NOT YET IMPLEMENTED):
 * Candidate next-generation refinement discussed for later evaluation once current
 * continuous multi-set fatigue scaling is validated:
 * Instead of purely accumulating fatigue deltas, track depletable biological energy/recovery
 * pools ("tanks"), such as local phosphagen (ATP-PCr) / glycogen stores and central
 * neurotransmitter / calcium-handling reserves:
 *   1. As a tank depletes toward empty, marginal fatigue per set accelerates non-linearly.
 *   2. Between sets and between exercises, tracked rest duration (`restTime` in seconds)
 *      partially refills fast tanks (e.g., ATP-PCr ~3-5 min half-life) vs slow tanks
 *      (glycogen/CNS), enabling rest-time-aware load & rep recommendations.
 * Kept intentionally unimplemented here due to higher fragility/parameter sensitivity
 * until empirical rest-interval logging is validated.
 */
export const calculateFatigueDiscount = (exerciseSource, fatigueState = { peripheral: {}, cns: 0, axial: 0 }, sensitivity = 0.02) => {
    if (!fatigueState) return 1.0;

    const { relevantFatigue, aggregateLocalStress, cnsFatigue, axialFatigue, meta } = calculateRelevantFatigue(exerciseSource, fatigueState);

    // For endurance, the sensitivity to leg fatigue is extremely high (interference effect)
    if (meta.category === 'Endurance' || meta.category === 'cardio') {
        const enduranceFatigue = (aggregateLocalStress * 1.5) + (cnsFatigue * 0.2) + (axialFatigue * 0.5);
        const FATIGUE_THRESHOLD = 0.4;
        let discount = 1.0;

        if (enduranceFatigue > FATIGUE_THRESHOLD) {
            const delta = enduranceFatigue - FATIGUE_THRESHOLD;
            // Endurance pace should slow down (discount < 1.0)
            // Math.max(0.7) prevents pace from dropping more than 30% from fatigue
            discount = Math.max(0.7, 1 - (delta * sensitivity * 1.5));
        }
        return discount;
    }

    // Sports-science calibrated saturating fatigue curve (Willardson & Burkett 2005/2008; Senna et al. 2011):
    // Produces realistic ~5-10% Set 1->2 drop, accelerating Set 2->3 onset, and bounded hyperbolic
    // saturation (~0.74-0.78 across 4x8@10 failure sets rather than collapsing linearly to 0.50).
    return computeFatigueDiscountFromRelevant(relevantFatigue, sensitivity);
};

/**
 * Internal helper: Forward intensity ratio I(effectiveReps, kVal) in (0, 1]
 * C1-smooth Brzycki-Exponential curve:
 * - Linear Brzycki across working strength/hypertrophy sets (1..12 effective reps): 1 - (r - 1)/K
 * - Slope-matched exponential decay above 12 effective reps so higher-rep targets remain
 *   strictly positive without Epley hyperbolic rep explosions on moderate weight drops.
 */
export const getBlendedIntensity = (effectiveReps, kVal = 36) => {
    const safeK = Math.max(20, Number(kVal) || 36);
    if (effectiveReps <= 1) return 1.0;
    if (effectiveReps <= 12) {
        const decay = Math.min(0.95, (effectiveReps - 1) / safeK);
        return Math.max(0.05, 1 - decay);
    }
    const i12 = Math.max(0.15, 1 - 11 / safeK);
    const tau = Math.max(6, safeK * i12); // Matches dI/dr = -1/K at r = 12
    const deltaReps = effectiveReps - 12;
    return Math.max(0.05, i12 * Math.exp(-deltaReps / tau));
};

/**
 * Internal helper: Exact algebraic inverse I^-1(loadRatio, kVal) -> effectiveReps
 */
export const getEffectiveRepsFromRatio = (loadRatio, kVal = 36) => {
    const safeK = Math.max(20, Number(kVal) || 36);
    if (loadRatio >= 1.0) return 1.0;
    if (loadRatio <= 0.05) return 35.0;
    const i12 = Math.max(0.15, 1 - 11 / safeK);
    if (loadRatio >= i12) {
        return 1 + safeK * (1 - loadRatio);
    }
    const tau = Math.max(6, safeK * i12);
    const deltaReps = tau * Math.log(i12 / loadRatio);
    return 12 + deltaReps;
};

/**
 * Exact monotonic inverse for K given (effectiveReps, loadRatio) under getBlendedIntensity.
 */
export const solveImpliedKFromObservation = (effectiveReps, loadRatio) => {
    if (!(effectiveReps > 1) || !(loadRatio > 0.15) || loadRatio >= 0.98) return 0;
    if (effectiveReps <= 12.0) {
        const denom = 1 - loadRatio;
        return denom > 0.02 ? (effectiveReps - 1) / denom : 0;
    }
    // Above 12 effective reps, I(r, K) is strictly increasing in K on [20, 60]
    const fLow = getBlendedIntensity(effectiveReps, 20) - loadRatio;
    const fHigh = getBlendedIntensity(effectiveReps, 60) - loadRatio;
    if (fLow > 0) return 19;
    if (fHigh < 0) return 61;
    let lo = 20;
    let hi = 60;
    for (let iter = 0; iter < 14; iter++) {
        const mid = 0.5 * (lo + hi);
        if (getBlendedIntensity(effectiveReps, mid) < loadRatio) lo = mid;
        else hi = mid;
    }
    return 0.5 * (lo + hi);
};

export const calculateLoadFrom1RM = (oneRM, reps, rpe, K, fatigue = { systemic: 0 }, exerciseSource = 'Squat', overloadBias = 1.0, sensitivity = 0.02, increment = 2.5) => {
    if (!oneRM) return { load: 0, rawLoad: 0, freshLoad: 0, isDiscounted: false, discount: 1.0 };

    const o = Number(oneRM);
    const r = Number(reps);
    const rp = Number(rpe);
    const kVal = Number(K) || 36;
    if (!Number.isFinite(o) || o <= 0 || !Number.isFinite(r) || r <= 0) {
        return { load: 0, rawLoad: 0, freshLoad: 0, isDiscounted: false, discount: 1.0 };
    }

    const validRpe = (rpe === '' || rpe === null || rpe === undefined || isNaN(rp))
        ? 8.0
        : Math.max(5.0, Math.min(10.0, rp));

    const rir = Math.max(0, 10 - validRpe);
    const effectiveReps = r + rir;
    const basis1RM = o * overloadBias;

    const intensity = getBlendedIntensity(effectiveReps, kVal);
    const freshLoad = basis1RM * Math.max(0.1, intensity);

    const discount = calculateFatigueDiscount(exerciseSource, fatigue, sensitivity);
    const isDiscounted = discount < 1.0;
    const rawLoad = isDiscounted ? freshLoad * discount : freshLoad;

    const numInc = Number(increment);
    const cleanIncrement = (!isNaN(numInc) && numInc > 0) ? numInc : 2.5;

    return {
        load: Math.round(rawLoad / cleanIncrement) * cleanIncrement,
        rawLoad,
        freshLoad,
        isDiscounted,
        discount
    };
};

/**
 * Solve for REPS given fixed weight, target RPE, and session 1RM.
 * Strictly bijective inverse of calculateLoadFrom1RM.
 */
export const calculateRepsFrom1RM = (oneRM, weight, rpe, K, fatigue = { systemic: 0 }, exerciseSource = 'Squat', sensitivity = 0.02) => {
    if (!oneRM || !weight) return 1;

    const o = Number(oneRM);
    const w = Number(weight);
    const rp = Number(rpe);
    const kVal = Number(K) || 36;

    const validRpe = (rpe === '' || rpe === null || rpe === undefined || isNaN(rp))
        ? 8.0
        : Math.max(5.0, Math.min(10.0, rp));

    const rir = Math.max(0, 10 - validRpe);
    const discount = calculateFatigueDiscount(exerciseSource, fatigue, sensitivity);
    const effectiveBasis = o * discount;

    if (effectiveBasis <= 0 || w >= effectiveBasis) return 1;

    const loadRatio = w / effectiveBasis;
    const effectiveReps = getEffectiveRepsFromRatio(loadRatio, kVal);
    const reps = effectiveReps - rir;

    return Math.min(30, Math.max(1, Math.round(reps)));
};

/**
 * Solve for RPE given fixed weight, reps, and session 1RM.
 * Strictly bijective inverse of calculateLoadFrom1RM.
 */
export const calculateRPEFrom1RM = (oneRM, weight, reps, K, fatigue = { systemic: 0 }, exerciseSource = 'Squat', sensitivity = 0.02) => {
    if (!oneRM || !weight || !reps) return 8;

    const o = Number(oneRM);
    const w = Number(weight);
    const r = Number(reps);
    const kVal = Number(K) || 36;

    const discount = calculateFatigueDiscount(exerciseSource, fatigue, sensitivity);
    const effectiveBasis = o * discount;

    if (effectiveBasis <= 0) return 10;

    const loadRatio = w / effectiveBasis;
    const effectiveReps = getEffectiveRepsFromRatio(loadRatio, kVal);
    const rir = effectiveReps - r;
    const rpe = 10 - rir;

    return Math.max(5, Math.min(10, Math.round(rpe * 2) / 2));
};

export const calculateE1RM = (weight, reps, rpe, K) => {
    const w = Number(weight);
    const r = Number(reps);
    if (!w || !r) return 0;

    const rp = Number(rpe);
    const validRpe = (rpe === '' || rpe === null || rpe === undefined || isNaN(rp))
        ? 8.0
        : Math.max(5.0, Math.min(10.0, rp));

    const kVal = Number(K) || 36;
    const rir = Math.max(0, 10 - validRpe);
    const effectiveReps = r + rir;

    if (effectiveReps <= 1) return w;

    const intensity = getBlendedIntensity(effectiveReps, kVal);
    return w / Math.max(0.05, intensity);
};

/**
 * BRZYCKI - Competitive Standard (Used for Social & General PR lists)
 * Formula: w * (36 / (37 - r))
 * Conservative for high reps, doesn't speculate on RPE.
 */
export const calculateCompetitive1RM = (w, r) => {
    const weight = Number(w);
    const reps = Number(r);
    if (!weight || !reps || reps >= 37) return 0;
    return weight * (36 / (37 - reps));
};

/**
 * OPTIMIZATION 1RM (Internal Logic) - Used for Progression & SBD Graphs
 * Includes Snapping (isPerfectMatch) for low-rep top sets without artificial PR suppression.
 */
export const calculateOptimization1RM = (set, log = {}, k = 36) => {
    if (!set || !set.weight || !set.reps) return 0;

    const rawE1RM = calculateE1RM(set.weight, set.reps, set.rpe || 10, k);
    if (!rawE1RM || rawE1RM <= 0) return 0;

    // Snapping Logic: Bypass plate-rounding jitter ONLY for low-rep top sets (<= 5 reps)
    // when the user matched prescription and targetE1RM is valid and within 4% of rawE1RM.
    // NEVER clamp down breakthrough PRs or apply corrupted low targetE1RM values (e.g., 20kg bug).
    const target = Number(set.targetE1RM) || 0;
    if (set.isPerfectMatch && target > 0) {
        if (Number(set.reps) <= 5 && Math.abs(rawE1RM - target) / target <= 0.04) {
            return target;
        }
    }

    // Bounded pre-exercise fatigue preservation: ONLY compensate for systemic/local fatigue
    // already present BEFORE Set 1 of this exercise (so accessories performed after heavy compounds
    // don't spiral downward), never intra-exercise set-to-set PCr depletion on Sets 2..N and never
    // across a detraining layoff where the lifter's true capacity dropped.
    const priorCap = Number(log.preSessionBase1RM) || 0;
    const preExerciseDisc = Number(log.sets?.[0]?.discount ?? set.preExerciseDiscount ?? 1.0) || 1.0;
    if (!log.isDetrainedReturn && priorCap > 0 && preExerciseDisc > 0.3 && preExerciseDisc < 0.995) {
        const fatiguePreserved = Math.min(priorCap, rawE1RM / Math.max(0.75, preExerciseDisc));
        return Math.max(rawE1RM, fatiguePreserved);
    }

    return rawE1RM;
};

export const calculateSetStress = (set, oneRM, type = 'strength', exerciseSource = 'Squat', experienceLevel = 'int', existingFatigue = null) => {
    // New Structure: { peripheral: { quads: X, chest: Y }, cns: Z, axial: W }
    let stress = { peripheral: {}, cns: 0, axial: 0 };
    let rawValue = 0;
    const meta = getExerciseMetadata(exerciseSource);

    if (type === 'run' || type === 'cycle' || type === 'swim' || type === 'row' || type === 'hike' || type === 'ruck' || meta.category === 'Endurance') {
        const duration = Number(set.reps) || 0;
        const distance = Number(set.weight) || 0;

        // Fallback: if duration is missing but distance is provided, assume ~6 min/unit (min/km)
        const effectiveDuration = duration > 0 ? duration : (distance * 6);
        const zone = Number(set.rpe) || 2;

        let zoneFactor = 0.5;
        if (zone === 1) zoneFactor = 0.3;
        else if (zone === 2) zoneFactor = 0.5;
        else if (zone === 3) zoneFactor = 1.0;
        else if (zone === 4) zoneFactor = 1.5;
        else if (zone >= 5) zoneFactor = 2.5;

        let expMult = 1.0;
        if (experienceLevel === 'beg') expMult = 1.2;
        if (experienceLevel === 'adv') expMult = 0.8;

        rawValue = effectiveDuration * zoneFactor * 0.2 * expMult;
        if (set.isStationary) rawValue *= 0.8;
        if (set.incline > 0) rawValue *= (1 + (set.incline * 0.05));

        stress.cns = rawValue * (meta.cns || 0.5);
        stress.axial = rawValue * (meta.axial || 0.0);

        // Prime-Normalized Distribution: Prime mover gets 1.0x set stimulus; synergists scale proportionally
        const peakMuscleRating = Math.max(...Object.values(meta.muscles || {}), 1);
        if (peakMuscleRating > 0) {
            for (let m in meta.muscles) {
                stress.peripheral[m] = rawValue * ((Number(meta.muscles[m]) || 0) / peakMuscleRating);
            }
        }

    } else if (type === 'isometric' || meta.category === 'isometric') {
        // ISOMETRIC / HOLDS FATIGUE
        // Minimal systemic impact — RPE-driven, time-based
        // set.reps = hold duration in seconds, set.weight = +kg (optional), set.rpe = RPE 1-10
        const duration = Number(set.reps) || 0; // seconds
        const addedKg = Number(set.weight) || 0;
        const rpe = Math.min(10, Number(set.rpe) || 5);

        // RPE-driven factor (non-linear, scaled 0–1 range)
        const rpeFactor = Math.pow(rpe / 10, 1.5);

        // Added weight increases difficulty marginally
        const loadMult = 1 + (addedKg * 0.01); // +1% per kg added

        let expMult = 1.0;
        if (experienceLevel === 'beg') expMult = 1.2;
        if (experienceLevel === 'adv') expMult = 0.8;

        // Very low base multiplier (0.15) — isometrics are the least systemically fatiguing
        rawValue = (duration / 60) * rpeFactor * 0.15 * loadMult * expMult;

        // 30% of meta CNS factor — minimal central nervous system impact
        stress.cns = rawValue * (meta.cns || 0.1) * 0.3;
        stress.axial = rawValue * (meta.axial || 0.0);

        // Prime-Normalized Distribution: Prime mover gets 1.0x set stimulus; synergists scale proportionally
        const peakMuscleRating = Math.max(...Object.values(meta.muscles || {}), 1);
        if (peakMuscleRating > 0) {
            for (let m in meta.muscles) {
                stress.peripheral[m] = rawValue * ((Number(meta.muscles[m]) || 0) / peakMuscleRating);
            }
        }

    } else if (type === 'bodyweight' || meta.category === 'bodyweight') {
        // BODYWEIGHT FATIGUE
        // Like strength but without absolute load reference
        // set.weight = +kg (additional load), set.reps = reps, set.rpe = RPE
        const addedKg = Number(set.weight) || 0;
        const rpe = Math.min(12, Number(set.rpe) || 7);
        const reps = Number(set.reps) || 1;

        // Use a moderate fixed relative intensity proxy
        // Bodyweight exercises at RPE 8 ≈ ~60% of a hypothetical max
        // Added weight shifts this upward
        let relativeIntensity = 0.6 + (addedKg * 0.005); // +0.5% per kg added
        relativeIntensity = Math.min(1.0, relativeIntensity);

        // Scientific literature (Pareja-Blanco et al., Morán-Navarro et al.):
        // Taking sets closer to failure (RPE 9 -> 10) increases acute neuromuscular fatigue by ~20-30% per RPE step.
        const rpeFactor = Math.pow(1.28, rpe - 8);

        // Use standard strength formulas with the proxy intensity
        const cnsRawValue = Math.pow(relativeIntensity, 2.5) * Math.pow(reps, 0.2) * rpeFactor * 2.0;
        const axialRawValue = Math.pow(relativeIntensity, 1.5) * Math.pow(reps, 0.3) * rpeFactor * 1.5;
        const peripheralRawValue = Math.pow(relativeIntensity, 1.0) * Math.pow(Math.max(1, reps), 0.6) * rpeFactor * 1.0;

        const cnsFactor = meta.cns || 0.1;
        const axialFactor = meta.axial || 0.0;
        const priorCns = existingFatigue?.cns || 0;
        const priorAxial = existingFatigue?.axial || 0;
        const cnsCompound = 1 + Math.min(1.5, priorCns * cnsFactor * 0.15);
        const axialCompound = 1 + Math.min(1.5, priorAxial * axialFactor * 0.15);

        stress.cns = cnsRawValue * cnsFactor * cnsCompound;
        stress.axial = axialRawValue * axialFactor * axialCompound;

        // Prime-Normalized Distribution: Prime mover gets 1.0x set stimulus; synergists scale proportionally
        const peakMuscleRating = Math.max(...Object.values(meta.muscles || {}), 1);
        if (peakMuscleRating > 0) {
            for (let m in meta.muscles) {
                const muscleShare = (Number(meta.muscles[m]) || 0) / peakMuscleRating;
                const priorMuscle = existingFatigue?.peripheral?.[m] || 0;
                const periphCompound = 1 + Math.min(1.5, priorMuscle * muscleShare * 0.12);
                stress.peripheral[m] = peripheralRawValue * muscleShare * periphCompound;
            }
        }

    } else {
        const rpe = Math.min(12, Number(set.rpe) || 7);
        const reps = Number(set.reps) || 1;
        const kVal = 34; // Tuchscherer sweet spot

        // WEIGHT-INDEPENDENT FATIGUE (User Request)
        // We derive intensity from the effort required for the set (RPE + Reps)
        // rather than absolute weight. This prevents "fatigue explosions" on new profiles.
        const rir = 10 - rpe;
        const effectiveReps = reps + rir;
        const theoreticalIntensity = 1 - (effectiveReps / kVal);

        // Safety: ensure intensity remains within biologically plausible range (0.3 to 1.1)
        const relativeIntensity = Math.min(1.1, Math.max(0.3, theoreticalIntensity));

        // Scientific literature (Pareja-Blanco et al., Morán-Navarro et al.):
        // Taking sets closer to failure (RPE 9 -> 10) increases acute neuromuscular fatigue by ~20-30% per RPE step.
        const rpeFactor = Math.pow(1.28, rpe - 8);

        // FATIGUE ASYMMETRY: Split raw value generation
        // 1. CNS: High peak force / neural recruitment demand. Strongly prioritizes heavy loads.
        const cnsRawValue = Math.pow(relativeIntensity, 2.5) * Math.pow(reps, 0.1) * rpeFactor * 1.6;

        // 2. Axial: Sensitive to both absolute load (compression) and time-under-tension (reps).
        const axialRawValue = Math.pow(relativeIntensity, 3.0) * Math.pow(reps, 0.2) * rpeFactor * 1.0;

        // 3. Peripheral: Sensitive to volume and metabolic substrate depletion. Monotonically scales with work.
        const peripheralRawValue = Math.pow(relativeIntensity, 0.8) * Math.pow(Math.max(1, reps), 0.72) * rpeFactor * 0.48;

        // Per-channel compounding when performing subsequent sets under pre-existing channel fatigue,
        // weighted strictly by the exercise's CNS, Axial, and Muscle Map multipliers.
        // Future Biological Budgets note: replacing this empirical compound curve with depletable
        // ATP-PCr/glycogen/neurotransmitter pools refilled by logged restTime could unify set-to-set
        // escalation and rest-period recovery (see comment above calculateFatigueDiscount).
        const cnsFactor = meta.cns || 0.1;
        const axialFactor = meta.axial || 0.0;
        const priorCns = existingFatigue?.cns || 0;
        const priorAxial = existingFatigue?.axial || 0;
        const cnsCompound = 1 + Math.min(0.95, priorCns * cnsFactor * 0.20);
        const axialCompound = 1 + Math.min(0.95, priorAxial * axialFactor * 0.20);

        stress.cns = cnsRawValue * cnsFactor * cnsCompound;
        stress.axial = axialRawValue * axialFactor * axialCompound;

        // Prime-Normalized Distribution: Prime mover gets 1.0x set stimulus; synergists scale proportionally
        const peakMuscleRating = Math.max(...Object.values(meta.muscles || {}), 1);
        if (peakMuscleRating > 0) {
            for (let m in meta.muscles) {
                const muscleShare = (Number(meta.muscles[m]) || 0) / peakMuscleRating;
                const priorMuscle = existingFatigue?.peripheral?.[m] || 0;
                const periphCompound = 1 + Math.min(0.95, priorMuscle * muscleShare * 0.26);
                stress.peripheral[m] = peripheralRawValue * muscleShare * periphCompound;
            }
        }
    }

    // UI Aggregation (Optional for Dashboard compatibility)
    stress.lower = 0;
    stress.upper = 0;
    const lowerMuscles = ['quads', 'hamstrings', 'glutes', 'calves'];
    for (let m in stress.peripheral) {
        if (lowerMuscles.includes(m)) stress.lower += stress.peripheral[m];
        else stress.upper += stress.peripheral[m];
    }

    return stress;
};

/**
 * Sports-Science Grounded RPE Confidence Model (Zourdos et al. 2016, Helms et al. 2016).
 * RIR prediction error is minimal at RPE 10 (0 RIR) and increases progressively
 * as distance from RPE 10 expands.
 */
export const calculateRPEConfidence = (rpe, reps = 1) => {
    const rawRpe = Number(rpe);
    if (!Number.isFinite(rawRpe) || rawRpe <= 0) {
        return { rir: 2.0, rpeConfidence: 0.74, repWeight: 1.0, totalWeight: 0.74 };
    }
    const cleanRpe = Math.max(5.0, Math.min(10.0, rawRpe));
    const rir = Math.max(0, 10.0 - cleanRpe);

    // Calibrated sports-science confidence decay (Hackett et al., Helms et al., Zourdos et al.)
    // RPE 10.0 -> 1.00 (0 RIR, absolute failure boundary)
    // RPE 9.5  -> 0.95 (0.5 RIR)
    // RPE 9.0  -> 0.89 (1.0 RIR)
    // RPE 8.5  -> 0.82 (1.5 RIR)
    // RPE 8.0  -> 0.74 (2.0 RIR, primary working set benchmark ~98% 1eRM signal accuracy)
    // RPE 7.5  -> 0.66 (2.5 RIR)
    // RPE 7.0  -> 0.57 (3.0 RIR, working set threshold)
    // RPE 6.0  -> 0.36 (4.0 RIR)
    // RPE <= 5.0 -> 0.25 (clamped floor)
    const rpeConfidence = Math.max(0.25, 1.0 - (0.10 * rir) - (0.015 * rir * rir));

    // Rep-count informational reliability:
    // Singles at submaximal RPE have high subjective velocity variance (feels heavy, but high RIR).
    // Moderate reps (2-6) provide optimal structural signal.
    // High reps (>6) accumulate metabolic/endurance noise.
    const numReps = Number(reps) || 1;
    let repWeight = 1.0;
    if (numReps === 1 && cleanRpe < 9.5) {
        repWeight = 0.80;
    } else if (numReps > 6) {
        repWeight = Math.max(0.40, 1.0 - 0.05 * (numReps - 6));
    }

    const totalWeight = Number((rpeConfidence * repWeight).toFixed(4));
    return {
        rir: Number(rir.toFixed(1)),
        rpeConfidence: Number(rpeConfidence.toFixed(4)),
        repWeight: Number(repWeight.toFixed(4)),
        totalWeight
    };
};

export const calculatePersonalizedK = (logs, exerciseName, kBase = 36) => {
    const meta = getExerciseMetadata(exerciseName);
    const isIsolation = (meta.cns || 0) <= 0.4 && (meta.axial || 0) <= 0.2;
    const defaultK = getExerciseDefaultK(exerciseName, kBase);

    // 1. Filter logs for this exercise (strictly omitting excluded logs)
    const relevantLogs = (logs || []).filter(l => l.exercise === exerciseName && !l.isExcluded).sort((a, b) => b.timestamp - a.timestamp);
    if (relevantLogs.length < 2) return { k: defaultK, confidence: 0, sampleCount: 0, meanSampleK: defaultK, k_model_v: K_MODEL_VERSION };

    // 2. Find "Anchor" Performance (Best Est 1RM in last 60 days)
    const now = Date.now();
    const sixtyDaysMs = 60 * 24 * 60 * 60 * 1000;

    let maxE1RM = 0;
    const recentFreshSets = [];

    relevantLogs.forEach(log => {
        if (now - log.timestamp > sixtyDaysMs) return;
        if (!log.sets || !Array.isArray(log.sets)) return;

        // DUAL-K ISOLATION: Only sample the FIRST hard set (Set 1 or un-fatigued)
        // of each session to prevent subsequent fatigued backoff sets from corrupting K!
        let sampledThisSession = false;
        log.sets.forEach((s) => {
            const weight = Number(s.weight);
            const reps = Number(s.reps);
            const rpe = Number(s.rpe);

            // Gate: Ignore warmups, auto-suggested placeholders, and low RPE sets
            if (s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial' || s.isAutoSuggested) return;
            if (weight > 0 && reps > 0 && rpe >= 7.0) {
                // ANCHOR PROTECTION: Only sets with reps <= 6 establish the true 1eRM anchor,
                // preventing high-rep sets from inflating the baseline anchor.
                if (reps <= 6) {
                    const e1rm = calculateE1RM(weight, reps, rpe, defaultK);
                    if (e1rm > maxE1RM) maxE1RM = e1rm;
                }

                // Strictly sample only the VERY FIRST un-fatigued hard set of this session
                if (!sampledThisSession) {
                    recentFreshSets.push({ weight, reps, rpe });
                    sampledThisSession = true;
                }
            }
        });
    });

    if (maxE1RM === 0 || recentFreshSets.length < 2) return { k: defaultK, confidence: 0, sampleCount: 0, meanSampleK: defaultK, k_model_v: K_MODEL_VERSION };

    // 3. Solve for K_reps across fresh sets using exact inverse of getBlendedIntensity
    const kSamples = [];
    const kWeights = [];

    recentFreshSets.forEach(s => {
        // Singles and doubles (reps < 3) establish the 1RM anchor above, but carry
        // almost zero multi-rep endurance curvature information and are dominated by plate rounding.
        if (Number(s.reps) < 3) return;

        const loadRatio = s.weight / maxE1RM;
        if (loadRatio >= 0.93 || loadRatio <= 0.50) return;

        const validRpe = (s.rpe === '' || s.rpe === null || s.rpe === undefined || isNaN(Number(s.rpe)))
            ? 8.0
            : Math.max(5.0, Math.min(10.0, Number(s.rpe)));

        const effectiveReps = s.reps + Math.max(0, 10 - validRpe);
        // Gate: Require true multi-rep effort (4.5..16 effective reps) so local metabolite burn sets don't skew K
        if (effectiveReps < 4.5 || effectiveReps > 16.0) return;

        const impliedK = solveImpliedKFromObservation(effectiveReps, loadRatio);

        const minK = 22;
        const maxK = isIsolation ? 42 : 55;

        if (impliedK >= minK && impliedK <= maxK) {
            const conf = calculateRPEConfidence(validRpe, s.reps).totalWeight;
            kSamples.push(impliedK);
            kWeights.push(conf);
        }
    });

    const N = kSamples.length;
    if (N === 0) return { k: defaultK, confidence: 0, sampleCount: 0, meanSampleK: defaultK, k_model_v: K_MODEL_VERSION };

    // Weighted average of K samples based on sports-science RPE confidence
    const totalW = kWeights.reduce((a, b) => a + b, 0);
    const avgK = totalW > 0
        ? kSamples.reduce((sum, val, idx) => sum + (val * kWeights[idx]), 0) / totalW
        : kSamples.reduce((a, b) => a + b, 0) / N;

    const minBound = 24;
    const maxBound = isIsolation ? 36 : 46;
    const clampedK = Math.max(minBound, Math.min(maxBound, avgK));

    // Bayesian Shrinkage Model:
    // Population prior variance: sigma_prior^2 = 25.0 (std dev = 5.0)
    // Observational variance: empirical sample variance s^2 with a physiological noise floor of 4.0
    const priorVariance = 25.0;
    let dataVariance;
    if (N < 2) {
        dataVariance = 100.0;
    } else {
        const sumSqDiff = kSamples.reduce((acc, val) => acc + Math.pow(val - avgK, 2), 0);
        const sampleVariance = sumSqDiff / (N - 1);
        dataVariance = Math.max(4.0, sampleVariance);
    }

    // Posterior precision weighting: W = (N * priorVariance) / (N * priorVariance + dataVariance)
    const bayesianWeight = (N * priorVariance) / (N * priorVariance + dataVariance);
    // Bound confidence between 0.05 and 0.85
    const confidence = Math.min(0.85, Math.max(0.05, bayesianWeight));
    const finalK = (clampedK * confidence) + (defaultK * (1 - confidence));

    return {
        k: Math.round(finalK),
        confidence: Number(confidence.toFixed(4)),
        sampleCount: N,
        meanSampleK: Number(avgK.toFixed(1)),
        k_model_v: K_MODEL_VERSION
    };
};

/**
 * O(1) Recursive update for the personalized rep-endurance factor K.
 * Updates the persistent rolling float stored in mheStates without rescanning full history.
 */
export const updateRollingK = (currentKState = {}, firstHardSet, base1RM, exerciseName, kBase = 36) => {
    const meta = getExerciseMetadata(exerciseName);
    const isIsolation = (meta.cns || 0) <= 0.4 && (meta.axial || 0) <= 0.2;
    const minK = 24;
    const maxK = isIsolation ? 36 : 46;
    const defaultK = getExerciseDefaultK(exerciseName, kBase);
    const isCurrentModel = currentKState?.k_model_v === K_MODEL_VERSION;
    const rawPrevK = isCurrentModel ? Number(currentKState?.k_pers) : defaultK;
    const prevK = Number.isFinite(rawPrevK) && rawPrevK > 0
        ? Math.max(minK, Math.min(maxK, rawPrevK))
        : defaultK;
    const prevConfidence = isCurrentModel ? (Number(currentKState?.k_confidence) || 0) : 0;
    const prevSamples = isCurrentModel ? (Number(currentKState?.k_samples) || 0) : 0;

    if (!firstHardSet || !base1RM || base1RM <= 0) {
        return { k_pers: prevK, k_confidence: prevConfidence, k_samples: prevSamples, k_model_v: K_MODEL_VERSION };
    }

    const weight = Number(firstHardSet.weight);
    const reps = Number(firstHardSet.reps);
    const rpe = Number(firstHardSet.rpe);

    if (firstHardSet.type === 'warmup' || firstHardSet.type === 'drop' || firstHardSet.type === 'myo' || firstHardSet.type === 'partial' || firstHardSet.isAutoSuggested) {
        return { k_pers: prevK, k_confidence: prevConfidence, k_samples: prevSamples, k_model_v: K_MODEL_VERSION };
    }

    // Singles and doubles (reps < 3) are maximal strength anchors, not multi-rep endurance samples.
    if (weight <= 0 || reps < 3 || rpe < 7.0) {
        return { k_pers: prevK, k_confidence: prevConfidence, k_samples: prevSamples, k_model_v: K_MODEL_VERSION };
    }

    // Normalize against pre-set pool discount when present so fatigue from prior exercises
    // does not masquerade as a shift in intrinsic muscle-fiber distribution (k_pers).
    const preDiscount = (Number(firstHardSet.discount) > 0.5 && Number(firstHardSet.discount) <= 1.0)
        ? Number(firstHardSet.discount)
        : 1.0;
    const effectiveBase1RM = base1RM * preDiscount;

    const loadRatio = weight / effectiveBase1RM;
    if (loadRatio >= 0.93 || loadRatio <= 0.50) {
        return { k_pers: prevK, k_confidence: prevConfidence, k_samples: prevSamples, k_model_v: K_MODEL_VERSION };
    }

    const effectiveReps = reps + Math.max(0, 10 - rpe);
    if (effectiveReps < 4.5 || effectiveReps > 16.0) {
        return { k_pers: prevK, k_confidence: prevConfidence, k_samples: prevSamples, k_model_v: K_MODEL_VERSION };
    }

    const impliedK = solveImpliedKFromObservation(effectiveReps, loadRatio);

    if (impliedK < minK || impliedK > maxK) {
        return { k_pers: prevK, k_confidence: prevConfidence, k_samples: prevSamples, k_model_v: K_MODEL_VERSION };
    }

    const rpeConf = calculateRPEConfidence(rpe, reps);
    const wObs = rpeConf.totalWeight;

    // Bayesian prior shrinkage: anchor empirical observation against population defaultK
    // so single-block intensity biases cannot drag k_pers to physiological extremes.
    const shrunkImpliedK = 0.80 * impliedK + 0.20 * defaultK;

    // Intrinsic Trait Regime Lock:
    // Muscle fiber distribution & biomechanical leverage calibrate over the first ~6-8
    // multi-rep sessions, then settle into a quasi-static regime with annealed gain and
    // a plate-quantization deadband so normal ±2.5kg / ±0.5 RPE noise causes zero drift.
    const newSamples = prevSamples + 1;
    const newConfidence = Math.min(0.90, Number((prevConfidence + 0.15 * wObs).toFixed(3)));

    if (prevSamples >= 6 && Math.abs(shrunkImpliedK - prevK) <= 2.0) {
        return {
            k_pers: prevK,
            k_confidence: newConfidence,
            k_samples: newSamples,
            lastObservedK: Number(impliedK.toFixed(2)),
            k_model_v: K_MODEL_VERSION
        };
    }

    const gamma = prevSamples < 6
        ? Math.min(0.32, Math.max(0.06, (1.0 / (prevSamples + 2.5)) * wObs))
        : Math.min(0.03, Math.max(0.008, (0.25 / (prevSamples + 12.0)) * wObs));

    const updatedK = (1 - gamma) * prevK + gamma * shrunkImpliedK;
    const boundedK = Math.max(minK, Math.min(maxK, Number(updatedK.toFixed(2))));

    return {
        k_pers: boundedK,
        k_confidence: newConfidence,
        k_samples: newSamples,
        lastObservedK: Number(impliedK.toFixed(2)),
        k_model_v: K_MODEL_VERSION
    };
};

export const calculateExperienceScore = (lifts, runTimes, bodyweight) => {
    // If bodyweight is missing, assume 75kg for calculation safety
    const bw = Number(bodyweight) || 75;

    let strengthScore = 0; // 0: Untrained, 1: Beg, 2: Int, 3: Adv, 4: Elite
    let runScore = 0;

    let sScore = 0;
    let bScore = 0;
    let dScore = 0;

    // Strength Standards (Data-Driven from OpenPowerlifting)
    if (lifts) {
        const squat = Number(lifts.squat) || 0;
        const bench = Number(lifts.bench) || 0;
        const deadlift = Number(lifts.deadlift) || 0;

        // Helper to check level
        const checkLevel = (liftName, val) => {
            // Standards are based on FAMILY keys (e.g. 'squat'), not strict keys (e.g. 'safety_bar_squat')
            // Using getLiftKey here would be wrong if val comes from a strict source, but calculatesExperienceScore 
            // passes "squat", "bench", "deadlift" keys aggregated from somewhere.
            // Let's assume the naming in `lifts` object matches standard keys.
            if (val >= getStrengthStandard(bw, liftName, 'elite')) return 4;
            if (val >= getStrengthStandard(bw, liftName, 'adv')) return 3;
            if (val >= getStrengthStandard(bw, liftName, 'int')) return 2;
            if (val >= getStrengthStandard(bw, liftName, 'beg')) return 1;
            return 0;
        };

        sScore = checkLevel('squat', squat);
        bScore = checkLevel('bench', bench);
        dScore = checkLevel('deadlift', deadlift);

        const validLifts = (squat ? 1 : 0) + (bench ? 1 : 0) + (deadlift ? 1 : 0);
        if (validLifts > 0) {
            strengthScore = (sScore + bScore + dScore) / validLifts;
        }
    }

    // Run Standards (5k times)
    if (runTimes && runTimes.fiveKTime) {
        const t = Number(runTimes.fiveKTime);
        if (t > 0) {
            if (t < 16) runScore = 4; // Elite
            else if (t < 19) runScore = 3; // Adv
            else if (t < 24) runScore = 2; // Int
            else if (t < 32) runScore = 1; // Beg
        }
    }

    return {
        strengthScore,
        runScore,
        // Individual lift scores for granular analysis
        details: {
            squat: sScore || 0,
            bench: bScore || 0,
            deadlift: dScore || 0
        },
        // Max score often dictates "Training Ability" / Recovery
        totalScore: Math.max(strengthScore, runScore)
    };
};

export const deriveExperienceLevel = (lifts, runTimes, bodyweight) => {
    const { totalScore } = calculateExperienceScore(lifts, runTimes, bodyweight);

    if (totalScore >= 3.5) return 'adv'; // Elite/High Adv
    if (totalScore >= 2.5) return 'adv';
    if (totalScore >= 1.5) return 'int';
    if (totalScore >= 0.5) return 'beg';
    if (totalScore >= 0.5) return 'beg';
    return 'untrained';
};

export const calculateReadiness = (sleep, stress, soreness) => {
    // We ignore soreness now. Inputs are 1-5.
    // Sleep: 1 (Bad) -> 5 (Good)
    // Stress: 1 (Low/Good) -> 5 (High/Bad)

    // Invert Stress so 1 is Bad, 5 is Good for calculation
    const invertedStress = 6 - stress;

    // Average the two states (1.0 to 5.0)
    const state = (sleep + invertedStress) / 2;

    // Penalty Mapping
    // 1 = Big hit (+3.0 fatigue)
    // 2 = Medium hit (+1.5 fatigue)
    // 3 & 4 = Neutral (0 fatigue)
    // 5 = Slight mitigation (-0.5 fatigue)

    let penalty = 0;

    if (state <= 1.5) {
        penalty = 3.0; // Big hit
    } else if (state <= 2.5) {
        penalty = 1.5; // Medium hit
    } else if (state <= 4.5) {
        penalty = 0;   // Neutral
    } else {
        penalty = -0.5; // Slight mitigation
    }

    // Keep score as 0-1 for other UI needs if any exist, where 1 is best
    const score = (state - 1) / 4;

    return { score, penalty };
};

export const calculateCurrent1RM = (logs, initial1RM = {}) => {
    // Start with the initial/manual 1RMs
    const currentMaxes = { ...initial1RM };

    // Sort logs chronologically (oldest to newest) to track current working capacity over time
    const sortedLogs = [...(logs || [])].sort((a, b) => {
        const timeA = a.timestamp || (a.date ? new Date(a.date).getTime() : 0);
        const timeB = b.timestamp || (b.date ? new Date(b.date).getTime() : 0);
        return timeA - timeB;
    });

    const empiricalKeys = new Set();

    // Pre-group non-excluded logs by liftKey and cache personalized K per key (avoids O(N^2) filter per log)
    const logsByKey = new Map();
    for (const l of sortedLogs) {
        if (!l || l.isExcluded) continue;
        const k = getLiftKey(l.exercise);
        if (!k) continue;
        let bucket = logsByKey.get(k);
        if (!bucket) {
            bucket = [];
            logsByKey.set(k, bucket);
        }
        bucket.push(l);
    }
    const kPersCache = new Map();

    sortedLogs.forEach(log => {
        if (log.isExcluded || !log.sets || log.sets.length === 0) return;

        const key = getLiftKey(log.exercise);
        if (!key) return;
        const defaultK = 36;

        let K_pers = kPersCache.get(key);
        if (!K_pers) {
            K_pers = calculatePersonalizedK(logsByKey.get(key) || [], log.exercise, defaultK);
            kPersCache.set(key, K_pers);
        }
        let sessionBest = 0;

        log.sets.forEach(s => {
            const w = Number(s.weight);
            const r = Number(s.reps);
            const rpe = (s.rpe === '' || s.rpe === null || s.rpe === undefined || isNaN(Number(s.rpe)))
                ? 8.0
                : Math.max(5.0, Math.min(10.0, Number(s.rpe)));

            // Gate: strictly ignore warmups, auto-filled sets, and high-rep/typo sets (> 20 reps)
            if (s.type === 'warmup' || s.type === 'drop' || s.type === 'myo' || s.type === 'partial' || s.isAutoSuggested) return;
            if (r > 20) return;

            if (w > 0 && r > 0 && (rpe >= 6.5 || s.isPerfectMatch)) {
                let e1rm = calculateE1RM(w, r, rpe, K_pers.k || defaultK);

                if (s.isPerfectMatch && s.targetE1RM) {
                    if (r <= 5 && Math.abs(e1rm - s.targetE1RM) / s.targetE1RM <= 0.04) {
                        e1rm = s.targetE1RM;
                    }
                }

                if (e1rm > sessionBest) sessionBest = e1rm;
            }
        });

        if (sessionBest > 0) {
            if (!empiricalKeys.has(key)) {
                // First empirical log for this specific exercise:
                // Override any cold-start parent scalar estimate with true empirical performance
                currentMaxes[key] = Math.round(sessionBest * 100) / 100;
                empiricalKeys.add(key);
            } else if (sessionBest >= currentMaxes[key]) {
                currentMaxes[key] = Math.round(sessionBest * 100) / 100;
            } else {
                // Smoothly adapt current capacity downward via EMA (alpha = 0.20)
                const updated = 0.20 * sessionBest + 0.80 * currentMaxes[key];
                currentMaxes[key] = Math.round(updated * 100) / 100;
            }
        }
    });

    // SCALAR DERIVATION: Strictly for cold-start exercises with ZERO empirical logs
    Object.keys(SCALAR_MATRIX).forEach(key => {
        if (!currentMaxes[key] && !empiricalKeys.has(key)) {
            const config = SCALAR_MATRIX[key];
            const parentMax = currentMaxes[config.parent];
            if (parentMax) {
                currentMaxes[key] = Math.round((parentMax * config.scalar) * 10) / 10;
            }
        }
    });

    return currentMaxes;
};

export const calculateCompetitiveBestSets = (logs, initial1RM = {}) => {
    // Returns map: key -> { e1rm, weight, reps, rpe, date }
    // COMPETITIVE FORMULA (Brzycki):
    // Used for Leaderboards / Community Stats.
    // Ignored RPE to prevent "Fake RPE 10" inflation.
    // Conservative estimate for high reps.
    const bests = {};

    (logs || []).forEach(log => {
        if (log.isExcluded || !log.sets || log.sets.length === 0) return;
        const key = getLiftKey(log.exercise);

        log.sets.forEach(s => {
            if (s.type === 'warmup' || s.isAutoSuggested) return;
            const e1rm = calculateCompetitive1RM(s.weight, s.reps);
            if (e1rm > 0) {
                if (!bests[key] || e1rm > bests[key].e1rm) {
                    bests[key] = {
                        e1rm: Math.round(e1rm * 10) / 10,
                        weight: Number(s.weight),
                        reps: Number(s.reps),
                        rpe: s.rpe,
                        date: log.timestamp
                    };
                }
            }
        });
    });

    if (initial1RM && typeof initial1RM === 'object') {
        Object.entries(initial1RM).forEach(([k, val]) => {
            const v = (val && typeof val === 'object') ? Number(val.e1rm || val.weight) : Number(val);
            if (v > 0 && (!bests[k] || v > bests[k].e1rm)) {
                bests[k] = {
                    e1rm: Math.round(v * 10) / 10,
                    weight: v,
                    reps: 1,
                    rpe: 10,
                    date: Date.now()
                };
            }
        });
    }

    return bests;
};

// ADAPTIVE ASYMPTOTIC OVERLOAD
// Model: Gains = Steepness * (Gap ^ 1.5)
const POTENTIAL_MULT = {
    // Drug-free potential multipliers
    'squat': 3.0,
    'bench': 2.0,
    'deadlift': 3.5,
    'ohp': 1.2,
    // Fallbacks
    pull: 2.5,
    row: 2.5
};

export const calculateAsymptoticOverload = (current1RM, bw, liftName, steepness = 0.4) => {
    if (!current1RM || !bw) return null;

    // 1. Identify Lift Family for Potential
    const key = getLiftKey(liftName);
    const family = getLiftFamily(key); // squat, bench, deadlift, ohp
    const mult = POTENTIAL_MULT[family] || 2.5;

    // 2. Calculate Genetic Limit & Gap
    const geneticLimit = bw * mult;
    // Gap is 0.0 to 1.0 (1.0 = Untrained, 0.0 = At Limit)
    // We floor at 0.01 to prevent stagnation at limit
    const gap = Math.max(0.01, 1 - (current1RM / geneticLimit));

    // 3. Asymptotic Decay
    // Gap ^ 1.5 ensures diminishing returns.
    // 0.8 (Novice) ^ 1.5 = 0.71
    // 0.2 (Elite) ^ 1.5 = 0.09
    const effectiveGap = Math.pow(gap, 1.5);

    // 4. Calculate Gain
    // Steepness defaults to 0.4 (approx 30kg novice gain / 12 wks)
    // Can be higher for "Genetic Freaks" (Learnable parameter)
    const gain = steepness * effectiveGap;

    return gain;
};

export const calculateGeneticLimit = (liftName, bw) => {
    if (!bw) return 0;
    const key = getLiftKey(liftName);
    const config = SCALAR_MATRIX[key];

    if (config) {
        const parentFamily = config.parent;
        const mult = POTENTIAL_MULT[parentFamily] || 1.0;
        return Math.round((bw * mult * config.scalar) * 10) / 10;
    }

    const family = getLiftFamily(key);
    const mult = POTENTIAL_MULT[family] || 1.0;
    return Math.round(bw * mult * 10) / 10;
};

export const calculateAsymptoticEndurance = (currentCS, pot = 6.5, steepness = 0.01) => {
    if (!currentCS) return null;

    // Gap is 1.0 (Untrained) to 0.0 (Elite Limit)
    const gap = Math.max(0.01, 1 - (currentCS / pot));

    // Power 3.0 for extreme diminishing returns in endurance
    // 0.8 (Novice) ^ 3.0 = 0.51
    // 0.4 (Elite Marath.) ^ 3.0 = 0.064
    // 0.2 (World Class) ^ 3.0 = 0.008
    const effectiveGap = Math.pow(gap, 3.0);

    const gain = steepness * effectiveGap;

    return gain;
};

export const calculateOverloadIncrement = (current1RM, expLevel = 'int', bodyweight = 75, liftName = 'squat', recentGains = [], mheState = {}, userProfile = {}) => {
    const base = Number(current1RM);
    if (!base || base <= 0) return 0;

    const liftKey = getLiftKey(liftName);

    // 1. DUAL-PIPELINE MHE DISCOVERY (Between-Session Longitudinal Progression)
    if (liftKey) {
        try {
            // Filter logs strictly to this exercise so other exercises' timestamps don't corrupt recovery time
            const exerciseLogs = (Array.isArray(recentGains) ? recentGains : [])
                .filter(l => !l.isExcluded && getLiftKey(l.exercise) === liftKey)
                .sort((a, b) => Number(b.timestamp || 0) - Number(a.timestamp || 0));

            const sessionIndex = exerciseLogs.length;
            const lastTimestamp = exerciseLogs.length > 0
                ? Number(exerciseLogs[0].timestamp)
                : (mheState?.lastCommitTimestamp || null);

            const { predictedNext, certainty = 1.0 } = processSession(
                liftKey,
                base,
                sessionIndex,
                mheState || {},
                {
                    sex: 'M',
                    age: 25,
                    bodyweight: Number(bodyweight) || 75,
                    ...userProfile,
                    startingStrength: mheState?.startingStrength || userProfile?.startingStrength || base
                },
                { isCommit: false, lastTimestamp }
            );

            const rawIncrement = predictedNext - base;

            // Realistic bounds: +5% max gain ceiling, -5% max drop floor
            const maxGain = base * 0.05;
            const maxDrop = -base * 0.05;

            // Residual certainty discounting towards conservative micro-progression (1.0% of 1RM or 0.5kg)
            const conservativeGain = Math.max(0.5, base * 0.01);
            let gatedIncrement = rawIncrement;

            if (rawIncrement > 0) {
                gatedIncrement = (certainty * rawIncrement) + ((1 - certainty) * conservativeGain);
            } else if (rawIncrement < 0) {
                const conservativeDrop = -Math.max(0.5, base * 0.005);
                gatedIncrement = (certainty * rawIncrement) + ((1 - certainty) * conservativeDrop);
            }

            let finalOverload;
            if (gatedIncrement < 0) {
                finalOverload = Math.max(maxDrop, gatedIncrement);
            } else {
                const minGain = Math.max(0.5, base * 0.0025);
                finalOverload = Math.min(maxGain, Math.max(minGain, gatedIncrement));
            }

            return Math.round(finalOverload * 10) / 10;
        } catch (e) {
            console.error("[MHE ERROR] Falling back to linear:", e);
        }
    }

    // 2. LINEAR PROGRESSION (Backward Compatible Fallback)
    let pct = 0.0125;
    if (expLevel === 'beg' || expLevel === 'untrained') pct = 0.025;
    else if (expLevel === 'adv') pct = 0.005;
    else if (expLevel === 'elite') pct = 0.0025;

    return Math.round(Math.max(0.5, base * pct) * 10) / 10;
};

/**
 * Calculate Relative Effort for Endurance
 */
export function calculateRelativeEffort(durationMinutes, rpe, isStationary = false, incline = 0, effortFactor = 1.0) {
    if (!durationMinutes || durationMinutes <= 0) return 0;

    let intensityFactor = 1.0;
    const rpeVal = parseFloat(rpe || 5);

    if (rpeVal >= 9) intensityFactor = 3.0;      // VO2 Max / Anaerobic
    else if (rpeVal >= 7) intensityFactor = 2.0; // Threshold / Tempo
    else if (rpeVal >= 4) intensityFactor = 1.0; // Steady State / Zone 2
    else intensityFactor = 0.5;                  // Recovery / Walk

    // Formula: 5 * Intensity * (Duration ^ 0.7) * EffortFactor
    let rawEffort = 5 * intensityFactor * Math.pow(durationMinutes, 0.7);

    // ENDURANCE MODIFIERS
    if (isStationary) rawEffort *= 0.8;
    if (incline > 0) rawEffort *= (1 + (incline * 0.05));

    rawEffort *= effortFactor;
    return Math.round(rawEffort);
}

/**
 * High-level helper for endurance calculation
 */
export function calculateEnduranceEffort(type, distance, duration, isStationary = false, incline = 0) {
    let dur = duration;
    if (!dur && distance) {
        if (type === 'run') dur = distance * 6;
        else if (type === 'cycle') dur = distance * 3;
        else if (type === 'swim') dur = distance * 20;
        else dur = distance * 10;
    }
    const rpe = 5;
    const meta = getExerciseMetadata(type);
    return calculateRelativeEffort(dur, rpe, isStationary, incline, meta.effortFactor);
}
