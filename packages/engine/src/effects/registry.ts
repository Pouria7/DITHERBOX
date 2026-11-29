import type { EffectCategory, EffectDefinition } from './types';

// Dither & Halftone (8)
import bayerDither from './items/bayer-dither';
import noiseDither from './items/noise-dither';
import threshold from './items/threshold';
import halftone from './items/halftone';
import cmykHalftone from './items/cmyk-halftone';
import stippleCrosshatch from './items/stipple-crosshatch';
import paletteQuantize from './items/palette-quantize';
import gradientMap from './items/gradient-map';

// Pattern & Field Overlays (9)
import concentricRingsFx from './items/concentric-rings-fx';
import moireFx from './items/moire-fx';
import stripesCheckerFx from './items/stripes-checker-fx';
import waveLinesFx from './items/wave-lines-fx';
import truchetFx from './items/truchet-fx';
import voronoiFx from './items/voronoi-fx';
import noiseOverlayFx from './items/noise-overlay-fx';
import flowFieldFx from './items/flow-field-fx';
import topoContours from './items/topo-contours';

// Distortion (12)
import pixelate from './items/pixelate';
import waveRipple from './items/wave-ripple';
import swirlTwirl from './items/swirl-twirl';
import bulgeFisheye from './items/bulge-fisheye';
import kaleidoscope from './items/kaleidoscope';
import mirror from './items/mirror';
import polarCoords from './items/polar-coords';
import domainWarp from './items/domain-warp';
import melt from './items/melt';
import sliceShift from './items/slice-shift';
import jitter from './items/jitter';
import metaballsThreshold from './items/metaballs-threshold';

// Glitch & Retro (9)
import rgbSplit from './items/rgb-split';
import scanlines from './items/scanlines';
import crt from './items/crt';
import vhs from './items/vhs';
import datamosh from './items/datamosh';
import pixelSort from './items/pixel-sort';
import ascii from './items/ascii';
import ledMatrix from './items/led-matrix';
import bitCrush from './items/bit-crush';

// Color (10)
import brightnessContrast from './items/brightness-contrast';
import hsl from './items/hsl';
import levels from './items/levels';
import curves from './items/curves';
import invert from './items/invert';
import posterize from './items/posterize';
import solarize from './items/solarize';
import channelMixer from './items/channel-mixer';
import colorKey from './items/color-key';
import tint from './items/tint';

// Blur, Light & Stylize (17)
import gaussianBlur from './items/gaussian-blur';
import boxBlur from './items/box-blur';
import motionBlur from './items/motion-blur';
import radialBlur from './items/radial-blur';
import bloom from './items/bloom';
import sharpen from './items/sharpen';
import edgeDetect from './items/edge-detect';
import emboss from './items/emboss';
import outline from './items/outline';
import dropShadow from './items/drop-shadow';
import innerShadow from './items/inner-shadow';
import longShadow from './items/long-shadow';
import vignette from './items/vignette';
import filmGrain from './items/film-grain';
import paperTexture from './items/paper-texture';
import inkBleed from './items/ink-bleed';
import risoOverprint from './items/riso-overprint';

export const EFFECT_CATEGORIES: { id: EffectCategory; label: string }[] = [
  { id: 'dither', label: 'Dither & Halftone' },
  { id: 'pattern', label: 'Pattern & Field' },
  { id: 'distortion', label: 'Distortion' },
  { id: 'glitch', label: 'Glitch & Retro' },
  { id: 'color', label: 'Color & Tone' },
  { id: 'blur-stylize', label: 'Blur, Light & Stylize' },
];

export const EFFECT_LIST: EffectDefinition[] = [
  bayerDither,
  noiseDither,
  threshold,
  halftone,
  cmykHalftone,
  stippleCrosshatch,
  paletteQuantize,
  gradientMap,

  concentricRingsFx,
  moireFx,
  stripesCheckerFx,
  waveLinesFx,
  truchetFx,
  voronoiFx,
  noiseOverlayFx,
  flowFieldFx,
  topoContours,

  pixelate,
  waveRipple,
  swirlTwirl,
  bulgeFisheye,
  kaleidoscope,
  mirror,
  polarCoords,
  domainWarp,
  melt,
  sliceShift,
  jitter,
  metaballsThreshold,

  rgbSplit,
  scanlines,
  crt,
  vhs,
  datamosh,
  pixelSort,
  ascii,
  ledMatrix,
  bitCrush,

  brightnessContrast,
  hsl,
  levels,
  curves,
  invert,
  posterize,
  solarize,
  channelMixer,
  colorKey,
  tint,

  gaussianBlur,
  boxBlur,
  motionBlur,
  radialBlur,
  bloom,
  sharpen,
  edgeDetect,
  emboss,
  outline,
  dropShadow,
  innerShadow,
  longShadow,
  vignette,
  filmGrain,
  paperTexture,
  inkBleed,
  risoOverprint,
];

export const EFFECT_MAP = new Map<string, EffectDefinition>(
  EFFECT_LIST.map((e) => [e.id, e])
);

export function getEffectDefinition(id: string): EffectDefinition | undefined {
  return EFFECT_MAP.get(id);
}

export function getEffectsByCategory(category: EffectCategory): EffectDefinition[] {
  return EFFECT_LIST.filter((e) => e.category === category);
}
