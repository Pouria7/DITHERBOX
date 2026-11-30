export interface DemoPageMeta {
  href: string;
  label: string;
  description: string;
}

export const GITHUB_PROFILE_URL = 'https://github.com/Pouria7';
export const REPO_URL = 'https://github.com/Pouria7/DITHERBOX';
export const ENGINE_README_URL =
  'https://github.com/Pouria7/DITHERBOX/blob/main/packages/engine/README.md';
export const MCP_README_URL =
  'https://github.com/Pouria7/DITHERBOX/blob/main/packages/mcp/README.md';

export const DEMO_PAGES: DemoPageMeta[] = [
  {
    href: '/demos/1bit-dossier.html',
    label: '01 · 1-BIT PARALLAX',
    description: 'Scroll-driven layer parallax via engine.update()',
  },
  {
    href: '/demos/detroit-synth.html',
    label: '02 · 313 MP3 SLEEVE',
    description: '60fps Web Audio FFT modulation on @anaspect/ditherbox-engine',
  },
  {
    href: '/demos/crt-archive.html',
    label: '03 · CRT MOUSE LOOK',
    description: 'Interactive Mask Group spotlight & engine.apply(ops)',
  },
  {
    href: '/demos/html-canvas-lab.html',
    label: '04 · HTML-IN-CANVAS (BETA)',
    description: 'Interactive live DOM elements bound via bindElement()',
  },
];
