// Local-only position fixture; interactions, records, mission answers and rulebook
// all go through the real game. Emulated viewports are not physical devices.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const output=process.env.QA_OUTPUT_DIR||'/tmp/probe-landing-phase6-qa';
const cases=(process.env.QA_CASES||'320x640,390x844,844x390,missions,rulebook').split(',');
const server=await createServer({
  cacheDir:'node_modules/.vite-probe-landing-phase6-qa',
  server:{host:'127.0.0.1',hmr:false,watch:null},
  optimizeDeps:{include:['react','react/jsx-runtime','react/jsx-dev-runtime','react-dom/client','three','three/addons/utils/BufferGeometryUtils.js']},
});
const report={passed:[],failures:[],pageErrors:[],device:'Chromium software WebGL / emulated touch'};
let browser;
const by=(page,id)=>page.getByTestId(id);
const mode=(page)=>by(page,'probe-landing');
const until=async(callback,message)=>{
  for(let i=0;i<120;i++){if(await callback())return;await new Promise(resolve=>setTimeout(resolve,100));}
  throw new Error(message);
};
async function start(page) {
  await page.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    let renderer;
    Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(v){renderer=v;v.setAnimationLoop=cb=>{window.qaFlight=cb;};}});
    window.qaStep=(count,paint=false)=>{
      const r=renderer,draw=r.render;window.qaTime??=performance.now();
      try{for(let i=0;i<count;i++){r.render=paint&&i===count-1?draw:()=>{};window.qaTime+=1000/30;window.qaFlight?.(window.qaTime);}}finally{r.render=draw;}
    };
  });
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__intro?.state().ready,null,{timeout:90000});
  await page.locator('#introGo').click();
  await page.locator('#intro').waitFor({state:'detached',timeout:90000});
  await page.evaluate(()=>window.qaStep(3,true));
}
async function openLanding(page,body) {
  assert.equal(await page.evaluate(id=>window.__probeLandingQA(id),body),true);
  await page.evaluate(()=>window.qaStep(25,true));
  const launch=page.locator('#flight-probe');
  await launch.waitFor({state:'visible'});
  await launch.click();
  await mode(page).waitFor({state:'visible'});
  assert.equal(await mode(page).getAttribute('data-body'),body);
  assert.equal(await mode(page).getAttribute('data-phase'),'plan');
}
async function endLanding(page) {
  await by(page,'surface-return').click();
  await page.locator('#exploration-host').waitFor({state:'hidden'});
}
async function waitSaved(page){
  await by(page,'landing-result').waitFor({state:'visible'});
  await until(async()=>/저장했어요/.test(await by(page,'landing-save-status').textContent()),'Landing record was not durably saved');
}
async function fits(page,dialog,scrollSelector){
  const bounds=await dialog.evaluate((el,selector)=>{
    const r=el.getBoundingClientRect(),s=el.querySelector(selector)||el;
    return {x:r.x,y:r.y,w:r.width,h:r.height,vw:innerWidth,vh:innerHeight,scrollWidth:s.scrollWidth,clientWidth:s.clientWidth};
  },scrollSelector);
  assert.ok(bounds.x>=-1&&bounds.y>=-1&&bounds.x+bounds.w<=bounds.vw+1&&bounds.y+bounds.h<=bounds.vh+1,JSON.stringify(bounds));
  assert.ok(bounds.scrollWidth<=bounds.clientWidth+1,'Horizontal overflow '+JSON.stringify(bounds));
  return bounds;
}
async function touchTarget(button) {
  await button.scrollIntoViewIfNeeded();
  const rect=await button.boundingBox();
  assert.ok(rect&&rect.width>=43.5&&rect.height>=43.5,'Touch target too small: '+JSON.stringify(rect));
}
async function mobile(page,size){
  await openLanding(page,'mars');
  const layout=await fits(page,mode(page),'.sl-scroll');
  await touchTarget(by(page,'landing-build'));
  await by(page,'landing-build').tap();
  assert.equal(await mode(page).getAttribute('data-phase'),'build');
  await until(()=>mode(page).evaluate(el=>document.activeElement===el.querySelector('h1')),'Build heading did not receive focus');
  await fits(page,mode(page),'.sl-scroll');
  await by(page,'landing-tool-chute').tap();
  assert.ok(await by(page,'landing-send').isDisabled());
  assert.equal(await by(page,'landing-rehearsal').getAttribute('aria-live'),'polite');
  await by(page,'landing-remove-chute').tap();
  for(const tool of ['shield','chute','retro'])await by(page,'landing-tool-'+tool).tap();
  await touchTarget(by(page,'landing-send'));
  // Keyboard activation and no flight shortcut leakage while dialog is modal.
  const before=await page.evaluate(()=>window.__dbgState().viewMode);
  await by(page,'landing-send').focus();
  await page.keyboard.press('Enter');
  await waitSaved(page);
  assert.equal(await page.evaluate(()=>window.__dbgState().viewMode),before);
  await fits(page,mode(page),'.sl-scroll');
  // Seed records in the production journal through the already-existing
  // manual landing and gas probe APIs, then inspect the combined notebook UI.
  const manual=await page.evaluate(async()=>{
    const [{recordLanding,recordDescent},{LANDING_CARDS}]=await Promise.all([
      import('/src/landing/landing-journal.ts'),import('/src/landing/landing-cards.js')
    ]);
    const landed=await recordLanding({speed:.5,elapsed:20,result:'soft',usedAuto:true,rescues:0},LANDING_CARDS.mercury);
    const gas=await recordDescent(LANDING_CARDS.jupiter,{pressureBar:20,elapsed:120});
    return {landed:landed.saved,gas:gas.saved};
  });
  assert.deepEqual(manual,{landed:true,gas:true});
  await by(page,'landing-notebook').tap();
  const notebook=by(page,'landing-notebook-sheet');
  await notebook.waitFor({state:'visible'});
  await by(page,'landing-notebook-body-mars').waitFor({state:'attached'});
  assert.equal(await by(page,'landing-notebook-body-mars').getAttribute('data-visited'),'true');
  assert.equal(await by(page,'landing-notebook-body-mercury').getAttribute('data-visited'),'true');
  assert.equal(await by(page,'landing-notebook-body-jupiter').getAttribute('data-visited'),'true');
  assert.match(await by(page,'landing-notebook-visits').textContent(),/3\s*\/\s*19/);
  await fits(page,notebook.locator('xpath=ancestor::dialog[1]'),'.sx-content');
  const active=await page.evaluate(()=>document.activeElement?.closest('dialog')?.getAttribute('aria-label'));
  assert.equal(active,'착륙 수첩');
  await page.keyboard.press('Escape');
  await notebook.waitFor({state:'detached'});
  await until(()=>by(page,'landing-notebook').evaluate(el=>el===document.activeElement),'Notebook launcher focus not restored');
  await by(page,'landing-notebook').tap();
  await by(page,'landing-notebook-comparisons').tap();
  await notebook.waitFor({state:'detached'});
  await by(page,'landing-comparison-sheet').waitFor({state:'visible'});
  await closeComparisons(page);
  await by(page,'landing-comparisons').tap();
  const compare=by(page,'landing-comparison-sheet');
  await compare.waitFor({state:'visible'});
  await until(async()=>await status(page,'atmosphere')==='missing','One record must not complete a comparison');
  await fits(page,compare.locator('xpath=ancestor::dialog[1]'),'.sx-content');
  await touchTarget(by(page,'landing-comparison-open-atmosphere'));
  await by(page,'landing-comparison-open-atmosphere').tap();
  await by(page,'landing-comparison-evidence-mars').waitFor({state:'visible'});
  assert.equal(await by(page,'landing-comparison-evidence-mars').getAttribute('data-present'),'true');
  assert.equal(await by(page,'landing-comparison-evidence-titan').getAttribute('data-present'),'false');
  assert.ok(await by(page,'landing-comparison-submit').isDisabled());
  await fits(page,compare.locator('xpath=ancestor::dialog[1]'),'.sx-content');
  await closeComparisons(page);
  await until(()=>by(page,'landing-comparisons').evaluate(el=>el===document.activeElement),'Comparison launcher focus not restored');
  await endLanding(page);
  return {size,layout,touch:true,keyboard:true,reducedMotion:true,notebookFocus:true,comparisonFocus:true};
}
const pairs=[
  {id:'fuel',bodies:['mercury','enceladus'],correct:0,explanation:'수성의 중력이 더 커서 더 많은 연료가 필요해요.'},
  {id:'atmosphere',bodies:['mars','titan'],correct:1,explanation:'타이탄은 대기가 더 짙어서 낙하산으로 더 잘 감속해요.'},
  {id:'dock',bodies:['phobos','deimos'],correct:1,explanation:'데이모스의 중력이 더 약해서 떨어지는 시간이 길어요.'},
  {id:'entry',bodies:['jupiter','saturn'],correct:0,explanation:'목성 진입 시 최대 감속이 더 커요.'},
];
async function openComparisons(page){
  await by(page,'landing-comparisons').click();
  await by(page,'landing-comparison-sheet').waitFor({state:'visible'});
}
async function closeComparisons(page){
  await page.keyboard.press('Escape');
  await by(page,'landing-comparison-sheet').waitFor({state:'detached'});
}
const status=(page,id)=>by(page,'landing-comparison-card-'+id).getAttribute('data-status');
async function missions(page){
  await openLanding(page,'mercury');
  await openComparisons(page);
  for(const pair of pairs)await until(async()=>await status(page,pair.id)==='missing','Mission not initially missing: '+pair.id);
  await by(page,'landing-comparison-open-fuel').click();
  assert.ok(await by(page,'landing-comparison-submit').isDisabled(),'Submission allowed with missing evidence');
  await by(page,'landing-comparison-back').click();
  await closeComparisons(page);
  await endLanding(page);
  for(const pair of pairs){
    for(const body of pair.bodies){
      console.log('recording',body);
      await openLanding(page,body);
      await by(page,'landing-auto').click();await waitSaved(page);
      if(body===pair.bodies[1]){
        await openComparisons(page);
        await until(async()=>await status(page,pair.id)==='ready','Mission evidence not ready: '+pair.id);
        await by(page,'landing-comparison-open-'+pair.id).click();
        for(const id of pair.bodies)assert.equal(await by(page,'landing-comparison-evidence-'+id).getAttribute('data-present'),'true');
        assert.ok(await by(page,'landing-comparison-submit').isDisabled(),'Submission allowed without answer and explanation');
        if(pair.id==='fuel'){
          await by(page,'landing-comparison-answer-1').locator('xpath=..').click();
          await by(page,'landing-comparison-explanation').fill('두 천체의 연료 비율을 비교해요.');
          await by(page,'landing-comparison-submit').click();
          await until(async()=>!!(await by(page,'landing-comparison-feedback').textContent())?.trim(),'Incorrect answer feedback missing');
          assert.equal(await by(page,'landing-comparison-feedback').getAttribute('data-completed'),'false');
        }
        await by(page,'landing-comparison-answer-'+pair.correct).locator('xpath=..').click();
        await by(page,'landing-comparison-explanation').fill(pair.explanation);
        await by(page,'landing-comparison-submit').click();
        await until(async()=>await by(page,'landing-comparison-feedback').getAttribute('data-completed')==='true','Mission completion feedback missing');
        await by(page,'landing-comparison-back').click();
        await until(async()=>await status(page,pair.id)==='completed','Mission answer not saved: '+pair.id);
        console.log('completed comparison',pair.id);
        await closeComparisons(page);
      }
      await endLanding(page);
    }
  }
  // Reload the game without replacing its IndexedDB journal.
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__intro?.state().ready,null,{timeout:90000});
  await page.locator('#introGo').click();
  await page.locator('#intro').waitFor({state:'detached',timeout:90000});
  await page.evaluate(()=>window.qaStep(3,true));
  await openLanding(page,'mercury');
  await openComparisons(page);
  for(const pair of pairs)await until(async()=>await status(page,pair.id)==='completed','Mission completion lost after reload: '+pair.id);
  await fits(page,by(page,'landing-comparison-sheet').locator('xpath=ancestor::dialog[1]'),'.sx-content');
  await closeComparisons(page);
  await endLanding(page);
  return {pairs:pairs.map(p=>p.id),savedAfterReload:true};
}
async function rulebook(page){
  const launcher=by(page,'rulebook-open');
  await launcher.click();
  const guide=by(page,'rulebook-dialog');
  await guide.waitFor({state:'visible'});
  await by(page,'rulebook-search').fill('탐사선 내려보내기');
  const results=by(page,'rulebook-content');
  const result=results.locator('button[data-chapter="probe-landing"]').first();
  await result.click();
  assert.match(await results.textContent(),/1\s*bar/i);
  assert.match(await results.textContent(),/타이탄/);
  await fits(page,guide,'.rb-content');
  await page.keyboard.press('Escape');
  await guide.waitFor({state:'hidden'});
  await until(()=>launcher.evaluate(el=>el===document.activeElement),'Rulebook launcher focus not restored');
  return {search:true,chapter:true,focusRestored:true};
}
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  for(const name of cases){
    const isMobile=name.includes('x');
    const [width,height]=(isMobile?name:'1280x800').split('x').map(Number);
    const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',hasTouch:isMobile,isMobile,deviceScaleFactor:isMobile?2:1});
    const page=await context.newPage();page.setDefaultTimeout(45000);
    page.on('pageerror',error=>report.pageErrors.push({case:name,error:error.message}));
    page.on('console',message=>{if(message.type()==='warning'||message.type()==='error')console.warn(name,message.text());});
    try{
      console.log('checking',name);
      await start(page);
      const result=isMobile?await mobile(page,name):name==='missions'?await missions(page):name==='rulebook'?await rulebook(page):null;
      assert.ok(result,'Unknown QA_CASES item: '+name);
      report.passed.push({case:name,...result});console.log('passed',name);
    }catch(error){
      report.failures.push({case:name,error:String(error)});
      console.error(name,error);
      await mkdir(output,{recursive:true});await page.screenshot({path:output+'/'+name+'-failure.png'}).catch(()=>{});
    }finally{await context.close();}
  }
  assert.equal(report.failures.length,0);
  assert.equal(report.pageErrors.length,0);
}finally{
  await mkdir(output,{recursive:true});
  await writeFile(output+'/report.json',JSON.stringify(report,null,2));
  await browser?.close();await server.close();
}
