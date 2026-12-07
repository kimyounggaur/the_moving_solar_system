import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { createPhobosGeometry, createStickneyLandmarks, PHOBOS_MODEL_VERSION } from '../phobos-model.js';
import { compatiblePhobosBasis, measurePhobosComposition, phobosCompletion, PHOBOS_FRAME, PHOBOS_SCENARIO, type PhobosPhotoEvidence, type PhobosCaptureOptions } from './phobos-native-capture';
import type { Observation } from './types';

const radius=.04;
const geometry=createPhobosGeometry(radius);
const mesh=new THREE.Mesh(geometry);
const landmarks=createStickneyLandmarks(radius,geometry);
const model={mesh,landmarks,version:PHOBOS_MODEL_VERSION,ready:true};
const axis=landmarks.center.clone().normalize();
const side=new THREE.Vector3(0,1,0).cross(axis).normalize();
const sun=axis.clone().multiplyScalar(10);
type Input=Omit<PhobosCaptureOptions,'renderer'|'scene'>&{width:number;height:number};
function inputs(width:number,height:number,viewAngle=0,stage:'rim'|'floor'='rim',distance=.075,fov=width<height?110:65) {
  const eye=axis.clone().multiplyScalar(distance*Math.cos(THREE.MathUtils.degToRad(viewAngle)))
    .addScaledVector(side,distance*Math.sin(THREE.MathUtils.degToRad(viewAngle)));
  const camera=new THREE.PerspectiveCamera(fov,width/height,.0001,3000);
  camera.position.copy(eye);
  camera.lookAt(landmarks.center);
  camera.updateMatrixWorld();
  return {camera,model,ship:eye.clone(),center:new THREE.Vector3(),sun,radius,time:0,mode:1,targetId:'phobos',
    clearance:distance-radius-.013,relativeSpeed:0,canObserve:true,anchorId:null,stage,width,height} satisfies Input;
}
function fixture(evidence:PhobosPhotoEvidence,id:string):Observation {
  return {id,createdAt:'2026-12-08T00:00:00Z',bodyId:'phobos',featureId:'stickney-'+evidence.stage,instrument:'optical',photo:new Blob(['example']),
    measurement:{scenario:PHOBOS_SCENARIO,phobos:evidence}} as Observation;
}
describe('actual PDS Stickney surface projection',()=>{
  it('has attainable rim compositions on narrow portrait and landscape',()=>{
    for(const [w,h] of [[1280,720],[320,568],[390,844],[844,390]]){
      const result=measurePhobosComposition(inputs(w,h));
      expect(result.evidence,result.reason).not.toBeNull();
      expect(result.evidence!.visibleRim).toBeGreaterThanOrEqual(14);
      expect(result.evidence!.litRim).toBeGreaterThanOrEqual(8);
    }
  });
  it('accepts a different body-fixed position, not a camera zoom or remote view',()=>{
    const a=measurePhobosComposition(inputs(390,844));
    const first=fixture(a.evidence!,'first');
    const b=inputs(390,844,30,'floor');
    const result=measurePhobosComposition({...b,first});
    expect(result.evidence,result.reason).not.toBeNull();
    expect(result.evidence!.visibleFloor).toBeGreaterThanOrEqual(3);
    expect(result.evidence!.shipAngle).toBeGreaterThanOrEqual(PHOBOS_FRAME.minimumAngle);
    const unchanged=inputs(390,844,0,'floor',.08,100);
    expect(measurePhobosComposition({...unchanged,first}).evidence).toBeNull();
    expect(measurePhobosComposition({...b,first,ship:inputs(390,844).ship}).evidence).toBeNull();
    expect(measurePhobosComposition({...b,first,mode:4}).evidence).toBeNull();
  });
  it('rejects a hidden crater, blocked line of sight, clipped rim, unsafe or unlit scene',()=>{
    const p=inputs(390,844);
    expect(measurePhobosComposition({...p,sun:sun.clone().negate()}).reason).toContain('햇빛');
    expect(measurePhobosComposition({...p,clearance:0}).evidence).toBeNull();
    expect(measurePhobosComposition({...p,relativeSpeed:.2}).evidence).toBeNull();
    expect(measurePhobosComposition({...p,clearance:radius*4}).evidence).toBeNull();
    expect(measurePhobosComposition(inputs(390,844,180)).evidence).toBeNull();
    expect(measurePhobosComposition(inputs(390,844,0,'rim',.061,30)).evidence).toBeNull();
    const blocker=new THREE.Mesh(new THREE.SphereGeometry(.02),new THREE.MeshBasicMaterial());
    blocker.position.copy(p.ship).lerp(landmarks.center,.5);
    blocker.updateMatrixWorld();
    expect(measurePhobosComposition({...p,obstacles:[blocker]}).reason).toContain('화성 뒤편');
    blocker.geometry.dispose();blocker.material.dispose();
  });
  it('completes the base independently and requires a compatible saved first pose for optional comparison',()=>{
    const first=fixture(measurePhobosComposition(inputs(390,844)).evidence!,'first');
    const next=fixture(measurePhobosComposition({...inputs(390,844,30,'floor'),first}).evidence!,'second');
    expect(compatiblePhobosBasis(first,PHOBOS_MODEL_VERSION)).toBe(true);
    expect(compatiblePhobosBasis(first,'different')).toBe(false);
    expect(phobosCompletion([first])).toEqual({first,second:undefined});
    expect(phobosCompletion([next])).toEqual({first:undefined,second:undefined});
    expect(phobosCompletion([first,next])).toEqual({first,second:next});
    expect(phobosCompletion([{...first,photo:undefined}])).toEqual({first:undefined,second:undefined});
  });
});
