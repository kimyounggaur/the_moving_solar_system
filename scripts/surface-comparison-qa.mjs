// Exercise the real IndexedDB storage and the two-evidence worksheet in a browser.
// Run from the project root with Playwright available and a local Chromium binary.
import {createServer} from 'vite';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';

const {chromium}=createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE||'playwright');
const server=await createServer({
  server:{host:'127.0.0.1',port:0,hmr:false,watch:null},
  plugins:[{
    name:'surface-comparison-qa',
    resolveId(id){ if(id==='/surface-comparison-qa.tsx')return process.cwd()+id; },
    load(id){
      if(id!==process.cwd()+'/surface-comparison-qa.tsx')return;
      return `
        import {createRoot} from 'react-dom/client';
        import Comparison from './src/surface/ui/Comparison';
        import {findSurfaceSite} from './src/surface/cards';
        import {createExpedition, saveExpedition} from './src/surface/ui/persistence';
        import {listConclusions, listObservations} from './src/exploration/journal';
        window.listConclusions = listConclusions;
        if (!(await listObservations()).length) {
          for (const body of ['earth','moon']) {
            const site = findSurfaceSite(body);
            let run = createExpedition(body,site.id,'wheeled');
            for (const kind of ['bump','dust','hop','flight','delay']) {
              const value = kind==='flight' && body==='moon' ? undefined : body==='moon' ? 2 : 1;
              const result = await saveExpedition(run,{kind,title:kind,summary:body+' / '+kind,value,condition:1});
              if(!result.persistent)throw Error(result.reason);
              run = result.run;
            }
          }
        }
        const root = createRoot(document.querySelector('main'));
        root.render(<Comparison bodyId="moon" onClose={()=>root.unmount()}/>);
      `;
    },
  }],
});
let browser;
try {
  await server.listen();
  browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE||'/tmp/chromium',args:['--no-sandbox','--disable-dev-shm-usage']});
  const page=await browser.newPage({viewport:{width:390,height:844}});
  const errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  page.setDefaultTimeout(6000);
  const url=server.resolvedUrls.local[0]+'comparison-test';
  await page.route(url,route=>route.fulfill({contentType:'text/html',body:'<!doctype html><meta charset="UTF-8"><main></main><script type="module" src="/surface-comparison-qa.tsx"></script>'}));
  await page.goto(url);
  const dialog=page.getByTestId('surface-comparison');
  await dialog.waitFor();
  await dialog.locator('article').nth(9).waitFor();
  assert.ok(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth));
  for (const [kind,answer] of [['bump',0],['dust',1],['hop',2],['flight',0],['delay',1]]) {
    const mission='surface-'+kind+'-compare';
    await dialog.locator('select').selectOption(mission);
    for (const i of [0,1]) await dialog.getByRole('checkbox').nth(i).check();
    await dialog.getByRole('radio').nth(answer).check();
    await dialog.locator('textarea').nth(0).fill('관측한 두 값이 달랐다.');
    await dialog.locator('textarea').nth(1).fill('환경에 따라 달라졌다.');
    if(kind==='bump'){
      await dialog.getByText('초안 저장',{exact:true}).click();
      await dialog.getByText('이 기기에 초안을 보관했어요.').waitFor();
      await page.reload();
      await dialog.locator('select').selectOption(mission);
      await dialog.getByText('저장한 초안을 불러왔어요.').waitFor();
      assert.equal(await dialog.locator('textarea').nth(0).inputValue(),'관측한 두 값이 달랐다.');
    }
    await dialog.getByText('결론 저장',{exact:true}).click();
    await dialog.getByText('두 기록과 결론을 저장했어요.').waitFor();
  }
  await page.reload();
  await dialog.waitFor();
  const notes=await page.evaluate(()=>window.listConclusions());
  assert.equal(notes.length,5);
  assert.ok(notes.every(row=>row.completed&&new Set(row.recordIds).size===2));
  await page.keyboard.press('Escape');
  await dialog.waitFor({state:'hidden'});
  assert.deepEqual(errors,[]);
  console.log('PASS | 5 surface comparisons, 10 records, draft resume, durable conclusions, 390px');
} finally {
  await browser?.close();
  await server.close();
}
