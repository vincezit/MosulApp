import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { fitLens, getCameraPose } from '../../src/avatar/gymCamera.js';
import { requestGymMetrics } from '../../src/utils/avatar/gymMetrics.js';
import { computeProvenMaxes, computeHypertrophyPhysique } from '../../src/utils/avatar/gymStatsEngine.js';

for (const [width, height] of [[320,460], [375,620], [390,740], [360,800]]) {
    for (const mode of ['gym', 'avatar', 'wall']) {
        for (const visiting of [false, true]) {
            const camera = new PerspectiveCamera(42, width / height, .1, 45);
            const {cam, target} = getCameraPose(mode, 'male', visiting);
            camera.position.set(...cam);
            camera.lookAt(...target);
            fitLens(camera, mode, visiting, height);
            camera.updateMatrixWorld();
            const check = (x,y,z) => {
                const point = new Vector3(x,y,z).project(camera);
                const screenY = (1-point.y)*height/2;
                assert.ok(Math.abs(point.x)<1 && screenY>95 && screenY<height-145,
                    [mode, visiting, width, height, point.x, screenY].join(' '));
            };
            if (mode === 'wall') {
                check(.36, 2, -2.55);
                check(2.71, 1.21, -2.55);
            } else {
                for (const x of visiting ? [.36,1.28] : [.75]) {
                    check(x, 0, .15);
                    check(x, 1.81, .15);
                }
                if (mode === 'gym') {
                    check(-1.11, 2.29, -2.588);
                    check(.13, 1.09, -2.588);
                }
            }
        }
    }
}

// Exercise the worker module without browser storage, including multiple
// message chunks, superseded revisions and the no-Worker fallback.
globalThis.window = {requestIdleCallback: queueMicrotask};
let starts = 0;
globalThis.Worker = class {
    constructor() {
        globalThis.self = {postMessage: data => this.onmessage({data})};
        this.ready = import('../../src/utils/avatar/gymMetrics.worker.js?test=' + ++starts);
    }
    async postMessage(data) {
        await this.ready;
        await self.onmessage({data: structuredClone(data)});
    }
    terminate() {}
};
const now = Date.UTC(2026,11,20);
const logs = Array.from({length: 530}, (_,i) => ({
    exercise: 'Bench Press', timestamp: now - i * 86400000, sets:[{weight:65, reps:8}]
}));
logs.push({isRun:true}, {exercises:[{name:'Squat',sets:[{weight:115,reps:5}]}]});
const exercises = [];
const request = (history, date=now) => requestGymMetrics(history, exercises, date, 75, 'male');
const stale = request([]);
const current = request(logs);
assert.equal(current, request(logs));
assert.equal(await stale, null);
const expected = (history,date=now) => ({
    provenMaxes:computeProvenMaxes(history,exercises),
    physique:computeHypertrophyPhysique(history,{now:date,exercisesMap:exercises,bodyweight:75,gender:'male'})
});
assert.deepEqual(await current,expected(logs));
assert.equal(starts,1);
const edited = logs.slice(1,-1);
assert.deepEqual(await request(edited),expected(edited));
assert.equal(starts,2);
delete globalThis.Worker;
const later = now+30*86400000;
assert.deepEqual(await request(edited,later),expected(edited,later));
console.log('PASS mobile camera, worker scoring parity, deduplication, cancellation, edits and fallback');
