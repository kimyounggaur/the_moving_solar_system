import assert from 'node:assert/strict';
import test from 'node:test';
import { Group, PerspectiveCamera, Vector3, Texture, Mesh, Raycaster } from 'three';
import { createPhobosGeometry, createPhobosModel, createStickneyLandmarks, phobosShapeDirection,
  phobosOccludedByMars, PHOBOS_MAX_RADIUS_KM } from '../src/phobos-model.js';
import { createFlightBodies, minorMoonConfig, orbitAngularSpeed } from '../src/flight-bodies.js';
import { createAxisFrame } from '../src/axis-frame.js';
import { applyMinorMoonMotion } from '../src/minor-moon-motion.js';
import { BODIES, MOONS_MINOR, K } from '../src/data.js';

test('PDS shape has real asymmetric dimensions, concave Stickney terrain, and conservative radius', () => {
  const r = PHOBOS_MAX_RADIUS_KM;
  const g = createPhobosGeometry(r);
  const low = createPhobosGeometry(r, 60, 30);
  const dimensions = g.boundingBox.getSize(new Vector3());
  assert.ok(dimensions.x > dimensions.z && dimensions.z > dimensions.y);
  assert.ok(dimensions.x > 24 && dimensions.x < 29);
  assert.ok(dimensions.z > 19 && dimensions.z < 25);
  assert.ok(dimensions.y > 15 && dimensions.y < 20);
  for (const geo of [g, low]) {
    const pos = geo.getAttribute('position');
    for (let i = 0; i < pos.count; i++) assert.ok(new Vector3().fromBufferAttribute(pos, i).length() <= r + .000002);
  }
  const landmarks = createStickneyLandmarks(r, g);
  assert.equal(landmarks.rim.length, 16);
  assert.equal(landmarks.floor.length, 5);
  const n = landmarks.center.clone().normalize();
  const meanRimHeight = landmarks.rim.reduce((a,p)=>a+p.dot(n),0)/16;
  assert.ok(meanRimHeight - landmarks.center.dot(n) > .4);
  const probe = new Mesh(g);
  probe.updateMatrixWorld(true);
  for (const p of [...landmarks.rim, ...landmarks.floor]) {
    const d = p.clone().normalize(), ray = new Raycaster(d.clone().multiplyScalar(r * 2), d.clone().negate());
    const point = ray.intersectObject(probe)[0]?.point;
    assert.ok(point?.distanceTo(p) < .000001);
  }
  g.dispose();low.dispose();probe.material.dispose();
});

test('archived prime meridian faces Mars, and shape lookup is west positive', () => {
  const p = phobosShapeDirection(new Vector3(-1, 0, 0));
  assert.ok(p.x < -10);
  const w = 49 * Math.PI / 180;
  const stickney = phobosShapeDirection(new Vector3(-Math.cos(w), 0, -Math.sin(w)));
  assert.ok(stickney.z < 0 && stickney.x < 0);
  assert.ok(stickney.length() < phobosShapeDirection(new Vector3(-Math.cos(28 * Math.PI / 180), 0, -Math.sin(28*Math.PI/180))).length());
});

test('lazy detail, hysteresis, request failure/retry and geometry center share one mesh', async () => {
  let attempts = 0;
  const model = createPhobosModel(.04, {
    load: async () => {
      if (++attempts === 1) throw new Error('network');
      return new Texture();
    },
  });
  const camera = new PerspectiveCamera(60, 1, .0001, 20);
  const tick = () => new Promise(resolve => setTimeout(resolve, 0));
  camera.position.set(0,0,5);
  model.update(camera, 600);
  assert.equal(model.lod, 'low');
  assert.equal(attempts,0);
  camera.position.set(0,0,.8);
  model.update(camera, 600);
  await tick();
  assert.equal(model.lod,'high');
  assert.equal(model.state,'failed');
  assert.equal(model.ready,false);
  const high = model.mesh.geometry;
  model.retry();
  model.retry();
  await tick();
  assert.equal(attempts,2);
  assert.equal(model.ready,true);
  camera.position.set(0,0,1.5);
  model.update(camera,600);
  assert.equal(model.lod,'high');
  camera.position.set(0,0,4);
  model.update(camera,600);
  assert.equal(model.lod,'low');
  camera.position.set(0,0,.8);
  model.update(camera,600);
  assert.equal(model.mesh.geometry,high);
  assert.equal(model.ready,true);
  model.dispose();
});

test('Phobos stays on inertially fixed Mars equator and shares orbital derivative at four phases and rates', () => {
  const scene = new Group(), marsOrbit = new Group(), holder = new Group(), mars = new Group();
  scene.add(marsOrbit); marsOrbit.add(holder); holder.add(mars);
  const marsCfg = BODIES.find(c=>c.id==='mars');
  const phobosCfg = minorMoonConfig(MOONS_MINOR.find(c=>c.id==='phobos'));
  holder.position.x = marsCfg.orbitD * K;
  const axis = createAxisFrame({ holder, body:mars, tiltDeg:25 });
  const driver = new Group(), satellite = new Group();
  axis.frame.add(driver); driver.add(satellite); satellite.position.x = phobosCfg.D*K;
  const nodes={sun:{cfg:BODIES[0],body:new Group()}, mars:{cfg:marsCfg,body:mars,equator:axis.frame},
    phobos:{cfg:phobosCfg,body:satellite}};
  const reg=createFlightBodies(nodes);
  const moon={cfg:phobosCfg,drv:driver,mo:satellite,initialPhase:0};
  function setTime(t) {
    marsOrbit.rotation.y=t*orbitAngularSpeed(marsCfg);
    mars.rotation.y=t*4;
    axis.updateTransform();
    applyMinorMoonMotion(moon,t);
    scene.updateMatrixWorld(true);
  }
  const eps=1e-5;
  for(const t of [0,9,18,27]) {
    setTime(t);
    for (const rate of [0,1,4]) {
      setTime(t-eps*rate);
      const a=reg.sample(rate).find(x=>x.id==='phobos').center.clone();
      setTime(t+eps*rate);
      const b=reg.sample(rate).find(x=>x.id==='phobos').center.clone();
      setTime(t);
      reg.sample(rate);
      const entry=reg.byId.get('phobos'), host=reg.byId.get('mars');
      const off=entry.center.clone().sub(host.center);
      assert.ok(Math.abs(off.dot(axis.axisWorld()))<1e-9);
      assert.ok(Math.abs(off.length()-phobosCfg.D*K)<1e-9);
      assert.ok(new Vector3().subVectors(b,a).divideScalar(2*eps).distanceTo(entry.velocity)<1e-7);
      const face=satellite.localToWorld(new Vector3(-1,0,0)).sub(entry.center).normalize();
      assert.ok(face.dot(off.clone().negate().normalize())>.99999);
    }
  }
});

test('Mars occlusion uses segment depth and discards beyond the target', () => {
  assert.equal(phobosOccludedByMars(new Vector3(0,0,0),new Vector3(3,0,0),new Vector3(1,0,0),.5),true);
  assert.equal(phobosOccludedByMars(new Vector3(0,0,0),new Vector3(3,0,0),new Vector3(4,0,0),.5),false);
  assert.equal(phobosOccludedByMars(new Vector3(0,0,0),new Vector3(3,0,0),new Vector3(1,.6,0),.5),false);
});
