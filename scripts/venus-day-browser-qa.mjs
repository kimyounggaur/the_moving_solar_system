// Launch a standalone Vite preview first (e.g. npm run dev -- --port 4179).
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
const require=createRequire(import.meta.url);
const { chromium }=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url=(process.env.QA_URL || 'http://127.0.0.1:4179').replace(/\/$/,'');
const output=process.env.QA_OUTPUT_DIR || '/tmp/venus-day-qa';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
await mkdir(output,{recursive:true});
const results=[];
try {
  for(const [width,height] of [[1280,800],[360,640],[844,390]]) {
    const page=await browser.newPage({viewport:{width,height},reducedMotion:'reduce'});
    const errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
    await page.goto(url+'/?capture&t=3&solar=off');
    await page.waitForFunction(()=>window.__SCENE_READY__&&window.__views&&window.__dbgState);
    const before=await page.evaluate(()=>window.__dbgState());
    const beforePixels=await page.evaluate(()=>{window.__render();return window.__renderer.domElement.toDataURL();});
    await page.evaluate(()=>window.__views.venusDay());
    await page.waitForFunction(()=>Object.values(window.__dbgState().venusDay.textures).every(state=>state==='ready'));
    const state=await page.evaluate(()=>window.__dbgState().venusDay);
    assert.equal(state.active,true);assert.equal(state.day,0);assert.equal(state.playing,false);
    await page.locator('[data-venus-day-step="117"]').click();
    const after=await page.evaluate(()=>window.__dbgState());
    assert.equal(after.venusDay.day,117);assert.equal(after.venusDay.cloudLaps,29.25);
    assert.equal(after.simOrbit,before.simOrbit);assert.equal(after.simSpin,before.simSpin);
    assert.equal(await page.locator('#venus-day-count-day').textContent(),'날짜 117일');
    const buttons=await page.locator('#venus-day-observation button').evaluateAll(nodes=>nodes.filter(n=>n.getBoundingClientRect().width>0).map(n=>[n.getBoundingClientRect().width,n.getBoundingClientRect().height]));
    assert.ok(buttons.every(([w,h])=>w>=43.9&&h>=43.9));
    const panel=await page.locator('#venus-day-observation').boundingBox();
    assert.ok(panel.x>=0&&panel.x+panel.width<=width+1);
    await page.screenshot({path:join(output,`venus-${width}x${height}.png`)});
    await page.locator('#venus-day-exit').click();
    const restored=await page.evaluate(()=>window.__dbgState());
    assert.equal(restored.venusDay.active,false);assert.equal(restored.currentId,before.currentId);
    assert.deepEqual(restored.cam,before.cam);assert.deepEqual(restored.tgt,before.tgt);assert.equal(restored.viewFov,before.viewFov);
    const afterPixels=await page.evaluate(()=>{window.__render();return window.__renderer.domElement.toDataURL();});
    assert.equal(afterPixels,beforePixels,'Normal scene pixel capture after Venus observation changed');
    assert.ok(!errors.some(e=>/Shader|GL_INVALID|not defined/.test(e)),errors.join('\n'));
    results.push({width,height,safeRect:state.safeRect,errors,pass:true,normalCanvasEqual:true});
    console.log(width+'x'+height,'PASS',state.safeRect);
    await page.close();
  }
} finally {
  await browser.close();
  await writeFile(join(output,'results.json'),JSON.stringify(results,null,2));
}
