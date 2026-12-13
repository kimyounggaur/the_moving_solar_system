// The governor accepts actual active-render intervals, not simulation dt.
// Profiles are relative to the current device's uncapped preference.
export function qualityProfile(level) {
  return {
    dpr:level >= 6 ? .67 : level >= 4 ? .70 : level >= 1 ? .85 : 1,
    particleRatio:level >= 2 ? .5 : 1,
    maxTexture:level >= 3 ? 2048 : Infinity,
    decorative:level < 5,
  };
}
export function createQualityGovernor({onChange = () => {}, mode = 'auto', observe = false} = {}) {
  let level = mode === 'fast' ? 3 : 0, previous = 0;
  let direction = 0, since = 0, cooldown = 0, average = 0, changes = 0;
  let pending = false, lastReason = 'initial', reversals = [], lastDirection = 0;
  const locks = new Set(), gaps = [];
  const reset = () => { direction=0; gaps.length=0; average=0; previous=0; };
  function apply(next, reason) {
    if (level !== next) {
      level = next;
      changes++;
      lastReason = reason;
      if (reason !== 'manual') {
        if (lastDirection && direction !== lastDirection) reversals.push(previous);
        lastDirection = direction;
      }
      if (!observe || mode !== 'auto' || reason === 'manual') onChange(level,reason);
    }
  }
  function configure() {
    reset();
    cooldown = 0;
    pending = false;
    const next = mode === 'fast' ? 3 : 0;
    if (observe && level === next) onChange(level, 'manual');
    apply(next,'manual');
  }
  return {
    get level() { return level; },
    get mode() { return mode; },
    info: () => ({level,mode,average,changes,observe,locked:locks.size>0,
      lastReason, nextAllowed:direction ? since+cooldown : null,
      reversals:reversals.filter(t=>previous-t<60000).length}),
    reset,
    setMode(next) {
      if (!['auto','fast','sharp'].includes(next) || next === mode) return;
      mode = next;
      pending = true;
      if (!locks.size) configure();
    },
    lock() {
      const token = {};
      locks.add(token);
      reset();
      return () => {
        if (!locks.delete(token) || locks.size) return;
        reset();
        if (pending) configure();
      };
    },
    sample(now,gap,{idle,hidden,paused} = {}) {
      if (mode !== 'auto' || locks.size || idle || hidden || paused || !Number.isFinite(gap) ||
          gap <= 0 || !Number.isFinite(now) || now < previous) { reset(); return; }
      previous=now;
      while(reversals.length && now-reversals[0]>=60000) reversals.shift();
      gaps.push({now,gap});
      while(gaps[0].now <= now-1000) gaps.shift();
      average = gaps.reduce((sum,it)=>sum+it.gap,0) / gaps.length;
      const trend = average>40 ? 1 : average<=30 ? -1 : 0;
      if (trend !== direction) {
        direction = trend;
        since = now-gap;
        cooldown = trend>0 ? 3000 : 20000;
      }
      if (!direction || now-since < cooldown) return;
      const next = Math.min(6,Math.max(0,level+trend));
      apply(next, trend>0 ? 'slow' : 'recovery');
      since = now;
      cooldown = trend>0 ? 2000 : 8000;
    }
  };
}

// Reuse the old shot's safety limit. Only its visual density may change.
export function createCinematicPressure() {
  const slow = [];
  return gap => {
    slow.push(gap>50);
    if(slow.length>12) slow.shift();
    return slow.length===12 && slow.filter(Boolean).length>=10;
  };
}

// Keep phase relative to the ideal deadline (including on 90 Hz screens).
export function createPacer() {
  let next;
  return {
    reset(){ next=undefined; },
    draw(now, idle, dirty=false) {
      if (!idle || dirty) { next=undefined; return true; }
      if (next != null && now < next-.5) return false;
      next = (next == null || now-next > 34 ? now : next) + 1000/30;
      return true;
    }
  };
}


// Local QA only. 8 megapixels at 16 B/pixel reserves at most 128 MiB
// for colour, depth and multisampling. Unknown memory falls back to normal.
export function qaScale(width,height,baseDpr,deviceLimit,memoryGB) {
  const w = Math.ceil(width*baseDpr*3), h = Math.ceil(height*baseDpr*3);
  return w>0 && h>0 && w<=deviceLimit && h<=deviceLimit && w*h<=8e6 && memoryGB>=4 ? 3 : 1;
}
