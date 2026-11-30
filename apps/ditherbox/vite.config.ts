import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [svelte()],
  resolve: {
    alias: {
      '@anaspect/ditherbox-engine': resolve(import.meta.dirname, '../../packages/engine/src/index.ts'),
    },
  },
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        oneBitDossier: resolve(import.meta.dirname, 'demos/1bit-dossier.html'),
        detroitSynth: resolve(import.meta.dirname, 'demos/detroit-synth.html'),
        crtArchive: resolve(import.meta.dirname, 'demos/crt-archive.html'),
        htmlCanvasLab: resolve(import.meta.dirname, 'demos/html-canvas-lab.html'),
      },
    },
  },
});
