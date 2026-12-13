// CHROMIUM_EXECUTABLE=/path/to/chromium PLAYWRIGHT_MODULE=playwright node scripts/habitable-zone-browser-qa.mjs
// QA_STAGE=1..4 chooses the implementation stage. The clock is deterministic;
// GPU rendering is limited to optional screenshot checkpoints. The harness
// exercises real controls, uses DEV-only position fixtures for boundary cases,
// and does not claim to measure actual phone GPU performance.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer, preview } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const stage = Number(process.env.QA_STAGE || 4);
assert.ok([1, 2, 3, 4].includes(stage));
const output = process.env.QA_OUTPUT_DIR || '/tmp/habitable-zone-qa';
const layoutOnly = process.env.QA_LAYOUT_ONLY === '1';
const results = { stage, scope: layoutOnly ? 'layout' : 'full', cases: {}, errors: [], requests: [], layouts: [], failedSet: [] };
const sizes = [[360, 640], [390, 844], [844, 390], [768, 1024], [1280, 720]];
const check = (key, details = true) => { results.cases[key] = details; console.log(key); };
const click = (page, id) => page.locator('#' + id).click();
const read = page => page.evaluate(() => window.__dbgState().habitableZone);
const advance = (page, frames = 1, draw = false) =>
  page.evaluate(([n,gpu]) => window.hzClock.step(n, gpu), [frames, draw]);
const fixture = async (page, values) => {
  await page.evaluate(opts => window.__hzQA({...opts,
    ...(opts.position ? {forward:[0,0,-1]} : {}), ...opts, now:window.hzClock.now()}), values);
  await advance(page, 2);
  return read(page);
};
const within = (value, expected, tolerance, caption) => {
  assert.ok(Number.isFinite(value) && Math.abs(value - expected) <= tolerance,
    caption + ': ' + value + ' expected ' + expected + ' ± ' + tolerance);
};
const settleLayout = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
const visible = (page, id) => page.locator('#' + id).isVisible();
const textOf = (page, id) => page.locator('#' + id).innerText();
const noticeOf = (page) => textOf(page, 'hz-notice');

let server, browser, page;
async function screenshot(name) {
  const pictures = (process.env.QA_PICTURES || '').split(',');
  if (!pictures.includes('1') && !pictures.includes(name)) return;
  await advance(page, 2);
  // Render explicitly after restoring the real renderer. In paused/free modes
  // the deterministic skipped frame may otherwise mark the canvas clean.
  await page.evaluate(()=>window.__render());
  await page.screenshot({ path: join(output, name + '.png'), timeout: 90000 });
}

async function setup() {
  page = await browser.newPage({ viewport: { width: 1280, height: 720 },
    reducedMotion: 'reduce', timezoneId: 'Asia/Seoul' });
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => { results.errors.push(e.message); console.error(e); });
  page.on('console', message => {
    if (message.type() === 'error') results.errors.push(message.text());
  });
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.pathname.includes('habitable-zone')) results.requests.push(url.pathname);
  });
  await page.addInitScript(() => {
    localStorage.setItem('movingSolarSystem.intro.v1', JSON.stringify({ seen: true }));
    localStorage.setItem('movingSolarSystem.audio.v1', JSON.stringify({ enabled: false, volume: 30 }));
    let renderer, callback, time;
    Object.defineProperty(window, '__renderer', {
      configurable: true, get: () => renderer,
      set(value) {
        renderer = value;
        renderer.setAnimationLoop = fn => { callback = fn; };
      },
    });
    window.hzClock = {
      now() { return Math.max(time || 0, performance.now()); },
      step(count, draw) {
        time = Math.max(time || 0, performance.now());
        const original = renderer.render, depth = renderer.clearDepth;
        try {
          for (let i = 0; i < count; i++) {
            renderer.render = draw && i === count - 1 ? original : () => {};
            renderer.clearDepth = draw && i === count - 1 ? depth : () => {};
            callback?.(time += 1000 / 30);
          }
        } finally { renderer.render = original; renderer.clearDepth = depth; }
      },
    };
  });
  await page.goto(results.url, { waitUntil: 'domcontentloaded' });
  await page.waitForFunction(() => window.__intro?.state().ready);
  await click(page, 'introGo');
  await page.locator('#intro').waitFor({state: 'detached'});
  await page.waitForLoadState('networkidle');
  await advance(page, 4);
}

async function layout() {
  const q = await page.evaluate(currentStage => {
    const displayed = element => element && element.getClientRects().length &&
      getComputedStyle(element).visibility !== 'hidden' && !element.closest('[hidden]');
    const rectangle = e => {
      const {left,top,right,bottom,width,height} = e.getBoundingClientRect();
      return {left,top,right,bottom,width,height};
    };
    const intersects = (a,b) => Math.min(a.right,b.right) - Math.max(a.left,b.left) > 1 &&
      Math.min(a.bottom,b.bottom) - Math.max(a.top,b.top) > 1;
    const controls = document.getElementById('habitable-zone-controls');
    const controlsRect = rectangle(controls);
    const items = [...controls.querySelectorAll('button')].filter(displayed);
    const errors = [];
    for (const el of items) {
      const r = rectangle(el);
      if (r.width < 40 || r.height < 40) errors.push('small control ' + el.id);
      if (r.left < -1 || r.top < -1 || r.bottom > innerHeight + 1 || r.right > innerWidth+1)
        errors.push('offscreen control ' + el.id);
      const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (!el.contains(hit)) errors.push('blocked control ' + el.id + ' by ' + (hit?.id || hit?.className));
    }
    const b = [...document.querySelectorAll('.lbl,.hz-body-marker,#hz-map-labels [data-label]')].filter(displayed);
    const labels = b.filter(e => !e.closest('.lbl') || e.classList.contains('lbl')).map(e=>({...rectangle(e),text:e.textContent.trim()}));
    for (const r of labels) {
      if (currentStage>=3 && intersects(r, controlsRect)) errors.push('label covers controls: ' + JSON.stringify(r));
    }
    for (let i = 0; i < labels.length; i++) for (let j = 0; j < i; j++) {
      if (currentStage>=3 && intersects(labels[i], labels[j])) errors.push('labels overlap: ' + labels[i].text + ' & ' + labels[j].text);
    }
    const cam = window.__camera;
    const point = cam.position.clone();
    const projected = [];
    for (let i = 0; i < 360; i += 5) {
      const angle = i * Math.PI / 180;
      point.set(8.12 * Math.cos(angle), 0, 8.12 * Math.sin(angle)).project(cam);
      projected.push([(point.x + 1) * innerWidth / 2, (1-point.y) * innerHeight / 2, point.z]);
    }
    const bounds = {left: Math.min(...projected.map(p=>p[0])), right: Math.max(...projected.map(p=>p[0])),
      top: Math.min(...projected.map(p=>p[1])), bottom: Math.max(...projected.map(p=>p[1]))};
    if (bounds.left < -1 || bounds.top < -1 || bounds.right > innerWidth+1 || bounds.bottom > innerHeight+1)
      errors.push('belt exceeds viewport: ' + JSON.stringify(bounds));
    return {errors, bounds, controls:controlsRect, labels:labels.length,
      size:[innerWidth, innerHeight],labelRects:labels};
  },stage);
  results.layouts.push(q);
  if(q.errors.length) { results.failedSet.push('layout '+q.size.join('×')); console.log('layout issue',q.size,q.errors); }
}

async function verifyBand() {
  const initial = await read(page);
  assert.equal(initial.enabled, false);
  assert.equal(initial.active, false);
  assert.equal(initial.visuals?.drawCalls || 0, 0);
  assert.equal(await visible(page,'habitable-zone-controls'), false);
  assert.equal(await visible(page,'hz-gauge'), false);
  assert.equal(results.requests.filter(p => p.includes('habitable-zone-flight')).length, 0,
    'off state should not request the band renderer');
  check('Q01 default off');

  await click(page, 'habitable-zone-toggle');
  await page.waitForFunction(() => window.__dbgState().habitableZone.active && window.__dbgState().habitableZone.visuals);
  await advance(page, 3);
  assert.equal((await read(page)).enabled, true);
  if(stage>=4){
    const timeState=()=>page.evaluate(()=>{const {simSpin,simOrbit}=window.__dbgState();return {simSpin,simOrbit};});
    const before=await timeState();
    await advance(page,6);
    const after=await timeState();
    assert.equal(after.simSpin,before.simSpin,'reduced motion freezes only planet rotations');
    assert.ok(after.simOrbit>before.simOrbit,'orbit simulation still progresses');
    check('Q11 reduced motion rotation pause and orbit continuity');
  }
  await click(page, 'hz-overview-inner');
  await advance(page, 35);
  assert.equal(await page.evaluate(()=>window.__dbgState().viewMode), 4);
  assert.ok((await read(page)).visuals.drawCalls > 0);
  for(const [width,height] of sizes) {
    await page.setViewportSize({ width, height });
    // Viewport mutation, media queries and ResizeObserver run on the browser
    // clock, independently from the deterministic simulation clock.
    await settleLayout(page);
    await click(page, 'hz-overview-inner');
    await advance(page, 6);
    await settleLayout(page);
    await advance(page, 2);
    await layout();
    if(width===390 && height===844) await screenshot('overview-phone');
    if(width===844 && height===390) await screenshot('overview-landscape');
  }
  check('Q08 overview responsive fit', results.layouts);

  await fixture(page, { camera:[0,0.6,40], target:[0,0,0] });
  within((await read(page)).visuals.bandOpacity,0,0.001,'below 2 degrees');
  await fixture(page, { camera:[0,12,40], target:[0,0,0] });
  const opacity = (await read(page)).visuals.bandOpacity;
  assert.ok(opacity >= .98, 'band is fully visible above 9 degrees: '+opacity);
  check('Q07 camera elevation fade', true);

  await click(page, 'hz-overview-full');
  await advance(page, 6);
  const full = await page.evaluate(()=>window.__camera.position.length());
  await click(page, 'hz-overview-inner');
  await advance(page, 6);
  const inner = await page.evaluate(()=>window.__camera.position.length());
  assert.ok(full>inner*1.5);
  check('overview fit buttons');
}

async function verifyGauge() {
  await page.keyboard.press('2');
  await advance(page, 6);
  await page.evaluate(()=>{const b=document.getElementById('pp');if(b.getAttribute('aria-pressed')==='true') b.click();});
  await fixture(page,{position:[0,5.25,0]});
  assert.equal(await visible(page,'hz-gauge'), true);
  let sample = (await read(page)).sample;
  within(sample.au,1,.002,'ship radial distance');
  within(sample.flux,1,.005,'solar flux');
  assert.match(await textOf(page,'hz-status'),/알맞아요/);
  assert.match(await textOf(page,'hz-reading'),/1\.00/);
  // Hold the true spatial radius constant while rotating the point above the plane.
  await fixture(page, { position:[0,1.5,Math.sqrt(5.25**2 - 1.5**2)] });
  within((await read(page)).sample.au,1,.002,'3D radial distance');
  check('Q06 3D radial gauge');

  // Extract live body positions and place the ship a small distance above each
  // satellite. This avoids touching a collision surface or moving a moon.
  const targets = await page.evaluate(()=>window.__dbgState().targets);
  for (const id of ['moon','phobos','deimos','callisto']) {
    const body = targets.find(t=>t.id===id);
    assert.ok(body, id);
    const [x,y,z] = body.center;
    await fixture(page, { position:[x,y+body.radius+.002,z] });
    sample=(await read(page)).sample;
    const expected = id==='moon'?1:id==='callisto'?5.2:1.52;
    within(sample.au,expected,id==='moon'?.021:.005,id+' vicinity');
    if(id!=='callisto') assert.match(await textOf(page,'hz-status'),/알맞아요/);
    assert.equal((await read(page)).visuals.wallOpacities?.some?.(n=> n>.01) ?? false, false, 'wall hidden in planet vicinity');
  }
  check('Q04 live moon and Mars/Jupiter vicinity');

  // Repeat both directions across all four boundaries high above the orbit
  // plane, preventing local/planet radius overrides.
  const points=[4,4.5,5.1,6.91,7.02], outward=[
    /옅은 띠에 들어왔어요.*안쪽 끝/, /진한 띠에 들어왔어요.*안쪽 끝/,
    /진한 띠를 벗어났어요.*바깥 끝/, /옅은 띠도 벗어났어요.*추운 쪽/
  ], inward=[
    /진한 띠를 벗어났어요.*안쪽 끝/, /옅은 띠도 벗어났어요.*뜨거운 쪽/,
  ];
  const all=[];
  await fixture(page,{position:[0,points[0],0]});
  for(let i=1;i<points.length;i++){
    await fixture(page,{position:[0,points[i],0]});
    const notice=await noticeOf(page);
    assert.match(notice,outward[i-1]);
    assert.match(notice,/햇빛.*배/);
    assert.equal((notice.match(/햇빛/g)||[]).length,1,'one flux reading');
    all.push(notice);
  }
  const reverse=[/옅은 띠에 들어왔어요.*바깥 끝/,/진한 띠에 들어왔어요.*바깥 끝/,...inward];
  for(let i=points.length-2;i>=0;i--){
    await fixture(page,{position:[0,points[i],0]});
    const notice=await noticeOf(page);
    assert.match(notice,reverse[points.length-2-i]);
    all.push(notice);
  }
  await fixture(page,{position:[0,5.3,0]});
  await fixture(page,{position:[0,7.1,0]});
  assert.match(await noticeOf(page),outward[3]);
  check('Q05 crossing messages, ordering and multiple crossing', all);
  await advance(page, 94);
  assert.ok(!(await visible(page,'hz-notice')) || !(await noticeOf(page)).trim(),
    'notice cleared after 2.8 seconds');
  // Wall opacities follow distance to the nearest spherical boundary,
  // independent of the plane and zero when outside the 0.70 U neighborhood.
  await fixture(page,{position:[0,5.269,0],forward:[0,-1,0]});
  const faint=(await read(page)).visuals.wallOpacities[0];
  await fixture(page,{position:[0,4.999,0],forward:[0,-1,0]});
  const nearWall=(await read(page)).visuals.wallOpacities[0];
  within(nearWall,.72,.015,'near wall alpha');
  assert.ok(faint>0 && faint<nearWall);
  await fixture(page,{position:[0,5.55,0]});
  within((await read(page)).visuals.wallOpacities[0],0,.001,'wall alpha beyond 0.70 U');
  check('Q07 flight wall proximity',{faint,nearWall});

  await fixture(page,{position:[0,5.3,0]});
  await click(page,'hz-legend-toggle');
  assert.equal(await visible(page,'hz-legend-dialog'),true);
  await fixture(page,{position:[0,7.1,0]});
  assert.ok(!(await visible(page,'hz-notice')) || !(await noticeOf(page)).trim());
  await page.keyboard.press('Escape');
  await advance(page,3);
  assert.ok(!(await visible(page,'hz-notice')) || !(await noticeOf(page)).trim());
  check('Q05 notice suppressed while explanation is open');

  // Screen-reader announcements only when category changes.
  const liveRole = await page.locator('#hz-status').getAttribute('role');
  assert.equal(liveRole,'status');
  await page.evaluate(()=>{
    const observer=new MutationObserver(records=>window.hzMutations += records.length);
    window.hzMutations=0;
    observer.observe(document.getElementById('hz-status'),{childList:true,subtree:true,characterData:true});
    window.hzObserver=observer;
  });
  await fixture(page,{position:[0,5.3,0]});
  await page.evaluate(()=>{window.hzMutations=0});
  await fixture(page,{position:[0,5.4,0]});
  assert.equal(await page.evaluate(()=>window.hzMutations),0);
  await page.evaluate(()=>window.hzObserver.disconnect());
  check('Q11 status stable inside same category');
  await screenshot('gauge-flight');
}

async function verifyWindAndRestore() {
  await click(page,'hz-overview-inner');
  await advance(page,3);
  await click(page,'wind-toggle');
  await advance(page,3);
  await click(page,'hz-overview-full');
  await advance(page,5);
  assert.equal(await page.evaluate(()=>window.__dbgState().wind.enabled),true);
  assert.equal((await read(page)).active,true);
  assert.equal(await page.evaluate(()=>window.__dbgState().wind.overviewActive),true);
  const fullDistance = await page.evaluate(()=>window.__camera.position.distanceTo(window.__controls.target));
  await click(page,'hz-overview-inner');
  await advance(page,5);
  const consistentDistance=await page.evaluate(()=>window.__camera.position.distanceTo(window.__controls.target));
  within(consistentDistance,fullDistance,fullDistance*.05,'wind full overview remains in control');
  await click(page,'hz-legend-toggle');
  assert.ok(await visible(page,'hz-legend-dialog'));
  const tabs=page.locator('#hz-legend-dialog [role="tab"]');
  assert.ok(await tabs.count()>=2,'shared legend should have two tabs');
  for (const tab of await tabs.all()) {
    await tab.click();
    assert.equal(await tab.getAttribute('aria-selected'),'true');
  }
  await page.keyboard.press('Escape');
  await advance(page,2);
  assert.equal(await visible(page,'hz-legend-dialog'),false);
  assert.equal(await visible(page,'wind-explanation-toggle'),false,'one shared legend entry');
  check('Q13 wind coexistence and shared legend',{fullDistance,consistentDistance});
  await screenshot('wind-and-band');
  await click(page,'wind-toggle');
  await click(page,'hz-overview-inner');
  await advance(page,3);
  await page.evaluate(()=>window.__views.earth());
  await advance(page,6);
  assert.equal((await read(page)).active,false,'specific body observation hides HZ');
  assert.equal((await read(page)).enabled,true,'preference persists');
  assert.equal(await visible(page,'habitable-zone-controls'),false);
  await page.evaluate(()=>window.__views.home());
  await advance(page,6);
  assert.equal((await read(page)).active,true);
  await page.evaluate(()=>window.__views.realSky());
  await page.waitForFunction(()=>window.__realSky?.state()?.featured>0);
  await advance(page,2);
  assert.equal((await read(page)).active,false,'date observation hides HZ');
  await click(page,'rs-exit');
  await advance(page,3);
  assert.equal((await read(page)).active,true);
  check('Q14 special observation restoration');
}

async function verifyWarpRestoration() {
  await page.keyboard.press('2');
  await advance(page,5);
  await fixture(page,{position:[0,5.25,0]});
  const before=await page.evaluate(()=>window.__dbgState().shipPosition);
  await click(page,'kuiper-warp-open');
  await page.locator('#kuiper-warp-dialog').waitFor({state:'visible'});
  await click(page,'kuiper-warp-destination');
  await page.locator('#kuiper-warp-start').waitFor({state:'visible'});
  await advance(page,2);
  const during=await read(page);
  assert.equal(during.enabled,true,'warp preserves preference');
  assert.equal(during.active,false);
  assert.equal(during.visuals?.drawCalls||0,0);
  assert.equal(await visible(page,'habitable-zone-controls'),false);
  await click(page,'kuiper-warp-close');
  await page.locator('#kuiper-warp-dialog').waitFor({state:'hidden'});
  await advance(page,3);
  const after=await read(page);
  assert.equal(after.active,true);
  assert.equal(after.enabled,true);
  assert.ok(!(await visible(page,'hz-notice')) || !(await noticeOf(page)).trim());
  const restored=await page.evaluate(()=>window.__dbgState().shipPosition);
  assert.ok(Math.hypot(...before.map((v,i)=>v-restored[i]))<.005,'preview preserves ship position');
  check('Q14 warp preview hide and return');
}

async function verifyRulerAndLabels() {
  await click(page,'hz-overview-inner');
  await advance(page,3);
  await click(page,'hz-ruler-toggle');
  assert.equal(await visible(page,'hz-ruler-dialog'),true);
  const ruler=await textOf(page,'hz-ruler-dialog');
  for(const value of [/330\s*만/,/500\s*만/,/1\.38/,/1\.67/,/2\.4\s*%/])
    assert.match(ruler,value);
  await screenshot('real-distance-ruler');
  await page.keyboard.press('Escape');
  assert.equal(await visible(page,'hz-ruler-dialog'),false);
  const focus=await page.evaluate(()=>document.activeElement?.id);
  assert.equal(focus,'hz-ruler-toggle','focus should return to ruler trigger');
  await page.locator('#hz-ruler-toggle').press('Enter');
  assert.equal(await visible(page,'hz-ruler-dialog'),true);
  await page.keyboard.press('Escape');
  check('Q10 real distance ruler and keyboard');

  const marks=[];
  const expected={
    venus:/○.*464/,earth:/●.*바다가 있어요/,moon:/●.*공기가 없어/,
    mars:/●.*공기가 옅어/,phobos:/●.*화성 바로 곁/,deimos:/●.*화성 바로 곁/,
    europa:/○.*얼음 아래 바다/,ganymede:/○.*얼음 아래 바다/,callisto:/○.*얼음 아래 바다/,
    enceladus:/○.*얼음 아래 바다/,titan:/○.*메테인 비/
  };
  const bodies=await page.evaluate(()=>window.__dbgState().targets);
  for(const [id,pattern] of Object.entries(expected)){
    const body=bodies.find(b=>b.id===id);
    assert.ok(body,id);
    const [x,y,z]=body.center;
    await fixture(page,{camera:[x,y+3,z+.01],target:[x,y,z]});
    const marker=page.locator('.lbl[data-body-id="'+id+'"] .hz-body-marker');
    assert.equal(await marker.count(),1,'marker allocated for '+id);
    const value=await marker.textContent();
    assert.match(value,pattern);
    marks.push(value);
  }
  await click(page,'hz-overview-inner');
  await advance(page,3);
  await page.evaluate(()=>document.getElementById('labelT').click());
  await advance(page,2);
  assert.equal(await page.locator('.hz-body-marker:visible').count(),0);
  await page.evaluate(()=>document.getElementById('labelT').click());
  await advance(page,2);
  check('Q09 markers and shared label visibility',marks);
}

async function verifyShell() {
  await click(page,'hz-overview-inner');
  await advance(page,3);
  await click(page,'hz-shell-toggle');
  await advance(page,3);
  const shell=await read(page);
  assert.equal(shell.shell,true);
  assert.ok(shell.visuals.shell);
  assert.ok(shell.visuals.drawCalls<=3,'shell draw calls');
  await screenshot('half-shell');
  await click(page,'hz-shell-toggle');
  await advance(page,3);
  assert.equal((await read(page)).shell,false);
  check('Q optional shell toggle');
}

async function verifyOff() {
  if(stage>=2){
    await page.keyboard.press('2');
    await advance(page,3);
    const toggle=page.locator('#habitable-zone-toggle');
    await toggle.focus();
    const before=(await read(page)).enabled;
    await page.keyboard.down('Space');
    await advance(page,2);
    const input=await page.evaluate(()=>window.__dbgState().input);
    await page.keyboard.up('Space');
    assert.equal((await read(page)).enabled,before,'ascent should not toggle zone');
    assert.ok(input.lift>0,'Space key requests ascent');
    check('Q11 Space ascent with focused zone toggle');
  }
  await click(page,'habitable-zone-toggle');
  await advance(page,3);
  const final=await read(page);
  assert.equal(final.enabled,false);
  assert.equal(final.active,false);
  assert.equal(final.visuals?.drawCalls||0,0);
  assert.equal(await visible(page,'habitable-zone-controls'),false);
  if(stage>=2){
    await fixture(page,{position:[0,7.1,0]});
    await fixture(page,{position:[0,4,0]});
    assert.equal(await visible(page,'hz-notice'),false);
  }
  assert.equal(await page.evaluate(()=>window.__dbgState().audio.cueCounts['hz-enter']||0),0);
  assert.equal(await page.evaluate(()=>window.__dbgState().audio.cueCounts['hz-exit']||0),0);
  check('Q01 final off, no notices or muted audio cues');
}

// Optional synthesized-audio check. It verifies Web Audio cue scheduling, not
// the loudness or sound quality of physical speakers.
async function verifyEnabledAudio() {
  await click(page,'audio-toggle');
  await page.waitForFunction(()=>window.__dbgState().audio.active);
  await click(page,'habitable-zone-toggle');
  await advance(page,3);
  await fixture(page,{position:[0,4,0]});
  const cues=await page.evaluate(()=>{
    const counts=()=>window.__dbgState().audio.cueCounts;
    const before=counts();
    const now=window.hzClock.now();
    window.__hzQA({position:[0,5.3,0],forward:[0,0,-1],now});
    const first=counts();
    window.__hzQA({position:[0,7.1,0],forward:[0,0,-1],now:now+10});
    const repeat=counts();
    return {before,first,repeat};
  });
  assert.equal(cues.first['hz-enter']-cues.before['hz-enter'],1,'two entered boundaries schedule one cue');
  assert.equal(cues.repeat['hz-exit'],cues.first['hz-exit'],'close repeat suppressed');
  await advance(page,20);
  await page.waitForTimeout(500);
  const before=await page.evaluate(()=>window.__dbgState().audio.cueCounts['hz-exit']);
  await fixture(page,{position:[0,4,0]});
  const after=await page.evaluate(()=>window.__dbgState().audio.cueCounts['hz-exit']);
  assert.equal(after-before,1,'multiple boundaries schedule only the last exit cue');
  await click(page,'habitable-zone-toggle');
  await click(page,'audio-toggle');
  await advance(page,2);
  check('Q05 enabled Web Audio crossing cues and cooldown');
}

try {
  await mkdir(output,{recursive:true});
  if(!process.env.QA_URL) {
    if(process.env.QA_PREVIEW) server=await preview({preview:{host:'127.0.0.1'}});
    else{
      server=await createServer({server:{host:'127.0.0.1',hmr:false,watch:null}});
      await server.listen();
    }
  }
  results.url=process.env.QA_URL||server.resolvedUrls.local[0];
  browser=await chromium.launch({
    executablePath:process.env.CHROMIUM_EXECUTABLE||undefined,
    args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu-watchdog','--num-raster-threads=2',
      '--enable-webgl','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
  });
  results.browser=browser.version();
  await setup();
  await verifyBand();
  if(layoutOnly && stage>=4) {
    await click(page,'habitable-zone-toggle');
    await advance(page,2);
    const before=await page.evaluate(()=>window.__dbgState().simSpin);
    await advance(page,6);
    assert.ok(await page.evaluate(()=>window.__dbgState().simSpin)>before,
      'rotation resumes after disabling HZ');
    check('Q11 reduced motion rotation restoration');
  }
  if(!layoutOnly) {
    if(stage>=2) await verifyGauge();
    await verifyWindAndRestore();
    await verifyWarpRestoration();
    if(stage>=3) await verifyRulerAndLabels();
    if(stage>=4) await verifyShell();
    await verifyOff();
    if(stage>=2 && process.env.QA_AUDIO==='1') await verifyEnabledAudio();
  }
  assert.deepEqual(results.errors,[]);
  assert.deepEqual(results.failedSet,[]);
  results.passed=true;
} catch(error) {
  results.failure=error.stack;
  if(page){
    results.last=await read(page).catch(()=>null);
    if(process.env.QA_PICTURES==='1') await page.screenshot({path:join(output,'failure.png'),timeout:30000}).catch(()=>{});
  }
  console.error(error);
  process.exitCode=1;
} finally {
  await writeFile(join(output,'report.json'),JSON.stringify(results,null,2));
  console.log(JSON.stringify(results,null,2));
  await browser?.close();
  await server?.close();
}
