import assert from 'node:assert/strict';
import test from 'node:test';
import { startIntro } from '../src/intro.js';

function deferred() {
  let resolve, reject;
  const promise = new Promise((res, rej) => { resolve = res; reject = rej; });
  return { promise, resolve, reject };
}

// Drive actual event handlers and requestAnimationFrame timestamps deterministically.
function harness(t, { revisit = false, failDecoration = false, reduced = false, waitTextures = false } = {}) {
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
  const media = Object.assign(new EventTarget(), { matches: reduced });
  const win = Object.assign(new EventTarget(), { matchMedia: () => media });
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
  const prepared = [], published = [], renders = [];
  let texturesReady = !waitTextures;
  const landing = { center:{x:400,y:300}, diameter:16, fov:50 };
  const canvas = new Element();
  const intro = startIntro({
    ready: boot.promise,
    createMotion() {
      if (failDecoration) throw Error('Missing texture');
      return { render: sample => { renders.push(sample); return {...landing, anchor:landing.center}; },
        ready: () => texturesReady, dispose() {} };
    },
    prepare(route, {signal}) { prepared.push({route, signal}); if (route === 'survey') return survey.promise; },
    publish(route, options) { published.push({route, ...options}); },
    getLanding: () => landing,
    renderPilotFrame() {},
    rendererCanvas: canvas,
  });
  function tick(delta) {
    time += delta;
    const callbacks = [...frames.values()];
    frames.clear();
    callbacks.forEach(callback => callback(time));
  }
  return { intro, boot, survey, prepared, published, stored, byId, doc, tick, renders, media, win, canvas,
    finishTextures: () => { texturesReady = true; } };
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
  h.tick(1200);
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

test('the frozen cockpit is paintable before the 1200ms shot ends', async t => {
  const h = harness(t);
  let observed = 0;
  h.doc.addEventListener('solar:intro-terminal-frame', () => {
    observed++;
    assert.equal(h.byId('introBg').style.opacity, '0');
    assert.equal(h.published.length, 0);
  });
  h.boot.resolve(); await flush();
  h.tick(0); h.intro.finish(); await flush();
  h.tick(700); h.tick(475);
  assert.equal(observed, 1);
  h.tick(18);
  assert.equal(h.published.length, 0);
  h.tick(7);
  assert.equal(h.published.length, 1);
  assert.equal(observed, 1);
});


test('first visit continues idle motion at eight seconds; hidden tabs hold both clocks', async t => {
  const h = harness(t);
  await flush(); h.tick(0); h.tick(8000);
  assert.equal(h.intro.state().phase, 'idle');
  assert.equal(h.intro.state().commonMs, 8000);
  assert.equal(h.intro.state().spinMs, 8000);
  h.tick(1000);
  assert.equal(h.intro.state().spinMs, 9000);
  assert.equal(h.intro.state().rafPending, true);
  const draws = h.intro.state().drawCount;
  h.doc.hidden = true; h.doc.dispatchEvent(new Event('visibilitychange')); h.tick(20000);
  assert.equal(h.intro.state().drawCount, draws);
  assert.equal(h.intro.state().spinMs, 9000);
  assert.equal(h.intro.state().rafPending, false);
  h.doc.hidden = false; h.doc.dispatchEvent(new Event('visibilitychange')); h.tick(0); h.tick(16);
  assert.equal(h.intro.state().spinMs, 9016);
  assert.equal(h.intro.state().phase, 'idle');
});

test('delayed planetary textures hold the dark shot even on a dropped frame; boot enables both routes', async t => {
  const h = harness(t, {waitTextures:true});
  await flush(); h.tick(0); h.tick(5000); h.tick(9000);
  assert.equal(h.intro.state().commonMs, 2400);
  assert.equal(h.intro.state().phase, 'common');
  assert.equal(h.byId('introGo').disabled, true);
  h.boot.resolve(); await flush();
  assert.equal(h.byId('introGo').disabled, false);
  assert.equal(h.byId('intro-exploration').disabled, false);
  h.intro.finish(); await flush(); h.tick(700); h.tick(475); h.tick(25);
  assert.equal(h.intro.state().commonMs, 2400);
  assert.equal(h.intro.state().branchMs, 1200);
  assert.equal(h.published.length, 1);
});

test('a revisit begins at the live idle scene and skips the entry shot; reduce motion does not draw', async t => {
  const h = harness(t, {revisit:true});
  h.boot.resolve(); await flush(); h.tick(0); h.tick(16);
  assert.equal(h.intro.state().phase, 'idle');
  assert.equal(h.intro.state().commonMs, 8000);
  assert.equal(h.intro.state().spinMs, 8016);
  assert.ok(h.intro.state().drawCount > 0);
  h.media.matches = true; h.media.dispatchEvent(new Event('change'));
  h.tick(16);
  const draws = h.intro.state().drawCount;
  h.tick(1000);
  assert.equal(h.intro.state().phase, 'still');
  assert.equal(h.intro.state().drawCount, draws);
  h.intro.finish(); await flush(); h.tick(0);
  assert.equal(h.intro.state().branchMs, 1200);
  assert.equal(h.published.length, 1);
});


test('a static fallback never starts another frame on resize or visibility, and survey skips its tracking corners', async t => {
  const h = harness(t, {failDecoration:true});
  await flush(); h.boot.resolve(); await flush();
  h.win.dispatchEvent(new Event('resize'));
  h.doc.hidden = true; h.doc.dispatchEvent(new Event('visibilitychange')); h.tick(500);
  h.doc.hidden = false; h.doc.dispatchEvent(new Event('visibilitychange'));
  assert.equal(h.intro.state().rafPending, false);
  assert.equal(h.intro.state().drawCount, 0);
  h.intro.finish(undefined, true); h.tick(1);
  assert.equal(h.intro.state().phase, 'waiting');
  assert.equal(h.byId('intro-reticle').hidden, true);
  h.survey.resolve(); await flush(); h.tick(1);
  assert.equal(h.published.length, 1);
});

test('lost decoration during survey hides reticle and still publishes its ready destination', async t => {
  const h = harness(t);
  h.boot.resolve(); await flush(); h.tick(0); h.tick(100);
  h.intro.finish(undefined, true); h.tick(200);
  assert.equal(h.byId('intro-reticle').hidden, false);
  h.canvas.dispatchEvent(new Event('webglcontextlost'));
  assert.equal(h.byId('intro-reticle').hidden, true);
  h.survey.resolve(); await flush(); h.tick(1);
  assert.equal(h.intro.state().phase, 'published');
  assert.equal(h.intro.state().branchMs, 750);
  assert.equal(h.published.length, 1);
});

test('pilot resize during the composite repaints decoration once; layout-only resize does not', async t => {
  const h = harness(t);
  h.boot.resolve(); await flush(); h.tick(0); h.intro.finish(); await flush();
  h.tick(700);
  const count = h.renders.length;
  assert.equal(h.renders.at(-1).branchMs, 700);
  h.win.dispatchEvent(new Event('resize')); h.tick(50);
  assert.equal(h.renders.length, count);
  const root = h.byId('intro'); root.clientWidth = 600; root.clientHeight = 800;
  h.win.dispatchEvent(new Event('resize'));
  h.tick(50);
  assert.equal(h.renders.length, count + 1);
  assert.equal(h.renders.at(-1).branchMs, 700);
  assert.equal(h.renders.at(-1).allowDegrade, false);
  h.tick(400); h.tick(1);
  assert.equal(h.published.length, 1);
});
