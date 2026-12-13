import { lineAt } from './scale-map.js';
/** 소행성대 공통 모형. 설계: docs/asteroid-belt-design.ko.md */
export const BELT_MODEL_VERSION = 'belt-v1';

// 단위와 바깥에서 가져온 값
export const AU_KM = 149597870.7;
export const YEAR_DAYS = 365.25;
export const EARTH_SPEED_KM_S = 29.78;
export const EARTH_MOON_KM = 384400;
export const EARTH_GRAVITY_M_S2 = 9.82;
export const MOON_GRAVITY_M_S2 = 1.62;
export const MOON_MASS_KG = 7.346e22;
export const G_SI = 6.674e-11;
export const JUPITER_A_AU = 778.479e6 / AU_KM;
export const JUPITER_PERIOD_YEARS = 4332.589 / YEAR_DAYS;
export const JUPITER_MASS_KG = 1.89813e27;
export const SUN_MASS_KG = 1.9884e30;
export const JUPITER_MASS_RATIO = JUPITER_MASS_KG / (SUN_MASS_KG + JUPITER_MASS_KG);

// 띠의 학습용 모형
export const BELT_INNER_AU = 2.1;
export const BELT_OUTER_AU = 3.2;
export const BELT_THICKNESS_AU = 0.6;
export const BELT_COUNT_RANGE = Object.freeze([1.1e6, 1.9e6]);
export const BELT_COUNT_MID = 1.5e6;
export const CERES_BELT_MASS_FRACTION = 0.35;
export const BELT_DEFAULT_SEED = 20261208;
export const TROJAN_DEFAULT_SEED = 20270811;
export const TROJAN_OFFSET_DEG = 60;
export const LINE_AU = Object.freeze(Array.from({ length: 12 }, (_, i) => Math.round((2.1 + 0.1 * i) * 10) / 10));

/** 비행 장면의 두 기준점. src/data.js의 화성·목성 값과 같아야 한다(테스트가 확인한다). */
export const FLIGHT_ANCHORS = Object.freeze({
  mars: Object.freeze({ au: 1.52, u: 6.75, periodSeconds: 62.5 }),
  jupiter: Object.freeze({ au: 5.2, u: 9.75, periodSeconds: 150 }),
});

/** 화성과 목성 사이에서 1 AU가 차지하는 장면 길이(U). 띠의 높이를 같은 비율로 줄일 때 쓴다. */
export const FLIGHT_U_PER_AU = (FLIGHT_ANCHORS.jupiter.u - FLIGHT_ANCHORS.mars.u) / (FLIGHT_ANCHORS.jupiter.au - FLIGHT_ANCHORS.mars.au);

export const RESONANCES = Object.freeze([
  Object.freeze({ id: '4:1', p: 4, q: 1, role: 'edge' }),
  Object.freeze({ id: '3:1', p: 3, q: 1, role: 'gap' }),
  Object.freeze({ id: '5:2', p: 5, q: 2, role: 'gap' }),
  Object.freeze({ id: '7:3', p: 7, q: 3, role: 'gap' }),
  Object.freeze({ id: '2:1', p: 2, q: 1, role: 'edge' }),
  Object.freeze({ id: '3:2', p: 3, q: 2, role: 'group' }),
]);
/** 분포에서 비워 두는 폭(반폭, AU). 그림에서 보이도록 정한 값이다. */
export const GAP_HALF_WIDTH_AU = Object.freeze({ '3:1': 0.04, '5:2': 0.03, '7:3': 0.02 });

export const BELT_WORLDS = Object.freeze({
  ceres: Object.freeze({ id: 'ceres', aAU: 2.768, eccentricity: 0.0758, inclinationDeg: 10.59,
    rotationHours: 9.074, dimsKm: Object.freeze([965, 961, 891]), massKg: 9.393e20 }),
  vesta: Object.freeze({ id: 'vesta', aAU: 2.362, eccentricity: 0.0889, inclinationDeg: 7.14,
    rotationHours: 5.342, dimsKm: Object.freeze([569, 555, 453]), massKg: 2.59e20 }),
});

export const SPECTRUM_WAVELENGTHS = Object.freeze(Array.from({ length: 41 }, (_, i) => Math.round((0.4 + 0.05 * i) * 100) / 100));
/** 상대 반사율의 학습용 곡선. 골의 자리만 자료에서 왔고 깊이와 폭은 정한 값이다. */
export const SPECTRA = Object.freeze({
  hed: Object.freeze({ id: 'hed', base: 0.42, slope: 0.03, bands: Object.freeze([
    Object.freeze({ center: 0.9, width: 0.09, depth: 0.2 }), Object.freeze({ center: 1.9, width: 0.2, depth: 0.16 })]) }),
  vesta: Object.freeze({ id: 'vesta', base: 0.38, slope: 0.03, bands: Object.freeze([
    Object.freeze({ center: 0.9, width: 0.09, depth: 0.17 }), Object.freeze({ center: 1.9, width: 0.2, depth: 0.13 })]) }),
  ceres: Object.freeze({ id: 'ceres', base: 0.09, slope: 0.005, bands: Object.freeze([
    Object.freeze({ center: 1.2, width: 0.22, depth: 0.012 })]) }),
});
export const DEEP_BAND_DEPTH = 0.05;

const TAU = 2 * Math.PI;
const RAD = Math.PI / 180;
const positive = (value, name) => {
  if (!Number.isFinite(value) || value <= 0) throw new RangeError(name + '은(는) 0보다 큰 수여야 합니다.');
  return value;
};
const finite = (value, name) => {
  if (!Number.isFinite(value)) throw new RangeError(name + '은(는) 유한한 수여야 합니다.');
  return value;
};
const round = (value, places) => Number(value.toFixed(places));

export const wrapDeg = deg => ((finite(deg, '각도') % 360) + 360) % 360;
/** 두 방향 사이의 작은 쪽 각(0~180). */
export const separationDeg = (a, b) => { const d = wrapDeg(a - b); return d > 180 ? 360 - d : d; };

// 1. 케플러 운동(원 궤도)
export function periodYears(aAU) {
  return JUPITER_PERIOD_YEARS * (positive(aAU, '긴반지름') / JUPITER_A_AU) ** 1.5;
}
export function meanMotionDegPerYear(aAU) { return 360 / periodYears(aAU); }
export function orbitSpeedKmS(aAU) { return EARTH_SPEED_KM_S / Math.sqrt(positive(aAU, '긴반지름')); }
/** years 뒤에 돈 각(도). 접지 않는다. */
export function sweptDeg(aAU, years) { return 360 * finite(years, '시간') / periodYears(aAU); }
/** 한 줄로 세운 열두 소행성이 years 뒤에 돈 각. */
export function lineAngles(years) { return LINE_AU.map(a => sweptDeg(a, years)); }

// 2. 비행 장면의 거리와 시계
export function auToFlightU(aAU) {
  const { mars, jupiter } = FLIGHT_ANCHORS;
  return lineAt(finite(aAU, '거리'), mars.au, mars.u, jupiter.au, jupiter.u);
}
export function flightPeriodSeconds(aAU) {
  const { mars, jupiter } = FLIGHT_ANCHORS;
  const power = Math.log(jupiter.periodSeconds / mars.periodSeconds) / Math.log(jupiter.au / mars.au);
  return mars.periodSeconds * (positive(aAU, '긴반지름') / mars.au) ** power;
}

// 3. 얼마나 비어 있는가
export function beltAreaAU2() { return Math.PI * (BELT_OUTER_AU ** 2 - BELT_INNER_AU ** 2); }
export function beltVolumeAU3() { return beltAreaAU2() * BELT_THICKNESS_AU; }
export function meanSpacingKm(count, dims = 3) {
  positive(count, '개수');
  if (dims === 3) return Math.cbrt(beltVolumeAU3() * AU_KM ** 3 / count);
  if (dims === 2) return Math.sqrt(beltAreaAU2() * AU_KM ** 2 / count);
  throw new RangeError('dims는 2 또는 3이어야 합니다.');
}
/** 띠를 곧게 건너는 길에서 반지름 radiusKm 안쪽을 지나는 소행성의 기대 개수. */
export function crossingCount(count, radiusKm = EARTH_MOON_KM) {
  const density = positive(count, '개수') / (beltVolumeAU3() * AU_KM ** 3);
  return density * Math.PI * positive(radiusKm, '반지름') ** 2 * (BELT_OUTER_AU - BELT_INNER_AU) * AU_KM;
}
/** 기대 개수가 rank가 되는 반지름. rank번째로 가까이 지나는 소행성까지의 어림 거리로 쓴다. */
export function nearestExpectedKm(count, rank = 1) {
  return EARTH_MOON_KM * Math.sqrt(positive(rank, '순위') / crossingCount(count));
}
export function trueScalePixels(diameterKm, pixelsPerAU) {
  return positive(diameterKm, '지름') / AU_KM * positive(pixelsPerAU, '축척');
}
export function beltMassKg() { return BELT_WORLDS.ceres.massKg / CERES_BELT_MASS_FRACTION; }
export function massShares() {
  const belt = beltMassKg();
  return Object.freeze({ beltOverMoon: belt / MOON_MASS_KG, ceresOverMoon: BELT_WORLDS.ceres.massKg / MOON_MASS_KG,
    vestaOverMoon: BELT_WORLDS.vesta.massKg / MOON_MASS_KG, ceresOverBelt: CERES_BELT_MASS_FRACTION,
    vestaOverBelt: BELT_WORLDS.vesta.massKg / belt });
}

// 4. 공명
export function resonanceAU(p, q) { return JUPITER_A_AU * (positive(q, 'q') / positive(p, 'p')) ** (2 / 3); }
export function resonancePeriodYears(p, q) { return JUPITER_PERIOD_YEARS * positive(q, 'q') / positive(p, 'p'); }
export function resonanceById(id) {
  const found = RESONANCES.find(r => r.id === id);
  if (!found) throw new RangeError('모르는 공명: ' + id);
  return Object.freeze({ ...found, aAU: resonanceAU(found.p, found.q), periodYears: resonancePeriodYears(found.p, found.q) });
}
/** 긴반지름이 비워 둔 폭 안이면 그 공명의 id, 아니면 null. */
export function gapAt(aAU) {
  for (const [id, half] of Object.entries(GAP_HALF_WIDTH_AU)) {
    if (Math.abs(aAU - resonanceById(id).aAU) < half) return id;
  }
  return null;
}
/** 손잡이 값이 공명 자리에서 toleranceAU 안이면 그 자리로 맞춘다. 3:2는 손잡이 범위 밖이라 넣지 않는다. */
export function snapToResonance(aAU, toleranceAU = 0.006) {
  positive(aAU, '긴반지름');
  for (const r of RESONANCES) {
    if (r.role === 'group') continue;
    const site = resonanceAU(r.p, r.q);
    if (Math.abs(aAU - site) <= toleranceAU) return Object.freeze({ aAU: site, resonance: r.id });
  }
  return Object.freeze({ aAU, resonance: null });
}
/** 목성과 다시 가장 가까워지기까지의 시간(년). */
export function synodicYears(aAU) {
  const rate = Math.abs(1 / periodYears(aAU) - 1 / JUPITER_PERIOD_YEARS);
  return rate < 1e-12 ? Infinity : 1 / rate;
}
/** 만날 때마다 만나는 자리가 옮겨 가는 각(0~360). */
export function meetingStepDeg(aAU) { return wrapDeg(360 * synodicYears(aAU) / JUPITER_PERIOD_YEARS); }
/** 처음 n번 만나는 자리의 경도. 출발(0°)은 세지 않는다. */
export function meetingLongitudes(aAU, n = 10) {
  if (!Number.isInteger(n) || n < 1 || n > 200) throw new RangeError('만남의 수는 1~200의 정수여야 합니다.');
  const step = 360 * synodicYears(aAU) / JUPITER_PERIOD_YEARS;
  return Array.from({ length: n }, (_, k) => round(wrapDeg((k + 1) * step), 6));
}
/** 서로 toleranceDeg보다 가까운 자리를 하나로 세어 만나는 자리의 수를 돌려준다. */
export function meetingSites(longitudes, toleranceDeg = 2) {
  const sites = [];
  for (const lon of longitudes) if (!sites.some(site => separationDeg(site, lon) <= toleranceDeg)) sites.push(lon);
  return sites.length;
}
/** 만나는 자리 사이의 가장 큰 빈틈(도). 자리가 하나면 360. */
export function largestGapDeg(longitudes) {
  const sorted = [...new Set(longitudes.map(lon => round(wrapDeg(lon), 3)))].sort((a, b) => a - b);
  if (sorted.length < 2) return 360;
  let widest = 360 - sorted[sorted.length - 1] + sorted[0];
  for (let i = 1; i < sorted.length; i++) widest = Math.max(widest, sorted[i] - sorted[i - 1]);
  return round(widest, 3);
}

// 5. 분포(씨앗을 고정한 학습용 모형)
function generator(seed) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
}
/** 띠의 점. gap이 null이 아닌 점은 틈을 비울 때 그리지 않는다. */
export function beltDistribution({ count = 1440, seed = BELT_DEFAULT_SEED } = {}) {
  if (!Number.isInteger(count) || count < 1 || count > 20000) throw new RangeError('점의 수는 1~20000의 정수여야 합니다.');
  const next = generator(seed);
  return Object.freeze(Array.from({ length: count }, (_, index) => {
    const aAU = BELT_INNER_AU + next() * (BELT_OUTER_AU - BELT_INNER_AU);
    const phaseRad = next() * TAU;
    const low = next() < 0.75;
    const incDeg = low ? next() * 10 : 10 + next() * 10;
    const nodeRad = next() * TAU;
    return Object.freeze({ index, aAU, phaseRad, incRad: incDeg * RAD, nodeRad, gap: gapAt(aAU) });
  }));
}
/** 북쪽에서 본 자리(x 오른쪽, y 위, 반시계가 공전 방향)와 궤도면 위 높이(AU). */
export function beltPosition(point, years) {
  const thetaRad = point.phaseRad + TAU * finite(years, '시간') / periodYears(point.aAU);
  return { x: point.aAU * Math.cos(thetaRad), y: point.aAU * Math.sin(thetaRad),
    h: point.aAU * Math.sin(point.incRad) * Math.sin(thetaRad - point.nodeRad), thetaRad };
}
/** 위에서 본 지도에서 +x 축을 따라 띠를 건너는 길에 닿는 점의 수. 틈의 점은 세지 않는다. */
export function dotsOnPath(points, years, halfWidthAU) {
  positive(halfWidthAU, '폭');
  let touched = 0;
  for (const point of points) {
    if (point.gap) continue;
    const at = beltPosition(point, years);
    if (at.x >= BELT_INNER_AU && at.x <= BELT_OUTER_AU && Math.abs(at.y) <= halfWidthAU) touched++;
  }
  return touched;
}
/** 비행 장면의 자리(U). 행성과 같은 방향으로 돈다: 각이 커지면 +x에서 −z 쪽으로 간다. */
export function beltFlightPosition(point, simSeconds) {
  const thetaRad = point.phaseRad + TAU * finite(simSeconds, '시간') / flightPeriodSeconds(point.aAU);
  const radiusU = auToFlightU(point.aAU);
  return { x: radiusU * Math.cos(thetaRad), z: -radiusU * Math.sin(thetaRad),
    y: FLIGHT_U_PER_AU * point.aAU * Math.sin(point.incRad) * Math.sin(thetaRad - point.nodeRad) };
}
export function histogram(points, { min = 2, max = 3.4, binWidth = 0.02, withGaps = true } = {}) {
  const bins = Math.round((max - min) / binWidth);
  const counts = Array.from({ length: bins }, (_, i) => ({ fromAU: round(min + i * binWidth, 4), toAU: round(min + (i + 1) * binWidth, 4), count: 0 }));
  for (const point of points) {
    if (withGaps && point.gap) continue;
    const i = Math.floor((point.aAU - min) / binWidth + 1e-9);
    if (i >= 0 && i < bins) counts[i].count++;
  }
  return counts;
}

// 6. 세레스와 베스타
export function meanRadiusKm(dimsKm) { return Math.cbrt(dimsKm[0] * dimsKm[1] * dimsKm[2]) / 2; }
export function dropSeconds(gravityMS2, heightM = 2) { return Math.sqrt(2 * positive(heightM, '높이') / positive(gravityMS2, '중력')); }
export function worldFacts(id) {
  const world = BELT_WORLDS[id];
  if (!world) throw new RangeError('모르는 천체: ' + id);
  const radiusM = meanRadiusKm(world.dimsKm) * 1000;
  const volumeM3 = Math.PI / 6 * world.dimsKm[0] * world.dimsKm[1] * world.dimsKm[2] * 1e9;
  const gravity = G_SI * world.massKg / radiusM ** 2;
  return Object.freeze({ id, meanRadiusKm: radiusM / 1000, densityKgM3: world.massKg / volumeM3, gravityMS2: gravity,
    gravityOverEarth: gravity / EARTH_GRAVITY_M_S2, escapeSpeedMS: Math.sqrt(2 * G_SI * world.massKg / radiusM),
    flattening: world.dimsKm[2] / world.dimsKm[0], dropSeconds2m: dropSeconds(gravity, 2),
    periodYears: periodYears(world.aAU), flightU: auToFlightU(world.aAU) });
}
const gaussian = (x, center, width) => Math.exp(-0.5 * ((x - center) / width) ** 2);
export function spectrumValues(id) {
  const model = SPECTRA[id];
  if (!model) throw new RangeError('모르는 스펙트럼: ' + id);
  return SPECTRUM_WAVELENGTHS.map(x => round(Math.min(1, Math.max(0,
    model.base + model.slope * (x - 0.4) - model.bands.reduce((sum, band) => sum + band.depth * gaussian(x, band.center, band.width), 0))), 4));
}
/** 깊은 골(깊이 DEEP_BAND_DEPTH 이상)의 중심 파장(μm). */
export function deepBands(id) {
  const model = SPECTRA[id];
  if (!model) throw new RangeError('모르는 스펙트럼: ' + id);
  return model.bands.filter(band => band.depth >= DEEP_BAND_DEPTH).map(band => band.center);
}
/** 두 곡선에서 중심이 toleranceMicrometers 안에서 겹치는 깊은 골의 수. */
export function sharedBands(a, b, toleranceMicrometers = 0.05) {
  const other = deepBands(b);
  return deepBands(a).filter(center => other.some(x => Math.abs(x - center) <= toleranceMicrometers)).length;
}

// 7. 목성의 트로이 소행성
export function jupiterLongitudeDeg(years) { return 360 * finite(years, '시간') / JUPITER_PERIOD_YEARS; }
export function trojanLibrationYears() { return JUPITER_PERIOD_YEARS / Math.sqrt(27 * JUPITER_MASS_RATIO / 4); }
/** 무리의 가운데 경도. camp는 'l4'(앞) 또는 'l5'(뒤). */
export function trojanCenterDeg(years, camp) {
  if (camp !== 'l4' && camp !== 'l5') throw new RangeError("camp는 'l4' 또는 'l5'여야 합니다.");
  return jupiterLongitudeDeg(years) + (camp === 'l4' ? TROJAN_OFFSET_DEG : -TROJAN_OFFSET_DEG);
}
export function trojanDistribution({ count = 160, seed = TROJAN_DEFAULT_SEED } = {}) {
  if (!Number.isInteger(count) || count < 2 || count > 4000) throw new RangeError('점의 수는 2~4000의 정수여야 합니다.');
  const next = generator(seed);
  return Object.freeze(Array.from({ length: count }, (_, index) => Object.freeze({
    index, camp: index % 2 === 0 ? 'l4' : 'l5', swingDeg: 2 + next() * 20, swingAU: 0.03 + next() * 0.12,
    phaseRad: next() * TAU, incRad: next() * 25 * RAD, nodeRad: next() * TAU })));
}
/** 흔들림을 넣은 한 점의 자리. 작은 흔들림 모형이라 60° 둘레를 주기 trojanLibrationYears()로 오간다. */
export function trojanPosition(point, years) {
  const swing = TAU * finite(years, '시간') / trojanLibrationYears() + point.phaseRad;
  const lonDeg = trojanCenterDeg(years, point.camp) + point.swingDeg * Math.cos(swing);
  const radiusAU = JUPITER_A_AU + point.swingAU * Math.sin(swing);
  const thetaRad = lonDeg * RAD;
  return { x: radiusAU * Math.cos(thetaRad), y: radiusAU * Math.sin(thetaRad),
    h: radiusAU * Math.sin(point.incRad) * Math.sin(thetaRad - point.nodeRad), lonDeg, radiusAU,
    offsetDeg: lonDeg - jupiterLongitudeDeg(years) };
}
/** 한 무리의 점들이 목성보다 평균 몇 도 앞(+)이나 뒤(−)에 있는지. */
export function trojanCampOffsetDeg(points, years, camp) {
  const offsets = points.filter(point => point.camp === camp).map(point => trojanPosition(point, years).offsetDeg);
  if (!offsets.length) throw new RangeError('그 무리에 점이 없습니다.');
  return offsets.reduce((sum, value) => sum + value, 0) / offsets.length;
}
/** 비행 장면의 자리(U). 장면 시계에서는 흔들림을 멈춰 두고 목성과 같은 각속도로 돈다. */
export function trojanFlightPosition(point, simSeconds) {
  const { jupiter } = FLIGHT_ANCHORS;
  const center = point.camp === 'l4' ? TROJAN_OFFSET_DEG : -TROJAN_OFFSET_DEG;
  const thetaRad = TAU * finite(simSeconds, '시간') / jupiter.periodSeconds + (center + point.swingDeg * Math.cos(point.phaseRad)) * RAD;
  const radiusU = jupiter.u + FLIGHT_U_PER_AU * point.swingAU * Math.sin(point.phaseRad);
  return { x: radiusU * Math.cos(thetaRad), z: -radiusU * Math.sin(thetaRad),
    y: FLIGHT_U_PER_AU * JUPITER_A_AU * Math.sin(point.incRad) * Math.sin(thetaRad - point.nodeRad) };
}
/** 태양, 목성, 무리 가운데가 이루는 세 변(AU). 모두 같다. */
export function trojanTriangleAU() {
  const side = 2 * JUPITER_A_AU * Math.sin(TROJAN_OFFSET_DEG / 2 * RAD);
  return Object.freeze({ sunJupiter: JUPITER_A_AU, sunCamp: JUPITER_A_AU, jupiterCamp: side });
}
