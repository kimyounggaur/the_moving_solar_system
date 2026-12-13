// Distances are heliocentric AU or explicitly named km. Never pass a scene
// distance into the physical solver. No dependency on the 3D renderer.
import { AU_KM } from './orbit-core.js';
import { stateAt } from './ephemeris.js';
import { fromScene } from '../scale-map.js';
import { LIGHT_KM_S, SUN_RADIUS_KM } from '../jupiter-moons.js';
import { MEAN_AU, ORBIT_D } from '../orbit-scale-data.js';

export const C_KM_S = LIGHT_KM_S;
export const lightSeconds = au => au * AU_KM / C_KM_S;
const origin = Object.freeze({x:0, y:0, z:0});
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
const valid = p => p && Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.z);

// One-way arrival at a moving receiver. Sub-luminal orbital motion makes
// the residual strictly decreasing, so there is at most one positive root.
export function interceptSeconds(emitter, receiverAt, maxSeconds) {
  if (!valid(emitter) || !Number.isFinite(maxSeconds) || maxSeconds <= 0) return null;
  const remaining = time => lightSeconds(distance(emitter, receiverAt(time))) - time;
  const initial = remaining(0);
  if (!Number.isFinite(initial) || initial <= 0) return null;
  let lo = 0, hi = Math.min(maxSeconds, initial * 1.01);
  while (hi < maxSeconds && remaining(hi) > 0) hi = Math.min(maxSeconds, hi * 2);
  if (!(remaining(hi) <= 0)) return null;
  for (let n=0; n<64 && hi-lo > .001; n++) {
    const mid = (lo + hi) / 2;
    if (remaining(mid) > 0) lo = mid;
    else hi = mid;
  }
  return hi;
}

export function arrivalPlan({planets, jd, maxSeconds = 86400} = {}) {
  if (!planets) return Object.entries(MEAN_AU).map(([id, au]) => ({id, seconds:lightSeconds(au)}));
  return planets.map(body => ({
    id: body.id,
    seconds: interceptSeconds(origin, t => stateAt(body, jd + t / 86400), maxSeconds),
  })).filter(row => row.seconds != null).sort((a,b) => a.seconds - b.seconds);
}

export function pulseAt(plan, before, seconds) {
  const au = seconds / lightSeconds(1);
  const crossed = plan.filter(row => row.seconds > before && row.seconds <= seconds);
  return {au, crossed};
}

export function flightSeparation(start, end) {
  if (!valid(start) || !valid(end)) return null;
  return distance(fromScene(start, 'linear'), fromScene(end, 'linear'));
}

export function cardDistance(rows, id) {
  const emitter = id === 'earth' ? origin : rows.find(row => row.id === 'earth')?.state;
  const target = rows.find(row => row.id === id)?.state;
  return {origin:id === 'earth' ? '태양' : '지구', au:valid(emitter) && valid(target) ? distance(emitter,target) : null};
}

// Mean radius (km), equatorial gravity (m/s²) and sidereal spin (days).
// https://ssd.jpl.nasa.gov/planets/phys_par.html
// The Moon uses the existing game catalogue and NASA's Moon Fact Sheet.
// Giant planets use the 1-bar reference level; minus denotes retrograde.
const facts = {
  mercury:[2439.4,3.70,58.6462], venus:[6051.8,8.87,-243.018],
  earth:[6371.0084,9.80,.99726968], mars:[3389.5,3.71,1.02595676],
  jupiter:[69911,24.79,.41354], saturn:[58232,10.44,.44401],
  uranus:[25362,8.87,-.71833], neptune:[24622,11.15,.67125],
  pluto:[1188.3,.62,-6.3872], moon:[1737.4,1.62,27.32166],
};

export function planetComparison(id) {
  const item = Object.hasOwn(facts,id) && facts[id];
  if (!item) return null;
  const [radius,g,period] = item;
  const minutes = Math.round(Math.abs(period) * 1440);
  const spin = minutes >= 2880 ? (minutes/1440).toFixed(2)+'일'
    : Math.floor(minutes/60)+'시간 '+(minutes%60)+'분';
  const surface = ['jupiter','saturn','uranus','neptune'].includes(id) ? ' (1기압)' : '';
  return '지구 대비 지름 '+(radius/facts.earth[0]).toFixed(2)+'배 · 중력 '+(g/facts.earth[1]).toFixed(2)+'배'+surface+
    ' · 자전 '+spin+(period < 0 ? ' (역행)' : '');
}

export function enlargement(cfg) {
  if (!cfg || cfg.of) return null;
  if (cfg.id === 'sun') return (cfg.R / ORBIT_D.earth) / (SUN_RADIUS_KM / AU_KM);
  const au = cfg.id === 'pluto' ? 39 : MEAN_AU[cfg.id];
  const radius = facts[cfg.id]?.[0];
  if (!au || !radius || !cfg.orbitD || !cfg.R) return null;
  return (cfg.R / cfg.orbitD) / (radius / (au * AU_KM));
}

export function formatTravel(seconds) {
  if (seconds < 10) return seconds.toFixed(2)+'초';
  const n = Math.round(seconds);
  return (n>=3600 ? Math.floor(n/3600)+'시간 ' : '') +
    (n>=60 ? Math.floor(n/60)%60+'분 ' : '') + n%60+'초';
}

export function formatDistance(au, unit) {
  if (!Number.isFinite(au)) return '환산 불가';
  if (unit === 1) return Math.round(au * AU_KM).toLocaleString('ko-KR')+' km';
  if (unit === 2) return '빛으로 '+formatTravel(lightSeconds(au));
  return au.toFixed(au < .1 ? 5 : 3)+' AU';
}

// Independent elapsed time for a teaching demonstration. Never edits simOrbit,
// the ship, its controls, or the camera. The date viewer owns its own timeline.
export function createModelClock(now = () => performance.now()) {
  let base = 0, anchor = 0, rate = 0;
  const at = t => base + rate * Math.max(0,t-anchor);
  function resume(next) {
    const t = now();
    base = at(t);
    anchor = t;
    rate = next;
  }
  return {
    snapshot:() => ({utcMs:at(now()), mode:rate ? 'travel' : 'paused'}),
    seek(ms){ base = ms; rate = 0; },
    pause:()=>resume(0),
    play:resume,
  };
}
