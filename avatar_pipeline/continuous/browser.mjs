import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import { fileURLToPath } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import { encodeGymAvatarToken } from '../../src/utils/avatar/avatarStore.js';
import { MUSCLES } from '../../src/utils/avatar/muscleScores.js';
const portraits = process.argv.includes('--portraits');
const adaptive = process.argv.includes('--adaptive');
const review = portraits ? '/tmp/portrait-' : fileURLToPath(new URL('./champion/peak/review/', import.meta.url));
const server = await createServer({ server: { host: '127.0.0.1', port: 5194, strictPort: true, hmr: false } });
await server.listen();
const base = server.resolvedUrls.local[0];
const browser = await puppeteer.launch({ args: ['--disable-background-networking', '--enable-unsafe-swiftshader',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost'] });
const page = await browser.newPage();
const errors = [];
const faceDownloads = [];
let blockPack = false;
page.setDefaultTimeout(45000);
page.on('pageerror', e => { console.error(e); errors.push(String(e)); });
page.on('console', msg => {
  if (['error','warn'].includes(msg.type()) && !msg.text().includes('ERR_FAILED')) console.log(msg.type(),msg.text().replace(/wss:[^ ]+/g,'[blocked socket]').slice(0,600));
  if (blockPack && msg.text().includes('Using legacy gym')) return;
  if (/Face shapes unavailable|Portrait detail unavailable|Peak detail|Shader Error|Couldn't load texture|GL_INVALID|Using legacy gym/.test(msg.text())) errors.push(msg.text());
});
await page.setRequestInterception(true);
page.on('request', r => {
  if (r.resourceType() === 'fetch' && r.url().includes('/identities/')) faceDownloads.push(r.url());
  if ((adaptive || portraits) && r.url()===base+'manifest.webmanifest') return r.respond({contentType:'text/html',body:'<!doctype html><title>Isolated fixtures</title>'});
  if (blockPack && r.url().endsWith('/female.glb')) return r.abort();
  if (/^(data|blob):/.test(r.url()) || r.url().startsWith(base)) r.continue();
  else r.abort();
});
page.on('response', r => { if (r.url().endsWith('.glb')) console.log(r.status(),r.url()); });
const shot = async name => {
  await delay(1550);
  await page.screenshot({path:review+name+'.png'});
  console.log(name, (await page.evaluate(()=>document.body.innerText)).slice(0,250));
};
const click = async label => {
  const button = await page.waitForFunction(text=>[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===text),{},label);
  await button.click();
};
const ready = () => page.waitForFunction(()=>document.querySelector('canvas') && !/Loading 3D Gym|Updating physique|Loading friend/.test(document.body.innerText));
async function checkStudio() {
  await page.setViewport(adaptive ? {width:860,height:740,deviceScaleFactor:.5} : {width:1250,height:910});
  await page.goto(base+'?lab=3d');
  await page.waitForSelector('button[aria-label="Avatar"]');
  await page.click('button[aria-label="Avatar"]');
  const panel = '[aria-label="Muscle preview"]';
  await page.waitForSelector(panel);
  const loaded = async gender => {
    await page.waitForFunction(g => performance.getEntriesByType('resource').some(r => r.name.endsWith('champion/finish/packs/'+g+'.glb')),{},gender);
    await delay(700);
    await page.waitForFunction(()=>!document.querySelector('aside')?.innerText.includes('Loading...'));
    assert.equal(await page.$('aside [role=alert]'),null);
  };
  await loaded('male');
  const keys = await page.$$eval(panel+' input',els=>els.map(e=>e.ariaLabel));
  assert.deepEqual(keys.sort(),[...MUSCLES,'All muscles'].sort());
  const slider = name => panel+' input[aria-label="'+name+'"]';
  const value = name => page.$eval(slider(name), e=>e.valueAsNumber);
  assert.equal(await value('chest'),100);
  if (!adaptive) await shot('lab-male');
  await click('Training history');
  await page.waitForSelector('[aria-label="Training simulator"]');
  await page.select('select[aria-label="Routine"]','Upper only');
  await page.waitForFunction(()=>document.querySelector('[aria-label="Training simulator"]').innerText.includes('Lower 0%'));
  await click('Manual');
  await page.waitForSelector(panel);
  if (adaptive) {
    await loaded('male');
    assert.equal(await value('chest'),100);
    assert.deepEqual(errors,[]);
    console.log('PASS 3D Lab history and manual sliders');
    return;
  }
  await click('Balanced');
  await page.focus(slider('biceps'));
  await page.keyboard.press('End');
  assert.equal(await value('biceps'),100);
  assert.equal(await value('triceps'),50);
  await page.focus(slider('chest'));
  await page.keyboard.press('Home');
  assert.equal(await value('chest'),0);
  await shot('lab-mixed');
  await click('Lean');
  assert.equal(await value('quads'),0);
  await click('♀ Female');
  await loaded('female');
  await shot('lab-lean');
  await click('Maximum');
  await shot('lab-female');
  await page.setViewport({width:390,height:844,isMobile:true,hasTouch:true});
  // A mobile emulation change reloads Chromium and the lab returns to Full Room.
  await page.waitForSelector('button[aria-label="Avatar"]');
  await page.tap('button[aria-label="Avatar"]');
  await page.waitForSelector(panel);
  await loaded('male');
  await shot('lab-mobile');
  assert.ok(await page.evaluate(()=>document.querySelector('aside').getBoundingClientRect().top >= document.querySelector('canvas').getBoundingClientRect().bottom - 1));
  await click('Lower body');
  assert.equal(await value('quads'),100);
  assert.equal(await value('biceps'),0);
  await click('Old tiers');
  await page.waitForFunction(()=>!document.querySelector('aside')?.innerText.includes('Loading...'));
  await click('Muscle sliders');
  await loaded('male');
  assert.equal(await value('biceps'),0);
  await shot('lab-legs');
  assert.equal(await page.evaluate(()=>localStorage.getItem('strengthopti_gym_avatar_v1')),null);
  assert.deepEqual(errors,[]);
  console.log('PASS 3D Lab');
}
try {
  if (process.argv.includes('--lab')) {
    await checkStudio();
  } else {
  if (adaptive || portraits) {
    await page.goto(base+'manifest.webmanifest');
  } else {
  await page.setViewport({width:800,height:880});
  await page.goto(base+'?lab=continuous');
  await page.waitForFunction(()=>document.querySelector('output') && document.querySelector('output').textContent!=='Loading');
  assert.equal(await page.$eval('output',el=>el.textContent),'Ready');
  await page.select('select[aria-label=Profile]','maximum');
  await shot('studio');
  }
  const cold = await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.glb')).map(r=>[r.name.split('/').pop(),r.transferSize,Math.round(r.duration)]));
  const scores = Object.fromEntries(MUSCLES.map((k,i)=>[k,i<11?45:95]));
  const friend={ name:'Alex',pubkey:'a'.repeat(64),gym_avatar_state:encodeGymAvatarToken({
    gender:'male',skinTone:.64,headConfig:{hairStyle:'afro01'},hypertrophy:{muscleScores:scores,muscleCondition:scores},
    upperStep:5,lowerStep:10,provenMaxes:{benchKg:120,deadliftKg:210,squatKg:165,maxDumbbellKg:45}
  })};
  await page.evaluate(async friend=>{
    const {dbService:db}=await import('/src/services/db.js');
    await db.init();
    await db.saveSetting('disableDailyCheckin',true);
    await db.saveSetting('userName','Sam');
    await db.saveSetting('onboardingStep',0);
    await db.saveSetting('friends',[friend]);
    const lifts=['Bench Press','Squat','Deadlift','Row','Bicep Curl','Leg Curl','Calf Raise','Lateral Raise','Crunches'];
    const now=Date.now();
    const rows=Array.from({length:64},(_,i)=>lifts.map((exercise,j)=>({
      timestamp:now-(i+1)*604800000-j*1000, exercise, type:'lift', status:'committed',
      sets:JSON.stringify(Array.from({length:8},()=>({reps:8,weight:[92,130,165,65,21,45,75,12,15][j]})))
    }))).flat();
    await db.logs.bulkAdd(rows);
  },friend);
  await page.setViewport(portraits ? {width:375,height:812} : {width:460,height:900,deviceScaleFactor:adaptive?.6:1});
  const gym = async () => {
    await page.goto(base);
    await page.waitForSelector('#nav-tab-gym');
    await delay(2800);
    console.log('Navigation target', await page.$eval('#nav-tab-gym',b=>{
      const r=b.getBoundingClientRect();
      return document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)?.outerHTML.slice(0,200);
    }));
    await page.focus('#nav-tab-gym');
    await page.keyboard.press('Enter');
    await delay(1100);
    if (!await page.$('canvas')) await page.$eval('#nav-tab-gym',b=>b.click());
    await ready();
  };
  await gym();
  if (portraits) {
    await shot('gym');
    await click('Face');
    await page.waitForSelector('[aria-label="Face Builder"]');
    for (const gender of ['Male','Female']) {
      await click(gender);
      for (const name of ['neutral','smile','smirk','focused']) {
        await click(name);
        await ready();
        await shot(gender+'-'+name);
      }
    }
    await page.click('[aria-label="Close Face Builder"]');
    assert.equal(await page.evaluate(()=>localStorage.getItem('strengthopti_gym_avatar_v1')),null);
    await click('Face');
    await click('smile');
    assert.equal(faceDownloads.length,0);
    assert.equal(await page.$eval('[aria-label="Face Builder"]',el=>el.textContent.includes('Presets')),false);
    await click('Female');
    await ready();
    await click('Features');
    await click('Eyelids');
    await page.focus('[aria-label="Inner Eye Fold"]');
    await page.keyboard.press('End');
    await shot('eyelids');
    assert.equal(faceDownloads.length,2,JSON.stringify(faceDownloads));
    await click('Shape');
    await click('Head');
    await page.focus('[aria-label="Head Width"]');
    await page.keyboard.press('Home');
    await click('Style');
    await click('Save');
    await delay(500);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('strengthopti_gym_avatar_v1')).headConfig.expression),'smile');
    await page.click('[aria-label="Close Face Builder"]');
    await shot('restored');
    await gym();
    await click('Face');
    await page.waitForSelector('fieldset button[aria-pressed=true]');
    assert.equal(await page.$eval('fieldset button[aria-pressed=true]',b=>b.textContent),'smile');
    await click('Features');
    await click('Eyelids');
    assert.equal(await page.$eval('[aria-label="Inner Eye Fold"]',b=>b.valueAsNumber),1);
    await click('Shape');
    await click('Head');
    assert.equal(await page.$eval('[aria-label="Head Width"]',b=>b.valueAsNumber),-1);
    await shot('restored-face');
    await click('Reset Face');
    assert.equal(await page.$eval('[aria-label="Head Width"]',b=>b.valueAsNumber),0);
    await click('Features');
    await click('Eyelids');
    assert.equal(await page.$eval('[aria-label="Inner Eye Fold"]',b=>b.valueAsNumber),0);
    assert.deepEqual(errors,[]);
  } else if (adaptive) {
    await page.waitForFunction(()=>document.body.innerText.includes('130 kg'));
    await click('Friends');
    const alex=await page.waitForFunction(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Alex')));
    await alex.click();
    await ready();
    await page.waitForFunction(()=>document.body.innerText.includes('120 kg'));
    await click('Body');
    await shot('adaptive-visit');
    assert.deepEqual(errors,[]);
    console.log('PASS adaptive owner and visitor');
  } else {
  await shot('owner');
  await click('Body');
  await shot('body');
  await click('Face');
  await page.waitForSelector('[aria-label="Face Builder"]');
  await shot('editor');
  await click('Female');
  await ready();
  await shot('draft');
  await page.click('[aria-label="Close Face Builder"]');
  await ready();
  assert.equal(await page.evaluate(()=>localStorage.getItem('strengthopti_gym_avatar_v1')),null);
  await click('Face');
  await click('Female');
  await click('Shape');
  await page.waitForSelector('[aria-label="Jaw Width"]');
  await page.focus('[aria-label="Jaw Width"]');
  await page.keyboard.press('Home');
  await click('Save');
  await delay(500);
  const state=await page.evaluate(()=>JSON.parse(localStorage.getItem('strengthopti_gym_avatar_v1')));
  assert.equal(state.gender,'female');
  assert.equal(state.headConfig.morphs.jaw_wide,-.4);
  await gym();
  await click('Body');
  await shot('reloaded');
  await click('Friends');
  const visit=await page.waitForFunction(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Alex')));
  await visit.click();
  await ready();
  await click('Body');
  await shot('visit');
  assert.match(await page.evaluate(()=>document.body.innerText),/Alex/);
  assert.equal(await page.$$eval('button',bs=>bs.filter(b=>b.textContent.trim()==='Face').length),1);
  const loads=await page.evaluate(()=>performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.glb')).map(r=>[r.name.split('/').pop(),r.transferSize,Math.round(r.duration)]));
  await writeFile(review+'network.json',JSON.stringify({cold,visit:loads},null,2));
  // Isolated fixture only. Browser DNS and network interception still deny external traffic.
  const legacy=encodeGymAvatarToken({gender:'male',headConfig:{hairStyle:'short03'},upperStep:9,lowerStep:2,
    provenMaxes:{benchKg:111,squatKg:82,deadliftKg:97,maxDumbbellKg:24}});
  await page.evaluate(async ({legacy,id})=>{
    localStorage.setItem('gym_avatar_state_cache_v1:'+id,JSON.stringify(legacy));
    localStorage.setItem('CapacitorStorage.raid_sharing_consent','true');
    const {dbService:db}=await import('/src/services/db.js');
    await db.logs.add({ timestamp:Date.now(), exercise:'Bench Press',type:'lift',status:'committed',
      sets:JSON.stringify([{weight:118,reps:5}]) });
  },{legacy,id:friend.pubkey});
  await gym();
  await page.waitForFunction(()=>document.body.innerText.includes('118 kg'));
  assert.deepEqual(await page.evaluate(()=>JSON.parse(localStorage.getItem('strengthopti_gym_avatar_v1'))),state);
  await page.$eval('#nav-tab-social',b=>b.click());
  const roster=await page.waitForFunction(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('Friends & Identity')));
  if(!await page.$('button[title*="3D Gym"]')) await roster.evaluate(b=>b.click());
  await page.waitForSelector('button[title*="3D Gym"]');
  await page.$eval('button[title*="3D Gym"]',b=>b.click());
  await ready();
  await page.waitForFunction(()=>document.body.innerText.includes('111 kg'));
  await click('Body');
  await shot('legacy-visit');
  await page.goto(base+'?lab=continuous');
  await page.waitForFunction(()=>document.querySelector('output')?.textContent==='Ready');
  const elapsed=await page.evaluate(async ()=>(await import('/avatar_pipeline/continuous/runtimeChecks.js')).checkInstances());
  console.log('Concurrent swaps (ms)',elapsed);
  await writeFile(review+'swaps.json',JSON.stringify({elapsed}));
  for (const sex of ['male','female']) {
    const encoded=await page.evaluate(async sex=>(await import('/avatar_pipeline/continuous/runtimeChecks.js')).sheets(sex),sex);
    await writeFile(review+'hair-'+sex+'.jpg',Buffer.from(encoded,'base64'));
  }
  await page.setCacheEnabled(false);
  blockPack = true;
  await page.evaluate(async ()=>(await import('/avatar_pipeline/continuous/runtimeChecks.js')).checkFallback());
  console.log('PASS fallback');
  }
  assert.deepEqual(errors,[]);
  }
} catch (e) {
  console.error(e);
  await page.screenshot({path:'/tmp/gym-failure.png'});
  console.log((await page.evaluate(()=>document.body.innerText)).slice(0,400));
  process.exitCode=1;
} finally {
  await browser.close();
  await server.close();
}
