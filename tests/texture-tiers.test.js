import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { startupKeys, verifyTiers, checkImage } from '../scripts/build-texture-tiers.mjs';
import { baseTier, tierUrl } from '../src/texture-tiers.js';
import manifest from '../src/texture-tiers.json' with {type: 'json'};

test('prepared sizes exactly cover the actual opening maps and fit the opening transfer budget', async () => {
  const sizes = await verifyTiers();
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(startupKeys.length, 18);
  for (const id of startupKeys) {
    for (const size of [256,512]) assert.ok(tierUrl(id, size), id);
  }
  assert.equal(baseTier('earth_clouds'),1024);
  assert.equal(baseTier('moon'),null);
  assert.equal(baseTier('unknown'),null);
  assert.ok(sizes.withPoster<=1_100_000,JSON.stringify(sizes));
  assert.equal(tierUrl('sun',511), tierUrl('sun',256));
  assert.equal(tierUrl('bad',512),null);
});

test('verification names the damaged image and rejects missing alpha data', async () => {
  const row=manifest.images.find(t=>t.id==='saturn_ring');
  const raw=await readFile('public/'+row.url);
  await assert.rejects(checkImage(row, raw.subarray(1)), /saturn_ring.*webp/);
  await assert.rejects(checkImage({...row,alpha:false},raw),/saturn_ring.*webp/);
});
