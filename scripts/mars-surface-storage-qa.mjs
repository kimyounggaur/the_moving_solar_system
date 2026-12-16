// Real IndexedDB checks of the v2 migration, v3 transactions and concurrent tabs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const origin = process.env.QA_URL || 'http://127.0.0.1:4199';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage']
});
const context = await browser.newContext();
async function openTab() {
  const page=await context.newPage();
  await page.route(origin+'/mars-storage-qa',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>IndexedDB QA</title>'}));
  await page.goto(origin+'/mars-storage-qa');
  await page.evaluate(async()=>{
    const storage=await import('/src/exploration/mars-surface/storage.ts');
    const journal=await import('/src/exploration/journal.ts');
    const tools=await import('/src/exploration/mars-surface/instruments.ts');
    const {DEFAULT_SETTINGS}=await import('/src/exploration/catalog.ts');
    window.qa={storage,journal,tools,settings:DEFAULT_SETTINGS,
      world:{bodyId:'mars',featureId:null,ship:[1,0,0],camera:[1,0,0],center:[0,0,0],sun:[10,0,0],surfaceDistance:1,radius:.07,time:0,aimed:false,visible:true,available:true,mode:1,region:'surface'},
      block(){this.original=Object.getOwnPropertyDescriptor(IDBFactory.prototype,'open');Object.defineProperty(IDBFactory.prototype,'open',{configurable:true,value(){throw new DOMException('Storage blocked in QA','SecurityError')}});},
      restore(){Object.defineProperty(IDBFactory.prototype,'open',this.original);},
      draft(runId,kind){
        const ctx={runId,mapId:'jezero-classroom',mapVersion:1,poseM:[32,0,60],headingDeg:90,origin:'simulation'};
        const draft=this.storage.newSurfaceDraft(runId,kind);
        if(kind==='opticalPhoto'){
          const result=this.tools.createPhoto(ctx,[1,1],[1,0,0],45,'A');
          return {...draft,result:{...result,annotation:{start:[.25,.4],end:[.65,.7]}},photo:new Blob([Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+W3XcAAAAASUVORK5CYII='), c=>c.charCodeAt(0))],{type:'image/png'})};
        }
        if(kind==='rockPair'){
          const first=this.tools.addRockTarget(ctx,null,'B-light',[53,0,45]);
          return {...draft,result:this.tools.addRockTarget(ctx,first,'B-dark',[53,0,45])};
        }
        return {...draft,result:this.tools.createRadar(ctx)};
      },
      observation(d){return this.storage.makeSurfaceObservation({id:d.id,result:d.result,photo:d.photo,world:this.world,settings:this.settings});},
    };
  });
  return page;
}
const page=await openTab();
try {
  // An older browser profile contains an observation and a fixed-choice conclusion.
  await page.evaluate(async()=>{
    const {world,settings}=window.qa;
    const db=await new Promise((resolve,reject)=>{
      const request=indexedDB.open('solar-exploration',2);
      request.onupgradeneeded=()=>{
        const db=request.result;
        db.createObjectStore('observations',{keyPath:'id'}).put({id:'legacy',createdAt:'2026-12-01T00:00:00Z',bodyId:'mars',featureId:null,instrument:'optical',world,settings,measurement:{title:'legacy',kind:'education_model',summary:'legacy',unit:'',labels:[],values:[],sourceIds:[],details:[],scenario:'legacy'},note:'old note',evidenceIds:[]});
        db.createObjectStore('conclusions',{keyPath:'id'}).put({id:'rings',recordIds:['legacy'],answer:0,explanation:'legacy conclusion',completed:true,updatedAt:'2026-12-01'});
      };
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    });db.close();
  });
  const migration=await page.evaluate(async()=>{
    const {storage,journal}=window.qa;
    const old={id:'legacy-run',mapId:'jezero-classroom',mapVersion:1,mode:'guided',poseM:[12,0,74],
      headingDeg:59.5,camera:'mast',goal:'B',revision:7,updatedAt:'2026-12-09T00:00:00Z'};
    const oldDraft={id:'legacy-draft',runId:old.id,kind:'rockPair',revision:2,updatedAt:old.updatedAt};
    const oldData=window.qa.draft(old.id,'rockPair');
    const oldRecord=window.qa.observation(oldData);
    delete oldRecord.measurement.surface;
    oldRecord.measurement.marsSurface=oldData.result;
    oldRecord.sourceCatalogVersion='2026-12-09.mars-surface-v1';
    await journal.transact(['surfaceRuns','surfaceDrafts','observations'],'readwrite',tx=>{
      tx.objectStore('surfaceRuns').put(old);
      tx.objectStore('surfaceDrafts').put(oldDraft);
      tx.objectStore('observations').put(oldRecord);
    });
    const restored=(await storage.listSurfaceRuns()).find(r=>r.id===old.id);
    const [draft]=await storage.listSurfaceDrafts(old.id);
    const record=(await journal.listObservations()).find(r=>r.id===oldRecord.id);
    const read=()=>journal.transact(['surfaceRuns'],'readonly',(tx,receive)=>{
      const req=tx.objectStore('surfaceRuns').get(old.id);
      req.onsuccess=()=>receive(req.result);
    });
    const untouched=await read();
    const resumed=await storage.saveSurfaceRun({...restored,headingDeg:125});
    const durable=await read();
    return {restored,untouched,draft,record,resumed,durable};
  });
  assert.equal(migration.untouched.schema,undefined);
  assert.equal(migration.restored.schema,2);
  assert.equal(migration.restored.siteId,'jezero-classroom');
  assert.equal(migration.restored.vehicle,'wheeled');
  assert.equal(migration.draft.bodyId,'mars');
  assert.equal(migration.record.measurement.surface.result.kind,'rockPair');
  assert.equal(migration.record.sourceCatalogVersion,'2026-12-09.mars-surface-v1');
  assert.ok(migration.resumed.persistent);
  assert.equal(migration.durable.schema,2);
  assert.equal(migration.durable.revision,8);
  assert.equal(migration.durable.headingDeg,125);
  assert.equal(migration.durable.goal,'B');
  const initial=await page.evaluate(async()=>{
    const {storage,journal}=window.qa;
    const legacy=(await journal.listObservations()).find(r=>r.id==='legacy');
    const conclusions=await journal.listConclusions();
    const run=storage.createSurfaceRun({mapId:'jezero-classroom',mapVersion:1,mode:'guided',poseM:[12,0,74],headingDeg:90,camera:'rear',goal:'A'});
    const status=await storage.saveSurfaceRun(run);
    return {legacy,conclusions,run:{...run,revision:status.revision},status};
  });
  assert.equal(initial.legacy.note,'old note');
  assert.equal(initial.conclusions[0].explanation,'legacy conclusion');
  assert.equal(initial.status.persistent,true);
  let run=initial.run;
  const second=await openTab();
  const statuses=await Promise.all([
    page.evaluate(run=>window.qa.storage.saveSurfaceRun({...run,headingDeg:15}),run),
    second.evaluate(run=>window.qa.storage.saveSurfaceRun({...run,headingDeg:25}),run),
  ]);
  assert.equal(statuses.filter(s=>s.persistent).length,1);
  assert.equal(statuses.filter(s=>s.conflict).length,1);
  run=(await page.evaluate(()=>window.qa.storage.listSurfaceRuns())).find(x=>x.id===run.id);
  const first=await page.evaluate(async run=>{
    const qa=window.qa;
    const draft=qa.draft(run.id,'opticalPhoto');
    const saved=await qa.storage.saveSurfaceDraft(draft);
    const persisted={...draft,revision:saved.revision};
    qa.block();
    const failed=await qa.storage.commitSurfaceObservation(persisted,qa.observation(persisted),run);
    const pending=(await qa.storage.listSurfaceDrafts(run.id))[0];
    const visible=(await qa.journal.listObservations()).some(r=>r.id===draft.id);
    qa.restore();
    const retried=await qa.storage.commitSurfaceObservation(persisted,qa.observation(persisted),run);
    const duplicate=await qa.storage.commitSurfaceObservation(persisted,qa.observation(persisted),run);
    const late=await qa.storage.saveSurfaceDraft(persisted);
    const rows=await qa.journal.listObservations();
    const records=rows.filter(r=>r.id===draft.id);
    return {saved,failed,pending:{id:pending.id,size:pending.photo?.size},visible,retried,duplicate,late,
      rows:records.map(r=>({id:r.id,photoSize:r.photo?.size,annotation:r.measurement.marsSurface.annotation})),
      drafts:(await qa.storage.listSurfaceDrafts(run.id)).length};
  },run);
  assert(first.saved.persistent);
  assert.equal(first.failed.persistent,false);
  assert(first.pending.size);
  assert.equal(first.visible,false);
  assert(first.retried.persistent&&first.duplicate.persistent);
  assert.equal(first.duplicate.revision,first.retried.revision);
  assert(first.late.conflict);
  assert.equal(first.rows.length,1);
  assert(first.rows[0].photoSize);
  assert.equal(first.drafts,0);
  run={...run,revision:first.retried.revision};
  const submitted=await page.evaluate(async ({run,photoId})=>{
    const qa=window.qa;
    const draft=qa.draft(run.id,'rockPair');
    const status=await qa.storage.commitSurfaceObservation(draft,qa.observation(draft),run);
    const next={...run,revision:status.revision};
    const input={recordIds:[photoId,draft.id],citedRecordId:photoId,observed:'줄을 보았다.',interpretation:'층이 쌓였을 가능성이 있다.'};
    const rows=await qa.journal.listObservations();
    const valid=qa.storage.validateSurfaceConclusion(input,rows,next);
    const invalid=qa.storage.validateSurfaceConclusion({...input,recordIds:[photoId,photoId]},rows,next);
    const wrongRun=qa.storage.validateSurfaceConclusion(input,rows,{...next,id:'other-run'});
    const conclusion=await qa.storage.submitSurfaceConclusion(next,input);
    const later=await qa.storage.saveSurfaceRun({...next,revision:conclusion.revision,headingDeg:180});
    return {status,valid,invalid,wrongRun,conclusion,later,ids:[photoId,draft.id]};
  },{run,photoId:first.rows[0].id});
  assert(submitted.status.persistent);
  assert(submitted.valid.ok);
  assert(!submitted.invalid.ok&&!submitted.wrongRun.ok);
  assert(submitted.conclusion.persistent&&submitted.later.persistent);
  // Independent tab reads saved conclusion after later autosave and legacy records remain.
  const after=await second.evaluate(async()=>({runs:await window.qa.storage.listSurfaceRuns(),records:(await window.qa.journal.listObservations()).map(r=>({id:r.id,kind:r.measurement.marsSurface?.kind,photoSize:r.photo?.size,note:r.note}))}));
  assert.deepEqual(after.runs.find(r=>r.id===run.id).conclusion.recordIds,submitted.ids);
  assert.equal(after.records.find(r=>r.id==='legacy').note,'old note');
  assert.equal(after.records.find(r=>r.id===submitted.ids[0]).photoSize,first.rows[0].photoSize);
  // A generic metadata-only retry cannot discard a temporary surface photograph.
  const protectedPhoto=await page.evaluate(async run=>{
    const qa=window.qa,draft=qa.draft(run.id,'opticalPhoto'),record=qa.observation(draft);
    qa.block();
    const save=await qa.journal.saveObservation(record);
    const stripped=await qa.journal.retryObservation(record.id,true);
    const retained=(await qa.journal.listObservations()).find(r=>r.id===record.id)?.photo?.size;
    qa.restore();
    return {save,stripped,retained};
  },run);
  assert(!protectedPhoto.save.persistent&&!protectedPhoto.stripped.persistent&&protectedPhoto.retained);
  const pairs=await page.evaluate(async ({run,ids})=>{
    const qa=window.qa;
    const records=await qa.journal.listObservations();
    const draft=qa.draft(run.id,'radarLine');
    const partial=qa.tools.addRadarSegment(draft.result,{x:71,z:42},{x:81,z:42});
    const complete=qa.tools.addRadarSegment(partial,{x:81,z:42},{x:91,z:42});
    const radarRecord=qa.observation({...draft,result:complete});
    const partialRecord=qa.observation({...draft,id:'partial-line',result:partial});
    const noAnnotation=records.find(r=>r.id===ids[0]);
    const noAnnotationRecord={...noAnnotation,id:'unannotated',measurement:{...noAnnotation.measurement,marsSurface:{...noAnnotation.measurement.marsSurface,annotation:null}}};
    const test=(recordIds,all)=>qa.storage.validateSurfaceConclusion({recordIds,citedRecordId:recordIds[0],observed:'본 것',interpretation:'가능성'},all,run).ok;
    return {
      ac:test([ids[0],radarRecord.id],[...records,radarRecord]),
      bc:test([ids[1],radarRecord.id],[...records,radarRecord]),
      partial:test([ids[0],partialRecord.id],[...records,partialRecord]),
      duplicate:test([ids[0],noAnnotationRecord.id],[...records,noAnnotationRecord]),
      unannotated:test([ids[1],noAnnotationRecord.id],[...records,noAnnotationRecord]),
      temporaryReference:test(['missing-storage',ids[1]],records),
    };
  },{run,ids:submitted.ids});
  assert(pairs.ac&&pairs.bc&&!pairs.partial&&!pairs.duplicate&&!pairs.unannotated&&!pairs.temporaryReference);
  const surfaceV2=await second.evaluate(async()=>{
    const {journal}=window.qa;
    const {createExpedition,loadExpedition,loadProgress,saveExpedition}=await import('/src/surface/ui/persistence.ts');
    const {findSurfaceSite}=await import('/src/surface/cards/index.ts');
    const moon=findSurfaceSite('moon'),mars=findSurfaceSite('mars','jezero-real');
    const start=createExpedition('moon',moon.id,'wheeled');
    const sample={kind:'dust',taskId:'dust',value:2.45,condition:2,unit:'m',title:'흙',summary:'달 흙 던지기'};
    const first=await saveExpedition({...start,elapsed:24},sample);
    const stale=await saveExpedition(start);
    window.qa.block();
    const failed=await saveExpedition({...first.run,elapsed:42},{...sample,kind:'delay',taskId:undefined});
    window.qa.restore();
    const retried=await saveExpedition(failed.run);
    const resume=await loadExpedition('moon',moon.id);
    const wrongSite=await loadExpedition('mars',mars.id);
    const progress=await loadProgress();
    const raw=await journal.transact(['observations'],'readonly',(tx,receive)=>{
      const req=tx.objectStore('observations').getAll();
      req.onsuccess=()=>receive(req.result);
    });
    return {ok:first.persistent,conflict:stale.conflict,failed:failed.persistent,retried:retried.persistent,
      elapsed:resume.elapsed,wrongSite,progress,moon:raw.filter(r=>r.bodyId==='moon'),
      mars:raw.filter(r=>r.bodyId==='mars'&&r.measurement.surface)};
  });
  assert.ok(surfaceV2.ok&&surfaceV2.conflict&&!surfaceV2.failed&&surfaceV2.retried);
  assert.equal(surfaceV2.elapsed,42);
  assert.equal(surfaceV2.wrongSite,undefined);
  assert.equal(surfaceV2.progress.moon,1);
  assert.equal(surfaceV2.moon.length,2);
  assert.equal(surfaceV2.mars.length,2);
  assert.ok([...surfaceV2.moon,...surfaceV2.mars].every(row=>row.measurement.surface.schema===2&&
    row.sourceCatalogVersion==='2026-12-16.surface-v2'&&!row.measurement.marsSurface));
  console.log(JSON.stringify({passed:true,migration:true,surfaceRunV2:true,expeditionRetry:true,twoTabRevision:true,atomicCommitAndRetry:true,lateAutosave:true,legacyPreservation:true,conclusion:true,allPairsAndInvalidEvidence:true,photoProtection:true},null,2));
} finally { await browser.close(); }
