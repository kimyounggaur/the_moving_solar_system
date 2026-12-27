import { existsSync } from 'node:fs';
import { validateSurfaceData } from './scripts/surface-terrain/validate.mjs';
import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath } from 'vite';

import { execFileSync } from 'node:child_process';

function buildMetadata() {
  let sha = process.env.VERCEL_GIT_COMMIT_SHA;
  if (!sha) {
    try { sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(); }
    catch { sha = 'dev'; }
  }
  const buildDate = new Date(process.env.SOURCE_DATE_EPOCH ? Number(process.env.SOURCE_DATE_EPOCH) * 1000 : Date.now());
  const date = new Date(buildDate.getTime() + 9 * 3600000).toISOString().slice(0, 10).replaceAll('-', '.');
  return { sha, date, id: sha + '-' + buildDate.getTime(), label: date + ' · ' + sha.slice(0, 7) };
}
const build = buildMetadata();

const entryPaths = {
  'virtual:astronomy-entry-url': './src/real-orbits/astronomy-runtime.js',
  'virtual:exploration-entry-url': './src/exploration/mount.tsx',
  'virtual:asteroid-belt-entry-url': './src/exploration/AsteroidBeltScreen.tsx',
  'virtual:jupiter-system-entry-url': './src/exploration/JupiterSystemScreen.tsx',
  'virtual:surface-entry-url': './src/surface/ui/SurfaceScreen.tsx',
  'virtual:mars-surface-entry-url': './src/surface/ui/SurfaceScreen.tsx',
  'virtual:venus-probe-entry-url': './src/exploration/venus-probe/VenusProbeScreen.tsx',
  'virtual:rulebook-entry-url': './src/rulebook/dialog.ts',
};
const absolutePaths = Object.fromEntries(Object.entries(entryPaths).map(([id, path]) =>
  [id, normalizePath(fileURLToPath(new URL(path, import.meta.url)))],
));
const mountPath = absolutePaths['virtual:exploration-entry-url'];

function explorationEntryUrl() {
  let building = false;
  return {
    name: 'retryable-entry-urls',
    configResolved(config) { building = config.command === 'build'; },
    resolveId(id) { if (Object.hasOwn(entryPaths, id)) return '\0' + id; },
    load(id) {
      if (!id.startsWith('\0')) return;
      const entry = id.slice(1);
      if (!Object.hasOwn(entryPaths, entry)) return;
      if (!building) return `export default import.meta.env.BASE_URL + ${JSON.stringify(entryPaths[entry].slice(2))}`;
      const ref = this.emitFile({ type: 'chunk', id: absolutePaths[entry], preserveSignature: 'strict' });
      return 'export default import.meta.ROLLUP_FILE_URL_' + ref + ';';
    },
  };
}

// base './' keeps dist/ portable (sub-path hosting and file:// inspection)
export default defineConfig({
  base: './',
  define: { __SOLAR_BUILD__: JSON.stringify(build) },
  esbuild: { jsx: 'automatic' },
  plugins: [explorationEntryUrl(), {
    name: 'solar-build-identity',
    async buildStart() {
      await validateSurfaceData();
      if (process.env.NODE_ENV === 'production' || (process.env.NODE_ENV !== 'test' && !existsSync('public/remaster/landing/v1/index.json'))) {
        execFileSync(process.execPath, ['scripts/landing-remaster/build-assets.mjs', '--verify'], { stdio: 'inherit' });
      }
    },
    generateBundle() {
      this.emitFile({type:'asset', fileName:'version.json', source:JSON.stringify(build)});
    },
  }],
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      output: {
        // Lazy lessons must share their dependencies without importing the failed entry again.
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          if (id === mountPath) return 'survey-entry';
          if (/\/surface\/core\/(?:(?:vehicles|terrain)\/|dust\.ts$)/.test(id)) return 'surface-physics';
        },
      },
    },
  },
});
