// Use a production preview. QA_URL, PLAYWRIGHT_MODULE, CHROMIUM_EXECUTABLE,
// QA_OUTPUT_DIR and (for W00) QA_NODE_TESTS/QA_VITEST_TESTS are optional.
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const url=(process.env.QA_URL||'http://127.0.0.1:4196').replace(/\/$/,'');
const out=process.env.QA_OUTPUT_DIR||'/tmp/mercury-venus-baseline';
const viewport={width:1440,height:900};
const compareAt=process.argv.indexOf('--compare');
const compare=compareAt>=0?JSON.parse(await readFile(process.argv[compareAt+1],'utf8')):null;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--num-raster-threads=2']});
const report={commit:process.env.QA_COMMIT||execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),
  date:new Date().toISOString(),browser:await browser.version(),viewport:{...viewport,dpr:1},
  check:{node:Number(process.env.QA_NODE_TESTS)||null,vitest:Number(process.env.QA_VITEST_TESTS)||null,failed:process.env.QA_NODE_TESTS&&process.env.QA_VITEST_TESTS?0:null},
  hashes:{},repeatable:false,venusFrameP95Ms:null,
  limitations:['Headless Chromium SwiftShader, not physical GPU or mobile hardware.','Hashes comparable only under the same browser, graphics and viewport settings.'],errors:[]};
await mkdir(out,{recursive:true});
const hash=p=>p.evaluate(async()=>{window.__render();const r=window.__renderer,gl=r.getContext(),bytes=new Uint8Array(gl.drawingBufferWidth*gl.drawingBufferHeight*4);gl.readPixels(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,gl.RGBA,gl.UNSIGNED_BYTE,bytes);if(gl.getError()!==gl.NO_ERROR)throw Error('RGBA read failed');return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(n=>n.toString(16).padStart(2,'0')).join('');});
async function stableHash(page){await page.waitForLoadState('networkidle');let a=await hash(page);for(let i=0;i<8;i++){await page.waitForTimeout(100);const b=await hash(page);if(a===b)return b;a=b;}throw Error('Hash did not stabilize.');}
const attach=page=>page.on('pageerror',e=>report.errors.push(e.message));
try{
  const page=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});attach(page);
  await page.goto(url+'/?capture&t=3&solar=off',{waitUntil:'domcontentloaded',timeout:90000});await page.waitForFunction(()=>window.__SCENE_READY__,{},{timeout:90000});
  const passes=[];
  for(let pass=0;pass<2;pass++){
    const hashes={};for(const name of ['home','moon','saturn','sun']){
      await page.evaluate(name=>{window.__views[name]();window.__seek(3);},name);hashes[name]=await stableHash(page);
    }passes.push(hashes);
  }
  report.hashes=passes[0];report.repeatable=JSON.stringify(passes[0])===JSON.stringify(passes[1]);
  if(!report.repeatable)throw Error('Repeated hashes differ');
  await page.close();
  if(compare){report.comparison=Object.fromEntries(Object.entries(report.hashes).map(([name,sha])=>[name,sha===compare.hashes[name]]));if(!Object.values(report.comparison).every(Boolean))process.exitCode=1;}
  if(!compare||process.env.QA_PERF==='1'){
    const live=await browser.newPage({viewport,deviceScaleFactor:1,reducedMotion:'reduce'});attach(live);
    await live.goto(url+'/',{waitUntil:'domcontentloaded',timeout:90000});await live.locator('#introGo').click({timeout:90000});await live.locator('#intro').waitFor({state:'hidden',timeout:60000});
    await live.evaluate(()=>window.__select('venus'));await live.waitForLoadState('networkidle');await live.waitForTimeout(2000);
    const duration=30000;
    report.venusFrames=await live.evaluate(duration=>new Promise(resolve=>{const intervals=[];let start,last;function frame(t){if(start===undefined){start=t;last=t;}else{intervals.push(t-last);last=t;}if(t-start<duration)requestAnimationFrame(frame);else resolve(intervals);}requestAnimationFrame(frame);}),duration);
    const samples=[...report.venusFrames].sort((a,b)=>a-b);report.venusFrameP95Ms=samples[Math.floor(.95*samples.length)];report.performance={durationMs:duration,frames:samples.length,p50:samples[Math.floor(.5*samples.length)],p95:report.venusFrameP95Ms};delete report.venusFrames;
    await live.close();
  }
  if(report.errors.length)process.exitCode=1;
}catch(error){report.failure=error.stack||String(error);process.exitCode=1;}
finally{await browser.close();await writeFile(join(out,'report.json'),JSON.stringify(report,null,2));console.log(JSON.stringify(report,null,2));}
