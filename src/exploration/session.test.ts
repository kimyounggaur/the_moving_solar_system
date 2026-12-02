import { describe, expect, it } from 'vitest';
import { sameAcquisition } from './session';
import type { WorldSample } from './types';

const sample: WorldSample = {bodyId:'moon',featureId:'crater',ship:[0,0,2],camera:[0,0,2],center:[0,0,0],sun:[-4,0,0],surfaceDistance:1,radius:1,time:0,aimed:true,visible:true,mode:1,region:'surface',available:true};

describe('관측 실행 수명주기', () => {
  it('촬영 표본은 동일 천체·시점·가시 조준점에서만 유효하다', () => {
    expect(sameAcquisition('optical',sample,{...sample,time:1})).toBe(true);
    for(const patch of [{bodyId:'earth'},{featureId:'rim_a'},{aimed:false},{visible:false},{available:false},{mode:2 as const}]) {
      expect(sameAcquisition('optical',sample,{...sample,...patch})).toBe(false);
    }
  });
  it('입자 표본은 카메라 방향과 무관하고 다른 영역을 섞지 않는다', () => {
    const inner={...sample,bodyId:'earth',region:'inside',aimed:false};
    expect(sameAcquisition('particle',inner,{...inner,camera:[0,3,2]})).toBe(true);
    expect(sameAcquisition('particle',inner,{...inner,region:'outside'})).toBe(false);
  });
  it('중력은 고정된 실험 대상과 조건을 사용한다', () => {
    expect(sameAcquisition('gravity',sample,{...sample,available:false,aimed:false})).toBe(true);
    expect(sameAcquisition('gravity',sample,{...sample,bodyId:'mars'})).toBe(false);
  });
});
