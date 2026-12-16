import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--enable-unsafe-swiftshader','--use-angle=swiftshader','--disable-dev-shm-usage']});
const page=await browser.newPage({viewport:process.env.MOBILE?{width:390,height:844}:{width:1000,height:700},reducedMotion:process.env.REDUCE?'reduce':'no-preference'});
const errors=[];
page.on('pageerror',e=>{console.log(e);errors.push(e.message)});
page.on('console',m=>{if(m.type()==='error'||m.text().includes('평면'))console.log(m.text().slice(0,300))});
page.setDefaultTimeout(18000);
await page.addInitScript(([flat,auto])=>{
 localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
 if(auto&&self!==top){let t=performance.now();window.requestAnimationFrame=fn=>setTimeout(()=>fn(t+=100),5);window.cancelAnimationFrame=clearTimeout}
 if(flat&&self!==top){const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...args){return t.startsWith('webgl')?null:old.call(this,t,...args)}}
},[!!process.env.FLAT,!!process.env.AUTO]);
try{
await page.goto(process.env.QA_URL||'http://127.0.0.1:4318/',{waitUntil:'domcontentloaded'});
await page.click('#intro-exploration');
const select=page.getByTestId('exploration-screen').getByRole('combobox',{name:'천체 선택'});
await page.waitForSelector('[data-testid="exploration-screen"][data-ready=true]');
if(!await select.isVisible())await page.getByTestId('exploration-target-toggle').click();
await select.selectOption('venus');
await page.getByTestId('recommend-observation').click();
const f=page.frameLocator('[data-testid=venus-probe] iframe');
const click=sel=>process.env.KEYS?f.locator(sel).press('Enter'):f.locator(sel).click();
const site=process.env.SITE||'maxwell';
if(process.env.AUTO){await click('#ov-auto')}else{
await click('#ov-start');
console.log('mode',await f.locator('body').getAttribute('data-mode'));
await click('[data-act=radar]');await click('.chips [data-site='+site+']');
if(site==='maxwell')assert.match(await f.locator('.kv').innerText(),/380°C · 45.1 bar[\s\S]*155분/);
await click('#btn-sound');await click('#btn-sound');
await click('#fold');await click('#fold');
await click('[data-act=launch]');
if(!process.env.REDUCE)await click('[data-act=skip-entry]');
await click('[data-act=ff]');
for(let i=0;i<3;i++)await click('[data-act=up]');
const height=z=>f.locator('[data-g="0"] dd').filter({hasText:z+'.0'}).waitFor();
await height(57);
await f.locator('[data-act=recA]').waitFor();
await page.waitForTimeout(1100);
await page.locator('iframe[title^=샛별호]').screenshot({path:'/tmp/balloon.png'});
await click('[data-act=recA]');
for(let i=0;i<5;i++)await click('[data-act=up]');
await height(62);
assert.match(await f.locator('[data-g="1"] dd').innerText(),/^-/);
await click('[data-act=ff]');
await click('[data-act=lander]');await click('[data-act=rewind]');await click('[data-act=skip-descent]');
await click('[data-task=drop]');await click('[data-act=ff]');
await f.locator('.done[data-task=drop]').waitFor();
for(const id of ['light','wind']){
 await click('[data-task='+id+']');
 await f.locator('.done[data-task='+id+']').waitFor();
}
await click('[data-act=end-now]');await click('[data-act=journal]');
await click('[data-answer="0"]');await click('[data-act=submit]');
assert.match(await f.locator('#panel-body').innerText(),/다시 보세요/);
await click('[data-answer="1"]');await click('[data-act=submit]');
}
await f.getByText(/제출했어요/).waitFor({timeout:60000});
await page.getByRole('button',{name:/금성 관측 카드로 돌아가기/}).click();
await page.getByTestId('recommend-observation').waitFor();
const saved=await page.evaluate(()=>new Promise(resolve=>{
 const req=indexedDB.open('solar-exploration');
 req.onsuccess=()=>{const t=req.result.transaction(['observations','conclusions']);const a=t.objectStore('observations').getAll(),b=t.objectStore('conclusions').getAll();t.oncomplete=()=>resolve([a.result.map(r=>r.measurement.venusProbe),b.result])}
}));
console.log(saved[0].map(r=>[r.stage,r.siteId,r.renderMode,r.temperatureC]));assert.equal(saved[0][0].runId,saved[0][1].runId);if(process.env.FLAT)assert.equal(saved[0][0].renderMode,'2d');assert.equal(saved[0].length,2);
assert.equal(saved[0][1].siteId,process.env.AUTO?'venera13':site);
assert.equal(saved[0][1].tasks.length,process.env.AUTO?5:3);
if(!process.env.AUTO)assert.equal(saved[0][0].altitudeKm,57);assert.equal(saved[1][0].completed,true);assert.deepEqual(errors,[]);
}finally{await page.screenshot({path:'/tmp/venus.png'});await browser.close()}
