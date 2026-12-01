import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { inflateSync } from 'node:zlib';
import * as THREE from 'three';
import { createWindMarkerBatch, createWindMaskAtlas } from '../src/solar-wind-materials.js';

function textureFixture() {
  const texture = new THREE.Texture();
  let releases = 0;
  texture.addEventListener('dispose', () => releases++);
  let callbacks;
  const urls = [];
  const loader = { load(url, success, progress, failure) {
    callbacks = { success, failure };
    urls.push(url);
    return texture;
  } };
  return { texture, loader, urls, get callbacks() { return callbacks; }, get releases() { return releases; } };
}

test('one instanced marker draw carries independent world endpoints and CSS sizing', () => {
  const atlas = createWindMaskAtlas();
  const markers = createWindMarkerBatch('scan', 686, { atlas });
  const { geometry, material } = markers;
  assert.equal(markers.frustumCulled, false);
  assert.equal(geometry.instanceCount, 0);
  assert.equal(geometry.attributes.position.count, 4);
  assert.equal(geometry.index.count, 6);
  for (const name of ['windHead', 'windTail', 'windSize', 'windAlpha', 'windShape', 'windTrail', 'windPalette', 'windLimit']) {
    assert.equal(geometry.attributes[name].count, 686);
    assert.equal(geometry.attributes[name].isInstancedBufferAttribute, true);
    assert.equal(geometry.attributes[name].usage, THREE.DynamicDrawUsage);
  }
  // Legacy callers populate only the original attributes; zero defaults preserve
  // the cool palette and the shared maximum trail length for those callers.
  assert.ok(geometry.attributes.windPalette.array.every(value => value === 0));
  assert.ok(geometry.attributes.windLimit.array.every(value => value === 0));
  assert.ok(material.uniforms.windGoldColor.value.r > material.uniforms.windGoldColor.value.g);
  assert.ok(material.uniforms.windGoldColor.value.g > material.uniforms.windGoldColor.value.b);
  assert.ok(material.uniforms.windColor.value.b > material.uniforms.windColor.value.r);
  assert.equal(material.uniforms.windAtlas, atlas.uniforms.windAtlas);
  assert.equal(material.uniforms.windAtlasReady, atlas.uniforms.windAtlasReady);
  assert.equal(material.depthTest, true);
  assert.equal(material.depthWrite, false);
  assert.equal(material.transparent, true);
  assert.equal(material.blending, THREE.NormalBlending);
  assert.equal(material.side, THREE.DoubleSide);
  assert.throws(() => createWindMarkerBatch('invalid', 0), RangeError);
  geometry.dispose(); material.dispose(); atlas.dispose();
});

test('atlas stays lazy and concurrent loads share one request and one mask owner', async () => {
  const fixture = textureFixture();
  let invalidations = 0;
  const atlas = createWindMaskAtlas({ loader:fixture.loader, url:'test-mask.png', onChange:() => invalidations++ });
  assert.equal(atlas.getState().status, 'idle');
  assert.equal(atlas.getState().requests, 0);
  assert.equal(atlas.uniforms.windAtlasReady.value, 0);
  const first = atlas.load(), second = atlas.load();
  assert.equal(first, second);
  assert.deepEqual(fixture.urls, ['test-mask.png']);
  fixture.callbacks.success(fixture.texture);
  assert.equal(await first, true);
  assert.equal(atlas.uniforms.windAtlas.value, fixture.texture);
  assert.equal(atlas.uniforms.windAtlasReady.value, 1);
  assert.equal(fixture.texture.colorSpace, THREE.NoColorSpace);
  assert.equal(fixture.texture.flipY, false);
  assert.equal(fixture.texture.generateMipmaps, false);
  assert.equal(fixture.texture.minFilter, THREE.LinearFilter);
  assert.equal(invalidations, 1);
  atlas.dispose(); atlas.dispose();
  assert.equal(fixture.releases, 1);
});

test('failed masks preserve fallback and late callbacks cannot revive disposed scan resources', async () => {
  for (const ending of ['failure', 'dispose']) {
    const fixture = textureFixture();
    let invalidations = 0;
    const atlas = createWindMaskAtlas({ loader:fixture.loader, onChange:() => invalidations++ });
    const fallback = atlas.uniforms.windAtlas.value;
    const request = atlas.load();
    if (ending === 'failure') fixture.callbacks.failure(new Error('404'));
    else atlas.dispose();
    assert.equal(await request, false);
    assert.equal(atlas.uniforms.windAtlasReady.value, 0);
    assert.equal(atlas.uniforms.windAtlas.value, fallback);
    fixture.callbacks.success(fixture.texture);
    assert.equal(atlas.uniforms.windAtlasReady.value, 0);
    assert.equal(fixture.releases, 1);
    assert.equal(invalidations, ending === 'failure' ? 1 : 0);
    atlas.dispose();
    assert.equal(fixture.releases, 1);
  }
});

test('RGBA atlas has transparent padded tiles with core, trail and edge alpha masks', async () => {
  const png = await readFile(new URL('../public/assets/solar-wind/wind-masks-v2.png', import.meta.url));
  assert.ok(png.byteLength < 48 * 1024);
  assert.equal(png.subarray(1, 4).toString(), 'PNG');
  const compressed = [];
  let width, height;
  for (let offset = 8; offset < png.length;) {
    const size = png.readUInt32BE(offset), kind = png.toString('ascii', offset+4, offset+8);
    const data = png.subarray(offset+8, offset+8+size);
    if (kind === 'IHDR') {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      assert.equal(data[8], 8); assert.equal(data[9], 6);
    }
    if (kind === 'IDAT') compressed.push(data);
    offset += size + 12;
  }
  assert.equal(width, 256); assert.equal(height, 256);
  const bytes = inflateSync(Buffer.concat(compressed)), stride = width * 4 + 1;
  const alpha = (x,y) => bytes[y * stride + 1 + x * 4 + 3];
  assert.ok(alpha(64,64) > 240);
  assert.ok(alpha(230,64) > alpha(144,64));
  assert.ok(alpha(64,192) > 200);
  for (let y=0;y<height;y++) {
    assert.equal(bytes[y*stride], 0);
    for (let x=0;x<width;x++) {
      const localX=x%128, localY=y%128;
      if(localX<8 || localX>=120 || localY<8 || localY>=120 || (x>=128 && y>=128)) {
        assert.equal(alpha(x,y),0, `transparent at ${x},${y}`);
      }
    }
  }
});
