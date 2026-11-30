import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const scriptDir = dirname(fileURLToPath(import.meta.url));
const appDir = resolve(scriptDir, '..');
const engineEntry = resolve(appDir, '../../packages/engine/src/index.ts');
const outDir = resolve(appDir, 'public/vendor');

await build({
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  build: {
    outDir,
    emptyOutDir: false,
    minify: true,
    sourcemap: false,
    target: 'es2022',
    lib: {
      entry: engineEntry,
      name: 'DitherboxEngine',
      formats: ['iife'],
      fileName: () => 'ditherbox-engine.iife.min.js',
    },
  },
});
