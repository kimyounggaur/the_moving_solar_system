// Verify native observers remain mutually exclusive after merging solar and Venus lessons.
// QA_URL=http://127.0.0.1:4190 PLAYWRIGHT_MODULE=playwright CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/solar-inner-native-integration-qa.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=process.env.QA_URL||'http://127.0.0.1:4190';
const out=process.env.QA_OUTPUT_DIR||'/tmp/solar-inner-integration-qa';
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
await mkdir(out,{recursive:true});
const report={date:new Date().toISOString(),browser:await browser.version(),results:[],errors:[]};
const state=p=>p.evaluate(()=>window.__dbgState());
const view=(p,name,day)=>p.evaluate(async({name,day})=>{window.__views[name](day);window.__render();}, {name,day});
try{
  for(const [width,height] of [[1200,800],[360,640],[390,844],[844,390]]){
    const context=await browser.newContext({viewport:{width,height},deviceScaleFactor:1,hasTouch:width<=844,isMobile:width<=844,reducedMotion:'reduce'});
    const p=await context.newPage();
    p.on('pageerror',e=>report.errors.push(e.message));
    p.on('console',m=>{if(m.type()==='error')report.errors.push(m.text());});
    try{
      await p.goto(url+'/?capture&t=3&solar=off',{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>window.__SCENE_READY__&&window.__views&&window.__dbgState,{},{timeout:90000});
      await view(p,'solarRotation',24.936);
      let s=await state(p);assert.equal(s.solar.rotation.active,true);assert.equal(s.venusDay.active,false);
      await view(p,'venusDay',117);
      await p.waitForFunction(()=>Object.values(window.__dbgState().venusDay.textures).every(state=>state==='ready'),{},{timeout:30000}).catch(()=>{});
      s=await state(p);assert.equal(s.solar.rotation.active,false);assert.equal(s.venusDay.active,true);
      assert.equal(s.venusDay.day,117);assert.equal(s.venusDay.cloudLaps,29.25);
      const box=await p.locator('#venus-day-observation').boundingBox();
      assert.ok(box&&box.x>=0&&box.x+box.width<=width+.5,`Venus panel exceeds ${width}px`);
      const controls=await p.locator('#venus-day-observation button').evaluateAll(elements=>elements.filter(e=>e.getBoundingClientRect().width>0).map(e=>[e.textContent,e.getBoundingClientRect().width,e.getBoundingClientRect().height]));
      assert.ok(controls.every(([,w,h])=>w>=43.5&&h>=43.5),'touch target below 44px');
      await p.screenshot({path:`${out}/venus-${width}x${height}.png`});
      await view(p,'solarRotation',0);
      s=await state(p);assert.equal(s.venusDay.active,false);assert.equal(s.solar.rotation.active,true);
      await view(p,'cometTails');s=await state(p);assert.equal(s.venusDay.active,false);assert.equal(s.solar.rotation.active,false);assert.equal(s.comet.observation.active,true);
      await view(p,'venusDay',29.1875);s=await state(p);assert.equal(s.comet.observation.active,false);assert.equal(s.venusDay.active,true);
      await p.locator('#venus-day-exit').click();s=await state(p);assert.equal(s.venusDay.active,false);
      report.results.push({viewport:[width,height],status:'passed',controls:controls.length,cloudLaps:29.25});
    }catch(error){report.results.push({viewport:[width,height],status:'failed',message:error.message});process.exitCode=1;}
    finally{await context.close();}
  }
}finally{
  await browser.close();
  if(report.errors.length)process.exitCode=1;
  await writeFile(out+'/report.json',JSON.stringify(report,null,2));
  console.log(JSON.stringify(report,null,2));
}
