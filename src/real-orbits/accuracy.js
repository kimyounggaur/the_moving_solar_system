import { nearestSet } from './ephemeris.js';
import { isoDate } from './calendar.js';

// Measured maximum separation from Horizons in the 31-comet sample, in AU.
// This describes the approximation, not the uncertainty of a JPL prediction.
const sample = [[0, 0], [.25, .0003], [.5, .0011], [1, .0052], [2, .0278],
  [5, .7311], [10, 1.9208], [25, 3.7785], [50, 6.1247]];

export function estimateError(years, table = sample) {
  const age = Math.abs(years);
  if (age <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    const [end, b] = table[i];
    if (age > end) continue;
    const [start, a] = table[i-1];
    return a + (b - a) * (age - start) / (end - start);
  }
  return null; // no measurements at this age
}

export function grade(error) {
  if (error === null || error > .1) return { level: 'red', label: '크게 어긋날 수 있음' };
  if (error > .01) return { level: 'yellow', label: '어림' };
  return { level: 'green', label: '정확' };
}

function result(category, error, note) {
  return { ...category, error, text: category.label + ' · ' + note };
}

export function accuracy(body, jd) {
  const age = Math.abs(jd - nearestSet(body, jd)[0]) / 365.25;
  if (body.el) {
    if (body.src === 'horizons' || age <= 1.5) {
      return result(grade(0), null, body.src === 'horizons' ? 'Horizons 기준일 궤도' : '최근 관측 궤도');
    }
    return result(grade(.1), null, '오래된 관측 궤도');
  }
  const sets = body.sets;
  const covered = sets.length > 1 && jd >= sets[0][0] && jd <= sets.at(-1)[0] && age <= .51;
  if (covered && age === 0) return result(grade(0), 0, '기준일 궤도');
  if (covered && Number.isFinite(body.midpointError)) {
    // Annual single-orbit extrapolation overstates the measured residuals
    // of the interpolated track, especially around close planetary passes.
    const error = body.midpointError;
    const value = error < .0001 ? '0.0001 AU 미만' : '약 ' + Number(error.toPrecision(2)) + ' AU';
    return result(grade(error), error, '중간 날짜 표본 최대 오차 ' + value);
  }
  const measured = body.errors?.length > 0;
  const error = estimateError(age, measured ? body.errors : sample);
  const category = grade(error);
  const outside = sets.length > 1 && !covered;
  const label = outside && category.level === 'green' ? grade(.1) : category;
  const note = error == null ? '측정 범위 밖' :
    (measured ? '위치 오차 ' : '표본 기준 오차 ') +
    (error < .0001 ? '0.0001 AU 미만' : '약 ' + Number(error.toPrecision(2)) + ' AU');
  return result(label, error, note);
}

// The stored Horizons VECTORS and the osculating ELEMENTS share the Sun,
// ecliptic J2000 and the same JD TDB. Never offset these sample JDs by KST.
export function planetaryDirectionSample(planets, stateAt) {
  const byYear = new Map();
  let count = 0, maximum = null;
  for (const planet of planets) {
    for (const [jd,x,y,z] of planet.reference ?? []) {
      const a = stateAt(planet, jd);
      const cross = Math.hypot(y*a.z-z*a.y, z*a.x-x*a.z, x*a.y-y*a.x);
      const dot = x*a.x+y*a.y+z*a.z;
      if (!Number.isFinite(cross) || !Number.isFinite(dot) || (!cross && !dot)) {
        throw new RangeError('Invalid planetary direction for ' + planet.id);
      }
      const date = isoDate(jd);
      const year = Number(date.slice(0,4));
      const sample = {degrees:Math.atan2(cross,dot)*180/Math.PI, jd, date, id:planet.id};
      const annual = byYear.get(year) ?? {year, count:0, maximum:null};
      annual.count++;
      if (!annual.maximum || annual.maximum.degrees < sample.degrees) annual.maximum = sample;
      byYear.set(year,annual);
      count++;
      if (!maximum || maximum.degrees < sample.degrees) maximum = sample;
    }
  }
  const years = [...byYear.values()].sort((a,b)=>a.year-b.year);
  return {center:'Sun (10)', frame:'Ecliptic of J2000.0', timeScale:'TDB', count, maximum, years};
}
