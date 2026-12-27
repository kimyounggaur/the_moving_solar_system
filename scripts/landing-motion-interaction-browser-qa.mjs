// Browser interaction/clock QA; use QA_GPU=1 to keep real WebGL drawing.
// Default verifies scene transforms and controls without the slow software rasterizer.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';
const visual = process.env.QA_VISUAL_DIR;
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const server = await createServer({
  server:{host:'127.0.0.1',hmr:false,watch:null},
  plugins:[{name:'landing-motion-fixture',configureServer(s){s.middlewares.use('/__motion-qa.html',(_req,res)=>{
    res.setHeader('Content-Type','text/html;charset=utf-8');
    res.end('<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width, initial-scale=1"><style>body{margin:0;background:#090e17;color:white;font-family:sans-serif;--body-cn:sans-serif;--mono:monospace}*{box-sizing:border-box}canvas{position:fixed;inset:0;width:100%;height:100%}</style><body></body></html>');
  });}}],
});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try {
  const page=await browser.newPage({viewport:visual?{width:390,height:844}:{width:320,height:568}});
  const errors=[];
  page.on('pageerror', e=>errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]+'__motion-qa.html');
  await page.evaluate(async (draw)=>{
    const [{runLanding},{LANDING_CARDS},THREE] = await Promise.all([
      import('/src/landing/landing-ui.js'),import('/src/landing/landing-cards.js'),import('/node_modules/three/build/three.module.js'),
    ]);
    const renderer=new THREE.WebGLRenderer({antialias:false, preserveDrawingBuffer:true});
    renderer.setSize(innerWidth,innerHeight,false);
    document.body.prepend(renderer.domElement);
    const qa=window.qa={renderer, frames:0, clock:0, payloads:[]};
    const render=renderer.render.bind(renderer);
    renderer.render=(scene,camera)=>{
      ++qa.frames;
      if(draw || qa.drawNow) render(scene,camera);
      else { scene.updateMatrixWorld(true); camera.updateMatrixWorld(true); }
    };
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=callback=>{
      if(callback.name==='landingFrame'){qa.frame=callback;return -1;}
      return raf(callback);
    };
    qa.enter=(id, origin='observation', useRenderer=true, posterOnly=false)=>{
      qa.frame=null; qa.payloads=[];qa.error=null;
      qa.done=runLanding({card:LANDING_CARDS[id], origin, reduced:false, renderer:useRenderer?qa.renderer:undefined,
        qualityLevel:1,mobile:true,posterOnly,sessionId:'motion-'+id,onDeploy:p=>qa.payloads.push(p)})
        .catch(e=>qa.error=String(e));
    };
    qa.step=n=>{for(let i=0;i<n&&qa.frame;i++){const f=qa.frame;qa.frame=null;f(qa.clock+=50);}};
  },process.env.QA_GPU==='1');
  const step=n=>page.evaluate(n=>window.qa.step(n),n);
  async function shot(name) {
    if (!visual) return;
    await mkdir(visual,{recursive:true});
    await page.evaluate(()=>{window.qa.drawNow=true;window.qa.step(1);window.qa.drawNow=false;});
    await page.waitForTimeout(760);
    await page.screenshot({path:visual+'/'+name+'.png'});
  }
  const get=id=>page.locator('#landing-'+id);
  const phase=()=>page.locator('#landing').getAttribute('data-phase');
  async function enter(id,origin,useRenderer,posterOnly=false) {
    await page.evaluate(([id,origin,useRenderer,posterOnly])=>window.qa.enter(id,origin,useRenderer,posterOnly),[id,origin,useRenderer,posterOnly]);
    await page.waitForFunction(()=>window.qa.frame||window.qa.error);
    assert.equal(await page.evaluate(()=>window.qa.error),null,id);
    await step(1);
  }
  await enter('deimos');
  assert.equal(await phase(),'approach');
  await step(70); await shot('deimos-approach');
  assert.equal(await get('exit').textContent(),'관측 복귀');
  assert.ok(await get('camera').isVisible(),'approach has 3D camera chooser');
  await get('camera').click();
  assert.equal(await get('camera-menu').locator('button').count(),4);
  const h=await get('height').textContent();
  await step(40); assert.equal(await get('height').textContent(),h,'camera chooser pauses motion clock');
  await page.keyboard.press('4');
  await get('skip').click();
  assert.equal(await phase(),'descent');
  assert.equal(await get('alt').textContent(),'25.0');
  assert.match(await get('camera').textContent(),/4/);
  await get('camera').click();
  assert.equal(await get('camera-menu').locator('button').count(),6);
  await page.keyboard.press('5');
  assert.match(await get('camera').textContent(),/5/);
  await step(12); await shot('deimos-device');
  assert.equal(await page.locator('#landing').getAttribute('data-auto'),'false');
  await page.keyboard.press('a');
  const start=await get('alt').textContent();
  await step(20); assert.notEqual(await get('alt').textContent(),start);
  // Context loss must keep the same pilot attempt and preserve altitude.
  const before=await get('alt').textContent();
  await page.evaluate(()=>window.qa.renderer.domElement.dispatchEvent(new Event('webglcontextlost',{cancelable:true})));
  assert.equal(await page.locator('#landing').getAttribute('data-flat'),'true');
  assert.equal(await get('alt').textContent(),before);
  assert.ok(await get('camera').isHidden());
  await step(2200);
  assert.equal(await phase(),'result');
  await get('deploy').click();
  await page.locator('#landing').waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>window.qa.payloads.map(p=>[p.kind,p.card.id,p.attempt,p.origin,p.sessionId])),
    [['surface','deimos',1,'observation','motion-deimos']]);
  console.log('PASS camera menu, clock, observation origin and context-loss fallback');
  // Three also listens for the synthetic loss; restore its renderer before
  // taking actual-pixel samples for the following independent attempts.
  await page.evaluate(()=>window.qa.renderer.domElement.dispatchEvent(new Event('webglcontextrestored')));

  await enter('mars','flight');
  await get('skip').click();
  await page.keyboard.press('a');
  for(let i=0;i<200&&!/시간 압축/.test(await get('hint').textContent());i++) await step(1);
  assert.match(await get('hint').textContent(),/시간 압축/);
  assert.ok(await get('auto').isDisabled());
  const compressed=await get('alt').textContent();
  await step(12); await shot('mars-chute');
  await step(4); assert.notEqual(await get('alt').textContent(),compressed);
  await step(30); assert.ok(await get('auto').isEnabled());
  await get('exit').click();
  await page.locator('#landing').waitFor({state:'detached'});
  assert.equal(await page.evaluate(()=>window.qa.payloads.length),0);
  console.log('PASS canopy animation and cancellation');

  await enter('jupiter','flight');
  assert.ok(await get('camera').isVisible(),'gas first leg is rendered');
  await step(65); await shot('jupiter-separation');
  await get('skip').click();
  await page.keyboard.press('a');
  await step(1000);
  await page.locator('#landing').waitFor({state:'detached'});
  assert.deepEqual(await page.evaluate(()=>window.qa.payloads.map(p=>[p.kind,p.state.result,p.state.impactMps,p.attempt])),
    [['gas-probe','released',null,1]]);
  assert.equal(await page.evaluate(()=>window.qa.frames>0),true);
  console.log('PASS gas release with no surface contact');

  await enter('moon','observation',false);
  await get('skip').click();
  assert.equal(await phase(),'descent','Moon numeric fallback is not a completed surface');
  assert.equal(await get('alt').textContent(),'150.0');
  await get('exit').click();
  await page.locator('#landing').waitFor({state:'detached'});
  await enter('moon','flight',false,true);
  assert.equal(await phase(),'poster');
  assert.match(await page.locator('#landing').innerText(),/정지 그림 · 3D 착륙 체험이 아닙니다/);
  assert.equal(await get('deploy').count(),0);
  assert.equal(await get('alt').count(),0);
  assert.ok(await get('journal').isVisible());
  assert.ok(await get('drop').isVisible());
  await get('exit').click();
  assert.deepEqual(errors,[]);
  console.log('PASS numeric Moon fallback and explicit boot poster-only mode; no browser errors');
} finally { await browser.close(); await server.close(); }
