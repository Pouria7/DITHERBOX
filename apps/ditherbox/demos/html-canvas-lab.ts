import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/700.css';

import {
  createBlankProject,
  createEffectInstance,
  createEngine,
  createGeneratorLayer,
  createHtmlLayer,
  type EffectInstance,
  type PatchOp,
} from '@ditherbox/engine';
import { createDemoAssets, downloadBlob } from './shared';

type FxPresetKey = 'clean' | 'rgb-split' | 'halftone' | 'bayer-dither' | 'scanlines';

interface AccentTheme {
  name: string;
  tileA: string;
  tileB: string;
  tileC: string;
  pillBg: string;
}

const ACCENTS: AccentTheme[] = [
  {
    name: 'INDIGO',
    tileA: '#4F46E5',
    tileB: '#0891B2',
    tileC: '#E11D48',
    pillBg: 'rgba(99, 102, 241, 0.25)',
  },
  {
    name: 'EMERALD',
    tileA: '#059669',
    tileB: '#2563EB',
    tileC: '#D97706',
    pillBg: 'rgba(16, 185, 129, 0.25)',
  },
  {
    name: 'VIOLET',
    tileA: '#7C3AED',
    tileB: '#DB2777',
    tileC: '#0D9488',
    pillBg: 'rgba(139, 92, 246, 0.25)',
  },
];

const HEADLINES = [
  'Realtime DOM Compositing',
  'Native WebGL2 HTML Slot',
  'Bind Once, Shader Everything',
];

let pulseCount = 42;
let accentIndex = 0;
let headlineIndex = 0;
let activePreset: FxPresetKey = 'clean';
let intensityNorm = 0.55;

const canvas = document.getElementById('dither-canvas') as HTMLCanvasElement;
const widgetEl = document.getElementById('hero-widget') as HTMLDivElement;
const supportBadge = document.getElementById('support-badge') as HTMLDivElement;
const fxPillsEl = document.getElementById('fx-pills') as HTMLDivElement;
const intensityInput = document.getElementById('fx-intensity') as HTMLInputElement;
const intensityValEl = document.getElementById('fx-intensity-val') as HTMLSpanElement;
const codeSnippetEl = document.getElementById('code-snippet') as HTMLPreElement;

const wStatusEl = document.getElementById('w-status') as HTMLSpanElement;
const wHeadingEl = document.getElementById('w-heading') as HTMLHeadingElement;
const tile1El = document.getElementById('tile-1') as HTMLDivElement;
const tile2El = document.getElementById('tile-2') as HTMLDivElement;
const tile3El = document.getElementById('tile-3') as HTMLDivElement;
const tileCountEl = document.getElementById('tile-count') as HTMLElement;
const tileModeEl = document.getElementById('tile-mode') as HTMLElement;

// Build a clean lightweight project containing one HtmlLayer bound to 'hero-widget'
const project = createBlankProject(1000, 640, false);
project.name = 'HTML-in-Canvas Web Showcase';
project.backgroundColor = '#050811';

const bgGlow = createGeneratorLayer(
  'radial-gradient',
  {
    gradient: [
      { pos: 0, color: '#141E3A' },
      { pos: 0.6, color: '#090F20' },
      { pos: 1, color: '#050811' },
    ],
    center: { x: 0.5, y: 0.45 },
    radius: 0.85,
  },
  'Ambient Backdrop'
);
bgGlow.id = 'lyr-bg';

const htmlLayer = createHtmlLayer({
  id: 'html-slot',
  name: 'Hero DOM Widget',
  elementId: 'hero-widget',
  width: 820,
  height: 440,
  fitMode: 'contain',
});

project.layers = [htmlLayer, bgGlow];

// Fallback 2D canvas mirror used cleanly when Chromium's experimental HTML-in-Canvas flag is disabled
const fallbackCanvas = document.createElement('canvas');
fallbackCanvas.width = 820;
fallbackCanvas.height = 440;

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function renderWidgetFallback(): HTMLCanvasElement {
  const ctx = fallbackCanvas.getContext('2d');
  if (!ctx) return fallbackCanvas;

  const w = fallbackCanvas.width;
  const h = fallbackCanvas.height;
  const theme = ACCENTS[accentIndex]!;
  const pad = 32;

  ctx.clearRect(0, 0, w, h);

  const grad = ctx.createLinearGradient(0, 0, w, h);
  grad.addColorStop(0, '#1E293B');
  grad.addColorStop(1, '#0F172A');
  drawRoundRect(ctx, 2, 2, w - 4, h - 4, 22);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  ctx.stroke();

  // Top badges
  ctx.font = '700 13px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';

  drawRoundRect(ctx, pad, pad, 198, 28, 14);
  ctx.fillStyle = theme.pillBg;
  ctx.fill();
  ctx.fillStyle = '#E0E7FF';
  ctx.fillText('#hero-widget · DOM', pad + 16, pad + 14);

  drawRoundRect(ctx, w - pad - 166, pad, 166, 28, 14);
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fill();
  ctx.fillStyle = '#E2E8F0';
  ctx.fillText(`ACCENT: ${theme.name}`, w - pad - 150, pad + 14);

  // Headline & subtitle
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(HEADLINES[headlineIndex]!, pad, pad + 48);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('Real HTML cards & typography routed straight into @ditherbox/engine shaders.', pad, pad + 96);

  // Three colored div cards
  const tilesY = pad + 144;
  const tilesH = h - tilesY - pad;
  const gap = 16;
  const tileW = (w - pad * 2 - gap * 2) / 3;
  const presetLabels: Record<FxPresetKey, string> = {
    clean: 'Clean',
    'rgb-split': 'RGB Split',
    halftone: 'Halftone',
    'bayer-dither': '1-Bit',
    scanlines: 'CRT Lines',
  };
  const tiles = [
    { bg: theme.tileA, label: 'DIV 01 · PULSE', value: `${pulseCount} Hits` },
    { bg: theme.tileB, label: 'DIV 02 · SHADER', value: presetLabels[activePreset] },
    { bg: theme.tileC, label: 'DIV 03 · PIPELINE', value: 'WebGL2 Pass' },
  ];

  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]!;
    const tx = pad + i * (tileW + gap);
    drawRoundRect(ctx, tx, tilesY, tileW, tilesH, 16);
    ctx.fillStyle = t.bg;
    ctx.fill();

    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.font = '700 12px "JetBrains Mono", monospace';
    ctx.fillText(t.label, tx + 18, tilesY + 20);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 25px system-ui, -apple-system, sans-serif';
    ctx.fillText(t.value, tx + 18, tilesY + tilesH - 48);
  }

  return fallbackCanvas;
}

const engine = createEngine({
  canvas,
  assets: createDemoAssets(),
  initialProject: project,
});

engine.bindElement('hero-widget', widgetEl, {
  fallbackSource: renderWidgetFallback,
});

const support = engine.getHtmlInCanvasSupport();
if (support.supported) {
  supportBadge.classList.add('is-native');
  supportBadge.textContent = `Native Chromium HTML-in-Canvas active (${support.webgl ? 'WebGL' : '2D'})`;
} else {
  supportBadge.classList.add('is-fallback');
  supportBadge.textContent = 'Fallback Mirror active · Enable chrome://flags/#canvas-draw-element for native DOM upload';
}

function buildEffectForPreset(preset: FxPresetKey, intensity: number): EffectInstance[] {
  if (preset === 'clean') return [];
  if (preset === 'rgb-split') {
    const fx = createEffectInstance('rgb-split', {
      distance: Math.round((2 + intensity * 26) * 10) / 10,
      angle: 14,
      radial: true,
    });
    fx.id = 'fx-active';
    return [fx];
  }
  if (preset === 'halftone') {
    const fx = createEffectInstance('halftone', {
      shape: 0,
      frequency: Math.round(95 - intensity * 55),
      angle: 28,
      contrast: 1.15 + intensity * 0.45,
      colorMode: 1,
      inkColor: '#0F172A',
      paperColor: '#F8FAFC',
    });
    fx.id = 'fx-active';
    return [fx];
  }
  if (preset === 'bayer-dither') {
    const fx = createEffectInstance('bayer-dither', {
      matrixSize: 8,
      pixelSize: Math.max(1, Math.round(1 + intensity * 5)),
      mode: 0,
      levels: 2,
      spread: 0.7 + intensity * 0.6,
      bias: 0,
      shadowColor: '#070B19',
      highlightColor: '#67E8F9',
    });
    fx.id = 'fx-active';
    return [fx];
  }
  const fx = createEffectInstance('scanlines', {
    density: Math.max(3, Math.round(10 - intensity * 6)),
    strength: Math.round((0.15 + intensity * 0.6) * 100) / 100,
    duty: 0.5,
    vertical: false,
    rollSpeed: 0,
  });
  fx.id = 'fx-active';
  return [fx];
}

let renderQueued = false;
function scheduleRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    if (engine.isDirty()) {
      engine.renderFrame();
    }
  });
}

function syncWidgetDom(): void {
  const theme = ACCENTS[accentIndex]!;
  wStatusEl.textContent = `ACCENT: ${theme.name}`;
  wHeadingEl.textContent = HEADLINES[headlineIndex]!;
  tile1El.style.background = theme.tileA;
  tile2El.style.background = theme.tileB;
  tile3El.style.background = theme.tileC;
  tileCountEl.textContent = `${pulseCount} Hits`;
  const labels: Record<FxPresetKey, string> = {
    clean: 'Clean',
    'rgb-split': 'RGB Split',
    halftone: 'Halftone',
    'bayer-dither': '1-Bit',
    scanlines: 'CRT Lines',
  };
  tileModeEl.textContent = labels[activePreset];
  engine.markElementDirty('hero-widget');
  scheduleRender();
}

function updateCodePreview(): void {
  const fxLine =
    activePreset === 'clean'
      ? `engine.apply([{ op: 'replace', path: 'layers.#html-slot.effects', value: [] }]);`
      : `// Active shader: '${activePreset}' @ ${Math.round(intensityNorm * 100)}%\nengine.update('layers.#html-slot.effects.#fx-active.params', ...);`;
  codeSnippetEl.textContent = [
    `const engine = createEngine({ canvas, assets });`,
    `engine.load(exportedProjectJson);`,
    ``,
    `// Bind live DOM child inside <canvas content="drawable">`,
    `engine.bindElement('hero-widget', document.getElementById('hero-widget'), {`,
    `  fallbackSource: renderWidgetFallback,`,
    `});`,
    ``,
    `canvas.addEventListener('paint', () => {`,
    `  engine.markElementDirty('hero-widget');`,
    `  engine.renderFrame();`,
    `});`,
    ``,
    fxLine,
  ].join('\n');
}

function applyPreset(nextPreset: FxPresetKey): void {
  activePreset = nextPreset;
  const fxList = buildEffectForPreset(activePreset, intensityNorm);
  const ops: PatchOp[] = [
    { op: 'replace', path: 'layers.#html-slot.effects', value: fxList },
  ];
  engine.apply(ops);
  syncWidgetDom();
  updateCodePreview();
}

fxPillsEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-fx]');
  if (!btn) return;
  const fx = btn.dataset.fx as FxPresetKey;
  for (const el of fxPillsEl.querySelectorAll('.pill-btn')) {
    el.classList.toggle('active', el === btn);
  }
  applyPreset(fx);
});

intensityInput.addEventListener('input', () => {
  const pct = Number(intensityInput.value);
  intensityNorm = pct / 100;
  intensityValEl.textContent = `${pct}%`;

  const nextEffects = buildEffectForPreset(activePreset, intensityNorm);
  if (nextEffects.length > 0) {
    engine.update('layers.#html-slot.effects.#fx-active.params', nextEffects[0]!.params, {
      silent: true,
    });
    scheduleRender();
    updateCodePreview();
  }
});

document.getElementById('btn-pulse')?.addEventListener('click', () => {
  pulseCount += 1;
  syncWidgetDom();
});

document.getElementById('btn-accent')?.addEventListener('click', () => {
  accentIndex = (accentIndex + 1) % ACCENTS.length;
  syncWidgetDom();
});

document.getElementById('btn-title')?.addEventListener('click', () => {
  headlineIndex = (headlineIndex + 1) % HEADLINES.length;
  syncWidgetDom();
});

document.getElementById('btn-export')?.addEventListener('click', async () => {
  const blob = await engine.toBlob({ format: 'image/png' });
  downloadBlob(blob, 'html-in-canvas-demo.png');
});

// Chromium HTML-in-Canvas fires 'paint' when layoutsubtree children repaint
canvas.addEventListener('paint', () => {
  engine.markElementDirty('hero-widget');
  scheduleRender();
});

syncWidgetDom();
updateCodePreview();
engine.renderFrame();
