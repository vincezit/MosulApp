import { adaptProgramToInternal, resolveNumeric1RM } from './programLoader.js';
import { getLiftKey, calculateE1RM } from './helpers.js';

const ENDURANCE_TYPES = new Set(['run', 'cycle', 'swim', 'row', 'hike', 'endurance', 'cardio']);
const NON_TRAINING_TYPES = new Set(['rest', 'skip', 'jury', 'community', 'xp', 'achievement', 'bonus', 'system']);

const CORE_EXERCISE_NAMES = [
    'Squat', 'Squat (Low Bar)', 'Front Squat', 'Hack Squat', 'Leg Press', 'Bulgarian Split Squat', 'Leg Extension',
    'Deadlift', 'Romanian Deadlift', 'Leg Curl', 'Hip Thrust',
    'Bench Press', 'Incline Bench Press', 'Dumbbell Bench Press', 'Overhead Press', 'Dips', 'Lateral Raise', 'Tricep Pushdown',
    'Pull-Up', 'Lat Pulldown', 'Barbell Row', 'Cable Row', 'Face Pull', 'Bicep Curl', 'Preacher Curl',
    'Leg Raises', 'Crunches', 'Calf Raise'
];

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

const round1 = (n) => Math.round(n * 10) / 10;
const round2 = (n) => Math.round(n * 100) / 100;

export const estimateTokens = (text) => {
    if (!text || typeof text !== 'string') return 0;
    return Math.ceil(text.length / 4);
};

export const compactText = (text) => {
    if (!text || typeof text !== 'string') return '';
    return text
        .replace(/\r\n/g, '\n')
        .split('\n')
        .map(line => line.replace(/[ \t]+/g, ' ').trim())
        .filter((line, idx, arr) => line !== '' || (idx > 0 && arr[idx - 1] !== ''))
        .join('\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
};

const formatMMDD = (ts) => {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return '??-??';
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${mm}-${dd}`;
};

const formatDateKey = (ts) => {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return 'unknown';
    const y = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${y}-${mm}-${dd}`;
};

const formatPace = (paceMinPerKm) => {
    const p = Number(paceMinPerKm);
    if (!Number.isFinite(p) || p <= 0) return '';
    const mins = Math.floor(p);
    const secs = Math.round((p - mins) * 60);
    if (secs === 60) return `${mins + 1}:00/km`;
    return `${mins}:${String(secs).padStart(2, '0')}/km`;
};

const formatMinutesMMSS = (val) => {
    if (val === null || val === undefined || val === '') return '';
    if (typeof val === 'string' && val.includes(':')) return val.trim();
    const num = Number(val);
    if (!Number.isFinite(num) || num <= 0) return '';
    const mins = Math.floor(num);
    const secs = Math.round((num - mins) * 60);
    if (secs === 60) return `${mins + 1}:00`;
    return `${mins}:${String(secs).padStart(2, '0')}`;
};

const isWarmupSet = (s) => {
    const t = String(s?.setType || s?.type || 'working').toLowerCase();
    return t === 'warmup' || t === 'warm-up' || t === 'warm_up' || Boolean(s?.isWarmup);
};

const isEnduranceLog = (log) => {
    if (!log) return false;
    const t = String(log.type || log.sportType || '').toLowerCase();
    if (ENDURANCE_TYPES.has(t)) return true;
    return Number(log.distance) > 0 && (!Array.isArray(log.sets) || log.sets.every(s => Number(s?.distance) > 0 || Number(s?.duration) > 0));
};

export const deduplicateLogs = (logs = [], historicalLogs = []) => {
    const seen = new Set();
    const out = [];
    const combined = [...(Array.isArray(logs) ? logs : []), ...(Array.isArray(historicalLogs) ? historicalLogs : [])];

    for (const log of combined) {
        if (!log || typeof log !== 'object') continue;
        const key = log.id != null
            ? `id:${log.id}`
            : `ts:${log.timestamp || 0}|ex:${String(log.exercise || '').trim().toLowerCase()}|t:${log.type || 'lift'}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(log);
    }

    return out.sort((a, b) => (Number(a.timestamp) || 0) - (Number(b.timestamp) || 0));
};

export const extractRecentExerciseNames = (logs = [], historicalLogs = [], program = {}) => {
    const counts = new Map();
    const allLogs = deduplicateLogs(logs, historicalLogs);
    for (const log of allLogs) {
        if (!log?.exercise) continue;
        const t = String(log.type || '').toLowerCase();
        if (NON_TRAINING_TYPES.has(t)) continue;
        const hasSets = Array.isArray(log.sets) && log.sets.length > 0;
        if (!hasSets && !isEnduranceLog(log)) continue;
        const name = String(log.exercise).trim();
        if (!name || /community jury|jury review|xp reward/i.test(name)) continue;
        counts.set(name, (counts.get(name) || 0) + 1);
    }
    if (program && typeof program === 'object') {
        for (const day of Object.values(program)) {
            const exList = day?.exercises || day?.lifts || [];
            for (const ex of exList) {
                const name = typeof ex === 'string' ? ex.trim() : String(ex?.name || '').trim();
                if (!name) continue;
                counts.set(name, (counts.get(name) || 0) + 0.5);
            }
        }
    }
    return [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .map(([name]) => name);
};

const formatCompactProgram = (program) => {
    if (!program || typeof program !== 'object') return '';
    const dayKeys = Object.keys(program)
        .map(k => Number(k))
        .filter(n => Number.isFinite(n) && n > 0)
        .sort((a, b) => a - b);

    if (dayKeys.length === 0) return '';

    const lines = [];
    // Cap at 14 days so multi-week programs don't blow up token budget
    const cappedKeys = dayKeys.slice(0, 14);
    for (const dayNum of cappedKeys) {
        const day = program[dayNum];
        if (!day) continue;
        const exList = Array.isArray(day.exercises) ? day.exercises : (Array.isArray(day.lifts) ? day.lifts : []);
        if (exList.length === 0) {
            lines.push(`d${dayNum}:rest`);
            continue;
        }
        const exStrs = exList.map(ex => {
            if (!ex) return '';
            if (typeof ex === 'string') return ex.trim();
            const name = String(ex.name || '').trim();
            if (!name) return '';
            const sets = ex.sets || (Array.isArray(ex.setScheme) ? ex.setScheme.length : '');
            const reps = ex.reps != null && ex.reps !== '' ? String(ex.reps).replace(/\s+/g, '') : (ex.defaultReps || '');
            const rpe = ex.rpe != null && ex.rpe !== '' ? String(ex.rpe).replace(/\s+/g, '') : (ex.targetRpe || '');
            let spec = '';
            if (sets && reps) spec = `${sets}x${reps}`;
            else if (reps) spec = `${reps}`;
            else if (sets) spec = `${sets}s`;
            if (rpe) spec += `@${rpe}`;
            return spec ? `${name} ${spec}` : name;
        }).filter(Boolean);

        const dayLabel = day.name ? String(day.name).trim() : '';
        const header = dayLabel && dayLabel.toLowerCase() !== `day ${dayNum}` ? `d${dayNum}(${dayLabel})` : `d${dayNum}`;
        lines.push(`${header}: ${exStrs.join('; ')}`);
    }

    if (dayKeys.length > 14) {
        lines.push(`(+${dayKeys.length - 14} more scheduled days)`);
    }
    return lines.join('\n');
};

const formatFatigueSnapshot = (fatiguePools, systemicFatigue, dailyReadiness) => {
    const parts = [];

    if (fatiguePools && typeof fatiguePools === 'object') {
        const cns = Number(fatiguePools.cnsChronic ?? fatiguePools.cns ?? 0);
        const axial = Number(fatiguePools.axial ?? 0);
        if (cns > 0.01 || axial > 0.01) {
            parts.push(`cns=${round2(cns)} axial=${round2(axial)}`);
        }
        const muscles = fatiguePools.muscles || fatiguePools.peripheral;
        if (muscles && typeof muscles === 'object') {
            const topMuscles = Object.entries(muscles)
                .map(([m, val]) => {
                    const score = typeof val === 'number'
                        ? val
                        : Number(val?.structural ?? val?.metabolic ?? val?.fatigue ?? 0);
                    return [m, score];
                })
                .filter(([, score]) => Number.isFinite(score) && score > 0.05)
                .sort((a, b) => b[1] - a[1])
                .slice(0, 5)
                .map(([m, s]) => `${m}:${round2(s)}`);
            if (topMuscles.length > 0) {
                parts.push(`muscles[${topMuscles.join(',')}]`);
            }
        }
    } else if (systemicFatigue && typeof systemicFatigue === 'object') {
        const cns = Number(systemicFatigue.cns || 0);
        const axial = Number(systemicFatigue.axial || 0);
        if (cns > 0.01 || axial > 0.01) {
            parts.push(`cns=${round2(cns)} axial=${round2(axial)}`);
        }
    }

    if (dailyReadiness && typeof dailyReadiness === 'object') {
        const rParts = [];
        if (dailyReadiness.sleep != null) rParts.push(`sleep=${dailyReadiness.sleep}`);
        if (dailyReadiness.stress != null) rParts.push(`stress=${dailyReadiness.stress}`);
        if (dailyReadiness.soreness != null) rParts.push(`sore=${dailyReadiness.soreness}`);
        if (dailyReadiness.score != null) rParts.push(`score=${round1(Number(dailyReadiness.score))}`);
        if (rParts.length > 0) parts.push(`readiness(${rParts.join(',')})`);
    }

    return parts.join(' | ');
};

/**
 * Builds a privacy-safe, token-optimized overview of the trainee's profile,
 * active program, and recent training history.
 */
export const buildTrainingOverview = ({
    logs = [],
    historicalLogs = [],
    program = {},
    user1RM = {},
    mheStates = {},
    userRunProfile = {},
    userBodyweight = null,
    userAge = null,
    userSex = null,
    expLevel = null,
    goalDist = null,
    peakDate = null,
    peakType = null,
    preferredRestSec = null,
    fatiguePools = null,
    systemicFatigue = null,
    dailyReadiness = null,
    windowDays = 28,
    includeProgram = true,
    includeFatigue = true,
    includeDemographics = false,
    now = Date.now()
} = {}) => {
    const safeWindow = Math.max(1, Math.min(365, Number(windowDays) || 28));
    const cutoffTs = now - safeWindow * 86400 * 1000;
    const allLogs = deduplicateLogs(logs, historicalLogs);
    const windowLogs = allLogs.filter(l => {
        const ts = Number(l.timestamp);
        return Number.isFinite(ts) && ts >= cutoffTs && ts <= now + 86400 * 1000;
    });

    const sections = [];

    // 1. Profile
    const profileParts = [];
    if (includeDemographics === true && userSex) profileParts.push(`sex=${String(userSex).toLowerCase()}`);
    if (includeDemographics === true && Number(userAge) > 0) profileParts.push(`age=${Math.round(Number(userAge))}`);
    if (includeDemographics === true && Number(userBodyweight) > 0) profileParts.push(`bw=${round1(Number(userBodyweight))}kg`);
    if (expLevel) profileParts.push(`exp=${String(expLevel).toLowerCase()}`);
    if (Number(preferredRestSec) > 0) profileParts.push(`rest_cap=${Math.round(Number(preferredRestSec))}s`);
    if (Number(goalDist) > 0) profileParts.push(`goal_run=${round1(Number(goalDist))}km`);
    if (peakDate) profileParts.push(`peak=${peakDate}${peakType ? `(${peakType})` : ''}`);

    const sq = resolveNumeric1RM(user1RM?.squat);
    const bn = resolveNumeric1RM(user1RM?.bench);
    const dl = resolveNumeric1RM(user1RM?.deadlift);
    const base1rms = [sq ? `sq=${sq}` : '', bn ? `bp=${bn}` : '', dl ? `dl=${dl}` : ''].filter(Boolean);
    if (base1rms.length > 0) profileParts.push(`1rm_kg[${base1rms.join(',')}]`);

    const fiveK = formatMinutesMMSS(userRunProfile?.fiveKTime);
    const wkVol = Number(userRunProfile?.weeklyVol);
    const runParts = [fiveK ? `5k=${fiveK}` : '', wkVol > 0 ? `wk=${round1(wkVol)}km` : ''].filter(Boolean);
    if (runParts.length > 0) profileParts.push(`run_base[${runParts.join(',')}]`);

    if (profileParts.length > 0) {
        sections.push(`PROFILE: ${profileParts.join(' | ')}`);
    }

    // 2. Current Program
    if (includeProgram) {
        const progText = formatCompactProgram(program);
        if (progText) {
            sections.push(`ACTIVE_PROGRAM:\n${progText}`);
        }
    }

    // 3. Window Summary
    const strengthDaySet = new Set();
    const cardioDaySet = new Set();
    let restCount = 0;
    let skipCount = 0;

    const exerciseStats = new Map();
    const enduranceSummary = {
        sessions: 0,
        totalKm: 0,
        totalMin: 0,
        longestKm: 0,
        rpeSum: 0,
        rpeCount: 0
    };

    const sessionsByDate = new Map();

    for (const log of windowLogs) {
        const rawType = String(log.type || '').toLowerCase();
        if (rawType === 'rest') {
            restCount += 1;
            continue;
        }
        if (rawType === 'skip') {
            skipCount += 1;
            continue;
        }

        const dateKey = formatDateKey(log.timestamp);
        if (!sessionsByDate.has(dateKey)) {
            sessionsByDate.set(dateKey, { ts: Number(log.timestamp) || 0, items: [] });
        }
        const dayBucket = sessionsByDate.get(dateKey);

        if (isEnduranceLog(log)) {
            cardioDaySet.add(dateKey);
            const dist = Number(log.distance) || 0;
            const durMin = Number(log.duration) || (Number(log.durationSeconds) ? Number(log.durationSeconds) / 60 : 0);
            const pace = Number(log.pace || log.avgPace) || (dist > 0 && durMin > 0 ? durMin / dist : 0);
            const rpe = Number(log.rpe);

            enduranceSummary.sessions += 1;
            enduranceSummary.totalKm += dist;
            enduranceSummary.totalMin += durMin;
            if (dist > enduranceSummary.longestKm) enduranceSummary.longestKm = dist;
            if (Number.isFinite(rpe) && rpe > 0) {
                enduranceSummary.rpeSum += rpe;
                enduranceSummary.rpeCount += 1;
            }

            const label = String(log.exercise || log.sportType || 'cardio').trim();
            const cParts = [label];
            if (dist > 0) cParts.push(`${round1(dist)}km`);
            if (durMin > 0) cParts.push(`${Math.round(durMin)}m`);
            if (pace > 0) cParts.push(formatPace(pace));
            if (Number.isFinite(rpe) && rpe > 0) cParts.push(`@${round1(rpe)}`);
            dayBucket.items.push(cParts.join(' '));
            continue;
        }

        // Strength log
        const exName = String(log.exercise || '').trim();
        if (!exName) continue;
        const sets = Array.isArray(log.sets) ? log.sets.filter(s => s && !isWarmupSet(s)) : [];
        if (sets.length === 0) continue;

        strengthDaySet.add(dateKey);

        if (!exerciseStats.has(exName)) {
            exerciseStats.set(exName, {
                name: exName,
                sessions: new Set(),
                totalSets: 0,
                rpeSum: 0,
                rpeCount: 0,
                bestWeight: 0,
                bestReps: 0,
                bestRpe: 0,
                bestE1rm: 0,
                firstSessionE1rm: null,
                lastSessionE1rm: null
            });
        }
        const stat = exerciseStats.get(exName);
        stat.sessions.add(dateKey);

        let sessionMaxE1rm = 0;
        const compactSets = [];

        for (const s of sets) {
            const w = Number(s.weight) || 0;
            const r = Number(s.reps) || 0;
            const rpe = Number(s.rpe);
            if (w <= 0 && r <= 0) continue;

            stat.totalSets += 1;
            if (Number.isFinite(rpe) && rpe > 0) {
                stat.rpeSum += rpe;
                stat.rpeCount += 1;
            }

            const e1 = (w > 0 && r > 0)
                ? calculateE1RM(w, r, Number.isFinite(rpe) && rpe > 0 ? rpe : 8.5)
                : 0;
            if (e1 > sessionMaxE1rm) sessionMaxE1rm = e1;
            if (e1 > stat.bestE1rm || (e1 === stat.bestE1rm && w > stat.bestWeight)) {
                stat.bestE1rm = e1;
                stat.bestWeight = w;
                stat.bestReps = r;
                stat.bestRpe = Number.isFinite(rpe) && rpe > 0 ? rpe : 0;
            }

            const wStr = w > 0 ? `${round1(w)}` : 'bw';
            const rpeStr = Number.isFinite(rpe) && rpe > 0 ? `@${round1(rpe)}` : '';
            compactSets.push(`${wStr}x${r}${rpeStr}`);
        }

        if (sessionMaxE1rm > 0) {
            if (stat.firstSessionE1rm === null) stat.firstSessionE1rm = sessionMaxE1rm;
            stat.lastSessionE1rm = sessionMaxE1rm;
        }

        if (compactSets.length > 0) {
            dayBucket.items.push(`${exName} ${compactSets.join(',')}`);
        }
    }

    const activeTrainingDays = new Set([...strengthDaySet, ...cardioDaySet]).size;
    const weeksSpan = safeWindow / 7;
    const freqPerWeek = round1(activeTrainingDays / weeksSpan);

    if (activeTrainingDays === 0 && restCount === 0 && skipCount === 0) {
        sections.push(`WINDOW(${safeWindow}d): no logged sessions yet`);
    } else {
        sections.push(
            `WINDOW(${safeWindow}d): days=${activeTrainingDays} (${freqPerWeek}/wk) str=${strengthDaySet.size} cardio=${cardioDaySet.size} rest=${restCount} skip=${skipCount}`
        );
    }

    // 4. Per-exercise strength digest (top 16 by working sets)
    if (exerciseStats.size > 0) {
        const sorted = [...exerciseStats.values()]
            .sort((a, b) => b.totalSets - a.totalSets)
            .slice(0, 16);

        const exLines = sorted.map(st => {
            const liftKey = getLiftKey(st.name);
            const mheE1rm = resolveNumeric1RM(mheStates?.[liftKey] ?? mheStates?.[st.name]);
            const displayE1rm = mheE1rm > 0 ? round1(mheE1rm) : (st.bestE1rm > 0 ? round1(st.bestE1rm) : 0);
            const delta = (st.firstSessionE1rm && st.lastSessionE1rm && st.sessions.size >= 2)
                ? round1(st.lastSessionE1rm - st.firstSessionE1rm)
                : null;
            const deltaStr = delta !== null ? `(${delta >= 0 ? '+' : ''}${delta})` : '';
            const avgRpe = st.rpeCount > 0 ? round1(st.rpeSum / st.rpeCount) : null;
            const topStr = st.bestWeight > 0
                ? `${round1(st.bestWeight)}x${st.bestReps}${st.bestRpe ? `@${round1(st.bestRpe)}` : ''}`
                : `bwx${st.bestReps}`;

            const parts = [
                `${st.name}: ${st.sessions.size}d/${st.totalSets}s`,
                `top=${topStr}`
            ];
            if (avgRpe !== null) parts.push(`rpe=${avgRpe}`);
            if (displayE1rm > 0) parts.push(`e1rm=${displayE1rm}${deltaStr}`);
            return parts.join(' ');
        });

        sections.push(`STRENGTH_DIGEST:\n${exLines.join('\n')}`);
    }

    // 5. Cardio digest
    if (enduranceSummary.sessions > 0) {
        const avgPace = enduranceSummary.totalKm > 0 && enduranceSummary.totalMin > 0
            ? formatPace(enduranceSummary.totalMin / enduranceSummary.totalKm)
            : '';
        const avgRpe = enduranceSummary.rpeCount > 0
            ? round1(enduranceSummary.rpeSum / enduranceSummary.rpeCount)
            : null;
        const cParts = [
            `sessions=${enduranceSummary.sessions}`,
            `vol=${round1(enduranceSummary.totalKm)}km`,
            enduranceSummary.longestKm > 0 ? `long=${round1(enduranceSummary.longestKm)}km` : '',
            avgPace ? `avg=${avgPace}` : '',
            avgRpe !== null ? `rpe=${avgRpe}` : ''
        ].filter(Boolean);
        sections.push(`CARDIO_DIGEST: ${cParts.join(' | ')}`);
    }

    // 6. Fatigue & Readiness
    if (includeFatigue) {
        const fatigueText = formatFatigueSnapshot(fatiguePools, systemicFatigue, dailyReadiness);
        if (fatigueText) {
            sections.push(`FATIGUE_NOW: ${fatigueText}`);
        }
    }

    // 7. Compact chronological log of up to 10 most recent training days
    const recentDates = [...sessionsByDate.entries()]
        .filter(([, bucket]) => bucket.items.length > 0)
        .sort((a, b) => a[1].ts - b[1].ts)
        .slice(-10);

    if (recentDates.length > 0) {
        const logLines = recentDates.map(([, bucket]) => `${formatMMDD(bucket.ts)}: ${bucket.items.join('; ')}`);
        sections.push(`RECENT_SESSIONS:\n${logLines.join('\n')}`);
    }

    return compactText(sections.join('\n\n'));
};

/**
 * Step 1: System prompt + token-optimized training overview.
 * Does NOT include JSON schema so initial chat context stays lean.
 */
export const buildCoachSystemPrompt = (overviewText) => {
    const prompt = [
        'role: act as an experienced, direct, evidence-based personal trainer & strength/hybrid coach. audit my training data, assess my status, and design an optimal plan. be candid—push back if volume, fatigue, or goals clash.',
        '',
        'exercise_selection: avoid generic/least-variance templates. anchor choices in my logged exercises & movement patterns; do not default to cookie-cutter PPL/UL or force barbell SBD if my logs/goals fit machines, dumbbells, calisthenics, or hybrid work better. if unsatisfied with my current exercise selection, ask what equipment I have. justify key picks by stimulus-to-fatigue ratio, axial/cns load, weak points, and cardio compatibility, offering alternatives where useful.',
        '',
        'workflow (strict):',
        '- reply 1: do NOT output a full program or JSON. give a concise audit of my data below (progression/stalls, volume balance, rpe/fatigue trends, cardio interference if any), then ask scannable intake questions covering: goals & timeline, recovery (sleep hrs/quality, nutrition/caloric balance/protein, life stress), schedule/session cap, injuries/aches, lift preferences & available equipment.',
        '- reply 2: using my intake answers, present a complete proposed training program (make & disclose reasonable assumptions for minor gaps—do not stall with extra question rounds). end by offering tweaks AND explicitly asking: "want to import this into StrengthOpti? if so, paste the Step 2 JSON formatting prompt."',
        '- reply 3+ (if tweaks requested): present the revised program and repeat that mandatory export offer.',
        '- json_rule: NEVER output JSON before receiving the Step 2 formatting prompt. once received, serialize the agreed program strictly per its schema.',
        '',
        '[TRAINING_DATA]',
        overviewText || 'no training data available yet.'
    ].join('\n');

    return compactText(prompt);
};

/**
 * Step 2: Compact follow-up prompt containing the exact adaptProgramToInternal JSON schema
 * plus the user's known exercise names for clean 1RM/fatigue key matching.
 */
export const buildProgramJsonPrompt = ({ recentExercises = [], maxExerciseHints = 30 } = {}) => {
    const mergedNames = [];
    const seenLower = new Set();
    for (const name of [...recentExercises, ...CORE_EXERCISE_NAMES]) {
        const clean = String(name || '').trim();
        if (!clean) continue;
        const low = clean.toLowerCase();
        if (seenLower.has(low)) continue;
        seenLower.add(low);
        mergedNames.push(clean);
        if (mergedNames.length >= maxExerciseHints) break;
    }

    const prompt = [
        'yes, export our finalized plan as importable StrengthOpti JSON.',
        'rules: output ONLY raw valid JSON (no prose). do NOT use a setScheme array; use sets(int), reps(string), rpe(string), and optional rest_sec(int seconds, 10-900, for timer-based fatigue). for reps use integers—not hyphen ranges like "8-12" (put progression ranges in note); for varying sets use comma-separated strings matching sets count (e.g. "sets":4,"reps":"1,3,3,3","rpe":"8,8.5,8.5,8.5"). include rest days with "exercises":[].',
        'valid type: "strength"|"run"|"cardio". valid group: "lower_squat"|"lower_hinge"|"upper_push"|"upper_pull"|"upper_isolation"|"lower_isolation"|"core"|"cardio"|"systemic".',
        `prefer these exact exercise names when matching (so 1RM/fatigue tracking links cleanly): ${mergedNames.join(', ')}`,
        'schema:',
        '{"id":"slug_id","metadata":{"title":"Plan Title","author":"AI Coach","level":"Intermediate","goal":"Strength|Hypertrophy|Endurance|Hybrid","description":"1-line summary","tags":["tag"]},"configuration":{"duration_weeks":1,"frequency":4},"weeks":[{"name":"Week 1","days":[{"day_number":1,"name":"Day Name","exercises":[{"name":"Squat","sets":4,"reps":"1,3,3,3","rpe":"8,8.5,8.5,8.5","rest_sec":180,"group":"lower_squat","type":"strength","note":"optional"}]}]}]}'
    ].join('\n');

    return compactText(prompt);
};

export const MAX_COACH_INPUT = 256 * 1024;

function isWithinDepth(value, depth = 0) {
    if (!value || typeof value !== 'object') return true;
    return depth < 12 && Object.values(value).every(item => isWithinDepth(item, depth + 1));
}

function validExerciseFields(ex) {
    if (typeof ex.name !== 'string' || !ex.name.trim() || ex.name.length > 120) return false;
    if (ex.sets !== undefined && (!Number.isInteger(ex.sets) || ex.sets < 1 || ex.sets > 50)) return false;
    if (ex.setScheme !== undefined) return false;
    for (const field of ['reps', 'rpe']) {
        const value = ex[field];
        if (value === undefined) continue;
        if (typeof value !== 'string' && !Number.isFinite(value)) return false;
        if (String(value).length > 1250) return false;
        const list = String(value).split(',');
        if (list.length !== 1 && list.length !== (ex.sets ?? 1)) return false;
        if (list.some(item => !item.trim() || item.length > 24)) return false;
    }
    for (const field of ['group', 'type', 'note']) {
        if (ex[field] !== undefined && (typeof ex[field] !== 'string' || ex[field].length > 1000)) return false;
    }
    for (const field of ['weight', 'rest_sec', 'restSec', 'targetRest']) {
        if (ex[field] !== undefined && !Number.isFinite(ex[field])) return false;
    }
    return true;
}

const stripDangerousKeys = (obj) => {
    if (Array.isArray(obj)) return obj.map(stripDangerousKeys);
    if (!obj || typeof obj !== 'object') return obj;
    const clean = {};
    for (const [k, v] of Object.entries(obj)) {
        if (DANGEROUS_KEYS.has(k)) continue;
        clean[k] = stripDangerousKeys(v);
    }
    return clean;
};

/**
 * Extracts raw JSON from a chatbot reply (handles ```json fences or surrounding text).
 */
export const extractJsonFromText = (rawText) => {
    if (!rawText || typeof rawText !== 'string') return '';
    const trimmed = rawText.trim();

    // Try fenced block first
    const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenceMatch && fenceMatch[1]) {
        return fenceMatch[1].trim();
    }

    // Fallback: slice from first '{' to last '}'
    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace !== -1 && lastBrace > firstBrace) {
        return trimmed.slice(firstBrace, lastBrace + 1).trim();
    }
    return trimmed;
};

/**
 * Validates a chatbot-generated StrengthOpti Program JSON and adapts it via adaptProgramToInternal.
 */
export const validateAndParseProgramJson = (rawText, user1RM = null) => {
    const errors = [];
    const warnings = [];

    if (typeof rawText === 'string' &&
        (rawText.length > MAX_COACH_INPUT || new TextEncoder().encode(rawText).length > MAX_COACH_INPUT)) {
        return { valid: false, errors: ['The pasted plan exceeds 256 KiB. Shorten it and try again.'] };
    }
    if (!rawText || typeof rawText !== 'string' || !rawText.trim()) {
        return { valid: false, errors: ['Input is empty. Paste the JSON returned by your chatbot.'] };
    }

    const extracted = extractJsonFromText(rawText);
    let parsed;
    try {
        parsed = JSON.parse(extracted);
    } catch (err) {
        return { valid: false, errors: [`Invalid JSON syntax: ${err.message}`] };
    }

    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        return { valid: false, errors: ['Root JSON value must be an object.'] };
    }

    if (!isWithinDepth(parsed)) return { valid: false, errors: ['The plan is nested too deeply.'] };
    const sanitized = stripDangerousKeys(parsed);

    if (!Array.isArray(sanitized.weeks) || sanitized.weeks.length === 0) {
        return { valid: false, errors: ['Missing or empty "weeks" array. Ensure you used the Step 2 JSON format prompt.'] };
    }

    if (sanitized.weeks.length > 52) return { valid: false, errors: ['Use at most 52 weeks.'] };
    const metadata = sanitized.metadata ?? {};
    if (typeof metadata !== 'object' || Array.isArray(metadata) ||
        [sanitized.name, metadata.title, metadata.goal, metadata.level].some(value =>
            value !== undefined && (typeof value !== 'string' || value.length > 200))) {
        return { valid: false, errors: ['Plan name, title, goal and level must be short text.'] };
    }

    let totalSets = 0;
    let totalExercises = 0;
    let trainingDays = 0;
    let restDays = 0;
    const uniqueExercises = new Set();

    sanitized.weeks.forEach((week, wIdx) => {
        if (!week || typeof week !== 'object' || !Array.isArray(week.days) || week.days.length === 0) {
            errors.push(`Week ${wIdx + 1} is missing a non-empty "days" array.`);
            return;
        }
        if (week.days.length > 7 || (week.name !== undefined && typeof week.name !== 'string')) {
            errors.push(`Week ${wIdx + 1} needs a text name and at most seven days.`);
            return;
        }
        const usedDays = new Set();
        week.days.forEach((day, dIdx) => {
            if (!day || typeof day !== 'object') {
                errors.push(`Week ${wIdx + 1}, Day ${dIdx + 1} is not a valid object.`);
                return;
            }
            const number = day.day_number === undefined ? dIdx + 1 : day.day_number;
            if (!Number.isInteger(number) || number < 1 || number > 7 || usedDays.has(number) ||
                (day.name !== undefined && typeof day.name !== 'string')) {
                errors.push(`Week ${wIdx + 1} needs unique day numbers from 1 to 7 and text day names.`);
                return;
            }
            usedDays.add(number);
            if (!Array.isArray(day.exercises) || day.exercises.length > 32) {
                errors.push(`Week ${wIdx + 1}, Day ${dIdx + 1} needs an "exercises" array with at most 32 entries.`);
                return;
            }
            if (day.exercises.length === 0) {
                restDays += 1;
                return;
            }
            trainingDays += 1;
            day.exercises.forEach((ex, eIdx) => {
                if (typeof ex === 'string') {
                    if (!ex.trim() || ex.length > 120) {
                        errors.push(`Week ${wIdx + 1}, Day ${dIdx + 1}, Exercise ${eIdx + 1} has an empty name.`);
                    } else {
                        totalSets += 3;
                        totalExercises += 1;
                        uniqueExercises.add(ex.trim());
                    }
                    return;
                }
                if (!ex || typeof ex !== 'object' || !validExerciseFields(ex)) {
                    errors.push(`Week ${wIdx + 1}, Day ${dIdx + 1}, Exercise ${eIdx + 1} has invalid fields or set counts.`);
                    return;
                }
                totalSets += ex.sets ?? 1;
                totalExercises += 1;
                uniqueExercises.add(String(ex.name).trim());
            });
        });
    });

    if (totalExercises > 1000 || totalSets > 10000) {
        errors.push('Use at most 1,000 exercises and 10,000 sets across the plan.');
    }
    if (totalExercises === 0 && errors.length === 0) {
        errors.push('Program contains no exercises across any day.');
    }

    if (errors.length > 0) {
        return { valid: false, errors };
    }

    const internalProgram = adaptProgramToInternal(sanitized, 0, user1RM);
    const totalDays = Object.keys(internalProgram).length;
    if (totalDays === 0) {
        return { valid: false, errors: ['Failed to convert program into internal day schedule.'] };
    }

    const title = String(sanitized?.metadata?.title || sanitized?.name || 'AI Coach Program').trim();
    const goal = String(sanitized?.metadata?.goal || 'Custom').trim();
    const level = String(sanitized?.metadata?.level || 'All').trim();

    return {
        valid: true,
        programJson: sanitized,
        internalProgram,
        warnings,
        summary: {
            title,
            goal,
            level,
            weeksCount: sanitized.weeks.length,
            totalDays,
            trainingDays,
            restDays: Math.max(restDays, totalDays - trainingDays),
            totalExercises,
            uniqueExercises: [...uniqueExercises]
        }
    };
};

