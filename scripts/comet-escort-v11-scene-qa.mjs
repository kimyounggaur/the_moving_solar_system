// Direct tests of the 3D and no-WebGL renderers at phone-sized stage viewports.
// Run with a Vite dev server and the project browser QA environment.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const base=process.env.QA_URL||'http://127.0.0.1:4191/';
const output=process.env.QA_OUTPUT_DIR||'/tmp/comet-escort-v11-scene-qa';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const checks=[],errors=[];
try{
  const page=await browser.newPage({viewport:{width:800,height:500},deviceScaleFactor:1});
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',msg=>{if(msg.type()==='error')errors.push(msg.text());});
  const fixture=new URL('__comet_escort_scene_fixture.html',base).href;
  await page.route(fixture,route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html><head><meta charset="UTF-8"><style>body{background:#071421;color:white;font:14px system-ui;margin:0;padding:5px}canvas{display:block;width:100%;height:100%}#view{position:relative}#meta{padding:4px}</style></head><body><div id="view"></div><p id="meta"></p></body></html>'}));
  await page.goto(fixture);
  await page.evaluate(async()=>{
    const THREE=await import('/node_modules/three/build/three.module.js');
    const {createEscortScene}=await import('/src/comet-escort/escort-scene.js');
    const {createEscortFlat}=await import('/src/comet-escort/escort-flat.js');
    let scene,renderer;
    const host=document.querySelector('#view');
    window.qaSceneStart=(kind,width,height)=>{
      scene?.dispose();renderer?.dispose();renderer=null;host.replaceChildren();
      host.style.width=width+'px';host.style.height=height+'px';
      if(kind==='flat')scene=createEscortFlat(host);
      else{renderer=new THREE.WebGLRenderer({antialias:true,preserveDrawingBuffer:true});host.append(renderer.domElement);scene=createEscortScene({renderer,mobile:true,reduced:false});}
    };
    window.qaSceneRender=view=>{
      const result=scene.render(view);
      document.querySelector('#meta').textContent=`${view.diameterM} m · ${view.action} · ${result.distanceKm.toFixed(2)} km · beam ${result.beamVisible?'on':'off'}`;
      const canvas=host.querySelector('canvas');const image=document.createElement('canvas');image.width=canvas.width;image.height=canvas.height;
      const ctx=image.getContext('2d');ctx.drawImage(canvas,0,0);const bytes=ctx.getImageData(0,0,image.width,image.height).data;
      let orangePixels=0,litPixels=0;
      for(let i=0;i<bytes.length;i+=4){const r=bytes[i],g=bytes[i+1],b=bytes[i+2];
        // Include antialiased/translucent orange light; exclude the muted tan dust ring.
        if(r>200&&g>r*.62&&g<r*.77&&b>r*.30&&b<r*.47)orangePixels++;
        if(r>128||g>128||b>128)litPixels++;
      }
      return {...result,orangePixels,litPixels};
    };
  });
  for(const kind of ['3d','flat'])for(const [width,height] of [[320,96],[360,140],[640,360]]){
    await page.evaluate(([kind,w,h])=>window.qaSceneStart(kind,w,h),[kind,width,height]);
    for(const diameterM of [500,1000])for(const action of ['front','back']){
      const initial={time:0,diameterM,action,phase:'run',running:true,ships:2,duration:8};
      const [departure,moving,arrived,peri]=await page.evaluate(view=>[window.qaSceneRender({...view,progress:0}),window.qaSceneRender({...view,progress:.125}),window.qaSceneRender({...view,progress:.25}),window.qaSceneRender({...view,time:90,progress:.85})],initial);
      assert.ok(!departure.beamVisible&&!moving.beamVisible&&arrived.beamVisible&&peri.beamVisible,'Beam must await arrival');
      assert.ok(moving.distanceKm>departure.distanceKm&&moving.distanceKm<10,'Approach is visible');
      assert.ok(Math.abs(arrived.distanceKm-10)<1e-8&&Math.abs(peri.distanceKm-10)<1e-8,'Distance remains fixed after arrival');
      if(arrived.orangePixels<=moving.orangePixels+3){
        await page.evaluate(view=>window.qaSceneRender({...view,progress:.25}),initial);
        await page.screenshot({path:`${output}/failed-${kind}-${width}x${height}-${diameterM}-${action}.png`});
      }
      assert.ok(arrived.orangePixels>moving.orangePixels+3,`No bright visible beam pixels: ${kind}, ${width}x${height}, ${diameterM}, ${action} (${moving.orangePixels} -> ${arrived.orangePixels})`);
      assert.ok(peri.litPixels>10,'Near-perihelion rendering remains visible');
      const label=`${kind}/${width}x${height}/${diameterM}/${action}`;checks.push(label);console.log('PASS',label);
      if(diameterM===500&&action==='back')await page.screenshot({path:`${output}/${kind}-${width}x${height}.png`,clip:{x:0,y:0,width:width+10,height:height+38}});
    }
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();await writeFile(`${output}/report.json`,JSON.stringify({checks,errors,limitations:['Emulated stage sizes using Chromium/SwiftShader, no real phone or Safari.']},null,2));
}
