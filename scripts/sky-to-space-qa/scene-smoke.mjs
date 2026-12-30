import {createServer} from 'vite';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const out=process.env.QA_OUTPUT||'/tmp/sky-scene-qa';
await mkdir(out,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',port:4193,strictPort:true}});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const results=[], errors=[];
try{
 for(const [width,height,mobile] of [[390,844,true],[1280,720,false]]){
  const page=await browser.newPage({viewport:{width,height}});
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:4193/scripts/sky-to-space-qa/scene-fixture.html');
  await page.waitForFunction(()=>window.ready===true);
  await page.evaluate(opts=>window.createScene(opts),{mobile,borrow:!mobile});
  const cases=[
    {id:'liftoff',hM:0,sunElevationDeg:1.2},
    {id:'cone',hM:1800,coneAgeS:.35},
    {id:'cloud-lite',hM:6000,sunElevationDeg:8},
    {id:'cloud-volume',hM:6000,sunElevationDeg:8,quality:3},
    {id:'rising-sun',hM:19700.4},
    {id:'cloud-cover',hM:21000,cloudCover:true},
    {id:'flare-off',hM:19700.4,off:['E12']},
    {id:'space',hM:400000,throttle01:0,exposureEV:.6}
  ];
  for(const {id,...input} of cases){
    const data=await page.evaluate(input=>window.drawHeight(input),input);
    const name=`${width}-${height}-${id}`;
    await page.screenshot({path:join(out,name+'.png')});
    results.push({name,...data});
    assert.equal(data.glError,0,name);
    assert.equal(data.exposure,1.05,name);
    assert.ok(data.scene.drawCalls<=(mobile?90:180),name+' draw calls');
    assert.ok(data.scene.triangles<=(mobile?160000:500000),name+' triangles');
    if(id==='cone')assert.equal(data.scene.coneVisible,true,name);
    if(id==='space'){assert.equal(data.scene.plumeActive,false,name);assert.equal(data.scene.coneVisible,false,name);}
    if(id==='cloud-volume')assert.equal(data.scene.world.cloudMode,'volume',name);
    if(id==='rising-sun')assert.ok(data.scene.flareAlpha>.01,name);
    if(id==='cloud-cover'||id==='flare-off')assert.equal(data.scene.flareAlpha,0,name);
  }
  const released=await page.evaluate(()=>window.disposeScene());
  results.push({name:`${width}-dispose`,released});
  // The borrowed desktop model may retain its own textures and geometry.
  // No additional render-target or lesson geometry should grow on repeats.
  if(mobile)assert.deepEqual(released,{geometries:0,textures:0});
  if(mobile){
    for(let repeat=0;repeat<10;repeat++){
      await page.evaluate(()=>window.createScene({mobile:true,borrow:false}));
      const v=await page.evaluate(()=>window.drawHeight({hM:6000,quality:3}));
      assert.equal(v.glError,0,'repeat '+repeat);
      const disposed=await page.evaluate(()=>window.disposeScene());
      assert.deepEqual(disposed,released,'repeat '+repeat+' resource counts');
    }
    results.push({name:'390-844-repeat10',released});
  }
  await page.close();
 }
 assert.equal(errors.length,0,errors.join('\n'));
}finally{
 await writeFile(join(out,'report.json'),JSON.stringify({results,errors},null,2));
 await browser.close();await server.close();
}
console.log(`Scene smoke: ${results.length} rows; 16 actual framebuffer captures in ${out}`);
