/** Offline regression. Block transport even if a future mock omits a method. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { MUSCLES, muscleWeights, validScores, muscleShares } from '../../src/utils/avatar/muscleScores.js';
import { buildLocalGymProfile, buildFriendGymProfile, computeHypertrophyPhysique, computeProvenMaxes } from '../../src/utils/avatar/gymStatsEngine.js';
import { encodeGymAvatarToken, decodeGymAvatarToken, deserializeGymAvatarState, getLastSyncedGymToken, saveGymAvatarState as localSave } from '../../src/utils/avatar/avatarStore.js';
let networkAttempts = 0;
globalThis.fetch = () => { networkAttempts++; throw Error('External transport disabled'); };
const cache = new Map();
globalThis.localStorage = {getItem: k=>cache.get(k)??null,setItem:(k,v)=>cache.set(k,v),removeItem:k=>cache.delete(k)};
const now = Date.UTC(2026, 11, 20, 12);
const week = 604800000;
const logs = (exercise,weeks=24,count=8,offset=0) => Array.from({length:weeks},(_,i)=>({
    exercise, timestamp: now-(i+offset)*week, sets: Array.from({length:count},()=>({reps:8,weight:65,rpe:8}))
}));
const scores = (h,options={}) => computeHypertrophyPhysique(h,{now,...options}).muscleScores;
const contract = JSON.parse(await readFile(new URL('../astra_handoff/morph_contract.json',import.meta.url)));
assert.deepEqual(MUSCLES,contract.muscleOrder);
const empty = scores([]);
assert.deepEqual(Object.values(empty),MUSCLES.map(()=>0));
assert.deepEqual(scores(logs('Nonsense')),empty);
assert.deepEqual(scores(logs('Bench Press').map(l=>({...l,isExcluded:true}))),empty);
for (const [ex,k] of [['Bicep Curl','biceps'],['Calf Raise','calves'],['Leg Curl','hamstrings'],['Leg Extension','quads'],['Pec Deck','chest']]) {
    const flat = logs(ex);
    const v = scores(flat);
    assert.ok(v[k]>30 && validScores(v));
    assert.equal(v[k],scores(flat.map(({exercise,timestamp,sets})=>({timestamp,exercises:[{name:exercise,sets}]})))[k]);
    assert.ok(scores(logs(ex,24,8,52))[k] < v[k]);
    assert.ok(Math.abs(scores(logs(ex,24,8,52))[k] / v[k] - .30) < .001);
    assert.ok(scores(logs(ex,24,16))[k] < 2*v[k]);
    assert.equal(v[['chest','biceps'].includes(k)?'hamstrings':'chest'],0);
}
assert.equal(scores(logs('Squat')).biceps,0);
assert.ok(scores(logs('Squat')).quads>scores(logs('Squat')).calves);
const custom={exercisesMap:[{name:'Custom',muscles:{chest:100}}]};
const customScores=scores(logs('Custom'),custom);
assert.equal(customScores.quads,0);
assert.ok(customScores.chest>customScores.triceps && customScores.triceps>0);
assert.deepEqual(scores(logs('Custom'),{exercisesMap:{custom:{muscles:{ghost:100}}}}),empty);
assert.equal(muscleShares({shoulders:50,front_delt:30}).find(([k])=>k==='front_delt')[1],.5);
for (const [k] of muscleShares({neck:40,abs:40,upper_back:20})) assert.ok(MUSCLES.includes(k));
const junk = [{type:'warmup'},{isWarmup:true},{completed:false},{rpe:3},{reps:0},{reps:46},{weight:0},{weight:Infinity}];
assert.deepEqual(scores([{exercise:'Bench Press',sets:junk.map(set=>({reps:8,weight:80,...set}))}]),empty);
assert.ok(scores([{exercise:'Push Up',sets:[{reps:10,weight:0}]}]).chest>0);
const histories=[0,4,36,156].map(w=>scores(['Bench Press','Squat','Leg Curl','Barbell Row','Calf Raise'].flatMap(ex=>logs(ex,w))));
for (let i=1;i<histories.length;i++) {
    assert.ok(validScores(histories[i]));
    for (const k of ['chest','quads','hamstrings','calves','lats']) assert.ok(histories[i][k]>histories[i-1][k]);
}
console.table(histories.map(({chest,quads,hamstrings,calves,lats})=>({chest,quads,hamstrings,calves,lats})));
const input={workoutHistory:logs('Bench Press',8),exercisesMap:[{name:'Bench Press',muscles:{chest:100}}]};
const before=buildLocalGymProfile(input);
input.workoutHistory[2].sets[1].weight=120;
assert.equal(buildLocalGymProfile(input).provenMaxes.benchKg,120);
input.workoutHistory[2].sets[1].reps=0;
assert.equal(buildLocalGymProfile(input).provenMaxes.benchKg,65);
input.exercisesMap[0].muscles={triceps:100};
assert.ok(buildLocalGymProfile(input).hypertrophy.muscleScores.chest < before.hypertrophy.muscleScores.chest / 10);
assert.deepEqual(computeProvenMaxes(['Bench Press','Squat','Deadlift','Dumbbell Row'].flatMap((ex,i)=>
    [{exercise:ex,sets:[{weight:50+i,reps:9},{weight:180,reps:0}]}])),
    {benchKg:50,squatKg:51,deadliftKg:52,maxDumbbellKg:53});
const saved=localSave({...before,headConfig:{hairStyle:'braid01',morphs:{jaw_wide:-.4,muscle_chest:1}}});
assert.deepEqual(Object.keys(saved),['gender','skinTone','headConfig']);
assert.equal(saved.headConfig.morphs.muscle_chest,undefined);
const owner={...before,...saved,hypertrophy:{...before.hypertrophy,muscleScores:histories.at(-1)}};
const token=encodeGymAvatarToken(owner);
const legacy=encodeGymAvatarToken({...owner,hypertrophy:{...owner.hypertrophy,muscleScores:undefined,muscleCondition:undefined}});
assert.equal(token.slice(0,51),legacy);
assert.equal(token.length,110);
const previous=encodeGymAvatarToken({...owner,hypertrophy:{...owner.hypertrophy,muscleCondition:undefined}});
assert.equal(previous.length,82);
assert.equal(decodeGymAvatarToken(previous).hypertrophy.muscleCondition,undefined);
assert.ok(decodeGymAvatarToken(previous).hypertrophy.muscleScores.chest>90);
for (const v of [token,{d:token},JSON.stringify(token),JSON.stringify({d:token}),owner]) {
    const host=buildFriendGymProfile({id:'alex',gym_avatar_state:v});
    assert.equal(host.isSelf,false);
    assert.equal(host.headConfig.morphs.jaw_wide,-.4);
    assert.equal(host.headConfig.hairStyle,'braid01');
    for (const k of MUSCLES) assert.ok(Math.abs(host.hypertrophy.muscleScores[k]-owner.hypertrophy.muscleScores[k])<.2);
}
assert.equal(decodeGymAvatarToken(legacy).hypertrophy.muscleScores,undefined);
assert.equal(deserializeGymAvatarState({v:1,us:7,ls:4}).upperStep,7);
assert.ok(Math.abs(muscleWeights(buildFriendGymProfile({gym_avatar_state:{v:1,us:7,ls:4}})).muscle_chest-6/9)<1e-10);
for (const bad of [token+'A',token.slice(0,-1),token.slice(0,51)+'AAAA',token.replace('g2:','g3:')]) assert.equal(decodeGymAvatarToken(bad),null);
for (const idx of [0,36,37]) {
    const buf=Buffer.from(token.slice(3),'base64url');
    buf[idx]=0;
    assert.equal(decodeGymAvatarToken('g2:'+buf.toString('base64url')),null);
}
assert.equal(encodeGymAvatarToken({...owner,hypertrophy:{muscleScores:{...empty,chest:NaN}}}),null);

assert.equal(buildFriendGymProfile({stats:{user1RM:{bench:{e1rm:155}},relativeStrength:{bench:2}}}).provenMaxes.benchKg,0);
assert.equal(buildFriendGymProfile({stats:{user1RM:{bench:{actual:{weight:97.5}}}}}).provenMaxes.benchKg,97.5);
assert.equal(buildFriendGymProfile({gym_avatar_state:{hypertrophy:{muscleScores:empty}}}).hypertrophy.muscleScores.chest,0);
const cloud = await import('../../src/utils/supabase.js');
const { queueGymSync }=await import('../../src/utils/avatar/gymSync.js');
const { supabase, sanitizeStatsPayload, saveGymAvatarState, fetchFriendGymState }=cloud;
assert.equal(sanitizeStatsPayload({gym_avatar_state:token}).gym_avatar_state,token);
assert.equal(sanitizeStatsPayload({gym_avatar_state:token+'xx'}).gym_avatar_state,undefined);
assert.equal(sanitizeStatsPayload({gym_avatar_state:{d:legacy,logs:[1]}}).gym_avatar_state.d,legacy);
assert.equal(sanitizeStatsPayload({gym_avatar_state:{d:token,logs:'x'.repeat(8192)}}).gym_avatar_state,undefined);
const id='c'.repeat(64);
const stored = {nostrKeys:{pk:id},supabaseKeys:{password:'fixture'}};
localStorage.setItem('CapacitorStorage.hybrid_app_data_v4',JSON.stringify(stored));
globalThis.window={localStorage,crypto:globalThis.crypto,addEventListener(){}};
const row={pubkey:id,stats_payload:{level:17,leagueTier:'Gold'},updated_at:'2026-01-01'};
let writes=0,mode='offline';
let deferred;
supabase.auth.getSession=async()=>({data:{session:{}}});
supabase.auth.getUser=async()=>({data:{user:{user_metadata:{pubkey:id,claim_secret:'fixture'}}}});
supabase.auth.onAuthStateChange=()=>({data:{}});
supabase.from=table=>{
    assert.equal(table,'profiles');
    let patch;
    return {
        update(fields){patch=fields;return this;},
        eq(){return this;},select(){return this;},is(){return this;},
        async maybeSingle(){
            if (deferred && !patch) return deferred;
            if(mode==='offline')return {error:{code:'timeout'}};
            if(mode==='missing' && patch?.gym_avatar_state)return {error:{code:'42703'}};
            if(mode==='denied')return {data:null};
            if(patch){writes++; Object.assign(row,patch);}
            return {data:row};
        }
    };
};
assert.equal(await queueGymSync(owner),false);
assert.equal(writes,0);
localStorage.setItem('CapacitorStorage.raid_sharing_consent','true');
assert.equal(await cloud.hasSocialConsent(),true);
assert.equal(await queueGymSync(owner),false);
assert.equal(getLastSyncedGymToken(id),null);
mode='denied';
assert.equal(await queueGymSync(owner),false);
mode='online';
assert.equal(await queueGymSync(owner),true);
assert.equal(getLastSyncedGymToken(id),token);
assert.equal(await fetchFriendGymState(id),token);
assert.equal(await queueGymSync(owner),true);
assert.equal(writes,1);
const friendId='f'.repeat(64);
let release;
deferred=new Promise(resolve=>{ release=resolve; });
const oldRead=fetchFriendGymState(friendId);
await new Promise(resolve=>setImmediate(resolve));
deferred=null;
assert.equal(await fetchFriendGymState(friendId),token);
release({data:{gym_avatar_state:legacy}});
assert.equal(await oldRead,token);
mode='offline';
assert.equal(await fetchFriendGymState(friendId),token);
mode='online';
const afterWorkout=buildLocalGymProfile({workoutHistory:logs('Squat',36),avatarState:saved});
assert.equal(await queueGymSync(afterWorkout),true);
assert.equal(writes,2);
assert.equal(decodeGymAvatarToken(row.gym_avatar_state).hypertrophy.muscleScores.chest,0);
assert.ok(decodeGymAvatarToken(row.gym_avatar_state).hypertrophy.muscleScores.quads>40);
assert.equal(decodeGymAvatarToken(row.gym_avatar_state).headConfig.hairStyle,'braid01');
assert.equal(await queueGymSync(owner),true);
mode='missing';
delete row.gym_avatar_state;
assert.equal(await saveGymAvatarState(id,legacy),legacy);
assert.deepEqual(row.stats_payload,{level:17,leagueTier:'Gold',gym_avatar_state:legacy});
assert.equal(await fetchFriendGymState(id),legacy);
mode='offline';
assert.equal(await fetchFriendGymState(id),legacy);
assert.equal(networkAttempts,0);
console.log('PASS scoring, cache, legacy projection, public codec, consent, retry, dedicated and fallback sync');
