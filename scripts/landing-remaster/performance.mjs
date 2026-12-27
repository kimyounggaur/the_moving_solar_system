// Opt-in diagnostic for continuity.mjs. Never bundled with the game.
// ResourceTiming is collected in each document so that the Venus lesson's
// requests survive removal of its iframe. Use fresh profiles for cold starts.
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

export function summarize(samples) {
  const sorted=samples.filter(ms=>ms>0 && Number.isFinite(ms)).sort((a,b)=>a-b);
  if(!sorted.length) return {count:0,medianMs:null,p95Ms:null,medianFps:null};
  const mid=Math.floor(sorted.length/2);
  const medianMs=sorted.length%2?sorted[mid]:(sorted[mid-1]+sorted[mid])/2;
  return {count:sorted.length,medianMs,p95Ms:sorted[Math.ceil(sorted.length*.95)-1],medianFps:1000/medianMs};
}

export async function monitorResources(page) {
  const failures=[];
  page.on('requestfailed', r=>{
    const url=new URL(r.url());
    if(/^https?:$/.test(url.protocol)) failures.push({path:url.pathname,reason:r.failure()?.errorText});
  });
  await page.addInitScript(()=>{
    if(self===top) {
      const log=window.__landingPerf={start:null,dt:[],memory:[],downloads:[],hidden:false};
      let prev, tick=0;
      window.__startLandingMonitor=()=>{
        if(log.start!==null) return;
        log.start=performance.timeOrigin+performance.now();
        document.addEventListener('visibilitychange',()=>{log.hidden ||= document.hidden;});
        function next(time) {
          if(prev!==undefined) log.dt.push(time-prev);
          prev=time;
          if(time>=tick) {
            tick=time+500;
            const r=window.__renderer?.info;
            log.memory.push({
              ms:Math.round(time+performance.timeOrigin-log.start),
              phase:document.querySelector('#landing')?.dataset.phase||'other',
              canvases:document.querySelectorAll('canvas').length,
              ...(r?.memory||{}),programs:r?.programs?.length
            });
          }
          requestAnimationFrame(next);
        }
        requestAnimationFrame(next);
      };
    }
    let log;
    try { log=top.__landingPerf; } catch { return; }
    if(!log) return;
    new PerformanceObserver(list=>{
      for(const entry of list.getEntries()){
        const u=new URL(entry.name);
        if(!/^https?:$/.test(u.protocol)) continue;
        const start=performance.timeOrigin+entry.startTime;
        if(log.start!==null && start>=log.start) log.downloads.push({
          path:u.pathname,frame:self===top?'main':'iframe',startMs:start-log.start,
          bytes:entry.transferSize,encodedBytes:entry.encodedBodySize
        });
      }
    }).observe({type:'resource',buffered:true});
  });
  return async directory=>{
    const log=await page.evaluate(()=>window.__landingPerf);
    if(!log) return;
    const {dt,downloads,...rest}=log;
    const data={
      ...rest,recording:process.env.QA_MEASURE!=='1',userAgent:await page.evaluate(()=>navigator.userAgent),
      note:'Top-level RAF, main renderer object counts, HTTP ResourceTiming from selection. Zero transfer may mean cache or restricted timing. Excludes unfinished responses. No GPU byte measurement or automatic device pass.',
      frameTiming:summarize(dt),transferBytes:downloads.reduce((s,d)=>s+d.bytes,0),
      zeroTransfer:downloads.filter(d=>!d.bytes).length,downloads,failures,dt
    };
    await mkdir(directory,{recursive:true});
    await writeFile(join(directory,'performance.json'),JSON.stringify(data,null,2)+'\n');
  };
}
