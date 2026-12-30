import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdir,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {join} from 'node:path';
import {createServer} from 'vite';
import {TERMS} from '../../src/sky-to-space/terms.js';

// Deterministic T04 developer comparison, not a real-device benchmark.
// PLAYWRIGHT_MODULE=playwright-core CHROMIUM_EXECUTABLE=/path/to/chromium BUILD_CASE=S3 node scripts/sky-to-space-qa/compare.mjs
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const variant=process.env.BUILD_CASE??'S2';
assert.ok(['S2','S3'].includes(variant),'T04 comparison expects BUILD_CASE=S2 or S3');
const sha=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
const dirty=!!execFileSync('git',['status','--porcelain'],{encoding:'utf8'}).trim();
const out=process.env.QA_OUTPUT_DIR??`/tmp/sky-compare-${sha.slice(0,7)}-${variant}`;
const dest=join(out,'captures');await mkdir(dest,{recursive:true});
Object.assign(process.env,{VITE_SOLAR_SKY_S:'1',VITE_SOLAR_SKY_MAIN_EARTH:'1',
  VITE_SOLAR_SKY_VOLUME:variant==='S3'?'1':'0',VITE_SOLAR_GRAPHICS_G:variant==='S3'?'1':'0',
  VITE_CELESTIAL_TRAVEL_ENABLED:'1',VITE_LANDING_REMASTER:'1',VITE_SOLAR_SKY_DISABLE:''});
const server=await createServer({cacheDir:'node_modules/.vite-sky-compare-'+variant,
  server:{host:'127.0.0.1',port:4203,hmr:false,watch:null}});
await server.listen();
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={sha,dirty,variant,method:'T04 fixed-height local scene fixture, Chromium SwiftShader, explicitly fixed quality and DPR=1; not production/device timing.',
  notes:['E07 compares flat and curved cross-sections in the lesson panel; its actual geometric planet occlusion stays enabled even when the effect is off. See lesson.mjs for panel UI.','S3 forces Q2 mobile/Q3 desktop in this rendering fixture; normal session quality selection and downshift are deliberately bypassed. S2 uses lightweight cloud path.','E03 OFF also disables dependent E04.','Physical accuracy, image interpretation and accessibility require human/device review. No visual-pass assertion based solely on screenshots.'],pairs:[],errors:[]};
const rows=[];
const check=(term,on,off)=>{
  assert.equal(on.glError,0);assert.equal(off.glError,0);assert.equal(on.exposure,1.05);assert.equal(off.exposure,1.05);
  const a=on.scene,b=off.scene;
  if(term.id==='E03'){assert.equal(b.world.cloudMode,'off');assert.equal(a.world.cloudMode,variant==='S3'?'volume':'thin');}
  if(term.id==='E05'){assert.equal(a.coneVisible,true);assert.equal(b.coneVisible,false);}
  if(term.id==='E08')assert.ok(a.plumeRadius>b.plumeRadius,'expanding plume should be wider than fixed plume');
  if(term.id==='E09'){assert.ok(a.world.starCount>0);assert.equal(b.world.starCount,0);}
  if(term.id==='E11'){assert.ok(a.exposureEV>0);assert.equal(b.exposureEV,0);}
  if(term.id==='E12'){assert.ok(a.flareAlpha>0);assert.equal(b.flareAlpha,0);}
};
try {
  for(const [width,height,mobile] of [[390,844,true],[1280,720,false]]){
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1});
    page.on('pageerror',e=>report.errors.push(e.message));
    page.on('console',m=>{if(/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(m.text()))report.errors.push(m.text().slice(0,700));});
    try{
      await page.goto(server.resolvedUrls.local[0]+'scripts/sky-to-space-qa/scene-fixture.html');
      await page.waitForFunction(()=>window.ready===true);
      await page.evaluate(opts=>window.createScene(opts),{mobile,borrow:!mobile});
      const level=variant==='S3'?(mobile?2:3):(mobile?1:2);
      const quality=variant==='S3'?(mobile?{quality:2,cloudScale:.375,viewSteps:8,lightSteps:1}:{quality:3,cloudScale:.5,viewSteps:16,lightSteps:3}):{quality:level,cloudScale:0,viewSteps:0,lightSteps:0};
      // Load the catalogue before any pair starts; every ON/OFF pair sees the same catalogue.
      await page.evaluate(p=>window.drawHeight(p),{hM:100000,...quality});
      if(!await page.waitForFunction(p=>window.drawHeight(p).scene.world.starSource==='XHIP',{hM:100000,...quality},{timeout:15000,polling:250}).catch(()=>false))
        report.notes.push(`${width}x${height}: catalogue unavailable; deterministic model fallback used`);
      for(const term of TERMS){
        const {heightM,heightsKm,...preset}=term.preset;
        const input={hM:heightM,...preset,...quality,exposureEV:term.id==='E11'?.5:.1};
        const data={};
        for(const state of ['on','off']){
          const off=state==='off'?(term.id==='E03'?['E03','E04']:[term.id]):[];
          const frame=await page.evaluate(p=>window.drawHeight(p),{...input,off});
          const name=`${width}x${height}-${term.id}-${state}.png`;
          const png=await page.screenshot({path:join(dest,name),animations:'disabled'});
          data[state]={...frame,name,hash:createHash('sha256').update(png).digest('hex')};
          rows.push({width,height,term:term.id,state,hM:heightM,quality:level,glError:frame.glError,
            drawCalls:frame.scene.drawCalls,triangles:frame.scene.triangles,cloudMode:frame.scene.world.cloudMode,
            stars:frame.scene.world.starCount,filename:name});
        }
        const pair={width,height,term:term.id,input,sameImage:data.on.hash===data.off.hash,...data};
        try{check(term,data.on,data.off);pair.numerical='pass';}catch(e){pair.numerical='fail';report.errors.push(`${width}x${height} ${term.id}: ${e.message}`);}
        report.pairs.push(pair);
      }
      const released=await page.evaluate(()=>window.disposeScene());
      if(mobile)assert.deepEqual(released,{geometries:0,textures:0});
    }catch(e){report.errors.push(`${width}x${height}: ${e.stack??e}`);}
    finally{await page.close();}
  }
}finally{
  report.captures=rows.length;report.passed=rows.length===48&&!report.errors.length;
  await writeFile(join(out,'summary.json'),JSON.stringify(report,null,2));
  const cols=['width','height','term','state','hM','quality','glError','drawCalls','triangles','cloudMode','stars','filename'];
  await writeFile(join(out,'frames.csv'),[cols.join(','),...rows.map(row=>cols.map(k=>row[k]).join(','))].join('\n')+'\n');
  await writeFile(join(out,'checks.md'),`# T04 ${variant} comparison\n\n${report.passed?'Automated numeric checks passed':'Automated checks incomplete or failed'}. ${rows.length}/48 captures.\n\n${report.notes.map(t=>'- '+t).join('\n')}\n\n| Viewport | Effect | Numeric | Byte-identical PNG |\n|---|---|---|---|\n${report.pairs.map(p=>`| ${p.width}×${p.height} | ${p.term} | ${p.numerical} | ${p.sameImage?'yes · review':'no'} |`).join('\n')}\n\n## Errors\n${report.errors.length?report.errors.map(e=>'- '+e).join('\n'):'None.'}\n`);
  await browser.close();await server.close();
}
console.log(`T04 ${variant}: ${rows.length}/48 captures, ${report.errors.length} error(s), ${out}`);
if(!report.passed)process.exitCode=1;
