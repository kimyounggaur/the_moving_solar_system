// Profile cold introductions and warm revisits on the same browser/device.
// Use QA_BASELINE=1 with the previous build to measure its ready and entry timings.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright');
const url = process.env.QA_URL || 'http://127.0.0.1:4197';
const output = process.env.QA_OUTPUT_DIR || '/tmp/lunar-intro-profile';
const baseline = process.env.QA_BASELINE === '1';
const repeats = Number(process.env.QA_REPEATS || 5);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_EXECUTABLE || undefined,
  args: ['--no-sandbox','--disable-dev-shm-usage','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'],
});
const report = { url, browser: browser.version(), environment:'Chromium with software WebGL. Mobile uses browser emulation.', baseline, repeats, runs:[] };
const percentile95 = values => values.length ? [...values].sort((a,b)=>a-b)[Math.ceil(values.length*.95)-1] : null;
try {
  await mkdir(output,{recursive:true});
  for (const viewport of [{width:1280,height:720},{width:390,height:844}]) {
    const mobile = viewport.width < 720;
    for (let repeat=1;repeat<=repeats;repeat++) {
      const context = await browser.newContext({viewport,deviceScaleFactor:mobile?2:1,isMobile:mobile,hasTouch:mobile,reducedMotion:'no-preference'});
      try {
        const page=await context.newPage();
        const errors=[];
        page.on('pageerror', error => errors.push(error.message));
        await page.addInitScript(() => {
          // This probe schedules its own RAF; application drawCount is measured separately.
          window.__introFrameProbe = [];
          function sample(now) {
            window.__introFrameProbe.push(now);
            if (document.querySelector('#intro') || document.readyState==='loading') requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample);
        });
        for (const cache of ['cold','warm']) {
          await page.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
          await page.waitForSelector('#introGo.show',{timeout:60000});
          const readySeen=await page.evaluate(()=>performance.now());
          if (!baseline) await page.waitForFunction(()=>['idle','still'].includes(window.__intro?.state()?.phase),null,{timeout:45000});
          const snapshot = () => page.evaluate(()=>window.__intro?.state?.());
          const settled = await snapshot();
          let idleAfter;
          if (!baseline) {
            await page.waitForTimeout(2050);
            idleAfter = await snapshot();
            assert.equal(settled.revisiting,cache==='warm');
            // Software WebGL can legitimately lower quality, then use a static
            // poster; preserve its tier and timing as measured evidence.
            if (idleAfter.phase === 'idle') {
              assert.ok(idleAfter.drawCount>settled.drawCount,'Visible idle should continue drawing');
              assert.equal(idleAfter.rafPending,true);
            } else {
              assert.equal(idleAfter.phase,'still');
              assert.equal(idleAfter.rafPending,false);
            }
          }
          const beforeClick=await page.evaluate(()=>performance.now());
          await page.locator('#introGo').click();
          await page.locator('#intro').waitFor({state:'detached',timeout:60000});
          const sample=await page.evaluate(()=>({
            now:performance.now(), times:window.__introFrameProbe,
            resources:performance.getEntriesByType('resource')
              .filter(e=>/\/assets\/(system\/tex\/|intro\/)/.test(e.name))
              .map(e=>({name:new URL(e.name).pathname,transferBytes:e.transferSize,encodedBytes:e.encodedBodySize})),
            state:window.__intro?.state?.(),
            devicePixelRatio, mode:window.__dbgState().viewMode,body:window.__dbgState().currentId,
            renderer:window.__renderer.getContext().getParameter(window.__renderer.getContext().RENDERER),
          }));
          assert.equal(sample.mode,1);assert.equal(sample.body,'moon');
          assert.deepEqual(errors,[]);
          const start=sample.state?.events['first-visible']??0;
          const end=sample.state?.events['entry-accepted']??beforeClick;
          const relevant=sample.times.filter(t=>t>=start && t<=end);
          const intervals=relevant.slice(1).map((t,i)=>+(t-relevant[i]).toFixed(2));
          report.runs.push({viewport,cache,repeat,dpr:sample.devicePixelRatio,renderer:sample.renderer,readySeen,beforeClick,
            destinationSeen:sample.now,events:sample.state?.events,drawCountAtRest:settled?.drawCount,
            qualityAtRest:settled?.lastMotion?.quality,decorationFailed:settled?.decorationFailed, phaseAtRest:settled?.phase,
            drawCountAfterIdle:idleAfter?.drawCount,qualityAfterIdle:idleAfter?.lastMotion?.quality,phaseAfterIdle:idleAfter?.phase,
            p95Ms:percentile95(intervals),p95AfterWarmupMs:percentile95(intervals.filter((_,i)=>relevant[i]>=start+500)),
            frameIntervalsMs:intervals,resources:sample.resources});
          await writeFile(join(output,'report.json'),JSON.stringify(report,null,2)+'\n');
        }
      } finally {await context.close();}
    }
  }
  console.log('Profile completed',report.runs.length,'visits');
} finally {await browser.close();}
