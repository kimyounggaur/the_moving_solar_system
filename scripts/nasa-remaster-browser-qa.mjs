import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
const catalog=JSON.parse(readFileSync(new URL('../src/remaster/catalog.json',import.meta.url)));
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'playwright');
const b=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
try{
 const p=await b.newPage({viewport:{width:1280,height:820}}); const errors=[], requests=[];
 p.on('pageerror',e=>errors.push(e.message));p.on('request',r=>requests.push(r.url()));
 await p.goto(process.env.QA_URL||'http://127.0.0.1:4197',{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>window.__intro?.state?.().ready&&document.querySelector('#introGo.show:enabled'),null,{timeout:120000});
 await p.locator('#introGo').click();await p.locator('#intro').waitFor({state:'detached',timeout:120000});
 assert.equal(requests.filter(x=>x.includes('/remaster/')&&x.endsWith('.glb')).length,0);
 await p.locator('#native-menu summary').click();await p.locator('#remaster-open').click();
 const dialog=p.locator('.remaster-dialog');await dialog.waitFor({timeout:60000});
 for (const id of catalog.filter(x=>['mission','local-terrain'].includes(x.kind)).map(x=>x.id)){
  await dialog.locator('[data-id="'+id+'"]').click();
  await p.waitForFunction(()=>document.querySelector('.remaster-dialog [data-status]')?.textContent==='3D 자료 준비 완료',null,{timeout:90000});
  console.log('GLB rendered',id);
 }
 await dialog.locator('[data-memo]').fill('관측 테스트');await dialog.locator('[data-save]').click();assert.ok((await p.evaluate(()=>localStorage.getItem('movingSolarSystem.nasaObservation.v1'))).includes('관측 테스트'));
 await dialog.locator('[data-id="moon-lunar-far-side"]').click();await p.waitForFunction(()=>{const i=document.querySelector('.remaster-dialog [data-preview]');return i?.complete && i.naturalWidth===3000;});await dialog.locator('[data-zoom-in]').click();await dialog.locator('[data-id="mars-viking-map"]').click();await p.waitForFunction(()=>{const i=document.querySelector('.remaster-dialog [data-preview]');return i?.complete && i.naturalWidth===1440;});await dialog.locator('#remaster-filter').selectOption('reference');await dialog.locator('#remaster-search').fill('A Hidden Sea');await p.waitForFunction(()=>document.querySelector('.remaster-dialog [data-count]')?.textContent!=='0개 자료');assert.ok(await dialog.locator('[data-files] a').count()>0);await dialog.locator('#remaster-search').fill('어떤자료도없음');assert.equal(await dialog.locator('[data-count]').textContent(),'0개 자료');await dialog.locator('#remaster-search').fill('');await dialog.locator('#remaster-filter').selectOption('image');await dialog.locator('[data-id="mars-viking-map"]').click();await p.screenshot({path:'/tmp/nasa-remaster-expanded-qa.png'});
 await dialog.locator('[data-close]').click();await dialog.waitFor({state:'detached'});
 assert.equal(await p.evaluate(()=>window.__dbgState().viewMode),1);
 assert.deepEqual(errors,[]);console.log('PASS lazy loading, all catalog models, verified images, archive search, record, close, existing view');
}finally{await b.close();}
