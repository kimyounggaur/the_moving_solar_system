import { describe, expect, it } from 'vitest';
import {
  DEIMOS_LIGHTING_SCENE as scene, DEIMOS_LIGHTING_REFERENCE as target, DEIMOS_LIGHTING_PRODUCTS,
  namedLightingChoice, imageLightingChoice, matchLightingTerrain, deimosLightingMeasurement, latestDeimosFlightPhoto,
  type DeimosLightingMeasurement,
} from './deimosLighting';
import { DEIMOS_MODEL_VERSION } from '../deimos-model.js';
import { DEFAULT_SETTINGS, SOURCES } from './catalog';
import { discardSessionObservation, saveObservation } from './journal';
import type { Observation } from './types';

const right=namedLightingChoice(target.id)!;
const successful:DeimosLightingMeasurement={
  kind:'same-terrain-lighting',modelVersion:scene.version,nativeShapeVersion:scene.nativeShapeVersion,
  terrainId:target.id,bodyFixedKm:target.bodyFixedKm,checkedLights:['A','B'],selectionA:right,selectionB:right,
  matched:true,attemptsB:2,reason:'outline',actualComparisonOpened:true,productIds:DEIMOS_LIGHTING_PRODUCTS,
};
function photo(id:string,createdAt:string,changes:Partial<Observation>={}):Observation {
  return {
    id,createdAt,bodyId:'deimos',featureId:'mars-limb',instrument:'optical',settings:DEFAULT_SETTINGS,
    world:{bodyId:'deimos',featureId:'mars-limb',ship:[0,0,0],camera:[0,0,0],center:[0,0,0],sun:[1,0,0],
      surfaceDistance:1,radius:1,time:0,aimed:true,visible:true,mode:1,region:'mars-limb',available:true,viewKind:'flight'},
    measurement:{title:'화성 가장자리와 데이모스',kind:'education_model',summary:'직접 비행',unit:'',labels:[],values:[],sourceIds:[],details:[],scenario:'deimos-mars-limb-v1',quality:'valid'},
    evidenceIds:[],photo:new Blob(['old original photo'],{type:'image/png'}),...changes,
  };
}
describe('D07 fixed camera lighting',()=>{
  it('references the authoritative native shape, normalized mirrored light vectors and exact projected landmark',()=>{
    expect(scene.nativeShapeVersion).toBe(DEIMOS_MODEL_VERSION);
    expect(scene.shapeProduct).toBe('SHAPE-M2DEIMOS-200202');
    expect(Math.hypot(...scene.lights.A)).toBeCloseTo(1,12);
    expect(Math.hypot(...scene.lights.B)).toBeCloseTo(1,12);
    expect(scene.lights.A[0]).toBe(-scene.lights.B[0]);
    expect(scene.lights.A.slice(1)).toEqual(scene.lights.B.slice(1));
    for(const p of scene.candidates) {
      const dot=(v:number[])=>v.reduce((a,n,i)=>a+n*p.bodyFixedKm[i],0);
      expect(p.screenUV[0]).toBeCloseTo(.5+dot(scene.camera.right)/scene.camera.widthKm,12);
      expect(p.screenUV[1]).toBeCloseTo(.5-dot(scene.camera.up)/scene.camera.widthKm,12);
    }
    expect(scene.assets['light-a.webp']).toMatch(/^[0-9a-f]{64}$/);
    expect(scene.assets['light-b.webp']).toMatch(/^[0-9a-f]{64}$/);
    expect(scene.assets['light-a.webp']).not.toBe(scene.assets['light-b.webp']);
  });
  it('matches region within a bounded touch tolerance independent of illumination and rejects other points',()=>{
    expect(matchLightingTerrain(right.point)?.id).toBe(target.id);
    const justOutside:[number,number]=[target.screenUV[0]+target.radiusUV+.018,target.screenUV[1]];
    expect(matchLightingTerrain(justOutside)).toBeNull();
    expect(imageLightingChoice(justOutside,320)?.terrainId).toBe(target.id);
    expect(imageLightingChoice([.99,.99],320)).toBeNull();
    expect(matchLightingTerrain([NaN,0])).toBeNull();
    expect(namedLightingChoice('missing')).toBeNull();
  });
  it('saves only completed comparison evidence with actual product IDs and never a photo',()=>{
    const measurement=deimosLightingMeasurement(successful);
    expect(measurement?.kind).toBe('education_model');
    expect(measurement?.deimosLighting?.matched).toBe(true);
    expect(measurement?.sourceIds.every(id=>Boolean(SOURCES[id]))).toBe(true);
    expect(measurement?.deimos).toBeUndefined();
    expect(deimosLightingMeasurement({...successful,attemptsB:0})).toBeNull();
    expect(deimosLightingMeasurement({...successful,selectionB:namedLightingChoice('southwest-basin')!})).toBeNull();
    expect(deimosLightingMeasurement({...successful,productIds:['wrong']})).toBeNull();
  });
  it('uses a selected older valid original, excludes unrelated/incomplete and session-only records',async()=>{
    const older=photo('old','2026-12-01'),latest=photo('new','2026-12-02');
    const unrelated=photo('unrelated','2026-12-03',{bodyId:'phobos'});
    const invalid=photo('invalid','2026-12-04',{measurement:{...latest.measurement,quality:'missing'}});
    const temporary=photo('temp','2026-12-05');
    try{
      // No IndexedDB in the Node test environment, so this is a session-only save.
      expect((await saveObservation(temporary)).persistent).toBe(false);
      const items=[temporary,invalid,unrelated,latest,older];
      expect(latestDeimosFlightPhoto(items)?.id).toBe('new');
      expect(latestDeimosFlightPhoto(items,'old')?.id).toBe('old');
      expect(latestDeimosFlightPhoto([temporary,invalid,unrelated])).toBeNull();
    }finally{discardSessionObservation(temporary.id);}
  });
});
