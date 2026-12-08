// Run from a built preview. The baseline hash check is in asteroid-belt-baseline-qa.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base = process.env.QA_URL || 'http://127.0.0.1:4198';
const output = process.env.QA_OUTPUT_DIR || '/tmp/asteroid-belt-browser';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
await mkdir(output, { recursive: true });
const report = { date: new Date().toISOString(), browser: browser.version(), viewport: [1280,720], results: {}, errors: [] };
const context = await browser.newContext({ viewport: { width: 1280, height: 720 }, reducedMotion: 'reduce' });
const page = await context.newPage();
page.setDefaultTimeout(12000);
const by = (id, p=page) => p.getByTestId(id);
const screen = () => by('belt-screen');
const btn = (name, scope=screen()) => scope.getByRole('button', { name, exact: true });
const visible = loc => loc.waitFor({state:'visible',timeout:12000});
const click = (name,scope) => btn(name,scope).click();
async function eventual(fn,expected,label='condition') {
  const deadline=Date.now()+18000;
  let result;
  while(Date.now()<deadline){result=await fn();if(result===expected)return;await new Promise(r=>setTimeout(r,70));}
  assert.equal(result,expected,label);
}
const attr = (loc,name,value) => eventual(()=>loc.getAttribute(name),value,name);
const focused = loc => eventual(()=>loc.evaluate(el=>el===document.activeElement),true,'focus');
async function shot(name){await page.screenshot({path:join(output,name+'.png'),animations:'disabled'});}
function watch(p) {
  p.on('pageerror', error => report.errors.push(error.message));
  p.on('response', res => { if(res.status()>=400 && new URL(res.url()).origin===new URL(base).origin)report.errors.push(res.status()+' '+res.url()); });
}
watch(page);
async function check(id,fn) {
  try { await fn(); report.results[id]={status:'pass'}; console.log(id,'pass'); }
  catch(error) { report.results[id]={status:'fail',error:error.message}; console.log(id,'fail',error.message.split('\n')[0]); }
}
async function start(native=true,p=page) {
  await p.goto(base,{waitUntil:'domcontentloaded',timeout:60000});
  await p.locator(native?'#introGo':'#intro-exploration').click({timeout:30000});
  if(native) await p.locator('#intro').waitFor({state:'hidden',timeout:30000});
  else await attr(by('exploration-screen',p),'data-ready','true');
}
async function nativeOpen(id) {
  await page.evaluate(id=>window.__select(id),id);
  await visible(page.locator('#belt-open'));
  await page.locator('#belt-open').click();
  await visible(screen());
}
async function tab(view) {
  await by('belt-tab-'+view).click();
  await attr(screen(),'data-view',view);
}
async function journal(mission) {
  await by('belt-journal-open').click();
  await attr(screen(),'data-view','journal');
  await by('belt-mission-'+mission).click();
}
async function record(scope=screen(), name='기록') {
  await click(name,scope);
  await eventual(()=>by('belt-notice').innerText().then(t=>t.includes('기록')||t.includes('저장')),true,'observation saved');
  await eventual(()=>by('belt-back').isEnabled(),true,'record transaction unlocked');
}
async function submit() {
  await by('belt-answer-1').check();
  await by('belt-explanation').fill('두 관측에서 눈금과 모형의 변화를 비교했어요.');
  await by('belt-save-conclusion').click();
}
async function complete() {
  assert.equal(await page.locator('[data-testid="belt-record-pick"][aria-pressed="true"]').count(),2);
  await submit();
  await visible(by('belt-conclusion'));
}
async function picks(texts) {
  const picked=page.locator('[data-testid="belt-record-pick"][aria-pressed="true"]');
  while(await picked.count())await picked.first().click();
  for(const text of texts)await by('belt-record-pick').filter({hasText:text}).first().click();
}
async function finishMeeting(a) {
  await click(a);
  await click('만남 10',by('belt-meeting'));
}
async function slider(a) {
  // Start from a nearby preset, then use the actual range control to test snapping.
  // Check each key step rather than flooding React with 51–82 consecutive presses.
  const scope=by('belt-meeting');
  const range=scope.getByRole('slider');
  const preset=[2.50,2.74,2.83,2.96,3.28].reduce((best,n)=>Math.abs(n-a)<Math.abs(best-a)?n:best);
  await scope.getByRole('button',{name:new RegExp('^'+preset.toFixed(2).replace('.','\\.')+' AU')}).click();
  await eventual(()=>range.inputValue().then(Number),preset,'preset range value');
  const direction=a>=preset?1:-1;
  for(let i=1;i<=Math.round(Math.abs(a-preset)*100);i++){
    await range.press(direction===1?'ArrowRight':'ArrowLeft');
    await eventual(()=>range.inputValue().then(Number),Number((preset+direction*i/100).toFixed(2)),'range key step');
  }
}
async function closeBelt() {
  for(let i=0;i<2 && await screen().isVisible();i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
  }
  await screen().waitFor({state:'hidden'});
}
async function commonJournal() {
  await by('exploration-journal-open').click();
  await visible(by('journal-dialog'));
}
async function verifyDimensions() {
  const checks=await screen().evaluate(el=>{
    const buttons=[...el.querySelectorAll('button')].filter(b=>b.getBoundingClientRect().width>0);
    return {width:el.scrollWidth,viewport:innerWidth,minHeight:Math.min(...buttons.map(b=>b.getBoundingClientRect().height))};
  });
  assert.ok(checks.width<=checks.viewport+1,JSON.stringify(checks));
  assert.ok(checks.minHeight>=43.5,JSON.stringify(checks));
}

try {
  await start();
  await check('Q1-1',async()=>{
    for(const id of ['mercury','venus','earth','moon','mars','jupiter','saturn','uranus','neptune','sun']){
      await page.evaluate(id=>window.__select(id),id);
      assert.equal(await page.locator('#belt-open').evaluate(el=>!el.hidden),['mars','jupiter'].includes(id),id);
    }
  });
  await check('Q1-2',async()=>{
    await nativeOpen('mars');
    assert.equal((await screen().locator('h1').innerText()).trim(),'소행성대');
    await focused(screen().locator('h1'));
    await closeBelt();
    await focused(page.locator('#belt-open'));
  });
  await nativeOpen('mars');
  await check('Q1-4',async()=>{
    await click('줄 세우기');await click('1년 뒤');await attr(by('belt-chart'),'data-years','1.00');
    assert.match(await screen().innerText(),/안쪽 끝 118° · 바깥 끝 63° · 차이 55°/);
    await shot('map-line');
  });
  await check('Q1-5',async()=>{
    await click('지금');await click('과장한 지도');await attr(by('belt-chart'),'data-points','1200');
    await click('우주선 지나가기');await visible(by('belt-cross-result'));assert.match(await by('belt-cross-result').innerText(),/7개/);await record();
    await click('실제 비율');await attr(by('belt-chart'),'data-points','0');
    await click('우주선 지나가기');await visible(by('belt-cross-result'));assert.match(await by('belt-cross-result').innerText(),/0개/);await record();
  });
  await check('Q1-6',async()=>{
    await journal('belt-crossing');await complete();await start();await nativeOpen('mars');await journal('belt-crossing');await visible(by('belt-conclusion'));
  });
  await check('Q1-8',async()=>{
    for(const [width,height] of [[320,568],[390,844]]){
      await page.setViewportSize({width,height});await tab('map');await verifyDimensions();
      await journal('belt-crossing');await verifyDimensions();await shot('mobile-'+width);
    }
    await page.setViewportSize({width:1280,height:720});await tab('map');
  });
  await check('Q1-9',async()=>{
    assert.equal(await btn('재생').count(),0);await click('1년 뒤');await attr(by('belt-chart'),'data-years','1.00');
    await click('우주선 지나가기');await visible(by('belt-cross-result'));
  });
  await check('Q1-10',async()=>{
    await tab('map');await click('지금');await click('과장한 지도');if(await by('belt-chart').getAttribute('data-points')==='595')await click('간소화 595점');
    await click('우주선 지나가기');await visible(by('belt-cross-result'));const before=await by('belt-cross-result').innerText();
    await closeBelt();await nativeOpen('mars');await click('우주선 지나가기');await visible(by('belt-cross-result'));assert.equal(await by('belt-cross-result').innerText(),before);
    await shot('map');
  });
  await tab('gaps');
  await check('Q2-1',async()=>{await attr(by('belt-histogram'),'data-bars','70');await attr(by('belt-histogram'),'data-total','1200');await click('모형에서 뺀 점 보기');await attr(by('belt-histogram'),'data-total','1440');});
  await check('Q2-2',async()=>{await click('박자가 맞는 자리 겹치기');await attr(by('belt-histogram'),'data-overlay','on');for(const name of ['4:1','3:1','5:2','7:3','2:1'])assert.match(await by('belt-histogram').textContent(),new RegExp(name));await shot('gaps');});
  await check('Q2-3',async()=>{
    await click('만나는 자리');await finishMeeting('2.50 AU · 3:1');await attr(by('belt-meeting'),'data-sites','2');await attr(by('belt-meeting'),'data-gap','180');await record(by('belt-meeting'));
    await finishMeeting('2.74 AU');await attr(by('belt-meeting'),'data-sites','10');await attr(by('belt-meeting'),'data-gap','52');await record(by('belt-meeting'));
    await slider(2.51);await click('만남 10',by('belt-meeting'));await record(by('belt-meeting'));
  });
  await check('Q2-4',async()=>{await slider(2.82);await attr(by('belt-meeting'),'data-au','2.8251');await attr(by('belt-meeting'),'data-resonance','5:2');assert.match(await by('belt-meeting').innerText(),/5:2 공명/);});
  await check('Q2-5',async()=>{
    await click('공명 세기');await click('3:1');for(let i=0;i<6;i++)await click('한 단계',by('belt-counter'));
    await attr(by('belt-counter'),'data-step','6');assert.match(await by('belt-counter').innerText(),/소행성 3바퀴 · 목성 1바퀴/);
    assert.ok(await btn('소리 켜기',by('belt-counter')).isVisible());
  });
  await check('Q2-6',async()=>{
    await journal('kirkwood-gap');await complete();await picks(['2.50 AU','2.51 AU']);assert.match(await by('belt-evidence-status').innerText(),/몰려/);
  });
  await tab('worlds');
  await check('Q3-1',async()=>{await attr(by('belt-spectrum'),'data-measured','hed');await record(by('belt-spectrum'),'HED 운석 기록');});
  await check('Q3-2',async()=>{
    await click('베스타 재기');await attr(by('belt-spectrum'),'data-measured','hed,vesta');assert.match(await by('belt-spectrum').innerText(),/0.9 μm/);await record(by('belt-spectrum'),'베스타 기록');
    await click('세레스 재기');await attr(by('belt-spectrum'),'data-measured','hed,vesta,ceres');assert.match(await by('belt-spectrum').innerText(),/깊은 골 없음/);await record(by('belt-spectrum'),'세레스 기록');await shot('worlds');
  });
  await check('Q3-3',async()=>{await page.emulateMedia({reducedMotion:'no-preference'});await click('다시',by('belt-drop'));await attr(by('belt-drop'),'data-state','falling');await attr(by('belt-drop'),'data-state','done');for(const time of ['0.64','1.57','3.75','3.98'])assert.ok((await by('belt-drop').innerText()).includes(time));});
  await check('Q3-4',async()=>{await journal('vesta-meteorite');await complete();await picks(['HED 운석','세레스']);assert.match(await by('belt-evidence-status').innerText(),/베스타를 재어 기록/);});
  await check('Q3-5',async()=>{
    await tab('worlds');await click('NASA 실제 관측 자료에서 베스타 지형 보기');await screen().waitFor({state:'hidden'});
    const archive=page.locator('.remaster-dialog');await visible(archive);await eventual(()=>archive.locator('[data-list] button').count().then(c=>c>=3),true);
    assert.deepEqual(await archive.locator('[data-list] button').evaluateAll(items=>items.slice(0,3).map(x=>x.dataset.id)),['vesta-numisia','vesta-rheasilvia','vesta-snowman']);
    await archive.locator('[data-close]').click();await archive.waitFor({state:'hidden'});await focused(page.locator('#belt-open'));
  });
  await check('Q4-1',async()=>{if(await screen().isVisible())await closeBelt();await page.evaluate(()=>window.__select('jupiter'));assert.equal((await page.locator('#belt-open').innerText()).trim(),'트로이 소행성 보기');await nativeOpen('jupiter');await attr(screen(),'data-view','trojans');});
  await check('Q4-2',async()=>{
    await click('처음');await record(by('belt-trojans'));await click('반 바퀴');
    await attr(by('belt-trojans'),'data-years','5.93');await attr(by('belt-trojans'),'data-jupiter','180.0');await attr(by('belt-trojans'),'data-offset','59.7');
    await record(by('belt-trojans'));await click('¼바퀴');await record(by('belt-trojans'));
  });
  await check('Q4-3',async()=>{
    await click('목성과 함께 돌기');await attr(by('belt-trojans'),'data-frame','rotating');
    for(const label of ['처음','37년','74년','111년']){
      await click(label);const planet=by('belt-trojans').locator('svg circle[r="6"]').first();
      assert.ok(Math.abs(Number(await planet.getAttribute('cx'))-336.1)<0.2);assert.ok(Math.abs(Number(await planet.getAttribute('cy'))-180)<0.05);
    }
    await record(by('belt-trojans'));await shot('trojans');
  });
  await check('Q4-4',async()=>{
    await journal('jupiter-trojans');await complete();await picks(['0.0년째','3.0년째']);assert.match(await by('belt-evidence-status').innerText(),/얼마 움직이지/);
    await picks(['0.0년째','110.9년째']);assert.match(await by('belt-evidence-status').innerText(),/끄고 기록/);
  });
  await tab('deflect');
  await check('Q5-1',async()=>{
    const dim=by('belt-dimorphos');await click('한 바퀴 재기',dim);await attr(dim,'data-laps','1');assert.match(await dim.innerText(),/11시간 55분 \(715분\)/);await record(dim);
    await click('DART 충돌',dim);await attr(dim,'data-impacted','true');await click('한 바퀴 재기',dim);await attr(dim,'data-laps','1');assert.match(await dim.innerText(),/11시간 22분 \(682분\)/);await record(dim);
  });
  await check('Q5-2',async()=>{await click('하루 뒤');await attr(by('belt-dimorphos'),'data-ahead','35.1');await click('한 달 뒤');assert.match(await by('belt-dimorphos').innerText(),/2.9바퀴 앞섬/);await shot('deflect');});
  await check('Q5-3',async()=>{await page.emulateMedia({reducedMotion:'reduce'});await journal('dimorphos-deflection');await complete();});
  await tab('deflect');await click('아포피스 2029');
  await check('Q5-4',async()=>{
    for(const [label,zoom] of [['달 궤도까지','far'],['지구 가까이','near']]){
      await click(label);await attr(by('belt-apophis'),'data-zoom',zoom);
      const data=await by('belt-apophis').locator('svg').evaluate(svg=>({earth:Number(svg.querySelectorAll('circle')[2].getAttribute('r')),stationary:Number(svg.querySelectorAll('circle')[1].getAttribute('r')),point:Number(svg.querySelectorAll('circle')[3].getAttribute('cx'))-180}));
      assert.ok(data.earth<data.point&&data.point<data.stationary,JSON.stringify(data));
    }
  });
  await check('Q5-5',async()=>{for(const label of ['달 궤도까지','지구 가까이']){await click(label);assert.match(await by('belt-apophis').innerText(),/부딪히지 않아요/);}});
  await check('Q7-5',async()=>{await by('belt-rulebook-open').click();await visible(by('rulebook-dialog'));await attr(by('rulebook-chapter-asteroid-belt'),'aria-current','page');await page.keyboard.press('Escape');await by('rulebook-dialog').waitFor({state:'hidden'});await focused(by('belt-rulebook-open'));});
  await check('Q7-4',async()=>{
    await by('belt-rulebook-open').click();const guide=by('rulebook-content');await visible(guide);await attr(by('rulebook-chapter-asteroid-belt'),'aria-current','page');
    const figures=guide.locator('img');assert.equal(await figures.count(),5);
    for(const image of await figures.all()){await image.scrollIntoViewIfNeeded();await eventual(()=>image.evaluate(el=>el.complete&&el.naturalWidth>0),true,'image loaded');}
  });
  await check('Q7-6',async()=>{
    const terms=['소행성대','주 소행성대','소행성 띠','asteroid belt','main belt','띠 지도','줄 세우기','우주선 지나가기','실제 비율','간격 계기','질량 저울','커크우드 틈','Kirkwood gap','빈 줄','궤도 공명','3:1 공명','공명 세기','만나는 자리','거리별 개수','세레스','Ceres','베스타','Vesta','왜행성','HED 운석','운석의 고향','휘석','레아실비아','스펙트럼 견주기','트로이 소행성','트로이 무리','Trojan','라그랑주점','L4','L5','목성과 함께 돌기','Lucy','루시','행성 방어','DART','다트','Hera','헤라','디모르포스','디디모스','아포피스','Apophis','지구 근접 소행성','정지 궤도'];
    for(const term of terms){await by('rulebook-search').fill(term);await visible(by('rulebook-content').locator('.rb-search-result').filter({hasText:'소행성대와 트로이 소행성'}).first());}
    await by('rulebook-close').click();
  });
  await start(false);
  await check('Q1-3',async()=>{await by('exploration-belt-open').click();await visible(screen());await closeBelt();await focused(by('exploration-belt-open'));});
  await check('Q3-6',async()=>{await by('exploration-belt-open').click();await tab('worlds');assert.equal(await btn('NASA 실제 관측 자료에서 베스타 지형 보기').count(),0);await closeBelt();});
  await check('Q1-7',async()=>{
    await commonJournal();const rows=by('journal-dialog').locator('[data-testid^="journal-record-"]');const entry=rows.filter({hasText:'소행성대 · 우주선 지나가기 · 과장한 지도'}).first();await visible(entry);await entry.click();
    const detail=await by('journal-dialog').innerText();assert.doesNotMatch(detail,/배율/);assert.equal(await by('journal-dialog').locator('.journal-photo').count(),0);
    await by('journal-back').click();
  });
  await check('Q7-1',async()=>{
    const d=by('journal-dialog');await d.getByRole('button',{name:'관측 미션',exact:true}).click();
    const list=d.locator('.journal-records button[data-testid^="mission-"]');
    assert.equal(await list.count(),17);
    assert.deepEqual(await list.evaluateAll(items=>items.slice(-5).map(el=>el.dataset.testid)),['mission-belt-crossing','mission-kirkwood-gap','mission-vesta-meteorite','mission-jupiter-trojans','mission-dimorphos-deflection']);
  });
  await check('Q7-2',async()=>{assert.match(await by('mission-belt-crossing').innerText(),/완료/);});
  await check('Q7-3',async()=>{await by('mission-kirkwood-gap').click();const selected=by('journal-dialog').locator('input[data-testid^="mission-pick-"]:checked');if(await selected.count()>=2)await selected.first().uncheck();await btn('소행성대에서 기록하기',by('journal-dialog')).click();await visible(screen());await attr(screen(),'data-view','gaps');});
  await page.close();
  const capture=await browser.newPage({viewport:{width:1440,height:900},deviceScaleFactor:1});
  watch(capture);
  try {
    await capture.goto(base+'/?capture&t=3&solar=off');await capture.waitForFunction(()=>window.__SCENE_READY__,undefined,{timeout:60000});
    await check('Q6-1',async()=>assert.deepEqual(await capture.evaluate(()=>window.__dbgState().asteroidBelt),{beltPoints:1200,trojanPoints:160,marks:2,visible:true,simSeconds:3}));
    if(report.results['Q1-1']?.status==='pass')await check('Q1-1',async()=>{for(const id of ['mars','jupiter']){await capture.evaluate(id=>window.__select(id),id);assert.ok(await capture.locator('#belt-open').evaluate(el=>el.hidden));}});
    await check('Q6-2',async()=>{assert.equal(await capture.evaluate(()=>{window.__select('mars');return window.__dbgState().asteroidBelt.visible}),false);assert.equal(await capture.evaluate(()=>{window.__views.home();return window.__dbgState().asteroidBelt.visible}),true);});
    await check('Q6-3',async()=>{const data=await capture.evaluate(()=>{const at=t=>{window.__seek(t);return Array.from(window.__scene.getObjectByName('asteroid-belt-points').geometry.attributes.position.array.slice(0,3));};return [at(3),at(40),at(3)];});assert.notDeepEqual(data[0],data[1]);assert.deepEqual(data[0],data[2]);});
  } finally {await capture.close();}
} catch(error) {
  report.fatal=error.message;
} finally {
  const results=Object.values(report.results);
  report.summary={pass:results.filter(row=>row.status==='pass').length,fail:results.filter(row=>row.status==='fail').length,expected:40,errors:report.errors.length};
  if(report.fatal||report.summary.fail||report.summary.pass!==40||report.errors.length)process.exitCode=1;
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
  await browser.close();
}
