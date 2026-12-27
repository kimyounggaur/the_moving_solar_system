import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { setImmediate as nextTurn } from 'node:timers/promises';

const base = 'https://landing.test/classroom/';
const root = base + 'remaster/landing/v1/';
const fixture = path => readFileSync(new URL('../public/remaster/landing/v1/' + path, import.meta.url));
const controller = () => new AbortController();
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const arrayBuffer = bytes => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
const hull = 'common/surveyor-hull/mobile.glb';
const cockpit = 'common/cockpit-landing/mobile.glb';
let generation = 0;

// Each scenario has its own download cache. Within a scenario all consumers use
// the same real loader, real meshopt decoder and unmodified local GLBs unless
// the response is deliberately damaged below.
async function server(t, intercept = () => {}) {
  const { document } = globalThis;
  globalThis.document = { baseURI: base };
  t.after(() => { if (document === undefined) delete globalThis.document; else globalThis.document = document; });
  const paths = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (!url.startsWith(root)) throw Error('unexpected external request ' + url);
    const path = url.slice(root.length);
    paths.push(path);
    options.signal.throwIfAborted();
    const response = intercept(path, options.signal);
    if (response) return response;
    return new Response(fixture(path));
  });
  const api = await import('../src/landing/remaster/assets.js?test=' + (++generation));
  return { ...api, paths, requests: path => paths.filter(p => p === path).length };
}

function rewrite(path, edit) {
  const manifest = JSON.parse(fixture(path));
  edit(manifest);
  return Response.json(manifest);
}

test('only the selected body and tier load, cockpit is lazy, and drawing differs from acquisition', async t => {
  const { loadAssets, paths, requests } = await server(t);
  const lease = await loadAssets('moon', true, controller().signal);
  assert.equal(lease.tier, 'mobile');
  assert.deepEqual(lease.missing, []);
  assert.equal(requests('index.json'), 1);
  assert.equal(requests('moon/manifest.json'), 1);
  assert.equal(requests('common/manifest.json'), 1);
  assert.equal(requests(hull), 1);
  assert.equal(requests(cockpit), 0);
  assert.ok(paths.every(p => /^(index\.json|(?:common|moon)\/)/.test(p)));
  assert.ok(paths.filter(p => p.endsWith('.glb')).every(p => p.endsWith('/mobile.glb')));
  assert.equal(lease.part('sensor-pack'), null);
  assert.equal(lease.used.size, 0);
  const leg = lease.part('gear-strut');
  assert.deepEqual([...lease.used], ['gear-strut']);
  assert.equal(lease.drawn.size, 0);
  leg.getObjectByName('Barrel').onBeforeRender();
  assert.deepEqual([...lease.drawn], ['gear-strut']);
  const [a, b] = await Promise.all([lease.requestCockpit(), lease.requestCockpit()]);
  assert.ok(a.getObjectByName('Eye'));
  assert.notEqual(a, b);
  assert.equal(requests(cockpit), 1);
  lease.dispose();
  assert.equal(await lease.requestCockpit(), null);
});

test('cache reuses bytes, with independent scene transforms and separate resource lifetimes', async t => {
  const { loadAssets, requests } = await server(t);
  const a = controller(), b = controller();
  const first = await loadAssets('moon', true, a.signal);
  const other = await loadAssets('moon', true, b.signal);
  assert.equal(requests(hull), 1);
  const leg = first.part('gear-strut'), replica = first.part('gear-strut');
  leg.getObjectByName('Shock').position.y = -.6;
  assert.equal(replica.getObjectByName('Shock').position.y, -1);
  const surviving = other.part('gear-strut').getObjectByName('Barrel');
  const original = leg.getObjectByName('Barrel');
  assert.notEqual(original.geometry, surviving.geometry);
  assert.notEqual(original.material, surviving.material);
  assert.ok(first.borrowed.size > 0);
  const counts = new Map();
  for (const ref of [...first.borrowed, ...other.borrowed]) {
    counts.set(ref, 0);
    ref.addEventListener('dispose', () => counts.set(ref, counts.get(ref) + 1));
  }
  const owned = [...first.borrowed];
  first.dispose();
  first.dispose();
  a.abort();
  assert.equal(first.part('gear-strut'), null);
  assert.equal(first.borrowed.size, 0);
  assert.ok(owned.every(ref => counts.get(ref) === 1));
  assert.ok([...other.borrowed].every(ref => counts.get(ref) === 0));
  assert.ok(other.part('gear-strut').getObjectByName('Contact'));
  b.abort();
  other.dispose();
  assert.equal(other.borrowed.size, 0);
  assert.ok([...counts.values()].every(n => n === 1));
});

test('wrong versions, mismatched body identity, disabled entries and over-budget manifests stop before binary download', async t => {
  for (const [label, target, edit] of [
    ['index version', 'index.json', m => { m.version++; }],
    ['body version', 'moon/manifest.json', m => { m.version = '1'; }],
    ['disabled body', 'index.json', m => { m.bodies.moon.enabled = false; }],
    ['wrong origin', 'index.json', m => { m.bodies.moon.url = 'mars/manifest.json'; }],
    ['mismatched body', 'moon/manifest.json', m => { m.bodyId = 'mars'; }],
    ['missing hardware', 'common/manifest.json', m => { m.parts = m.parts.filter(p => p.id !== 'gear-strut'); }],
    ['mobile budget', 'moon/manifest.json', m => { m.parts[0].mobile.bytes = 8_000_000; }],
  ]) await t.test(label, async t => {
    const { loadAssets, paths } = await server(t, path => path === target && rewrite(path, edit));
    assert.equal(await loadAssets('../moon', true, controller().signal), null);
    assert.equal(paths.length, 0);
    assert.equal(await loadAssets('moon', true, controller().signal), null);
    assert.ok(paths.includes(target));
    assert.ok(!paths.some(p => p.endsWith('.glb')));
  });
});

test('malformed or unavailable required parts fall back, then a clean retry can acquire a new lease', async t => {
  for (const label of ['404', 'truncated', 'checksum', 'bad socket', 'external URL']) {
    await t.test(label, async t => {
      let fail = true;
      const { loadAssets, paths } = await server(t, path => {
        if (!fail) return;
        if (path === 'common/manifest.json' && ['bad socket', 'external URL'].includes(label)) {
          return rewrite(path, m => {
            const part = m.parts.find(p => p.id === 'surveyor-hull');
            if (label === 'bad socket') part.nodes.push('NonexistentSocket');
            else part.mobile.url = 'https://example.invalid/model.glb';
          });
        }
        if (path !== hull) return;
        if (label === '404') return new Response(null, { status: 404 });
        const bytes = fixture(path);
        if (label === 'truncated') return new Response(bytes.subarray(0, 20));
        if (label === 'checksum') bytes[bytes.length - 6] ^= 1;
        return new Response(bytes);
      });
      assert.equal(await loadAssets('moon', true, controller().signal), null);
      if (label === 'external URL') assert.ok(!paths.includes(hull));
      fail = false;
      const retry = await loadAssets('moon', true, controller().signal);
      assert.ok(retry.part('surveyor-hull').getObjectByName('ForeMount'));
      retry.dispose();
    });
  }
});

test('a 404 on local decoration preserves the other high-tier parts', async t => {
  const optional = 'earth/earth-windsock/high.glb';
  const { loadAssets, paths } = await server(t, path => path === optional && new Response(null, { status: 404 }));
  const lease = await loadAssets('earth', false, controller().signal);
  assert.equal(lease.tier, 'high');
  assert.deepEqual(lease.missing, ['earth-windsock']);
  assert.equal(lease.part('earth-windsock'), null);
  assert.ok(lease.part('earth-riser'));
  assert.ok(paths.filter(p => p.endsWith('.glb')).every(p => p.endsWith('/high.glb')));
  lease.dispose();
});

test('even a matching checksum cannot override invalid glTF headers or sidecar restrictions', async t => {
  const { verifyBinary } = await server(t);
  const verify = bytes => verifyBinary(arrayBuffer(bytes), { bytes: bytes.length, sha256: digest(bytes) });
  const original = fixture(hull);
  await verify(original);
  for (const offset of [0, 4, 8, 16]) {
    const bytes = Buffer.from(original);
    bytes[offset] ^= 1;
    await assert.rejects(verify(bytes), /header/);
  }
  const doc = JSON.parse(original.subarray(20, 20 + original.readUInt32LE(12)));
  doc.buffers[0].uri = 'sidecar.bin';
  const body = Buffer.from(JSON.stringify(doc));
  const bad = Buffer.concat([original.subarray(0, 20), body]);
  bad.writeUInt32LE(bad.length, 8);
  bad.writeUInt32LE(body.length, 12);
  await assert.rejects(verify(bad), /external-resource/);
});

// Hold the actual fetch open until both subscribers have passed manifest reads.
// The barrier drives cancellation explicitly, independent of network timing.
async function sharedFetch(t) {
  let unblock, started, network;
  const arrived = new Promise(resolve => { started = resolve; });
  const { loadAssets, requests } = await server(t, (path, signal) => {
    if (path !== hull) return;
    network = signal;
    return new Promise((resolve, reject) => {
      unblock = () => resolve(new Response(fixture(hull)));
      signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      started();
    });
  });
  const a = controller(), b = controller();
  const first = loadAssets('moon', true, a.signal);
  const second = loadAssets('moon', true, b.signal);
  await arrived;
  await nextTurn();
  assert.equal(requests('moon/manifest.json'), 2);
  assert.equal(requests(hull), 1);
  const rejected = assert.rejects(first, { name: 'AbortError' });
  a.abort();
  await rejected;
  assert.equal(network.aborted, false);
  return { b, second, network, unblock, requests };
}

test('aborting one subscriber keeps the in-flight binary available to the other', { timeout: 5000 }, async t => {
  const { second, unblock, requests } = await sharedFetch(t);
  unblock();
  const lease = await second;
  assert.ok(lease.part('surveyor-hull'));
  assert.equal(requests(hull), 1);
  lease.dispose();
});

test('aborting the last subscriber cancels the shared network request', { timeout: 5000 }, async t => {
  const { b, second, network } = await sharedFetch(t);
  const rejected = assert.rejects(second, { name: 'AbortError' });
  b.abort();
  await rejected;
  await nextTurn();
  assert.equal(network.aborted, true);
});

test('deadline fixes the fallback choice and aborts outstanding work', async t => {
  const { limitedLoad } = await server(t);
  const parent = controller();
  let pending;
  const lease = await limitedLoad(parent.signal, signal => {
    pending = signal;
    return new Promise(() => {});
  }, 10);
  assert.equal(lease, null);
  assert.equal(pending.aborted, true);
  assert.equal(parent.signal.aborted, false);
  parent.abort();
  let invoked = false;
  assert.equal(await limitedLoad(parent.signal, () => { invoked = true; }), null);
  assert.equal(invoked, false);
});

test('a warm cache cannot bypass a changed byte count',async t=>{
  let alter=false;
  const {loadAssets}=await server(t,path=>{
    if(alter&&path==='common/manifest.json')return rewrite(path,m=>{
      m.parts.find(p=>p.id==='surveyor-hull').mobile.bytes++;
    });
  });
  const first=await loadAssets('moon',true,controller().signal);
  first.dispose();
  alter=true;
  assert.equal(await loadAssets('moon',true,controller().signal),null);
});

test('a decoder resolving after the deadline releases its lease once',async t=>{
  const {limitedLoad}=await server(t);
  let count=0, finish;
  const late=new Promise(resolve=>{finish=resolve;});
  assert.equal(await limitedLoad(controller().signal,()=>late,5),null);
  finish({dispose:()=>count++});
  await late;
  assert.equal(count,1);
});

// R11-T06. Inject a failure into a different flight-critical part for each
// arrival. Venus uses a separate view and falls back per missing instrument.
const representatives = [
  ['moon', 'common/surveyor-hull'],
  ['mars', 'common/canopy'],
  ['phobos', 'common/dock-clamp'],
  ['titan', 'common/entry-shield'],
  ['jupiter', 'common/probe-core'],
  ['venus', 'venus/venus-lander'],
];

for (const [body, target] of representatives) for (const tier of ['mobile', 'high']) {
  test('R11-T06 loader recovery / ' + body + ' / ' + tier, async t => {
    const url = target + '/' + tier + '.glb';
    const name = target.split('/')[1];
    const mode = body === 'venus' ? 'venus' : 'landing';
    const mobile = tier === 'mobile';
    const site = JSON.parse(fixture(body + '/manifest.json')).sites?.[0];
    let inject, network, parent;
    const { loadAssets, limitedLoad, requests } = await server(t, (path, signal) => {
      if (path !== url || !inject) return;
      network = signal;
      if (inject === '404') return new Response(null, { status: 404 });
      if (inject === 'corrupt') {
        const bytes = fixture(path);
        bytes[bytes.length - 1] ^= 1;
        return new Response(bytes);
      }
      if (inject === 'cancel') queueMicrotask(() => parent.abort());
      return new Promise((resolve, reject) => {
        signal.addEventListener('abort', () => reject(signal.reason), { once: true });
      });
    });

    const load = signal => loadAssets(body, mobile, signal, mode, site);
    const failures = ['404', 'corrupt', 'delay', 'cancel'];
    for (const [i, fault] of failures.entries()) await t.test(fault, async () => {
      inject = fault;
      parent = controller();
      network = null;
      const lease = await limitedLoad(parent.signal, load, fault === 'delay' ? 20 : 5000);
      await nextTurn();
      assert.equal(requests(url), i + 1, 'a failed download must not populate the cache');
      assert.ok(network);
      assert.equal(parent.signal.aborted, fault === 'cancel');
      if (fault === 'delay' || fault === 'cancel') assert.equal(network.aborted, true);
      if (body === 'venus' && ['404', 'corrupt'].includes(fault)) {
        assert.deepEqual(lease.missing, [name]);
        assert.equal(lease.part(name), null);
        assert.ok(lease.part('venus-entry'));
        lease.dispose();
        assert.equal(lease.borrowed.size, 0);
      } else {
        assert.equal(lease, null, 'fall back without exposing incomplete flight hardware');
      }
    });

    inject = null;
    parent = controller();
    const recovered = await limitedLoad(parent.signal, load, 5000);
    assert.equal(requests(url), failures.length + 1);
    assert.equal(recovered.tier, tier);
    assert.deepEqual(recovered.missing, []);
    assert.ok(recovered.part(name));
    const resources = [...recovered.borrowed];
    assert.ok(resources.length > 0);
    let disposals = 0;
    for (const resource of resources) resource.addEventListener('dispose', () => { disposals++; });
    parent.abort();
    recovered.dispose();
    assert.equal(recovered.borrowed.size, 0);
    assert.equal(disposals, resources.length);
    assert.equal(recovered.part(name), null);
  });
}
