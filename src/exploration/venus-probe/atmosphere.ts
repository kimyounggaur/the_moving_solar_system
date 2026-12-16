// 샛별호 시안의 계산 모듈. 화면과 무관한 순수 함수만 둔다(장차 src/exploration/venus-probe/atmosphere.ts).
// 입력값과 출처
// - VIRA 저위도 표: Seiff 외 1985(구조), Kerzhanovich 외 1985(바람)를 Balint(JPL, IPPW-6, 2008)가 옮긴 값.
// - NASA NSSDC 금성 자료표: 반지름 6,051.8 km, 표면 중력 8.87 m/s², 이산화탄소 96.5 %·질소 3.5 %, 하루 2,802.0시간.
// - 마젤란 GTDR 2판 고도(USGS): 착륙지 높이(m, 반지름 6,051 km 구 기준).
// 같은 계산을 파이썬(venus-concept/calc.py)으로도 했고, tools/core.test.mjs가 두 결과를 대조한다.

export const R_GAS = 8.314462618;
export const M_ATM = 0.965 * 44.0095e-3 + 0.035 * 28.0134e-3;   // kg/mol
export const G0 = 8.87;                // m/s²
export const GM = 3.24859e14;          // m³/s² (NSSDC 0.32486×10⁶ km³/s²)
export const R_V = 6051.8e3;           // m
export const R_VIRA = 6052e3;          // VIRA 높이 0
export const R_DEM = 6051e3;           // 마젤란 고도 0
export const SOLAR_DAY_H = 2802.0;     // 금성의 하루(해가 다시 같은 자리에 올 때까지), 시간
export const EARTH_LIKE = { lo: 52.8, hi: 58.7, tLo: 0, tHi: 50 };   // 0~50 °C인 높이(km), 계산값
export const CLOUDS = { base: 48, top: 68, hazeBottom: 32 };        // 구름층 48~68 km, 아래 연무 ~32 km (Britannica)

// [높이 km, 온도 °C, 기압 bar, 밀도 kg/m³, 동서 바람 m/s]
export const VIRA = [
  [0, 462.15, 92.1, 64.79, 0.6], [1, 454.55, 86.45, 61.56, 0.7], [2, 447.05, 81.09, 58.45, 0.8],
  [3, 439.25, 76.01, 55.47, 0.9], [4, 431.45, 71.2, 52.62, 1.0], [5, 423.65, 66.65, 49.87, 1.2],
  [6, 415.65, 62.35, 47.24, 1.3], [7, 407.95, 58.28, 44.71, 1.9], [8, 400.45, 54.44, 42.26, 2.4],
  [9, 392.65, 50.81, 39.95, 3.4], [10, 385.05, 47.39, 37.72, 4.5], [15, 347.65, 33.04, 27.95, 16.1],
  [20, 307.55, 22.52, 20.39, 27.6], [25, 266.05, 14.93, 14.57, 32.3], [30, 223.75, 9.581, 10.15, 35.5],
  [35, 182.35, 5.917, 6.831, 37.3], [40, 144.45, 3.501, 4.404, 40.7], [45, 112.25, 1.979, 2.693, 54.2],
  [50, 77.35, 1.066, 1.594, 60.9], [55, 29.15, 0.5314, 0.9207, 59.9], [60, -10.35, 0.2357, 0.4694, 77.2],
  [70, -43.35, 0.0369, 0.08393, 92.0], [80, -76.05, 0.004476, 0.01186, 57.0], [90, -103.75, 0.0003736, 0.001151, 16.0],
  [100, -97.75, 0.0000266, 0.0000789, 10.0],
];
const Z = VIRA.map(r => r[0]);

function seg(z:number) {             // 표에서 z를 감싸는 칸 번호(표 밖이면 끝 칸)
  if (z <= Z[0]) return 0;
  for (let i = 0; i < Z.length - 1; i++) if (z <= Z[i + 1]) return i;
  return Z.length - 2;
}
function lin(z:number, col:number) {
  const i = seg(z), f = (Math.min(Math.max(z, Z[0]), Z[Z.length - 1]) - Z[i]) / (Z[i + 1] - Z[i]);
  return VIRA[i][col] + (VIRA[i + 1][col] - VIRA[i][col]) * f;
}
function logLin(z:number, col:number) {
  const i = seg(z), f = (Math.min(Math.max(z, Z[0]), Z[Z.length - 1]) - Z[i]) / (Z[i + 1] - Z[i]);
  return Math.exp(Math.log(VIRA[i][col]) + (Math.log(VIRA[i + 1][col]) - Math.log(VIRA[i][col])) * f);
}
const H100 = R_GAS * (VIRA[24][1] + 273.15) / (M_ATM * G0 * (R_V / (R_V + 100e3)) ** 2) / 1e3;   // 100 km의 대기 높이 척도(km)

/** 온도 °C. 표 아래(0 km 밑)는 0~1 km 기울기로 늘린다(어림). */
export function tempC(z:number) { return z < 0 ? VIRA[0][1] + (VIRA[0][1] - VIRA[1][1]) * (-z) : lin(z, 1); }
/** 기압 bar. 표 사이는 로그로 보간, 0 km 밑은 0~1 km 비율로, 100 km 위는 같은 온도로 늘린다. */
export function pressBar(z:number) {
  if (z < 0) return Math.exp(Math.log(VIRA[0][2]) + (Math.log(VIRA[0][2]) - Math.log(VIRA[1][2])) * (-z));
  if (z > 100) return VIRA[24][2] * Math.exp(-(z - 100) / H100);
  return logLin(z, 2);
}
/** 밀도 kg/m³ (같은 방식). */
export function density(z:number) {
  if (z < 0) return Math.exp(Math.log(VIRA[0][3]) + (Math.log(VIRA[0][3]) - Math.log(VIRA[1][3])) * (-z));
  if (z > 100) return VIRA[24][3] * Math.exp(-(z - 100) / H100);
  return logLin(z, 3);
}
/** 동서 바람 m/s (금성 자전과 같은 쪽, 서쪽으로). */
export function wind(z:number) { return z < 0 ? VIRA[0][4] : lin(z, 4); }
export function gravity(z:number) { return G0 * (R_V / (R_V + z * 1e3)) ** 2; }
export function soundSpeed(z:number) { const T = tempC(z) + 273.15; return Math.sqrt(1.29 * R_GAS * T / M_ATM); }   // CO₂ 비열비 약 1.29 (어림)
export function atmosphere(z:number) { return { z, T: tempC(z), P: pressBar(z), rho: density(z), u: wind(z), g: gravity(z) }; }

/** 열(col)이 target을 지나는 높이(km). 표 사이 직선 보간. */
export function altitudeWhere(col:number, target:number) {
  for (let i = 0; i < VIRA.length - 1; i++) {
    const a = VIRA[i][col], b = VIRA[i + 1][col];
    if ((a - target) * (b - target) <= 0 && a !== b) return Z[i] + (target - a) / (b - a) * (Z[i + 1] - Z[i]);
  }
  return null;
}
export function altitudeOfPressure(bar:number) {
  for (let i = 0; i < VIRA.length - 1; i++) {
    const a = Math.log(VIRA[i][2]), b = Math.log(VIRA[i + 1][2]), t = Math.log(bar);
    if ((a - t) * (b - t) <= 0) return Z[i] + (t - a) / (b - a) * (Z[i + 1] - Z[i]);
  }
  return null;
}

// ── 구름 속 바람과 풍선 ─────────────────────────────────────────────
/** 그 높이의 바람으로 금성을 한 바퀴 도는 데 걸리는 날(지구일). */
export function lapDays(z:number, u = wind(z)) { return 2 * Math.PI * (R_V + z * 1e3) / u / 86400; }
/** 바람을 탄 풍선이 겪는 '하루'(해가 다시 같은 자리에 올 때까지, 지구일). 땅의 하루와 한 바퀴가 같은 쪽으로 더해진다. */
export function balloonSolarDayDays(z:number, u = wind(z)) { return 1 / (1 / (SOLAR_DAY_H / 24) + 1 / lapDays(z, u)); }

export const VEGA_BALLOON = { diameter: 3.54, totalKg: 21 };
export function balloonVolume(d = VEGA_BALLOON.diameter) { return 4 / 3 * Math.PI * (d / 2) ** 3; }
function heliumDensity(z:number) { return pressBar(z) * 1e5 * 4.0026e-3 / (R_GAS * (tempC(z) + 273.15)); }
/** 헬륨 풍선이 들 수 있는 무게(kg). 헬륨은 바깥과 같은 기압·온도로 본다(초과압은 무시). */
export function balloonLiftKg(z:number, d = VEGA_BALLOON.diameter) { return balloonVolume(d) * (density(z) - heliumDensity(z)); }
/** 들 수 있는 무게가 mass와 같아지는 높이(km): 풍선이 뜨는 높이. */
export function floatAltitude(mass = VEGA_BALLOON.totalKg, d = VEGA_BALLOON.diameter) {
  let lo = 40, hi = 70;
  for (let k = 0; k < 60; k++) { const mid = (lo + hi) / 2; if (balloonLiftKg(mid, d) > mass) lo = mid; else hi = mid; }
  return (lo + hi) / 2;
}

/** 풍선 위치(경도)와 그곳 '현지 시각'. 해 아래 점은 땅 위를 동쪽으로, 풍선은 바람을 타고 서쪽으로 간다.
 *  hours: 풍선이 뜬 뒤 흐른 시간, z: 높이(km, 시간에 따라 바뀌면 track을 쓰는 쪽이 적분한다). */
export function subsolarLon(hours:number, lon0:number) { return wrap360(lon0 + 360 * hours / SOLAR_DAY_H); }
export function localSolarHour(lonE:number, subLonE:number) {      // 0~24 (금성의 '시', 하루를 24로 나눈 값)
  let d = wrap180(lonE - subLonE);
  return ((12 - d / 15) % 24 + 24) % 24;
}
export function isDay(hour:number) { return hour > 6 && hour < 18; }
export function wrap360(x:number) { return ((x % 360) + 360) % 360; }
export function wrap180(x:number) { return ((x + 180) % 360 + 360) % 360 - 180; }

// ── 착륙선의 강하 ───────────────────────────────────────────────────
export const LANDER = { massKg: 760, groundSpeed: 7.5, separationKm: 47 };   // 베네라 13호 착륙 무게, 땅에 닿는 빠르기
export const CDA = 2 * LANDER.massKg * gravity(0) / (density(0) * LANDER.groundSpeed ** 2);   // 제동 면적(m²)
export function descentSpeed(z:number) { return Math.sqrt(2 * LANDER.massKg * gravity(z) / (density(z) * CDA)); }
/** z_top(km)부터 땅(z_ground)까지 종단 속도로 내려가는 데 걸리는 시간 표. 사다리꼴 적분, 1 m 간격. */
export function descentProfile(zTop = LANDER.separationKm, zGround = 0, stepM = 1) {
  const n = Math.round((zTop - zGround) * 1e3 / stepM);
  const z = new Float64Array(n + 1), t = new Float64Array(n + 1);   // t: 위에서부터 흐른 초
  let prevV = descentSpeed(zTop);
  z[0] = zTop;
  for (let i = 1; i <= n; i++) {
    z[i] = zTop - i * stepM / 1e3;
    const v = descentSpeed(z[i]);
    t[i] = t[i - 1] + stepM * 0.5 * (1 / prevV + 1 / v);
    prevV = v;
  }
  return {
    z, t, total: t[n], zTop, zGround,
    altitudeAt(sec:number) {             // 흐른 초 → 높이
      if (sec <= 0) return zTop;
      if (sec >= t[n]) return zGround;
      let lo = 0, hi = n;
      while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t[m] <= sec) lo = m; else hi = m; }
      return z[lo] + (z[hi] - z[lo]) * (sec - t[lo]) / (t[hi] - t[lo]);
    },
    timeAt(alt:number) {                  // 높이 → 흐른 초
      const i = Math.min(n, Math.max(0, Math.round((zTop - alt) * 1e3 / stepM)));
      return t[i];
    },
  };
}

// ── 대기 진입 (평면 궤적, 공기 저항 + 중력) ─────────────────────────────
// 샛별호의 캡슐은 궤도에서 떨어뜨리므로 지구에서 곧장 날아든 파이어니어 탐사구(초속 11.5 km)보다 느리게 들어간다.
export const ENTRY = { startKm: 200, gammaDeg: -9, beta: 190 };   // 시작 높이, 비행 경로각, 탄도 계수 kg/m² (가정값)
export function orbitSpeed(altKm:number) { return Math.sqrt(GM / (R_V + altKm * 1e3)); }
export function simulateEntry({ v0 = orbitSpeed(ENTRY.startKm), gammaDeg = ENTRY.gammaDeg, beta = ENTRY.beta, startKm = ENTRY.startKm, dt = 0.05, stopMach = 0.8 } = {}) {
  let h = startKm * 1e3, v = v0, gam = gammaDeg * Math.PI / 180, t = 0, x = 0;
  const out = []; let peakG = 0, peakAt = null, subsonic = null;
  for (let k = 0; k < 200000; k++) {
    const zk = h / 1e3, rho = density(zk), g = gravity(zk), r = R_V + h;
    const drag = rho * v * v / (2 * beta);
    const dv = -drag - g * Math.sin(gam);
    const dg = (v / r - g / v) * Math.cos(gam);
    const decelG = drag / 9.80665;
    if (decelG > peakG) { peakG = decelG; peakAt = { t, z: zk, v }; }
    if (k % 10 === 0) out.push({ t, z: zk, v, decelG, gamma: gam * 180 / Math.PI, x });
    const mach = v / soundSpeed(zk);
    if (mach < stopMach && zk < 90) { subsonic = { t, z: zk, v, mach }; break; }
    v += dv * dt; gam += dg * dt; h += v * Math.sin(gam) * dt; x += v * Math.cos(gam) * dt * R_V / r; t += dt;
    if (h < 0) break;
  }
  return { v0, gammaDeg, beta, startKm, samples: out, peakG, peakAt, subsonic };
}
export const PIONEER = { entrySpeedKms: 11.5, peakG: [219, 487], descentMin: [53, 56], largeProbeChuteJettisonKm: 45 };

// ── 착륙지 ─────────────────────────────────────────────────────────
// 높이는 마젤란 GTDR 2판(반지름 6,051 km 기준), 위치는 USGS 행성 지명 사전·탐사 기록.
export const SITES = [
  { id: 'venera13', name: '베네라 13호 착륙지', short: '베네라 13호', lat: -7.5, lon: 303.0, h: 1539, kind: 'plains',
    landform: '평원. 판판한 바위가 드러나고 그 둘레를 어둡고 고운 흙이 덮은 곳',
    measured: { text: '457~465°C, 89~89.5기압 (1982년 3월 1일, 기록마다 조금 다름)', src: '베네라 13호' },
    rock: { known: true, text: '지구의 칼륨이 많은 알칼리 현무암과 비슷하다 (베네라 13호 X선 분석, 1982)' } },
  { id: 'vega2', name: '베가 2호 착륙지', short: '베가 2호', lat: -8.5, lon: 164.5, h: 522, kind: 'plains',
    landform: '아프로디테 대륙 북쪽 비탈의 갈라진 평원',
    measured: { text: '736 K(463°C), 91기압 (1985년 6월 15일)', src: '베가 2호' },
    rock: { known: true, text: '지구 암석과 견주면 감람석 반려암-노라이트에 가깝다는 해석 (베가 2호 X선 분석, 1986년 논문, 단서를 달아서)' } },
  { id: 'alpha', name: '알파 레기오 가운데', short: '알파 레기오', lat: -25.5, lon: 0.3, h: 2187, kind: 'tessera',
    landform: '주름진 고원(테세라). 다빈치 탐사구가 2032년에 내려갈 곳',
    measured: null, rock: { known: false, text: '아직 아무도 재지 못했어요. 다빈치가 2032년에 내려가며 사진을 찍을 예정이에요.' } },
  { id: 'maxwell', name: '맥스웰 산 꼭대기', short: '맥스웰 산', lat: 64.9731, lon: 0.4614, h: 11687, kind: 'mountain',
    landform: '금성에서 가장 높은 산의 꼭대기(마젤란 고도의 가장 높은 화소)',
    measured: null, rock: { known: false, text: '아직 아무도 재지 못했어요.' } },
  { id: 'maat', name: '마트 산 꼭대기', short: '마트 산', lat: 0.65, lon: 194.55, h: 9649, kind: 'volcano',
    landform: '큰 화산. 1990년대 마젤란 레이더에서 새 용암 흔적이 보였다(2023년 발표)',
    measured: null, rock: { known: false, text: '아직 아무도 재지 못했어요.' } },
];
export function siteById(id:string) { return SITES.find(s => s.id === id) ?? SITES[0]; }
/** 마젤란 높이(m, 6,051 km 기준) → VIRA 높이(km, 6,052 km 기준). */
export function demToVira(hM:number) { return (R_DEM + hM - R_VIRA) / 1e3; }
export function siteWeather(site:Site) {
  const z = demToVira(site.h);
  return { z, T: tempC(z), P: pressBar(z), rho: density(z), g: gravity(z), u: wind(z) };
}

// ── 땅에서 버티는 시간 (교육용 모형) ──────────────────────────────────
// 바깥 열은 온도 차이에 비례해 들어온다고 보고(뉴턴의 냉각 법칙), 기체 안은 소금이 녹는 동안 약 30°C로 버틴다고 가정한다.
// 베네라 13호 자리에서 127분이 되도록 맞춘 모형이다. 기압이 열 전달에 주는 영향은 넣지 않았다.
export const SURVIVAL = { refMinutes: 127, holdC: 30, refSite: 'venera13' };
export function survivalMinutes(site:Site) {
  const ref = siteWeather(siteById(SURVIVAL.refSite)).T, T = siteWeather(site).T;
  return SURVIVAL.refMinutes * (ref - SURVIVAL.holdC) / (T - SURVIVAL.holdC);
}
/** 열 여유(0~1)에 따른 단계: 미리 식힌 냉기 → 소금이 녹으며 버팀 → 안이 데워짐. */
export function heatPhase(fractionUsed:number) {
  if (fractionUsed < 0.08) return { id: 'cold', label: '미리 식힌 냉기로 버텨요' };
  if (fractionUsed < 0.88) return { id: 'melt', label: '소금이 녹으며 열을 머금어요 · 안은 그대로' };
  if (fractionUsed < 1) return { id: 'warm', label: '소금이 다 녹았어요 · 안이 데워져요' };
  return { id: 'over', label: '마지막 신호를 받았어요' };
}

// ── 땅에서 할 일 ───────────────────────────────────────────────────
export const TASKS = [
  { id: 'panorama', name: '파노라마 사진', minutes: 20, badge: 'education_model' },
  { id: 'drill', name: '시료 뚫기·분석', minutes: 30, badge: 'public_observation' },
  { id: 'wind', name: '바람 소리 듣기', minutes: 5, badge: 'public_observation' },
  { id: 'drop', name: '공 떨어뜨리기', minutes: 5, badge: 'physical_calculation' },
  { id: 'light', name: '하늘 밝기 재기', minutes: 5, badge: 'public_observation' },
];
export const SKY_LUX = { venera9: 10500, venera10: 6900 };

// ── 2 m에서 공 떨어뜨리기 (공기 저항 Cd 0.47 + 부력 + 끌려가는 공기의 질량) ─────
export const BALLS = [
  { id: 'steel', name: '쇠구슬', mass: 7850 * 4 / 3 * Math.PI * 0.01 ** 3, d: 0.02 },
  { id: 'tennis', name: '테니스공', mass: 0.058, d: 0.067 },
  { id: 'pingpong', name: '탁구공', mass: 0.0027, d: 0.040 },
];
export function dropTrajectory(ball:typeof BALLS[number], rhoFluid:number, g:number, { h = 2.0, cd = 0.47, dt = 1e-4, keepEvery = 100 } = {}) {
  const r = ball.d / 2, A = Math.PI * r * r, Vb = 4 / 3 * Math.PI * r ** 3;
  const mEff = ball.mass + 0.5 * rhoFluid * Vb;
  let y = 0, v = 0, t = 0, k = 0;
  const path = [[0, 0]];
  while (y < h) {
    const a = ((ball.mass - rhoFluid * Vb) * g - 0.5 * rhoFluid * cd * A * v * Math.abs(v)) / mEff;
    v += a * dt; y += v * dt; t += dt;
    if (++k % keepEvery === 0) path.push([t, Math.min(y, h)]);
    if (t > 120) return { time: null, speed: null, path };
  }
  path.push([t, h]);
  return { time: t, speed: v, path };
}
export function dropTable(rhoVenus:number, gVenus:number) {
  return BALLS.map(ball => ({
    ...ball,
    venus: dropTrajectory(ball, rhoVenus, gVenus),
    vacuum: dropTrajectory(ball, 0, gVenus),
    earth: dropTrajectory(ball, 1.225, 9.81),
  }));
}

// ── 기록 (관측일지에 남길 값) ─────────────────────────────────────────
type Site=typeof SITES[number];
type Base={runId:string;renderMode:'webgl'|'2d'|'text'};
export type Probe=ReturnType<typeof balloonRecord>|ReturnType<typeof surfaceRecord>;
export const MODEL_VERSION = 'venus-probe-v1';
export function balloonRecord({ runId, z, hours, lon, subLon, renderMode }:Base & {z:number;hours:number;lon:number;subLon:number}) {
  const a = atmosphere(z), hour = localSolarHour(lon, subLon);
  return { modelVersion: MODEL_VERSION, table: 'vira-balint-2008', runId, renderMode, stage: 'balloon' as const,
    altitudeKm: round(z, 4), temperatureC: round(a.T, 1), pressureBar: round(a.P, 3), windMs: round(a.u, 1),
    hoursAloft: round(hours, 1), lapDays: round(lapDays(z), 1), localHour: round(hour, 4), day: isDay(round(hour, 4)),
    earthLike: a.T >= EARTH_LIKE.tLo && a.T <= EARTH_LIKE.tHi };
}
export function surfaceRecord({ runId, site, tasks, lastSignalMin, renderMode }:Base & {site:Site;tasks:string[];lastSignalMin:number}) {
  const w = siteWeather(site);
  return { modelVersion: MODEL_VERSION, table: 'vira-balint-2008', runId, renderMode, stage: 'surface' as const,
    siteId: site.id, heightM: site.h, altitudeKm: round(w.z, 2), temperatureC: round(w.T, 1), pressureBar: round(w.P, 1),
    survivalMin: round(survivalMinutes(site), 0), tasks: [...tasks], lastSignalMin: round(lastSignalMin, 0) };
}
/** 두 기록이 미션 「금성의 세 층」의 근거가 되는지 (게임의 missions.ts 틀과 같은 모양). */
export function threeLayersEvidence(a?:Probe, b?:Probe) {
  const balloon = [a, b].find(r => r?.stage === 'balloon'), surface = [a, b].find(r => r?.stage === 'surface');
  if (!balloon || !surface) return '풍선 기록과 땅 기록을 하나씩 고르세요.';
  if (balloon.runId !== surface.runId) return '같은 샛별호 탐사에서 남긴 두 기록을 고르세요.';
  if (!balloon.earthLike) return '풍선 기록은 0~50°C인 높이(초록 띠)에서 남겨야 해요.';
  const again = atmosphere(balloon.altitudeKm);
  if (Math.abs(again.T - balloon.temperatureC) > 0.6) return '풍선 기록의 값을 다시 확인해 주세요.';
  const site = siteById(surface.siteId), w = siteWeather(site);
  if (Math.abs(w.T - surface.temperatureC) > 0.6 || Math.abs(w.P - surface.pressureBar) > 0.6) return '땅 기록의 값을 다시 확인해 주세요.';
  return null;
}
export const MISSION = {
  id: 'venus-three-layers' as const,
  title: '금성에서 지구와 가장 닮은 곳은 어디일까?',
  prompt: '샛별호의 풍선 기록과 땅 기록을 견주어 보세요. 온도와 기압이 어떻게 다른가요?',
  options: [
    '땅이 가장 지구와 닮았다. 단단한 땅이 있고 바람도 약하기 때문이다.',
    '구름 속 50~60 km가 지구와 가장 닮았다. 땅은 너무 뜨겁고 기압이 높아서, 열이 조금씩 들어와 착륙선이 몇 시간도 버티지 못한다.',
    '구름 꼭대기가 가장 지구와 닮았다. 햇빛이 가장 밝기 때문이다.',
  ],
  answer: 1,
  review: {
    0: '땅 기록의 온도와 기압을 다시 보세요. 지구 바닷속 약 900 m만큼 누르는 공기와 납이 녹는 온도예요.',
    2: '구름 꼭대기(약 70 km)는 영하 43°C이고 공기가 지구의 약 27분의 1이에요. 풍선 기록의 높이와 견주어 보세요.',
  },
};

export function round(x:number, n = 0) { const k = 10 ** n; return Math.round(x * k) / k; }
