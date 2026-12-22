// Intermediate plates for the standalone book, kept outside the runtime game assets.
import { chromium } from '../e2e/node_modules/playwright/index.mjs';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
const out=new URL('../scratch/art-pass/extra/',import.meta.url);
mkdirSync(out,{recursive:true});
const browser=await chromium.launch({args:['--enable-unsafe-swiftshader']});
let failed=false;
try{
  const page=await browser.newPage();
  page.on('pageerror',e=>console.error(e.message.slice(0,220)));
  await page.goto('http://127.0.0.1:5220/viewer.html');
  const ids=await page.evaluate(async()=>{
    const m=await import('/src/viewer/review/collection.ts');
    window.generate=m.render;
    return m.ids;
  });
  for(const name of ['firebox','radio','rudder','planter','winch','figurehead','lantern_mast','fishing_rig'])for(const suffix of ['on','bare'])ids.push('fit-'+name+'-'+suffix);
  const match=new RegExp(process.argv[2]||'.');
  for(const id of ids.filter(key=>match.test(key))){
    const stem=id.replace('/','-');
    const spin=process.argv.includes('--turn');
    if(spin&&/^(fit-|island)/.test(id))continue;
    if(!process.argv.includes('--force')&&existsSync(new URL(stem+'-after'+(spin?'-turn':'')+'.webp',out)))continue;
    try{
      const set=await page.evaluate(([id,spin])=>window.generate(id,spin),[id,spin]);
      for(const [key,value] of Object.entries(set))writeFileSync(new URL(stem+'-'+key+'.webp',out),Buffer.from(value,'base64'));
      console.log(id);
    }catch(e){failed=true;console.error('Failed',id,e.message.slice(0,400));}
  }
}finally{await browser.close();}
if(failed)process.exitCode=1;
