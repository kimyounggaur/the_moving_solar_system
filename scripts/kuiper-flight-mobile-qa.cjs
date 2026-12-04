const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const out = process.env.QA_OUTPUT || 'docs/qa/kuiper-continuous-flight';
const url = process.env.QA_URL || 'http://127.0.0.1:4173/';
fs.mkdirSync(out, { recursive: true });
const report = { environment: { node: process.version, dpr: 1, renderer: 'Chromium SwiftShader', input: 'CDP touch + Playwright keyboard and pointer, frame callback clock stepped at 60 Hz', hardware: 'emulated mobile devices, not physical device measurements' }, viewports: [] };
async function screenshot(page, name) {
 if (process.env.QA_SCREENSHOTS === '1') await page.screenshot({ path: path.join(out, name + '.png') });
}
(async()=>{
 const b=await chromium.launch({executablePath:process.env.CHROMIUM_PATH || undefined,headless:true,args:['--no-sandbox','--enable-webgl','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 report.environment.browser = await b.version();
 for(const [w,h] of [[320,568],[360,640],[844,390]]){
  const r={viewport:[w,h],errors:[]};report.viewports.push(r);let p;
  try{
   p=await b.newPage({viewport:{width:w,height:h},hasTouch:true,isMobile:true,deviceScaleFactor:1,reducedMotion:'reduce'});
   p.on('pageerror',e=>r.errors.push(e.message));
   await p.addInitScript(()=>{let renderer;Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(value){renderer=value;value.setAnimationLoop=cb=>{window.qaFrame=cb;};}})});
   await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
   await p.locator('#introGo').tap({timeout:60000});await p.waitForFunction(()=>!document.querySelector('#intro'),{}, {timeout:60000});
   await p.waitForLoadState('networkidle');await p.evaluate(()=>window.qaTime=performance.now());
   const state=()=>p.evaluate(()=>window.__dbgState());
   const step=(count=2,render=false)=>p.evaluate(({count,render})=>{const r=window.__renderer,original=r.render;try{for(let i=0;i<count;i++){r.render=render&&i===count-1?original:()=>{};window.qaTime+=1000/60;window.qaFrame?.(window.qaTime);}return window.__dbgState();}finally{r.render=original;}},{count,render});
   await step(2,true);
   const click=async(sel)=>{await p.locator(sel).tap({timeout:10000});await step();};
   await click('#navBodies');await click('button[data-id=neptune]');
   if(await p.locator('#native-selector-close').isVisible())await click('#native-selector-close');
   if(!await p.locator('#kuiper-flight-target').isVisible()){
     if(await p.locator('#native-card-fold').isVisible())await click('#native-card-fold');
   }
   await click('#kuiper-flight-target');
   await p.waitForTimeout(700);await step(4,true);
   const s=await state();assert.equal(s.targetId,'arrokoth');r.selected=s.kuiper.speedProfile;
   const ui=await p.evaluate(()=>{
     const rect=node=>{const r=node.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
     const all=[...document.querySelectorAll('#kuiper-flight-panel button,#kuiper-flight-panel select,#kuiper-flight-panel summary,#flight-controls button')].filter(e=>!e.hidden && e.getClientRects().length && getComputedStyle(e).visibility!=='hidden');
     const ctrls=all.map(el=>{const b=rect(el);const x=b.x+b.w/2,y=b.y+b.h/2;const hit=document.elementFromPoint(x,y);return {id:el.id||el.dataset.steer||el.dataset.lift||el.textContent.trim(),...b,clickable:el.contains(hit)}});
     return {viewport:[innerWidth,innerHeight],scrollWidth:document.documentElement.scrollWidth,panel:rect(document.getElementById('kuiper-flight-panel')),controls:ctrls}
   });r.ui=ui;console.log('LAYOUT',w,h,JSON.stringify(ui));
   await screenshot(p, w+'-'+h+'-pilot');
   assert.ok(ui.scrollWidth<=w,'horizontal overflow');assert.ok(ui.controls.every(x=>x.w>=43.9&&x.h>=43.9),'undersized control');assert.ok(ui.controls.every(x=>x.clickable),'clipped or occluded control');
   // Profile selection should return focus to actual flight viewport.
   await p.locator('#kuiper-speed-profile').selectOption('rapid');await step();
   assert.equal((await state()).kuiper.speedProfile,'rapid');
   r.profileFocus=await p.evaluate(()=>document.activeElement.id);
   await p.locator('#viewport').focus();await p.keyboard.down('ArrowUp');await step(120);const speed0=Math.hypot(...(await state()).shipVelocity);
   const brake=await p.locator('#kuiper-flight-brake').boundingBox();await p.mouse.move(brake.x+brake.width/2,brake.y+brake.height/2);await p.mouse.down();
   assert.equal(await p.locator('#kuiper-flight-brake').getAttribute('aria-pressed'),'true');
   await step(120);const speed1=Math.hypot(...(await state()).shipVelocity);await p.mouse.up();await p.keyboard.up('ArrowUp');await step();
   assert.equal(await p.locator('#kuiper-flight-brake').getAttribute('aria-pressed'),'false');
   r.brake={before:speed0,during:speed1};assert.ok(speed1 < speed0, 'brake did not lower speed in the observed near-launch test');
   await p.locator('#viewport').focus();await p.keyboard.down('ArrowUp');await step(3);await click('#kuiper-flight-map');let paused=await state();assert.ok(paused.kuiper.paused);await step(120);assert.deepEqual((await state()).shipPosition,paused.shipPosition);await click('#kuiper-navigation-map [data-side=true]');await screenshot(p, w+'-'+h+'-map');await click('#kuiper-map-close');await p.keyboard.up('ArrowUp');await step();assert.equal((await state()).input.forward,0);r.map=true;
   await click('#kuiper-mini-map summary');
   assert.ok(await p.locator('#kuiper-mini-map').evaluate(el => el.open));assert.ok(!(await state()).kuiper.paused);
   assert.ok(await p.locator('#kuiper-mini-map canvas').evaluate(el => el.width>0 && el.height>0));
   await click('#kuiper-mini-map summary');assert.ok(!(await p.locator('#kuiper-mini-map').evaluate(el => el.open)));r.minimap=true;
   await p.locator('#viewport').focus();const cdp=await p.context().newCDPSession(p);
   const up=await p.locator('#flight-pad [data-steer=forward]').boundingBox(),lift=await p.locator('#flight-lift [data-lift="1"]').boundingBox();
   const tp=(box,id)=>({id,x:box.x+box.width/2,y:box.y+box.height/2,radiusX:3,radiusY:3,force:1});
   const a=tp(up,1),bb=tp(lift,2);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,bb]});
   await step();const two=await state();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[a]});
   await step();const one=await state();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
   await step();const zero=await state();r.multiTouch={two:two.input,one:one.input,zero:zero.input};console.log('TOUCH',w,h,r.multiTouch);
   assert.deepEqual([two.input.forward,two.input.lift],[1,1]);assert.deepEqual([one.input.forward,one.input.lift],[0,1]);assert.deepEqual([zero.input.forward,zero.input.lift],[0,0]);
   await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a]});await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[a,bb]});await step();await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[bb]});await step();const other=await state();assert.deepEqual([other.input.forward,other.input.lift],[1,0]);await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});await step();const cancelled=await state();assert.deepEqual([cancelled.input.forward,cancelled.input.lift],[0,0]);r.multiTouch.other=other.input;r.multiTouch.cancelled=cancelled.input;
   await p.locator('#viewport').focus();await p.keyboard.press('4');await step(10,true);
   assert.equal((await state()).viewMode,4);assert.ok(await p.locator('#kuiper-flight-panel').isVisible());assert.ok(!(await p.locator('#kuiper-speed-profile').isVisible()));assert.ok(!(await p.locator('#kuiper-flight-brake').isVisible()));await screenshot(p, w+'-'+h+'-free');
   await p.locator('#viewport').focus();await p.keyboard.press('1');await step(10);
   assert.equal((await state()).viewMode,1);r.mode4=true;
   if (w===844) {
     const count=()=>p.evaluate(()=>({canvases:document.querySelectorAll('canvas').length,maps:document.querySelectorAll('#kuiper-navigation-map').length,navHUDs:document.querySelectorAll('#kuiper-flight-panel').length,geometries:window.__renderer.info.memory.geometries,textures:window.__renderer.info.memory.textures}));
     const values=[];
     for (let n=1;n<=20;n++){
       await click('#kuiper-flight-map');await click('#kuiper-map-close');
       await p.locator('#viewport').focus();await p.keyboard.press('4');await step(2);await p.keyboard.press('1');await step(2);
       if ([1,10,20].includes(n)) values.push({cycle:n,...await count()});
     }
     for (const v of values) assert.deepEqual([v.canvases,v.maps,v.navHUDs],[values[0].canvases,values[0].maps,values[0].navHUDs]);
     r.mapAndViewCycles=values;
   }
   assert.deepEqual(r.errors,[]);r.pass=true;
  }catch(e){r.error=String(e.stack||e);console.log('FAIL',w,h,r.error);process.exitCode=1;}finally{await p?.close();fs.writeFileSync(path.join(out,'mobile-ui.json'),JSON.stringify(report,null,2)+'\n');}
 }
 await b.close();
})().catch(e=>{console.error(e);process.exitCode=1;});
