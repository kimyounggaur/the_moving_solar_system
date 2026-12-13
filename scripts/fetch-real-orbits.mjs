// Run from the repository root. This is a manual refresh, never a client fetch.
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import * as http from 'node:http';
import { planetaryDirectionSample } from '../src/real-orbits/accuracy.js';
import { stateAt, validateSky } from '../src/real-orbits/ephemeris.js';
import { annual, contemporary, planets, now, cache, samples } from './real-orbits/requests.mjs';
import { loadCatalog, select } from './real-orbits/catalog.mjs';
import { compact, orbitalElements, verify } from './real-orbits/parse.mjs';

if (process.env.HTTPS_PROXY || process.env.https_proxy) http.setGlobalProxyFromEnv?.();
const output = 'public/real-orbits/sky.json';
const sourceDate = 'src/real-orbits/source-date.ts';
const epochJD = samples[0];
const report = { dataDate:now, checks:[], failed:[] };
let previous;
try {
  previous = validateSky(JSON.parse(await readFile(output,'utf8')));
} catch (e) {
  if (e.code !== 'ENOENT') throw e;
}
const rows = await loadCatalog();
const {featured, recent, excluded, counts, candidates} = select(rows,now);
const sources = ['jpl-sbdb','jpl-horizons'].map(id=>({id,retrieved:now}));
const sky = {version:1, dataDate:now, epochJD, sources, featured, recent, planets:planets.map(id=>({id})), excluded};
const names = items => new Set(items.map(body=>body.n || body.name));
const difference = (before, after) => {
  const oldNames=names(before), newNames=names(after);
  return {
    added:[...newNames].filter(n=>!oldNames.has(n)),
    removed:[...oldNames].filter(n=>!newNames.has(n)),
  };
};
const comparison = previous && {
  recent:difference(previous.recent, recent), excluded:difference(previous.excluded,excluded),
};
console.log({rows:rows.length, counts, recent:recent.length, candidates, excluded, comparison});
if (previous && Math.abs(recent.length-previous.recent.length) > previous.recent.length*.2) {
  throw new Error('Review the change in the number of recent comets before refreshing');
}

// Keep the last good catalog on disk if a required annual table is unavailable.
// Cache successes even when individual objects fail so the next run can resume.
for (const body of [...featured,...sky.planets]) {
  try {
    const values=orbitalElements(body.id,await annual(body.id));
    Object.assign(body,values);
    body.sets=body.sets.map(el=>compact(el,body.mu));
    const result=await verify(body);
    console.log('Validated', body.id, result.count, result.epoch, result.midpoint);
    report.checks.push(result);
  } catch (e) {
    report.failed.push({id:body.id, reason:e.message});
    console.error('Validation failed',body.id,e.message);
  }
}
await writeFile(cache+'/validation.json',JSON.stringify(report,null,2));
if (report.failed.length) throw new Error('Required Horizons checks failed. See '+cache+'/validation.json');

for (const body of recent) {
  if (Math.abs(body.el[0]-epochJD) > 365.25*1.5) {
    try {
      const {sets}=orbitalElements(body.id,await contemporary(body.id));
      if (sets.length!==1 || sets[0][0]!==epochJD) throw new Error('Incorrect Horizons epoch');
      body.el=sets[0];
      body.src='horizons';
    } catch (e) {
      report.failed.push({id:body.id, reason:e.message});
      console.warn('Using original SBDB epoch',body.id,e.message);
    }
  }
  body.el=compact(body.el);
}

const content=JSON.stringify(validateSky(sky))+'\n';
const compressed=gzipSync(content,{level:9}).length;
const largest=key=>report.checks.reduce((row,x)=>x[key]>row[key]?x:row);
Object.assign(report, {
  directions:planetaryDirectionSample(sky.planets,stateAt),
  rows:rows.length, counts, candidates, comparison, featured:featured.length, recent:recent.length,
  refreshed:recent.filter(b=>b.src==='horizons').length, compressed, bytes:Buffer.byteLength(content),
});
await writeFile(cache+'/validation.json',JSON.stringify(report,null,2));
console.log({compressed,refreshed:report.refreshed,largestEpoch:largest('epoch'),largestMidpoint:largest('midpoint')});
if (compressed>150000) throw new Error('Review the size of the updated catalog');
await mkdir('public/real-orbits',{recursive:true});
await writeFile(output+'.tmp',content);
await writeFile(sourceDate+'.tmp',"export const SKY_SOURCE_DATE = '"+now+"';\n");
await rename(output+'.tmp',output);
await rename(sourceDate+'.tmp',sourceDate);
