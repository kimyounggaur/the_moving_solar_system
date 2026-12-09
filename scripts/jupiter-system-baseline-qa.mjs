// Fixed-scene SHA-256 regression for the jupiter-system flight layer. No runtime dependency.
// Start npm run preview -- --port 4196 --strictPort, then:
// QA_URL=http://127.0.0.1:4196 QA_OUTPUT_DIR=/tmp/jupiter-system-baseline \
// PLAYWRIGHT_MODULE=/path/to/playwright CHROMIUM_EXECUTABLE=/path/to/chromium \
// node scripts/jupiter-system-baseline-qa.mjs
// Compare: node scripts/jupiter-system-baseline-qa.mjs --compare docs/qa/jupiter-system/baseline/report.json [--allow home,top] [--shots /tmp/jupiter-system-before]
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const address = process.env.QA_URL || 'http://127.0.0.1:4196';
const output = process.env.QA_OUTPUT_DIR || '/tmp/jupiter-system-baseline';
const args = process.argv.slice(2);
const arg = flag => args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined;
const compare = arg('--compare');
const shots = arg('--shots') || (process.env.QA_CAPTURE_IMAGES==='1' ? output : null);
if (args.includes('--shots')) assert.ok(arg('--shots'), 'Missing --shots folder');
const views = ['home', 'top', 'mars', 'jupiter', 'saturn', 'sun', 'europa', 'europaFissures'];
const allowed = new Set((arg('--allow') || '').split(',').filter(Boolean));
for (const view of allowed) assert.ok(views.includes(view), 'Unknown allowed scene ' + view);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
  args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu-watchdog', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--num-raster-threads=2'],
});
await mkdir(output, {recursive:true});
if (shots) await mkdir(shots, {recursive:true});
const numericEnv = key => process.env[key] === undefined ? null : Number(process.env[key]);
const report = {
  commit: process.env.QA_COMMIT || execFileSync('git', ['rev-parse','HEAD'], {encoding:'utf8'}).trim(),
  date: new Date().toISOString(), browser: browser.version(), viewport: {width:1440,height:900,dpr:1},
  capture:'?capture&t=3&solar=off', graphicsBackend:'ANGLE SwiftShader', check:{node:numericEnv('QA_NODE_TESTS'),vitest:numericEnv('QA_VITEST_TESTS'),failed:numericEnv('QA_FAILED_TESTS')},
  hashes:{}, repeatedHashes:{}, repeatable:false, jupiterSystem:{}, limitations:[
    'Chromium SwiftShader software GPU; hashes are comparable only with identical renderer, browser, texture and capture settings.',
    'Previous acceptance documents used different capture viewport/graphics environments; those hashes are reference only.',
    'Unit tests are run independently by npm run check; counts must be supplied through QA_*_TESTS variables.'
  ], errors:[],
};
const context = await browser.newContext({viewport:{width:1440,height:900},deviceScaleFactor:1});
const page = await context.newPage();
page.on('pageerror', err => report.errors.push(err.message));
page.on('console', message => {if (message.type()==='error' && /THREE\.WebGLProgram|shader error|VALIDATE_STATUS/i.test(message.text())) report.errors.push(message.text());});
page.on('response', response => { if (response.status()>=400 && new URL(response.url()).origin===new URL(address).origin) report.errors.push(`${response.status()} ${response.url()}`); });
await page.addInitScript(() => {
  let renderer;
  Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(value){renderer=value;value.setAnimationLoop=callback=>{if(callback)window.qaFrame=callback;};}});
});
async function stableHash() {
  await page.waitForLoadState('networkidle',{timeout:90000});
  const digest = () => page.evaluate(async () => {
    window.__render();
    const gl=window.__renderer.getContext();
    const bytes=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);
    gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);
    return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
  });
  let previous=await digest();
  for(let i=0;i<15;i++){
    await page.waitForTimeout(100);
    const next=await digest();
    if(next===previous) return next;
    previous=next;
  }
  throw new Error('Fixed canvas did not stabilize');
}
try {
  await page.goto(address.replace(/\/$/,'')+'/?capture&t=3&solar=off',{waitUntil:'domcontentloaded',timeout:90000});
  await page.waitForFunction(()=>window.__SCENE_READY__&&window.__renderer&&window.__views,undefined,{timeout:90000});
  for(const destination of [report.hashes,report.repeatedHashes]) for(const view of views){
    await page.evaluate(view=>{window.__views.top();if(view==='mars'||view==='jupiter') window.__select(view); else window.__views[view]();window.__seek(3);},view);
    destination[view]=await stableHash();
    if (destination===report.hashes) {
      report.jupiterSystem[view]=await page.evaluate(()=>window.__dbgState().jupiterSystem ?? null);
      if(shots) await page.screenshot({path:join(shots,view+'.png'),animations:'disabled'});
    }
  }
  assert.deepEqual(report.hashes,report.repeatedHashes,'Repeat capture mismatch');
  report.repeatable=true;
  assert.deepEqual(report.errors,[],'Browser error(s)');
  if (compare) {
    const expected=JSON.parse(await readFile(compare,'utf8')).hashes;
    report.compare={path:compare,results:{}};
    for(const view of views){
      assert.match(expected[view]||'',/^[a-f0-9]{64}$/,'Baseline hash missing: '+view);
      const same=report.hashes[view]===expected[view];
      const pass=same||allowed.has(view);
      report.compare.results[view]={same,pass,expected:expected[view],actual:report.hashes[view]};
      console.log(`${view}: ${same?'같음':pass?'달라짐(허용)':'다름'}`);
      if(!pass)process.exitCode=1;
    }
  }
} catch (err) {
  report.failure={message:err.message,stack:err.stack}; process.exitCode=1;
} finally {
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report,null,2));
  await browser.close();
}
