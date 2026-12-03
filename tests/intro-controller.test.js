import assert from 'node:assert/strict';
import test from 'node:test';
import { startIntro } from '../src/intro.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

// Drive actual event handlers and requestAnimationFrame timestamps deterministically.
function harness(t, { revisit = false, failDecoration = false } = {}) {
  class Element extends EventTarget {
    dataset = {};
    classList = { add() {}, remove() {} };
    style = { setProperty() {}, removeProperty() {} };
    hidden = false;
    clientWidth = 800;
    clientHeight = 600;
    getBoundingClientRect() { return { x: 0, y: 0, width: 240, height: 160 }; }
    getContext() { return { drawImage() {} }; }
    querySelector() { return this; }
    remove() { this.removed = true; }
  }
  const nodes = new Map();
  const byId = id => {
    if (!nodes.has(id)) nodes.set(id, new Element());
    return nodes.get(id);
  };
  const doc = Object.assign(new EventTarget(), { getElementById: byId, body: new Element(), hidden: false });
  const win = Object.assign(new EventTarget(), { matchMedia: () => new EventTarget() });
  const stored = new Map();
  if (revisit) stored.set('movingSolarSystem.intro.v1', '{"seen":true}');
  let time = 0, serial = 0;
  const frames = new Map();
  const values = { document: doc, window: win, performance: {now: () => time},
    localStorage: {getItem: key => stored.get(key), setItem: (key, value) => stored.set(key, value)},
    requestAnimationFrame: callback => { frames.set(++serial, callback); return serial; },
    cancelAnimationFrame: id => frames.delete(id),
  };
  for (const [key, value] of Object.entries(values)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => { if (previous) Object.defineProperty(globalThis, key, previous); else delete globalThis[key]; });
  }
  const boot = deferred(), survey = deferred();
  const prepared = [], published = [];
  const landing = { center:{x:400,y:300}, diameter:16, fov:50 };
  const intro = startIntro({
    ready: boot.promise,
    createMotion() {
      if (failDecoration) throw Error('Missing texture');
      return { render: () => ({...landing, anchor:landing.center}), dispose() {} };
    },
    prepare(route, {signal}) { prepared.push({route, signal}); if (route === 'survey') return survey.promise; },
    publish(route, options) { published.push({route, ...options}); },
    getLanding: () => landing,
    renderPilotFrame() {},
    rendererCanvas: new Element(),
  });
  function tick(delta) {
    time += delta;
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(time));
  }
  return { intro, boot, survey, prepared, published, stored, byId, doc, tick };
}
const flush = () => new Promise(resolve => setImmediate(resolve));

test('a missing decorative texture never unlocks either route before the real boot signal', async t => {
  const h = harness(t, {failDecoration:true});
  await flush();
  h.tick(6000);
  assert.equal(h.intro.state().phase, 'still');
  assert.equal(h.byId('introGo').disabled, true);
  h.intro.finish();
  assert.equal(h.prepared.length, 0);
  h.boot.resolve();
  await flush();
  h.intro.finish();
  h.intro.finish(undefined, true);
  await flush();
  h.tick(750);
  h.tick(16);
  assert.deepEqual(h.prepared.map(request => request.route), ['pilot']);
  assert.deepEqual(h.published, [{route:'pilot',failedSurvey:false}]);
  assert.equal(h.intro.state().rafPending, false);
});

test('a late survey cannot replace the pilot selected during the wait', async t => {
  const h = harness(t);
  h.boot.resolve();
  await flush();
  h.tick(0);
  h.tick(600);
  h.intro.finish(undefined, true);
  h.tick(751);
  assert.equal(h.intro.state().phase, 'waiting');
  assert.equal(h.stored.size, 0);
  h.byId('intro-to-pilot').dispatchEvent(new Event('click'));
  assert.equal(h.prepared[0].signal.aborted, true);
  h.survey.resolve();
  await flush();
  h.tick(16);
  h.tick(16);
  assert.deepEqual(h.published, [{route:'pilot',failedSurvey:false}]);
  assert.equal(h.intro.state().selections, 1);
  assert.equal(h.intro.state().publications, 1);
  assert.equal(h.stored.get('movingSolarSystem.intro.v1'), '{"seen":true}');
});

test('a revisit skips the shot and waits for a visible committed survey before remembering entry', async t => {
  const h = harness(t, {revisit:true});
  h.boot.resolve();
  await flush();
  h.intro.finish(undefined, true);
  h.tick(0);
  assert.equal(h.intro.state().phase, 'waiting');
  assert.equal(h.intro.state().drawCount, 0);
  h.doc.hidden = true;
  h.doc.dispatchEvent(new Event('visibilitychange'));
  h.survey.resolve(); await flush();
  h.tick(12000);
  assert.equal(h.published.length, 0);
  h.doc.hidden = false;
  h.doc.dispatchEvent(new Event('visibilitychange'));
  h.tick(16);
  assert.deepEqual(h.published, [{route:'survey',failedSurvey:false}]);
});

test('the frozen cockpit is paintable before the 750ms shot ends', async t => {
  const h = harness(t);
  let observed = 0;
  h.doc.addEventListener('solar:intro-terminal-frame', () => {
    observed++;
    assert.equal(h.byId('introBg').style.opacity, '0');
    assert.equal(h.published.length, 0);
  });
  h.boot.resolve(); await flush();
  h.tick(0); h.intro.finish(); await flush();
  h.tick(600); h.tick(125);
  assert.equal(observed, 1);
  h.tick(18);
  assert.equal(h.published.length, 0);
  h.tick(7);
  assert.equal(h.published.length, 1);
  assert.equal(observed, 1);
});
