import { resolve } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [svelte()],
  build: {
    target: 'es2022',
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        oneBitDossier: resolve(__dirname, 'demos/1bit-dossier.html'),
        detroitSynth: resolve(__dirname, 'demos/detroit-synth.html'),
        crtArchive: resolve(__dirname, 'demos/crt-archive.html'),
        htmlCanvasLab: resolve(__dirname, 'demos/html-canvas-lab.html'),
      },
    },
  },
});
