// Real application acceptance checks. Run against npm run preview.
// QA_URL=http://127.0.0.1:4196 PLAYWRIGHT_MODULE=/path/to/playwright \\
// CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/jupiter-system-browser-qa.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { selectExplorationTool } from './panel-qa-controls.mjs';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = (process.env.QA_URL || 'http://127.0.0.1:4196').replace(/\/$/, '');
const output = process.env.QA_OUTPUT_DIR || '/tmp/jupiter-system-browser';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
await mkdir(output, {recursive:true});
const report = { date:new Date().toISOString(), browser:browser.version(), renderer:'ANGLE SwiftShader', viewport:[1280,720], results:{}, errors:[], expectedAssetErrors:[] };
const context = await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'});
await context.addInitScript(() => {
  localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({seen:true}));
  localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({enabled:false,volume:0}));
});
let page=await context.newPage();
const by = (id,p=page)=>p.getByTestId(id);
const screen=()=>by('jovian-screen');
const button=(name,scope=screen())=>scope.getByRole('button',{name,exact:typeof name==='string'});
const pick=(p=page)=>p.getByTestId('exploration-screen').getByRole('combobox',{name:'천체 선택'});
const visible=(loc,timeout=30000)=>loc.waitFor({state:'visible',timeout});
async function eventually(fn,expected,timeout=20000,label='condition') {
  let value; const deadline=Date.now()+timeout;
  do {value=await fn();if(value===expected)return;await new Promise(resolve=>setTimeout(resolve,100));} while(Date.now()<deadline);
  assert.equal(value,expected,label);
}
const attr=(loc,key,value,timeout)=>eventually(()=>loc.getAttribute(key),String(value),timeout,key);
const focused=loc=>eventually(()=>loc.evaluate(el=>document.activeElement===el),true,20000,'restored focus');
const disabled=loc=>eventually(()=>loc.isDisabled(),true);
const text=(loc,pattern)=>eventually(async()=>pattern.test(await loc.innerText()),true,20000,String(pattern));
const snap=async(name,p=page)=>{if(process.env.QA_SHOTS==='1')await p.screenshot({path:join(output,name+'.png'),animations:'disabled'});};
function watch(p) {
  p.setDefaultTimeout(30000);
  p.on('pageerror',error=>report.errors.push(error.message));
  p.on('console',message=>{if(message.type()==='error'&&/THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(message.text()))report.errors.push(message.text());});
  p.on('response',res=>{
    if(res.status()<400||new URL(res.url()).origin!==new URL(base).origin)return;
    if(res.status()===503&&blockedMap&&new URL(res.url()).pathname==='/assets/system/tex/jupiter.webp')report.expectedAssetErrors.push(res.url());
    else report.errors.push(res.status()+' '+res.url());
  });
}
let blockedMap=false;
watch(page);
async function check(id,fn) {
  const started=Date.now();
  try{await fn();report.results[id]={status:'pass',seconds:(Date.now()-started)/1000};console.log(id,'pass');}
  catch(error){report.results[id]={status:'fail',error:error.message,seconds:(Date.now()-started)/1000};console.log(id,'fail',error.message.split('\n')[0]);await snap(id+'-failure').catch(()=>{});}
}
async function start(native=true) {
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:90000});
  await page.locator(native?'#introGo':'#intro-exploration').click({timeout:90000});
  if(native){await page.locator('#intro').waitFor({state:'hidden',timeout:90000});await page.waitForFunction(()=>window.__SCENE_READY__,null,{timeout:90000});}
  else await attr(by('exploration-screen'),'data-ready','true',90000);
}
async function openNative(id='jupiter') {
  await page.evaluate(id=>window.__select(id),id);await visible(page.locator('#jovian-open'));
  await page.locator('#jovian-open').click();await visible(screen());
}
async function closeJovian() {
  for(let i=0;i<3&&await screen().isVisible();i++){
    await page.keyboard.press('Escape');await page.waitForTimeout(100);
  }
  await screen().waitFor({state:'hidden'});
}
async function tab(view){await by('jovian-tab-'+view).click();await attr(screen(),'data-view',view);}
async function journal(mission) {
  await by('jovian-journal-open').click();await attr(screen(),'data-view','journal');
  await by('jovian-mission-'+mission).click();
}
async function record(name='기록',scope=screen()){
  await button(name,scope).click();await text(by('jovian-notice'),/일지에 저장됨/);
  await eventually(()=>by('jovian-back').isEnabled(),true);
}
const chosen=()=>page.locator('[data-testid="jovian-record-pick"][aria-pressed="true"]');
async function chooseEvidence(strings){
  while(await chosen().count())await chosen().first().click();
  for(const str of strings){
    const available=by('jovian-record-pick').and(page.locator('[aria-pressed="false"]'));
    const exact=available.filter({has:page.getByText(str,{exact:true})});
    await ((await exact.count())?exact.first():available.filter({hasText:str}).first()).click();
  }
  assert.equal(await chosen().count(),2);
}
async function conclude(){
  assert.equal(await chosen().count(),2);
  await by('jovian-answer-1').check();
  await by('jovian-explanation').fill('두 기록의 관측값이 달라지는 까닭을 비교했어요.');
  await by('jovian-save-conclusion').click();await visible(by('jovian-conclusion'));await text(by('jovian-conclusion'),/미션 완료/);
}
async function dimensions(){
  const actual=await screen().evaluate(el=>({width:el.scrollWidth,viewport:innerWidth,btn:Math.min(...[...el.querySelectorAll('button')].filter(btn=>btn.getBoundingClientRect().width>0&&btn.getBoundingClientRect().height>0).map(btn=>btn.getBoundingClientRect().height))}));
  assert.ok(actual.width<=actual.viewport+1,JSON.stringify(actual));assert.ok(actual.btn>=43.5,JSON.stringify(actual));
}
async function slider(scope,label,value){const range=scope.getByRole('slider',{name:new RegExp('^'+label)});await range.fill(String(value));await eventually(()=>range.inputValue().then(Number),value);}
async function observe(day,save=false){
  await slider(by('jovian-light'),'지구의 자리',day);await button('이오가 나오는 순간 재기').click();
  await attr(by('jovian-light'),'data-phase','done',45000);
  if(save)await record();
}
async function rows(store) {
  return page.evaluate(store=>new Promise((resolve,reject)=>{
    const open=indexedDB.open('solar-exploration');
    open.onerror=()=>reject(open.error);
    open.onsuccess=()=>{
      const db=open.result;
      const tx=db.transaction(store,'readonly');
      const request=tx.objectStore(store).getAll();
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);tx.oncomplete=()=>db.close();
    };
  }),store);
}
// The info panel opens in data-summary mode. Its activity button is the user route to the controls.
async function details(p=page){await p.evaluate(()=>window.__openInfo());await p.locator('#native-data-activities').click();}
async function fixed(p,t){await p.evaluate(t=>{window.__seek(t);window.__render();},t);}
const debug=p=>p.evaluate(()=>window.__dbgState().jupiterSystem);
async function toggle(p,label){await details(p);await p.getByRole('button',{name:new RegExp('^'+label+'(?: ·|$)')}).click();await p.evaluate(()=>window.__render());}
async function captureOpen(p){await p.goto(base+'/?capture&t=3&solar=off',{waitUntil:'domcontentloaded',timeout:90000});await p.waitForFunction(()=>window.__SCENE_READY__&&window.__views,undefined,{timeout:90000});}
async function chooseTool(tool){if(!await page.locator('.instrument-layer').isVisible())await by('open-instruments').click();await selectExplorationTool(page,tool);}

async function checkNativePanelRoute(){
  await details();assert.equal(await page.locator('#native-jovian-lessons button').count(),5);
  await page.locator('#native-jovian-lessons button[data-activity="jovian-light"]').click();
  await attr(screen(),'data-view','light');await closeJovian();
}
async function checkRingEvidence(){await journal('jupiter-ring-glow');await conclude();await chooseEvidence(['고리의 밝기 · 보는 각 10°','고리의 밝기 · 보는 각 90°']);await text(by('jovian-evidence-status'),/해를 마주 보고 본 기록/);await tab('ring');for(const n of [30,35,150]){await slider(by('jovian-ring'),'보는 각',n);await record();}await journal('jupiter-ring-glow');await chooseEvidence(['고리의 밝기 · 보는 각 30°','고리의 밝기 · 보는 각 150°']);await conclude();await chooseEvidence(['고리의 밝기 · 보는 각 35°','고리의 밝기 · 보는 각 150°']);await text(by('jovian-evidence-status'),/해를 등지고 본 기록/);}
async function checkRulebookSearch(){
  if(!await by('rulebook-dialog').isVisible())await by('jovian-rulebook-open').click();
  const terms=[
    ['목성계','갈릴레이 위성','세 위성의 박자','라플라스 공명','Laplace resonance','만나는 자리','바퀴 세기','박자 흐트러뜨리기','목성 쪽 표시','조석 고정','가니메데','칼리스토'],
    ['빛의 속도','뢰머','Roemer','이오의 식','위성의 그림자','그림자 길잡이','충','합','칼리스토의 그림자'],
    ['목성의 하루','구름으로 잰 하루','제트 기류','대적점 재기','적도의 띠','흐르는 띠','차등 자전','차등자전'],
    ['편평도','납작한 정도','적도 지름','극 지름','원과 견주기','하루 길이'],
    ['목성의 고리','먼지 고리','주 고리','메티스','아드라스테아','아말테아','테베','보는 각','고리 강조','고리 보기'],
  ];
  const search=by('rulebook-search'), content=by('rulebook-content');
  for(const [section,queries] of terms.entries()){
    for(const query of queries){
      await search.fill(query);
      const match=content.locator('.rb-search-result[data-chapter="jupiter-system"][data-section="'+section+'"]').first();
      await visible(match);
    }
  }
  for(const [query,chapter] of [['미션 18','missions'],['미션 19','missions'],['미션 20','missions'],['미션 21','missions'],['미션 22','missions'],['목성 자기장','jupiter-lesson'],['이오 화산','mars-io'],['워프','kuiper-navigation'],['DART','asteroid-belt']]){
    await search.fill(query);await visible(content.locator('.rb-search-result[data-chapter="'+chapter+'"]').first());
  }
  await search.fill('목성의 고리');
  await content.locator('.rb-search-result[data-chapter="jupiter-system"][data-section="4"]').first().click();
  await attr(by('rulebook-chapter-jupiter-system'),'aria-current','page');
  await by('rulebook-close').click();
}
const groups=new Set((process.env.QA_GROUPS||'all').split(','));
const groupCounts={all:48,flight:11,entry:1,ring:1,search:1};
for(const group of groups)assert.ok(Object.hasOwn(groupCounts,group),'unknown QA group '+group);
assert.ok(!groups.has('all')||groups.size===1);
try{
  if(groups.has('entry')){
    await start();await page.evaluate(()=>window.__select('jupiter'));
    await check('Q1-14',checkNativePanelRoute);
  }
  if(groups.has('ring')){
    await start();await openNative();await tab('ring');
    for(const label of ['해를 등짐','옆에서 봄','해를 마주 봄']){await button(label).click();await record();}
    await check('Q6-2',checkRingEvidence);
  }
  if(groups.has('search')){await start();await openNative();await check('Q8-6',checkRulebookSearch);}
  if(groups.has('all')){
  await start();
  await check('Q1-1',async()=>{
    for(const id of ['mercury','venus','earth','moon','mars','jupiter','io','europa','ganymede','callisto','saturn','uranus','neptune','sun']){
      await page.evaluate(id=>window.__select(id),id);
      assert.equal(await page.locator('#jovian-open').evaluate(el=>!el.hidden),['jupiter','io','europa','ganymede','callisto'].includes(id),id);
    }
  });
  await check('Q1-2',async()=>{await openNative();assert.equal((await screen().locator('h1').innerText()).trim(),'세 위성의 박자');await focused(screen().locator('h1'));await closeJovian();await focused(page.locator('#jovian-open'));});
  await openNative();
  await check('Q1-4',async()=>{
    await page.emulateMedia({reducedMotion:'no-preference'});
    await button('열 번째 만남까지').click();await attr(by('jovian-resonance'),'data-meetings','10',90000);
    await attr(by('jovian-resonance'),'data-spread','0');await attr(by('jovian-resonance'),'data-tight','60.0');
    await text(screen(),/열 번 모두 같은 자리에서 만났어요/);await text(screen(),/셋이 한쪽에 한 줄로 선 적이 없어요/);await record();await snap('locked');
  });
  await check('Q1-5',async()=>{
    await button('박자 흐트러뜨리기').click();await button('열 번째 만남까지').click();
    await attr(by('jovian-resonance'),'data-meetings','10',90000);await attr(by('jovian-resonance'),'data-spread','322');await attr(by('jovian-resonance'),'data-gap','38');await attr(by('jovian-resonance'),'data-tight','6.7');await text(screen(),/10\.6일째에 셋이 거의 한 줄로 섰어요/);await record();
  });
  await page.emulateMedia({reducedMotion:'reduce'});
  await check('Q1-6',async()=>{await button('실제 값').click();await button('10번째').click();await attr(by('jovian-resonance'),'data-days','33.49');await attr(by('jovian-resonance'),'data-spread','23');await record();});
  await check('Q1-7',async()=>{await journal('laplace-resonance');await conclude();await start();await openNative();await journal('laplace-resonance');await visible(by('jovian-conclusion'));});
  await check('Q1-8',async()=>{await chooseEvidence(['정확한 박자','실제 값']);await text(by('jovian-evidence-status'),/두 기록이 모두 박자가 맞을 때예요/);});
  await check('Q1-9',async()=>{await tab('resonance');await button('바퀴 세기').click();for(let i=0;i<8;i++)await button('한 단계').click();await attr(by('jovian-beat'),'data-step','8');await attr(by('jovian-beat'),'data-counts','4,2,1');await text(by('jovian-beat'),/이오 4바퀴 · 유로파 2바퀴 · 가니메데 1바퀴/);await button('유로파 2바퀴, 이오 4바퀴').click();await text(by('jovian-beat'),/정답!/);});
  await check('Q1-12',async()=>{
    for(const [width,height] of [[320,568],[390,844]]){
      await page.setViewportSize({width,height});await tab('resonance');await dimensions();await journal('laplace-resonance');await dimensions();await snap('mobile-'+width);
    }
    await page.setViewportSize({width:1280,height:720});await tab('resonance');
  });
  await check('Q1-13',async()=>{
    await tab('resonance');if(await button('만나는 자리').count())await button('만나는 자리').click();
    assert.equal(await button('재생').count(),0);assert.equal(await button('열 번째 만남까지').count(),0);
    await button('10번째').click();await attr(by('jovian-resonance'),'data-meetings','10');
  });
  await check('Q1-14',async()=>{await closeJovian();await checkNativePanelRoute();});
  if(!await screen().isVisible())await openNative();
  await tab('light');
  await check('Q3-1',async()=>{await observe(0,true);await text(by('jovian-light'),/예보한 시각에 보였어요/);await button('다섯 달 뒤').click();await button('이오가 나오는 순간 재기').click();await attr(by('jovian-light'),'data-phase','done');await attr(by('jovian-light'),'data-delay','875');await text(screen(),/예보보다 14분 35초 늦게 보였어요/);await record();const stored=(await rows('observations')).find(r=>r.measurement?.jupiterSystem?.lesson==='light'&&r.measurement.jupiterSystem.day===150);assert.equal(stored?.measurement.jupiterSystem.delaySeconds,874.9);await snap('light');});
  await check('Q3-2',async()=>{for(const d of [151,199]){await slider(by('jovian-light'),'지구의 자리',d);await disabled(button('이오가 나오는 순간 재기'));await disabled(button('기록'));}await text(screen(),/16분 38초/);});
  await check('Q3-3',async()=>{for(const d of [150,30]){await observe(d);await text(screen(),/1 AU에 8분 19초/);}for(const d of [10,29]){await observe(d);await text(screen(),/한 달 넘게 옮긴 뒤에/);}await slider(by('jovian-light'),'지구의 자리',90);await disabled(button('기록'));await button('빛의 길').click();await disabled(button('기록'));});
  await check('Q3-4',async()=>{await observe(90,true);await journal('light-travel-time');await conclude();await chooseEvidence(['이오가 나오는 순간 · 충','90일 뒤']);await text(by('jovian-evidence-status'),/지구가 멀어진 때의 기록이 빠졌어요/);});
  await check('Q3-5',async()=>{await tab('light');const summary=screen().locator('summary').filter({hasText:'칼리스토는 왜 비껴 갈까?'});if(await summary.count()&&!(await summary.evaluate(e=>e.parentElement.open)))await summary.click();for(const label of ['분점 · 0°','2°']){await button(label).click();await text(screen(),/칼리스토가 목성의 그림자에 들어요/);}await button('가장 기울 때 · 3.13°').click();await text(screen(),/102,799 km/);await text(screen(),/비껴 가요/);});
  await check('Q3-6',async()=>{assert.equal(await screen().getByRole('tab').count(),5);await text(by('jovian-journal-open'),/미션 \d+\/5/);});
  await tab('winds');
  await check('Q4-1',async()=>{await page.emulateMedia({reducedMotion:'no-preference'});await button('한 바퀴 재기').click();await attr(by('jovian-winds'),'data-phase','done',90000);await attr(by('jovian-winds'),'data-seconds','35741');await text(screen(),/9시간 50분 30초/);await text(screen(),/9시간 55분 41초/);await text(screen(),/5분 11초/);await snap('winds');await record('적도의 시간 기록');await record('중위도의 시간 기록');});
  await page.emulateMedia({reducedMotion:'reduce'});
  await check('Q4-2',async()=>{for(const [label,lead] of [['10바퀴 뒤','31.6'],['100바퀴 뒤','315.6']]){await button(label).click();await attr(by('jovian-winds'),'data-lead',lead);}});
  await check('Q4-3',async()=>{
    await tab('shape');blockedMap=true;const pattern='**/assets/system/tex/jupiter.webp';
    const fail=route=>route.fulfill({status:503,body:'intentional QA unavailable'});
    await page.route(pattern,fail);
    try{await tab('winds');await attr(by('jovian-winds'),'data-map','fallback');await button('한 바퀴 재기').click();await attr(by('jovian-winds'),'data-phase','done');await record('적도의 시간 기록');await record('중위도의 시간 기록');}
    finally{await page.unroute(pattern,fail);blockedMap=false;}
  });
  await check('Q4-4',async()=>{await journal('jupiter-cloud-day');await conclude();await chooseEvidence(['적도의 표시','적도의 표시']);await text(by('jovian-evidence-status'),/같은 표시의 기록이 두 개예요/);});
  await tab('shape');
  await check('Q5-1',async()=>{await attr(by('jovian-shape'),'data-eq','142984');await attr(by('jovian-shape'),'data-polar','133708');await button('50시간').click();await attr(by('jovian-shape'),'data-eq','139942');await attr(by('jovian-shape'),'data-polar','139584');await record();});
  await check('Q5-2',async()=>{await slider(by('jovian-shape'),'하루 길이',36);await button('9.9시간 (실제)').click();await attr(by('jovian-shape'),'data-hours','9.925');await record();await snap('shape');});
  await check('Q5-3',async()=>{await button('20시간').click();await record();await journal('jupiter-oblate');await conclude();await chooseEvidence(['20시간','50시간']);await text(by('jovian-evidence-status'),/하루가 짧을 때/);await tab('shape');for(const n of [12,24,23.5]){await slider(by('jovian-shape'),'하루 길이',n);await record();}await journal('jupiter-oblate');await chooseEvidence(['12시간','24시간']);await text(by('jovian-evidence-status'),/두 기록을 근거로 사용할 수 있어요/);await conclude();await chooseEvidence(['12시간','23.5시간']);await text(by('jovian-evidence-status'),/하루 길이가 비슷해요/);});
  await tab('ring');
  await check('Q6-1',async()=>{for(const [name,value] of [['해를 등짐','1.000'],['옆에서 봄','2.672'],['해를 마주 봄','130.910']]){await button(name).click();await attr(by('jovian-ring'),'data-dust',value);await record();}await attr(by('jovian-ring'),'data-ice','0.0006');await snap('ring');});
  await check('Q6-2',checkRingEvidence);
  await check('Q6-3',async()=>{await page.setViewportSize({width:320,height:568});await tab('ring');await dimensions();assert.equal(await screen().getByRole('tab').count(),5);await snap('mobile-ring');await page.setViewportSize({width:1280,height:720});});
  await check('Q8-5',async()=>{await by('jovian-rulebook-open').click();await visible(by('rulebook-dialog'));await attr(by('rulebook-chapter-jupiter-system'),'aria-current','page');await page.keyboard.press('Escape');await by('rulebook-dialog').waitFor({state:'hidden'});await focused(by('jovian-rulebook-open'));});
  await check('Q8-4',async()=>{await by('jovian-rulebook-open').click();await visible(by('rulebook-content'));await attr(by('rulebook-chapter-jupiter-system'),'aria-current','page');const figures=by('rulebook-content').locator('img');assert.equal(await figures.count(),5);for(const img of await figures.all()){await img.scrollIntoViewIfNeeded();await eventually(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0),true);}});
  await check('Q8-6',checkRulebookSearch);
  await start(false);
  const flight=()=>by('exploration-screen');
  await check('Q1-3',async()=>{for(const id of ['earth','jupiter','io','europa']){await pick().selectOption(id);if(id==='earth'){assert.equal(await by('exploration-jovian-open').count(),0);continue;}await by('exploration-jovian-open').click();await visible(screen());await closeJovian();await focused(by('exploration-jovian-open'));assert.equal(await flight().locator('.exploration-flight-content').getAttribute('inert'),null);}});
  await check('Q1-10',async()=>{await pick().selectOption('io');await chooseTool('optical');await by('io-volcano-enter').click();await visible(by('io-volcano-panel'));await by('io-volcano-tide').click();await by('io-tide-open-jovian').click();await attr(screen(),'data-view','resonance');await closeJovian();await focused(by('io-tide-open-jovian'));await visible(by('io-volcano-panel'));await by('io-volcano-tide-exit').click();});
  await check('Q4-5',async()=>{await pick().selectOption('jupiter');await chooseTool('magnetometer');await by('jupiter-magnetic-enter').click();await visible(by('jupiter-magnetic-panel'));await by('jupiter-rotation-open-jovian').click();await attr(screen(),'data-view','winds');await closeJovian();await focused(by('jupiter-rotation-open-jovian'));await visible(by('jupiter-magnetic-panel'));await by('jupiter-exit').click();});
  await by('exploration-journal-open').click();await visible(by('journal-dialog'));
  await check('Q1-11',async()=>{const row=by('journal-dialog').locator('[data-testid^="journal-record-"]').filter({hasText:'목성계 · 만나는 자리 · 정확한 박자'}).first();await row.click();await text(by('journal-dialog'),/목성계 수업 · 교육용 모형/);assert.equal(await by('journal-dialog').locator('.journal-photo').count(),0);await by('journal-back').click();});
  await check('Q8-1',async()=>{await button('관측 미션',by('journal-dialog')).click();const buttons=by('journal-dialog').locator('.journal-records button[data-testid^="mission-"]');assert.equal(await buttons.count(),22);assert.deepEqual(await buttons.evaluateAll(els=>els.slice(-5).map(el=>el.dataset.testid)),['mission-laplace-resonance','mission-light-travel-time','mission-jupiter-cloud-day','mission-jupiter-oblate','mission-jupiter-ring-glow']);});
  await check('Q8-2',async()=>{for(const id of ['laplace-resonance','light-travel-time','jupiter-cloud-day','jupiter-oblate','jupiter-ring-glow'])await text(by('mission-'+id),/완료/);});
  await check('Q8-3',async()=>{await by('mission-jupiter-ring-glow').click();await by('mission-answer-1').check();const note='공통 관측일지에서도 두 방향의 고리 기록을 비교했어요.';await by('journal-dialog').locator('textarea').fill(note);await by('mission-submit').click();await eventually(async()=>{const data=await rows('conclusions');return data.find(r=>r.id==='jupiter-ring-glow')?.explanation===note;},true);await button('목성계에서 기록하기',by('journal-dialog')).click();await attr(screen(),'data-view','ring');await journal('jupiter-ring-glow');assert.equal(await by('jovian-explanation').inputValue(),note);await visible(by('jovian-conclusion'));});
  }
  await page.close();
  if(groups.has('all')||groups.has('flight')){
  const cap=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,reducedMotion:'no-preference'});page=cap;watch(cap);
  await captureOpen(cap);
  await check('Q2-1',async()=>{const state=await debug(cap);assert.ok(Math.abs(state.polarScale-.9351)<.0001);assert.equal(state.compareCircle,false);assert.equal(state.facingMarks,false);assert.equal(await cap.locator('#jovian-open').evaluate(el=>el.hidden),true);});
  await check('Q2-2',async()=>{
    for(const seconds of [0,3,6,12]){
      await fixed(cap,seconds);
      const angles=await cap.evaluate(()=>{
        const moonIds=['io','europa','ganymede','callisto'];const scene=window.__scene;
        scene.updateMatrixWorld(true);
        const body=id=>{let found;scene.traverse(o=>{if(!found&&o.isMesh&&o.userData.bodyId===id)found=o;});return found;};
        const host=body('jupiter'), center=host.getWorldPosition(host.position.clone());const solar=center.clone().normalize();
        return moonIds.map(id=>{const point=body(id).getWorldPosition(center.clone()).sub(center);return ((Math.atan2(-point.z,point.x)-Math.atan2(-solar.z,solar.x))*180/Math.PI+720)%360;});
      });
      const expected=[180+seconds*60,seconds*30,seconds*15,90+seconds*360/56.61].map(x=>x%360);
      for(let i=0;i<4;i++)assert.ok(Math.abs(((angles[i]-expected[i]+540)%360)-180)<=1,JSON.stringify({seconds,angles,expected}));
    }
  });
  await check('Q2-3',async()=>{await cap.evaluate(()=>window.__views.jupiter());await toggle(cap,'원과 견주기');await toggle(cap,'목성 쪽 표시');let s=await debug(cap);assert.ok(s.compareCircle&&s.facingMarks);await cap.evaluate(()=>{window.__views.europaFissures();window.__render()});s=await debug(cap);assert.ok(!s.compareCircle&&!s.facingMarks);await cap.evaluate(()=>{window.__views.jupiter();window.__render()});s=await debug(cap);assert.ok(s.compareCircle&&s.facingMarks);await toggle(cap,'원과 견주기');await toggle(cap,'목성 쪽 표시');});
  await check('Q2-4',async()=>{const expected=[['ganymede','5,262'],['callisto','4,821'],['io','3,643']];for(const [id,diameter] of expected){await cap.evaluate(id=>{window.__select(id);window.__openInfo();},id);await text(cap.locator('#panel'),new RegExp(diameter));assert.ok(await cap.locator('#panel a').count());}});
  await check('Q7-1',async()=>{await cap.evaluate(()=>window.__views.jupiter());await fixed(cap,3);const s=await debug(cap);assert.equal(s.shadows,true);assert.equal(s.shadowCount,4);assert.deepEqual(s.eclipsed,['io']);assert.ok(Math.abs(s.bandLead-.0219)<.0001);assert.equal(s.ring,true);await snap('flight-3');});
  await check('Q7-2',async()=>{await fixed(cap,6);assert.deepEqual((await debug(cap)).casting,['io','europa']);await snap('flight-6');await fixed(cap,12);const s=await debug(cap);assert.deepEqual(s.casting,['io','ganymede','callisto']);assert.deepEqual(s.eclipsed,['europa']);});
  await check('Q7-3',async()=>{await fixed(cap,6);await toggle(cap,'그림자 길잡이');assert.equal((await debug(cap)).guides,true);await text(cap.locator('#jupiter-system-info'),/이오, 유로파/);await toggle(cap,'고리 강조');assert.equal((await debug(cap)).ringEmphasis,true);await snap('flight-guides');});
  await check('Q7-4',async()=>{await cap.locator('#navSettings').evaluate(el=>el.click());await cap.locator('#qSel').evaluate(el=>{el.value='standard';el.dispatchEvent(new Event('change',{bubbles:true}));});await cap.evaluate(()=>window.__render());assert.equal((await debug(cap)).bandFlow,false);await cap.locator('#qSel').evaluate(el=>{el.value='high';el.dispatchEvent(new Event('change',{bubbles:true}));});await cap.evaluate(()=>window.__render());assert.equal((await debug(cap)).bandFlow,true);});
  await check('Q7-6',async()=>{await cap.evaluate(()=>{window.__views.europaFissures();window.__render()});let s=await debug(cap);assert.ok(!s.shadows&&!s.bandFlow&&!s.ring);await cap.evaluate(()=>{window.__views.jupiter();window.__render()});s=await debug(cap);assert.ok(s.shadows&&s.bandFlow&&s.ring);});
  await check('Q7-7',async()=>{await details(cap);await cap.locator('[data-hl="ring"]').click();await cap.evaluate(()=>window.__render());const angle=await cap.evaluate(()=>{const camera=window.__camera;let host;window.__scene.traverse(o=>{if(!host&&o.isMesh&&o.userData.bodyId==='jupiter')host=o;});const center=host.getWorldPosition(host.position.clone());return center.clone().sub(camera.position).dot(center.clone().negate());});assert.ok(angle>0,'camera should be on nightside');await snap('ring-highlight');});
  await cap.close();const reduced=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1,reducedMotion:'reduce'});page=reduced;watch(reduced);
  await check('Q7-5',async()=>{await captureOpen(reduced);const s=await debug(reduced);assert.equal(s.bandFlow,false);assert.ok(s.shadows&&s.ring);});
  await reduced.close();
  }
}catch(error){report.fatal=error.message;console.log('fatal',error.message);}
finally{
  const entries=Object.values(report.results);const expected=[...groups].reduce((total,group)=>total+groupCounts[group],0);
  report.groups=[...groups];
  report.summary={pass:entries.filter(x=>x.status==='pass').length,fail:entries.filter(x=>x.status==='fail').length,expected,errors:report.errors.length};
  if(report.fatal||report.summary.fail||report.summary.pass!==expected||report.errors.length)process.exitCode=1;
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report.summary));
  await browser.close();
}
