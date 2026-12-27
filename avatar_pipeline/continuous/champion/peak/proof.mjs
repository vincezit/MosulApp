import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import { writeFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const server = await createServer({ server: { host: '127.0.0.1', port: 5196, strictPort: true, hmr:false } });
await server.listen();
const base=server.resolvedUrls.local[0];
const browser=await puppeteer.launch({args:['--disable-background-networking','--enable-unsafe-swiftshader',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']});
try {
 const page=await browser.newPage();
 await page.setRequestInterception(true);
 page.on('request',r=>/^(data|blob):/.test(r.url())||r.url().startsWith(base) ? r.continue():r.abort());
 const errors=[];
 page.on('pageerror',e=>errors.push(String(e)));
 page.on('console',m=>{ if(m.type()==='error' && !m.text().includes('ERR_FAILED'))errors.push(m.text().slice(0,600)); });
 await page.goto(base+'?lab=continuous');
 await page.waitForFunction(()=>document.querySelector('output')?.textContent==='Ready');
 if (process.argv[2]==='simulator') {
  await checkTraining(page);
  assert.deepEqual(errors,[]);
 } else if (process.argv[2]==='training') {
  await trainingSheets(page);
  assert.deepEqual(errors,[]);
 } else {
 if (process.argv[2]!=='quick') {
  await checkStudio(page);
  assert.deepEqual(errors,[]);
 }
 for(const gender of ['male','female']){
  for(const [label,poses] of Object.entries({
   comparison:[['finish',100],['peak',100]],
   detail:[['finish',100],['peak',100],['peak',100,.56]],
   progression:[['peak',25],['peak',56],['peak',80],['peak',100],['peak',100,Math.PI]],
  })){
   if(process.argv[2]==='quick' && label==='progression')continue;
   const encoded=await page.evaluate(async (g,poses,crop)=> (await import('/avatar_pipeline/continuous/champion/finish/light.js')).sheet(g,poses,crop),gender,poses,label==='detail');
   assert.deepEqual(errors,[]);
   await writeFile(new URL('./review/'+gender+'-'+label+'.png',import.meta.url),Buffer.from(encoded,'base64'));
   console.log(gender,label);
  }
 }
 }
} finally { await browser.close(); await server.close(); }
async function checkStudio(page) {
 await page.setViewport({width:390,height:844,deviceScaleFactor:1});
 const ready=async()=>{
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))));
  await page.waitForFunction(()=>document.querySelector('main canvas').parentElement.ariaBusy==='false');
  assert.equal(await page.$eval('output',el=>el.textContent),'Ready');
 };
 const snapshot=()=>page.$eval('main canvas',c=>c.toDataURL());
 const press=async label=>{
  await page.evaluate(label=>[...document.querySelectorAll('button')].find(el=>el.textContent.trim()===label).click(),label);
  await ready();
 };
 const slide=async (name,value)=>{
  await page.$eval('input[aria-label="'+name+'"]',(el,v)=>{
   if (el.disabled) throw Error(el.ariaLabel+' is disabled');
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);
   el.dispatchEvent(new Event('input',{bubbles:true}));
  },value);
  await ready();
 };
 const capture=async name=>page.screenshot({path:new URL('./review/'+name+'.png',import.meta.url).pathname});
 await ready();
 await capture('mobile');
 await press('Torso');
 const peak=await snapshot();
 await slide('Vascularity',0);
 assert.ok(peak!==await snapshot(),'vascular detail missing');
 await slide('Vascularity',100);
 assert.ok(peak===await snapshot(),'repeated changes must not accumulate');
 await slide('forearms',0);
 assert.ok(peak!==await snapshot(),'regional change missing');
 await slide('All muscles',25);
 const lean=await snapshot();
 await slide('Vascularity',0);
 assert.ok(lean===await snapshot(),'visible veins on lean preset');
 await slide('Vascularity',100);
 await press('Revised');
 assert.ok(await page.$eval('input[aria-label="Vascularity"]',el=>el.disabled));
 assert.ok(lean===await snapshot(),'lean pose changed from Revised');
 await press('Maximum');
 assert.ok(peak!==await snapshot(),'Revised and Peak identical');
 await press('Previous');
 await press('Peak');
 assert.ok(peak===await snapshot(),'switching editions changed the pose');
 await page.evaluate(async ()=>{
  const select=g=>[...document.querySelectorAll('button')].find(el=>el.textContent===g).click();
  select('female');
  await new Promise(resolve=>requestAnimationFrame(resolve));
  select('male');
 });
 await ready();
 assert.ok(peak===await snapshot(),'rapid switch lost the original material');
 await press('female');
 await press('Three-quarter');
 await capture('mobile-torso');
 const woman=await snapshot();
 await slide('Vascularity',0);
 assert.ok(woman!==await snapshot(),'female vascularity');
 await press('Studio lighting');
 const before=await snapshot();
 await page.$eval('aside input[max="1"]',el=>{
  Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,.9);
  el.dispatchEvent(new Event('input',{bubbles:true}));
 });
 await ready();
 assert.ok(before!==await snapshot(),'skin change missing');
 await capture('studio-tone');
 await press('Wire');
 await press('Wire');
 await press('Body');
 await press('Gym lighting');
 await press('Front');
 await slide('Vascularity',100);
 assert.equal(await page.evaluate(()=>localStorage.getItem('strengthopti_gym_avatar_v1')),null);
 console.log('PASS mobile Peak, lean equivalence, reselect, vascularity, both bodies, muscle changes, lighting and wire');
}

async function trainingSheets(page) {
 const high={weeks:104,sets:16,frequency:3};
 for(const gender of ['male','female']) {
  for(const [label,cases] of Object.entries({
   training:[['3 months',{weeks:13}],['1 year',{}],['2 years · high',high],['5 years · breaks',{weeks:260,breaks:true}],['5 years',{weeks:260}]],
   rest:[['Trained',high],['14 days off',{...high,rest:14}],['30 days off',{...high,rest:30}],['90 days off',{...high,rest:90}],['4 weeks back',{...high,rest:90,comeback:4}]],
   routines:['Balanced','Compounds','Missing tags','Arms only','Upper only'].map(r=>[r,{routine:r}]),
  })) {
   if(process.argv[3] && process.argv[3]!==gender+'-'+label) continue;
   const encoded=await page.evaluate(async (gender,cases)=>{
    const {simulateTraining,initialTraining}=await import('/src/components/prototypes/trainingSimulation.js');
    const {sheet}=await import('/avatar_pipeline/continuous/champion/finish/light.js');
    const poses=cases.map(([,config])=>['peak',simulateTraining({...initialTraining,...config},gender)]);
    const img=new Image();
    img.src='data:image/png;base64,'+await sheet(gender,poses,false);
    await img.decode();
    const canvas=document.createElement('canvas');
    canvas.width=1500;canvas.height=632;
    const c=canvas.getContext('2d');
    c.fillStyle='#252731';c.fillRect(0,0,1500,632);
    c.drawImage(img,0,0,1500,568);
    c.textAlign='center';
    cases.forEach(([label],i)=>{
     const {upperScore,lowerScore}=poses[i][1];
     c.font='bold 20px system-ui';c.fillStyle='white';c.fillText(label,i*300+150,587);
     c.font='15px system-ui';c.fillStyle='#94e3ef';c.fillText('Upper '+upperScore+'    Lower '+lowerScore,i*300+150,612);
    });
    return canvas.toDataURL().split(',')[1];
   },gender,cases);
   await writeFile(new URL('./review/'+gender+'-'+label+'.png',import.meta.url),Buffer.from(encoded,'base64'));
   console.log(gender,label);
  }
 }
}
async function checkTraining(page) {
 await page.setViewport({width:390,height:844,deviceScaleFactor:1});
 const settle=async()=>{
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  await page.waitForFunction(()=>document.querySelector('main canvas').parentElement.ariaBusy==='false');
  assert.equal(await page.$eval('output',el=>el.textContent),'Ready');
 };
 const toggle=async name=>{
  await page.evaluate(name=>[...document.querySelectorAll('button')].find(el=>el.textContent===name).click(),name);
  await settle();
 };
 const change=async (name,n)=>{
  await page.$eval('input[aria-label="'+name+'"]',(el,n)=>{
   Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,n);
   el.dispatchEvent(new Event('input',{bubbles:true}));
  },n);
  await settle();
 };
 const score=()=>page.$eval('[aria-label="Training simulator"] [aria-live] span',e=>parseFloat(e.textContent.split(' ')[1]));
 await toggle('Training history');
 await change('Weeks trained',104);
 await change('Sets per exercise / week',16);
 await change('Training days / week',3);
 const full=await score();
 assert.ok(full>90);
 await change('Days off',30);
 assert.ok(Math.abs((await score())-full/2)<.15);
 await page.$eval('[aria-label="Training simulator"]',e=>e.scrollIntoView());
 await page.screenshot({path:new URL('./review/simulator.png',import.meta.url).pathname});
 await change('Weeks back',4);
 assert.ok(await score()>75);
 await page.select('select[aria-label="Routine"]','Upper only');
 await settle();
 assert.equal(await page.$eval('[aria-live] span:last-child',e=>e.textContent),'Lower 0%');
 await toggle('Manual');
 assert.equal(await page.$eval('input[aria-label="All muscles"]',e=>e.value),'100');
 assert.equal(await page.evaluate(()=>localStorage.getItem('strengthopti_gym_avatar_v1')),null);
 console.log('PASS simulator, 30 days off, comeback, upper only, manual restoration');
}
