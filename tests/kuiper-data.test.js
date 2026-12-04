import test from 'node:test';
import assert from 'node:assert/strict';
import { distribution,auToU,plutoLine,direction } from '../src/kuiper-data.js';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
test('seeded map, scale anchors, bilateral thickness and Pluto closure',()=>{
  assert.equal(auToU(30.1),19);assert.equal(auToU(39),24);
  const points=distribution();assert.deepEqual(points,distribution());assert.equal(points.length,1200);
  for(const p of points)assert.ok(Math.hypot(...p)>=auToU(30)-1e-6&&Math.hypot(...p)<=auToU(50)+1e-6);
  assert.ok(points.filter(p=>p[1]>0).length>=420);assert.ok(points.filter(p=>p[1]<0).length>=420);
  const orbit=plutoLine();assert.ok(Math.hypot(...orbit[0].map((x,i)=>x-orbit[256][i]))<.001);
});
test('actual shutter direction, not preset',()=>{assert.equal(direction(.99,.02),'end');assert.equal(direction(.05,.5),'side');assert.equal(direction(.5,.3),null);assert.equal(direction(NaN,.5),null);assert.equal(direction(1,.5),null);});
test('asset checksums and original two-view fallback',()=>{const base=new URL('../public/exploration/kuiper/',import.meta.url);const read=p=>readFileSync(new URL(p,base));const manifest=JSON.parse(read('asset-manifest.json'));for(const [p,m] of Object.entries({...manifest.models,...manifest.previews,...manifest.textures})){const b=read(p);assert.equal(b.length,m.bytes,p);assert.equal(createHash('sha256').update(b).digest('hex'),m.sha256,p);}const a=JSON.parse(read('metadata/arrokoth.json'));assert.deepEqual(a.models.high.markerTranslations,a.models.low.markerTranslations);const e=a.staticObservations.arrokoth_end,s=a.staticObservations.arrokoth_side;assert.notEqual(e.sha256,s.sha256);assert.equal(direction(e.q,e.projectedCenterGapOverSilhouetteWidth),'end');assert.equal(direction(s.q,s.projectedCenterGapOverSilhouetteWidth),'side');});
