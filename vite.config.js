import { fileURLToPath } from 'node:url';
import { defineConfig, normalizePath } from 'vite';

const mountPath = normalizePath(fileURLToPath(new URL('./src/exploration/mount.tsx', import.meta.url)));
const entryUrlModule = 'virtual:exploration-entry-url';

function explorationEntryUrl() {
  let building = false;
  return {
    name: 'exploration-entry-url',
    configResolved(config) { building = config.command === 'build'; },
    resolveId(id) { if (id === entryUrlModule) return '\0' + id; },
    load(id) {
      if (id !== '\0' + entryUrlModule) return;
      if (!building) return "export default import.meta.env.BASE_URL + 'src/exploration/mount.tsx'";
      const ref = this.emitFile({ type: 'chunk', id: mountPath, preserveSignature: 'strict' });
      return 'export default import.meta.ROLLUP_FILE_URL_' + ref + ';';
    },
  };
}

// base './' keeps dist/ portable (sub-path hosting and file:// inspection)
export default defineConfig({
  base: './',
  esbuild: { jsx: 'automatic' },
  plugins: [explorationEntryUrl()],
  build: {
    target: 'es2022',
    outDir: 'dist',
    rollupOptions: {
      output: {
        // Lazy lessons must share their dependencies without importing the failed entry again.
        onlyExplicitManualChunks: true,
        manualChunks(id) { if (id === mountPath) return 'survey-entry'; },
      },
    },
  },
});
