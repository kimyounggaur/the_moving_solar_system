import {test} from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {createVersionCheck} from '../src/update-notice.js';

test('one in-flight request, retry after error, no notice for same build or stale response',async()=>{
  const replies = [null, 'broken', {id: 'first', sha: '1234567'}, {id: 'second', sha: '7766554'}];
  let requests=0, messages=0;
  const check=createVersionCheck({current:'first',send:async()=>{
    const result=replies[requests++];
    if (!result) throw new Error('offline');
    return result;
  },notify(){messages++}});
  await Promise.all([check(),check()]);
  assert.equal(requests,1);
  await check(); await check();
  assert.equal(messages,0);
  await check(); await check();
  assert.equal(messages,1);
});
test('only fingerprints are immutable, old high-detail URLs resolve to identical maps',()=>{
  const config=JSON.parse(readFileSync('vercel.json','utf8'));
  const immutable=config.headers.filter(h=>h.headers.some(r=>r.value.includes('immutable')));
  const matches=file=>immutable.some(h=>new RegExp('^'+h.source.replace(/:file\(/,'(')+'$').test(file));
  for (const target of ['app-0XyaMFWh.js','app-A9_mpZ01.css','font-jGy_wZ01.woff2','tiers/earth_day.512.1234567890abcdef.webp'])
    assert.ok(matches('/assets/'+target));
  for(const target of ['/version.json','/index.html','/real-orbits/events.json','/sky/stars.bin','/assets/hires/4k_moon.jpg','/assets/system/tex/earth_day.webp','/assets/tiers/manifest.json','/assets/not-a-hash.js'])
    assert.ok(!matches(target));
  for(const body of ['sun','saturn','jupiter'])
    assert.ok(config.rewrites.some(r=>r.source.endsWith('8k_'+body+'.jpg') && r.destination.endsWith('4k_'+body+'.jpg')));
});
