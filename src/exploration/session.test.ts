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
  it('자기장 수업의 정착한 같은 위치만 한 스캔에 포함한다', () => {
    const a: WorldSample = {...sample,bodyId:'earth',featureId:'mag_equator',region:'day',
      earthLesson:{experiment:'inclination',trace:true,pressure:'normal',comparisonId:'lesson-1',noseRE:7,transitioning:false}};
    expect(sameAcquisition('magnetometer',a,{...a,center:[2,1,0],ship:[2,1,2],camera:[3,4,5]})).toBe(true);
    expect(sameAcquisition('magnetometer',a,{...a,ship:[0,.011,2]})).toBe(false);
    expect(sameAcquisition('magnetometer',a,{...a,featureId:'mag_north'})).toBe(false);
    for (const change of [{moving:true},{transitioning:true},{pressure:'high' as const},{trace:false},{comparisonId:'other'}]) {
      expect(sameAcquisition('magnetometer',a,{...a,earthLesson:{...a.earthLesson!,...change}})).toBe(false);
    }
  });
});
