import {describe,it,expect} from 'vitest';
import * as THREE from 'three';
import {createDeimosGeometry,DEIMOS_MODEL_VERSION} from '../deimos-model.js';
import {DEIMOS_FRAME,DEIMOS_SCENARIO,longestCircularRun,measureDeimosComposition,deimosCompletedPhoto,deimosPhotoOf,type DeimosCaptureOptions} from './deimos-native-capture';
import type {Observation} from './types';
const radius=.018,marsRadius=1;
const mesh=new THREE.Mesh(createDeimosGeometry(radius));
const model={mesh,version:DEIMOS_MODEL_VERSION,ready:true};
const mars=new THREE.Mesh(new THREE.SphereGeometry(marsRadius,96,48));
type Input=Omit<DeimosCaptureOptions,'renderer'|'scene'>&{width:number;height:number};
function fixture(width=1280,height=720,position=new THREE.Vector3(0,0,.1),marsX=1,fov=height>width?90:55):Input{
  const camera=new THREE.PerspectiveCamera(fov,width/height,.0001,1000);
  camera.position.copy(position);camera.lookAt(mesh.position);camera.updateMatrixWorld();
  mars.position.set(marsX,0,-2);mars.updateMatrixWorld();
  return {camera,model,ship:position.clone(),center:mesh.position.clone(),sun:new THREE.Vector3(-10,2,10),mars,marsCenter:mars.position.clone(),marsRadius,radius,time:0,mode:1,targetId:'deimos',clearance:position.length()-radius-.013,relativeSpeed:0,precisionMaxSpeed:.06,width,height};
}
describe('real projected Deimos/Mars limb geometry',()=>{
  it('counts contiguous circular runs, including across the sample origin',()=>{
    expect(longestCircularRun([true,true,false,true,true,true])).toBe(5);
    expect(longestCircularRun([false,false])).toBe(0);
    expect(longestCircularRun([true,true])).toBe(2);
    expect(longestCircularRun([])).toBe(0);
  });
  it('admits a genuine partial-limb shot in desktop, portrait and landscape',()=>{
    for(const [width,height] of [[1280,720],[390,844],[320,568],[844,390]]){
      const result=measureDeimosComposition(fixture(width,height));
      expect(result.evidence,result.reason+' '+JSON.stringify(result.metrics)).not.toBeNull();
      const e=result.evidence!;
      expect(e.marsRun).toBeGreaterThanOrEqual(DEIMOS_FRAME.minRun);
      expect(e.spaceRun).toBeGreaterThanOrEqual(DEIMOS_FRAME.minRun);
      expect(e.marsBackground+e.spaceBackground).toBe(32);
      expect(e.occluded).toBe(0);
    }
  });
  it('requires actual craft translation rather than zoom and detects foreground Mars',()=>{
    const full=measureDeimosComposition(fixture(1280,720,new THREE.Vector3(0,0,.1),.35));
    expect(full.evidence).toBeNull();expect(full.metrics?.marsBackground).toBe(32);
    const zoomed=measureDeimosComposition(fixture(1280,720,new THREE.Vector3(0,0,.1),.35,37));
    expect(zoomed.evidence).toBeNull();expect(zoomed.metrics?.marsBackground).toBe(32);
    const translated=measureDeimosComposition(fixture(1280,720,new THREE.Vector3(-.065,0,.1),.35));
    expect(translated.evidence,translated.reason+' '+JSON.stringify(translated.metrics)).not.toBeNull();
    const occluded=fixture();mars.position.set(0,0,.05);mars.scale.setScalar(.03);mars.updateMatrixWorld();
    expect(measureDeimosComposition({...occluded,marsCenter:mars.position.clone(),marsRadius:.03}).reason).toContain('가림');mars.scale.setScalar(1);
  });
  it('rejects night surfaces, unsafe approach, excess velocity, and external view',()=>{
    const input=fixture();
    expect(measureDeimosComposition({...input,sun:input.sun.clone().negate()}).reason).toContain('햇빛');
    expect(measureDeimosComposition({...input,clearance:0}).evidence).toBeNull();
    expect(measureDeimosComposition({...input,relativeSpeed:.0091}).reason).toContain('감속');
    expect(measureDeimosComposition({...input,mode:2}).evidence).toBeNull();
    const blocker=new THREE.Mesh(new THREE.SphereGeometry(.004),new THREE.MeshBasicMaterial());
    blocker.position.set(.007,0,.05);blocker.updateMatrixWorld();
    expect(measureDeimosComposition({...input,obstacles:[blocker]}).reason).toContain('가림');
    blocker.geometry.dispose();blocker.material.dispose();
  });
  it('only marks a photo complete with the saved limb scenario, valid quality and a non-empty Blob',()=>{
    const e=measureDeimosComposition(fixture()).evidence!;
    const photo={id:'one',bodyId:'deimos',featureId:'mars-limb',instrument:'optical',measurement:{scenario:DEIMOS_SCENARIO,quality:'valid',deimos:e},photo:new Blob(['photo'])} as Observation;
    expect(deimosPhotoOf(photo)).toEqual(e);
    expect(deimosCompletedPhoto([photo])).toBe(photo);
    expect(deimosCompletedPhoto([{...photo,measurement:{...photo.measurement,deimos:undefined}}])).toBeDefined();
    expect(deimosCompletedPhoto([{...photo,photo:undefined}])).toBeUndefined();
    expect(deimosCompletedPhoto([{...photo,measurement:{...photo.measurement,deimos:{...e,occluded:1}}}])).toBeUndefined();
  });
});
