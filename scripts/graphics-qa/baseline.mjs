// Reproducible fixed-clock browser routes. Physical FPS is a separate device test.
// QA_BUILD=A|B|C; A requires checkout of the baseline commit (external to this file).
// For single-effect C set QA_EFFECT; for C combined leave QA_EFFECT empty.
import {readFile, mkdir, writeFile} from 'node:fs/promises';
import {spawnSync, execFileSync} from 'node:child_process';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
const matrix=JSON.parse(await readFile(new URL('./fixtures.json',import.meta.url),'utf8'));
assert.equal(new Set(matrix.cases.map(x=>x.id)).size,76);
const variant=process.env.QA_BUILD||'C';
assert.ok(['A','B','C'].includes(variant));
const names=['surfaceDetail','contactShade','scattering','sunVisibility','flightTrail','nozzleBounce','speedBlur','cloudFlow','cloudVolume','bodyGrade','lightLab'];
const effect=process.env.QA_EFFECT;
if(effect)assert.ok(names.includes(effect));
const out=resolve(process.env.QA_OUTPUT_DIR||`/tmp/graphics-${variant}`);
const cwd=resolve(process.env.QA_REPO_DIR||'.');
await mkdir(out,{recursive:true});
const commit=execFileSync('git',['rev-parse','HEAD'],{cwd,encoding:'utf8'}).trim();
if(variant==='A')assert.equal(commit,matrix.baselineCommit);
const records=[];
for(const viewport of ['pc','mobile'])for(const origin of ['observation','flight']){
  const cases=matrix.cases.filter(x=>x.viewport===viewport&&x.origin===origin&&(!process.env.QA_BODIES||process.env.QA_BODIES.split(',').includes(x.body)));
  if(!cases.length)continue;
  const group=resolve(out,`${viewport}-${origin}`);
  const e={...process.env,VITE_SOLAR_GRAPHICS_G:variant==='C'?'1':'0',VITE_SOLAR_GRAPHICS_DISABLE:variant==='C'&&effect?names.filter(n=>n!==effect).join(','):'',QA_PRODUCTION_TRAVEL:'1',QA_REMASTER:'1',QA_VIEWPORT:`${cases[0].width}x${cases[0].height}`,QA_DEPLOY:cases[0].deploy?'1':'0',QA_ORIGINS:origin,QA_BODIES:cases.map(x=>x.body).join(','),QA_OUTPUT_DIR:group};
  const result=spawnSync(process.execPath,['scripts/landing-motion-browser-qa.mjs'],{cwd,env:e,stdio:'inherit'});
  records.push({group,exit:result.status,report:await readFile(resolve(group,'report.json'),'utf8').then(JSON.parse).catch(()=>null)});
}
await writeFile(resolve(out,'matrix-report.json'),JSON.stringify({variant,commit,node:process.version,effect:effect||'combined',method:matrix.physics,records},null,2));
if(records.some(r=>r.exit!==0))process.exitCode=1;
