import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createServer} from 'vite';
import {mkdir,writeFile} from 'node:fs/promises';
const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright-core');
process.env.VITE_SOLAR_GRAPHICS_G='1';
const output=process.env.QA_OUTPUT_DIR||'/tmp/graphics-effects';await mkdir(output,{recursive:true});
const server=await createServer({server:{host:'127.0.0.1',hmr:false,watch:null}});await server.listen();
let browser;try{
 browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 const page=await browser.newPage({viewport:{width:700,height:400}});const errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.on('console',m=>{if(m.type()==='error'&&/Shader Error|VALIDATE_STATUS|GL_INVALID/.test(m.text()))errors.push(m.text());});
 await page.goto(new URL('scripts/graphics-qa/effects-fixture.html',server.resolvedUrls.local[0]).href);
 await page.waitForFunction(()=>window.graphicsSmoke,undefined,{timeout:45000});
 const result={...await page.evaluate(()=>window.graphicsSmoke),errors};await page.screenshot({path:output+'/effects.png'});await writeFile(output+'/report.json',JSON.stringify(result,null,2));
 assert.equal(result.trail,true);assert.equal(result.blur,true);assert.equal(result.glError,0);assert.deepEqual(errors,[]);console.log(result);
}finally{await browser?.close();await server.close();}
