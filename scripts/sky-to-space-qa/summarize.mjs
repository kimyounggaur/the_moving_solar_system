// Summarize recorded QA evidence only. A missing or partial JSON report is
// independently marked and never converted into a passing result.
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {resolve,basename} from 'node:path';

const destination=resolve(process.env.QA_OUTPUT_DIR??'/tmp/sky-summary-qa');
const expectations=[
  ['profile','/tmp/sky-profile-qa/profile-report.json'],
  ['scene','/tmp/sky-scene-qa/report.json'],
  ...['S0','S1','S2','S3','S4','S5'].map(v=>['lesson '+v,'/tmp/sky-lesson-'+v+'/report.json']),
  ...['S2','S3'].map(v=>['matrix '+v,'/tmp/sky-landing-'+v+'/matrix-report.json']),
  ...['S2','S3'].map(v=>['compare '+v,'/tmp/sky-compare-'+v+'/summary.json']),
  ['failures','/tmp/sky-failures/report.json']
];
const args=process.argv.slice(2);
const entries=args.length?args.map(p=>[basename(resolve(p)),resolve(p)]):expectations;
const reportRows=[];
const list=v=>Array.isArray(v)?v:[];
const issueCount=r=>list(r?.errors).length+list(r?.failed).length;
function summarize(report){
  if(Array.isArray(report.checks)&&Number.isInteger(report.sampleCount)){
    const n=report.checks.filter(r=>r.status==='passed').length;
    const ok=n===report.checks.length&&report.sampleCount===10801;
    return {status:ok?'passed':'failed',detail:`${n}/${report.checks.length} checks, ${report.sampleCount} samples`};
  }
  if(Array.isArray(report.results)&&report.results.some(r=>'viewport' in r&&'origin' in r&&'report' in r)){
    const passing=new Set(), failing=new Set(), groups=new Set();
    let invalid=0;
    for(const run of report.results){
      const group=String(run.viewport)+'-'+String(run.origin);
      groups.add(group);
      if(run.exit!==0||!run.report||issueCount(run.report))invalid++;
      for(const p of list(run.report?.passed))if(p.id)passing.add(group+'-'+p.id);
      for(const p of list(run.report?.failed))if(p.id)failing.add(group+'-'+p.id);
    }
    const passCount=[...passing].filter(id=>!failing.has(id)).length;
    const state=invalid||failing.size?'failed':passCount===76&&groups.size===4?'passed':'partial';
    return {status:state,detail:`${passCount}/76 unique routes, ${groups.size}/4 groups, ${failing.size} failing routes, ${invalid} invalid groups`};
  }
  if(Array.isArray(report.cases)&&report.cases.every(c=>c.viewport&&Array.isArray(c.passed))){
    const rows=report.cases;
    const failures=rows.filter(c=>issueCount(c)>0).length;
    const passed=rows.filter(c=>issueCount(c)===0&&c.passed.length>0);
    const stages=passed.reduce((n,c)=>n+c.passed.length,0);
    return {status:failures?'failed':passed.length===2?'passed':'partial',
      detail:`${passed.length}/2 viewport groups reported, ${stages} passed step labels, ${failures} groups with errors`};
  }
  if(Array.isArray(report.results)&&report.results.some(r=>r.scene&&'glError' in r)){
    const frames=report.results.filter(r=>r.scene&&'glError' in r);
    const failures=frames.filter(r=>r.glError!==0).length+issueCount(report);
    const repeat=report.results.find(r=>r.name==='390-844-repeat10'&&r.released?.geometries===0&&r.released?.textures===0);
    return {status:failures?'failed':frames.length===16&&repeat?'passed':'partial',
      detail:`${frames.length}/16 framebuffer samples, ${failures} errors, ${repeat?'10 repeated disposals recorded':'repeat disposal not recorded'}`};
  }
  if(Array.isArray(report.pairs)&&Number.isInteger(report.captures)){
    const same=report.pairs.filter(p=>p.sameImage).length;
    const passed=report.captures===48&&report.pairs.length===24&&report.passed===true&&!issueCount(report);
    return {status:passed?'passed':issueCount(report)?'failed':'partial',
      detail:`${report.captures}/48 captures, ${report.pairs.length}/24 pairs, ${same} identical pairs (review), automated checks only`};
  }
  if(Array.isArray(report.passed)&&Array.isArray(report.errors)&&report.method?.includes('actual WebGL context loss')){
    return {status:report.errors.length?'failed':report.passed.length===3?'passed':'partial',
      detail:`${report.passed.length}/3 fault scenarios, ${report.errors.length} errors`};
  }
  // Keep other report shapes visible without interpreting undeclared counters.
  return {status:issueCount(report)?'failed':'recorded',detail:'Additional evidence present, inspect source report for its exact checks.'};
}
for(const [name,path] of entries){
  try{
    const report=JSON.parse(await readFile(path,'utf8'));
    reportRows.push({name,path,...summarize(report)});
  }catch(err){
    reportRows.push({name,path,status:err.code==='ENOENT'?'missing':'unreadable',detail:err.code==='ENOENT'?'No report file.':String(err.message)});
  }
}
const counts=Object.fromEntries(['passed','failed','partial','recorded','missing','unreadable'].map(k=>[k,reportRows.filter(v=>v.status===k).length]));
const summary={method:'Summary of recorded QA files. No real-device performance gate is inferred.',counts,realDeviceGate:'not assessed by this script',reports:reportRows};
await mkdir(destination,{recursive:true});
await writeFile(resolve(destination,'summary.json'),JSON.stringify(summary,null,2));
const esc=v=>String(v).replaceAll('|','\\|').replaceAll('\n',' ');
const md=[
  '# S-15 검증 자료 요약','','실제 저장된 검증 보고서만 집계했다. 실기기 릴리스 게이트는 별도 검증 대상이다.','',
  '| 검사 | 결과 | 확인된 범위 | 근거 파일 |','|---|---|---|---|',
  ...reportRows.map(r=>`| ${esc(r.name)} | ${r.status} | ${esc(r.detail)} | \`${esc(r.path)}\` |`),
  '',`보고서 집계 — 통과 ${counts.passed}, 실패 ${counts.failed}, 부분 ${counts.partial}, 기록 ${counts.recorded}, 미수집 ${counts.missing}, 읽기 오류 ${counts.unreadable}.`,''
].join('\n');
await writeFile(resolve(destination,'checks.md'),md);
console.log(md);
if(counts.failed||counts.unreadable||(process.env.QA_STRICT==='1'&&(counts.missing||counts.partial||counts.recorded)))process.exitCode=1;
