const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert=require('node:assert/strict');
// Run against a Vite DEV server (raw TS imports), in a fresh browser context.
// The fixture photographs and callbacks test only preview/journal persistence.
// Real navigation and geometry are covered by kuiper-continuous-flight-qa.cjs.
const fixture=`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0"></head><body>
<div id="ui"><div id="kuiper-optics-slot"></div></div><div id="exploration-host" hidden></div>
<script type="module">
import { createKuiperNativeUI } from '/src/exploration/kuiper-native-ui.ts';
import { mountExploration } from '/src/exploration/mount.tsx';
import { listObservations, listConclusions, saveObservation } from '/src/exploration/journal.ts';
import { DEFAULT_SETTINGS } from '/src/exploration/catalog.ts';
const host=document.querySelector('#exploration-host');
const root=document.querySelector('#ui');
let oldOpen=indexedDB.open;
window.failStorage=false;
indexedDB.open=function(...args){if(window.failStorage)throw Error('fixture storage failure');return oldOpen.apply(this,args)};
const blobs=Object.fromEntries(await Promise.all(['end','side'].map(async view=>[view,await fetch('/exploration/kuiper/previews/arrokoth-'+view+'.png').then(r=>r.blob())])));
let captureNumber=0,currentView='end',sessionId='test-voyage',persistentCompleted=null,ids=[],pause=false,back;
const stats={captures:0,saves:0,retries:0,conclusions:0,closed:0,pause:[]};
function evidence(view){return {view,axisAlignment:view==='end'?1:0,centerSeparationOverWidth:view==='end'?0:.7,frameValid:true,cameraPosition:[0,0,1],frameRatio:.5,margins:[.25,.25,.25,.25]};}
function record(view,native,id) {
return {id,createdAt:new Date().toISOString(),bodyId:'arrokoth',featureId:'arrokoth_'+view,instrument:'optical',world:{bodyId:'arrokoth',featureId:'arrokoth_'+view,ship:[0,0,1],camera:[0,0,1],center:[0,0,0],sun:[2,3,4],surfaceDistance:.5,radius:.5,time:1,aimed:true,visible:true,mode:1,region:view,available:true,viewKind:native?'flight':'fixed'},settings:{...DEFAULT_SETTINGS},measurement:{title:view,kind:'education_model',summary:'UI fixture',unit:'',labels:[],values:[],sourceIds:['arrokoth-nh'],details:[],scenario:'arrokoth-shape-v1',quality:'valid',arrokoth:{...evidence(view),modelVersion:'arrokoth-v1',captureMode:native?'webgl':'preset-image',...(native?{navigationMode:'continuous-flight',navigationSessionId:sessionId}:{})}},photo:blobs[view],evidenceIds:[]}
}
function update(){ui.update({active:true,mode:1,eligible:true,assessment:{evidence:evidence(currentView),reason:'촬영 가능'},progress:ids.length,completed:persistentCompleted!==null,persistent:persistentCompleted??false,sessionId});}
const ui=createKuiperNativeUI({
 onEnterCockpit(){},onCapture:async()=>{stats.captures++;return {observation:record(currentView,true,'fixture-'+(++captureNumber)),reason:''}},
 onPauseChange(value){stats.pause.push(value);pause=value;},onFocusFlight(){},
 onPhotoSaved(row,persistent){stats.saves++;ids.push(row.id); update()},
 onOpenJournal(){host.hidden=false;root.hidden=true;back=mountExploration(host,{initialActivityId:'kuiper-journal',kuiperFlight:{photoIds:[...ids],completed:persistentCompleted!==null,persistent:persistentCompleted??false,onConclusion(recordIds,persistent){stats.conclusions++;persistentCompleted=persistent;return true},onRecordRetry(row,persistent){stats.retries++}},onBack(){back();host.hidden=true;root.hidden=false;stats.closed++;update()}})}
});
window.test={stats,view(view){currentView=view;update()},get pause(){return pause},get persistentCompleted(){return persistentCompleted},seedOld:async()=>{await saveObservation(record('end',false,'old-end'));await saveObservation(record('side',false,'old-side'))},db:async()=>({records:(await listObservations()).map(r=>({id:r.id,photo:r.photo?.size,origin:r.measurement.arrokoth.navigationMode})),conclusions:await listConclusions()}),update};
update();
</script></body></html>`;
const url=new URL('/kuiper-ui-fixture.html',process.env.QA_URL || 'http://127.0.0.1:5173/').href;
(async()=>{const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox']});
try{
 const page=await browser.newPage({viewport:{width:390,height:844}});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route(url,route=>route.fulfill({contentType:'text/html; charset=utf-8',body:fixture}));
 await page.goto(url);await page.waitForFunction(()=>!!window.test);
 await page.evaluate(()=>test.seedOld());
 // Old records exist, but current voyage has no selected pair.
 await page.locator('#kuiper-native-journal').click();await page.getByRole('heading',{name:'관측일지 · 점 하나의 정체'}).waitFor();
 await page.getByText('고정 관측점 · 모형 이미지',{exact:true}).first().waitFor();
 assert.equal(await page.locator('.kuiper-gallery [aria-pressed=true]').count(),0);
 assert.ok((await page.locator('.kuiper-voyage-progress').textContent()).includes('0/2'));
 await page.getByRole('button',{name:'비행으로 돌아가기',exact:true}).click();
 await page.locator('#kuiper-native-optical').click();
 await page.locator('#kuiper-native-shutter').click();
 await page.locator('dialog.kuiper-native-preview[open]').waitFor();
 assert.equal(await page.evaluate(()=>test.pause),true);
 assert.equal((await page.evaluate(()=>test.db())).records.length,2);
 await page.locator('[data-action=exit]').click();
 await page.getByRole('button',{name:'저장하지 않고 나가기',exact:true}).click();
 await page.locator('dialog.kuiper-native-preview[open]').waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>test.pause),false);
 assert.equal((await page.evaluate(()=>test.db())).records.length,2);
 // First direct photo persists, not the discarded shutter.
 await page.locator('#kuiper-native-optical').click();await page.locator('#kuiper-native-shutter').click();await page.getByRole('button',{name:'일지에 저장',exact:true}).click();
 await page.getByText('일지에 저장됨',{exact:true}).waitFor();
 assert.equal((await page.evaluate(()=>test.db())).records.filter(r=>r.origin==='continuous-flight').length,1);
 // Force DB failure for second photo and verify it is retained in session.
 await page.evaluate(()=>{window.failStorage=true;test.view('side')});
 await page.locator('#kuiper-native-shutter').click();await page.getByRole('button',{name:'일지에 저장',exact:true}).click();
 await page.getByText('이 탭에 임시 보관 · 일지에서 저장 다시 시도',{exact:true}).waitFor();
 await page.locator('#kuiper-native-journal').click();await page.getByText('직접 비행 · 교육용 확대 모형',{exact:true}).first().waitFor();
 assert.equal(await page.locator('.kuiper-gallery [aria-pressed=true]').count(),2);
 assert.equal(await page.locator('.kuiper-this-voyage').count(),2);
 await page.getByRole('button',{name:'옆에서 찍은 사진. 두 불룩한 부분 사이가 잘록하게 이어져 있어요.',exact:true}).click();
 await page.getByRole('button',{name:'결론 저장',exact:true}).click();
 await page.getByText('미션 완료 · 이 탭에 임시 보관',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>test.persistentCompleted),false);
 // Retry exact temporary ID, course conclusion should persist with it.
 await page.evaluate(()=>{window.failStorage=false});
 await page.getByRole('button',{name:'임시 보관 · 저장 다시 시도',exact:true}).click();
 await page.getByText('미션 완료 · 근거와 결론 저장됨',{exact:true}).waitFor();
 assert.equal(await page.evaluate(()=>test.persistentCompleted),true);
 assert.ok((await page.locator('.kuiper-voyage-progress').textContent()).includes('이번 비행 완료'));
 await page.getByRole('button',{name:'비행으로 돌아가기',exact:true}).click();
 await page.locator('#kuiper-native-journal').click();await page.getByText('직접 비행 · 교육용 확대 모형',{exact:true}).first().waitFor();
 assert.ok((await page.locator('.kuiper-voyage-progress').textContent()).includes('이번 비행 완료'));
 await page.getByRole('button',{name:'비행으로 돌아가기',exact:true}).click();
 const final=await page.evaluate(()=>test.db());assert.equal(final.records.length,4);assert.equal(final.conclusions[0].recordIds.length,2);
 await page.reload();await page.waitForFunction(()=>!!window.test);const loaded=await page.evaluate(()=>test.db());assert.equal(loaded.records.length,4);assert.equal(loaded.conclusions.length,1);
 await page.locator('#kuiper-native-journal').click();await page.getByText('직접 비행 · 교육용 확대 모형',{exact:true}).first().waitFor();
 assert.ok((await page.locator('.kuiper-voyage-progress').textContent()).includes('0/2'));assert.equal(await page.locator('.kuiper-gallery [aria-pressed=true]').count(),0);
 assert.deepEqual(errors,[]);
 console.log(JSON.stringify({status:'PASS',oldRecords:2,discardedPreview:true,sessionFallback:true,temporaryConclusionRecovered:true,oldPhotoReload:true,newVoyageNotCounted:true,photoIds:loaded.records.map(r=>r.id),conclusion:loaded.conclusions[0].recordIds,errors},null,2));
}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
