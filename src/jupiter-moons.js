/** 목성의 네 위성 공통 모형. 설계: docs/jupiter-system-remaining-design.ko.md */
export const JOVIAN_MOONS_MODEL_VERSION = 'jovian-moons-v1';

// 단위와 바깥에서 가져온 값 (NASA NSSDC 자료표)
import { AU_KM, JUPITER_A_AU, JUPITER_PERIOD_YEARS, YEAR_DAYS, wrapDeg, separationDeg, largestGapDeg, meetingSites as beltMeetingSites } from './asteroid-belt.js';
export { AU_KM, JUPITER_A_AU, wrapDeg, separationDeg, largestGapDeg };
export const LIGHT_KM_S = 299792.458;
export const DAY_SECONDS = 86400;
export const SUN_RADIUS_KM = 695700;
export const JUPITER_EQ_RADIUS_KM = 71492;
export const JUPITER_POLAR_RADIUS_KM = 66854;
export const JUPITER_A_KM = JUPITER_A_AU * AU_KM;
export const JUPITER_ORBIT_DAYS = JUPITER_PERIOD_YEARS * YEAR_DAYS;
export const JUPITER_SYNODIC_DAYS = 398.88;
export const JUPITER_OBLIQUITY_DEG = 3.13;

export const MOON_IDS = Object.freeze(['io', 'europa', 'ganymede', 'callisto']);
export const BEAT_IDS = Object.freeze(['io', 'europa', 'ganymede']);
export const MOONS = Object.freeze({
  io: Object.freeze({ id: 'io', name: '이오', periodDays: 1.769138, aKm: 421800, radiusKm: 1821.5, speedKmS: 17.3 }),
  europa: Object.freeze({ id: 'europa', name: '유로파', periodDays: 3.551181, aKm: 671100, radiusKm: 1560.8, speedKmS: 13.7 }),
  ganymede: Object.freeze({ id: 'ganymede', name: '가니메데', periodDays: 7.154553, aKm: 1070400, radiusKm: 2631.2, speedKmS: 10.9 }),
  callisto: Object.freeze({ id: 'callisto', name: '칼리스토', periodDays: 16.689017, aKm: 1882700, radiusKm: 2410.3, speedKmS: 8.2 }),
});

// 수업의 박자 셋. locked는 이오의 한 바퀴를 한 박자로 삼은 정확한 1 : 2 : 4, disturbed는 유로파만 4.3일로 바꾼 것이다.
export const TEMPO_IDS = Object.freeze(['locked', 'real', 'disturbed']);
export const DISTURBED_EUROPA_DAYS = 4.3;
export const TEMPOS = Object.freeze({
  locked: Object.freeze({ io: MOONS.io.periodDays, europa: 2 * MOONS.io.periodDays, ganymede: 4 * MOONS.io.periodDays }),
  real: Object.freeze({ io: MOONS.io.periodDays, europa: MOONS.europa.periodDays, ganymede: MOONS.ganymede.periodDays }),
  disturbed: Object.freeze({ io: MOONS.io.periodDays, europa: DISTURBED_EUROPA_DAYS, ganymede: MOONS.ganymede.periodDays }),
});
/** 처음 자리(°). 유로파와 가니메데가 만나고 이오가 맞은편에 있다. 이오 − 3 × 유로파 + 2 × 가니메데 = 180°. */
export const START_LONGITUDES_DEG = Object.freeze({ io: 180, europa: 0, ganymede: 0 });
export const PAIR_IDS = Object.freeze(['io-europa', 'europa-ganymede', 'io-ganymede']);
const PAIRS = Object.freeze({
  'io-europa': Object.freeze(['io', 'europa', 'ganymede']),
  'europa-ganymede': Object.freeze(['europa', 'ganymede', 'io']),
  'io-ganymede': Object.freeze(['io', 'ganymede', 'europa']),
});

/** 일반 비행 장면의 값. src/data.js의 MOONS_MINOR와 같아야 한다(tests/jupiter-moons-flight.test.js). */
export const FLIGHT_MOONS = Object.freeze({
  io: Object.freeze({ T: 2, phaseRad: Math.PI, mapYaw: 0 }),
  europa: Object.freeze({ T: 4, phaseRad: 0, mapYaw: 0 }),
  ganymede: Object.freeze({ T: 8, phaseRad: 0, mapYaw: 0 }),
  callisto: Object.freeze({ T: 18.87, phaseRad: Math.PI / 2, mapYaw: 0 }),
});
export const FLIGHT_SECONDS_PER_T = 3;
export const FLIGHT_JUPITER_RADIUS_U = 0.75;
export const FLIGHT_JUPITER_ORBIT_U = 9.75;
export const FLIGHT_ORBIT_U = Object.freeze({ io: 0.9125, europa: 1.025, ganymede: 1.1625, callisto: 1.3375 });
export const FLIGHT_RADIUS_U = Object.freeze({ io: 0.0325, europa: 0.0275, ganymede: 0.0475, callisto: 0.0425 });

const round = (value, digits) => { const k = 10 ** digits; return Math.round(value * k) / k; };
const finite = (value, name) => { if (!Number.isFinite(value)) throw new RangeError(`${name}: 유한한 수가 필요합니다.`); return value; };
const moon = id => { if (!Object.hasOwn(MOONS, id)) throw new RangeError(`모르는 위성: ${id}`); return MOONS[id]; };
const tempoOf = id => { if (!Object.hasOwn(TEMPOS, id)) throw new RangeError(`모르는 박자: ${id}`); return TEMPOS[id]; };
const pairOf = id => { if (!Object.hasOwn(PAIRS, id)) throw new RangeError(`모르는 짝: ${id}`); return PAIRS[id]; };



// ── 박자 ──────────────────────────────────────────────────────────────
export function meanMotionDegPerDay(id) { return 360 / moon(id).periodDays; }
export function orbitRadii(id) { return moon(id).aKm / JUPITER_EQ_RADIUS_KM; }
export function periodRatio(id, base = 'io') { return moon(id).periodDays / moon(base).periodDays; }
/** 두 위성이 다시 만나기까지(일). 주기를 직접 줄 수도 있다. */
export function synodicDays(innerDays, outerDays) {
  const inner = finite(innerDays, '안쪽 주기'), outer = finite(outerDays, '바깥 주기');
  if (!(inner > 0) || !(outer > inner)) throw new RangeError('안쪽 주기가 더 짧아야 합니다.');
  return 1 / (1 / inner - 1 / outer);
}
export function pairSynodicDays(pair, tempo = 'real') {
  const [inner, outer] = pairOf(pair), periods = tempoOf(tempo);
  return synodicDays(periods[inner], periods[outer]);
}
/** 이오 − 3 × 유로파 + 2 × 가니메데 (0~360°). 실제 값은 180° 둘레에 머문다. */
export function laplaceAngleDeg(ioDeg, europaDeg, ganymedeDeg) { return wrapDeg(ioDeg - 3 * europaDeg + 2 * ganymedeDeg); }
/** 하루에 위 각이 달라지는 양(°). 박자가 맞으면 0이다. */
export function laplaceDriftDegPerDay(tempo = 'real') {
  const p = tempoOf(tempo);
  return 360 / p.io - 3 * 360 / p.europa + 2 * 360 / p.ganymede;
}
/** 처음 자리에서 days일 뒤의 방향(°, 감지 않은 값). */
export function moonLongitudeDeg(id, days, tempo = 'locked') {
  const periods = tempoOf(tempo);
  if (!Object.hasOwn(periods,id)) throw new RangeError(`박자에 없는 위성: ${id}`);
  return START_LONGITUDES_DEG[id] + 360 * finite(days, '시간') / periods[id];
}
export function beatLongitudes(days, tempo = 'locked') {
  return { io: wrapDeg(moonLongitudeDeg('io', days, tempo)), europa: wrapDeg(moonLongitudeDeg('europa', days, tempo)), ganymede: wrapDeg(moonLongitudeDeg('ganymede', days, tempo)) };
}
/**
 * 두 위성이 목성에서 보아 같은 방향에 오는 때를 처음부터 count번 돌려준다.
 * days는 그때의 시각, lonDeg는 만난 방향, thirdSeparationDeg는 나머지 한 위성이 그 방향에서 벌어진 각이다.
 */
export function meetings(pair, tempo = 'locked', count = 10) {
  if (!Number.isInteger(count) || count < 1 || count > 200) throw new RangeError('만남의 수는 1~200의 정수여야 합니다.');
  const event = meetingEvent(pair, tempo);
  return Array.from({ length: count }, (_, k) => event(k));
}

/** 공통 사건 계산. 짧은 화면 목록과 구간 전체의 최소호 검색이 같은 식을 사용한다. */
function meetingEvent(pair, tempo) {
  const [inner, outer, third] = pairOf(pair), periods = tempoOf(tempo);
  const gap = synodicDays(periods[inner], periods[outer]);
  const first = wrapDeg(START_LONGITUDES_DEG[outer] - START_LONGITUDES_DEG[inner]) / 360 * gap;
  return k => {
    const days = first + k * gap;
    const lonDeg = wrapDeg(moonLongitudeDeg(outer, days, tempo));
    return { index: k + 1, days: round(days, 6), lonDeg: round(lonDeg, 4), thirdSeparationDeg: round(separationDeg(moonLongitudeDeg(third, days, tempo), lonDeg), 4) };
  };
}
export function meetingLongitudes(pair, tempo = 'locked', count = 10) { return meetings(pair, tempo, count).map(m => m.lonDeg); }
/** 만날 때마다 만나는 자리가 옮겨 가는 각(−180~180°). 0이면 늘 같은 자리다. */
export function meetingShiftDeg(pair, tempo = 'real') {
  const [, outer] = pairOf(pair), periods = tempoOf(tempo);
  const step = wrapDeg(360 * pairSynodicDays(pair, tempo) / periods[outer]);
  return round(step > 180 ? step - 360 : step, 4);
}
/** 서로 toleranceDeg 안에 있는 자리를 하나로 세어, 만나는 자리가 몇 곳인지 돌려준다. */
export function meetingSites(longitudes, toleranceDeg = 5) {
  if (!Number.isFinite(toleranceDeg) || toleranceDeg < 0) throw new RangeError('허용각은 0 이상이어야 합니다.');
  return beltMeetingSites(longitudes.map(lon => finite(lon,'각도')), toleranceDeg);
}
/** 자리들이 차지한 호의 길이(°). 한곳에 모였으면 0에 가깝다. */
export function meetingSpreadDeg(longitudes) { return round(360 - largestGapDeg(longitudes), 3); }
/** 세 방향을 모두 담는 가장 작은 호(°). 셋이 한 줄로 서면 0이다. */
export function smallestArcDeg(a, b, c) { return round(360 - Math.max(...gaps3(a, b, c)), 3); }
function gaps3(a, b, c) {
  const s = [wrapDeg(a), wrapDeg(b), wrapDeg(c)].sort((x, y) => x - y);
  return [s[1] - s[0], s[2] - s[1], 360 - s[2] + s[0]];
}
/**
 * 처음부터 untilDays일까지 세 위성이 가장 좁게 모인 때. 세 방향을 담는 호는 두 위성이 겹치는 순간에 가장 작으므로,
 * 세 짝의 만남을 모두 훑어 나머지 한 위성이 가장 가까이 있던 때를 고른다.
 */
export function tightestGathering(tempo = 'locked', untilDays = 35) {
  if (!(untilDays >= 0) || untilDays > 4000) throw new RangeError('구간은 0~4000일이어야 합니다.');
  tempoOf(tempo);
  let best = { arcDeg: 180, days: 0, pair: 'europa-ganymede' };
  for (const pair of PAIR_IDS) {
    const event = meetingEvent(pair, tempo);
    const count = Math.floor(untilDays / pairSynodicDays(pair, tempo)) + 1;
    for (let k=0; k<count; k++) {
      const meeting = event(k);
      if (meeting.days > untilDays + 1e-9) break;
      if (meeting.thirdSeparationDeg < best.arcDeg - 1e-9) best = { arcDeg: meeting.thirdSeparationDeg, days: meeting.days, pair };
    }
  }
  const end = beatLongitudes(untilDays,tempo);
  const endArc = smallestArcDeg(end.io,end.europa,end.ganymede);
  // The end of a partial cycle may have a smaller arc before the next meeting.
  return endArc < best.arcDeg - 1e-9 ? {arcDeg:endArc,days:untilDays,pair:null} : best;
}

// 바퀴 세기: 한 단계에 이오가 반 바퀴 돈다. 가니메데 한 바퀴가 여덟 단계다.
export const BEAT_STEP_MS = 750;
export const BEAT_STEPS = 8;
/** 주기가 절반이면 한 옥타브 위의 음이다. */
export const BEAT_TONES_HZ = Object.freeze({ ganymede: 220, europa: 440, io: 880 });
export function beatCounts(steps) {
  const step = Math.max(0, Math.min(BEAT_STEPS, Math.floor(finite(steps, '단계'))));
  return {
    step, total: BEAT_STEPS, done: step === BEAT_STEPS,
    laps: { io: Math.floor(step / 2), europa: Math.floor(step / 4), ganymede: Math.floor(step / 8) },
    deg: { io: 180 + step * 180, europa: step * 90, ganymede: step * 45 },
    beep: { io: step > 0 && step % 2 === 0, europa: step > 0 && step % 4 === 0, ganymede: step > 0 && step % 8 === 0 },
  };
}

// ── 빛이 오는 시간 ────────────────────────────────────────────────────
export const LIGHT_SECONDS_PER_AU = AU_KM / LIGHT_KM_S;
/** 이오의 식이 되풀이되는 간격(일). 태양 방향을 기준으로 한 이오의 한 바퀴다. */
export const IO_ECLIPSE_CYCLE_DAYS = 1 / (1 / MOONS.io.periodDays - 1 / JUPITER_ORBIT_DAYS);
export const HALF_SYNODIC_DAYS = JUPITER_SYNODIC_DAYS / 2;
/** 충에서 days일 뒤 지구에서 목성까지(AU). 두 궤도를 원으로 두었다. */
export function earthJupiterAU(daysAfterOpposition) {
  const angle = 2 * Math.PI * finite(daysAfterOpposition, '날') / JUPITER_SYNODIC_DAYS;
  return Math.sqrt(1 + JUPITER_A_AU ** 2 - 2 * JUPITER_A_AU * Math.cos(angle));
}
export function lightSeconds(distanceAU) {
  if (finite(distanceAU, '거리') < 0) throw new RangeError('거리는 0 이상이어야 합니다.');
  return distanceAU * LIGHT_SECONDS_PER_AU;
}
/** 충 때의 예보보다 늦게 보이는 시간(초). */
export function lightDelaySeconds(daysAfterOpposition) {
  return lightSeconds(earthJupiterAU(daysAfterOpposition) - earthJupiterAU(0));
}
/** 가장 많이 늦어지는 시간(초). 지구 궤도의 지름 2 AU를 빛이 건너는 시간이다. */
export const MAX_LIGHT_DELAY_SECONDS = 2 * LIGHT_SECONDS_PER_AU;
/** 충에서 days일 뒤까지 일어난 이오의 식의 수. */
export function eclipsesSince(daysAfterOpposition) {
  if (finite(daysAfterOpposition, '날') < 0) throw new RangeError('충 이후의 날은 0 이상이어야 합니다.');
  return Math.floor(daysAfterOpposition / IO_ECLIPSE_CYCLE_DAYS + 1e-9);
}
/** 늦어진 시간과 늘어난 거리로 셈한 빛의 속도(km/s). 거리가 늘지 않았으면 null. */
export function lightSpeedFrom(delaySeconds, extraAU) {
  return Number.isFinite(delaySeconds) && Number.isFinite(extraAU) && delaySeconds > 0 && extraAU > 0 ? extraAU * AU_KM / delaySeconds : null;
}

// ── 그림자와 식 ────────────────────────────────────────────────────────
/** 목성의 적도 지름을 가로지르는 시간(시간). 그림자 통과와 식의 가장 긴 길이다. */
export function crossingHours(id) { return 2 * JUPITER_EQ_RADIUS_KM / moon(id).speedKmS / 3600; }
/** 그림자 점의 지름 ÷ 목성의 적도 지름. */
export function shadowDiameterRatio(id) { return moon(id).radiusKm / JUPITER_EQ_RADIUS_KM; }
/** 태양이 목성의 적도면에서 decDeg만큼 기울었을 때, 위성 자리에서 그림자 축이 적도면을 벗어난 거리(km). */
export function shadowAxisOffsetKm(id, sunDeclinationDeg) { return moon(id).aKm * Math.sin(Math.abs(finite(sunDeclinationDeg, '기울기')) * Math.PI / 180); }
/** 위성의 중심이 목성의 그림자 안을 지나는가. 그림자의 위아래 반지름은 극 반지름으로 둔다. */
export function isEclipsed(id, sunDeclinationDeg) { return shadowAxisOffsetKm(id, sunDeclinationDeg) < JUPITER_POLAR_RADIUS_KM; }
/** 식이 일어나는 가장 큰 기울기(°). */
export function eclipseLimitDeg(id) {
  const ratio = JUPITER_POLAR_RADIUS_KM / moon(id).aKm;
  return ratio >= 1 ? 90 : Math.asin(ratio) * 180 / Math.PI;
}
/** 목성의 한 해 가운데 식을 겪는 몫(0~1). 기울기가 사인 곡선으로 바뀐다고 두었다. */
export function eclipseSeasonFraction(id) {
  const limit = eclipseLimitDeg(id);
  return limit >= JUPITER_OBLIQUITY_DEG ? 1 : 2 / Math.PI * Math.asin(limit / JUPITER_OBLIQUITY_DEG);
}
/** 목성에서 본 태양의 반지름(rad). */
export const SUN_ANGULAR_RADIUS_RAD = SUN_RADIUS_KM / JUPITER_A_KM;
/** 구름 위에 드리운 그림자의 가장자리가 흐린 정도. 반그림자의 반폭 ÷ 위성의 반지름. */
export function shadowSoftness(id) { return (moon(id).aKm - JUPITER_EQ_RADIUS_KM) * SUN_ANGULAR_RADIUS_RAD / moon(id).radiusKm; }

// ── 일반 비행 장면 ─────────────────────────────────────────────────────
export function flightPeriodSeconds(id) { return FLIGHT_SECONDS_PER_T * FLIGHT_MOONS[moon(id).id].T; }
/** 장면의 각(rad). 0은 태양 반대쪽(목성의 그림자 속), π는 태양 쪽이다. */
export function flightAngleRad(id, simSeconds) { return FLIGHT_MOONS[moon(id).id].phaseRad + 2 * Math.PI * finite(simSeconds, '시간') / flightPeriodSeconds(id); }
export function flightLaplaceAngleDeg(simSeconds) {
  const deg = id => flightAngleRad(id, simSeconds) * 180 / Math.PI;
  return laplaceAngleDeg(deg('io'), deg('europa'), deg('ganymede'));
}
/**
 * 장면에서 그림자가 끝나는 각(°). 태양 반대쪽을 0으로 잰다. 장면의 태양은 목성 반지름의 13배 거리에 있는 점이라
 * 그림자가 뒤로 갈수록 조금 퍼진다(asin(R/D)만큼).
 */
export function flightEclipseLimitDeg(id) {
  const toDeg = 180 / Math.PI;
  return (Math.asin(FLIGHT_JUPITER_RADIUS_U / FLIGHT_ORBIT_U[moon(id).id]) + Math.asin(FLIGHT_JUPITER_RADIUS_U / FLIGHT_JUPITER_ORBIT_U)) * toDeg;
}
/** 장면에서 한 바퀴 가운데 목성의 그림자 속에 있는 몫(0~1). */
export function flightEclipseFraction(id) { return flightEclipseLimitDeg(id) / 180; }
/** 장면에서 한 바퀴 가운데 그림자가 목성에 닿는 몫(0~1). 위성이 태양 쪽에 있을 때다. */
export function flightTransitFraction(id) {
  const toDeg = 180 / Math.PI;
  return (Math.asin(FLIGHT_JUPITER_RADIUS_U / FLIGHT_ORBIT_U[moon(id).id]) - Math.asin(FLIGHT_JUPITER_RADIUS_U / FLIGHT_JUPITER_ORBIT_U)) * toDeg / 180;
}
/** 실제 궤도에서 같은 몫. */
export function eclipseFraction(id) { return Math.asin(JUPITER_EQ_RADIUS_KM / moon(id).aKm) / Math.PI; }
