// Existing 19x2x2 fixture, with S flags. Each result keeps the original run output.
import {spawn} from 'node:child_process';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const variant=process.env.BUILD_CASE??'S2';
const out=resolve(process.env.QA_OUTPUT_DIR??'/tmp/sky-landing-'+variant);
const fixture=JSON.parse(await readFile(new URL('../graphics-qa/fixtures.json',import.meta.url),'utf8'));
await mkdir(out,{recursive:true});
const batches=[];
for(const viewport of ['pc','mobile'])for(const origin of ['observation','flight']){
  if(process.env.QA_VIEWPORT_CLASS&&process.env.QA_VIEWPORT_CLASS!==viewport)continue;
  if(process.env.QA_ORIGIN_CLASS&&process.env.QA_ORIGIN_CLASS!==origin)continue;
  const cases=fixture.cases.filter(v=>v.viewport===viewport&&v.origin===origin&&(!process.env.QA_BODIES||process.env.QA_BODIES.split(',').includes(v.body)));
  if(!cases.length)continue; batches.push({viewport,origin,cases});
}
const results=[];
for(const {viewport,origin,cases} of batches){
  const dir=resolve(out,viewport+'-'+origin);
  const env={...process.env,QA_SKY_VARIANT:variant+'-'+viewport+'-'+origin,VITE_SOLAR_SKY_S:'1',VITE_SOLAR_SKY_MAIN_EARTH:'1',VITE_SOLAR_GRAPHICS_G:variant==='S3'?'1':'0',
    VITE_SOLAR_SKY_VOLUME:variant==='S3'?'1':'0',QA_PRODUCTION_TRAVEL:'1',QA_REMASTER:'1',QA_VIEWPORT:cases[0].width+'x'+cases[0].height,
    QA_ORIGINS:origin,QA_BODIES:cases.map(v=>v.body).join(','),QA_OUTPUT_DIR:dir,QA_SCREENSHOTS:process.env.QA_SCREENSHOTS??'0'};
  const exit=await new Promise(resolve=>{const p=spawn(process.execPath,['scripts/landing-motion-browser-qa.mjs'],{env,stdio:'inherit'});p.on('exit',resolve);p.on('error',()=>resolve(1));});
  results.push({viewport,origin,exit,report:await readFile(dir+'/report.json','utf8').then(JSON.parse).catch(()=>null)});
  await writeFile(out+'/matrix-report.json',JSON.stringify({variant,results},null,2));
}
if(results.some(r=>r.exit!==0))process.exitCode=1;
