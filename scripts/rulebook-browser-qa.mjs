// Run against a built preview. Optional QA_SECTIONS and QA_OUTPUT_DIR select cases and artifacts.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { selectExplorationTool } from './panel-qa-controls.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const base=process.env.QA_URL || 'http://127.0.0.1:4197';
const output=process.env.QA_OUTPUT_DIR || '/tmp/rulebook-qa';
const browser=await chromium.launch({
  executablePath:process.env.CHROMIUM_EXECUTABLE || undefined,
  args:['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const by=(page,id)=>page.getByTestId(id);
const modal=page=>by(page,'rulebook-dialog');
const guide=page=>by(page,'rulebook-content');
const sidebar=page=>by(page,'rulebook-chapters');
const chapterButtons=page=>sidebar(page).locator('[data-chapter]');
const visible=loc=>loc.waitFor({state:'visible',timeout:20000});
const tick=page=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))));
async function eventually(check,expected,message) {
  const limit=Date.now()+15000;
  let value;
  while(Date.now()<limit) {
    value=await check();
    if(value===expected)return;
    await new Promise(resolve=>setTimeout(resolve,75));
  }
  assert.equal(value,expected,message);
}
const attr=(loc,key,value)=>eventually(()=>loc.getAttribute(key),value,key+' on '+loc);
async function screenshot(page,name) {
  await page.screenshot({path:join(output,name+'.png'),animations:'disabled',timeout:20000});
}
async function start(page,native=false) {
  assert.equal((await page.goto(base,{waitUntil:'domcontentloaded',timeout:60000})).status(),200);
  await page.locator(native?'#introGo':'#intro-exploration').click({timeout:25000});
  if(native)await page.locator('#intro').waitFor({state:'hidden',timeout:25000});
  else await attr(by(page,'exploration-screen'),'data-ready','true');
}
async function openGuide(page,id) {
  const open=by(page,id);
  await visible(open);
  await open.click();
  await visible(modal(page));
  await eventually(()=>page.evaluate(()=>document.querySelector('#rulebook-dialog')?.matches(':modal')),true,'Guide must be a modal dialog');
  assert.equal(await modal(page).getAttribute('aria-modal'),'true');
  assert.equal(await modal(page).getAttribute('aria-labelledby'),'rulebook-title');
  assert.equal(await page.locator('html').getAttribute('data-rulebook-open'),'true');
  return open;
}
async function closeGuide(page,open,escape=true) {
  if(escape)await page.keyboard.press('Escape');
  else await by(page,'rulebook-close').click();
  await modal(page).waitFor({state:'hidden'});
  await eventually(()=>open.evaluate(el=>el===document.activeElement),true,'Launcher focus must be restored');
  assert.equal(await page.locator('html').getAttribute('data-rulebook-open'),null);
}
async function checkHeaderButton(page,id) {
  const loc=by(page,id);
  const b=await loc.boundingBox();
  const vp=page.viewportSize();
  assert.ok(b&&b.width>=43.5&&b.height>=43.5,'Rulebook launcher touch target: '+JSON.stringify(b));
  assert.ok(b.x>=-1&&b.y>=-1&&b.x+b.width<=vp.width+1&&b.y+b.height<=vp.height+1,'Rulebook launcher offscreen: '+JSON.stringify(b));
  return [b.x,b.y,b.width,b.height].map(Math.round);
}
async function checkLayout(page) {
  const layout=await modal(page).evaluate(dialog=>{
    const rect=el=>{
      const {x,y,width,height}=el.getBoundingClientRect();
      return {x,y,width,height};
    };
    const content=dialog.querySelector('.rb-content'), header=dialog.querySelector('.rb-header'), footer=dialog.querySelector('.rb-footer');
    return {
      viewport:[innerWidth,innerHeight],
      modal:rect(dialog),header:rect(header),article:rect(content),footer:rect(footer),
      widths:[dialog.scrollWidth,dialog.clientWidth,content.scrollWidth,content.clientWidth],
      headerWidths:[header.scrollWidth,header.clientWidth],
      renderedFont:getComputedStyle(content.querySelector('.rb-paragraph')||content).fontSize,
    };
  });
  const {modal:m,header:h,article:a,footer:f}=layout;
  const [w,height]=layout.viewport;
  assert.ok(m.x>=-1&&m.y>=-1&&m.x+m.width<=w+1&&m.y+m.height<=height+1,'Rulebook clipped by viewport '+JSON.stringify(layout));
  assert.ok(h.y+h.height<=a.y+1&&a.y+a.height<=f.y+1,'Guide header/footer overlap article '+JSON.stringify(layout));
  assert.ok(a.height>=90&&a.width>=160,'Guide article too small '+JSON.stringify(layout));
  assert.ok(layout.widths[0]<=layout.widths[1]+1&&layout.widths[2]<=layout.widths[3]+1,'Guide horizontal overflow '+JSON.stringify(layout));
  assert.ok(layout.headerWidths[0]<=layout.headerWidths[1]+1,'Header horizontal overflow '+JSON.stringify(layout));
  assert.ok(parseFloat(layout.renderedFont)>=14,'Text unreadable size '+layout.renderedFont);
  return layout;
}
async function selectChapter(page,index) {
  const toggle=by(page,'rulebook-toc-toggle');
  if(!await sidebar(page).isVisible())await toggle.click();
  const selected=chapterButtons(page).nth(index);
  await selected.click();
  await attr(selected,'aria-current','page');
  await visible(guide(page));
}
async function readState(page) {
  return page.evaluate(()=> {
    const state=window.__dbgState();
    return {time:state.solar.time,mode:state.viewMode,target:state.targetId,cam:state.viewPosition,ship:state.shipPosition,input:state.input};
  });
}
async function rows(page) {
  // Read only the records in this test context; the app UI creates them.
  return page.evaluate(()=>new Promise((resolve,reject)=>{
    const request=indexedDB.open('solar-exploration',2);
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('observations')){db.close();resolve([]);return;}
      const read=db.transaction('observations','readonly').objectStore('observations').getAll();
      read.onerror=()=>{db.close();reject(read.error);};
      read.onsuccess=()=>{db.close();resolve(read.result.map(({id,bodyId,measurement})=>({id,bodyId,phase:measurement?.jupiterMagnetic?.phaseId,group:measurement?.jupiterMagnetic?.comparisonId})));};
    };
  }));
}
async function native(page) {
  await start(page,true);
  // Choose a distinct body and camera so injected keyboard shortcuts are observable.
  await page.locator('#viewport').focus();
  await page.keyboard.press('Shift+4');
  await page.keyboard.press('2');
  await eventually(()=>page.evaluate(()=>window.__dbgState().targetId),'earth','Native target selection');
  await eventually(()=>page.evaluate(()=>window.__dbgState().viewMode),2,'Native camera selection');
  const before=await readState(page);
  const open=await openGuide(page,'rulebook-open');
  const frozen=await readState(page);
  await page.keyboard.press('1');
  await page.keyboard.press('Shift+3');
  await page.keyboard.press('i');
  await page.keyboard.down('ArrowUp');
  await page.waitForTimeout(350);
  await page.keyboard.up('ArrowUp');
  await page.keyboard.press('Space');
  assert.deepEqual(await readState(page),frozen,'Rulebook did not freeze native scene/input');
  assert.equal(frozen.mode,before.mode);
  assert.equal(frozen.target,before.target);
  assert.ok(await modal(page).isVisible(),'Unrelated keys closed modal');
  await closeGuide(page,open);
  await eventually(()=>page.evaluate(()=>window.__dbgState().viewMode),2,'Camera restored');
  await eventually(()=>page.evaluate(()=>window.__dbgState().targetId),'earth','Target restored');
  await eventually(async()=> (await readState(page)).time>frozen.time,true,'Native scene must resume advancing on close');
  const after=await readState(page);
  assert.equal(after.mode,before.mode);
  assert.equal(after.target,before.target);
  assert.deepEqual(after.input,{forward:0,turn:0,lift:0},'Held input resumes after closing rulebook');
  return {target:after.target,mode:after.mode,frozen:true,escapeAndFocusRestored:true,neutralInput:true};
}
async function chapters(page) {
  await start(page,true);
  await openGuide(page,'rulebook-open');
  const count=await chapterButtons(page).count();
  assert.ok(count>=10,'Expected substantive chapter coverage');
  const sources=new Set();
  let figures=0,sections=0,lazy=0;
  const chapterList=[];
  for(let n=0;n<count;n++){
    await selectChapter(page,n);
    const title=await guide(page).locator('.rb-chapter-title').innerText();
    const chapterSections=guide(page).locator('.rb-section');
    const sectionCount=await chapterSections.count();
    sections+=sectionCount;
    assert.ok(sectionCount>0,'Empty chapter '+title);
    const illustrations=guide(page).locator('figure');
    const figureCount=await illustrations.count();
    assert.ok(figureCount>0,'No explanatory illustration in '+title);
    figures+=figureCount;
    for(let i=0;i<figureCount;i++){
      const figure=illustrations.nth(i), image=figure.locator('img');
      await figure.scrollIntoViewIfNeeded();
      await eventually(()=>image.evaluate(el=>el.complete&&el.naturalWidth>0&&el.naturalHeight>0).catch(()=>false),true,'Figure did not decode in '+title+' #'+i);
      const item=await image.evaluate(el=>({src:el.src,alt:el.alt,lazy:el.loading,width:el.naturalWidth,height:el.naturalHeight}));
      assert.ok(item.alt.trim(),'Illustration lacks accessible alt text');
      assert.ok((await figure.locator('figcaption').innerText()).trim(),'Illustration lacks figure caption');
      assert.ok(item.width>=200&&item.height>=100,'Unexpected small image '+item.src);
      if(item.lazy==='lazy')lazy++;
      sources.add(item.src);
    }
    assert.equal(await guide(page).locator('.rb-image-unavailable').count(),0,'Broken illustration in '+title);
    if(title.includes('목성')||n===0)await screenshot(page,'chapter-'+n);
    chapterList.push({title,sections:sectionCount,figures:figureCount});
  }
  assert.ok(figures>=35,'Expected large illustrated guide, got '+figures);
  assert.ok(lazy>=10,'Lazy loading not present for offscreen figures');
  assert.ok(await by(page,'rulebook-next').isDisabled(),'Last chapter should disable next');
  await by(page,'rulebook-prev').click();
  assert.ok(!(await by(page,'rulebook-next').isDisabled()));
  await selectChapter(page,0);
  assert.ok(await by(page,'rulebook-prev').isDisabled(),'First chapter should disable previous');
  // Independently check every real asset URL actually served by this app.
  const assets=[];
  for(const url of sources){
    const response=await page.request.get(url,{timeout:30000});
    assert.equal(response.status(),200,'Asset HTTP failure '+url);
    const contentType=response.headers()['content-type'];
    assert.match(contentType,/^image\//,'Non-image asset '+url);
    assets.push({path:new URL(url).pathname,bytes:(await response.body()).byteLength,type:contentType});
  }
  return {chapters:count,sections,figures,uniqueImages:sources.size,lazyFigures:lazy,chapterList,assets};
}
async function search(page) {
  await start(page,true);
  const open=await openGuide(page,'rulebook-open');
  const input=by(page,'rulebook-search');
  await input.focus();
  await page.keyboard.type('123 RP');
  assert.equal(await input.inputValue(),'123 RP','Guide key isolation interfered with text typing');
  await input.fill('목성 오로라');
  await visible(guide(page).locator('.rb-search-result').first());
  const multiTerm=await guide(page).locator('.rb-search-result').count();
  assert.ok(multiTerm>0,'Multi-term search');
  await input.fill('토성');
  await visible(guide(page).locator('.rb-search-result').first());
  const found=await guide(page).locator('.rb-search-result').count();
  assert.ok(found>0);
  const result=guide(page).locator('.rb-search-result').first();
  await result.focus();
  await page.keyboard.press('Enter');
  await eventually(()=>guide(page).locator('.rb-search-results').count(),0,'Keyboard result activation');
  assert.equal(await input.inputValue(),'');
  const focused=await page.evaluate(()=>document.activeElement?.tagName);
  assert.ok(['H2','H3'].includes(focused),'Result target heading focus lost');
  await input.fill('xyz_없는_검색_0123456789');
  await visible(guide(page).locator('.rb-empty-search'));
  await modal(page).getByRole('button',{name:'검색 지우기'}).click();
  assert.equal(await input.inputValue(),'');
  await visible(guide(page).locator('.rb-section').first());
  // Real Tab navigation must stay inside modal, including after scrolling.
  for(let n=0;n<26;n++){
    await page.keyboard.press('Tab');
    assert.ok(await modal(page).evaluate(el=>el.contains(document.activeElement)),'Tab escaped modal');
  }
  for(let n=0;n<26;n++){
    await page.keyboard.press('Shift+Tab');
    assert.ok(await modal(page).evaluate(el=>el.contains(document.activeElement)),'Back-Tab escaped modal');
  }
  await screenshot(page,'search-and-keyboard');
  await closeGuide(page,open,false);
  return {searchTerm:'토성',found,multiTerm,keyboardTyping:true,keyboardNavigation:true,focusTrap:true,emptyResult:true};
}
async function layouts(page) {
  await start(page,true);
  const found=[];
  for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height});
    await tick(page);
    const header=await checkHeaderButton(page,'rulebook-open');
    const open=await openGuide(page,'rulebook-open');
    await selectChapter(page,0);
    const layout=await checkLayout(page);
    const toggle=by(page,'rulebook-toc-toggle');
    if(await toggle.isVisible()){
      await toggle.click();
      await visible(sidebar(page));
      await page.keyboard.press('Escape');
      await sidebar(page).waitFor({state:'hidden'});
      assert.ok(await modal(page).isVisible(),'Escape from mobile contents should close contents first');
      await eventually(()=>toggle.evaluate(el=>el===document.activeElement),true,'Escape from contents must restore toggle focus');
    }
    await screenshot(page,'layout-'+width+'x'+height);
    await closeGuide(page,open);
    found.push({width,height,launcher:header,layout});
  }
  await page.setViewportSize({width:390,height:844});
  const open=await openGuide(page,'rulebook-open');
  // Enlarge CSS root text and the dialog's own text to test wrapping at twice
  // the ordinary size. This is an emulation, not OS accessibility testing.
  await page.evaluate(()=>{
    const dialog=document.querySelector('#rulebook-dialog');
    const size=parseFloat(getComputedStyle(dialog).fontSize);
    document.documentElement.style.fontSize='200%';
    if(parseFloat(getComputedStyle(dialog).fontSize)<size*1.9)dialog.style.fontSize=(size*2)+'px';
  });
  await eventually(()=>guide(page).locator('.rb-paragraph').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize)>=28),true,'Enlarged text test must double rendered paragraphs');
  await tick(page);
  const enlarged=await checkLayout(page);
  assert.ok(parseFloat(enlarged.renderedFont)>=28,'Enlarged text test failed to enlarge paragraphs: '+enlarged.renderedFont);
  await screenshot(page,'layout-390-enlarged-text');
  await page.evaluate(()=>{document.documentElement.style.fontSize='';document.querySelector('#rulebook-dialog').style.fontSize='';});
  await closeGuide(page,open);
  return {viewports:found,enlargedText:enlarged};
}
async function exploration(page) {
  await start(page);
  const screen=by(page,'exploration-screen');
  const select=screen.getByRole('combobox',{name:'천체 선택'});
  await select.selectOption('moon');
  // Moon now recommends the phases classroom; keep this regression focused
  // on the original optical crater instrument instead of the new lesson.
  await selectExplorationTool(page,'optical');
  await visible(by(page,'instrument-panel'));
  const feature=by(page,'observation-feature');
  await feature.selectOption('crater');
  const featureBefore=await feature.inputValue();
  const camera=by(page,'exploration-camera-toggle');
  const modeBefore=await camera.getAttribute('data-mode');
  const before=await rows(page);
  const open=await openGuide(page,'exploration-rulebook-open');
  const inert=await screen.locator('.exploration-flight-content').evaluate(el=>el.inert);
  assert.equal(inert,true,'Underlying exploration must be inert');
  await page.keyboard.press('1');
  await page.keyboard.press('Shift+4');
  await page.keyboard.press('i');
  await page.keyboard.press('r');
  await page.keyboard.press('p');
  await page.keyboard.press('Space');
  await closeGuide(page,open);
  assert.equal(await screen.isVisible(),true,'Escape closed exploration as well as guide');
  assert.equal(await feature.inputValue(),featureBefore,'Guide changed observation feature');
  assert.equal(await camera.getAttribute('data-mode'),modeBefore,'Guide changed camera mode');
  assert.equal(await select.inputValue(),'moon','Guide changed target');
  assert.deepEqual(await rows(page),before,'Opening/reading guide created observations');
  await screenshot(page,'exploration-restored');
  const viewports=[];
  for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height});
    await tick(page);
    viewports.push({width,height,launcher:await checkHeaderButton(page,'exploration-rulebook-open')});
  }
  return {target:'moon',feature:featureBefore,mode:modeBefore,inert:true,focusRestored:true,recordsUnchanged:true,viewports};
}
async function classroom(page) {
  await start(page);
  const select=by(page,'exploration-screen').getByRole('combobox',{name:'천체 선택'});
  await select.selectOption('jupiter');
  await by(page,'recommend-observation').click();
  const lesson=by(page,'jupiter-magnetic-panel');
  await visible(lesson);
  await by(page,'jupiter-half').click();
  await by(page,'jupiter-uv').click();
  await attr(lesson,'data-view','uv');
  const coords=[.587879158,.2858466995];
  const candidates=lesson.locator('[data-candidate-uv]');
  const candidate=await candidates.evaluateAll((nodes,coords)=>nodes.find(el=>{
    const [u,v]=el.dataset.candidateUv.split(',').map(Number);
    return Math.hypot(u-coords[0],v-coords[1])<.001;
  })?.dataset.testid,coords);
  assert.ok(candidate,'No equivalent Jupiter keyboard candidate');
  await by(page,candidate).focus();
  await page.keyboard.press('Enter');
  await attr(by(page,'jupiter-record-A'),'data-state','saved');
  const group=await lesson.getAttribute('data-comparison-id');
  const first=await rows(page);
  assert.equal(first.length,1);
  assert.equal(first[0].group,group);
  assert.equal(first[0].phase,'A');
  const snapshot=()=>lesson.evaluate(el=>({view:el.dataset.view,phase:el.dataset.phase,group:el.dataset.comparisonId,spin:el.dataset.spinAngle,records:el.dataset.recordCount}));
  const saved=await snapshot();
  await page.setViewportSize({width:390,height:844});
  const open=await openGuide(page,'jupiter-rulebook-open');
  assert.match(await guide(page).locator('.rb-chapter-title').innerText(),/목성/,'Classroom launcher should open relevant Jupiter chapter');
  assert.deepEqual(await rows(page),first);
  await page.keyboard.press('1');
  await page.keyboard.press('Space');
  await closeGuide(page,open);
  assert.equal(await lesson.isVisible(),true,'Escape closed lesson as well as guide');
  assert.deepEqual(await snapshot(),saved);
  assert.deepEqual(await rows(page),first,'Guide must preserve same saved record');
  await screenshot(page,'jupiter-record-restored');
  const viewports=[];
  for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height});
    await tick(page);
    viewports.push({width,height,launcher:await checkHeaderButton(page,'jupiter-rulebook-open')});
  }
  return {chapter:'jupiter',group,phase:saved.phase,view:saved.view,records:first,escapeAndFocusRestored:true,viewports};
}

async function zoom(page) {
  await start(page,true);
  const open=await openGuide(page,'rulebook-open');
  const results=[];
  for(const [width,height] of [[320,568],[844,390],[1280,720]]){
    await page.setViewportSize({width,height});
    await tick(page);
    const toggle=by(page,'rulebook-toc-toggle');
    if(!await sidebar(page).isVisible())await toggle.click();
    await by(page,'rulebook-chapter-flight').click();
    const figure=guide(page).locator('figure').filter({has:page.locator('img[src$="/flight-views.webp"]')});
    await visible(figure);
    const launch=figure.getByTestId('rulebook-figure-expand');
    const expected=await figure.locator('img').getAttribute('src');
    await launch.click();
    const viewer=by(page,'rulebook-image-viewer');
    await visible(viewer);
    const viewport=viewer.locator('.rb-image-viewport'), image=viewport.locator('img');
    assert.equal(await image.getAttribute('src'),expected,'Zoom must display same original illustration');
    await eventually(()=>image.evaluate(el=>el.complete&&el.naturalWidth>0),true,'Zoom illustration must decode');
    await attr(by(page,'rulebook-image-fit'),'aria-pressed','true');
    const readGeometry=()=>viewport.evaluate(el=>{
      const box=el.getBoundingClientRect(), im=el.querySelector('img'), shape=im.getBoundingClientRect();
      return {x:box.x,y:box.y,width:box.width,height:box.height,scrollWidth:el.scrollWidth,scrollHeight:el.scrollHeight,clientWidth:el.clientWidth,clientHeight:el.clientHeight,img:[shape.x,shape.y,shape.width,shape.height],natural:[im.naturalWidth,im.naturalHeight]};
    });
    const fit=await readGeometry();
    const [x,y,iw,ih]=fit.img;
    assert.ok(iw>0&&ih>0,'Blank zoom viewer');
    assert.ok(x>=fit.x-1&&y>=fit.y-1&&x+iw<=fit.x+fit.width+1&&y+ih<=fit.y+fit.height+1,'Fit must show entire illustration '+JSON.stringify(fit));
    await screenshot(page,'zoom-fit-'+width+'x'+height);
    await by(page,'rulebook-image-actual').click();
    await attr(by(page,'rulebook-image-actual'),'aria-pressed','true');
    const actual=await readGeometry();
    assert.ok(Math.abs(actual.img[2]-actual.natural[0])<=2,'Actual-size mode must present native image width');
    if(width<actual.natural[0]){
      assert.ok(actual.scrollWidth>actual.clientWidth,'Narrow device actual-size image cannot be panned');
      await viewport.focus();
      await page.keyboard.press('ArrowRight');
      const scrollX=await viewport.evaluate(el=>el.scrollLeft);
      if(scrollX===0){
        let box=await viewport.boundingBox();
        await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
        await page.mouse.wheel(400,0);
      }
      await eventually(()=>viewport.evaluate(el=>el.scrollLeft>0),true,'Actual-size image cannot scroll');
    }
    await screenshot(page,'zoom-actual-'+width+'x'+height);
    await page.keyboard.press('Escape');
    await viewer.waitFor({state:'hidden'});
    assert.ok(await modal(page).isVisible(),'Closing image with Escape also closed rulebook');
    await eventually(()=>launch.evaluate(el=>el===document.activeElement),true,'Image focus not restored');
    await launch.click();
    await visible(viewer);
    await by(page,'rulebook-image-close').click();
    await viewer.waitFor({state:'hidden'});
    assert.ok(await modal(page).isVisible());
    await eventually(()=>launch.evaluate(el=>el===document.activeElement),true,'Image close button did not restore focus');
    results.push({width,height,fit,actual,escapeKeepsGuide:true,imageFocusRestored:true});
  }
  await closeGuide(page,open);
  return {viewports:results};
}
async function lessonEntries(page) {
  await start(page);
  const screen=by(page,'exploration-screen');
  const select=screen.getByRole('combobox',{name:'천체 선택'});
  const scenarios=[
    ['mars','mars-sunset-panel','mars-rulebook-open','mars-sunset-exit','mars-io','화성'],
    ['io','io-volcano-panel','io-rulebook-open','io-volcano-exit','mars-io','이오'],
    ['titan','titan-rain-panel','titan-rulebook-open','titan-exit','titan-lesson',null],
  ];
  const results=[];
  for(const [body,lessonId,button,exit,chapter,prefix] of scenarios){
    await page.setViewportSize({width:390,height:844});
    await select.selectOption(body);
    await by(page,'recommend-observation').click();
    const lesson=by(page,lessonId);
    await visible(lesson);
    const viewports=[];
    for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
      await page.setViewportSize({width,height});
      await tick(page);
      const launchRect=await checkHeaderButton(page,button);
      const back=await by(page,exit).boundingBox();
      assert.ok(back&&back.x>=-1&&back.x+back.width<=width+1&&back.y>=-1&&back.y+back.height<=height+1,'Lesson back button offscreen after adding guide: '+body);
      viewports.push({width,height,launchRect});
    }
    const open=await openGuide(page,button);
    await attr(by(page,'rulebook-chapter-'+chapter),'aria-current','page');
    if(prefix==='화성') {
      assert.ok((await guide(page).locator('.rb-section h3').first().innerText()).startsWith(prefix),'Mars entry begins with wrong section');
      assert.equal(await guide(page).evaluate(el=>el.scrollTop),0);
    } else if(prefix) {
      await eventually(()=>page.evaluate(prefix=>document.activeElement?.textContent?.startsWith(prefix),prefix),true,'Lesson must open its own subsection');
    }
    await closeGuide(page,open);
    assert.ok(await lesson.isVisible(),'Escape closed lesson as well as guide: '+body);
    await by(page,exit).click();
    await visible(by(page,'recommend-observation'));
    results.push({body,chapter,focusRestored:true,viewports});
  }
  assert.equal((await rows(page)).length,0,'Opening class rulebook must not write observations');
  return {lessons:results,recordsUnchanged:true};
}

const tests={native,chapters,search,layouts,zoom,exploration,classroom,'lesson-entries':lessonEntries};
const sections=(process.env.QA_SECTIONS || Object.keys(tests).join(',')).split(',');
const report={url:base,browser:await browser.version(),results:{},failures:{},limitations:['Chromium software rendering and emulated viewport/text size. Physical-device, real OS text scaling and actual screen-reader behavior not tested.']};
await mkdir(output,{recursive:true});
try {
  for(const section of sections){
    assert.ok(tests[section],'Unknown QA_SECTIONS '+section);
    const context=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:'reduce'});
    if(section==='exploration'||section==='lesson-entries'){
      await context.addInitScript(()=>{
        const getContext=HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext=function(kind,...args){
          if(this.classList.contains('exploration-canvas')&&/webgl/i.test(kind))return null;
          return getContext.call(this,kind,...args);
        };
      });
    }
    const page=await context.newPage();
    const pageErrors=[];
    page.setDefaultTimeout(20000);
    page.on('pageerror',error=>pageErrors.push(error.message));
    try{
      const result=await tests[section](page);
      assert.deepEqual(pageErrors,[],'Unexpected page errors');
      report.results[section]={...result,pageErrors};
      console.log('PASS',section);
    }catch(error){
      report.failures[section]={error:String(error.stack||error),pageErrors};
      console.error('FAIL',section,String(error));
      await screenshot(page,'failure-'+section).catch(()=>{});
      process.exitCode=1;
    }finally{
      await context.close();
      await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
    }
  }
}finally{await browser.close();}
