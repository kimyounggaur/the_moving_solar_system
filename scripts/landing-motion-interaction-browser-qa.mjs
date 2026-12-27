// Browser interaction/clock QA; use QA_GPU=1 to keep real WebGL drawing.
// Default verifies scene transforms and controls without the slow software rasterizer.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { mkdir } from 'node:fs/promises';
const visual = process.env.QA_VISUAL_DIR;
const {chromium} = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const server = await createServer({
  cacheDir:'node_modules/.vite-remaster-ui',server:{host:'127.0.0.1',hmr:false,watch:null},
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
    qa.renderSample=render;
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
    qa.enter=async (id, origin='observation', useRenderer=true, posterOnly=false)=>{
      qa.frame=null; qa.payloads=[];qa.error=null;
      let card=LANDING_CARDS[id],remaster;
      const mobile=innerWidth<=768;
      if(useRenderer){
        const {prepareRemaster}=await import('/src/landing/remaster/runtime.js');
        const {cardForSite}=await import('/src/landing/landing-cards.js');
        if(id==='mars')card=cardForSite(card,'jezero-real');
        remaster=await prepareRemaster(card,mobile,new AbortController().signal,4000);
        if(!remaster||remaster.missing.length)throw Error('Missing GLBs for '+id);
      }
      qa.done=runLanding({card,remaster, origin, reduced:false, renderer:useRenderer?qa.renderer:undefined,
        qualityLevel:1,mobile,posterOnly,sessionId:'motion-'+id,onDeploy:p=>qa.payloads.push(p)})
        .catch(e=>qa.error=String(e)).finally(()=>remaster?.dispose());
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
  if(process.env.QA_MATRIX==='1'){
    for(const mobile of [true,false]){
      const crane=await page.evaluate(async mobile=>{
        const T=await import('/node_modules/three/build/three.module.js');
        const {getSurfaceCard}=await import('/src/surface/cards/index.ts');
        const {loadTerrain}=await import('/src/surface/core/terrain/source.ts');
        const {loadAssets}=await import('/src/landing/remaster/assets.js');
        const {newVehicle}=await import('/src/surface/core/vehicles/state.ts');
        const {classroomRig}=await import('/src/surface/stage/rigs/classroom-rover.ts');
        const {descentKit}=await import('/src/surface/stage/rigs/descent-kit.ts');
        const {createFinal}=await import('/src/surface/core/landing/final.ts');
        const card=getSurfaceCard('mars'), site=card.sites.find(s=>s.id==='jezero-real');
        const abort=new AbortController();
        const terrain=await loadTerrain(card,site,abort.signal);
        const assets=await loadAssets('mars',mobile,abort.signal,'crane');
        terrain.remasterPart=assets.part;
        const mount={card,site,terrain,rig:'wheeled'};
        const craft=classroomRig(mount), hardware=descentKit(mount,craft.root);
        const scene=new T.Scene(), camera=new T.PerspectiveCamera(57,1,.1,500);
        scene.add(craft.root,hardware.root,new T.HemisphereLight(0xffffff,0x666666,2));
        const model=createFinal(card,'crane');
        const state=newVehicle({...site.spawn,y:0});
        const poses=[];
        for(const t of [0,model.summary.seconds-4,model.summary.seconds,model.duration]){
          const landing=model.at(t);
          state.pose.y=terrain.height(0,0)+landing.heightM;
          const view={state,view:'ground',landing};
          craft.sync(view,.05);hardware.sync(view);
          camera.position.set(9,state.pose.y+5,9);
          camera.lookAt(0,state.pose.y+4,0);
          window.qa.renderSample(scene,camera);
          poses.push({phase:landing.phase,triangles:window.qa.renderer.info.render.triangles,crane:scene.getObjectByName('sky-crane').visible});
        }
        const drawn=[...assets.drawn];
        const refs=new Set();
        scene.traverse(n=>{
          if(n.geometry)refs.add(n.geometry);
          if(n.material)for(const m of [n.material].flat())refs.add(m);
        });
        for(const r of refs)if(!assets.borrowed.has(r))r.dispose();
        abort.abort();
        return {poses,drawn};
      },mobile);
      assert.ok(crane.drawn.includes('sky-crane') && crane.drawn.includes('perseverance-deploy'));
      assert.ok(crane.poses[1].crane && !crane.poses.at(-1).crane);
      assert.ok(crane.poses.every(p=>p.triangles>0 && p.triangles<(mobile?40000:150000)));
      console.log('PASS crane',mobile?'mobile':'high',JSON.stringify(crane));
    }
    const ids=await page.evaluate(async()=>Object.keys((await import('/src/landing/landing-cards.js')).LANDING_CARDS).filter(id=>id!=='venus'));
    const issues=[];
    let layouts=0;
    for(const id of ids){
      for(const [w,h] of [[390,844],[1280,720]]){
        await page.setViewportSize({width:w,height:h});
        await enter(id);
        await get('skip').click();
        for(let i=1;i<=6;i++){
          await page.keyboard.press(String(i));await step(1);
          assert.equal(await page.locator('#landing').getAttribute('data-shot'),String(i));
        }
        if(w===390){
          for(const [width,height] of [[320,568],[360,800],[390,844],[844,390],[1024,768],[1280,720],[1280,820],[1440,900],[1920,1080]]){
            await page.setViewportSize({width,height});
            const fail=await page.evaluate(()=>{
              const buttons=[...document.querySelectorAll('#landing button')].filter(el=>el.offsetWidth);
              const bad=[];
              for(const el of buttons){
                const r=el.getBoundingClientRect();
                if(r.left<-.5||r.top<-.5||r.bottom>innerHeight+.5||r.right>innerWidth+.5||r.width<43.9||r.height<43.9)bad.push(el.id+' clipped');
                for(const b of buttons.slice(buttons.indexOf(el)+1)){
                  const t=b.getBoundingClientRect();
                  if(Math.min(r.right,t.right)>Math.max(r.left,t.left)+1 && Math.min(r.bottom,t.bottom)>Math.max(r.top,t.top)+1)bad.push(el.id+' overlaps '+b.id);
                }
              }
              return bad;
            });
            if(fail.length)issues.push({id,width,height,fail});
            layouts++;
          }
        }
        await get('exit').click();await page.evaluate(()=>window.qa.done);
        assert.equal(await page.locator('#landing').count(),0);
      }
    }
    // The independent Venus lesson owns its own iframe, scene and controls.
    const venusSizes=[[320,568],[360,800],[390,844],[844,390],[1024,768],[1280,720],[1280,820],[1440,900],[1920,1080]];
    for(let i=0;i<10;i++){
      const [width,height]=venusSizes[i%9];
      await page.setViewportSize({width,height});
      const stats=await page.evaluate(async()=>{
        const {mountProbe}=await import('/src/exploration/venus-probe/panel.js');
        const html=(await import('/src/exploration/venus-probe/panel.html?raw')).default;
        const f=document.createElement('iframe');
        f.style.cssText='position:fixed;inset:0;width:100%;height:calc(100% - 52px);border:0';
        const ready=new Promise(ok=>{f.onload=ok;});
        f.srcdoc=html;
        document.body.append(f);
        await ready;
        const c=new AbortController();
        const win=f.contentWindow;
        await mountProbe(win,{reduced:true,forceFallback:false,save:async()=>true,signal:c.signal});
        const doc=win.document,button=doc.querySelector('#ov-start');
        button.scrollIntoView({block:'center'});
        const rect=button.getBoundingClientRect();
        const reachable=doc.elementFromPoint(rect.x+rect.width/2,rect.y+rect.height/2)===button;
        const result={tier:doc.querySelector('#stage canvas')?.dataset.assetTier,
          mode:doc.body.dataset.mode,reachable,width:rect.width,height:rect.height};
        c.abort();f.remove();
        return result;
      });
      assert.equal(stats.mode,'webgl');
      assert.ok(['mobile','high'].includes(stats.tier));
      if(!stats.reachable||stats.width<44||stats.height<44)issues.push({id:'venus',width,height,stats});
      if(i<9)layouts++;
      assert.equal(await page.locator('iframe').count(),0);
    }
    console.log('PASS venus 10 entries and exits');
    console.log(layouts+' layouts, 6 camera inputs per body and tier',JSON.stringify(issues));
    assert.deepEqual(issues,[]);
    for(const id of ['moon','mars','phobos','titan','jupiter']){
      for(let i=0;i<10;i++){
        await enter(id);
        await get('skip').click();await step(3);
        await get('exit').click();await page.evaluate(()=>window.qa.done);
        assert.equal(await page.locator('canvas').count(),1);
        assert.equal(await page.locator('#landing').count(),0);
      }
      console.log('PASS',id,'10 entries and exits');
    }
  }
  assert.deepEqual(errors,[]);
  console.log('PASS numeric Moon fallback and explicit boot poster-only mode; no browser errors');
} finally { await browser.close(); await server.close(); }
