/** 목성의 희미한 고리 공통 모형. 설계: docs/jupiter-system-remaining-design.ko.md */
export const JUPITER_RINGS_MODEL_VERSION = 'jupiter-rings-v1';

import { JUPITER_EQ_RADIUS_KM, JUPITER_A_AU, MOONS } from './jupiter-moons.js';
export { JUPITER_EQ_RADIUS_KM, JUPITER_A_AU };
export const JUPITER_GM_KM3_S2 = 126.687e6;
export const JUPITER_DAY_SECONDS = 9.925 * 3600;


// 고리의 네 부분(위키백과 Rings of Jupiter의 값)과 먼지를 대는 안쪽 위성(NSSDC 목성 위성 자료)
export const RING_PARTS = Object.freeze([
  Object.freeze({ id: 'halo', name: '헤일로', innerKm: 92000, outerKm: 122500, thicknessKm: 12500, sources: Object.freeze(['metis', 'adrastea']) }),
  Object.freeze({ id: 'main', name: '주 고리', innerKm: 122500, outerKm: 129000, thicknessKm: 300, sources: Object.freeze(['metis', 'adrastea']) }),
  Object.freeze({ id: 'amalthea', name: '아말테아 고리', innerKm: 129000, outerKm: 182000, thicknessKm: 2000, sources: Object.freeze(['amalthea']) }),
  Object.freeze({ id: 'thebe', name: '테베 고리', innerKm: 129000, outerKm: 226000, thicknessKm: 8400, sources: Object.freeze(['thebe']) }),
]);
export const RING_MOONS = Object.freeze({
  metis: Object.freeze({ id: 'metis', name: '메티스', aKm: 128000, periodDays: 0.294779 }),
  adrastea: Object.freeze({ id: 'adrastea', name: '아드라스테아', aKm: 129000, periodDays: 0.298260 }),
  amalthea: Object.freeze({ id: 'amalthea', name: '아말테아', aKm: 181400, periodDays: 0.498179 }),
  thebe: Object.freeze({ id: 'thebe', name: '테베', aKm: 221900, periodDays: 0.6745 }),
});
export const MAIN_RING_OPTICAL_DEPTH = 5.9e-6;
export const IO_ORBIT_KM = MOONS.io.aKm;

const finite = (value, name) => { if (!Number.isFinite(value)) throw new RangeError(`${name}: 유한한 수가 필요합니다.`); return value; };
const part = id => { const found = RING_PARTS.find(item => item.id === id); if (!found) throw new RangeError(`모르는 고리: ${id}`); return found; };

/** 목성 반지름을 1로 본 거리. */
export function inJupiterRadii(km) { return finite(km, '거리') / JUPITER_EQ_RADIUS_KM; }
export function ringPart(id) { return part(id); }
export function ringWidthKm(id) { const p = part(id); return p.outerKm - p.innerKm; }
/** 고리를 수직으로 지나는 빛 가운데 가려지는 몫의 역수. 주 고리는 약 17만분의 1이다. */
export function blockedOneIn(opticalDepth = MAIN_RING_OPTICAL_DEPTH) { return 1 / (1 - Math.exp(-opticalDepth)); }
/** 목성의 자전과 같은 빠르기로 도는 자리(km). */
export function synchronousOrbitKm() { return Math.cbrt(JUPITER_GM_KM3_S2 * JUPITER_DAY_SECONDS ** 2 / (4 * Math.PI ** 2)); }
/** 지구에서 목성을 볼 때 해–목성–지구가 이루는 각의 최댓값(°). */
export function maxEarthPhaseDeg() { return Math.asin(1 / JUPITER_A_AU) * 180 / Math.PI; }

// ── 밝기의 학습용 모형 ─────────────────────────────────────────────────
/** 먼지가 빛을 앞쪽으로 흩뜨리는 정도(헤니–그린스타인 식의 g). 관측에 맞춘 값이 아니다. */
export const DUST_FORWARD_G = 0.7;
/** 견주는 기준: 해를 등지고 볼 때의 보는 각(°). 지구에서 보는 범위 안이다. */
export const REFERENCE_PHASE_DEG = 10;
export const PHASE_MIN_DEG = 0;
export const PHASE_MAX_DEG = 175;
export const PHASE_PRESETS_DEG = Object.freeze([10, 90, 170]);
/** 헤니–그린스타인 위상 함수. cosScatter는 빛이 꺾인 각의 코사인(곧게 지나가면 1)이다. */
export function henyeyGreenstein(cosScatter, g = DUST_FORWARD_G) {
  if (!(Math.abs(g)<1) || !Number.isFinite(g)) throw new RangeError('산란 매개변수의 절댓값은 1보다 작아야 합니다.');
  const c = Math.max(-1, Math.min(1, finite(cosScatter, '코사인')));
  return (1 - g * g) / (4 * Math.PI * (1 + g * g - 2 * g * c) ** 1.5);
}
/** 보는 각(해–목성–보는 이, °)에서 빛이 꺾인 각(°). */
export function scatterDeg(phaseDeg) { return 180 - finite(phaseDeg, '보는 각'); }
/** 먼지 고리의 밝기. 보는 각 10°일 때를 1로 둔다. */
export function dustBrightness(phaseDeg, g = DUST_FORWARD_G) {
  const cos = deg => Math.cos(scatterDeg(deg) * Math.PI / 180);
  return henyeyGreenstein(cos(phaseDeg), g) / henyeyGreenstein(cos(REFERENCE_PHASE_DEG), g);
}
/** 얼음 덩어리 고리의 밝기(큰 공이 빛을 고루 되비춘다고 본 식). 보는 각 10°일 때를 1로 둔다. */
export function iceBrightness(phaseDeg) {
  const lambert = deg => { const a = deg * Math.PI / 180; return (Math.sin(a) + (Math.PI - a) * Math.cos(a)) / Math.PI; };
  return lambert(finite(phaseDeg, '보는 각')) / lambert(REFERENCE_PHASE_DEG);
}

// ── 일반 비행 장면 ─────────────────────────────────────────────────────
/** 장면의 고리 자리(목성 반지름 = 1). 실제 1.71~1.80을 이오 궤도 안쪽으로 줄여 그린다. */
export const FLIGHT_RING = Object.freeze({ innerR: 1.08, outerR: 1.137, segments: 192 });
/** 장면의 고리 불투명도: 밤쪽 시점(꺾인 각 약 29°)에서 baseAlpha가 되게 맞춘다. */
export const FLIGHT_RING_REFERENCE_SCATTER_DEG = 29;
export const FLIGHT_RING_BASE_ALPHA = 0.34;
export const FLIGHT_RING_MIN_ALPHA = 0.02;
export const FLIGHT_RING_EMPHASIS = Object.freeze({ gain: 2.2, floor: 0.16 });
export function flightRingAlpha(cosScatter, { emphasized = false } = {}) {
  const reference = henyeyGreenstein(Math.cos(FLIGHT_RING_REFERENCE_SCATTER_DEG * Math.PI / 180));
  let alpha = FLIGHT_RING_BASE_ALPHA * henyeyGreenstein(cosScatter) / reference;
  if (emphasized) alpha = Math.max(FLIGHT_RING_EMPHASIS.floor, alpha * FLIGHT_RING_EMPHASIS.gain);
  alpha = Math.min(0.8, alpha);
  return alpha < FLIGHT_RING_MIN_ALPHA ? 0 : alpha;
}
/** 고리 안에서의 밝기 분포(0~1). t는 안쪽 끝 0, 바깥 끝 1. 바깥 끝이 또렷하고 안쪽으로 천천히 옅어진다. */
export function flightRingProfile(t) {
  if (!(t >= 0 && t <= 1)) return 0;
  const inner = Math.min(1, t / 0.55), outer = Math.min(1, (1 - t) / 0.08);
  return inner * inner * (3 - 2 * inner) * outer * outer * (3 - 2 * outer);
}
