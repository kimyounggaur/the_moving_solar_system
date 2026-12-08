// Capture the five actual study views for the rulebook from a built preview.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const address = process.env.QA_URL || 'http://127.0.0.1:4197';
const output = process.env.QA_OUTPUT_DIR || '/tmp/asteroid-belt-rulebook';
const assets = process.env.QA_RULEBOOK_ASSETS || 'public/rulebook';
const viewport = {width:1440,height:1000};
await mkdir(output,{recursive:true});
await mkdir(assets,{recursive:true});
const browser = await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const page = await browser.newPage({ viewport, deviceScaleFactor:1, reducedMotion:'reduce' });
const report = {address,viewport,captures:[],errors:[]};
page.on('pageerror',error=>report.errors.push(error.message));
page.on('response',response=>{
  if(response.status()>=400 && new URL(response.url()).origin===new URL(address).origin)report.errors.push(response.status()+' '+response.url());
});
const screen=page.getByTestId('belt-screen');
const button=name=>screen.getByRole('button',{name,exact:true});
const tab=name=>screen.getByTestId('belt-tab-'+name);
async function click(name) { await button(name).click(); }
async function choose(name) {
  await tab(name).click();
  await page.waitForFunction(view=>document.querySelector('[data-testid="belt-screen"]')?.getAttribute('data-view')===view,name);
}
async function capture(name,description) {
  await page.evaluate(async()=>{await document.fonts.ready;});
  await screen.evaluate(el=>{el.scrollTo(0,0);el.querySelector('.belt-content')?.scrollTo(0,0);});
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
  const filename=join(output,name+'.png');
  const asset=join(assets,'asteroid-belt-'+name+'.webp');
  await page.screenshot({path:filename,animations:'disabled'});
  execFileSync('python3',['-c','from PIL import Image; import sys; Image.open(sys.argv[1]).convert("RGB").save(sys.argv[2], "WEBP", quality=86, method=6)',filename,asset]);
  report.captures.push({name,description,asset});
}
try {
  assert.equal((await page.goto(address,{waitUntil:'domcontentloaded',timeout:90000})).status(),200);
  await page.locator('#intro-exploration').click({timeout:90000});
  await page.getByTestId('exploration-belt-open').click({timeout:90000});
  await screen.waitFor({state:'visible',timeout:90000});
  await click('우주선 지나가기');
  await screen.getByTestId('belt-cross-result').waitFor({state:'visible'});
  assert.match(await screen.getByTestId('belt-cross-result').innerText(),/7개/);
  await capture('map','과장 지도 1,200점 · 0년 횡단 결과');
  await choose('gaps');await click('박자가 맞는 자리 겹치기');
  await screen.getByTestId('belt-histogram').waitFor({state:'visible'});
  assert.equal(await screen.getByTestId('belt-histogram').getAttribute('data-bars'),'70');
  await capture('gaps','거리별 70칸 그래프와 공명 자리');
  await choose('worlds');
  await click('베스타 재기');await click('세레스 재기');
  assert.equal(await screen.getByTestId('belt-spectrum').getAttribute('data-measured'),'hed,vesta,ceres');
  await capture('worlds','HED 운석·베스타·세레스 교육용 스펙트럼');
  await choose('trojans');
  await click('삼각형 선');await click('반 바퀴');
  assert.equal(await screen.getByTestId('belt-trojans').getAttribute('data-offset'),'59.7');
  await capture('trojans','별 고정 반 바퀴 뒤 · 60° 부근 삼각형');
  await choose('deflect');await click('DART 충돌');await click('한 바퀴 재기');await click('하루 뒤');
  assert.equal(await screen.getByTestId('belt-dimorphos').getAttribute('data-period'),'682');
  await capture('deflect','DART 충돌 하루 뒤 두 궤도 및 시간 비교');
  assert.equal(report.captures.length,5);
  assert.deepEqual(report.errors,[]);
} finally {
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2));
  await browser.close();
}
