/** Terminal velocity under local gravity, mass in kg, area in m². */
export function terminalSpeed(massKg: number, gravity: number, density: number, cdArea: number) {
  if (!(massKg > 0 && gravity > 0 && density > 0 && cdArea > 0)) throw RangeError('강하 조건을 확인하세요.');
  return Math.sqrt(2 * massKg * gravity / (density * cdArea));
}

/** Lookup table uses km to match the Venus VIRA data. */
export function logDensity(table: readonly (readonly [number, number])[], z: number) {
  if (table.length === 0) throw RangeError('대기 밀도표가 비어 있습니다.');
  if (z <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [b, rhoB] = table[i];
    if (z <= b) {
      const [a, rhoA] = table[i - 1];
      return Math.exp(Math.log(rhoA) + (Math.log(rhoB) - Math.log(rhoA)) * (z - a) / (b - a));
    }
  }
  return table[table.length - 1][1];
}

/** Trapezoid quadrature of 1/v, using exactly one partial final interval where needed. */
export function descentProfile(zTop: number, zGround: number, stepM: number, speed: (altitudeKm: number) => number) {
  const n = Math.ceil((zTop - zGround) * 1000 / stepM);
  if (!(zTop >= zGround && stepM > 0 && Number.isFinite(n) && n <= 2e6)) {
    throw RangeError('높이와 강하 계산 간격을 확인하세요.');
  }
  const z = new Float64Array(n + 1), t = new Float64Array(n + 1);
  z[0] = zTop;
  let prev = speed(zTop);
  for (let i = 1; i <= n; i++) {
    z[i] = i === n ? zGround : zTop - i * stepM / 1000;
    const v = speed(z[i]);
    if (!(v > 0 && prev > 0)) throw RangeError('강하 속도는 양수여야 합니다.');
    t[i] = t[i - 1] + 500 * (z[i - 1] - z[i]) * (1 / prev + 1 / v);
    prev = v;
  }
  return {
    z, t, total: t[n], zTop, zGround,
    altitudeAt(sec: number) {
      if (sec <= 0) return zTop;
      if (sec >= t[n]) return zGround;
      let lo = 0, hi = n;
      while (hi - lo > 1) {
        const middle = (lo + hi) >> 1;
        if (t[middle] <= sec) lo = middle;
        else hi = middle;
      }
      return z[lo] + (z[hi] - z[lo]) * (sec - t[lo]) / (t[hi] - t[lo]);
    },
    timeAt(alt: number) {
      if (alt >= zTop) return 0;
      if (alt <= zGround) return t[n];
      const i = Math.min(n - 1, Math.floor((zTop - alt) * 1000 / stepM));
      return t[i] + (t[i + 1] - t[i]) * (z[i] - alt) / (z[i] - z[i + 1]);
    },
  };
}

type ReferenceAtmosphere = {densityKgM3:number; pressureBar:number};

/** Educational atmosphere, not a sounding. Use a constant scale temperature
 * and the local hydrostatic scale height. Stop at twenty times the reference
 * pressure, not at an invented solid surface. */
export function probeProfile(atmosphere:ReferenceAtmosphere, gAt:(altitudeM:number)=>number) {
  const {densityKgM3, pressureBar} = atmosphere;
  const H = pressureBar*1e5 / (densityKgM3*gAt(0));
  const levels = [20,10,5,2,1].map(factor => [-H*Math.log(factor)/1000,densityKgM3*factor] as const);
  const density = (zKm:number) => logDensity(levels,zKm);
  const speed = (zKm:number) => terminalSpeed(300,gAt(zKm*1000),density(zKm),34);
  const path = descentProfile(0,levels[0][0],50,speed);
  return {
    total:path.total,
    at(sec:number) {
      const zKm = path.altitudeAt(sec);
      return {depthM:-zKm*1000,pressureBar:pressureBar*density(zKm)/densityKgM3,speed:speed(zKm),finished:sec>=path.total};
    },
  };
}
