// Run against a built preview. Optional QA_SECTIONS and QA_OUTPUT_DIR select cases and artifacts.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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
const recentChapters=['real-sky','habitable-zone','moon-phases','moon-landing','probe-landing','mars-seasons','kuiper-navigation','phobos-exploration','deimos-exploration','asteroid-belt','jupiter-system'];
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
    const request=indexedDB.open('solar-exploration');
    request.onerror=()=>reject(request.error);
    request.onsuccess=()=>{
      const db=request.result;
      if(!db.objectStoreNames.contains('observations')){db.close();resolve([]);return;}
      const read=db.transaction('observations','readonly').objectStore('observations').getAll();
      read.onerror=()=>{db.close();reject(read.error);};
      read.onsuccess=()=>{db.close();resolve(read.result.map(({id,bodyId,measurement})=>({
        id,bodyId,phase:measurement?.jupiterMagnetic?.phaseId,group:measurement?.jupiterMagnetic?.comparisonId,
        scenario:measurement?.scenario,moonDay:measurement?.moonPhases?.day,marsSol:measurement?.marsSeasons?.sol,
      })));};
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
  const ids=await chapterButtons(page).evaluateAll(buttons=>buttons.map(button=>button.dataset.chapter));
  assert.ok(count>=16,'Expected all original and new chapters');
  assert.equal(new Set(ids).size,ids.length,'Duplicate chapter IDs');
  for(const id of recentChapters)assert.ok(ids.includes(id),'Missing chapter '+id);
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
    if(recentChapters.includes(ids[n])){
      assert.ok(sectionCount>=3,'Not enough new sections in '+ids[n]);
      assert.ok(figureCount>=3,'Not enough explanatory illustrations in '+ids[n]);
      await screenshot(page,'chapter-'+ids[n]);
    }
    if(ids[n]==='missions')assert.equal(title,'서른다섯 관측 미션 완성하기');
    if(title.includes('목성')||n===0)await screenshot(page,'chapter-'+n);
    chapterList.push({id:ids[n],title,sections:sectionCount,figures:figureCount});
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
  const recentSearches=[];
  for(const [query,chapter] of [['동주기 자전','moon-phases'],['화성의 계절','mars-seasons'],['워프','kuiper-navigation'],['아로코스','kuiper-navigation']]){
    const expectedTitle=await by(page,'rulebook-chapter-'+chapter).locator('.rb-chapter-name').textContent();
    await input.fill(query);
    const hits=guide(page).locator('.rb-search-result').filter({has:page.locator('.rb-result-context').filter({hasText:expectedTitle})});
    await visible(hits.first());
    const matches=await hits.count();
    await hits.first().click();
    await attr(by(page,'rulebook-chapter-'+chapter),'aria-current','page');
    assert.equal(await input.inputValue(),'');
    assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'H3','New chapter search must focus the matching section');
    recentSearches.push({query,chapter,matches});
  }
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
  return {searchTerm:'토성',found,multiTerm,recentSearches,keyboardTyping:true,keyboardNavigation:true,focusTrap:true,emptyResult:true};
}
async function integratedSearch(page) {
  await start(page,true);
  const open=await openGuide(page,'rulebook-open');
  const input=by(page,'rulebook-search');
  const searchResults=()=>guide(page).locator('.rb-search-result');
  const cases=[
    ['워프','kuiper-navigation','카이퍼 벨트 입구까지 워프',true],
    ['WARP','kuiper-navigation','카이퍼 벨트 입구까지 워프',true],
    ['카이퍼벨트','kuiper-navigation'],
    ['아로코스 목표 지정','kuiper-navigation'],
    ['Shift+1','flight'],
    ['Shift + 1','flight'],
    ['방향키 수동 조종','flight'],
    ['Enceladus','icy-moons'],
    ['플레어','sun-earth'],
    ['자력계','field-tools'],
    ['분광기','optical-tools'],
    ['동주기 자전','moon-phases'],
    ['화성 극관','mars-seasons'],
    ['화성의 계절','mars-seasons'],
    ['목성 오로라','jupiter-lesson'],
    ['포보스','phobos-exploration','포보스에 직접 접근하기',true],
    ['Phobos','phobos-exploration','포보스에 직접 접근하기',true],
    ['화성의 위성','phobos-exploration','포보스에 직접 접근하기',true],
    ['포보스 목표 지정','phobos-exploration','포보스에 직접 접근하기',true],
    ['스틱니','phobos-exploration','스틱니 충돌구 촬영하기',true],
    ['Stickney','phobos-exploration','스틱니 충돌구 촬영하기',true],
    ['충돌구 촬영','phobos-exploration','스틱니 충돌구 촬영하기',true],
    ['포보스 사진','phobos-exploration','스틱니 충돌구 촬영하기',true],
    ['서쪽에서 뜨는 달','phobos-exploration','포보스는 왜 서쪽에서 뜰까?',true],
    ['데이모스와 비교','phobos-exploration','포보스는 왜 서쪽에서 뜰까?',true],
    ...['데이모스','Deimos','deimos','화성의 바깥 위성','데이모스 목표 지정'].map(query => [query,'deimos-exploration','데이모스에 직접 접근하기',true]),
    ...['데이모스 촬영','화성 가장자리','화성 배경 사진','데이모스 일지'].map(query => [query,'deimos-exploration','화성 가장자리에 걸쳐 찍기 · 저장한 사진 열기',true]),
    ...['같은 지형 다른 빛','데이모스 그림자','하이라이즈','HiRISE'].map(query => [query,'deimos-exploration','조명 전환과 실제 관측 사진 비교',true]),
    ...['한 솔 뒤','같은 현지 시각','데이모스 뜨는 방향','화성의 두 달'].map(query => [query,'deimos-exploration','같은 시각의 하늘과 두 위성 비교',true]),
    ['포보스 태양면 통과','phobos-exploration','태양 앞을 지나는 포보스',true],
    ['일면통과','phobos-exploration','태양 앞을 지나는 포보스',true],
    ['화성 일식','phobos-exploration','태양 앞을 지나는 포보스',true],
    ['소행성대','asteroid-belt','소행성대 화면 열기와 띠 지도'],
    ['asteroid belt','asteroid-belt','소행성대 화면 열기와 띠 지도'],
    ['커크우드 틈','asteroid-belt','빈 줄과 목성의 박자'],
    ['궤도 공명','asteroid-belt','빈 줄과 목성의 박자'],
    ['궤도 공명','kuiper-navigation','카이퍼 벨트 분포 지도와 모형 탐구'],
    ['세레스','asteroid-belt','세레스와 베스타, 운석의 고향'],
    ['베스타','asteroid-belt','세레스와 베스타, 운석의 고향'],
    ['트로이 소행성','asteroid-belt','목성의 트로이 소행성'],
    ['라그랑주점','asteroid-belt','목성의 트로이 소행성'],
    ['DART','asteroid-belt','소행성의 길 바꾸기'],
    ['아포피스','asteroid-belt','소행성의 길 바꾸기'],
    ['목성계','jupiter-system','세 위성의 박자'],
    ['뢰머','jupiter-system','빛이 오는 시간'],
    ['편평도','jupiter-system','납작한 목성'],
    ['목성의 고리','jupiter-system','숨은 고리 찾기'],
    ['달 착륙','moon-landing','달 따라가기와 착륙하기',true],
    ['자동 착륙','moon-landing','분사로 속도 줄이기와 자동 착륙',true],
    ['착륙 수첩','moon-landing','사진과 착륙 수첩, 이륙',true],
    ['오늘의 태양계','real-sky','오늘의 태양계 열기와 날짜 바꾸기',true],
    ['3I/ATLAS','real-sky','핼리와 성간 혜성의 길 비교하기',true],
    ['엥케','real-sky','관측 미션과 두 꼬리 비교하기',true],
    ['MAPS','real-sky','사라진 혜성과 위치의 정확도',true],
    ['골디락스 영역','habitable-zone','공간에서 골디락스 영역 보기',true],
    ['생명가능지대','habitable-zone','공간에서 골디락스 영역 보기',true],
    ['해비터블 존','habitable-zone','공간에서 골디락스 영역 보기',true],
    ['햇빛 계기','habitable-zone','실제 비율과 햇빛 계기',true],
    ['자 보기','habitable-zone','실제 비율과 햇빛 계기',true],
    ['미션 20','missions','미션 18~22 · 목성계'],
  ];
  const verified=[];
  for(const [query,chapter,section,top] of cases){
    await input.fill(query);
    const result=searchResults().filter({has:page.locator('.rb-result-context').filter({hasText:
      await by(page,'rulebook-chapter-'+chapter).locator('.rb-chapter-name').textContent()})});
    const hit=section?result.filter({has:page.locator('strong').filter({hasText:section})}):result;
    await visible(hit.first());
    if(top) {
      assert.match(await searchResults().first().innerText(),new RegExp(section));
      await visible(searchResults().first().locator('.rb-result-features'));
    }
    const count=await searchResults().count();
    await hit.first().focus();
    await page.keyboard.press('Enter');
    await attr(by(page,'rulebook-chapter-'+chapter),'aria-current','page');
    assert.equal(await input.inputValue(),'','Search field not cleared on selection');
    assert.equal(await page.evaluate(()=>document.activeElement?.tagName),'H3','Matching guide heading not focused');
    if(section)assert.equal(await page.evaluate(()=>document.activeElement?.textContent),section);
    verified.push({query,chapter,section:section||null,count});
  }
  const missionTitles=[
    '점 하나의 정체','토성 고리는 무엇으로 이루어졌을까?','지구 자기권은 양쪽이 같을까?',
    '이오의 어느 지점이 주변보다 뜨거울까?','두 얼음 위성의 분출 근거는 어떻게 다를까?',
    '같은 물체는 어디서 먼저 닿을까?','두 지점 비교 · 자기장 기울기','압력 전후 비교 · 자기권 경계',
    '타이탄의 호수에는 무엇이 흐를까?','이오가 움직이면 목성의 어느 빛점이 달라질까?',
    '달의 모양은 왜 날마다 달라질까?','화성의 극관은 왜 커졌다 작아질까?',
    '소행성대는 정말 빽빽할까?','소행성대의 빈 줄은 왜 생겼을까?','운석의 고향은 어디일까?',
    '트로이 소행성은 왜 목성과 부딪히지 않을까?','소행성의 길을 사람이 바꿀 수 있을까?',
    '세 위성은 왜 한 줄로 서지 않을까?','이오는 왜 예보보다 늦게 나타날까?','목성의 하루는 몇 시간일까?',
    '목성은 왜 납작할까?','목성의 고리는 왜 숨어 있을까?',
  ];
  const missionTitle=await by(page,'rulebook-chapter-missions').locator('.rb-chapter-name').textContent();
  for(const query of missionTitles){
    await input.fill(query);
    await visible(searchResults().filter({has:page.locator('.rb-result-context').filter({hasText:missionTitle})}).first());
  }
  for(const query of ['오르트 구름','Oort cloud','xyz_없는_검색_0123456789']){
    await input.fill(query);
    await visible(guide(page).locator('.rb-empty-search'));
    assert.equal(await searchResults().count(),0,'Unsupported feature returned a misleading result: '+query);
  }
  await input.fill('WARPP');
  await visible(searchResults().first());
  assert.match(await guide(page).innerText(),/비슷한 기능 이름/,'Fuzzy suggestion should be clearly marked');
  assert.match(await searchResults().first().innerText(),/카이퍼 벨트 입구까지 워프/);
  await input.fill('warp');
  await visible(searchResults().first());
  assert.ok(!(await guide(page).innerText()).includes('비슷한 기능 이름'),'Exact result was marked approximate');
  await screenshot(page,'integrated-search-warp-desktop');
  for(const [width,height] of [[320,568],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    await tick(page);
    assert.ok(await guide(page).evaluate(el=>el.scrollWidth<=el.clientWidth+1),'Integrated search overflows viewport');
    const rect=await searchResults().first().boundingBox();
    assert.ok(rect&&rect.height>=43.5,'Search result touch target too small');
    await screenshot(page,'integrated-search-warp-'+width+'x'+height);
  }
  await closeGuide(page,open,false);
  return {verified,missionTitles:missionTitles.length,unknownRejected:true,typoSuggestionMarked:true,keyboardActivation:true,mobileSearchLayouts:3};
}
async function probeLandingGuide(page) {
  await start(page,true);
  const open=await openGuide(page,'rulebook-open');
  const input=by(page,'rulebook-search');
  const chapter=by(page,'rulebook-chapter-probe-landing');
  await visible(chapter);
  await chapter.click();
  await attr(chapter,'aria-current','page');
  const sections=guide(page).locator('.rb-section');
  assert.equal(await sections.count(),6);
  const copy=await guide(page).innerText();
  for(const term of ['17개 천체','40 m','1 bar','열 방패','초속 900 m','19개 천체','3D 없이 보기','퍼서비어런스','하위헌스','갈릴레오']){
    assert.ok(copy.includes(term),'Missing landing guidance: '+term);
  }
  const references=guide(page).locator('.rb-sources');
  assert.equal(await references.count(),1);
  await references.locator('summary').click();
  const links=await references.locator('a').evaluateAll(nodes=>nodes.map(n=>({url:n.href,name:n.getAttribute('aria-label'),target:n.target})));
  assert.equal(links.length,3);
  assert.equal(new Set(links.map(l=>l.url)).size,3);
  assert.ok(links.every(l=>l.url.startsWith('https://')&&l.name&&l.target==='_blank'));
  const images=guide(page).locator('figure img');
  for(let i=0;i<await images.count();i++){
    const img=images.nth(i);
    await img.scrollIntoViewIfNeeded();
    await eventually(()=>img.evaluate(el=>el.complete&&el.naturalWidth>0&&!!el.alt),true,'Landing guide illustration failed');
  }
  const cases=[
    ['탐사선 내려보내기','도착부터 착륙 계획 세우기'],
    ['샛별호 내려보내기','도착부터 착륙 계획 세우기'],
    ['역추진 착륙','네 가지 착륙·강하 방식'],
    ['대기 제동','네 가지 착륙·강하 방식'],
    ['저중력 접안','네 가지 착륙·강하 방식'],
    ['대기 강하','네 가지 착륙·강하 방식'],
    ['1 bar','네 가지 착륙·강하 방식'],
    ['열 방패','도구 순서 직접 고르기와 예행연습'],
    ['착륙 예행연습','도구 순서 직접 고르기와 예행연습'],
    ['감속의 몫','감속 장면과 착륙 기록 읽기'],
    ['탐사선에 다시 연결','착륙 수첩과 탐사선에 다시 연결하기'],
    ['3D 없이 보기','착륙 수첩과 탐사선에 다시 연결하기'],
    ['견주기 미션','견주기 미션 · 두 천체의 착륙 조건 비교'],
    ['수성과 엔셀라두스 · 같은 엔진, 다른 연료','견주기 미션 · 두 천체의 착륙 조건 비교'],
    ['화성과 타이탄 · 공기가 돕는 착륙','견주기 미션 · 두 천체의 착륙 조건 비교'],
    ['포보스와 데이모스 · 떨어지고 튀는 시간','견주기 미션 · 두 천체의 착륙 조건 비교'],
    ['목성과 토성 · 대기 진입의 감속','견주기 미션 · 두 천체의 착륙 조건 비교'],
  ];
  for(const [query,title] of cases){
    await input.fill(query);
    const hit=guide(page).locator('.rb-search-result').first();
    await visible(hit);
    assert.match(await hit.innerText(),new RegExp(title),'Incorrect top result: '+query);
    await visible(hit.locator('.rb-result-features'));
    await hit.focus();
    await page.keyboard.press('Enter');
    await attr(chapter,'aria-current','page');
    assert.equal(await input.inputValue(),'');
    assert.equal(await page.evaluate(()=>document.activeElement?.textContent),title);
  }
  // Legacy moon control remains discoverable independently, without implying
  // the spacecraft can land directly on the other destinations.
  await input.fill('달 착륙');
  await guide(page).locator('.rb-search-result').first().click();
  await attr(by(page,'rulebook-chapter-moon-landing'),'aria-current','page');
  assert.match(await guide(page).innerText(),/직접 조종해 착륙하는 곳은 달/);
  for(const [width,height] of [[320,568],[390,844],[844,390]]){
    await page.setViewportSize({width,height});
    await tick(page);
    await input.fill('탐사선 내려보내기');
    await guide(page).locator('.rb-search-result').first().click();
    await checkLayout(page);
    await screenshot(page,'probe-landing-guide-'+width+'x'+height);
  }
  await closeGuide(page,open,false);
  return {sections:6,links:links.length,searchQueries:cases.length,keyboardNavigation:true,mobileViewports:3};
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
    const cameraSection=guide(page).locator('.rb-section').filter({has:page.getByRole('heading',{name:'네 가지 시점 전환',exact:true})});
    const figure=cameraSection.locator('figure').filter({has:page.locator('img[src$="/flight-views.webp"]')});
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

async function recentLessonEntries(page) {
  await start(page);
  const screen=by(page,'exploration-screen');
  const select=screen.getByRole('combobox',{name:'천체 선택'});
  const scenarios=[
    {body:'moon',entry:'recommend-observation',chapter:'moon-phases',view:'face',stage:'new',coordinate:'data-day',close:'moon-phases-close'},
    {body:'mars',entry:'lesson-mars-seasons',chapter:'mars-seasons',view:'earth',stage:'spring-equinox',coordinate:'data-sol',close:'mars-seasons-close'},
  ];
  const results=[];
  for(const scenario of scenarios){
    const {body,entry,chapter,view,stage,coordinate,close}=scenario;
    await page.setViewportSize({width:390,height:844});
    await select.selectOption(body);
    await by(page,entry).click();
    const lesson=by(page,chapter+'-panel'), launch=chapter+'-rulebook-open';
    await visible(lesson);
    await by(page,chapter+'-view-'+view).click();
    await attr(lesson,'data-view',view);
    await by(page,chapter+'-step-'+stage).click();
    const expectedDay=await lesson.getAttribute(coordinate);
    const countBefore=(await rows(page)).length;
    await by(page,chapter+'-record').click();
    await eventually(async()=> (await rows(page)).length,countBefore+1,'Classroom observation must persist');
    await eventually(()=>lesson.getAttribute('data-records'),'1','Classroom record count');
    const saved=await rows(page);
    const record=saved.find(row=>row.bodyId===body&&row.scenario===chapter+'-v1');
    assert.ok(record,'Expected saved '+body+' observation');
    assert.equal(body==='moon'?record.moonDay:record.marsSol,Number(expectedDay),'Observation coordinates must match the chosen stage');
    // Confirm help doesn't interfere with the small mobile header or the
    // classroom's other header controls, including its back button.
    const viewports=[];
    for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
      await page.setViewportSize({width,height}); await tick(page);
      const launchRect=await checkHeaderButton(page,launch);
      await checkHeaderButton(page,close);
      await checkHeaderButton(page,chapter+'-explain');
      const header=await lesson.locator('header').evaluate(el=>{
        const title=el.querySelector('h1,h2');
        const rect=title?.getBoundingClientRect();
        return {width:el.clientWidth,scrollWidth:el.scrollWidth,
          titleWidth:rect?.width??0,titleScrollWidth:title?.scrollWidth??0,titleHeight:rect?.height??0,
          titleX:rect?.x??-1,titleY:rect?.y??-1};
      });
      assert.ok(header.scrollWidth<=header.width+1,'Lesson header horizontal overflow '+JSON.stringify(header));
      assert.ok(header.titleWidth>0,'Lesson title hidden');
      assert.ok(header.titleScrollWidth<=header.titleWidth+1&&header.titleX>=-1&&header.titleX+header.titleWidth<=width+1&&header.titleY>=-1&&header.titleY+header.titleHeight<=height+1,
        'Lesson title clipped '+JSON.stringify(header));
      viewports.push({width,height,launchRect,header});
    }
    // The normal-motion classroom should stop its own replay when its guide
    // opens. The state at the moment the modal appears must remain stable.
    await page.setViewportSize({width:390,height:844});
    await tick(page);
    await by(page,chapter+'-view-'+view).click();
    await by(page,chapter+'-play').click();
    await attr(lesson,'data-playing','true');
    const open=await openGuide(page,launch);
    await attr(by(page,'rulebook-chapter-'+chapter),'aria-current','page');
    await attr(lesson,'data-playing','false');
    const frozen=await lesson.evaluate(el=>Object.fromEntries(Object.entries(el.dataset)));
    assert.equal(frozen.view,view,'Help changed classroom view');
    assert.equal(frozen.records,'1');
    assert.deepEqual(await rows(page),saved);
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Space');
    await page.waitForTimeout(300);
    assert.deepEqual(await lesson.evaluate(el=>Object.fromEntries(Object.entries(el.dataset))),frozen,'Help did not freeze classroom replay');
    await screenshot(page,chapter+'-rulebook-link');
    await closeGuide(page,open);
    assert.ok(await lesson.isVisible(),'Closing help also closed classroom');
    assert.deepEqual(await lesson.evaluate(el=>Object.fromEntries(Object.entries(el.dataset))),frozen,'Classroom state changed when returning from help');
    assert.deepEqual(await rows(page),saved,'Reading help modified observation data');
    await screenshot(page,chapter+'-returned');
    // Resume explicitly, leaving the chosen date/view intact.
    await by(page,chapter+'-play').click();
    await attr(lesson,'data-playing','true');
    await by(page,chapter+'-play').click();
    await attr(lesson,'data-playing','false');
    await by(page,close).click();
    await visible(by(page,'recommend-observation'));
    results.push({body,chapter,initial:expectedDay,paused:frozen[coordinate.slice(5)],view,records:saved,focusRestored:true,viewports});
  }
  // Cross-check the guide's mission count with the live journal opened from
  // the game; mission IDs and content cannot silently diverge.
  await by(page,'exploration-journal-open').click();
  const journal=by(page,'journal-dialog');
  await visible(journal);
  await journal.getByRole('button',{name:'관측 미션',exact:true}).click();
  await visible(by(page,'mission-arrokoth-shape'));
  const missions=await journal.locator('button[data-testid^="mission-"]').evaluateAll(buttons=>buttons.map(button=>button.dataset.testid));
  assert.equal(missions.length,22,'Mission count must match rulebook');
  for(const id of ['mission-moon-phases','mission-mars-seasons','mission-arrokoth-shape','mission-belt-crossing','mission-kirkwood-gap','mission-vesta-meteorite','mission-jupiter-trojans','mission-dimorphos-deflection','mission-laplace-resonance','mission-light-travel-time','mission-jupiter-cloud-day','mission-jupiter-oblate','mission-jupiter-ring-glow'])assert.ok(missions.includes(id),'Missing live '+id);
  return {lessons:results,missions:missions.length,missionIds:missions};
}

async function deimosLessonEntries(page) {
  await start(page);
  const screen=by(page,'exploration-screen');
  const select=screen.getByRole('combobox',{name:'천체 선택'});
  if(!await select.isVisible()) await by(page,'exploration-target-toggle').click();
  await select.selectOption('mars');
  const cases=[];
  await by(page,'lesson-deimos-lighting').click();
  const lighting=by(page,'deimos-lighting-panel');
  await visible(lighting);
  await by(page,'deimos-light-candidate-voltaire-region').click();
  await by(page,'deimos-light-b').click();
  await attr(lighting,'data-light','B');
  const lightState=await lighting.evaluate(el=>({light:el.dataset.light, feedback:el.querySelector('[data-testid="deimos-light-feedback"]').textContent,
    marker:el.querySelector('[data-testid="deimos-light-position"]').dataset.revealed}));
  const lightHelp=lighting.getByRole('button',{name:'롤북',exact:true});
  await page.setViewportSize({width:390,height:844});
  await lightHelp.click();
  await visible(modal(page));
  await attr(by(page,'rulebook-chapter-deimos-exploration'),'aria-current','page');
  await eventually(()=>page.evaluate(()=>document.activeElement?.textContent),'조명 전환과 실제 관측 사진 비교','Lighting contextual destination');
  await closeGuide(page,lightHelp);
  assert.deepEqual(await lighting.evaluate(el=>({light:el.dataset.light,feedback:el.querySelector('[data-testid="deimos-light-feedback"]').textContent,
    marker:el.querySelector('[data-testid="deimos-light-position"]').dataset.revealed})),lightState,'Guide must not change lighting state');
  cases.push({lesson:'lighting',state:lightState,chapter:'deimos-exploration',section:'조명 전환과 실제 관측 사진 비교'});
  await by(page,'deimos-light-exit').click();
  await page.setViewportSize({width:1280,height:900});
  await by(page,'lesson-deimos-same-sol').click();
  const sky=by(page,'mars-moons-panel');
  await visible(sky);
  await by(page,'mars-moons-sol-next').click();
  await attr(by(page,'mars-moons-sol'),'data-sol-index','1');
  assert.match(await by(page,'mars-moons-readout').textContent(),/14\.4°/);
  await by(page,'mars-moons-sol-predict-hidden').click();
  await by(page,'mars-moons-sol-next').click();
  await attr(by(page,'mars-moons-sol'),'data-sol-index','2');
  assert.match(await by(page,'mars-moons-readout').textContent(),/지평선 아래/);
  const state=await by(page,'mars-moons-readout').textContent();
  await page.setViewportSize({width:390,height:844});
  const solHelp=await openGuide(page,'mars-moons-guide');
  await attr(by(page,'rulebook-chapter-deimos-exploration'),'aria-current','page');
  await eventually(()=>page.evaluate(()=>document.activeElement?.textContent),'같은 시각의 하늘과 두 위성 비교','Same-sol contextual destination');
  await page.keyboard.press('ArrowUp');
  await closeGuide(page,solHelp);
  await attr(by(page,'mars-moons-sol'),'data-sol-index','2');
  assert.equal(await by(page,'mars-moons-readout').textContent(),state,'Guide changed same-sol example');
  cases.push({lesson:'same-sol',sol:2,readout:state,chapter:'deimos-exploration',section:'같은 시각의 하늘과 두 위성 비교'});
  assert.equal((await rows(page)).length,0,'Opening contextual help must not save a record');
  return {cases,recordsUnchanged:true,focusRestored:true};
}

async function kuiperEntry(page) {
  await start(page);
  const screen=by(page,'exploration-screen');
  const show=screen.getByRole('button',{name:'아로코스·카이퍼 벨트',exact:true});
  await show.click();
  const kuiper=page.locator('.kuiper-screen'), heading=kuiper.locator('h1');
  await visible(kuiper);
  assert.equal(await heading.innerText(),'카이퍼 벨트');
  await kuiper.getByRole('button',{name:'옆에서 보기',exact:true}).click();
  const sideView=kuiper.getByRole('img',{name:'카이퍼 벨트 옆면 분포'});
  await visible(sideView);
  await kuiper.getByRole('button',{name:'명왕성 궤도',exact:true}).click();
  const mapButtons=()=>kuiper.locator('.kuiper-toolbar [aria-pressed]').evaluateAll(buttons=>buttons.map(button=>[button.textContent,button.getAttribute('aria-pressed')]));
  const mapState=await mapButtons();
  const viewports=[];
  for(const [width,height] of [[320,568],[390,844],[844,390],[1280,720]]){
    await page.setViewportSize({width,height}); await tick(page);
    const launcher=await checkHeaderButton(page,'kuiper-rulebook-open');
    const header=await kuiper.locator('header').evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth}));
    assert.ok(header.scrollWidth<=header.width+1,'Kuiper header horizontal overflow');
    viewports.push({width,height,launcher,header});
  }
  const open=await openGuide(page,'kuiper-rulebook-open');
  await attr(by(page,'rulebook-chapter-kuiper-navigation'),'aria-current','page');
  await page.keyboard.press('ArrowRight');
  await closeGuide(page,open);
  assert.equal(await heading.innerText(),'카이퍼 벨트','Guide dismissal backed out of map');
  assert.deepEqual(await mapButtons(),mapState,'Guide changed map options');
  await visible(sideView);
  // A second entry from the resonance model protects the current screen and
  // prevents the compressed orbit animation from running under the dialog.
  await kuiper.getByRole('button',{name:'3:2 공명 체험',exact:true}).click();
  assert.equal(await heading.innerText(),'귀로 듣는 3:2 공명');
  await kuiper.getByRole('button',{name:'재생',exact:true}).click();
  await visible(kuiper.getByRole('button',{name:'정지',exact:true}));
  const second=await openGuide(page,'kuiper-rulebook-open');
  await attr(by(page,'rulebook-chapter-kuiper-navigation'),'aria-current','page');
  const count=await kuiper.locator('.kuiper-content h2').first().textContent();
  await page.waitForTimeout(450);
  assert.equal(await kuiper.locator('.kuiper-content h2').first().textContent(),count);
  await closeGuide(page,second);
  assert.equal(await heading.innerText(),'귀로 듣는 3:2 공명');
  await visible(kuiper.getByRole('button',{name:'재생',exact:true}));
  assert.equal(await kuiper.locator('.kuiper-content h2').first().textContent(),count);
  await screenshot(page,'kuiper-resonance-returned');
  // Opening the guide after a photo has been taken must preserve the actual
  // pending capture. Dismissal should neither save it nor discard it.
  await page.keyboard.press('Escape');
  await kuiper.getByRole('button',{name:'아로코스 관측',exact:true}).click();
  const fixed=kuiper.getByRole('button',{name:'고정 관측점으로',exact:true});
  if(await fixed.isVisible())await fixed.click();
  await kuiper.getByRole('button',{name:'옆에서 보기',exact:true}).click();
  await kuiper.getByRole('button',{name:'촬영',exact:true}).click();
  const pending=kuiper.locator('.kuiper-preview'), image=pending.locator('img');
  await visible(pending);
  await eventually(()=>image.evaluate(el=>el.complete&&el.naturalWidth>0),true,'Pending photo did not decode');
  const pendingSrc=await image.getAttribute('src');
  const pendingGuide=await openGuide(page,'kuiper-rulebook-open');
  await attr(by(page,'rulebook-chapter-kuiper-navigation'),'aria-current','page');
  await closeGuide(page,pendingGuide);
  await visible(pending);
  assert.equal(await image.getAttribute('src'),pendingSrc,'Help discarded or replaced the pending photo');
  assert.equal((await rows(page)).length,0,'Guide must not create observations');
  await screenshot(page,'kuiper-pending-photo-returned');
  return {chapter:'kuiper-navigation',mapState,replayPaused:count,pendingPhotoPreserved:true,focusRestored:true,viewports,recordsUnchanged:true};
}

async function kuiperNativeEntry(page) {
  await start(page,true);
  await page.locator('#kuiper-warp-open').click();
  await page.locator('#kuiper-warp-destination').click();
  await page.locator('#kuiper-warp-start').click();
  await page.locator('#kuiper-warp-arrival').waitFor({state:'visible',timeout:45000});
  const navigation=()=>page.evaluate(()=>{
    const s=window.__dbgState();
    return {position:s.shipPosition,velocity:s.shipVelocity,target:s.targetId,mode:s.viewMode,
      kuiper:s.kuiper,warp:s.warp,input:s.input};
  });
  const verifyHelp=async active=>{
    const arrived=await navigation();
    assert.ok(arrived.warp.atEntry&&arrived.kuiper.active===active&&arrived.kuiper.travelMode==='warp',
      'Expected Kuiper waypoint and navigation selection state');
    const open=await openGuide(page,'rulebook-open');
    await attr(by(page,'rulebook-chapter-kuiper-navigation'),'aria-current','page');
    const frozen=await navigation();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('Shift+4');
    await page.waitForTimeout(400);
    assert.deepEqual(await navigation(),frozen,'Guide changed native Kuiper navigation');
    await screenshot(page,active?'kuiper-native-selected-help':'kuiper-native-arrival-help');
    await closeGuide(page,open);
    const resumed=await navigation();
    assert.equal(resumed.kuiper.sessionId,arrived.kuiper.sessionId);
    assert.equal(resumed.kuiper.travelMode,'warp');
    assert.deepEqual(resumed.kuiper.events,arrived.kuiper.events,'Guide rewrote voyage history');
    assert.equal(resumed.target,arrived.target);
    assert.equal(resumed.mode,arrived.mode);
    assert.deepEqual(resumed.input,{forward:0,turn:0,lift:0});
    return {active,sessionId:resumed.kuiper.sessionId,historyUnchanged:true,focusRestored:true};
  };
  // Warp arrival deliberately doesn't activate navigation until the learner
  // selects Arrokoth. Help should lead to Kuiper in both states.
  const arrival=await verifyHelp(false);
  await page.locator('#kuiper-warp-target').click();
  await eventually(()=>page.evaluate(()=>window.__dbgState().kuiper.active),true,'Kuiper flight target selection');
  const selected=await verifyHelp(true);
  return {chapter:'kuiper-navigation',warpArrived:true,arrival,selected};
}

const tests={native,chapters,search,'integrated-search':integratedSearch,'probe-landing':probeLandingGuide,layouts,zoom,exploration,classroom,'lesson-entries':lessonEntries,
  'recent-lesson-entries':recentLessonEntries,'deimos-lesson-entries':deimosLessonEntries,'kuiper-entry':kuiperEntry,'kuiper-native-entry':kuiperNativeEntry};
const sections=(process.env.QA_SECTIONS || Object.keys(tests).join(',')).split(',');
const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).trim();
const response=await fetch(base);
assert.ok(response.ok,'Rulebook production preview not available');
const report={url:base,browser:await browser.version(),sourceCommit:git('rev-parse','HEAD'),
  workingTreeDirty:Boolean(git('status','--porcelain')),
  servedIndexSha256:createHash('sha256').update(Buffer.from(await response.arrayBuffer())).digest('hex'),
  startedAt:new Date().toISOString(),results:{},failures:{},limitations:['Chromium software rendering and emulated viewport/text size. Physical-device, real OS text scaling and actual screen-reader behavior not tested.']};
await mkdir(output,{recursive:true});
try {
  for(const section of sections){
    assert.ok(tests[section],'Unknown QA_SECTIONS '+section);
    const context=await browser.newContext({viewport:{width:1280,height:720},reducedMotion:section==='recent-lesson-entries'?'no-preference':'reduce'});
    if(['exploration','lesson-entries','recent-lesson-entries','deimos-lesson-entries','kuiper-entry'].includes(section)){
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
}finally{
  report.finishedAt=new Date().toISOString();
  report.casesPassed=Object.keys(report.results).length;
  report.casesFailed=Object.keys(report.failures).length;
  report.exitCode=process.exitCode||0;
  await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
  await browser.close();
}
