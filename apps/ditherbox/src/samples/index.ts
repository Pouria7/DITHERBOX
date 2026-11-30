import {
  PALETTE_PRESETS,
  createAdjustmentLayer,
  createEffectInstance,
  createGeneratorLayer,
  createImageLayer,
  createShapeLayer,
  createTextLayer,
  defaultTransform,
  nextId,
  type ProjectData,
} from '@anaspect/ditherbox-engine';
import { RISO_STAR_SEAL_SVG } from './svgAssets';

export type GalleryCategory =
  | 'all'
  | 'my-gallery'
  | 'poster'
  | 'print'
  | 'glitch'
  | 'generative'
  | 'sticker';

export type UserGalleryCategory = Exclude<GalleryCategory, 'all' | 'my-gallery'>;

export const GALLERY_CATEGORIES: { id: GalleryCategory; label: string }[] = [
  { id: 'all', label: 'ALL' },
  { id: 'my-gallery', label: 'MY GALLERY' },
  { id: 'poster', label: 'POSTER' },
  { id: 'print', label: 'PRINT & RISO' },
  { id: 'glitch', label: 'GLITCH & CRT' },
  { id: 'generative', label: 'GENERATIVE' },
  { id: 'sticker', label: 'STICKER' },
];

export interface SampleDefinition {
  id: string;
  name: string;
  subtitle: string;
  category: UserGalleryCategory;
  create: () => ProjectData;
}

export function createSampleRadialPoster(): ProjectData {
  const heroWord = createTextLayer({
    name: 'SUBSONIC Title',
    text: 'SUBSONIC',
    fontFamily: 'Anton',
    fontSize: 224,
    fontWeight: 400,
    letterSpacing: -2,
    lineHeight: 0.88,
    align: 'left',
    maxWidth: 970,
    color: '#111111',
    transform: { x: 0, y: 495, scaleX: 1, scaleY: 1, rotation: 0 },
  });

  const metaStrip = createTextLayer({
    name: 'Issue Header',
    text: 'STEREO PRESS // VOL. 09 — ANALOG FREQUENCIES',
    fontFamily: 'JetBrains Mono',
    fontSize: 19,
    fontWeight: 700,
    letterSpacing: 3.5,
    lineHeight: 1.2,
    align: 'left',
    maxWidth: 970,
    color: '#111111',
    transform: { x: 0, y: -600, scaleX: 1, scaleY: 1, rotation: 0 },
  });

  // Grayscale rings fed into Bayer Duotone so outer field hits clean 100% #FF86EB pink
  const rings = createGeneratorLayer(
    'rings',
    {
      center: { x: 0.54, y: 0.39 },
      count: 5.5,
      softness: 0.92,
      falloff: 0.68,
      speed: 0,
      colorA: '#000000',
      colorB: '#FFFFFF',
    },
    'Radial Rings'
  );
  rings.effects = [
    createEffectInstance('bayer-dither', {
      matrixSize: 8,
      pixelSize: 5,
      mode: 0,
      levels: 2,
      spread: 1.0,
      bias: -0.02,
      shadowColor: '#2A0829',
      highlightColor: '#FF86EB',
    }),
  ];

  const basePink = createGeneratorLayer('solid', { color: '#FF86EB' }, 'Orchid Pink Base');

  return {
    version: 1,
    id: nextId('proj'),
    name: 'Dithered Radial Poster',
    width: 1080,
    height: 1350,
    backgroundColor: '#FF86EB',
    transparentBackground: false,
    layers: [heroWord, metaStrip, rings, basePink],
    globalEffects: [],
  };
}

export function createSampleRisoFlyer(): ProjectData {
  const headline = createTextLayer({
    name: 'Riso Headline',
    text: 'RISO\nCLUB\nVOL.4',
    fontFamily: 'Anton',
    fontSize: 210,
    fontWeight: 400,
    letterSpacing: 2,
    lineHeight: 0.88,
    align: 'left',
    maxWidth: 940,
    color: '#1638C7',
    transform: { x: 0, y: -230, scaleX: 1, scaleY: 1, rotation: -2 },
  });

  const subCopy = createTextLayer({
    name: 'Flyer Copy',
    text: 'SATURDAY 21:00 · TWO-DRUM SOY INK\nOPEN STUDIO · 44 INKWORKS LANE',
    fontFamily: 'Libre Baskerville',
    fontSize: 32,
    fontWeight: 700,
    letterSpacing: 1,
    lineHeight: 1.4,
    align: 'left',
    maxWidth: 940,
    color: '#111111',
    transform: { x: 0, y: 470, scaleX: 1, scaleY: 1, rotation: 0 },
  });

  const sealSvg = createImageLayer(RISO_STAR_SEAL_SVG, 'riso-seal.svg', 240, 240, {
    name: 'SVG Stamp Seal',
    fitMode: 'original',
    transform: { x: 250, y: 120, scaleX: 1.5, scaleY: 1.5, rotation: 14 },
  });

  const orb = createShapeLayer('ellipse', {
    name: 'Halftone Disc',
    fillColor: '#FF48B0',
    width: 640,
    height: 640,
    transform: { x: -120, y: 120, scaleX: 1, scaleY: 1, rotation: 0 },
  });
  orb.blendMode = 'multiply';
  orb.effects = [
    createEffectInstance('halftone', {
      shape: 0,
      frequency: 44,
      angle: 22,
      contrast: 1.15,
      colorMode: 0,
      inkColor: '#FF48B0',
      paperColor: '#F4EDE0',
    }),
  ];

  const paper = createGeneratorLayer('solid', { color: '#F4EDE0' }, 'Warm Paper');

  return {
    version: 1,
    id: nextId('proj'),
    name: 'Riso Two-Color Flyer',
    width: 1080,
    height: 1350,
    backgroundColor: '#F4EDE0',
    transparentBackground: false,
    layers: [headline, subCopy, sealSvg, orb, paper],
    globalEffects: [
      createEffectInstance('riso-overprint', {
        inkA: '#FF48B0',
        inkB: '#1638C7',
        paperColor: '#F4EDE0',
        offsetX: 9,
        offsetY: 6,
        dotFreq: 86,
        bleed: 0.35,
      }),
      createEffectInstance('paper-texture', {
        paperTex: { kind: 'preset', presetId: 'paper-warm' },
        scale: 2.2,
        multiplyAmt: 0.35,
        relief: 0.35,
      }),
    ],
  };
}

export function createSampleGlitchType(): ProjectData {
  const word = createTextLayer({
    name: 'Glitch Wordmark',
    text: 'SIGNAL\nLOST\n1999',
    fontFamily: 'Anton',
    fontSize: 220,
    fontWeight: 400,
    letterSpacing: 4,
    lineHeight: 0.88,
    align: 'center',
    maxWidth: 960,
    color: '#F5EFE2',
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
  });
  word.effects = [
    createEffectInstance('slice-shift', {
      slices: 26,
      amount: 0.045,
      seed: 11,
      angle: 0,
      speed: 0.8,
    }),
    createEffectInstance('rgb-split', {
      distance: 14,
      angle: 6,
      radial: false,
    }),
  ];

  const grid = createGeneratorLayer('grid', {
    scale: 16,
    thickness: 0.04,
    angle: 0,
    lineColor: '#3A1940',
    bgColor: '#0A0710',
  });
  grid.opacity = 0.7;

  const darkGrad = createGeneratorLayer(
    'linear-gradient',
    {
      gradient: [
        { pos: 0, color: '#07060C' },
        { pos: 0.6, color: '#1B0E24' },
        { pos: 1, color: '#380E2E' },
      ],
      angle: 160,
      repeat: 1,
      mirror: false,
    },
    'Dark CRT Gradient'
  );

  return {
    version: 1,
    id: nextId('proj'),
    name: 'Glitch Type',
    width: 1080,
    height: 1080,
    backgroundColor: '#07060C',
    transparentBackground: false,
    layers: [word, grid, darkGrad],
    globalEffects: [
      createEffectInstance('scanlines', {
        density: 4,
        strength: 0.42,
        duty: 0.48,
        vertical: false,
        rollSpeed: 0.6,
      }),
      createEffectInstance('vhs', {
        tracking: 0.35,
        bleed: 0.65,
        noise: 0.18,
        wobble: 0.45,
        speed: 1.0,
      }),
    ],
  };
}

export function createSampleAsciiLandscape(): ProjectData {
  const crtPass = createAdjustmentLayer('ASCII + Phosphor CRT');
  crtPass.effects = [
    createEffectInstance('ascii', {
      cellSize: 10,
      charset: 0,
      colorMode: 1,
      contrast: 1.3,
      fgColor: '#6AFF9B',
      bgColor: '#031108',
    }),
    createEffectInstance('crt', {
      curvature: 0.16,
      scanlineStrength: 0.36,
      maskStrength: 0.25,
      vignette: 0.42,
      bloom: 0.28,
    }),
  ];

  const mountains = createGeneratorLayer(
    'noise',
    {
      noiseType: 1,
      scale: 2.8,
      octaves: 5,
      contrast: 1.65,
      seed: 14,
      speed: 0.15,
      colorA: '#080808',
      colorB: '#E5E5E5',
    },
    'Ridged Terrain'
  );
  mountains.blendMode = 'lighten';

  const sun = createGeneratorLayer(
    'radial-gradient',
    {
      gradient: [
        { pos: 0, color: '#FFFFFF' },
        { pos: 0.35, color: '#C8C8C8' },
        { pos: 0.55, color: '#222222' },
        { pos: 1, color: '#050505' },
      ],
      center: { x: 0.5, y: 0.35 },
      radius: 0.52,
    },
    'Horizon Sun'
  );

  return {
    version: 1,
    id: nextId('proj'),
    name: 'ASCII Landscape',
    width: 1080,
    height: 1080,
    backgroundColor: '#031108',
    transparentBackground: false,
    layers: [crtPass, mountains, sun],
    globalEffects: [],
  };
}

export function createSampleMoireCover(): ProjectData {
  const title = createTextLayer({
    name: 'Album Typography',
    text: 'INTERFERENCE\nSTUDIES',
    fontFamily: 'Syne',
    fontSize: 64,
    fontWeight: 800,
    letterSpacing: 4,
    lineHeight: 1.05,
    align: 'center',
    maxWidth: 920,
    color: '#F6EFE0',
    transform: { x: 0, y: 410, scaleX: 1, scaleY: 1, rotation: 0 },
  });

  const ringsB = createGeneratorLayer(
    'rings',
    {
      center: { x: 0.55, y: 0.44 },
      count: 28,
      softness: 0.35,
      falloff: 0.0,
      speed: 0.15,
      colorA: '#000000',
      colorB: '#FFFFFF',
    },
    'Rings Plate B'
  );
  ringsB.blendMode = 'difference';

  const stripesA = createGeneratorLayer(
    'stripes',
    {
      frequency: 42,
      angle: 86,
      duty: 0.5,
      softness: 0.04,
      colorA: '#000000',
      colorB: '#FFFFFF',
    },
    'Grating Plate A'
  );
  stripesA.blendMode = 'difference';

  const ringsA = createGeneratorLayer(
    'rings',
    {
      center: { x: 0.45, y: 0.44 },
      count: 26,
      softness: 0.35,
      falloff: 0.0,
      speed: -0.15,
      colorA: '#000000',
      colorB: '#FFFFFF',
    },
    'Rings Plate A'
  );

  const tritone = createAdjustmentLayer('Tritone + Grain');
  tritone.effects = [
    createEffectInstance('gradient-map', {
      gradient: [
        { pos: 0, color: '#110E18' },
        { pos: 0.52, color: '#FF5A1F' },
        { pos: 1, color: '#F6EFE0' },
      ],
      dither: 0.12,
      pixelSize: 2,
      mixAmount: 1.0,
    }),
    createEffectInstance('film-grain', {
      amount: 0.16,
      size: 1.5,
      colored: false,
      animate: false,
    }),
  ];

  return {
    version: 1,
    id: nextId('proj'),
    name: 'Moiré Album Cover',
    width: 1080,
    height: 1080,
    backgroundColor: '#110E18',
    transparentBackground: false,
    layers: [title, tritone, ringsB, stripesA, ringsA],
    globalEffects: [],
  };
}

export function createSampleLiquidSticker(): ProjectData {
  const stickerLabel = createTextLayer({
    name: 'Sticker Type',
    text: 'ACID\nMELT',
    fontFamily: 'Anton',
    fontSize: 165,
    fontWeight: 400,
    letterSpacing: 3,
    lineHeight: 0.88,
    align: 'center',
    maxWidth: 760,
    color: '#111111',
    strokeColor: '#FFFFFF',
    strokeWidth: 8,
    transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: -6 },
  });

  const blob = createShapeLayer('ellipse', {
    name: 'Liquid Blob',
    fillColor: '#FF5CC8',
    width: 680,
    height: 640,
  });
  blob.effects = [
    createEffectInstance('domain-warp', {
      amount: 0.11,
      scale: 2.6,
      octaves: 4,
      speed: 0.3,
      seed: 9,
    }),
    createEffectInstance('gradient-map', {
      gradient: [
        { pos: 0, color: '#1E1138' },
        { pos: 0.45, color: '#FF5CC8' },
        { pos: 0.85, color: '#FF6A1A' },
        { pos: 1, color: '#FFF0A8' },
      ],
      dither: 0.08,
      pixelSize: 3,
      mixAmount: 1.0,
    }),
    createEffectInstance('halftone', {
      shape: 0,
      frequency: 46,
      angle: 30,
      contrast: 1.1,
      colorMode: 1,
      inkColor: '#111111',
      paperColor: '#FFF3DA',
    }),
    createEffectInstance('outline', {
      width: 16,
      color: '#FFFFFF',
      mode: 0,
      threshold: 0.2,
    }),
    createEffectInstance('drop-shadow', {
      offsetX: 16,
      offsetY: 16,
      blur: 0,
      opacity: 1.0,
      color: '#111111',
    }),
  ];

  const flatBg = createGeneratorLayer('solid', { color: '#E8DFCA' }, 'Flat Cream Stock');

  return {
    version: 1,
    id: nextId('proj'),
    name: 'Liquid Blob Sticker',
    width: 1080,
    height: 1080,
    backgroundColor: '#E8DFCA',
    transparentBackground: false,
    layers: [stickerLabel, blob, flatBg],
    globalEffects: [],
  };
}

export function createSampleTopoSynth(): ProjectData {
  const coords = createTextLayer({
    name: 'Map Coordinates',
    text: 'SECTOR 07 // ELEV. 4820M\nTOPOGRAPHIC SYNTH',
    fontFamily: 'JetBrains Mono',
    fontSize: 22,
    fontWeight: 700,
    letterSpacing: 3,
    lineHeight: 1.4,
    align: 'left',
    maxWidth: 940,
    color: '#FFF1E8',
    transform: { x: 0, y: 560, scaleX: 1, scaleY: 1, rotation: 0 },
    strokeWidth:5,
    strokeColor :'#5D5B58'
  });

  const terrain = createGeneratorLayer(
    'noise',
    {
      noiseType: 0,
      scale: 3.4,
      octaves: 5,
      contrast: 1.35,
      seed: 22,
      speed: 0.1,
      colorA: '#111111',
      colorB: '#ECE6D8',
    },
    'Elevation Noise'
  );
  terrain.effects = [
    createEffectInstance('palette-quantize', {
      palette: [...PALETTE_PRESETS[3]!.colors.slice(0, 8)],
      ditherMode: 2,
      pixelSize: 3,
      ditherAmount: 0.4,
    }),
    createEffectInstance('topo-contours', {
      levels: 14,
      lineWidth: 2.0,
      majorEvery: 4,
      lineColor: '#FFF1E8',
      fillBg: false,
      paperColor: '#ECE6D8',
    }),
  ];

  return {
    version: 1,
    id: nextId('proj'),
    name: 'Topographic Synth',
    width: 1080,
    height: 1350,
    backgroundColor: '#0B0B10',
    transparentBackground: false,
    layers: [coords, terrain],
    globalEffects: [
      createEffectInstance('vignette', {
        center: { x: 0.5, y: 0.5 },
        radius: 0.48,
        softness: 0.42,
        strength: 0.55,
        color: '#08080B',
      }),
    ],
  };
}

export const BUILTIN_SAMPLES: SampleDefinition[] = [
  {
    id: 'sample-radial-poster',
    name: 'Dithered Radial Poster',
    subtitle: '8×8 Bayer · Anton Type',
    category: 'poster',
    create: createSampleRadialPoster,
  },
  {
    id: 'sample-riso-flyer',
    name: 'Riso Two-Color Flyer',
    subtitle: 'Overprint · Paper · SVG',
    category: 'print',
    create: createSampleRisoFlyer,
  },
  {
    id: 'sample-glitch-type',
    name: 'Glitch Type',
    subtitle: 'RGB Split · Slice · VHS',
    category: 'glitch',
    create: createSampleGlitchType,
  },
  {
    id: 'sample-ascii-landscape',
    name: 'ASCII Landscape',
    subtitle: '5×7 Matrix · P39 CRT',
    category: 'glitch',
    create: createSampleAsciiLandscape,
  },
  {
    id: 'sample-moire-cover',
    name: 'Moiré Album Cover',
    subtitle: 'Difference · Tritone',
    category: 'poster',
    create: createSampleMoireCover,
  },
  {
    id: 'sample-liquid-sticker',
    name: 'Liquid Blob Sticker',
    subtitle: 'Domain Warp · Outline',
    category: 'sticker',
    create: createSampleLiquidSticker,
  },
  {
    id: 'sample-topo-synth',
    name: 'Topographic Synth',
    subtitle: 'Contours · PICO-8',
    category: 'generative',
    create: createSampleTopoSynth,
  },
];

// Keep default export consistent
export { defaultTransform };
