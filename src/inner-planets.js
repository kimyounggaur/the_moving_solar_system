// 수성·금성 수업이 함께 쓰는 모형. three.js와 DOM을 쓰지 않는 순수 함수만 둔다.
// 상수의 출처: NASA NSSDC Planetary Fact Sheet (Mercury, Venus, Earth).
// 식이나 상수를 바꾸면 INNER_PLANETS_MODEL의 판을 올린다.

export const INNER_PLANETS_MODEL = 'inner-planets-v1';
export const AU_KM = 149597870.7;
export const SUN_RADIUS_KM = 695700;
export const STEFAN_BOLTZMANN = 5.670374419e-8;

const TAU = Math.PI * 2;
const DEG = Math.PI / 180;
const ARCSEC = 3600 / DEG;

const MERCURY_YEAR = 87.969;

export const INNER_PLANETS = Object.freeze({
  mercury: Object.freeze({
    id: 'mercury', name: '수성', a: 0.38709893, e: 0.2056, dayModelE: 0.2056,
    yearDays: MERCURY_YEAR, rotationDays: MERCURY_YEAR * 2 / 3,
    radiusKm: 2439.7, bondAlbedo: 0.068, irradiance: 9082.7, blackBodyK: 439.6, meanK: 440,
    dayK: 703, nightK: 93,
  }),
  venus: Object.freeze({
    id: 'venus', name: '금성', a: 0.72333199, e: 0.0068, dayModelE: 0,
    yearDays: 224.701, rotationDays: -5832.6 / 24,
    radiusKm: 6051.8, bondAlbedo: 0.77, irradiance: 2601.3, blackBodyK: 226.6, meanK: 737,
  }),
  earth: Object.freeze({
    id: 'earth', name: '지구', a: 1, e: 0.0167, dayModelE: 0,
    yearDays: 365.256, rotationDays: 23.9345 / 24,
    radiusKm: 6371.0, bondAlbedo: 0.294, irradiance: 1361.0, blackBodyK: 254.0, meanK: 288,
  }),
});

export const VENUS_CLOUD_LAP_DAYS = 4;
export const HIDDEN_ELONGATION_DEG = 10;

const wrap180 = deg => ((deg + 180) % 360 + 360) % 360 - 180;
const planetOf = id => {
  const planet = INNER_PLANETS[id];
  if (!planet) throw new RangeError('unknown planet: ' + id);
  return planet;
};

export function synodicDays(planetId) {
  const p = planetOf(planetId);
  return 1 / (1 / p.yearDays - 1 / INNER_PLANETS.earth.yearDays);
}

export function solarDayDays(planetId) {
  const p = planetOf(planetId);
  return 1 / Math.abs(1 / p.rotationDays - 1 / p.yearDays);
}

/* ---------- A. 지구에서 본 내행성 (원 궤도, 지구 고정 그림) ---------- */

export function earthViewSample(planetId, day) {
  const p = planetOf(planetId);
  if (planetId === 'earth' || !Number.isFinite(day)) throw new RangeError('invalid earth view input');
  const period = synodicDays(planetId);
  const cycleDay = ((day % period) + period) % period;
  const theta = TAU * cycleDay / period;           // 외합에서 잰 각, 북쪽에서 볼 때 반시계
  const x = -p.a * Math.sin(theta), y = p.a * Math.cos(theta);   // 태양 (0,0), 지구 (0,-1)
  const distanceAU = Math.hypot(x, y + 1);
  const elongation = Math.atan2(p.a * Math.sin(theta), 1 + p.a * Math.cos(theta)); // + 동쪽
  const folded = theta <= Math.PI ? theta : TAU - theta;
  const phaseAngle = Math.max(0, folded - Math.abs(elongation));
  const litFraction = (1 + Math.cos(phaseAngle)) / 2;
  const diameterArcsec = 2 * Math.atan(p.radiusKm / (distanceAU * AU_KM)) * ARCSEC;
  const elongationDeg = elongation / DEG;
  const apparition = Math.abs(elongationDeg) < HIDDEN_ELONGATION_DEG ? 'hidden'
    : elongationDeg > 0 ? 'evening' : 'morning';
  return {
    planetId, day, cycleDay, periodDays: period, thetaDeg: theta / DEG, x, y,
    distanceAU, distanceKm: distanceAU * AU_KM, elongationDeg, phaseAngleDeg: phaseAngle / DEG,
    litFraction, diameterArcsec, brightness: litFraction / (distanceAU * distanceAU), apparition,
  };
}

export function earthViewKeyDays(planetId) {
  const p = planetOf(planetId);
  const period = synodicDays(planetId);
  const greatest = (Math.PI / 2 + Math.asin(p.a)) / TAU * period;
  // 밝은 면적 ÷ 거리² 이 가장 큰 날. 금성에만 쓴다(수성의 실제 밝기는 이 식을 따르지 않는다).
  let brightest = null;
  if (planetId === 'venus') {
    let low = greatest, high = period / 2;
    for (let i = 0; i < 80; i += 1) {
      const a = low + (high - low) / 3, b = high - (high - low) / 3;
      if (earthViewSample(planetId, a).brightness < earthViewSample(planetId, b).brightness) low = a;
      else high = b;
    }
    brightest = (low + high) / 2;
  }
  return {
    periodDays: period, superior: 0, greatestEast: greatest, brightestEast: brightest,
    inferior: period / 2, brightestWest: brightest === null ? null : period - brightest,
    greatestWest: period - greatest, greatestElongationDeg: Math.asin(p.a) / DEG,
  };
}

/* ---------- B·C. 행성의 하루 (케플러 궤도 + 자전) ---------- */

export function solveKepler(meanAnomaly, e) {
  const M = Math.atan2(Math.sin(meanAnomaly), Math.cos(meanAnomaly));
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 20; i += 1) {
    const step = (E - e * Math.sin(E) - M) / (1 - e * Math.cos(E));
    E -= step;
    if (Math.abs(step) < 1e-14) break;
  }
  return E;
}

export function orbitState(planetId, day, e = planetOf(planetId).dayModelE) {
  const p = planetOf(planetId);
  const turns = day / p.yearDays;
  const M = TAU * turns;
  const E = solveKepler(M, e);
  const local = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  // 연속 각: 근일점을 지날 때마다 2π씩 늘어난다.
  const nu = local + TAU * Math.round((M - local) / TAU);
  const r = p.a * (1 - e * Math.cos(E));
  const rate = (TAU / p.yearDays) * (1 + e * Math.cos(nu)) ** 2 / (1 - e * e) ** 1.5; // rad/일
  return { day, orbits: turns, meanAnomaly: M, trueAnomaly: nu, r, x: r * Math.cos(nu), y: r * Math.sin(nu), rate };
}

export function planetDaySample(planetId, day, flagLongitudeDeg = 0) {
  const p = planetOf(planetId);
  if (!Number.isFinite(day) || !Number.isFinite(flagLongitudeDeg)) throw new RangeError('invalid planet day input');
  const orbit = orbitState(planetId, day);
  const spin = TAU * day / p.rotationDays;                       // 금성은 음수(거꾸로)
  const hourAngleDeg = wrap180(flagLongitudeDeg + (spin - orbit.trueAnomaly) / DEG);
  const rateDegPerDay = 360 / p.rotationDays - orbit.rate / DEG;  // 해가 하늘에서 움직이는 빠르기(+ 서쪽으로)
  const meanRate = 360 / p.rotationDays - 360 / p.yearDays;       // 하루 전체로 본 평균 방향
  const altitudeDeg = 90 - Math.abs(hourAngleDeg);
  // 해돋이·해넘이 이름은 평균 방향으로 정한다. 수성 근일점에서 잠깐 뒤로 가는 동안에도 이름이 바뀌지 않는다.
  const rising = Math.sign(hourAngleDeg || 1) * meanRate < 0;
  const distance = Math.abs(hourAngleDeg);
  const localTime = distance <= 10 ? 'noon' : distance >= 170 ? 'midnight'
    : Math.abs(distance - 90) <= 10 ? (rising ? 'sunrise' : 'sunset')
      : distance < 90 ? 'day' : 'night';
  return {
    planetId, day, flagLongitudeDeg,
    orbits: orbit.orbits, rotations: Math.abs(day / p.rotationDays), solarDays: day / solarDayDays(planetId),
    r: orbit.r, x: orbit.x, y: orbit.y, trueAnomalyDeg: orbit.trueAnomaly / DEG, spinDeg: spin / DEG,
    hourAngleDeg, altitudeDeg, isDay: altitudeDeg > 0, rising, sunSide: hourAngleDeg >= 0 ? 'west' : 'east',
    hourAngleRateDegPerDay: rateDegPerDay, retrograde: rateDegPerDay * meanRate < 0, localTime,
    sunDiameterDeg: 2 * Math.atan(SUN_RADIUS_KM / (orbit.r * AU_KM)) / DEG,
    cloudLaps: planetId === 'venus' ? day / VENUS_CLOUD_LAP_DAYS : 0,
  };
}

/* ---------- D. 온도 세 단계 ---------- */

export function heatSteps(planetId) {
  const p = planetOf(planetId);
  const distanceOnlyK = (p.irradiance / (4 * STEFAN_BOLTZMANN)) ** 0.25;
  const reflectedK = distanceOnlyK * (1 - p.bondAlbedo) ** 0.25;
  return {
    planetId, distanceOnlyK, reflectedModelK: reflectedK, blackBodyK: p.blackBodyK, meanK: p.meanK,
    greenhouseK: p.meanK - p.blackBodyK, dayK: p.dayK ?? null, nightK: p.nightK ?? null,
  };
}
