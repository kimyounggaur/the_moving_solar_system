import assert from 'node:assert/strict';
import test from 'node:test';
import { Vector3 } from 'three';
import { createKuiperWarp, WARP_TRANSIT_MS, WARP_PREPARE_MS } from '../src/kuiper-warp.js';

function candidate(x = 21) {
  return { ready: true, position: new Vector3(x, 0, 0), forward: new Vector3(1, 0, 0), candidateIndex: 0 };
}

function deferred() {
  let resolve;
  const promise = new Promise(done => { resolve = done; });
  return { promise, resolve };
}

function harness(callbacks = {}) {
  let time = 0;
  const phases = [];
  const commits = [];
  const warp = createKuiperWarp({
    now: () => time,
    validate: () => true,
    commit: (pose, request) => { commits.push({ pose, request }); return true; },
    ...callbacks,
    onChange(state) {
      phases.push(state.phase);
      callbacks.onChange?.(state);
    },
  });
  function advance(ms, tick = true) {
    time += ms;
    if (tick) warp.tick(time);
  }
  return { warp, advance, commits, phases };
}

test('preview requires explicit start and repeated starts share one frame-driven commit', () => {
  const { warp, advance, commits } = harness();
  const first = candidate();
  warp.openPreview(first, { mode: 3, fov: 55 });
  advance(15000);
  assert.equal(commits.length, 0);
  assert.equal(warp.state.phase, 'preview');
  assert.equal(warp.state.requestId, null);
  assert.equal(warp.closePreview(), true);
  warp.openPreview(first, { mode: 3, fov: 55 });

  const id = warp.beginWarp();
  assert.equal(warp.beginWarp(), id);
  first.position.x = -42; // The world vector is mutable; the preview's chosen point is fixed.
  advance(16);
  assert.equal(warp.state.phase, 'transit');
  let previous = 0;
  for (const ms of [900, 1100, 3400, 3999]) {
    advance(ms - previous);
    assert.equal(warp.state.elapsedMs, ms);
    assert.equal(warp.state.progress, ms / 4000);
    assert.equal(commits.length, 0);
    previous = ms;
  }
  advance(1);
  assert.equal(warp.state.phase, 'arrived');
  assert.equal(warp.state.result, 'success');
  assert.equal(warp.state.progress, 1);
  assert.equal(commits.length, 1);
  assert.equal(commits[0].pose.position.x, 21);
  assert.equal(commits[0].request.id, id);
  assert.deepEqual(commits[0].request.departure, { mode: 3, fov: 55 });
  advance(3000);
  assert.equal(warp.beginWarp(), null);
  assert.equal(warp.cancelWarp('cancelled', id), false);
  assert.equal(commits.length, 1);
});

test('preparation may finish late but cannot commit or replace a new request after cancellation', async () => {
  const previous = deferred(), next = deferred();
  const preparations = [previous, next];
  const requests = [];
  const { warp, advance, commits } = harness({
    prepare(_pose, request) {
      requests.push(request);
      return preparations.shift().promise;
    },
  });
  warp.openPreview(candidate());
  const firstId = warp.beginWarp();
  advance(100);
  assert.equal(warp.state.phase, 'preparing');
  assert.equal(warp.cancelWarp('cancelled', firstId), true);
  assert.equal(requests[0].signal.aborted, true);
  assert.equal(warp.state.phase, 'preview');
  assert.equal(warp.state.result, 'cancelled');
  const secondId = warp.beginWarp();
  assert.notEqual(firstId, secondId);

  previous.resolve(true);
  await previous.promise;
  advance(16);
  assert.equal(warp.state.phase, 'preparing');
  assert.equal(warp.cancelWarp('cancelled', firstId), false);
  next.resolve(true);
  await next.promise;
  // Asynchronous readiness cannot commit until the flight frame runs.
  assert.equal(warp.state.phase, 'preparing');
  advance(16);
  advance(WARP_TRANSIT_MS);
  assert.equal(warp.state.phase, 'arrived');
  assert.equal(commits.length, 1);
  assert.equal(commits[0].request.id, secondId);
});

test('missing or delayed readiness times out in five seconds and ignores late readiness', async () => {
  const pending = deferred();
  const { warp, advance, commits } = harness({ prepare: () => pending.promise });
  warp.openPreview(null);
  assert.equal(warp.beginWarp(), null);
  assert.equal(warp.state.reason, 'unavailable');
  warp.setPreviewCandidate(candidate());
  assert.equal(warp.state.reason, 'unavailable');
  warp.beginWarp();
  advance(WARP_PREPARE_MS - 1);
  assert.equal(warp.state.phase, 'preparing');
  advance(1);
  assert.equal(warp.state.phase, 'preview');
  assert.equal(warp.state.reason, 'prepare-timeout');
  pending.resolve(true);
  await pending.promise;
  advance(WARP_TRANSIT_MS);
  assert.equal(warp.state.phase, 'preview');
  assert.equal(commits.length, 0);
});

test('a cancelled final frame leaves the departure untouched and discards its request', () => {
  const { warp, advance, commits } = harness();
  warp.openPreview(candidate(), { mode: 2, anchor: 'earth' });
  const id = warp.beginWarp();
  advance(16);
  advance(WARP_TRANSIT_MS - 1);
  assert.equal(warp.cancelWarp('cancelled', id), true);
  advance(1);
  assert.equal(warp.state.phase, 'preview');
  assert.equal(warp.state.requestId, id);
  assert.equal(warp.state.result, 'cancelled');
  assert.deepEqual(warp.state.departure, { mode: 2, anchor: 'earth' });
  assert.equal(commits.length, 0);
});

test('an interruption during hidden-page preparation or animation never resumes the request', () => {
  const { warp, advance, commits } = harness();
  for (const duringTransit of [false, true]) {
    warp.openPreview(candidate());
    warp.beginWarp();
    if (duringTransit) advance(16);
    assert.equal(warp.interrupt(), true);
    advance(10000);
    assert.equal(warp.state.phase, 'preview');
    assert.equal(warp.state.reason, 'interrupted');
    assert.equal(warp.interrupt(), false);
  }
  assert.equal(commits.length, 0);
});

test('final validation examines the same candidate and requires another preview before a changed arrival', () => {
  const checks = [];
  let safe = false;
  const { warp, advance, commits } = harness({
    validate(pose) { checks.push(pose.position.x); return safe; },
  });
  warp.openPreview(candidate());
  warp.beginWarp();
  advance(16);
  advance(WARP_TRANSIT_MS);
  assert.equal(warp.state.phase, 'preview');
  assert.equal(warp.state.reason, 'unsafe');
  assert.equal(commits.length, 0);
  assert.deepEqual(checks, [21]);
  warp.setPreviewCandidate(candidate(22));
  assert.equal(warp.state.reason, 'unsafe');
  safe = true;
  warp.beginWarp();
  advance(16);
  advance(WARP_TRANSIT_MS);
  assert.deepEqual(checks, [21, 22]);
  assert.equal(commits[0].pose.position.x, 22);
});

test('cancellation before synchronous commit wins even from the validation callback', () => {
  const h = harness({ validate() { h.warp.cancelWarp(); return true; } });
  h.warp.openPreview(candidate());
  h.warp.beginWarp();
  h.advance(16);
  h.advance(WARP_TRANSIT_MS);
  assert.equal(h.commits.length, 0);
  assert.equal(h.warp.state.result, 'cancelled');
});

test('reduced motion skips effect time but still waits for preparation and final frame validation', () => {
  const { warp, advance, commits } = harness();
  warp.openPreview(candidate());
  warp.beginWarp({ reducedMotion: true });
  assert.equal(warp.state.phase, 'preparing');
  advance(16);
  assert.equal(warp.state.phase, 'transit');
  assert.equal(commits.length, 0);
  advance(16);
  assert.equal(warp.state.phase, 'arrived');
  assert.equal(warp.state.elapsedMs, 0);
  assert.equal(commits.length, 1);
});

test('30, 60 and 120 Hz display loops commit a warp once with the same active duration', () => {
  for (const hz of [30, 60, 120]) {
    const { warp, advance, commits } = harness();
    warp.openPreview(candidate());
    warp.beginWarp();
    advance(0);
    for (let index = 0; index < hz * 4 + 5; index++) advance(1000 / hz);
    assert.equal(warp.state.phase, 'arrived');
    assert.equal(warp.state.elapsedMs, WARP_TRANSIT_MS);
    assert.equal(commits.length, 1);
  }
});

test('twenty completions and cancellations do not retain an active request or re-commit', () => {
  const { warp, advance, commits } = harness();
  for (let i = 0; i < 20; i++) {
    warp.openPreview(candidate());
    warp.beginWarp({ reducedMotion: true });
    advance(16);
    if (i % 2) assert.equal(warp.cancelWarp(), true);
    advance(16);
    assert.equal(warp.closePreview(), true);
    advance(WARP_TRANSIT_MS);
    assert.equal(warp.state.phase, 'flying');
    assert.equal(warp.state.requestId, null);
  }
  assert.equal(commits.length, 10);
  assert.equal(warp.interrupt(), false);
});

test('free observation arrives at 1500 ms, next flight uses the default duration', () => {
  const { warp, advance, commits } = harness();
  for (const duration of [1500, 4000]) {
    warp.openPreview(candidate());
    warp.beginWarp(duration === 1500 ? { durationMs: 1500 } : {});
    advance(16);
    advance(duration - 1);
    assert.equal(warp.state.phase, 'transit');
    advance(1);
    assert.equal(warp.state.elapsedMs, duration);
    assert.equal(warp.state.phase, 'arrived');
  }
  assert.equal(commits.length, 2);
});

test('skip cannot bypass readiness, validation, interruption or the one-commit guard', async () => {
  for (const outcome of ['cancelled', 'unsafe', 'success']) {
    const pending = deferred();
    let checks = 0;
    const { warp, advance, commits } = harness({
      prepare: () => pending.promise,
      validate: () => { checks++; return outcome !== 'unsafe'; },
    });
    warp.openPreview(candidate());
    const id = warp.beginWarp();
    assert.equal(warp.skipWarp(id - 1), false);
    assert.equal(warp.skipWarp(), true);
    assert.equal(warp.skipWarp(), false);
    advance(800);
    assert.equal(warp.state.phase, 'preparing');
    assert.equal(checks, 0);
    pending.resolve(true);
    await pending.promise;
    advance(16);
    if (outcome === 'cancelled') warp.cancelWarp();
    advance(16);
    advance(5000);
    assert.equal(warp.state.reason ?? warp.state.result, outcome);
    assert.equal(commits.length, Number(outcome === 'success'));
    assert.equal(checks, Number(outcome !== 'cancelled'));
    assert.equal(warp.skipWarp(id), false);
  }
});
