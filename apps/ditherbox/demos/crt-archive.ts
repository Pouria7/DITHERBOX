import {
  createAdjustmentLayer,
  createEffectInstance,
  createGeneratorLayer,
  createMaskGroupLayer,
  createShapeLayer,
  createTextLayer,
  type PatchOp,
  type ProjectData,
} from '@anaspect/ditherbox-engine';
import { downloadBlob, mountDemoLoop } from './shared';

interface ChannelPreset {
  id: string;
  label: string;
  caption: string;
  headline: string;
  accent: string;
  bgBase: string;
  genColorA: string;
  genColorB: string;
  revealEffectId: 'ascii' | 'topo-contours' | 'bayer-dither';
  revealParams: Record<string, number | string | boolean>;
}

const CHANNELS: ChannelPreset[] = [
  {
    id: 'ch-ascii',
    label: 'CH-01 · P39 PHOSPHOR SPOTLIGHT',
    caption: 'MASK GROUP SPOTLIGHT + FISHEYE LENS',
    headline: 'WIRED\nLAYER 07',
    accent: '#7DFFAC',
    bgBase: '#031208',
    genColorA: '#082012',
    genColorB: '#D8FFE4',
    revealEffectId: 'ascii',
    revealParams: {
      cellSize: 11,
      charset: 2,
      colorMode: 1,
      contrast: 1.4,
      fgColor: '#7DFFAC',
      bgColor: '#04160B',
    },
  },
  {
    id: 'ch-signalis',
    label: 'CH-02 · SIGNALIS RED LENS',
    caption: 'HIGH-CONTRAST DOTTED MATRIX LENS',
    headline: 'ACHTUNG\nCH-02',
    accent: '#FF2E54',
    bgBase: '#12060A',
    genColorA: '#1B070D',
    genColorB: '#FF5C7C',
    revealEffectId: 'bayer-dither',
    revealParams: {
      matrixSize: 8,
      pixelSize: 5,
      mode: 0,
      levels: 2,
      spread: 1.0,
      bias: 0,
      shadowColor: '#140408',
      highlightColor: '#FF2E54',
    },
  },
  {
    id: 'ch-topo',
    label: 'CH-03 · TOPO ISOLINE LENS',
    caption: 'SURVEY ISOLINE SPOTLIGHT',
    headline: 'GEOGADDI\nSIGNAL',
    accent: '#9DFFB8',
    bgBase: '#05120B',
    genColorA: '#091F14',
    genColorB: '#B8FFD0',
    revealEffectId: 'topo-contours',
    revealParams: {
      levels: 18,
      lineWidth: 2.0,
      majorEvery: 4,
      lineColor: '#9DFFB8',
      fillBg: true,
      paperColor: '#05160C',
    },
  },
];

function buildProgrammaticProject(ch: ChannelPreset): ProjectData {
  // Bottom layer: dark contour grid visible outside the spotlight
  const baseField = createGeneratorLayer(
    'flow-field',
    { speed: 0.4, scale: 2.4, colorA: '#030805', colorB: '#153221' },
    'Subtle Background Field'
  );
  baseField.id = 'lyr-base';
  baseField.effects = [
    (() => {
      const fx = createEffectInstance('scanlines', { density: 180, opacity: 0.45 });
      fx.id = 'fx-base-scan';
      return fx;
    })(),
  ];

  // Programmatic Mask Group: bottom ShapeLayer is the movable cursor spotlight!
  const spotlightGroup = createMaskGroupLayer('Mouse Look Spotlight');
  spotlightGroup.id = 'lyr-lens-grp';
  spotlightGroup.maskChannel = 'alpha';
  spotlightGroup.maskFeather = 32;
  spotlightGroup.maskInvert = false;

  const lensMaskShape = createShapeLayer('ellipse', {
    id: 'lyr-lens-mask',
    name: 'Cursor Spotlight Shape',
    shapeKind: 'ellipse',
    width: 440,
    height: 440,
    fillColor: '#FFFFFF',
    strokeWidth: 0,
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
  });

  const revealText = createTextLayer({
    id: 'lyr-txt',
    name: 'Signal Typography',
    text: ch.headline,
    fontFamily: 'Anton',
    fontSize: 152,
    lineHeight: 0.9,
    align: 'center',
    color: ch.accent,
    strokeColor: ch.bgBase,
    strokeWidth: 8,
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
  });

  const revealGen = createGeneratorLayer(
    'plasma',
    { scale: 2.8, complexity: 3.2, speed: 0.55, colorA: ch.genColorA, colorB: ch.genColorB },
    'Active Signal'
  );
  revealGen.id = 'lyr-gen';
  const revealFx = createEffectInstance(ch.revealEffectId, ch.revealParams);
  revealFx.id = 'fx-reveal';
  revealGen.effects = [revealFx];

  // Top-to-bottom inside Mask Group (bottom child = mask)
  spotlightGroup.children = [revealText, revealGen, lensMaskShape];

  // Master Adjustment Layer manipulated dynamically via engine.apply(ops)
  const bulgeFx = createEffectInstance('bulge-fisheye', {
    center: { x: 0.5, y: 0.5 },
    strength: 0.58,
    radius: 0.34,
  });
  bulgeFx.id = 'fx-bulge';

  const crtFx = createEffectInstance('crt', {
    curvature: 0.14,
    scanlineIntensity: 0.35,
    vignette: 0.45,
    bloom: 0.3,
  });
  crtFx.id = 'fx-crt';

  const masterFx = createAdjustmentLayer('Live Patch Stack');
  masterFx.id = 'lyr-fx';
  masterFx.effects = [bulgeFx, crtFx];

  return {
    version: 1,
    id: `demo-prog-${ch.id}`,
    name: ch.label,
    width: 1080,
    height: 810,
    backgroundColor: ch.bgBase,
    transparentBackground: false,
    layers: [masterFx, spotlightGroup, baseField],
    globalEffects: [],
  };
}

const canvas = document.getElementById('stage-canvas') as HTMLCanvasElement;
const lookReadout = document.getElementById('look-readout')!;
const chanList = document.getElementById('chan-list')!;
const chCaption = document.getElementById('ch-caption')!;
const clockReadout = document.getElementById('clock-readout')!;
const p1Val = document.getElementById('p1-val')!;
const p1Range = document.getElementById('p1-range') as HTMLInputElement;
const p2Val = document.getElementById('p2-val')!;
const p2Range = document.getElementById('p2-range') as HTMLInputElement;
const vhsBtn = document.getElementById('vhs-btn') as HTMLButtonElement;
const bulgeBtn = document.getElementById('bulge-btn') as HTMLButtonElement;
const invertBtn = document.getElementById('invert-btn') as HTMLButtonElement;
const lookBtn = document.getElementById('look-btn') as HTMLButtonElement;
const playBtn = document.getElementById('play-btn') as HTMLButtonElement;
const snapBtn = document.getElementById('snap-btn') as HTMLButtonElement;
const apiSnippetEl = document.getElementById('api-snippet')!;

let activeChannel = CHANNELS[0]!;
let mouseLookEnabled = true;
let hasVhsPass = false;
let hasBulgePass = true;
let maskInverted = false;
let lastApplyLog = `// Programmatic scene built with createMaskGroupLayer()
engine.load(scene);`;

let targetU = 0.5;
let targetV = 0.5;
let smoothU = 0.5;
let smoothV = 0.5;

window.addEventListener(
  'pointermove',
  (e) => {
    const rect = canvas.getBoundingClientRect();
    const u = (e.clientX - rect.left) / Math.max(1, rect.width);
    const v = (e.clientY - rect.top) / Math.max(1, rect.height);
    targetU = Math.max(0.05, Math.min(0.95, u));
    targetV = Math.max(0.05, Math.min(0.95, v));
  },
  { passive: true }
);

function renderSnippet(): void {
  const docX = Math.round((smoothU - 0.5) * 1080);
  const docY = Math.round((smoothV - 0.5) * 810);
  apiSnippetEl.textContent =
`${lastApplyLog}

// Pure WebGL2 Mouse Look (Spotlight Mask + Bulge Center)
engine.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.transform.x', ${docX});
engine.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.transform.y', ${docY});
engine.update('layers.#lyr-fx.effects.#fx-bulge.params.center', { x: ${smoothU.toFixed(2)}, y: ${smoothV.toFixed(2)} });`;
}

const { engine } = mountDemoLoop(canvas, buildProgrammaticProject(activeChannel), (dt, eng) => {
  const status = eng.isPlaying() ? 'LIVE' : 'PAUSED';
  clockReadout.textContent = `${activeChannel.id.toUpperCase()} ${status} · ${eng.getTime().toFixed(1)}s`;

  const goalU = mouseLookEnabled ? targetU : 0.5;
  const goalV = mouseLookEnabled ? targetV : 0.5;
  const k = Math.min(1, dt * 10);
  smoothU += (goalU - smoothU) * k;
  smoothV += (goalV - smoothV) * k;

  const docX = (smoothU - 0.5) * 1080;
  const docY = (smoothV - 0.5) * 810;

  eng.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.transform.x', docX, { silent: true });
  eng.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.transform.y', docY, { silent: true });
  eng.update('layers.#lyr-lens-grp.children.#lyr-txt.transform.x', docX * 0.14, { silent: true });
  eng.update('layers.#lyr-lens-grp.children.#lyr-txt.transform.y', docY * 0.14, { silent: true });

  if (hasBulgePass) {
    eng.update(
      'layers.#lyr-fx.effects.#fx-bulge.params.center',
      { x: smoothU, y: smoothV },
      { silent: true }
    );
  }

  lookReadout.textContent = mouseLookEnabled
    ? `LENS UV ${smoothU.toFixed(2)}, ${smoothV.toFixed(2)}`
    : 'MOUSE LOOK PAUSED';
  renderSnippet();
});

function runPatch(ops: PatchOp[]): void {
  engine.apply(ops);
  lastApplyLog = `engine.apply(${JSON.stringify(ops, null, 2)});`;
  renderSnippet();
}

function selectChannel(ch: ChannelPreset): void {
  activeChannel = ch;
  hasVhsPass = false;
  hasBulgePass = true;
  maskInverted = false;
  engine.load(buildProgrammaticProject(ch));
  // Preserve current spotlight size & feather sliders
  const sz = Number(p1Range.value);
  const fth = Number(p2Range.value);
  engine.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.width', sz);
  engine.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.height', sz);
  engine.update('layers.#lyr-lens-grp.maskFeather', fth);

  vhsBtn.textContent = 'ADD VHS PASS';
  vhsBtn.classList.remove('is-on');
  bulgeBtn.textContent = 'REMOVE BULGE';
  bulgeBtn.classList.add('is-on');
  invertBtn.textContent = 'INVERT LENS';
  invertBtn.classList.remove('is-on');
  chCaption.textContent = ch.caption;

  lastApplyLog = `// Built programmatic objects & loaded\nengine.load(buildProgrammaticProject('${ch.id}'));`;
  renderSnippet();

  chanList.querySelectorAll<HTMLButtonElement>('.chan-btn').forEach((b) => {
    b.setAttribute('aria-pressed', b.dataset.id === ch.id ? 'true' : 'false');
  });
}

for (const ch of CHANNELS) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'chan-btn';
  btn.dataset.id = ch.id;
  btn.setAttribute('aria-pressed', ch.id === activeChannel.id ? 'true' : 'false');
  btn.textContent = ch.label;
  btn.addEventListener('click', () => selectChannel(ch));
  chanList.appendChild(btn);
}

p1Range.addEventListener('input', () => {
  const size = Number(p1Range.value);
  p1Val.textContent = `${size}px`;
  engine.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.width', size);
  engine.update('layers.#lyr-lens-grp.children.#lyr-lens-mask.height', size);
});

p2Range.addEventListener('input', () => {
  const fth = Number(p2Range.value);
  p2Val.textContent = `${fth}px`;
  engine.update('layers.#lyr-lens-grp.maskFeather', fth);
});

vhsBtn.addEventListener('click', () => {
  if (!hasVhsPass) {
    const vhsFx = createEffectInstance('vhs', {
      tracking: 0.42,
      bleed: 0.8,
      noise: 0.22,
      wobble: 0.4,
      speed: 1.2,
    });
    vhsFx.id = 'fx-vhs';
    runPatch([{ op: 'add', path: 'layers.#lyr-fx.effects.-', value: vhsFx }]);
    hasVhsPass = true;
    vhsBtn.textContent = 'REMOVE VHS PASS';
    vhsBtn.classList.add('is-on');
    vhsBtn.setAttribute('aria-pressed', 'true');
  } else {
    runPatch([{ op: 'remove', path: 'layers.#lyr-fx.effects.#fx-vhs' }]);
    hasVhsPass = false;
    vhsBtn.textContent = 'ADD VHS PASS';
    vhsBtn.classList.remove('is-on');
    vhsBtn.setAttribute('aria-pressed', 'false');
  }
});

bulgeBtn.addEventListener('click', () => {
  if (!hasBulgePass) {
    const bulgeFx = createEffectInstance('bulge-fisheye', {
      center: { x: smoothU, y: smoothV },
      strength: 0.58,
      radius: 0.34,
    });
    bulgeFx.id = 'fx-bulge';
    runPatch([{ op: 'add', path: 'layers.#lyr-fx.effects.0', value: bulgeFx }]);
    hasBulgePass = true;
    bulgeBtn.textContent = 'REMOVE BULGE';
    bulgeBtn.classList.add('is-on');
    bulgeBtn.setAttribute('aria-pressed', 'true');
  } else {
    runPatch([{ op: 'remove', path: 'layers.#lyr-fx.effects.#fx-bulge' }]);
    hasBulgePass = false;
    bulgeBtn.textContent = 'ADD BULGE LENS';
    bulgeBtn.classList.remove('is-on');
    bulgeBtn.setAttribute('aria-pressed', 'false');
  }
});

invertBtn.addEventListener('click', () => {
  maskInverted = !maskInverted;
  runPatch([{ op: 'replace', path: 'layers.#lyr-lens-grp.maskInvert', value: maskInverted }]);
  invertBtn.classList.toggle('is-on', maskInverted);
  invertBtn.setAttribute('aria-pressed', String(maskInverted));
});

lookBtn.addEventListener('click', () => {
  mouseLookEnabled = !mouseLookEnabled;
  lookBtn.textContent = mouseLookEnabled ? 'MOUSE LOOK: ON' : 'MOUSE LOOK: OFF';
  lookBtn.setAttribute('aria-pressed', String(mouseLookEnabled));
  lookBtn.classList.toggle('is-on', mouseLookEnabled);
});

playBtn.addEventListener('click', () => {
  if (engine.isPlaying()) {
    engine.pause();
    playBtn.textContent = 'PLAY SIGNAL';
  } else {
    engine.play();
    playBtn.textContent = 'PAUSE SIGNAL';
  }
});

snapBtn.addEventListener('click', async () => {
  snapBtn.disabled = true;
  snapBtn.textContent = 'ENCODING...';
  try {
    const blob = await engine.toBlob({ format: 'image/png' });
    downloadBlob(blob, `${activeChannel.id}.png`);
  } finally {
    snapBtn.disabled = false;
    snapBtn.textContent = 'EXPORT PNG';
  }
});
