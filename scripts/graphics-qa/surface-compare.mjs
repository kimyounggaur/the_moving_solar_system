// Usage: PLAYWRIGHT_MODULE=... CHROMIUM_EXECUTABLE=... node scripts/graphics-qa/surface-compare.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
process.env.VITE_SOLAR_GRAPHICS_G='1';
const server=await createServer({server:{port:4185,host:'127.0.0.1'},configFile:false,optimizeDeps:{noDiscovery:true,include:['three']},cacheDir:'/tmp/solar-gfx-fixture-vite'});
await server.listen();
const out=process.env.QA_OUTPUT_DIR??'/tmp/solar-gfx-ground';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE??'playwright-core');
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:['--no-sandbox','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  await mkdir(out,{recursive:true});
  const page=await browser.newPage();
  const origin='http://127.0.0.1:'+server.httpServer.address().port;
  if (process.env.QA_URL) throw new Error('This fixture runs on its own Vite server.');
  const pageErrors=[];
  page.on('pageerror',e=>pageErrors.push(e.message));
  await page.route(origin+'/surface-test',route=>route.fulfill({contentType:'text/html',body:'<!doctype html><title>Graphics surface fixture</title>'}));
  await page.goto(origin+'/surface-test');
  const recovered=await page.evaluate(async()=> (await import('/scripts/graphics-qa/surface-fixture.js')).checkLinkFallback());
  console.log('GPU fallback',JSON.stringify(recovered));
  assert.equal(recovered.firstErrors,1);
  assert.equal(recovered.errors,1);
  assert.ok(recovered.key.includes('gpu-base'));
  assert.ok(recovered.center.slice(0,3).some(v=>v>0));
  const result=[];
  for(const mobile of [true,false])for(const place of ['mars','moon','europa','slopes']){
    const r=await page.evaluate(async ({mobile,place})=>{
      const api=await import('/scripts/graphics-qa/surface-fixture.js');
      return place==='slopes'?api.compareSlopes(mobile):api.compareTerrain(place,mobile);
    },{mobile,place});
    const {captures,errors}=r;
    assert.deepEqual(errors,[],JSON.stringify({mobile,place,errors}));
    for(const [id,photo] of Object.entries(captures)) {
      await writeFile(out+'/'+(mobile?'mobile':'pc')+'-'+place+'-'+id+'.png',
        Buffer.from(photo.png.split(',')[1],'base64'));
      delete photo.png;
    }
    assert.equal(captures.before.triangles,captures.after.triangles);
    assert.equal(captures.before.calls,captures.after.calls);
    const row={mobile,place,...r};
    result.push(row);console.log(JSON.stringify(row));
  }
  assert.deepEqual(pageErrors,[]);
  await writeFile(out+'/results.json',JSON.stringify(result,null,2));
} finally {
  await browser.close();await server.close();
}
