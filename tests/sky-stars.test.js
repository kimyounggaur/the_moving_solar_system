import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {createHash} from 'node:crypto';
import { decodeStars, sceneDirection, makePointGeometry } from '../src/sky-stars.js';
const asset = name => readFileSync(new URL('../public/sky/' + name, import.meta.url));

test('J2000 sky contains 519/1627/5044 real stars sorted by brightness', () => {
  const manifest = JSON.parse(asset('catalog.json'));
  const full = asset('stars.bin');
  assert.equal(full.length, 5044*6);
  assert.equal(createHash('sha256').update(full).digest('hex'), manifest.files['stars.bin'].sha256);
  assert.deepEqual(asset('stars-mobile.bin'), full.subarray(0,1627*6));
  const stars = decodeStars(full);
  assert.equal(stars.length,5044);
  assert.ok(stars.every((s,i)=>i===0||s.mag>=stars[i-1].mag));
  assert.deepEqual(manifest.firstHip,[32349,30438,69673,71683,91262]);
  const geometry = makePointGeometry(stars);
  assert.equal(geometry.attributes.position.count,5044);
  assert.ok(geometry.attributes.radius.getX(4)>geometry.attributes.radius.getX(5));
  assert.deepEqual(manifest.counts,[519,1627,5044]);
  assert.throws(() => decodeStars(full.subarray(0,13)));
  const north=sceneDirection(0,90), polaris=sceneDirection(stars[manifest.polaris].ra,stars[manifest.polaris].dec);
  assert.ok(Math.acos(north.dot(polaris))*180/Math.PI<1);
  assert.ok(sceneDirection(0,0).x>0.99999);
  assert.ok(sceneDirection(90,23.44).z<-.99999);
});
