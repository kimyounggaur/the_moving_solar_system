// Deterministic browser exercise of the actual, lightweight landing dialog.
// The ordinary cockpit integration is covered independently by landing-browser-qa.mjs.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const server = await createServer({
  server:{host:'127.0.0.1',hmr:false,watch:null},
  plugins:[{name:'landing-qa-fixture',configureServer(s){
    s.middlewares.use('/__landing-qa.html',(_req,res)=>{
      res.setHeader('Content-Type','text/html;charset=utf-8');
      res.end('<!doctype html><html lang="ko"><meta name="viewport" content="width=device-width, initial-scale=1"><body><main>Landing QA</main></body></html>');
    });
  }}],
});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage']});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce'});
  page.setDefaultTimeout(12000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto(server.resolvedUrls.local[0]+'__landing-qa.html');
  await page.evaluate(async()=>{
    const [{runLanding},{LANDING_CARDS}]=await Promise.all([import('/src/landing/landing-ui.js'),import('/src/landing/landing-cards.js')]);
    const qa=window.landingQA={cards:LANDING_CARDS,now:0,payload:null};
    const raf=window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame=callback=>{
      if(callback.name==='landingFrame'){qa.frame=callback;return -1;}
      return raf(callback);
    };
    qa.enter=id=>{
      qa.payload=null;qa.frame=null;
      qa.done=runLanding({card:qa.cards[id],reduced:true,onDeploy:payload=>{qa.payload=payload;}});
      qa.done.catch(error=>{qa.error=String(error);});
    };
    qa.step=frames=>{
      for(let i=0;i<frames&&qa.frame;i++){
        const f=qa.frame;qa.frame=null;qa.now+=50;f(qa.now);
      }
    };
  });
  const passed=[];
  const ids=await page.evaluate(()=>Object.keys(window.landingQA.cards));
  assert.equal(ids.length,19);
  for(const id of ids.filter(id=>id!=='moon'&&id!=='venus')){
    await page.evaluate(id=>window.landingQA.enter(id),id);
    await page.locator('#landing').waitFor();
    await page.waitForFunction(()=>window.landingQA.frame || window.landingQA.error);
    await page.evaluate(()=>window.landingQA.step(5200));
    const card=await page.evaluate(id=>window.landingQA.cards[id],id);
    if(card.vehicle==='probe'){
      await page.locator('#landing').waitFor({state:'detached'});
      const payload=await page.evaluate(()=>window.landingQA.payload);
      assert.equal(payload?.kind,'gas-probe',id);
      assert.equal(payload.card.id,id);
      assert.equal(payload.state.result,'released');
    } else {
      await page.locator('#landing[data-phase="result"]').waitFor();
      const result=await page.locator('#landing .ld-result').innerText();
      assert.match(result,/부드러운 (?:착륙|접안)/,id);
      await page.locator('#landing-look').click();
      await page.locator('#landing-sky').click();
      assert.ok((await page.locator('#landing .ld-card').innerText()).includes(card.name),id);
      await page.locator('#landing-close').click();
      await page.locator('#landing-drop').click();
      await page.locator('#landing-release').click();
      await page.evaluate(()=>window.landingQA.step(1000));
      assert.match(await page.locator('#landing-white').innerText(),/초/);
      await page.locator('#landing-close').click();
      await page.locator('#landing-journal').click();
      await page.locator('#landing-records').waitFor();
      await page.locator('#landing-close').click();
      await page.locator('#landing-takeoff').click();
      await page.locator('#landing').waitFor({state:'detached'});
    }
    assert.equal(await page.evaluate(()=>window.landingQA.error),undefined,id);
    passed.push(id);
    console.log('PASS',id);
  }
  assert.deepEqual(errors,[]);
  console.log(JSON.stringify({passed,errors},null,2));
} finally { await browser.close(); await server.close(); }
