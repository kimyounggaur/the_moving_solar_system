// Real IndexedDB test: two tabs on one origin and a temporary persistence failure.
// Run with a Vite development server (the QA imports source modules directly).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.QA_URL || 'http://127.0.0.1:4199';
const output = process.env.QA_OUTPUT_DIR || '/tmp/titan-rain-storage-qa';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog'],
});
const context = await browser.newContext();
const report = {date:new Date().toISOString(),browser:browser.version(),results:[]};

async function tab(blocked=false) {
  const page=await context.newPage();
  // A same-origin document without a running flight scene keeps this storage test
  // independent of GPU availability and unrelated UI work.
  await page.route(origin+'/titan-storage-qa',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>IndexedDB QA</title>'}));
  await page.goto(origin+'/titan-storage-qa');
  await page.evaluate(async blocked=>{
    const journal = await import('/src/exploration/journal.ts');
    const model = await import('/src/exploration/titanRain.ts');
    const { measureTitanRain } = await import('/src/exploration/instruments.ts');
    const { DEFAULT_SETTINGS } = await import('/src/exploration/catalog.ts');
    const original = Object.getOwnPropertyDescriptor(IDBFactory.prototype,'open');
    if(blocked) Object.defineProperty(IDBFactory.prototype,'open',{configurable:true,value(){throw new DOMException('Storage disabled in QA','SecurityError')}});
    window.qaRestore = () => Object.defineProperty(IDBFactory.prototype,'open',original);
    window.qaJournal = journal;
    window.qaMake = ({comparisonId,renderMode,createdAt}) => {
      const data = {
        modelVersion:model.TITAN_MODEL_VERSION,comparisonId,terrainId:model.TITAN_TERRAIN_ID,cameraPreset:model.TITAN_CAMERA_PRESET,
        eventTimeSec:model.TITAN_COMPARE_TIME,channel:'radar',scale:'relative-return-0-1',samples:model.titanRadarSamples(),renderMode,
      };
      const measurement = measureTitanRain(data);
      if (!measurement) throw Error('Titan measurement fixture unexpectedly invalid');
      return {
        id:model.titanRecordId(comparisonId,'radar'),bodyId:'titan',featureId:'watershed',instrument:'radar',createdAt,settings:DEFAULT_SETTINGS,measurement,evidenceIds:[],
        world:{bodyId:'titan',featureId:null,ship:[1,0,0],camera:[1,0,0],center:[0,0,0],sun:[10,0,0],surfaceDistance:1,radius:.05,time:renderMode==='2d'?2:3,aimed:false,visible:true,available:false,mode:1,region:'surface'},
      };
    };
  },blocked);
  return page;
}
const save = (page,options) => page.evaluate(async options=>window.qaJournal.saveObservation(window.qaMake(options)),options);
const list = page => page.evaluate(()=>window.qaJournal.listObservations());

try {
  const first=await tab(true),second=await tab();
  const a={comparisonId:'pending-vs-durable',renderMode:'2d',createdAt:'2026-12-02T00:00:00Z'};
  const b={...a,renderMode:'webgl',createdAt:'2026-12-02T00:00:01Z'};
  const id=await first.evaluate(options=>window.qaMake(options).id,a);
  assert.equal((await save(first,a)).persistent,false);
  await first.evaluate(async id=>{
    await window.qaJournal.updateObservationNote(id,'타이탄의 액체');
    await window.qaJournal.linkObservationSource(id,'titan-ontario-vims');
  },id);
  assert.equal((await save(second,b)).persistent,true);
  await second.evaluate(id=>window.qaJournal.linkObservationSource(id,'titan-river-radar'),id);
  const durable=(await list(second)).find(r=>r.id===id);
  await first.evaluate(()=>window.qaRestore());
  assert.equal(await first.evaluate(async id=>(await window.qaJournal.retryObservation(id)).persistent,id),true);
  for(const rows of await Promise.all([list(first),list(second)])) {
    const found=rows.filter(r=>r.id===id);
    assert.equal(found.length,1);
    assert.deepEqual(found[0].measurement,durable.measurement);
    assert.deepEqual(found[0].world,durable.world);
    assert.equal(found[0].createdAt,durable.createdAt);
    assert.equal(found[0].note,'타이탄의 액체');
    assert.deepEqual(new Set(found[0].evidenceIds),new Set(['titan-ontario-vims','titan-river-radar']));
  }
  report.results.push({name:'pending-retry-does-not-replace-durable-snapshot',passed:true});
  const common={...a,comparisonId:'concurrent'};
  const both=await Promise.all([save(first,common),save(second,{...b,comparisonId:common.comparisonId})]);
  assert(both.every(status=>status.persistent));
  const left=(await list(first)).filter(r=>r.measurement.titanRain.comparisonId===common.comparisonId);
  const right=(await list(second)).filter(r=>r.measurement.titanRain.comparisonId===common.comparisonId);
  assert.equal(left.length,1);
  assert.deepEqual(left,right);
  report.results.push({name:'two-tabs-one-record-for-the-same-channel',passed:true});
  report.passed=true;
} catch(error) {
  report.passed=false;
  report.error=String(error.stack||error);
  process.exitCode=1;
} finally {
  await browser.close();
  await mkdir(output,{recursive:true});
  await writeFile(output+'/report.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
}
