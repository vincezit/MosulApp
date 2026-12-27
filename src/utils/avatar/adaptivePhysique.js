// Avatar-only art calibration. Never feed these coefficients into exercise programming.
import { MUSCLES, muscleShares } from './muscleScores.js';

const patterns = [
    [/\b(close grip bench|bench press close grip|floor press)\b/, {triceps:1, chest:.55, front_delt:.25}],
    [/\b(shoulder press|overhead press|military press|ohp|seated press|arnold press|push press)\b/, {front_delt:1, side_delt:.4, triceps:.5, traps:.2}],
    [/\b(bench press|incline bench|decline bench|bench|chest press|dumbbell press|push ups?|pushups?)\b/, {chest:1, triceps:.4, front_delt:.35}],
    [/\bdips?\b/, {chest:.8, triceps:.8, front_delt:.3}],
    [/\b(pec deck|chest fly|cable crossover)\b/, {chest:1, front_delt:.12}],
    [/\b(lateral raise|lateral raises)\b/, {side_delt:1, traps:.15}],
    [/\b(rear delt fly|face pull|reverse fly)\b/, {rear_delt:1, rhomboids:.5, traps:.35}],
    [/\b(straight arm pulldown|pullover)\b/, {lats:1}],
    [/\b(upright row)\b/, {side_delt:.8, traps:.7, biceps:.25}],
    [/\brows?\b/, {lats:.8, rhomboids:.7, biceps:.4, rear_delt:.4, forearms:.25, traps:.3}],
    [/\b(pull ups?|pullups?|chin ups?|chinups?|pull ?downs?)\b/, {lats:1, biceps:.5, forearms:.3, rhomboids:.25}],
    [/\b(biceps? curls?|preacher curls?|hammer curls?|dumbbell curls?|barbell curls?)\b/, {biceps:1, forearms:.25}],
    [/\b(squats?|leg press|lunges?|step ups?)\b/, {quads:1, glutes:.6, adductors:.35, core:.25, erectors:.2}],
    [/\b(trap bar deadlift)\b/, {quads:.8, glutes:.65, hamstrings:.45, erectors:.3, forearms:.2}],
    [/\b(rdl|romanian deadlift|stiff leg deadlift|good morning)\b/, {hamstrings:1, glutes:.7, erectors:.4, forearms:.2}],
    [/\bdeadlifts?\b/, {hamstrings:.85, glutes:.8, erectors:.55, quads:.4, forearms:.3, traps:.25, core:.2}],
    [/\bhip thrust\b/, {glutes:1, hamstrings:.5, abductors:.25}],
    [/\b(russian twist|side plank)\b/, {obliques:1, core:.7}],
    [/\b(crunches?|plank|ab wheel|leg raises?)\b/, {core:1, obliques:.3}],
];

export function avatarShares(name, metadata) {
    const direct = new Map(muscleShares(metadata));
    const label = name.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    const pattern = patterns.find(([re]) => re.test(label))?.[1];
    if (!pattern) return direct;
    const entries = Object.entries(pattern);
    // A conflicting, explicitly tagged exercise keeps its custom primary.
    if (direct.size && !entries.some(([key]) => direct.has(key))) return direct;
    for (const [k,dose] of entries) {
        if (k === 'forearms' && label.includes('good morning')) continue;
        if (!direct.has(k) && metadata && direct.size && k === entries[0][0]) continue;
        direct.set(k, Math.max(direct.get(k) || 0, dose));
    }
    return direct;
}

const upper = MUSCLES.slice(0,11);
const trunk = MUSCLES.slice(11,14);
const lower = MUSCLES.slice(14);
const links = {
    sternocleidomastoid:[.55,'traps','front_delt','side_delt','rear_delt'],
    forearms:[.60,'biceps','lats'],
    rhomboids:[.70,'lats','traps'],
    rear_delt:[.55,'lats','traps','rhomboids'],
    obliques:[.65,'core','erectors'],
    adductors:[.65,'quads','glutes'],
    abductors:[.55,'glutes','quads'],
    hip_flexors:[.50,'quads','core'],
    calves:[.35,'quads','hamstrings','glutes'],
};
const mean = (values, keys) => keys.reduce((n,k)=>n+values[k],0)/keys.length;
const round = value => Math.round(value*10)/10;
const dayMs = 86400000;
export const trainingDay = now => Math.floor(now/dayMs);
const weekOf = day => Math.floor((day-4)/7);
const weeklyDose = (sets, days) => -Math.expm1(-sets/6) / -Math.expm1(-8/6)
    * (1 + .14 * Math.min(2, Math.max(0,days-1)));
// Seven rest days are free. After 30 days, 30% retained + 70% * 2/7 = 50%.
const decay = idle => Math.pow(2/7, Math.max(0,idle-7)/23);

function replay(days, today, benchmark) {
    let units=0, previous, week, sets=0, frequency=0, readiness=1;
    const dates = [...days.keys()].sort((a,b)=>a-b);
    for (const date of dates) {
        if (date>today) break;
        if (previous!==undefined) readiness *= decay(date-previous);
        if (weekOf(date)!==week) {
            // A token set can't fully maintain a highly developed muscle.
            if (previous!==undefined) readiness *= decay(7 + Math.min(7,date-previous)*Math.max(0,1-sets/4));
            week=weekOf(date);
            sets=frequency=0;
        }
        const before=weeklyDose(sets,frequency);
        sets+=days.get(date);
        frequency++;
        const dose=weeklyDose(sets,frequency)-before;
        const memory=-Math.expm1(-units/58);
        // Only recover lost readiness faster. Never multiply lifetime credit.
        readiness=1-(1-readiness)*Math.exp(-dose*(1+memory)/5.5);
        units+=dose;
        previous=date;
    }
    if (!units) return {size:0, condition:0, history:0};
    const idle = decay(today-previous);
    const history=-Math.expm1(-units/58);
    const recent=-Math.expm1(-units/5.5);
    // Compress the last few points so a high frequency trainee can actually hit 100.
    const raw=60*history+40*recent;
    const potential=Math.min(100,raw+Math.max(0,raw-90)*.5);
    const bonus=3*benchmark/100*Math.min(1,units/12);
    return {
        size:Math.min(100,potential+bonus)*(.3+.7*readiness)*(.3+.7*idle),
        condition:100*readiness*recent*idle,
        history:100*history,
    };
}

export function regionalScores(scores) {
    return {upperScore:round(mean(scores,upper)), lowerScore:round(mean(scores,lower))};
}

export function adaptivePhysique(days, today, benchmarks={}) {
    const earned={}, condition={}, history={};
    for (const k of MUSCLES) {
        const result=replay(days[k],today,benchmarks[k]||0);
        earned[k]=result.size;
        condition[k]=result.condition;
        history[k]=result.history;
    }
    // One pass over earned values only. Carry the donor's condition with a
    // proportional floor, without letting inferred growth create more growth.
    const muscleScores={...earned}, muscleCondition={...condition};
    for (const region of [upper,trunk,lower]) {
        for (const k of region) {
            const support=(fraction,donors)=>{
                const floor=fraction*mean(earned,donors);
                if (floor>muscleScores[k]) {
                    muscleScores[k]=floor;
                    muscleCondition[k]=mean(condition,donors);
                }
            };
            support(.25,region);
            if (links[k] && (k!=='hip_flexors'||earned.quads>0)) {
                const [fraction,...donors]=links[k];
                support(fraction,donors);
            }
        }
    }
    const breakdown = region => ({
        volume:round(mean(history,region)),
        consistency:round(mean(muscleCondition,region)),
        strength:Math.max(...region.map(k=>benchmarks[k]||0)),
        activeWeeks:new Set(region.flatMap(k=>[...days[k].keys()].map(weekOf))).size,
    });
    return {muscleScores,muscleCondition,...regionalScores(muscleScores),
        upperBreakdown:breakdown(upper),lowerBreakdown:breakdown(lower)};
}
