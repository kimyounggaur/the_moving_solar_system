// Run against the flag-on production preview (QA_URL). Fixed stepping is not a FPS measurement.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
const out=process.env.QA_OUTPUT_DIR||'/tmp/graphics-flight-qa';await mkdir(out,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const page=await browser.newPage({viewport:{width:1280,height:720},reducedMotion:'no-preference'});page.setDefaultTimeout(30000);
const errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(m.text()))errors.push(m.text());});
await page.addInitScript(()=>{
 localStorage.setItem('movingSolarSystem.intro.v1',JSON.stringify({seen:true}));localStorage.setItem('movingSolarSystem.audio.v1',JSON.stringify({enabled:false,volume:0}));
 let renderer;Object.defineProperty(window,'__renderer',{configurable:true,get:()=>renderer,set(value){renderer=value;value.setAnimationLoop=cb=>window.qaFrame=cb;}});
});
const step=async count=>page.evaluate(count=>{const renderer=window.__renderer, original=renderer.render;window.qaTime=Math.max(window.qaTime||0,performance.now());try {for(let i=0;i<count;i++){renderer.render=i===count-1?original:()=>{};window.qaTime+=16.667;window.qaFrame(window.qaTime);}} finally{renderer.render=original;}return window.__dbgState();},count);
try{
 await page.goto(process.env.QA_URL||'http://127.0.0.1:4173/',{waitUntil:'domcontentloaded'});
 await page.waitForFunction(()=>window.__intro?.state().ready,undefined,{timeout:90000});await page.locator('#introGo').click();await page.locator('#intro').waitFor({state:'detached',timeout:90000});await step(2);
 await page.locator('#native-menu summary').click();await page.locator('#navSettings').click();
 const toggle=page.getByRole('button',{name:/최근 비행 경로/});await toggle.waitFor();assert.equal(await toggle.getAttribute('aria-pressed'),'false');await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 await page.keyboard.press('Escape');await page.locator('#viewport').focus();await page.keyboard.press('2');await step(25);
 await page.keyboard.down('ArrowUp');const straight=await step(60);await page.keyboard.down('ArrowLeft');const turn=await step(28);await page.keyboard.up('ArrowLeft');await page.keyboard.up('ArrowUp');
 assert.equal(straight.viewMode,2);assert.equal(straight.graphics.trailEnabled,true);assert.equal(straight.graphics.trailVisible,true);assert.equal(turn.graphics.trailVisible,true);
 await page.screenshot({path:out+'/trail.png'});await page.keyboard.press('1');const cleared=await step(3);assert.equal(cleared.graphics.trailVisible,false);assert.deepEqual(errors,[]);
 const result={straight:straight.graphics,turn:turn.graphics,cleared:cleared.graphics,errors};await writeFile(out+'/report.json',JSON.stringify(result,null,2));console.log(result);
}finally{await browser.close();}
