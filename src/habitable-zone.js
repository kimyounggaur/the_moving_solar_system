// Physical distances are AU; the rendered flight world uses a separate,
// deliberately compressed scale. All boundary tests use the same mapping.
import { BODIES, K, MOONS_MINOR } from './data.js';

const freeze = Object.freeze;
const clamp01 = x => Math.max(0, Math.min(1, x));
export const smoothstep = x => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

export const HZ_BOUNDS = freeze({
  optimisticInner: .75,
  conservativeInner: .95,
  conservativeOuter: 1.67,
  optimisticOuter: 1.77,
});
export const HZ_FUZZ = freeze({ inner: freeze([.93, .99]), outer: freeze([1.61, 1.70]) });

// Preserve the visual margins of Venus and the whole Earth–Moon system.
// The final (Pluto) anchor shares the Kuiper flight map's outer distance rule.
export const HZ_ANCHORS = freeze([
  [0, 0], [.00465, 1.5], [.39, 3], [.72, 4],
  [.728, 4.119], [.9807, 4.916], [1, 5.25], [1.0193, 5.584],
  [1.52, 6.75], [5.2, 9.75], [9.58, 13], [19.2, 16.25],
  [30.1, 19], [39, BODIES.find(b => b.id === 'pluto').orbitD * K],
].map(freeze));

function convert(value, inputIndex) {
  if (!Number.isFinite(value) || value < 0) throw new RangeError('Distance must be finite and nonnegative');
  const outputIndex = 1 - inputIndex;
  let upper = 1;
  while (upper < HZ_ANCHORS.length - 1 && value > HZ_ANCHORS[upper][inputIndex]) upper++;
  const a = HZ_ANCHORS[upper - 1], b = HZ_ANCHORS[upper];
  return a[outputIndex] + (value - a[inputIndex]) *
    (b[outputIndex] - a[outputIndex]) / (b[inputIndex] - a[inputIndex]);
}

export const auToHabitableU = au => convert(au, 0);
export const habitableUToAU = u => convert(u, 1);
export const HZ_RADII = freeze(Object.fromEntries(Object.entries(HZ_BOUNDS)
  .map(([name, au]) => [name, auToHabitableU(au)])));
export const HZ_FUZZ_RADII = freeze(Object.fromEntries(Object.entries(HZ_FUZZ)
  .map(([side, range]) => [side, freeze(range.map(auToHabitableU))])));

export const sunlightAt = au => 1 / (au * au);
export const gaugePosition = au => clamp01(Math.log(12 / sunlightAt(au)) / Math.log(1200));

export const GAUGE_PLANETS = freeze([
  { id: 'mercury', label: '수', au: .387 }, { id: 'venus', label: '금', au: .723 },
  { id: 'earth', label: '지', au: 1 }, { id: 'mars', label: '화', au: 1.524 },
  { id: 'jupiter', label: '목', au: 5.203 }, { id: 'saturn', label: '토', au: 9.58 },
].map(freeze));

export const RULER_PLANETS = freeze([
  { id: 'mercury', label: '수성', au: .387, range: [.3075, .4667] },
  { id: 'venus', label: '금성', au: .723, range: [.7186, .728] },
  { id: 'earth', label: '지구', au: 1, range: [.9833, 1.0167] },
  { id: 'mars', label: '화성', au: 1.524, range: [1.3814, 1.6662] },
].map(p => freeze({ ...p, range: freeze(p.range) })));

export const AU_KM = 149597870.7;
export const MOON_DISTANCE_KM = 384400;
export const RULER_FACTS = freeze({
  venusGapKm: (HZ_BOUNDS.optimisticInner - RULER_PLANETS[1].range[1]) * AU_KM,
  venusGapMoonDistances: (HZ_BOUNDS.optimisticInner - RULER_PLANETS[1].range[1]) * AU_KM / MOON_DISTANCE_KM,
  earthMarginKm: (RULER_PLANETS[2].range[0] - HZ_BOUNDS.conservativeInner) * AU_KM,
  earthMarginMoonDistances: (RULER_PLANETS[2].range[0] - HZ_BOUNDS.conservativeInner) * AU_KM / MOON_DISTANCE_KM,
  conservativeWidthAU: HZ_BOUNDS.conservativeOuter - HZ_BOUNDS.conservativeInner,
  conservativeWidthPercent: 100 * (HZ_BOUNDS.conservativeOuter - HZ_BOUNDS.conservativeInner) / 30.07,
});

const states = freeze({
  hot: freeze({ id: 'hot', label: '너무 뜨거워요', color: '#ffb38a', inside: false }),
  marginal: freeze({ id: 'marginal', label: '아슬아슬해요', color: '#ffe092', inside: true }),
  suitable: freeze({ id: 'suitable', label: '알맞아요', color: '#91e6ab', inside: true }),
  cold: freeze({ id: 'cold', label: '너무 추워요', color: '#9cc8ff', inside: false }),
});

export function zoneStatus(au, twoLayers = true) {
  const b = HZ_BOUNDS;
  if (au < (twoLayers ? b.optimisticInner : b.conservativeInner)) return states.hot;
  if (au > (twoLayers ? b.optimisticOuter : b.conservativeOuter)) return states.cold;
  if (au >= b.conservativeInner && au <= b.conservativeOuter) return states.suitable;
  return states.marginal;
}

const edges = [
  { au: HZ_BOUNDS.optimisticInner, layer: 'optimistic', side: 'inner', inward: '옅은 띠도 벗어났어요 · 너무 뜨거운 쪽', outward: '옅은 띠에 들어왔어요 · 안쪽 끝' },
  { au: HZ_BOUNDS.conservativeInner, layer: 'conservative', side: 'inner', inward: '진한 띠를 벗어났어요 · 안쪽 끝', outward: '진한 띠에 들어왔어요 · 안쪽 끝' },
  { au: HZ_BOUNDS.conservativeOuter, layer: 'conservative', side: 'outer', inward: '진한 띠에 들어왔어요 · 바깥 끝', outward: '진한 띠를 벗어났어요 · 바깥 끝' },
  { au: HZ_BOUNDS.optimisticOuter, layer: 'optimistic', side: 'outer', inward: '옅은 띠에 들어왔어요 · 바깥 끝', outward: '옅은 띠도 벗어났어요 · 너무 추운 쪽' },
];

// Return only crossings that change membership. The order is travel order,
// including leaps over multiple boundaries. Callers display the last event.
export function boundaryCrossings(previousAU, nextAU, twoLayers = true) {
  if (!Number.isFinite(previousAU) || !Number.isFinite(nextAU) || previousAU === nextAU) return [];
  const inward = nextAU < previousAU;
  const results = [];
  for (const edge of inward ? [...edges].reverse() : edges) {
    const { au, side, layer } = edge;
    if (!twoLayers && layer === 'optimistic') continue;
    const above = n => side === 'inner' ? n >= au : n > au;
    if (above(previousAU) === above(nextAU)) continue;
    const entering = inward ? side === 'outer' : side === 'inner';
    let message = inward ? edge.inward : edge.outward;
    if (!twoLayers) message = message.replace('진한 ', '');
    const flux = sunlightAt(au);
    results.push({ au, entering, message: message + ' · 햇빛 ' + flux.toFixed(2) + '배', flux, layer, side });
  }
  return results;
}

const hostDistances = freeze({ earth: 1, mars: 1.52, jupiter: 5.20, saturn: 9.58 });
const hosts = [...BODIES].filter(b => b.id in hostDistances).map(body => {
  const moons = [...BODIES, ...MOONS_MINOR].filter(m => m.of === body.id);
  const envelope = Math.max(...moons.map(m => ((m.orbitD ?? m.D) + m.R) * K));
  return freeze({ id: body.id, name: body.cn, au: hostDistances[body.id], envelope, radius: envelope * 1.1 });
});
export const planetVicinityRadii = freeze(Object.fromEntries(hosts.map(h => [h.id, h.radius])));
export const HZ_VICINITY_BLEND = .08;

const origin = freeze({ x: 0, y: 0, z: 0 });
function distance(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
}

// Jupiter's and Saturn's inflated margins can overlap at conjunction. Their
// actual drawn satellite envelopes do not overlap. Prefer exact host values
// within these envelopes, then blend the margins continuously outside them.
export function sampleHabitableZone(position, bodiesById, twoLayers = true) {
  const body = id => bodiesById?.get ? bodiesById.get(id) : bodiesById?.[id];
  const center = body('sun')?.center ?? origin;
  const sceneDistance = distance(position, center);
  const mappedAU = habitableUToAU(sceneDistance);
  let au = mappedAU, strongest = null, nearWeight = 0;
  let weightSum = 0, auSum = 0;
  for (const host of hosts) {
    const planet = body(host.id);
    if (!planet?.center) continue;
    const dist = distance(position, planet.center);
    const weight = 1 - smoothstep((dist - host.radius) / HZ_VICINITY_BLEND);
    if (weight <= 0) continue;
    // At actual moon surfaces, even a nearby second planetary system must
    // never influence the reading.
    if (dist <= host.envelope) {
      strongest = host;
      nearWeight = 1;
      au = host.au;
      break;
    }
    if (weight > nearWeight) nearWeight = weight;
    const localPriority = weight / Math.max(1e-9, dist - host.envelope);
    if (!strongest || localPriority > strongest.priority) strongest = { ...host, priority: localPriority };
    weightSum += localPriority;
    auSum += host.au * localPriority;
  }
  if (strongest?.priority) au += (auSum / weightSum - au) * nearWeight;
  const nearName = strongest?.name ?? '';
  return { au, flux: sunlightAt(au), status: zoneStatus(au, twoLayers), near: strongest?.id ?? null,
    nearName, nearLabel: nearName ? nearName + ' 곁' : '', nearWeight, sceneDistance };
}

const marker = (au, text, priority) => {
  const inside = au >= HZ_BOUNDS.conservativeInner && au <= HZ_BOUNDS.conservativeOuter;
  const symbol = inside ? '●' : '○';
  return freeze({ au, text, priority, inside, symbol, label: symbol + ' ' + (inside ? '띠 안' : '띠 밖') + ' · ' + text });
};

export const PLANET_MARKERS = freeze({
  earth: marker(1, '바다가 있어요', 0),
  mars: marker(1.52, '공기가 옅어 말랐어요', 1),
  venus: marker(.723, '464도', 2),
  moon: marker(1, '공기가 없어 물이 못 머물러요', 3),
  phobos: marker(1.52, '화성 바로 곁을 돌아요', 4),
  deimos: marker(1.52, '화성 바로 곁을 돌아요', 5),
  europa: marker(5.2, '얼음 아래 바다의 증거', 6),
  ganymede: marker(5.2, '얼음 아래 바다의 증거', 7),
  callisto: marker(5.2, '얼음 아래 바다의 증거', 8),
  enceladus: marker(9.58, '얼음 아래 바다', 9),
  titan: marker(9.58, '물 대신 메테인 비', 10),
});
