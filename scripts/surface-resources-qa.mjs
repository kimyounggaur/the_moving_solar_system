// Run from the repository root. QA_URL must point to Vite dev (this check
// imports the source modules). Without QA_URL, start and stop a local server.
// CHROMIUM_EXECUTABLE=/path/to/chromium node scripts/surface-resources-qa.mjs
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createServer } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
const out = process.env.QA_OUTPUT_DIR || '/tmp/surface-resources-qa';
const server = process.env.QA_URL ? null : await createServer({
  server: { host: '127.0.0.1', port: 4380, hmr: false, watch: null },
  cacheDir: 'node_modules/.vite-surface-resources-qa',
  optimizeDeps: { noDiscovery: true, include: ['three', 'three/addons/utils/BufferGeometryUtils.js'] },
});

let browser;
try {
  await server?.listen();
  const fixture = new URL('./surface-resources-qa.html', process.env.QA_URL ?? server.resolvedUrls.local[0]);
  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
    args: ['--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  const page = await browser.newPage({ viewport: { width: 760, height: 460 } });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text().slice(0,300)); });
  page.on('response', response => {
    if (response.status() >= 400) errors.push(response.status() + ' ' + new URL(response.url()).pathname);
  });

  // Keep the main flight renderer out of these counts. This is a standalone
  // shared-stage test, including both Mars sites, not a Perseverance GLB test.
  await page.route(fixture.href, route => route.fulfill({
    contentType: 'text/html',
    body: '<!doctype html><title>Surface resources</title><style>body{margin:0}canvas{display:block;width:100vw;height:100vh}</style>',
  }));
  await page.goto(fixture.href);
  const results = await page.evaluate(async () => {
    const [{createSurfaceStage}, {SURFACE_CARDS}, {newVehicle}, {loadTerrain}] = await Promise.all([
      import('./src/surface/stage/surface-stage.ts'),
      import('./src/surface/cards/index.ts'),
      import('./src/surface/core/vehicles/state.ts'),
      import('./src/surface/core/terrain/source.ts'),
    ]);
    const nextPaint = () => new Promise(resolve => requestAnimationFrame(resolve));
    function measure(gl) {
      const kinds = ['Program', 'Texture', 'Buffer', 'VertexArray', 'Renderbuffer', 'Framebuffer'];
      const handles = new Map();
      for (const kind of kinds) {
        const objects = new Set();
        handles.set(kind, objects);
        const create = gl['create'+kind].bind(gl);
        gl['create'+kind] = (...args) => {
          const resource = create(...args);
          if (resource) objects.add(resource);
          return resource;
        };
      }
      // Count live handles, not just calls to delete*. WebGL also releases
      // the renderer's default textures and framebuffers on context loss.
      return () => Object.fromEntries(Array.from(handles, ([kind, objects]) =>
        [kind, [...objects].filter(object => gl['is'+kind](object)).length]));
    }

    const results = [];
    for (const card of SURFACE_CARDS) for (const site of card.sites) {
      const terrain = await loadTerrain(card, site);
      const canvas = document.body.appendChild(document.createElement('canvas'));
      const gl = canvas.getContext('webgl2');
      if (!gl) throw Error('This test requires a working WebGL2 context.');
      const count = measure(gl);
      const stage = createSurfaceStage(canvas, {
        reducedMotion: false,
        onFallback: message => { throw Error(site.id+' '+message); },
      });
      const {x,z} = site.spawn;
      const state = newVehicle({...site.spawn, y: terrain.height(x,z)});
      let before, quality;
      try {
        stage.mount(card,site,terrain,card.families[0]);
        stage.frame(1/60, {state, view: 'chase'});
        await nextPaint();
        stage.frame(1/60, {state, view: site.skyFeature ? 'sky' : 'side'});
        before = count();
        quality = stage.quality;
      } finally {
        stage.dispose();
      }
      // The stage defers context loss one paint for synchronous React remounts.
      await nextPaint();
      await nextPaint();
      results.push({
        body:card.bodyId, site:site.id, quality, terrain:terrain.provenance.kind,
        before, after:count(), released:gl.isContextLost(), canvases:document.querySelectorAll('canvas').length,
      });
      canvas.remove();
    }
    return results;
  });

  await mkdir(out,{recursive:true});
  await writeFile(join(out,'resources.json'),JSON.stringify({browser:browser.version(),results,errors},null,2)+'\n');
  assert.deepEqual(errors, []);
  assert.equal(results.length, 20, 'Expected 20 classroom sites');
  assert.equal(new Set(results.map(row=>row.site)).size, results.length);
  for (const row of results) {
    assert.notEqual(row.quality,'flat',row.site+' unexpectedly used 2D');
    assert.ok(row.before.Program && row.before.Buffer && row.before.Texture, row.site+' did not render');
    assert.ok(row.released,row.site+' retained its WebGL context');
    assert.equal(row.canvases,1,row.site+' left an extra canvas');
    for (const [kind,n] of Object.entries(row.after)) assert.equal(n,0,row.site+' retained '+kind);
  }
  for (const site of ['apollo11','jezero-real']) {
    assert.equal(results.find(row=>row.site===site)?.terrain,'mixed',site+' failed to load elevation');
  }
  console.log(results.length+' surface mounts passed. No live WebGL resources after disposal.');
} finally {
  await browser?.close();
  await server?.close();
}
