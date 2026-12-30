import { approach } from '../landing-core.js';

const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));

// The classroom approach is independent of the SI integrator. Preserve the
// published raw curve while connecting its display height to the exact next
// physics state (or the actual takeoff endpoint on the way back).
export function sampleApproach(u, card, joinHeight = card.entryHeight ?? card.startHeight) {
  const t = Number.isFinite(u) ? clamp(u, 0, 1) : 0;
  const start = approach(0, card).altitude, end = approach(1, card).altitude;
  const raw = approach(t, card);
  const q = t === 1 ? 0 : clamp((raw.altitude - end) / (start - end), 0, 1);
  const join = Math.max(0, Number.isFinite(joinHeight) ? joinHeight : card.startHeight);
  const heightM = join + (Math.max(join, card.radius * start) - join) * q;
  return { ...raw, altitude: heightM / card.radius, heightM, heightKm: heightM / 1000, progress: t };
}

// Use the same sample for the instructional altitude and the orbit camera.
export function samplePathFrame(view,card) {
  if(view.phase==='approach'||view.phase==='departure'){
    const inbound=view.phase==='approach';
    const u=clamp(inbound?(view.time??0)/7:1-(view.time??0)/3.6,0,1);
    const point=sampleApproach(u,card,inbound?undefined:view.departureHeight??80);
    return {u,point,heightM:point.heightM};
  }
  return {heightM:frameHeight(view)};
}

export function frameHeight(view) {
  const h = view.visualHeight ?? view.height;
  return Number.isFinite(h) ? Math.max(0, h) : 0;
}

// The three feet stop on y=0. Body compression and the leg hinges may
// animate, but the SI gap itself and the foot contact point do not change.
export function gearExtension(view, dock = false) {
  if (view.phase === 'approach' || view.phase === 'departure') return 0;
  if (view.phase === 'takeoff') {
    if (dock && (view.unlocked01 ?? 0) < 1) return 1;
    const pct = frameHeight(view) / (view.departureHeight || (dock ? 25 : 80));
    return 1 - smooth01((pct - .18) / .67);
  }
  if (view.phase !== 'descent' || view.reduced || frameHeight(view) < 7 || view.parachute) return 1;
  return smooth01((view.time ?? 0) / (dock ? 1.8 : 3.2));
}

export function smooth01(x) {
  x = clamp(x, 0, 1);
  return x * x * (3 - 2 * x);
}

export function impactCompression(view, card) {
  if (view.reduced || view.phase !== 'touchdown') return 0;
  const time = Math.max(0, Math.min(.58, view.time ?? 0));
  const m = clamp((view.impactMps ?? card.soft) / card.rough, 0, 1);
  const max = card.id === 'moon' ? .19 : card.mode === 'dock' ? .015 + .03 * m : .04 + .15 * m;
  return max * Math.sin(time / .58 * Math.PI);
}
