import assert from 'node:assert/strict';
import test from 'node:test';
import { ClampToEdgeWrapping, Group, RepeatWrapping, Texture, TextureLoader, Vector3 } from 'three';
import { BODIES, K, MOONS_MINOR, ORBIT_T } from '../src/data.js';
import { createFlight, STEP } from '../src/flight.js';
import { createFlightBodies, minorMoonConfig } from '../src/flight-bodies.js';
import { get, loadSelected, urlFor } from '../src/textures.js';

const definition = MOONS_MINOR.find(({ id }) => id === 'enceladus');
const moonPeriod = 3 * definition.T;
const moonRadius = definition.R * K;

function saturnFixture() {
  const world = new Group();
  const saturnCfg = BODIES.find(({ id }) => id === 'saturn');
  const orbit = new Group();
  world.add(orbit);
  const holder = new Group();
  orbit.add(holder);
  holder.position.x = saturnCfg.orbitD * K;
  const tiltG = new Group();
  tiltG.rotation.z = 27 * Math.PI / 180;
  holder.add(tiltG);
  const saturn = new Group();
  tiltG.add(saturn);
  const sun = new Group();
  world.add(sun);
  const nodes = {
    sun: { cfg: BODIES.find(({ id }) => id === 'sun'), body: sun },
    saturn: { cfg: saturnCfg, body: saturn, tiltG },
  };

  const enceladusDriver = new Group();
  tiltG.add(enceladusDriver);
  const enceladus = new Group();
  enceladus.position.x = definition.D * K;
  enceladusDriver.add(enceladus);
  nodes.enceladus = { cfg: minorMoonConfig(definition), body: enceladus };

  const titan = MOONS_MINOR.find(({ id }) => id === 'titan');
  const titanDriver = new Group();
  holder.add(titanDriver);
  const titanBody = new Group();
  titanBody.position.x = titan.D * K;
  titanDriver.add(titanBody);
  nodes.titan = { cfg: minorMoonConfig(titan), body: titanBody };

  function seek(t) {
    orbit.rotation.y = t * 2 * Math.PI / (2.5 * ORBIT_T.saturn);
    enceladusDriver.rotation.y = t * 2 * Math.PI / moonPeriod;
    titanDriver.rotation.y = t * 2 * Math.PI / (3 * titan.T);
  }

  return { nodes, seek, tiltG, registry: createFlightBodies(nodes) };
}

test('the tilted Enceladus orbit agrees with actual center motion and holds the Saturn-facing meridian', () => {
  const { nodes, seek, registry } = saturnFixture();
  const moon = registry.byId.get('enceladus');
  const host = registry.byId.get('saturn');
  for (const phase of [0, .25, .5, .75]) {
    const t = phase * moonPeriod;
    seek(t);
    registry.sample(1);
    const offset = moon.center.clone().sub(host.center);
    assert.ok(Math.abs(offset.length() - definition.D * K) < 1e-12);
    assert.ok(Math.abs(offset.dot(host.ringNormal)) < 1e-12);
    const inward = nodes.enceladus.body.localToWorld(new Vector3(-1, 0, 0)).sub(moon.center);
    assert.ok(inward.normalize().dot(offset.normalize().negate()) > .999);

    for (const rate of [1, 4, 0]) {
      const dt = 1e-5;
      const mesh = nodes.enceladus.body;
      seek(t + dt * rate);
      const after = mesh.getWorldPosition(new Vector3());
      seek(t - dt * rate);
      const before = mesh.getWorldPosition(new Vector3());
      seek(t);
      registry.sample(rate);
      assert.ok(moon.velocity.distanceTo(after.sub(before).divideScalar(2 * dt)) < 1e-8,
        `phase ${phase}, rate ${rate}`);
    }
  }
});

test('a normal-side approach has room to park at Enceladus even when Titan is nearby', () => {
  const { seek, tiltG, registry } = saturnFixture();
  const standby = [
    { id: 'earth', parentId: 'sun', radius: .125, center: new Vector3(5.25, 0, 0), velocity: new Vector3() },
    { id: 'moon', parentId: 'earth', radius: .03375, center: new Vector3(5.55, 0, 0), velocity: new Vector3() },
  ];
  for (const phase of [0, .25, .5, .75, 1]) {
    seek(moonPeriod * phase);
    const bodies = [...standby, ...registry.sample(0)];
    const { center } = registry.byId.get('enceladus');
    const normal = new Vector3(0, 1, 0).transformDirection(tiltG.matrixWorld);
    const flight = createFlight();
    flight.spawn(bodies);
    flight.setTarget('enceladus');
    const park = center.clone().addScaledVector(normal, moonRadius + .013 + .024);
    const approach = center.clone().addScaledVector(normal, .14);
    assert.equal(flight.cameraArmFraction(approach, park), 1);
    flight.position.copy(park);
    flight.velocity.set(0, 0, 0);
    flight.resetSamples();
    for (let i = 0; i < 60; i++) flight.update(STEP, bodies);
    assert.ok(flight.canObserve, `arrival at phase ${phase}`);
    assert.ok(flight.toggleObserve());
    assert.equal(flight.anchorId, 'enceladus');
    assert.ok(flight.position.distanceTo(park) < 1e-9);
  }
});

test('Enceladus has dedicated maps and a late texture request cannot replace the current selection', async () => {
  const cfg = minorMoonConfig(definition);
  assert.equal(urlFor(cfg.texStd, 'standard'), './assets/system/tex/enceladus.webp');
  assert.equal(urlFor(cfg.texStd, 'high'), './assets/enceladus/2k_enceladus.webp');
  assert.equal(urlFor(cfg.texStd, 'ultra'), urlFor(cfg.texStd, 'high'));

  const callbacks = new Map();
  const load = TextureLoader.prototype.load;
  TextureLoader.prototype.load = (url, onLoad) => callbacks.set(url, onLoad);
  const complete = (id, quality = 'standard') => {
    const texture = new Texture();
    callbacks.get(urlFor(id, quality))(texture);
    return texture;
  };
  try {
    const standard = get(cfg.texStd);
    complete(cfg.texStd);
    assert.equal((await standard).wrapS, RepeatWrapping);
    assert.equal((await standard).wrapT, ClampToEdgeWrapping);

    const slot = 'same-map-slot';
    const first = loadSelected(slot, cfg.texStd, 'high');
    const second = loadSelected(slot, cfg.texStd, 'standard');
    assert.equal(await second, await standard);
    const third = loadSelected(slot, 'europa', 'standard');
    complete(cfg.texStd, 'high');
    assert.equal(await first, null, 'the first request predates the third request');
    const expected = complete('europa');
    assert.equal(await third, expected);
  } finally {
    TextureLoader.prototype.load = load;
  }
});
