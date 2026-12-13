import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { BODIES } from '../src/data.js';
import { defaultSurfaceQuality, isHandheld, maxDpr, resolveQuality, planSurface, rgbaBytes } from '../src/texture-policy.js';
import { collectUrls, get, prune, textureStats } from '../src/textures.js';

test('mobile default uses primary pointer or short side and resizes in both orientations', () => {
  for (const [width, height, coarse, expected] of [[820,1200,false,true],[1200,820,false,true],[821,1200,false,false],[1500,900,true,true]]) {
    const mobile = isHandheld({ width, height, coarse });
    assert.equal(mobile, expected);
    assert.equal(defaultSurfaceQuality(mobile), expected ? 'standard' : 'high');
    assert.equal(maxDpr(mobile), expected ? 1.5 : 2);
  }
  assert.equal(resolveQuality('ultra', true, 8192), 'high');
  assert.equal(resolveQuality('ultra', false, 4096), 'high');
  assert.equal(resolveQuality('ultra', false, 8192), 'ultra');
  assert.equal(resolveQuality('high', false, 2048), 'standard');
  assert.equal(resolveQuality('auto', true, 8192, false), 'standard');
  assert.equal(resolveQuality('auto', true, 8192, true), 'high');
});

test('budget allows one near target and orders Earth day before night and clouds', () => {
  const earth = BODIES.find(c => c.id === 'earth');
  const plan = (tier, mobile, already) => planSurface(earth, tier, mobile, already*1024*1024).map(t => t.quality);
  assert.deepEqual(plan('high', true, 31), ['high','high','standard']);
  assert.deepEqual(plan('ultra', false, 111), ['ultra','high','high']);
  assert.deepEqual(plan('high', true, 108), ['standard','standard','standard']);
  assert.equal(rgbaBytes(4096,2048,false), 33554432);
  assert.equal(collectUrls([earth], 'high').length, 3);
  for (const id of ['sun','jupiter','saturn']) {
    const cfg = BODIES.find(c => c.id === id);
    assert.ok(!cfg.tiers.includes('ultra'));
    assert.equal(planSurface(cfg,'ultra',false,0)[0].quality, 'high');
  }
});

test('late texture resolution cannot prune newly protected assets and does not leak when unselected', async t => {
  const done = new Map();
  t.mock.method(THREE.TextureLoader.prototype,'load',(url,ok,_,fail)=>done.set(url,{ok,fail}));
  const url = './assets/hires/4k_moon.jpg';
  const keep = new Set();
  const p = get('moon','high');
  const obsolete = prune(() => keep);
  keep.add(url);
  const map = new THREE.Texture({width:4,height:4});
  const spy = t.mock.method(map,'dispose');
  done.get(url).ok(map);
  await obsolete;
  assert.equal(await p,map);
  assert.equal(textureStats().count,1);
  assert.equal(spy.mock.callCount(),0);
  keep.clear();
  await Promise.all([prune(() => keep), prune(() => keep)]);
  assert.equal(textureStats().count,0);
  assert.equal(spy.mock.callCount(),1);
  const bad = get('moon','high');
  done.get(url).fail();
  await assert.rejects(bad);
  const retry = get('moon','high');
  done.get(url).ok(map);
  assert.equal(await retry,map);
});
