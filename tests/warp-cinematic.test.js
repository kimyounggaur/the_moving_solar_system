import assert from 'node:assert/strict';
import test from 'node:test';
import { Color, PerspectiveCamera, Scene, Vector3 } from 'three';
import { createFlight, SHIP_LENGTH } from '../src/flight.js';
import { createShipView } from '../src/ship-view.js';
import { createArrokothFlightBody } from '../src/kuiper-data.js';
import { resolveKuiperEntry } from '../src/kuiper-warp-destination.js';
import { createWarpCinematic, createWarpQuality } from '../src/warp-cinematic.js';

function setup(t, mode = 2, cameraArmFraction) {
  const sun = new Vector3(), scene = new Scene();
  scene.background = new Color(0x050505);
  const bodies = [
    { id: 'sun', center: sun, radius: 0.5, velocity: new Vector3() },
    { id: 'earth', center: new Vector3(5.25, 0, 0), radius: 0.125, velocity: new Vector3(), parentId: 'sun' },
    { id: 'moon', center: new Vector3(5.55, 0, 0), radius: 0.03375, velocity: new Vector3(), parentId: 'earth', orbitRadius: 0.3 },
    createArrokothFlightBody(),
  ];
  const flight = createFlight();
  flight.spawn(bodies);
  const candidate = resolveKuiperEntry({ sun, target: bodies.at(-1).center, bodies });
  assert.ok(candidate.ready);
  const camera = new PerspectiveCamera(50, 16 / 9, 0.002, 3000);
  camera.position.set(0, 6.5, 13.5);
  camera.updateMatrixWorld();
  const shipView = createShipView({ scene, camera, enabled: false, cameraArmFraction });
  shipView.setMode(mode, 0, true);
  if (mode === 1) shipView.setCockpitFov(22);
  shipView.snapPose(0, flight);
  const renderer = {
    domElement: { width: 1280, height: 720 },
    autoClear: true, info: { autoReset: true, reset() {} },
    getDrawingBufferSize(size) { return size.set(this.domElement.width, this.domElement.height); },
    clearDepth() {}, render() {},
  };
  const events = new EventTarget();
  const audio = { starts: 0, startWarp() { this.starts++; }, stopWarp() {} };
  // Use the real controls' event interface, without a browser or a GL context.
  const original = globalThis.window;
  globalThis.window = events;
  let shot;
  try {
    shot = createWarpCinematic({ scene, renderer, shipView, flight, sun, audio });
  } finally {
    if (original === undefined) delete globalThis.window;
    else globalThis.window = original;
  }
  t.after(() => { shot.dispose(); shipView.dispose(); });
  function start(simple = false, reduced = false) {
    const state = { candidate, ...shot.prepare(simple, reduced) };
    shot.start(state);
    return state;
  }
  function arrive(state) {
    assert.equal(flight.arriveAtWaypoint({ ...candidate, bodies }), true);
    shot.arrive(state, state.durationMs);
    shipView.snapPose(state.durationMs, flight);
  }
  function frame(now) {
    const view = shot.sample(now, { elapsedMs: now });
    if (view) shot.draw(now);
    return view ?? shipView.activeCamera;
  }
  function snapshot() {
    const ship = shipView.ship, eye = shipView.activeCamera;
    return {
      flight: [flight.position.toArray(), flight.velocity.toArray(), flight.quaternion.toArray(), flight.targetId],
      hull: [ship.position.toArray(), ship.quaternion.toArray(), ship.scale.toArray(), ship.visible],
      camera: [eye.position.toArray(), eye.quaternion.toArray(), eye.fov, eye.projectionMatrix.toArray()],
      jets: ship.getObjectByName('Ship plasma thrusters').children.filter(j => j.visible).map(j => j.name),
    };
  }
  return { scene, renderer, shipView, shot, events, audio, flight, bodies, start, arrive, frame, snapshot };
}

test('KW29: only ten frames over 50 ms in a sliding window of twelve lower quality', () => {
  const tier = createWarpQuality();
  assert.deepEqual(tier.begin(false), { simple: false, immediate: false });
  let now = 0;
  tier.frame(now);
  // Three borderline intervals and nine slow ones. The first borderline
  // interval must age out before the tenth slow one triggers the downgrade.
  for (let i = 0; i < 12; i++) assert.equal(tier.frame(now += i < 3 ? 50 : 51), false);
  assert.equal(tier.frame(now += 51), true);
  for (let i = 0; i < 24; i++) assert.equal(tier.frame(now += 90), true);
  assert.deepEqual(tier.begin(false), { simple: true, immediate: false });
  tier.frame(now);
  for (let i = 0; i < 11; i++) assert.equal(tier.frame(now += 90), false);
  assert.equal(tier.frame(now += 90), true);
  assert.deepEqual(tier.begin(false), { simple: true, immediate: true });
});

test('mid-tunnel downgrade trims rays without changing the camera or device orientation until next warp', t => {
  const { shot, start, frame, renderer } = setup(t);
  start();
  const expected = frame(2200).position.clone();
  assert.equal(shot.debug().streaks, 1960);
  shot.reset();
  start();
  renderer.domElement.width = 360;
  for (let i = 0; i <= 12; i++) frame(1000 + i * 100);
  assert.equal(shot.debug().streaks, 650);
  assert.equal(shot.debug().simple, false);
  assert.equal(shot.debug().portrait, false);
  assert.ok(shot.camera.position.distanceTo(expected) < 1e-10);
  shot.reset();
  start();
  assert.equal(shot.debug().simple, true);
  assert.equal(shot.debug().portrait, true);
  for (let i = 0; i <= 12; i++) frame(1000 + i * 100);
  assert.equal(start().reducedMotion, true);
  assert.equal(shot.active, false);
});

test('KW21/KW22: cancelling during alignment, launch, tunnel and braking restores the real flight and view', t => {
  for (const mode of [1, 2, 3]) {
    const { shot, shipView, start, frame, snapshot } = setup(t, mode);
    const initial = snapshot();
    for (const at of [500, 1300, 2500, 3800]) {
      start();
      const before = frame(at);
      assert.notEqual(before, shipView.activeCamera);
      assert.notEqual(before.fov, shipView.activeCamera.fov);
      assert.deepEqual(snapshot(), initial);
      shot.cancel(false);
      assert.ok(shot.active);
      const almost = frame(at + 299);
      assert.ok(almost.position.distanceTo(shipView.activeCamera.position) < 1e-5);
      assert.ok(almost.quaternion.angleTo(shipView.activeCamera.quaternion) < 0.001);
      assert.equal(frame(at + 300), shipView.activeCamera);
      assert.equal(shot.debug().visible, 0);
      assert.equal(shot.debug().veil, 0);
      assert.deepEqual(snapshot(), initial);
    }
  }
});

test('the cockpit points at the Sun on arrival, then returns to the forward heading with the same zoom', t => {
  const { shot, start, frame, arrive, flight, shipView } = setup(t, 1);
  const state = start();
  assert.equal(state.durationMs, 4000);
  frame(500);
  assert.ok(Number.isFinite(shot.hud.marker.x) && Number.isFinite(shot.hud.marker.y));
  assert.ok(Math.abs(frame(1500).fov - 22 * 1.72) < 1e-9);
  arrive(state);
  const look = frame(4850);
  assert.equal(shot.hud.caption, true);
  assert.ok(look.getWorldDirection(new Vector3()).dot(flight.position.clone().normalize()) < -0.99999);
  const forward = frame(7400);
  assert.equal(forward, shipView.activeCamera);
  assert.equal(forward.fov, 22);
  assert.ok(forward.getWorldDirection(new Vector3()).dot(flight.position.clone().normalize()) > 0.99999);
  assert.equal(shot.active, false);
});

test('rear view goes through the collision probe at the cinematic arm length', t => {
  const { start, frame, flight } = setup(t, 3, () => 0.5);
  start();
  const actual = frame(1100).position.distanceTo(flight.position);
  const expected = Math.hypot(8 * 0.76, 2.2 * 0.67) * SHIP_LENGTH * 0.5;
  assert.ok(Math.abs(actual - expected) < 1e-10);
});

test('an exception in the effect pass cannot leak ship poses, drawing layers or renderer state', t => {
  const { start, shot, shipView, scene, renderer, frame, snapshot, flight } = setup(t);
  shipView.update(50, flight, { lift: 1 });
  const ship = shipView.ship, background = scene.background;
  ship.children[0].layers.enable(7);
  const layers = new Map();
  ship.traverse(object => layers.set(object, object.layers.mask));
  const before = snapshot();
  start();
  const eye = shot.sample(1300, { elapsedMs: 1300 });
  const cameraMask = eye.layers.mask;
  renderer.render = (world, view) => {
    if (world !== scene || world.background !== null) return;
    assert.equal(view.layers.mask, 2);
    ship.traverse(object => assert.equal(object.layers.mask, 2));
    assert.ok(ship.scale.z > SHIP_LENGTH);
    assert.ok(ship.position.distanceTo(flight.position) > SHIP_LENGTH);
    assert.ok(ship.getObjectByName('main-left').visible);
    throw new Error('test render failure');
  };
  assert.throws(() => shot.draw(1300), /test render failure/);
  assert.equal(scene.background, background);
  assert.equal(renderer.autoClear, true);
  assert.equal(renderer.info.autoReset, true);
  assert.equal(eye.layers.mask, cameraMask);
  for (const [object, mask] of layers) assert.equal(object.layers.mask, mask);
  assert.deepEqual(snapshot(), before);
  renderer.render = () => {};
  frame(2100);
  assert.deepEqual(snapshot(), before);
});

test('KW26: a steering event releases lookback and does not consume the first flight input', t => {
  const { start, frame, arrive, events, shipView, flight, bodies, shot } = setup(t);
  arrive(start());
  frame(4800);
  assert.equal(shot.hud.lookback, true);
  const startPosition = flight.position.clone();
  events.addEventListener('keydown', event => {
    if (event.code === 'ArrowUp') flight.update(1 / 60, bodies, { forward: 1 });
  });
  events.dispatchEvent(Object.assign(new Event('keydown'), { code: 'ArrowUp' }));
  assert.ok(flight.position.distanceTo(startPosition) > 0);
  shipView.update(4816, flight, { forward: 1 });
  assert.notEqual(frame(4950), shipView.activeCamera);
  assert.equal(frame(5100), shipView.activeCamera);
  assert.equal(shot.active, false);
});

test('replay changes only the camera and can finish normally or be released by touch', t => {
  const { start, frame, arrive, events, audio, shipView, shot, snapshot } = setup(t);
  arrive(start());
  frame(7400);
  const initial = snapshot();
  for (const touch of [false, true]) {
    shot.replay(false);
    frame(8000);
    const view = frame(9200);
    assert.ok(view.position.distanceTo(shipView.activeCamera.position) > 3 * SHIP_LENGTH);
    assert.equal(shot.hud.caption, true);
    assert.equal(shot.debug().visible, 0);
    if (touch) events.dispatchEvent(new Event('pointerdown'));
    assert.equal(frame(touch ? 9500 : 12600), shipView.activeCamera);
    assert.equal(shot.active, false);
    assert.deepEqual(snapshot(), initial);
    assert.equal(audio.starts, 1);
  }
});

test('free observation keeps the independent camera, hides the departing hull and omits replay', t => {
  const { start, frame, arrive, shot, shipView, renderer, scene, snapshot } = setup(t, 4);
  const state = start();
  assert.equal(state.durationMs, 1500);
  const initial = snapshot(), visible = [];
  renderer.render = world => {
    if (world === scene && world.background === null) visible.push(shipView.ship.visible);
  };
  assert.equal(frame(750), shipView.activeCamera);
  frame(1000);
  assert.deepEqual(visible, [true, false]);
  assert.deepEqual(snapshot(), initial);
  arrive(state);
  frame(1600);
  assert.equal(shot.hud.lookback, false);
  assert.equal(frame(2100), shipView.activeCamera);
  shot.replay(false);
  assert.equal(shot.active, false);
});
