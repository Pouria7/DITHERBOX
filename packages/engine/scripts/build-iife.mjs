import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'dist/ditherbox-engine.iife.min.js',
  bundle: true,
  minify: true,
  platform: 'browser',
  format: 'iife',
  globalName: 'DitherboxEngine',
  target: 'es2022',
  sourcemap: false,
  logLevel: 'silent',
});
