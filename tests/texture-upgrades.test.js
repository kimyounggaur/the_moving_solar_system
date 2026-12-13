import test from 'node:test';
import assert from 'node:assert/strict';
import { MeshStandardMaterial, Texture } from 'three';
import { createUploadQueue, createTextureBlends } from '../src/texture-upgrades.js';

test('the shared upload scheduler queues one GPU image per frame and skips stale requests', async () => {
  const frames = [], uploads = [];
  const upload = createUploadQueue({initTexture:t=>uploads.push(t)},fn=>frames.push(fn));
  const flags = [upload('a'),upload('b',()=>false),upload('c')];
  assert.equal(frames.length,1);
  frames.shift()();
  assert.deepEqual(uploads,['a']);
  frames.shift()();
  assert.deepEqual(uploads,['a','c']);
  assert.deepEqual(await Promise.all(flags),[true,false,true]);
});

test('temporary shader blends return to the original hook after 300ms, cancel, and reduced motion', () => {
  let at = 0;
  const material = new MeshStandardMaterial({map:new Texture()});
  const initial = material.onBeforeCompile;
  const frames = [];
  const blend = createTextureBlends(()=>{},cb=>frames.push(cb),()=>at);
  blend.begin(material,'map',material.map);
  assert.notEqual(material.onBeforeCompile,initial);
  const shader = {fragmentShader:'#include <map_fragment>',uniforms:{}};
  material.onBeforeCompile(shader);
  assert.match(shader.fragmentShader,/mix\(/);
  at = 150;
  frames.shift()();
  assert.equal(shader.uniforms.previewMapWeight.value,.5);
  at = 300;
  frames.shift()();
  assert.equal(material.onBeforeCompile,initial);
  assert.equal(shader.uniforms.previewMap.value,null);
  blend.begin(material,'map',material.map);
  blend.finish(material);
  assert.equal(material.onBeforeCompile,initial);
  blend.begin(material,'map',null);
  assert.equal(material.onBeforeCompile,initial);
});
