import { computeHypertrophyPhysique } from '../../utils/avatar/gymStatsEngine.js';

const pushPull = ['Bench Press','Barbell Row','Overhead Press','Pull Up'];
const legs = ['Squat','RDL','Calf Raise'];
const balanced = [...pushPull,...legs,'Lateral Raise','Crunches'];
export const routines = {
    Balanced: balanced,
    Compounds: [...pushPull,'Squat','RDL'],
    'Upper only': pushPull,
    'Arms only': ['Hammer Curl','Tricep Extension'],
    'Legs only': legs,
    'Missing tags': ['Community Bench Press','Community Cable Row','Squat','RDL'],
};
export const initialTraining = {routine:'Balanced', weeks:52, sets:8, frequency:2, rest:0, comeback:0, breaks:false};

// End on Sunday so each simulated training week belongs to one Monday bucket.
const dayMs=86400000;
const end=Date.UTC(2026,11,20,12);
export function simulateTraining({routine,weeks,sets,frequency,rest,comeback,breaks},gender) {
    const logs=[];
    const sessions=Math.min(frequency,sets);
    const work=Array.from({length:sessions},(_,i)=>Array.from(
        {length:Math.floor((sets+i)/sessions)},()=>({weight:40,reps:10,rpe:8})));
    const block=(n,last,interrupt)=>{
        for(let w=0;w<n;w++) {
            if (interrupt && w%13>=10) continue;
            for(let i=0;i<sessions;i++) {
                const timestamp=last-(w*7+Math.floor(i*7/sessions))*dayMs;
                for(const exercise of routines[routine]) logs.push({exercise,timestamp,sets:work[i]});
            }
        }
    };
    block(weeks,end,breaks);
    const now=end+(rest+comeback*7)*dayMs;
    block(comeback,now,false);
    return computeHypertrophyPhysique(logs,{now,gender,bodyweight:75,exercisesMap:{
        'Community Bench Press':{muscles:{chest:100}},'Community Cable Row':{muscles:{lats:100}},
    }});
}
