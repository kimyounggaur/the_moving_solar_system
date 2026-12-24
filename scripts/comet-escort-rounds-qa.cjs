// Playwright, against a dev server. Tests later rounds and a forced WebGL context loss.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert=require('node:assert/strict');
(async()=>{
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',deviceScaleFactor:1});
const err=[];page.on('pageerror',e=>{err.push(e.message);console.error('PAGEERROR',e.message);});
await page.goto((process.env.QA_URL || 'http://127.0.0.1:4191/')+'?lesson=comet-escort');await page.locator('#escort-start').waitFor({timeout:90000});
let passed=0;function ok(name,v){assert(v,name);passed++;console.log('PASS',name);}
async function click(id){return page.locator('#escort-'+id).click({timeout:10000});}
async function phase(){return page.locator('#comet-escort').getAttribute('data-phase');}
async function waitPhase(...p){await page.waitForFunction(ps=>ps.includes(document.querySelector('#comet-escort')?.dataset.phase),p);}
async function action(id){await click('action-'+id);await click('depart');await page.waitForTimeout(650);if(await phase()==='run'){await click('skip').catch(()=>{});await page.waitForTimeout(300);}}
async function begin(round){await click('round-'+round);await click('start');await waitPhase('choose');}
async function measure(){await action('weigh');await action('watch');await waitPhase('peri');}
async function autoResult(){for(let i=0;i<12;i++){let p=await phase();if(p==='result')return;if(p==='choose')await action('watch');else if(p==='peri')await click('continue');else if(p==='run'||p==='burst')await click('skip').catch(()=>{});await page.waitForTimeout(350);}throw Error('Not result: '+await phase());}
await begin(2);await measure();
ok('round 2 rewind controls',await page.locator('#escort-rewind-early').isEnabled()&&await page.locator('#escort-rewind-ships').isEnabled());
await click('rewind-early');await waitPhase('choose');await action('back');await action('watch');await waitPhase('peri');await click('continue');await action('back');await autoResult();
ok('round 2 early rewind deflected',await page.locator('h2.ce-status').innerText()==='비켜 갔어요');
await click('other-round');await begin(3);await measure();
ok('round 3 rewind both',await page.locator('#escort-rewind-both').isEnabled());
await click('rewind-both');await waitPhase('choose');await action('back');await action('watch');await waitPhase('peri');await click('continue');await action('back');await autoResult();
ok('round 3 both rewind deflected',await page.locator('h2.ce-status').innerText()==='비켜 갔어요');
await click('other-round');await begin(4);await measure();
ok('round 4 card gate open',await page.locator('#escort-last-card').isEnabled());
await click('last-card');await click('accord-late');
ok('late approval prevented',await page.locator('#escort-burst').isDisabled());
await click('rewind-accord');ok('early agreement enables scenario',await page.locator('#escort-burst').isEnabled());
await click('burst');ok('confirmation required',await page.locator('#escort-burst').innerText()==='적용하기');await click('burst');await autoResult();
ok('round 4 deflected',await page.locator('h2.ce-status').innerText()==='비켜 갔어요');
ok('journal save success',await page.locator('#escort-record-status').innerText()==='관측일지에 기록했어요.');
await click('next');await waitPhase('choose');await measure();ok('round 4 case B card locked',await page.locator('#escort-last-card').isDisabled());
await page.evaluate(()=>{ window.__lostExt=window.__renderer.getContext().getExtension('WEBGL_lose_context');window.__lostExt.loseContext(); });
await page.locator('#comet-escort[data-flat=true]').waitFor();
ok('context loss switches to flat',await page.locator('#escort-flat-note').isVisible());
await click('continue');await autoResult();
ok('flat route completes',await phase()==='result');
await page.evaluate(()=>window.__lostExt.restoreContext());
await page.waitForTimeout(700);await click('exit');await page.locator('#comet-escort').waitFor({state:'detached'});
ok('canvas returned on exit',await page.locator('#viewport canvas').count()>=1 && !(await page.locator('#ui').evaluate(e=>e.inert)));
ok('no errors',err.length===0);console.log('total',passed);
await browser.close();
})().catch(e=>{console.error(e);process.exit(1)})
