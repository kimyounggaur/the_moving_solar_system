import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createFrameWindow,textureBytes,measureTextures} from '../src/perf-overlay.js';
test('render gaps form a rolling two second sample with a nearest-rank p95',()=>{
  const sample=createFrameWindow();
  assert.equal(sample.read().fps,null);
  for(let i=0;i<=60;i++) sample.add(i*20);
  assert.deepEqual(sample.read(),{fps:50,p95:20,frames:60});
  for(let i=0;i<=30;i++)sample.add(3000+i*50);
  assert.deepEqual(sample.read(),{fps:20,p95:50,frames:30});
  sample.clear(); assert.equal(sample.read().p95,null);
});
test('texture estimate distinguishes shared slots, cube faces, half float and mipmaps',()=>{
  const t={isTexture:true,image:{width:1024,height:512},generateMipmaps:true};
  assert.equal(textureBytes(t),Math.round(1024*512*4*4/3));
  assert.equal(textureBytes({...t,generateMipmaps:false,type:1016}),1024*512*8);
  assert.equal(textureBytes({...t,image:Array(6).fill(t.image)}),1024*512*4*8);
  const scene={traverse(fn){fn({material:{map:t,uniforms:{night:{value:t}}}})}};
  assert.equal(measureTextures([scene,scene]).bytes,textureBytes(t));
  assert.equal(measureTextures([scene]).count,1);
});
