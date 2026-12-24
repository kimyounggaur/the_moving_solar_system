// Chromium API smoke test for real sample decode/playback; not a listening test
// or a claim that autoplay works on physical iOS/Android devices.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const server=await createServer({cacheDir:'node_modules/.vite-probe-landing-audio-qa',
  server:{host:'127.0.0.1',hmr:false,watch:null},
  optimizeDeps:{include:['react','react/jsx-runtime','react/jsx-dev-runtime','react-dom/client','three','three/addons/utils/BufferGeometryUtils.js']}});
let browser;
const sprite='/assets/landing/phase-cues.mp3';
try{
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1000,height:750},reducedMotion:'no-preference'});
  page.setDefaultTimeout(45000);
  const errors=[],requests=[];
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',request=>{if(new URL(request.url()).pathname===sprite)requests.push(request.url());});
  await page.addInitScript(()=>{
    localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));
    localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
    let renderer;
    Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(v){renderer=v;v.setAnimationLoop=cb=>{window.qaFlight=cb;};}});
    window.qaStep=(count,paint=false)=>{
      const r=renderer,draw=r.render;window.qaTime??=performance.now();
      try{for(let i=0;i<count;i++){r.render=paint&&i===count-1?draw:()=>{};window.qaTime+=1000/30;window.qaFlight?.(window.qaTime);}}finally{r.render=draw;}
    };
    const report=window.qaAudio={decoded:[],started:[],stops:0,closed:0};
    const tracked=new WeakSet(),contexts=new WeakSet();
    const decode=AudioContext.prototype.decodeAudioData;
    AudioContext.prototype.decodeAudioData=function(...args){
      return decode.apply(this,args).then(buffer=>{
        if(Math.abs(buffer.duration-7.45)<.15){report.decoded.push(buffer.duration);contexts.add(this);}
        return buffer;
      });
    };
    const start=AudioBufferSourceNode.prototype.start,stop=AudioBufferSourceNode.prototype.stop,close=AudioContext.prototype.close;
    AudioBufferSourceNode.prototype.start=function(...args){
      if(contexts.has(this.context)){tracked.add(this);report.started.push({offset:args[1],duration:args[2]});}
      return start.apply(this,args);
    };
    AudioBufferSourceNode.prototype.stop=function(...args){
      if(tracked.has(this))report.stops++;
      return stop.apply(this,args);
    };
    AudioContext.prototype.close=function(...args){
      if(contexts.has(this))report.closed++;
      return close.apply(this,args);
    };
  });
  await page.goto(server.resolvedUrls.local[0],{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__intro?.state().ready,null,{timeout:90000});
  await page.locator('#introGo').click();
  await page.locator('#intro').waitFor({state:'detached',timeout:90000});
  await page.evaluate(()=>window.qaStep(3,true));
  assert.equal(await page.evaluate(()=>window.__probeLandingQA('mercury')),true);
  await page.evaluate(()=>window.qaStep(25,true));
  await page.locator('#flight-probe').click();
  const landing=page.getByTestId('probe-landing');
  await landing.waitFor({state:'visible'});
  assert.equal(await landing.getAttribute('data-phase'),'plan');
  const setAudio=(enabled,volume)=>page.evaluate(([enabled,volume])=>localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled,volume})),[enabled,volume]);
  // A persisted opt-in is enough; the real begin button supplies the gesture.
  await setAudio(true,55);
  await page.getByTestId('landing-auto').click();
  await page.waitForFunction(()=>window.qaAudio.started.length>0,null,{timeout:10000});
  const before=await page.evaluate(()=>window.qaAudio);
  assert.equal(before.decoded.length,1);
  assert.equal(before.started.length,1);
  assert.deepEqual(before.started[0],{offset:0,duration:2.48});
  assert.equal(requests.length,1);
  await page.getByTestId('landing-skip').click();
  await page.getByTestId('landing-result').waitFor();
  const skipped=await page.evaluate(()=>window.qaAudio);
  assert.ok(skipped.stops>before.stops,'Skip did not stop the active sprite source');
  assert.equal(skipped.closed,1);
  await page.getByTestId('landing-replay').click();
  await setAudio(false,55);
  await page.getByTestId('landing-auto').click();
  await page.waitForTimeout(1000);
  assert.equal(requests.length,1,'Disabled landing fetched audio');
  assert.equal((await page.evaluate(()=>window.qaAudio)).started.length,1);
  await page.getByTestId('landing-skip').click();
  await page.getByTestId('landing-result').waitFor();
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.getByTestId('landing-replay').click();
  await setAudio(true,55);
  await page.getByTestId('landing-auto').click();
  await page.getByTestId('landing-result').waitFor();
  await page.waitForTimeout(300);
  assert.equal(requests.length,1,'Reduced-motion landing fetched audio');
  assert.equal((await page.evaluate(()=>window.qaAudio)).started.length,1);
  assert.equal(errors.length,0,errors.join('\n'));
  console.log(JSON.stringify({requests:requests.length,...await page.evaluate(()=>window.qaAudio),
    optedIn:true,skipStops:true,disabledNoFetch:true,reducedMotionNoFetch:true,pageErrors:errors}));
}finally{await browser?.close();await server.close();}
