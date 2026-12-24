import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { COMET_CONFIG } from '../src/comet-system.js';
import { createEscortScene } from '../src/comet-escort/escort-scene.js';
import { escortSceneLayout, escortApproachFraction, escortPushProgress } from '../src/comet-escort/escort-scene-layout.js';

const near=(actual,want)=>assert.ok(Math.abs(actual-want)<1e-7,`${actual} != ${want}`);

test('both educational scene views use fixed depicted laser distance and gate light on arrival',()=>{
  for(const diameterM of [500,650,800,1000])for(const action of ['front','back'])for(const activity of [0,.5,1]){
    const view={diameterM,action,running:true,duration:8,phase:'run'};
    const start=escortSceneLayout({...view,progress:0},activity);
    const moving=escortSceneLayout({...view,progress:.125},activity);
    const arrived=escortSceneLayout({...view,progress:.25},activity);
    const end=escortSceneLayout({...view,progress:1},activity);
    assert.equal(start.approaching,true);assert.equal(start.laserReady,false);
    near(start.distance,start.dust+1);
    assert.ok(moving.distance>start.distance&&moving.distance<arrived.distance);
    assert.equal(moving.laserReady,false);assert.equal(arrived.laserReady,true);
    near(arrived.distanceKm,10);near(end.distanceKm,10);near(arrived.distance,20000/diameterM);
    assert.ok(arrived.distance>arrived.dust);
    assert.ok(!escortSceneLayout({...view,running:false,progress:1},activity).laserReady);
    assert.equal(escortSceneLayout({...view,progress:0,reduced:true},activity).laserReady,true);
  }
  const sample={diameterM:500,action:'back',running:true,duration:8};
  near(escortApproachFraction({...sample,progress:.125}),.5);
  near(escortPushProgress({...sample,progress:.125}),0);
  near(escortPushProgress({...sample,progress:.625}),.5);
  near(escortPushProgress({...sample,progress:1}),1);
  near(escortPushProgress({...sample,progress:.5,reduced:true}),.5);
  near(escortSceneLayout({action:'weigh',diameterM:1000},1).distanceKm,1.5);
  near(escortSceneLayout({action:'watch',diameterM:1000},1).distanceKm,6.5);
});

test('3D scene fits ships at small and large viewports and illuminates them only at the stationary distance',()=>{
  const viewport={clientWidth:320,clientHeight:96};
  let world,camera;
  const renderer={domElement:{parentElement:viewport},getContext:()=>({isContextLost:()=>false}),setSize(){},getPixelRatio:()=>1,
    render(scene,view){world=scene;camera=view;scene.updateMatrixWorld(true);}};
  const scene=createEscortScene({renderer,mobile:true,reduced:false});
  try {
    for(const [w,h] of [[320,96],[360,140],[420,300],[900,600]]){
      viewport.clientWidth=w;viewport.clientHeight=h;
      for(const diameterM of [500,1000])for(const action of ['front','back'])for(const time of [0,87,90,180])for(const progress of [0,.12,.25,.9]){
        const result=scene.render({time,diameterM,action,progress,phase:'run',running:true,duration:8,ships:2});
        const find=name=>world.getObjectByName(name);
        const nucleus=find('comet-nucleus');
        const ship=find('escort-primary-ship'),second=find('escort-second-ship');
        const beam=find('escort-primary-beam'),beam2=find('escort-secondary-beam');
        assert.equal(beam.visible,progress>=.25);assert.equal(beam2.visible,beam.visible);
        near(ship.position.distanceTo(nucleus.position)/COMET_CONFIG.radius,result.distance);
        near(second.position.distanceTo(nucleus.position)/COMET_CONFIG.radius,result.distance);
        for(const obj of [ship,second,nucleus]){
          const p=obj.position.clone().project(camera);
          assert.ok(Math.abs(p.x)<.9&&Math.abs(p.y)<.9,`Clipped ${obj.name} in ${w} x ${h}`);
        }
        if(beam.visible){
          const depth=-beam.position.clone().applyMatrix4(camera.matrixWorldInverse).z;
          const projectedWidth=2*.0014*beam.scale.x*h*camera.projectionMatrix.elements[5]/(2*depth);
          assert.ok(projectedWidth>=1.99,'Beam is visible at two CSS pixels or larger');
          near(result.distanceKm,10);
        }
      }
    }
    scene.render({diameterM:500,action:'back',progress:1,phase:'run',running:true,ships:1});
    assert.equal(world.getObjectByName('escort-secondary-beam').visible,false);
  }finally{scene.dispose();}
});
