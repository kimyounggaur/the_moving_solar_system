import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import test from 'node:test';
import scene from '../src/exploration/deimos-lighting-scene.json' with {type:'json'};
test('D07 frozen same-camera render assets match the renderer manifest',()=>{
  for(const [file,sha] of Object.entries(scene.assets)){
    const bytes=readFileSync(new URL('../public/exploration/deimos-lighting/'+file,import.meta.url));
    assert.equal(createHash('sha256').update(bytes).digest('hex'),sha);
  }
  assert.notEqual(scene.assets['light-a.webp'],scene.assets['light-b.webp']);
});
