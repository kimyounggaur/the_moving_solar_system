import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { Group, PerspectiveCamera, Texture, Vector3 } from 'three';
import { BODIES, K, MOONS_MINOR } from '../src/data.js';
import { createAxisFrame } from '../src/axis-frame.js';
import { createFlightBodies, minorMoonConfig, orbitAngularSpeed } from '../src/flight-bodies.js';
import { createDeimosGeometry, createDeimosModel, deimosShapeDirection, DEIMOS_MAX_RADIUS_KM } from '../src/deimos-model.js';
import { applyMinorMoonMotion } from '../src/minor-moon-motion.js';
import { phobosOccludedByMars } from '../src/phobos-model.js';
import { measureApproach } from '../src/flight.js';

const source = JSON.parse(readFileSync(new URL('../src/deimos-shape-grid.json', import.meta.url), 'utf8'));
const r = DEIMOS_MAX_RADIUS_KM;
const moonCfg = minorMoonConfig(MOONS_MINOR.find(body => body.id === 'deimos'));
const rad = degrees => degrees * Math.PI / 180;
function unit(lat, west) {
  return new Vector3(-Math.cos(rad(lat)) * Math.cos(rad(west)), Math.sin(rad(lat)), -Math.cos(rad(lat)) * Math.sin(rad(west)));
}

test('M2 data retain all native grid samples, true asymmetric silhouette and same safety sphere at every LOD', () => {
  assert.equal(r, 8.7068);
  assert.equal(source.radiusUnits.length, 37 * 72);
  assert.equal(source.product, 'SHAPE-M2DEIMOS-200202');
  assert.equal(source.mosaicProduct, 'SHAPE-M2DEIMOSM-200202');
  for (let row=0; row<37; row++) for (let col=0; col<72; col++) {
    const expected = source.radiusUnits[row*72+col] * source.unitKm;
    assert.ok(Math.abs(deimosShapeDirection(unit(row*5-90, col*5)).length()-expected) < 1e-8);
  }
  const high = createDeimosGeometry(r), low = createDeimosGeometry(r,36,18);
  const dim=high.boundingBox.getSize(new Vector3());
  assert.ok(dim.x > dim.z && dim.z > dim.y);
  assert.ok(dim.x > 15 && dim.x <17 && dim.z > 12 && dim.z <14 && dim.y > 10 && dim.y <12);
  for (const geo of [high, low]) {
    const pos = geo.getAttribute('position');
    assert.equal(geo.boundingSphere.radius, r);
    assert.equal(geo.boundingSphere.center.length(), 0);
    for (let i=0;i<pos.count;i++) {
      const v = new Vector3().fromBufferAttribute(pos,i);
      assert.ok(v.length() <= r + .000002);
    }
    geo.dispose();
  }
  assert.ok(deimosShapeDirection(unit(20,179.99999)).distanceTo(deimosShapeDirection(unit(20,-180.00001))) < .000001);
  assert.ok(readFileSync(new URL('../public/assets/deimos/deimos-detail.webp',import.meta.url)).length > 10000);
});

test('native M2 geometry retained on load failure; lazy texture, single retry and hysteretic LOD', async () => {
  let attempts=0;
  const model=createDeimosModel(moonCfg.R*K,{load:async()=>{
    if (++attempts===1) throw new Error('network');
    return new Texture();
  }});
  const camera=new PerspectiveCamera(60,1,.0001,20);
  const tick=()=>new Promise(resolve=>setTimeout(resolve,0));
  camera.position.set(0,0,5);
  model.update(camera,600);
  assert.equal(model.lod,'low');
  assert.equal(attempts,0);
  camera.position.set(0,0,.4);
  model.update(camera,600);
  await tick();
  assert.equal(model.lod,'high');
  assert.equal(model.state,'failed');
  assert.equal(model.ready,false);
  assert.equal(model.mesh.material.map,null);
  const high=model.mesh.geometry;
  model.retry();
  model.retry();
  await tick();
  assert.equal(attempts,2);
  assert.equal(model.ready,true);
  assert.equal(model.mesh.geometry,high);
  camera.position.set(0,0,.9);
  model.update(camera,600);
  assert.equal(model.lod,'high');
  camera.position.set(0,0,3);
  model.update(camera,600);
  assert.equal(model.lod,'low');
  assert.equal(model.ready,false);
  camera.position.set(0,0,.4);
  model.update(camera,600);
  assert.equal(model.mesh.geometry,high);
  assert.equal(model.ready,true);
  model.dispose();
});

test('both independently phased Mars moons share inertial equatorial sampling, tidal lock and physical orbit ratio', () => {
  const scene = new Group(), orbit = new Group(), holder = new Group(), mars = new Group();
  scene.add(orbit); orbit.add(holder); holder.add(mars);
  const marsCfg=BODIES.find(c=>c.id==='mars');
  holder.position.x = marsCfg.orbitD*K;
  const axis = createAxisFrame({holder,body:mars,tiltDeg:25});
  const nodes={sun:{cfg:BODIES[0],body:new Group()},mars:{cfg:marsCfg,body:mars,equator:axis.frame}};
  const moons = ['phobos','deimos'].map(id=>{
    const cfg=minorMoonConfig(MOONS_MINOR.find(c=>c.id===id)),drv=new Group(),mo=new Group();
    axis.frame.add(drv);drv.add(mo);mo.position.x=cfg.D*K;
    nodes[id]={cfg,body:mo};
    return {cfg,drv,mo,initialPhase:cfg.orbitPhase};
  });
  const reg=createFlightBodies(nodes);
  function setTime(t) {
    orbit.rotation.y=t*orbitAngularSpeed(marsCfg);
    mars.rotation.y=t*4;
    axis.updateTransform();
    moons.forEach(moon=>applyMinorMoonMotion(moon,t));
    scene.updateMatrixWorld(true);
  }
  const period=2*Math.PI/orbitAngularSpeed(moonCfg);
  const eps=1e-5;
  for(const t of [0, period/4, period/2, 3*period/4]) for(const rate of [0,1,4]){
    setTime(t-eps*rate);
    const a=reg.sample(rate).find(x=>x.id==='deimos').center.clone();
    setTime(t+eps*rate);
    const b=reg.sample(rate).find(x=>x.id==='deimos').center.clone();
    setTime(t); reg.sample(rate);
    const entry=reg.byId.get('deimos'), host=reg.byId.get('mars'), phobos=reg.byId.get('phobos');
    const offset=entry.center.clone().sub(host.center);
    assert.ok(Math.abs(offset.dot(axis.axisWorld()))<1e-9);
    assert.ok(Math.abs(offset.length()-moonCfg.D*K)<1e-9);
    assert.ok(new Vector3().subVectors(b,a).divideScalar(2*eps).distanceTo(entry.velocity)<1e-7);
    assert.ok(nodes.deimos.body.localToWorld(new Vector3(-1,0,0)).sub(entry.center).normalize().dot(offset.clone().negate().normalize())>.99999);
    assert.ok(Math.abs(offset.length()/phobos.center.distanceTo(host.center)-23459/9378)<1e-9);
    assert.ok(Math.abs(orbitAngularSpeed(phobos.cfg)/orbitAngularSpeed(entry.cfg)-1.26244/.31891)<1e-9);
  }
});

test('Mars limb approach fixture is exterior, collision safe and distinguishes lateral speed/occlusion',()=>{
  const marsRadius=.6*K, distance=moonCfg.D*K;
  const mars=new Vector3(), center=new Vector3(distance,0,0), radius=moonCfg.R*K;
  const alpha=Math.asin(marsRadius/distance);
  const outside=new Vector3(Math.cos(alpha),Math.sin(alpha),0);
  const ship=center.clone().addScaledVector(outside,.085);
  const ray=center.clone().sub(ship).normalize();
  const closest=ship.clone().addScaledVector(ray,-ship.dot(ray));
  assert.ok(Math.abs(closest.length()-marsRadius)<1e-10);
  assert.ok(ship.clone().sub(center).dot(center)>0);
  const target={center,radius,speed:new Vector3(0,0,.2)};
  assert.ok(measureApproach(ship,target.speed,target,.3).clearance>0);
  const fast=target.speed.clone().add(new Vector3(0,0,.2));
  assert.ok(measureApproach(center.clone().addScaledVector(outside,radius+.026),fast,target,.3).warning==='lateral');
  assert.ok(phobosOccludedByMars(new Vector3(-1,0,0),center,mars,marsRadius));
  assert.ok(!phobosOccludedByMars(ship,center,mars,marsRadius));
});
