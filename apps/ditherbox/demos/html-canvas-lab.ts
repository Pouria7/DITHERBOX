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
} from '@anaspect/ditherbox-engine';
import { createDemoAssets, downloadBlob } from './shared';

type FxPresetKey = 'clean' | 'rgb-split' | 'halftone' | 'bayer-dither' | 'scanlines';
type InteractiveRegion = 'tile-1' | 'tile-2' | 'tile-3' | 'toggle-fx' | 'link-studio' | null;

interface AccentTheme {
  name: string;
  label: string;
  tileA: string;
  tileAHover: string;
  tileB: string;
  tileBHover: string;
  tileC: string;
  tileCHover: string;
  pillBg: string;
}

const ACCENTS: AccentTheme[] = [
  {
    name: 'INDIGO',
    label: 'Indigo',
    tileA: '#4F46E5',
    tileAHover: '#6366F1',
    tileB: '#0891B2',
    tileBHover: '#06B6D4',
    tileC: '#E11D48',
    tileCHover: '#F43F5E',
    pillBg: 'rgba(99, 102, 241, 0.25)',
  },
  {
    name: 'EMERALD',
    label: 'Emerald',
    tileA: '#059669',
    tileAHover: '#10B981',
    tileB: '#2563EB',
    tileBHover: '#3B82F6',
    tileC: '#D97706',
    tileCHover: '#F59E0B',
    pillBg: 'rgba(16, 185, 129, 0.25)',
  },
  {
    name: 'VIOLET',
    label: 'Violet',
    tileA: '#7C3AED',
    tileAHover: '#8B5CF6',
    tileB: '#DB2777',
    tileBHover: '#EC4899',
    tileC: '#0D9488',
    tileCHover: '#14B8A6',
    pillBg: 'rgba(139, 92, 246, 0.25)',
  },
];

const PRESET_ORDER: FxPresetKey[] = ['clean', 'rgb-split', 'halftone', 'bayer-dither', 'scanlines'];
const PRESET_LABELS: Record<FxPresetKey, string> = {
  clean: 'Clean',
  'rgb-split': 'RGB Split',
  halftone: 'Halftone',
  'bayer-dither': '1-Bit',
  scanlines: 'CRT Lines',
};

const HEADLINES = [
  'Realtime DOM Compositing',
  'Native WebGL2 HTML Slot',
  'Bind Once, Shader Everything',
];

const CANVAS_W = 1000;
const CANVAS_H = 640;
const SLOT_W = 820;
const SLOT_H = 440;
const SLOT_X = (CANVAS_W - SLOT_W) * 0.5; // 90
const SLOT_Y = (CANVAS_H - SLOT_H) * 0.5; // 100
const PAD = 32;

interface HitRect {
  region: Exclude<InteractiveRegion, null>;
  x: number;
  y: number;
  w: number;
  h: number;
}

const TILE_Y = PAD + 148;
const TILE_H = SLOT_H - TILE_Y - PAD;
const TILE_GAP = 16;
const TILE_W = (SLOT_W - PAD * 2 - TILE_GAP * 2) / 3;

// Hit regions in widget-local coordinates (0..820, 0..440)
const WIDGET_HIT_RECTS: HitRect[] = [
  { region: 'toggle-fx', x: SLOT_W - PAD - 270, y: PAD, w: 108, h: 30 },
  { region: 'link-studio', x: SLOT_W - PAD - 150, y: PAD, w: 150, h: 30 },
  { region: 'tile-1', x: PAD, y: TILE_Y, w: TILE_W, h: TILE_H },
  { region: 'tile-2', x: PAD + (TILE_W + TILE_GAP), y: TILE_Y, w: TILE_W, h: TILE_H },
  { region: 'tile-3', x: PAD + 2 * (TILE_W + TILE_GAP), y: TILE_Y, w: TILE_W, h: TILE_H },
];

let pulseCount = 42;
let accentIndex = 0;
let headlineIndex = 0;
let activePreset: FxPresetKey = 'rgb-split';
let fxEnabled = true;
let intensityNorm = 0.45;
let hoveredRegion: InteractiveRegion = null;

const canvas = document.getElementById('dither-canvas') as HTMLCanvasElement;
const widgetEl = document.getElementById('hero-widget') as HTMLDivElement;
const supportBadge = document.getElementById('support-badge') as HTMLDivElement;
const hoverReadout = document.getElementById('hover-readout') as HTMLSpanElement;
const fxPillsEl = document.getElementById('fx-pills') as HTMLDivElement;
const intensityInput = document.getElementById('fx-intensity') as HTMLInputElement;
const intensityValEl = document.getElementById('fx-intensity-val') as HTMLSpanElement;
const codeSnippetEl = document.getElementById('code-snippet') as HTMLPreElement;

const wFxToggleEl = document.getElementById('w-fx-toggle') as HTMLButtonElement;
const wStudioLinkEl = document.getElementById('w-studio-link') as HTMLAnchorElement;
const wHeadingEl = document.getElementById('w-heading') as HTMLHeadingElement;
const tile1El = document.getElementById('tile-1') as HTMLButtonElement;
const tile2El = document.getElementById('tile-2') as HTMLButtonElement;
const tile3El = document.getElementById('tile-3') as HTMLButtonElement;
const tileCountEl = document.getElementById('tile-count') as HTMLElement;
const tileModeEl = document.getElementById('tile-mode') as HTMLElement;
const tileThemeEl = document.getElementById('tile-theme') as HTMLElement;

const project = createBlankProject(CANVAS_W, CANVAS_H, false);
project.name = 'Interactive HTML-in-Canvas Showcase';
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
  width: SLOT_W,
  height: SLOT_H,
  fitMode: 'contain',
});

project.layers = [htmlLayer, bgGlow];

const fallbackCanvas = document.createElement('canvas');
fallbackCanvas.width = SLOT_W;
fallbackCanvas.height = SLOT_H;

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

  const theme = ACCENTS[accentIndex]!;

  ctx.clearRect(0, 0, SLOT_W, SLOT_H);

  const grad = ctx.createLinearGradient(0, 0, SLOT_W, SLOT_H);
  grad.addColorStop(0, '#1E293B');
  grad.addColorStop(1, '#0F172A');
  drawRoundRect(ctx, 2, 2, SLOT_W - 4, SLOT_H - 4, 22);
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = 'rgba(148, 163, 184, 0.3)';
  ctx.stroke();

  // Top bar: DOM tag, FX toggle pill, and Studio link pill
  ctx.font = '700 12px "JetBrains Mono", monospace';
  ctx.textBaseline = 'middle';

  drawRoundRect(ctx, PAD, PAD, 198, 30, 15);
  ctx.fillStyle = theme.pillBg;
  ctx.fill();
  ctx.fillStyle = '#E0E7FF';
  ctx.fillText('#hero-widget · LIVE DOM', PAD + 14, PAD + 15);

  const fxRect = WIDGET_HIT_RECTS[0]!;
  const fxHovered = hoveredRegion === 'toggle-fx';
  drawRoundRect(ctx, fxRect.x, fxRect.y, fxRect.w, fxRect.h, 15);
  ctx.fillStyle = fxHovered
    ? '#6366F1'
    : fxEnabled
      ? 'rgba(255, 255, 255, 0.1)'
      : 'rgba(244, 63, 94, 0.25)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = fxHovered ? '#C7D2FE' : 'rgba(148, 163, 184, 0.4)';
  ctx.stroke();
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(fxEnabled ? 'FX: ON' : 'FX: OFF', fxRect.x + 26, fxRect.y + 15);

  const linkRect = WIDGET_HIT_RECTS[1]!;
  const linkHovered = hoveredRegion === 'link-studio';
  drawRoundRect(ctx, linkRect.x, linkRect.y, linkRect.w, linkRect.h, 15);
  ctx.fillStyle = linkHovered ? '#06B6D4' : 'rgba(6, 182, 212, 0.16)';
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = linkHovered ? '#A5F3FC' : 'rgba(6, 182, 212, 0.5)';
  ctx.stroke();
  ctx.fillStyle = linkHovered ? '#042F2E' : '#CFFAFE';
  const linkText = 'Open Studio ↗';
  const linkTextX = linkRect.x + 18;
  ctx.fillText(linkText, linkTextX, linkRect.y + 15);
  if (linkHovered) {
    const tw = ctx.measureText(linkText).width;
    ctx.beginPath();
    ctx.moveTo(linkTextX, linkRect.y + 22);
    ctx.lineTo(linkTextX + tw, linkRect.y + 22);
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#042F2E';
    ctx.stroke();
  }

  // Headline & subtitle
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#F8FAFC';
  ctx.font = '800 32px system-ui, -apple-system, sans-serif';
  ctx.fillText(HEADLINES[headlineIndex]!, PAD, PAD + 50);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 15.5px system-ui, -apple-system, sans-serif';
  ctx.fillText(
    'Hover tiles to shift background color, click to mutate state, or follow the link.',
    PAD,
    PAD + 94
  );

  // Interactive colored tiles with hover background-color shift
  const tiles: {
    region: InteractiveRegion;
    bg: string;
    hoverBg: string;
    label: string;
    value: string;
    hint: string;
  }[] = [
    {
      region: 'tile-1',
      bg: theme.tileA,
      hoverBg: theme.tileAHover,
      label: 'DIV 01 · PULSE',
      value: `${pulseCount} Hits`,
      hint: 'Hover / Click +1',
    },
    {
      region: 'tile-2',
      bg: theme.tileB,
      hoverBg: theme.tileBHover,
      label: 'DIV 02 · SHADER',
      value: fxEnabled ? PRESET_LABELS[activePreset] : 'Bypassed',
      hint: 'Hover / Click preset',
    },
    {
      region: 'tile-3',
      bg: theme.tileC,
      hoverBg: theme.tileCHover,
      label: 'DIV 03 · THEME',
      value: theme.label,
      hint: 'Hover / Click palette',
    },
  ];

  for (let i = 0; i < tiles.length; i++) {
    const t = tiles[i]!;
    const rect = WIDGET_HIT_RECTS[2 + i]!;
    const isHovered = hoveredRegion === t.region;

    drawRoundRect(ctx, rect.x, rect.y, rect.w, rect.h, 16);
    ctx.fillStyle = isHovered ? t.hoverBg : t.bg;
    ctx.fill();

    if (isHovered) {
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.stroke();
    }

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '700 11px "JetBrains Mono", monospace';
    ctx.fillText(t.label, rect.x + 18, rect.y + 18);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '800 25px system-ui, -apple-system, sans-serif';
    ctx.fillText(t.value, rect.x + 18, rect.y + rect.h * 0.46);

    ctx.fillStyle = isHovered ? '#FFFFFF' : 'rgba(255,255,255,0.8)';
    ctx.font = '600 12px system-ui, -apple-system, sans-serif';
    ctx.fillText(isHovered ? `Active hover · ${t.hint}` : t.hint, rect.x + 18, rect.y + rect.h - 28);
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
  supportBadge.textContent =
    'Fallback Interactive Mirror · Enable chrome://flags/#canvas-draw-element for native DOM texture';
}

function buildEffectForPreset(preset: FxPresetKey, intensity: number): EffectInstance[] {
  if (!fxEnabled || preset === 'clean') return [];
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
  wFxToggleEl.textContent = fxEnabled ? 'FX: ON' : 'FX: OFF';
  wHeadingEl.textContent = HEADLINES[headlineIndex]!;
  tile1El.style.backgroundColor = theme.tileA;
  tile2El.style.backgroundColor = theme.tileB;
  tile3El.style.backgroundColor = theme.tileC;
  tileCountEl.textContent = `${pulseCount} Hits`;
  tileModeEl.textContent = fxEnabled ? PRESET_LABELS[activePreset] : 'Bypassed';
  tileThemeEl.textContent = theme.label;
  engine.markElementDirty('hero-widget');
  scheduleRender();
}

function updateCodePreview(): void {
  const fxLine =
    !fxEnabled || activePreset === 'clean'
      ? `engine.apply([{ op: 'replace', path: 'layers.#html-slot.effects', value: [] }]);`
      : `// Active shader: '${activePreset}' @ ${Math.round(intensityNorm * 100)}%\nengine.update('layers.#html-slot.effects.#fx-active.params', ...);`;
  codeSnippetEl.textContent = [
    `const engine = createEngine({ canvas, assets });`,
    `engine.load(exportedProjectJson);`,
    `engine.bindElement('hero-widget', document.getElementById('hero-widget'), {`,
    `  fallbackSource: renderWidgetFallback,`,
    `});`,
    ``,
    `// Native DOM hover/click triggers 'paint' on <canvas layoutsubtree>`,
    `canvas.addEventListener('paint', () => {`,
    `  engine.markElementDirty('hero-widget');`,
    `  engine.renderFrame();`,
    `});`,
    ``,
    fxLine,
  ].join('\n');
}

function syncSidebarPills(): void {
  for (const el of fxPillsEl.querySelectorAll<HTMLButtonElement>('.pill-btn')) {
    el.classList.toggle('active', el.dataset.fx === activePreset);
  }
}

function syncEffects(): void {
  const fxList = buildEffectForPreset(activePreset, intensityNorm);
  const ops: PatchOp[] = [{ op: 'replace', path: 'layers.#html-slot.effects', value: fxList }];
  engine.apply(ops);
  syncSidebarPills();
  syncWidgetDom();
  updateCodePreview();
}

function handleAction(region: Exclude<InteractiveRegion, null>): void {
  if (region === 'tile-1') {
    pulseCount += 1;
    syncWidgetDom();
  } else if (region === 'tile-2') {
    const idx = PRESET_ORDER.indexOf(activePreset);
    activePreset = PRESET_ORDER[(idx + 1) % PRESET_ORDER.length]!;
    fxEnabled = true;
    syncEffects();
  } else if (region === 'tile-3') {
    accentIndex = (accentIndex + 1) % ACCENTS.length;
    syncWidgetDom();
  } else if (region === 'toggle-fx') {
    fxEnabled = !fxEnabled;
    syncEffects();
  } else if (region === 'link-studio') {
    window.location.href = '/';
  }
}

function setHoverState(next: InteractiveRegion): void {
  if (hoveredRegion === next) return;
  hoveredRegion = next;
  hoverReadout.textContent = next ? `Hovered: ${next}` : 'Hovered: none';
  if (!support.supported) {
    canvas.style.cursor = next ? 'pointer' : 'default';
    engine.markElementDirty('hero-widget');
    scheduleRender();
  }
}

// Native HTML-in-Canvas listeners on real DOM children inside <canvas>
const domBindings: [HTMLElement, Exclude<InteractiveRegion, null>][] = [
  [tile1El, 'tile-1'],
  [tile2El, 'tile-2'],
  [tile3El, 'tile-3'],
  [wFxToggleEl, 'toggle-fx'],
  [wStudioLinkEl, 'link-studio'],
];

for (const [el, region] of domBindings) {
  el.addEventListener('pointerenter', () => setHoverState(region));
  el.addEventListener('pointerleave', () => {
    if (hoveredRegion === region) setHoverState(null);
  });
  if (region !== 'link-studio') {
    el.addEventListener('click', () => handleAction(region));
  }
}

// Fallback Mirror interactive hit-testing on the WebGL canvas surface
function hitTestCanvas(clientX: number, clientY: number): InteractiveRegion {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;
  const cx = ((clientX - rect.left) / rect.width) * CANVAS_W;
  const cy = ((clientY - rect.top) / rect.height) * CANVAS_H;
  const lx = cx - SLOT_X;
  const ly = cy - SLOT_Y;
  if (lx < 0 || ly < 0 || lx > SLOT_W || ly > SLOT_H) return null;

  for (const r of WIDGET_HIT_RECTS) {
    if (lx >= r.x && lx <= r.x + r.w && ly >= r.y && ly <= r.y + r.h) {
      return r.region;
    }
  }
  return null;
}

if (!support.supported) {
  canvas.addEventListener('pointermove', (e) => {
    setHoverState(hitTestCanvas(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointerleave', () => {
    setHoverState(null);
  });
  canvas.addEventListener('click', (e) => {
    const hit = hitTestCanvas(e.clientX, e.clientY);
    if (hit) handleAction(hit);
  });
}

// Chromium HTML-in-Canvas fires 'paint' whenever CSS hover/active/DOM changes occur inside layoutsubtree
canvas.addEventListener('paint', () => {
  engine.markElementDirty('hero-widget');
  scheduleRender();
});

// External sidebar controls
fxPillsEl.addEventListener('click', (e) => {
  const btn = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-fx]');
  if (!btn) return;
  activePreset = btn.dataset.fx as FxPresetKey;
  fxEnabled = true;
  syncEffects();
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

document.getElementById('btn-pulse')?.addEventListener('click', () => handleAction('tile-1'));
document.getElementById('btn-accent')?.addEventListener('click', () => handleAction('tile-3'));
document.getElementById('btn-title')?.addEventListener('click', () => {
  headlineIndex = (headlineIndex + 1) % HEADLINES.length;
  syncWidgetDom();
});

document.getElementById('btn-export')?.addEventListener('click', async () => {
  const blob = await engine.toBlob({ format: 'image/png' });
  downloadBlob(blob, 'html-in-canvas-demo.png');
});

syncEffects();
engine.renderFrame();
