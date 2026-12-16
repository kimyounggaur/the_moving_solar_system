// node scripts/surface-baseline.mjs [--screens]
// To rebuild only from the original tree, install dependencies in a checkout
// of 94a900ea, then use SURFACE_BASELINE_ROOT=/path/to/checkout and --write.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const project = fileURLToPath(new URL('../', import.meta.url));
const root = resolve(process.env.SURFACE_BASELINE_ROOT || project);
const out = join(project, 'tests/surface-golden');
const write = process.argv.includes('--write');
const screens = write || process.argv.includes('--screens');
const fixtures = join(root, 'src/exploration/mars-surface');
const hashes = {
  'drive.ts': 'd8bda58263eb1dce209ad45dab3d32beedabd27a185d28519ca6aa21af79268a',
  'terrain.ts': 'ead2c34cdeb9e67ee17b6d291994b5169238697285693e6e03838f020cabd92b',
  'instruments.ts': 'd72de5ddd0f45d9280a078ad61c88fde7fee6ff0d43ecae431732e16ed7be8af',
  'storage.ts': 'a7b332bf42454ce7668c5d7c7ea3a8129e861f9bddcea749f33fd503dabb6446',
  'scene.ts': '6bc8c9296e27fd7dc43c75f0da519f908162874bfafcac2aaec38ff0a36fe719',
  'SurfaceScreen.tsx': 'ec7dc5fac4cd7d79f79b279012538bb67fbb00bb3cfc2bc20503c81d26d8a582',
};
if (write) {
  for (const [file, expected] of Object.entries(hashes)) {
    const bytes = await readFile(join(fixtures, file));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected,
      'Refusing to replace the reference with a changed ' + file);
  }
}

const html = `<!DOCTYPE html><html lang="ko"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <link rel="icon" href="data:,"></head><body>
  <div id="app"></div><script type="module">
    import { createElement } from 'react';
    import { createRoot } from 'react-dom/client';
    import { DEFAULT_SETTINGS } from '/src/exploration/catalog.ts';
    import SurfaceScreen from '/src/exploration/mars-surface/SurfaceScreen.tsx';
    createRoot(document.getElementById('app')).render(createElement(SurfaceScreen, {
      world: {bodyId:'mars', available:true}, settings: DEFAULT_SETTINGS, onBack() {}
    }));
  </script></body></html>`;
const replay = await readFile(join(out, 'replay.ts'), 'utf8');
const server = await createServer({
  root, configFile: false, logLevel: 'error', esbuild: { jsx: 'automatic' },
  cacheDir: 'node_modules/.vite-surface-baseline',
  server: { host: '127.0.0.1', port: 0, hmr: false },
  optimizeDeps: { noDiscovery: true, include: screens ? ['react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom/client'] : [] },
  plugins: [{
    name: 'surface-golden-harness',
    resolveId(id) { if (id === '/replay.ts') return join(root, 'tests/surface-golden/replay.ts'); },
    load(id) { if (id === join(root, 'tests/surface-golden/replay.ts')) return replay; },
    configureServer(dev) {
      dev.middlewares.use(async (req, res, next) => {
        if (req.url !== '/baseline.html') return next();
        try {
          res.setHeader('Content-Type', 'text/html');
          res.end(await dev.transformIndexHtml(req.url, html));
        } catch (error) { next(error); }
      });
    },
  }],
});

async function capture() {
  const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_MODULE || 'playwright-core');
  const { default: sharp } = await import('sharp');
  await server.listen();
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_EXECUTABLE || '/tmp/chromium',
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    for (const [width, height] of [[390, 844], [844, 390], [1280, 820], [1920, 1080]]) {
      const page = await browser.newPage({
        viewport: { width, height }, deviceScaleFactor: 1, hasTouch: width < 900, locale: 'ko-KR',
      });
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      page.on('response', response => { if (response.status() >= 400) errors.push(response.url()); });
      page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
      await page.goto(server.resolvedUrls.local[0] + 'baseline.html');
      try {
        await page.getByTestId('surface-start').click({ timeout: 12000 });
        await page.locator('[data-testid="surface-screen"][data-ready="true"][data-mode="3d"]').waitFor();
      } catch (error) {
        console.error(errors, await page.locator('body').innerText());
        throw error;
      }
      await page.evaluate(async () => {
        await document.fonts.ready;
        await new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
      });
      assert.deepEqual(errors, []);
      const file = join(out, 'mars-' + width + 'x' + height + '.webp');
      const image = await sharp(await page.screenshot({ animations: 'disabled' })).webp({ quality: 88 }).toBuffer();
      if (write) await writeFile(file, image);
      else {
        const [a, b] = await Promise.all([file, image].map(input => sharp(input).removeAlpha().raw().toBuffer()));
        assert.equal(a.length, b.length);
        let different = 0;
        for (let i = 0; i < a.length; i += 3) {
          if (Math.max(...[0, 1, 2].map(c => Math.abs(a[i+c] - b[i+c]))) > 24) different++;
        }
        const ratio = different / (width * height);
        console.log(width + '×' + height, (ratio * 100).toFixed(3) + '% changed');
        assert.ok(ratio <= 0.015, 'Inspect the Mars scene, framing, controls and navigation markers');
      }
      await page.close();
    }
  } finally { await browser.close(); }
}

try {
  const reference = await server.ssrLoadModule('/replay.ts');
  const results = { drive: await reference.drivePath(), radar: reference.radarSection(), evidence: reference.evidenceChecks() };
  assert.equal(results.drive.steps, 2400);
  assert.equal(results.radar.complete, true);
  for (const [name, value] of Object.entries(results)) {
    const path = join(out, name + '.json');
    if (write) await writeFile(path, JSON.stringify(value) + '\n');
    else assert.deepEqual(value, JSON.parse(await readFile(path, 'utf8')));
    console.log(name, write ? 'recorded' : 'matches R0');
  }
  if (screens) await capture();
} finally { await server.close(); }
