import puppeteer from 'puppeteer';
import { createServer } from 'vite';
import { writeFile } from 'node:fs/promises';
const server = await createServer({ server: { host: '127.0.0.1', port: 5196, strictPort: true, hmr:false } });
await server.listen();
const base=server.resolvedUrls.local[0];
const browser=await puppeteer.launch({args:['--disable-background-networking','--enable-unsafe-swiftshader',
    '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1, EXCLUDE localhost']});
try {
 const page=await browser.newPage();
 await page.setRequestInterception(true);
 page.on('request',r=>/^(data|blob):/.test(r.url())||r.url().startsWith(base) ? r.continue():r.abort());
 page.on('console',m=>{ if(m.type()==='error')console.log(m.text().slice(0,600)); });
 await page.goto(base+'?lab=continuous');
 const rev=process.argv[2]||'current';
 for(const gender of ['male','female']){
  for(const [label,poses] of Object.entries(rev==='current'?{
   original:[['tier',100],['base',100],['tier',0],['base',0]]
  }:{
   peak:[['tier',100],['base',100],['finish',100]],
   lean:[['tier',0],['base',0],['finish',0]],
   range:[['finish',25],['finish',55],['finish',85,.65],['finish',100,Math.PI]]
  })){
   const encoded=await page.evaluate(async (g,poses)=> (await import('/avatar_pipeline/continuous/champion/finish/light.js')).sheet(g,poses,false),gender,poses);
   await writeFile(new URL('./review/'+gender+'-'+label+'.png',import.meta.url),Buffer.from(encoded,'base64'));
   console.log(gender,label);
  }
 }
} finally { await browser.close(); await server.close(); }
