import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import * as THREE from 'three';
import { cardForSite } from '../src/landing/landing-cards.js';
import { LANDING_CARDS } from '../src/landing/landing-core.js';
import { createLandingScene, createPlanetLandingScene } from '../src/landing/landing-scene.js';
import { makeDockFrame } from '../src/landing/remaster/rig-dock.js';
import { makeSurveyor } from '../src/landing/remaster/rig-gear.js';
import { makeProbeAssembly, makeEntryChute } from '../src/landing/remaster/rig-entry.js';
import { prepareRemaster } from '../src/landing/remaster/runtime.js';

const close=(a,b,eps=1e-5)=>assert.ok(Math.abs(a-b)<=eps,`${a} != ${b}`);
const vector=()=>new THREE.Vector3();
const position=node=>node.getWorldPosition(vector());
const match=(p,q,eps=1e-5)=>close(p.distanceTo(q),0,eps);
const node=(group,name)=>group.getObjectByName(name);
const cards=Object.values(LANDING_CARDS).filter(c=>c.id!=='venus').map(c=>c.id==='mars'?cardForSite(c,'jezero-real'):c);

function localFiles(t) {
  const document=globalThis.document;
  globalThis.document={baseURI:'https://landing.test/'};
  t.after(()=>{ if (document) globalThis.document=document; else delete globalThis.document; });
  t.mock.method(globalThis,'fetch',async url=>{
    const path=new URL(url,'https://landing.test/').pathname;
    return new Response(await readFile(new URL('../public'+path,import.meta.url)));
  });
}
async function load(card,mobile=true) {
  const assets=await prepareRemaster(card,mobile,new AbortController().signal,20000);
  assert.ok(assets,'Missing '+card.id+' assets. Run npm run landing:assets first.');
  assert.deepEqual(assets.missing,[]);
  return assets;
}

test('PDS metre datum and projected rays agree with the full mesh, including poles',()=>{
  for (const id of ['phobos','deimos']) {
    const card=LANDING_CARDS[id];
    for (const latitude of [0,-90,90]) {
      const frame=makeDockFrame({...card,latitude,longitude:latitude?180:0});
      assert.ok(frame.normal.dot(frame.point)>0);
      close(frame.height(0,0),0,1e-4);
      const mesh=new THREE.Mesh(frame.makeGeometry());
      mesh.quaternion.copy(frame.orientation);
      mesh.scale.setScalar(card.radius);
      mesh.updateMatrixWorld(true);
      for (const [x,z] of [[32,-46],[70,221],[-386,484]]) {
        const origin=new THREE.Vector3(x,1000,z).applyQuaternion(frame.basis).add(frame.point);
        const ray=new THREE.Raycaster(origin,frame.normal.clone().negate());
        const hit=ray.intersectObject(mesh)[0];
        close(frame.height(x,z),1000-hit.distance,.004);
      }
      mesh.geometry.dispose(); mesh.material.dispose();
    }
  }
});

test('three supports follow measured heights, including maximum shock travel and lock reversal',async t=>{
  localFiles(t);
  for (const mobile of [true,false]) {
    for (const card of cards.filter(c=>c.mode!=='probe')) {
      const assets=await load(card,mobile);
      const {ground}=assets;
      const vessel=new THREE.Group(), body=new THREE.Group();
      vessel.add(body);
      const rig=makeSurveyor(vessel,body,card,null,assets);
      const dock=card.mode==='dock';
      const view={phase:'touchdown',impactMps:card.rough,parachute:!!card.atmosphere,locked:dock};
      const values=[0,.08,.145,.29,.435,.58];
      const touches=[];
      for (const time of values) {
        rig.update({...view,time,lock01:THREE.MathUtils.clamp((time-.08)/.5,0,1)});
        vessel.updateMatrixWorld(true);
        touches.push(body.position.y);
        for(const [i,leg] of rig.legs.entries()){
          const pad=position(node(leg.shoe,'Contact')), target=ground.contacts[i];
          match(pad,vector().set(target.x,target.y,target.z),time===0?.02:1e-5);
          match(vector().set(0,1,0).applyQuaternion(leg.shoe.getWorldQuaternion(new THREE.Quaternion())),vector().fromArray(target.normal));
          const mount=position(node(rig.hull,leg.root.name+'Mount'));
          match(position(leg.root),mount);
          if (dock && time===.58) {
            close(node(leg.shoe,'JawR').rotation.z,0);
            close(node(leg.shoe,'AnchorSlide').position.y,-.12);
          }
        }
      }
      close(touches[0],touches.at(-1));
      assert.ok(touches[3]<touches[0]);
      if (dock) {
        rig.update({...view,phase:'takeoff',height:0,unlocked01:1,lock01:0,locked:false});
        close(node(vessel,'JawR').rotation.z,THREE.MathUtils.degToRad(35));
        close(node(vessel,'AnchorSlide').position.y,0);
        rig.update({...view,phase:'descent',locked:false,height:.1,lock01:1});
        close(node(vessel,'AnchorSlide').position.y,0);
      }
      if (card.id==='titan') assert.equal(rig.engines,null);
      rig.engines?.dispose();
      assets.dispose();
    }
  }
});

test('probe has one continuous carrier release and a rigged 8-point chute',async t=>{
  localFiles(t);
  for (const id of ['jupiter','saturn','uranus','neptune']) {
    const assets=await load(cards.find(c=>c.id===id));
    const vessel=new THREE.Group(),body=new THREE.Group(); vessel.add(body);
    const rig=makeProbeAssembly(vessel,body,new THREE.Group(),assets);
    const chute=makeEntryChute(vessel,body,assets);
    const attach=node(body,'Attach'),socket=node(vessel,'Socket'),pusher=node(vessel,'Pusher');
    const home=pusher.position.y;
    for (const time of [0,2,2.35,2.5,2.6,3,4,7]) {
      rig.update({phase:'approach',time});
      if (time<=2.35) match(position(attach),position(socket));
      if (time>=2.6) { close(home-pusher.position.y,.12); assert.equal(body.parent,vessel); }
      close(position(body).y,1.7);
      assert.equal(rig.shipMount.visible,time<4);
    }
    for (const f of [.01,.25,.5,.75,1]) {
      const view={phase:'descent',motion:'chute',motionTime:.18+.77*f,canopy01:f,parachute:true};
      rig.update(view); chute.update(view);
      const cords=chute.group.children.find(n=>n.isLineSegments);
      const p=cords.geometry.attributes.position;
      for (let i=0;i<8;i++) {
        match(vector().fromBufferAttribute(p,4*i),position(node(body,'Line0'+(i+1))));
        match(vector().fromBufferAttribute(p,4*i+3),position(node(vessel,'Rim0'+(i+1))));
      }
    }
    assert.equal(node(body,'Shield').visible,false);
    close(node(body,'Antenna').rotation.x,0);
    assert.ok(node(body,'Instrument'));
    assets.dispose();
  }
});

test('mobile orbital handoff, camera clearance and borrowed resource ownership for every shared scene',async t=>{
  localFiles(t);
  const renderer={
    domElement:{width:390,height:844},
    render(scene,camera) {
      this.scene=scene;
      this.camera=camera;
      assert.ok(camera.matrixWorld.elements.every(Number.isFinite));
    },
  };
  for(const card of cards){
    const assets=await load(card);
    const ship=new THREE.Group();
    const scene=(card.id==='moon'?createLandingScene:createPlanetLandingScene)({renderer,card,mobile:true,ship,remaster:assets});
    const h=card.entryHeight??card.startHeight;
    const view={shot:6,dt:0,reduced:false,height:h,power:0};
    const marker=card.mode==='probe'?'Capsule':'Hull';
    for (const time of [5.5,6,6.4,6.75]) {
      scene.render({...view,phase:'approach',time});
      const subject=position(node(renderer.scene,marker)).project(renderer.camera);
      assert.ok(Math.abs(subject.x)<.8 && Math.abs(subject.y)<.86,card.id+' clipped in orbit at '+time);
    }
    const a=scene.render({...view,phase:'approach',time:7});
    const before=position(node(renderer.scene,marker)).project(renderer.camera);
    if (card.mode==='probe') {
      const cloud=node(renderer.scene,'aerosol and cloud layers');
      const motes=cloud.children.find(n=>n.isPoints);
      close(motes.material.size*card.radius,.094);
    }
    const b=scene.render({...view,phase:'descent',time:0});
    const after=position(node(renderer.scene,marker)).project(renderer.camera);
    close(before.x,after.x,.01); close(before.y,after.y,.01);
    close(a.site.x,b.site.x,2); close(a.site.y,b.site.y,2);
    assert.ok(node(renderer.scene,marker),card.id);
    if (card.mode==='dock' || card.mode==='atmosphere') {
      const dock=card.mode==='dock';
      for (let i=0;i<12;i++) scene.render({...view,phase:'descent',shot:dock?5:6,dt:.05,time:.6,
        height:dock?24:1200,motion:dock?null:'chute',motionTime:.6,parachute:!dock,canopy01:dock?0:.57});
      const subject=dock?node(node(renderer.scene,'Starboard'),'Shoe'):node(renderer.scene,'Hull');
      const screen=position(subject).project(renderer.camera);
      assert.ok(screen.y>-.05 && screen.y<.8,card.id+' behind portrait controls');
    }
    for(const shot of [1,2,3,4,5,6]){
      scene.render({...view,shot,height:0,phase:'touchdown',time:.58,parachute:!!card.atmosphere,dt:.04});
      const p=renderer.camera.position;
      if (assets.ground) assert.ok(p.y>=assets.ground.height(p.x,p.z)+.24999);
    }
    if (card.mode!=='probe') {
      await assets.requestCockpit();
      scene.render({...view,shot:1,height:0,phase:'touchdown',time:.58});
      assert.equal(assets.cockpitReady,true);
      assert.ok(node(renderer.camera,'Eye'));
    }
    let disposed=0;
    for (const resource of assets.borrowed) resource.addEventListener('dispose',()=>disposed++);
    scene.dispose(); scene.dispose();
    assert.equal(disposed,0,card.id);
    const count=assets.borrowed.size;
    assets.dispose(); assets.dispose();
    assert.equal(disposed,count,card.id);
  }
});
