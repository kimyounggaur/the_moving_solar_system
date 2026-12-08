// Run against an already-built Vite preview, including a second preview built
// with VITE_NASA_REMASTER_ENABLED=0 via QA_DISABLED_URL.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base=process.env.QA_URL || 'http://127.0.0.1:4197';
const disabled=process.env.QA_DISABLED_URL;
const output=process.env.QA_OUTPUT_DIR || '/tmp/rulebook-recent-qa';
await mkdir(output,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const report={date:new Date().toISOString(),browser:browser.version(),results:{},errors:[]};
const cases=[
  ['인트로','start','달에서 시작하는 인트로'],
  ['해돋이','start','달에서 시작하는 인트로'],
  ['reduced motion','start','달에서 시작하는 인트로'],
  ['퍼서비어런스','nasa-observation','퍼서비어런스 화성 탐사 로버 전시'],
  ['Perseverance','nasa-observation','퍼서비어런스 화성 탐사 로버 전시'],
  ['Mars 2020','nasa-observation','퍼서비어런스 화성 탐사 로버 전시'],
  ['MOXIE','nasa-observation','퍼서비어런스의 과학 장비와 교육용 모션'],
  ['WATSON','nasa-observation','퍼서비어런스의 과학 장비와 교육용 모션'],
  ['현가장치','nasa-observation','퍼서비어런스의 과학 장비와 교육용 모션'],
  ['워프','kuiper-navigation','카이퍼 벨트 입구까지 워프'],
  ['DART','asteroid-belt','소행성의 길 바꾸기'],
];
async function openApp(url,viewport){
  const context=await browser.newContext({viewport,reducedMotion:'reduce'});
  const page=await context.newPage();page.setDefaultTimeout(20000);
  const errors=[];page.on('pageerror',error=>errors.push(error.message));
  page.on('response',response=>{if(response.status()>=400&&new URL(response.url()).origin===new URL(url).origin)errors.push(`${response.status()} ${response.url()}`);});
  const response=await page.goto(url,{waitUntil:'domcontentloaded',timeout:90000});assert.equal(response.status(),200);
  await page.locator('#introGo').click({timeout:60000});await page.locator('#intro').waitFor({state:'detached'});
  const opener=page.getByTestId('rulebook-open');await opener.click();
  const modal=page.getByTestId('rulebook-dialog');await modal.waitFor();
  return {context,page,modal,opener,errors};
}
async function navigate(page,query,chapter,section){
  const input=page.getByTestId('rulebook-search');const content=page.getByTestId('rulebook-content');
  await input.fill(query);
  const hit=content.locator(`.rb-search-result[data-chapter="${chapter}"]`).filter({has:page.locator('strong').filter({hasText:section})}).first();
  await hit.waitFor();await hit.focus();await page.keyboard.press('Enter');
  await page.waitForFunction(title=>document.activeElement?.tagName==='H3'&&document.activeElement.textContent===title,section);
  assert.equal(await input.inputValue(),'');
  const chapterButton=page.getByTestId('rulebook-chapter-'+chapter);
  assert.equal(await chapterButton.getAttribute('aria-current'),'page');
  return {query,chapter,section};
}
async function enabledRun(viewport) {
  const {context,page,modal,opener,errors}=await openApp(base,viewport);
  try {
    const verified=[];for(const item of cases){
      verified.push(await navigate(page,...item));
      if(item[0]==='인트로'){
        const introImage=modal.locator('img[src="/assets/intro/poster-p.jpg"]').first();
        await introImage.scrollIntoViewIfNeeded();
        await page.waitForFunction(()=>{const img=document.querySelector('#rulebook-dialog img[src="/assets/intro/poster-p.jpg"]');return !!img&&img.complete&&img.naturalWidth>0;});
      }
    }
    await navigate(page,'Perseverance','nasa-observation','퍼서비어런스 화성 탐사 로버 전시');
    const image=modal.locator('img[src="/remaster/mars-2020-perseverance/preview.png"]').first();
    await image.scrollIntoViewIfNeeded();
    await page.waitForFunction(src=>{const img=[...document.querySelectorAll('#rulebook-dialog img')].find(e=>e.getAttribute('src')===src);return !!img&&img.complete&&img.naturalWidth>0;},'/remaster/mars-2020-perseverance/preview.png');
    const dimensions=await modal.evaluate(el=>({modal:[el.scrollWidth,el.clientWidth],content:[el.querySelector('.rb-content').scrollWidth,el.querySelector('.rb-content').clientWidth]}));
    assert.ok(dimensions.modal[0]<=dimensions.modal[1]+1);assert.ok(dimensions.content[0]<=dimensions.content[1]+1);
    await page.screenshot({path:join(output,`recent-${viewport.width}.png`),animations:'disabled'});
    await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
    await page.waitForFunction(()=>document.activeElement?.getAttribute('data-testid')==='rulebook-open');
    assert.deepEqual(errors,[]);
    return {viewport,verified,introImageLoaded:true,roverImageLoaded:true,focusRestored:await opener.evaluate(el=>el===document.activeElement),dimensions,errors};
  } finally {await context.close();}
}
async function disabledRun(){
  if(!disabled)return {status:'not-run',reason:'QA_DISABLED_URL not provided'};
  const {context,page,modal,errors}=await openApp(disabled,{width:1280,height:720});
  try {
    assert.equal(await page.getByTestId('rulebook-chapter-nasa-observation').count(),0);
    for(const query of ['퍼서비어런스','Perseverance','Mars 2020','MOXIE']) {
      await page.getByTestId('rulebook-search').fill(query);
      assert.equal(await page.getByTestId('rulebook-content').locator('.rb-search-result[data-chapter="nasa-observation"]').count(),0,query);
    }
    await navigate(page,'인트로','start','달에서 시작하는 인트로');
    await navigate(page,'워프','kuiper-navigation','카이퍼 벨트 입구까지 워프');
    await page.keyboard.press('Escape');await modal.waitFor({state:'hidden'});
    assert.deepEqual(errors,[]);
    return {status:'pass',nasaChapterAbsent:true,nasaResultsAbsent:true,introAndWarpAvailable:true,errors};
  } finally {await context.close();}
}
try {
  for(const viewport of [{width:1280,height:720},{width:320,height:568}]){
    const id=`enabled-${viewport.width}`;
    try {report.results[id]={status:'pass',...await enabledRun(viewport)};console.log(id,'pass');}
    catch(error){report.results[id]={status:'fail',error:error.stack||String(error)};console.error(id,error.message);}
    await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  }
  try {report.results.disabled=await disabledRun();console.log('disabled',report.results.disabled.status);}
  catch(error){report.results.disabled={status:'fail',error:error.stack||String(error)};console.error('disabled',error.message);}
} finally {await browser.close();await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');}
if(Object.values(report.results).some(item=>item.status==='fail'))process.exitCode=1;
