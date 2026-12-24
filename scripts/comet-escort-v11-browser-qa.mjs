// Focused fixture QA, with Vite running: QA_URL=http://127.0.0.1:4198/ node ...
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QA_URL||'http://127.0.0.1:4198/';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
let passed=0;
function check(name,result){assert.ok(result,name);console.log('PASS',name);passed++;}
try{
  for(const viewport of [{width:320,height:568},{width:360,height:640},{width:390,height:844},{width:844,height:390},{width:1200,height:800}]){
    const page=await browser.newPage({viewport,reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.route(base+'__escort-v11-fixture',route=>route.fulfill({contentType:'text/html',body:`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body><script type="module">import {runCometEscort} from '/src/comet-escort/escort-ui.js';window.records=[];runCometEscort({reduced:true,missionName:'미션 99',onRecord:r=>{window.records.push(r);return true;}});</script></body></html>`}));
    await page.goto(base+'__escort-v11-fixture');await page.locator('#escort-start').waitFor();
    const click=id=>page.locator('#escort-'+id).click();
    const phase=()=>page.locator('#comet-escort').getAttribute('data-phase');
    async function action(id){await click('action-'+id);await click('depart');if(await phase()==='run')await click('skip');await page.waitForFunction(()=>document.querySelector('#comet-escort').dataset.phase!=='run');}
    async function finish(){for(let i=0;i<12;i++){const p=await phase();if(p==='result')return;if(p==='choose')await action('watch');else if(p==='peri')await click('continue');else if(await page.locator('#escort-skip').isVisible())await click('skip').catch(()=>{});else await page.waitForTimeout(100);}throw Error('Result unavailable');}
    const label=`${viewport.width}×${viewport.height}`;
    check(`${label}: briefing 28 points`,await page.locator('.tr-dot:visible').count()===28);
    await click('round-2');check(`${label}: 수업용 마 혜성`,await page.locator('#escort-case-4').innerText()==='혜성 마');
    await click('round-3');check(`${label}: 셋째 판 마`,await page.locator('#escort-case-4').innerText()==='혜성 마');
    await click('round-1');await page.locator('#escort-comet-number').fill('2');await click('start');
    check(`${label}: numbered comet selection`,(await page.locator('#escort-case').innerText()).includes('2번'));
    check(`${label}: 28 points`,await page.locator('#escort-band').count()===1&&await page.locator('.tr-dot:visible').count()===28);
    check(`${label}: first recommendation`,await page.locator('#escort-action-weigh').innerText().then(t=>t.includes('처음이면 이것부터')));
    await click('why');check(`${label}: why slider`,await page.locator('#escort-time-slider').isVisible());
    await page.locator('#escort-time-slider').fill('5');check(`${label}: slider outcome`,(await page.locator('#escort-why-band-note').innerText()).includes('비켜 가요'));
    await click('rules');check(`${label}: rules`,await page.locator('.ce-rules li').count()===10);await click('overlay-close');
    await action('weigh');await action('watch');check(`${label}: arrival interval`,(await page.locator('#escort-band-note').innerText()).includes('띠 2분'));
    await click('continue');check(`${label}: capacity table`,await page.locator('.ce-outlook table').isVisible());
    const layout=await page.evaluate(()=>{const box=s=>document.querySelector(s).getBoundingClientRect();const panel=document.querySelector('.ce-panel-inner');const foot=box('.ce-footer');const stage=box('.ce-stage');const button=box('#escort-depart');const action=box('#escort-action-weigh');return {h:innerHeight,stage:stage.height,footer:foot.bottom,button:button.bottom,action:action.top,scrollBottom:panel.getBoundingClientRect().bottom,overflow:document.querySelector('#comet-escort').scrollWidth>innerWidth};});
    check(`${label}: sticky footer / scene minimum`,layout.stage>=96&&layout.button<=layout.h+1&&layout.footer<=layout.h+1&&!layout.overflow);
    if(viewport.width<=390)check(`${label}: first action in scroll viewport`,layout.action<layout.scrollBottom);
    await click('action-watch');
    // Observe allowed (even when warnings are present), then finish the intentionally insufficient route.
    check(`${label}: choice remains actionable`,await page.locator('#escort-depart').isEnabled());await click('depart');if(await phase()==='run')await click('skip');if(await phase()==='choose'){await click('action-watch');check(`${label}: fatal warning nonblocking`,await page.locator('#escort-choice-warning').isVisible()&&await page.locator('#escort-depart').isEnabled());}await finish();
    check(`${label}: result recommendation`,await page.locator('#escort-recommended-leg').isVisible());
    await click('recommended-leg');check(`${label}: rewinds selected leg`,await phase()==='choose');
    await action('back');if(await phase()==='choose')await action('back');await finish();
    check(`${label}: informed result saved`,(await page.evaluate(()=>window.records.at(-1))).outcome==='deflected');
    await click('rerun');await action('back');await action('watch');await finish();
    check(`${label}: dynamic mission acknowledgement`,await page.locator('.ce-evidence').textContent().then(t=>t.includes('미션 99')));
    await click('summary');check(`${label}: session result rows`,await page.locator('.ce-session-list li').count()===3);
    await click('overlay-close');await click('exit');check(`${label}: clean exit`,await page.locator('#comet-escort').count()===0&&!errors.length);
    await page.close();
  }
}finally{await browser.close();}
console.log(`${passed} checks passed`);
