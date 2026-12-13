import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { createHash } from 'node:crypto';

const ua = 'moving-solar-system-data/1.0 (+https://github.com/kimyounggaur/the_moving_solar_system)';
export const now = new Date().toISOString().slice(0, 10);
export const cache = 'scripts/.cache/real-orbits/' + now;
export const planets = ['mercury', 'venus', 'earth', 'mars', 'jupiter', 'saturn', 'uranus', 'neptune'];
export const features = [
  '1P', '2P', '3I', 'C/1995 O1', 'C/2026 W1', '67P', 'C/2014 UN271', 'C/2024 G3', '2I',
  '9P', '10P', '12P', '13P', '19P', '21P', '29P', '46P', '55P', '81P', '96P', '103P', '109P',
  'C/1996 B2', 'C/2017 K2', 'C/2020 F3', 'C/2022 E3', 'C/2023 A3',
  'C/2025 A6', 'C/2025 R2', 'C/2026 A2', 'C/2026 P3',
];
export const des = id => (id === '3I' ? '2025 N1' : id === '2I' ? '2019 Q4' : id.replace(/^[CP]\//, ''));
let previous = 0;

export async function request(key, url, params, check) {
  await mkdir(cache, {recursive:true});
  const file = cache + '/' + key.replace(/[^A-Za-z0-9.-]/g, '_') + '.json';
  try {
    return check(JSON.parse(await readFile(file, 'utf8')));
  } catch (e) {
    if (e.code !== 'ENOENT') throw e;
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    await wait(Math.max(0, previous + 420 - Date.now()));
    const begin = Date.now();
    try {
      const query = new URLSearchParams(params);
      const response = await fetch(url + '?' + query, {
        signal: AbortSignal.timeout(45000), headers: { 'User-Agent':ua },
      });
      const raw = await response.text();
      if (!response.ok) throw Object.assign(new Error(response.status + ' ' + raw.slice(0,300)), {
        permanent: response.status === 400 || response.status === 414,
      });
      const result = check(JSON.parse(raw));
      await writeFile(file,raw);
      console.log(key, ((Date.now()-begin)/1000).toFixed(1)+'s');
      return result;
    } catch (e) {
      console.error(key, (e.cause?.message || e.message).slice(-300));
      if (e.permanent || attempt === 3) throw e;
      await wait(1000 * 2**attempt);
    } finally { previous = Date.now(); }
  }
}

const horizonsUrl = 'https://ssd.jpl.nasa.gov/api/horizons.api';
function params(id, type) {
  const command = planets.includes(id) ? String(planets.indexOf(id)+1) : 'DES='+des(id)+';CAP;NOFRAG;';
  return {
    COMMAND: "'"+command+"'", EPHEM_TYPE:type, CENTER:"'500@10'",
    OUT_UNITS:"'AU-D'", REF_PLANE:"'ECLIPTIC'", CSV_FORMAT:'YES',
  };
}
function rows(body) {
  if (!['1.2', '1.3'].includes(body.signature?.version)) {
    throw Object.assign(new Error('Unexpected Horizons API version'), {permanent:true});
  }
  if (!body.result?.includes('$$SOE')) {
    throw Object.assign(new Error(body.error || body.result?.slice(0,370) || 'Invalid Horizons result'), {permanent:true});
  }
  return body.result;
}
export const annual = id => request(id+'-el', horizonsUrl, {
  ...params(id,'ELEMENTS'), START_TIME:"'1980-07-01'", STOP_TIME:"'2070-07-02'", STEP_SIZE:"'1y'",
}, rows);
const jd = iso => Date.parse(iso) / 86400000 + 2440587.5;
export const epochs = Array.from({length:91}, (_,i)=>jd((1980+i)+'-07-01'));
export const mids = epochs.slice(1).map((b,i)=>(b+epochs[i])/2);
export const samples = [jd(now), jd(now)-365, jd(now)+365];
export const checks = [...new Set([...epochs,...mids,...samples])].sort((a,b)=>a-b);

// Limit each URL and each quoted list separately. Some Horizons servers
// silently truncate long quoted TLISTs. The caller checks every returned JD.
export function vectors(id, dates) {
  if (!dates.length || dates.length > 110) throw new RangeError('Invalid Horizons time list length');
  const groups = [];
  for (let i=0; i<dates.length; i+=35) {
    groups.push("'"+dates.slice(i,i+35).map(time=>time-2400000.5).join(' ')+"'");
  }
  const key = dates[0]===epochs[0] && dates.length===80 ? '-check' :
    '-vec-' + createHash('sha256').update(JSON.stringify(dates)).digest('hex').slice(0,12);
  return request(id+key, horizonsUrl, {
    ...params(id,'VECTORS'), VEC_TABLE:'2', TLIST_TYPE:'MJD', TLIST:groups.join(' '),
  }, rows);
}
export const contemporary = id => request(id+'-today', horizonsUrl, {
  ...params(id,'ELEMENTS'), TLIST:"'"+jd(now)+"'",
}, rows);
