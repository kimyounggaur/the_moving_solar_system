import test from 'node:test';
import assert from 'node:assert/strict';
import {displaySettings, DISPLAY_KEY} from '../src/display-settings.js';

function storage(initial) {
  const values = new Map([[DISPLAY_KEY,initial],['journal','safe']]);
  return {getItem:k=>values.get(k), setItem:(k,v)=>values.set(k,v)};
}
test('display settings keep valid fields and only reset the display key',()=>{
  const db=storage('{"version":1,"orbitT":false,"quality":"xx","volume":101,"labelT":"no"}');
  const x=displaySettings(()=>db);
  assert.equal(x.value.orbitT,false);
  assert.equal(x.value.labelT,true);
  assert.equal(x.value.quality,'auto');
  assert.equal(x.value.volume,30);
  x.save({constellations:true,quality:'ultra',warpStyle:'simple'});
  assert.deepEqual(displaySettings(()=>db).value,x.value);
  x.reset();
  assert.equal(db.getItem('journal'),'safe');
  assert.equal(displaySettings(()=>db).value.constellations,false);
});
test('private mode and malformed data permit changes in memory',()=>{
  for(const access of [()=>{throw Error('blocked')},()=>storage('???')]){
    const x=displaySettings(access);
    x.save({volume:52});
    assert.equal(x.value.volume,52);
  }
});
test('future data is never overwritten',()=>{
  const db=storage('{"version":3,"new":true}');
  const x=displaySettings(()=>db);
  x.save({volume:10});
  assert.equal(db.getItem(DISPLAY_KEY),'{"version":3,"new":true}');
});
