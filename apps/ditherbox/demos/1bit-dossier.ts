import type { ProjectData } from '@anaspect/ditherbox-engine';
import projectJson from './projects/1bit-parallax.ditherbox.json';
import { mountDemoLoop } from './shared';

interface MonitorPalette {
  id: string;
  label: string;
  shadow: string;
  highlight: string;
  pageBg: string;
  pageInk: string;
  pageCard: string;
}

const MONITOR_PALETTES: MonitorPalette[] = [
  {
    id: 'mac-1bit',
    label: 'MACINTOSH',
    shadow: '#111111',
    highlight: '#EFE9DB',
    pageBg: '#ECE6D8',
    pageInk: '#111111',
    pageCard: '#F7F2E7',
  },
  {
    id: 'ibm-8503',
    label: 'IBM 8503',
    shadow: '#16161C',
    highlight: '#DFE7F5',
    pageBg: '#DFE7F5',
    pageInk: '#16161C',
    pageCard: '#EDF2FA',
  },
  {
    id: 'zenith-p39',
    label: 'ZENITH P39',
    shadow: '#051A0C',
    highlight: '#70FF9D',
    pageBg: '#061B0E',
    pageInk: '#70FF9D',
    pageCard: '#0B2816',
  },
  {
    id: 'amber-lcd',
    label: 'AMBER 3000',
    shadow: '#1A0F03',
    highlight: '#FFB444',
    pageBg: '#1D1105',
    pageInk: '#FFB444',
    pageCard: '#2B1A08',
  },
];

const canvas = document.getElementById('stage-canvas') as HTMLCanvasElement;
const statusEl = document.getElementById('status-readout')!;
const palGrid = document.getElementById('palette-grid')!;
const matrixTabs = document.getElementById('matrix-tabs')!;
const pixelRange = document.getElementById('pixel-range') as HTMLInputElement;
const pixelVal = document.getElementById('pixel-val')!;
const biasRange = document.getElementById('bias-range') as HTMLInputElement;
const biasVal = document.getElementById('bias-val')!;
const apiSnippetEl = document.getElementById('api-snippet')!;

let currentPalette = MONITOR_PALETTES[0]!;
let currentMatrix = 8;
let currentPixelSize = 4;
let targetScroll = 0;
let smoothScroll = 0;
let spinDeg = 0;

function sampleScrollProgress(): void {
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  targetScroll = Math.max(0, Math.min(1, window.scrollY / maxScroll));
}
window.addEventListener('scroll', sampleScrollProgress, { passive: true });
window.addEventListener('resize', sampleScrollProgress, { passive: true });
sampleScrollProgress();

const { engine } = mountDemoLoop(
  canvas,
  projectJson as unknown as ProjectData,
  (dt, eng) => {
    smoothScroll += (targetScroll - smoothScroll) * Math.min(1, dt * 10);
    spinDeg = (spinDeg + dt * 7) % 360;

    const s = smoothScroll - 0.5;
    const ringsY = s * -150;
    const compassY = -115 + s * -260;
    const compassRot = (spinDeg + smoothScroll * 165) % 360;
    const titleY = 260 + s * 190;
    const stampY = -450 + s * 85;

    eng.update('layers.#lyr-rings.transform.y', ringsY, { silent: true });
    eng.update('layers.#lyr-compass.transform.y', compassY, { silent: true });
    eng.update('layers.#lyr-compass.transform.rotation', compassRot, { silent: true });
    eng.update('layers.#lyr-title.transform.y', titleY, { silent: true });
    eng.update('layers.#lyr-stamp.transform.y', stampY, { silent: true });

    updateReadout(compassY, titleY);
  }
);

function updateReadout(compassY = -115, titleY = 260): void {
  statusEl.textContent = `SCROLL ${Math.round(smoothScroll * 100)}% · ${currentPalette.label} · ${currentMatrix}×${currentMatrix}`;
  apiSnippetEl.textContent =
`import json from './1bit-parallax.ditherbox.json';
engine.load(json);

// Scroll parallax (${Math.round(smoothScroll * 100)}%)
engine.update('layers.#lyr-compass.transform.y', ${Math.round(compassY)});
engine.update('layers.#lyr-title.transform.y', ${Math.round(titleY)});
engine.update('layers.#lyr-quantize.effects.#fx-bayer.params.matrixSize', ${currentMatrix});
engine.update('layers.#lyr-quantize.effects.#fx-bayer.params.pixelSize', ${currentPixelSize});`;
}

function applyPalette(pal: MonitorPalette): void {
  currentPalette = pal;
  document.documentElement.style.setProperty('--bg', pal.pageBg);
  document.documentElement.style.setProperty('--ink', pal.pageInk);
  document.documentElement.style.setProperty('--card', pal.pageCard);

  engine.update('layers.#lyr-quantize.effects.#fx-bayer.params.shadowColor', pal.shadow);
  engine.update('layers.#lyr-quantize.effects.#fx-bayer.params.highlightColor', pal.highlight);

  palGrid.querySelectorAll<HTMLButtonElement>('.pal-btn').forEach((btn) => {
    btn.setAttribute('aria-pressed', btn.dataset.id === pal.id ? 'true' : 'false');
  });
  updateReadout();
}

for (const pal of MONITOR_PALETTES) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'pal-btn';
  btn.dataset.id = pal.id;
  btn.setAttribute('aria-pressed', pal.id === currentPalette.id ? 'true' : 'false');
  btn.innerHTML = `
    <span>${pal.label}</span>
    <span class="swatch-pair">
      <span style="background:${pal.shadow}"></span>
      <span style="background:${pal.highlight}"></span>
    </span>
  `;
  btn.addEventListener('click', () => applyPalette(pal));
  palGrid.appendChild(btn);
}

matrixTabs.querySelectorAll<HTMLButtonElement>('.mat-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const size = Number(btn.dataset.size || 8);
    currentMatrix = size;
    engine.update('layers.#lyr-quantize.effects.#fx-bayer.params.matrixSize', size);
    matrixTabs.querySelectorAll<HTMLButtonElement>('.mat-btn').forEach((b) => {
      b.setAttribute('aria-pressed', b === btn ? 'true' : 'false');
    });
    updateReadout();
  });
});

pixelRange.addEventListener('input', () => {
  const val = Number(pixelRange.value);
  currentPixelSize = val;
  pixelVal.textContent = `${val}px`;
  engine.update('layers.#lyr-quantize.effects.#fx-bayer.params.pixelSize', val);
  updateReadout();
});

biasRange.addEventListener('input', () => {
  const val = Number(biasRange.value);
  biasVal.textContent = val.toFixed(2);
  engine.update('layers.#lyr-quantize.effects.#fx-bayer.params.bias', val);
});

updateReadout();
