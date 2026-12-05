import { describe, expect, it } from 'vitest';
import { marsLs, marsSeasonSample, solAtLs, MARS_ECCENTRICITY } from '../mars.js';
import {
  advanceMarsSol, buildMarsSeasonsMeasurement, capPath, earthSeasonBands, earthStripX,
  formatCapEdge, formatKm, formatLat, formatSpeed, frostPath, isMarsSeasonsMeasurement,
  MARS_SEASON_STEPS, marsEvidenceCount, marsSeasonBands, marsSpoken, marsStatus,
  marsStripX, marsValueRows, measureMarsSeasons, nextMarsStepSol, orbitPath, orbitPoint,
  snapMarsSol, sunPoint,
} from './marsSeasons';

const near = (actual: number, expected: number, tolerance: number) => {
  expect(Math.abs(actual - expected)).toBeLessThanOrEqual(tolerance);
};

describe('화성의 계절 수업', () => {
  it('장면 솔은 실제 천문량을 눈금에 올림한다', () => {
    expect(MARS_SEASON_STEPS.map(step => step.sol)).toEqual([0,151.1,193.4,371.9,485.4,514.7]);
    for (const step of MARS_SEASON_STEPS) {
      expect(step.sol).toBe(step.ls === 0 ? 0 : Math.ceil(solAtLs(step.ls) * 10 - 1e-9) / 10);
    }
    expect(marsSeasonSample(193.4).seasonId).toBe('north-summer');
    expect(marsSeasonSample(514.7).seasonId).toBe('north-winter');
  });

  it('손잡이는 0.1솔 눈금을 보존하고 어느 주사율에서도 다음 장면에 멈춘다', () => {
    expect([63.64, -8, 700, NaN, Infinity].map(snapMarsSol)).toEqual([63.6,0,668.6,0,0]);
    for (const fps of [30,60,120]) {
      let sol = 0, frames = 0, done = false;
      while (!done && frames < fps * 10) {
        ({sol, done} = advanceMarsSol(sol, 1/fps, 151.1));
        frames++;
      }
      expect(done).toBe(true);
      expect(sol).toBe(151.1);
      expect(frames / fps).toBeGreaterThanOrEqual(7.555);
      expect(frames / fps).toBeLessThan(7.555 + 1/fps);
    }
    expect(advanceMarsSol(0,5,151.1)).toEqual({sol:2,done:false});
    expect(nextMarsStepSol(514.7)).toBe(668.6);
    expect(nextMarsStepSol(600)).toBe(668.6);
  });

  it('궤도는 초점 기준 거리식과 180개 표본을 따른다', () => {
    const sun = sunPoint();
    near(sun.x,146.59,0.01);
    near(sun.y,159.90,0.01);
    const distances = Array.from({length:360}, (_, ls) => {
      const point = orbitPoint(ls);
      const actual = Math.hypot(point.x - sun.x, point.y - sun.y);
      const expected = 112 * (1 - MARS_ECCENTRICITY ** 2) / (1 + MARS_ECCENTRICITY * Math.cos((ls - 251) * Math.PI / 180));
      near(actual,expected,1e-9);
      return actual;
    });
    expect(distances.indexOf(Math.min(...distances))).toBe(251);
    expect(distances.indexOf(Math.max(...distances))).toBe(71);
    near(orbitPoint(90).x,sun.x,1e-9);
    expect(orbitPoint(90).y).toBeLessThan(sun.y);
    expect(orbitPath().match(/\b[ML]\b/g)).toHaveLength(180);
    expect(orbitPath().endsWith('Z')).toBe(true);
    expect(Array.from({length:23}, (_, i) => orbitPoint(marsLs(i * 30)))).toHaveLength(23);
  });

  it('극관 호는 북극을 지나며 카드에 같은 축척과 형상을 유지한다', () => {
    // The reference uses a short circle arc with SVG sweep 0 (north) or 1 (south).
    // Find both possible centers from the endpoints and select by arc direction.
    function arcMidpoint(path: string) {
      const [_, sx, sy, , radius, , , , sweep, ex, ey] = path.split(' ');
      const x1 = +sx, y1 = +sy, x2 = +ex, y2 = +ey, r = +radius;
      const dx = x2-x1, dy = y2-y1, halfChord = Math.hypot(dx,dy)/2;
      const h = Math.sqrt(r*r-halfChord*halfChord);
      const normalX = -dy/(2*halfChord), normalY = dx/(2*halfChord);
      const sign = +sweep === 1 ? 1 : -1;
      const cx = (x1+x2)/2 + sign*h*normalX, cy = (y1+y2)/2 + sign*h*normalY;
      const mx = (x1+x2)/2-cx, my = (y1+y2)/2-cy;
      const length = Math.hypot(mx,my);
      return {x:cx+mx*r/length, y:cy+my*r/length};
    }
    const north = arcMidpoint(capPath(60,'north',0));
    near(north.x,75,1e-9); near(north.y,25,1e-9);
    const south = arcMidpoint(capPath(60,'south',0));
    near(south.x,75,1e-9); near(south.y,125,1e-9);
    const tilted = arcMidpoint(capPath(60,'north',25.19));
    near(tilted.x,53.72,0.02); near(tilted.y,29.75,0.02);
    const card = arcMidpoint(capPath(60,'north',25.19,{cx:60,cy:60,r:44}));
    near(card.x-60,(tilted.x-75)*.88,1e-9);
    near(card.y-60,(tilted.y-75)*.88,1e-9);
    expect(frostPath(79.9996,'north',0)).toBeNull();
    expect(frostPath(84.9996,'south',0)).toBeNull();
    expect(frostPath(79.94,'north',0)).not.toBeNull();
  });

  it('화성과 지구의 계절 띠는 지속 시간을 비례해서 표시한다', () => {
    const expectedMars = [[16,83.27],[99.27,76.93],[176.20,61.47],[237.67,66.33]];
    const expectedEarth = [[16,73.14],[89.14,73.84],[162.98,70.84],[233.83,70.17]];
    for (const [bands, expected] of [[marsSeasonBands(), expectedMars], [earthSeasonBands(), expectedEarth]] as const) {
      bands.forEach((band, i) => {
        near(band.x,expected[i][0],0.015);
        near(band.width,expected[i][1],0.015);
      });
      near(bands.reduce((sum, b) => sum+b.width,0),288,1e-9);
    }
    near(marsStripX(63.6),43.40,0.01);
    near(earthStripX(marsLs(63.6)),40.94,0.01);
  });

  it('값과 상태 문장은 화면의 한국어 표기 계약대로 구성한다', () => {
    expect(formatKm(206642114)).toBe('2억 664만 km');
    expect(formatLat(-0.001)).toBe('적도');
    expect(formatCapEdge(79.9996,'north')).toBe('북위 80.0° · 남는 극관');
    expect(formatSpeed(22.544)).toBe('초속 22.5 km');
    const sample = marsSeasonSample(63.6);
    expect(marsStatus(sample,'caps')).toBe('63.6솔째 · 북반구 봄 · 북극관 북위 63.7°까지');
    expect(marsStatus(sample,'length')).toBe('63.6솔째 · 북반구 봄 63.6/193.3솔 · 초속 22.5 km');
    expect(marsStatus(sample,'earth')).toBe('63.6솔째 · 북반구 봄 · 화성 193.3솔, 지구 92.8일');
    expect(marsSpoken(sample,'caps')).toBe('63.6솔째, 북반구 봄. 해가 북위 12.7도를 수직으로 비춥니다. 북극관은 북위 63.7도까지, 남극관은 남위 74.6도까지 덮여 있습니다.');
    expect(marsSpoken(sample,'length')).toBe('63.6솔째, 북반구 봄이 시작된 지 63.6솔 지났습니다. 이 계절은 193.3솔 동안 이어집니다. 화성은 태양에서 2억 4,344만 킬로미터 떨어져 초속 22.5킬로미터로 움직입니다.');
    expect(marsSpoken(sample,'earth')).toBe('63.6솔째, 북반구 봄. 화성의 이 계절은 193.3솔, 지구의 같은 계절은 92.8일입니다.');
    expect(marsValueRows(sample,'caps')).toEqual([
      ['계절','북반구 봄 · 남반구 가을'],['해가 수직으로 비추는 곳','북위 12.7°'],['북극관 끝','북위 63.7°'],['남극관 끝','남위 74.6°'],
    ]);
    expect(marsSpoken(marsSeasonSample(0),'caps')).toContain('해가 적도를 수직으로 비춥니다.');
  });

  it('유효한 측정값은 원 정밀도로 보존하고 북극관 대조를 검증한다', () => {
    const measurement = buildMarsSeasonsMeasurement(63.6)!;
    const {ls, northCapEdgeDeg, southCapEdgeDeg, subsolarLatDeg, sunDistanceKm, orbitSpeedKmS} = measurement;
    near(ls,31.1423,0.00005);
    near(northCapEdgeDeg,63.6506,0.00005);
    near(southCapEdgeDeg,74.6192,0.00005);
    near(subsolarLatDeg,12.7159,0.00005);
    near(sunDistanceKm,243435551,0.5);
    near(orbitSpeedKmS,22.544,0.0005);
    expect(isMarsSeasonsMeasurement(JSON.parse(JSON.stringify(measurement)))).toBe(true);
    for (const sol of [63.65,668.7,-0.1]) expect(buildMarsSeasonsMeasurement(sol)).toBeNull();
    for (const invalid of [
      {...measurement,northCapEdgeDeg:northCapEdgeDeg+1e-6},
      {...measurement,sunDistanceKm:sunDistanceKm+1},
      {...measurement,season:'north-winter'}, {...measurement,modelVersion:'v0'}, {...measurement,version:2},
    ]) expect(isMarsSeasonsMeasurement(invalid)).toBe(false);
    const result = measureMarsSeasons(measurement)!;
    expect(result.values).toEqual([63.7,74.6]);
    expect(result.marsSeasons).toEqual(measurement);
    expect(result.marsSeasons).not.toBe(measurement);
    expect(result.details).toHaveLength(9);
    const start = buildMarsSeasonsMeasurement(0)!;
    expect(buildMarsSeasonsMeasurement(668.6)).toEqual({...start,sol:668.6});
    const samples = (sols: number[]) => sols.map(sol => buildMarsSeasonsMeasurement(sol)!);
    expect(marsEvidenceCount([])).toBe(0);
    expect(marsEvidenceCount([measurement])).toBe(1);
    expect(marsEvidenceCount(samples([63.6,0]))).toBe(1);
    expect(marsEvidenceCount(samples([151.1,485.4]))).toBe(2);
    expect(marsEvidenceCount(samples([193.4,371.9]))).toBe(1);
  });
});
