import { getEffectDefinition } from '../effects/registry';
import type { EffectInstance, ParamValue } from '../effects/types';
import { getDefaultParams } from '../effects/uniformBinder';
import type {
  AdjustmentLayer,
  GeneratorKind,
  GeneratorLayer,
  GroupLayer,
  HtmlLayer,
  ImageLayer,
  Layer,
  LayerFillGradient,
  LayerFillGradientKind,
  MaskConfig,
  MaskShapeConfig,
  ProjectData,
  ShapeKind,
  ShapeLayer,
  TextLayer,
  Transform2D,
} from '../types/project';
import { GENERATOR_META } from './generatorSchema';

let uidCounter = 1;
export function nextId(prefix = 'id'): string {
  const rnd = Math.random().toString(36).slice(2, 6);
  return `${prefix}-${Date.now().toString(36)}-${(uidCounter++).toString(36)}-${rnd}`;
}

export function defaultTransform(): Transform2D {
  return { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 };
}

export function createDefaultLayerFillGradient(
  primaryColor = '#111111',
  secondaryColor = '#FF5CC8',
  kind: LayerFillGradientKind = 'linear'
): LayerFillGradient {
  return {
    kind,
    stops: [
      { pos: 0, color: primaryColor },
      { pos: 1, color: secondaryColor },
    ],
    angle: 135,
    center: { x: 0.5, y: 0.5 },
    radius: 0.65,
  };
}

export function createDefaultMaskShape(): MaskShapeConfig {
  return {
    shapeKind: 'ellipse',
    width: 640,
    height: 640,
    cornerRadius: 0,
    sides: 6,
    innerRadius: 0.45,
    transform: defaultTransform(),
  };
}

export function createDefaultMask(
  sourceType: MaskConfig['sourceType'] = 'shape'
): MaskConfig {
  return {
    enabled: true,
    sourceType,
    shape: createDefaultMaskShape(),
    generatorKind: 'radial-gradient',
    generatorParams: getDefaultParams(GENERATOR_META['radial-gradient'].params),
    invert: false,
    feather: 0,
  };
}

export function createEffectInstance(
  effectId: string,
  overrides?: Record<string, ParamValue>
): EffectInstance {
  const def = getEffectDefinition(effectId);
  const defaults = def ? getDefaultParams(def.params) : {};
  return {
    id: nextId('fx'),
    effectId,
    enabled: true,
    params: { ...defaults, ...(overrides ?? {}) },
    animations: {},
  };
}

export function createGeneratorLayer(
  generatorKind: GeneratorKind = 'rings',
  overrides?: Record<string, ParamValue>,
  name?: string
): GeneratorLayer {
  const meta = GENERATOR_META[generatorKind];
  const defaults = getDefaultParams(meta.params);
  return {
    id: nextId('lyr'),
    name: name ?? meta.name,
    kind: 'generator',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
    generatorKind,
    generatorParams: { ...defaults, ...(overrides ?? {}) },
  };
}

export function createTextLayer(overrides?: Partial<TextLayer>): TextLayer {
  const baseColor = overrides?.color ?? '#111111';
  const altColor = baseColor.toLowerCase() === '#ff5cc8' ? '#111111' : '#FF5CC8';
  const layer: TextLayer = {
    id: nextId('lyr'),
    name: overrides?.name ?? 'Text Layer',
    kind: 'text',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
    text: 'DITHER\nPRESS',
    fontFamily: 'Anton',
    fontSize: 160,
    fontWeight: 400,
    letterSpacing: 2,
    lineHeight: 0.94,
    align: 'left',
    color: '#111111',
    fillType: 'solid',
    italic: false,
    uppercase: false,
    maxWidth: 0,
    strokeColor: '#ECE6D8',
    strokeWidth: 0,
    ...overrides,
  };
  if (layer.fillType === 'gradient' && !layer.fillGradient) {
    layer.fillGradient = createDefaultLayerFillGradient(baseColor, altColor);
  }
  return layer;
}

export function createImageLayer(
  dataUrl: string,
  fileName: string,
  naturalWidth: number,
  naturalHeight: number,
  overrides?: Partial<ImageLayer>
): ImageLayer {
  return {
    id: nextId('lyr'),
    name: overrides?.name ?? (fileName || 'Image Layer'),
    kind: 'image',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
    dataUrl,
    fileName,
    naturalWidth,
    naturalHeight,
    fitMode: 'contain',
    ...overrides,
  };
}

export function createShapeLayer(
  shapeKind: ShapeKind = 'ellipse',
  overrides?: Partial<ShapeLayer>
): ShapeLayer {
  const labels: Record<ShapeKind, string> = {
    rect: 'Rectangle',
    ellipse: 'Circle / Ellipse',
    line: 'Rule Line',
    polygon: 'Polygon',
    star: 'Starburst',
  };
  const baseFillColor = overrides?.fillColor ?? '#FF5CC8';
  const altColor = baseFillColor.toLowerCase() === '#111111' ? '#FF5CC8' : '#111111';
  const layer: ShapeLayer = {
    id: nextId('lyr'),
    name: overrides?.name ?? labels[shapeKind],
    kind: 'shape',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
    shapeKind,
    fillColor: '#FF5CC8',
    fillType: 'solid',
    strokeColor: '#111111',
    strokeWidth: 0,
    width: 480,
    height: 480,
    cornerRadius: 0,
    sides: shapeKind === 'star' ? 8 : 6,
    innerRadius: 0.45,
    ...overrides,
  };
  if (layer.fillType === 'gradient' && !layer.fillGradient) {
    layer.fillGradient = createDefaultLayerFillGradient(baseFillColor, altColor);
  }
  return layer;
}

export function createAdjustmentLayer(name = 'Adjustment FX'): AdjustmentLayer {
  return {
    id: nextId('lyr'),
    name,
    kind: 'adjustment',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
  };
}

export function createHtmlLayer(overrides?: Partial<HtmlLayer>): HtmlLayer {
  return {
    id: nextId('lyr'),
    name: overrides?.name ?? 'HTML Slot',
    kind: 'html',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
    elementId: 'dom-slot-1',
    width: 760,
    height: 480,
    fitMode: 'contain',
    ...overrides,
  };
}

export function createGroupLayer(name = 'Group', children: Layer[] = []): GroupLayer {
  return {
    id: nextId('grp'),
    name,
    kind: 'group',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
    children,
    expanded: true,
  };
}

export function createMaskGroupLayer(name = 'Mask Group'): GroupLayer {
  const maskShape = createShapeLayer('ellipse', {
    name: 'Mask Shape',
    fillColor: '#FFFFFF',
    strokeWidth: 0,
    width: 640,
    height: 640,
  });
  return {
    id: nextId('grp'),
    name,
    kind: 'group',
    visible: true,
    locked: false,
    opacity: 1,
    blendMode: 'normal',
    transform: defaultTransform(),
    effects: [],
    children: [maskShape],
    expanded: true,
    maskGroup: true,
    maskChannel: 'alpha',
    maskInvert: false,
    maskFeather: 0,
    showMaskLayer: false,
  };
}

export function createBlankProject(
  width = 1080,
  height = 1350,
  transparentBackground = false
): ProjectData {
  return {
    version: 1,
    id: nextId('proj'),
    name: 'Untitled Project',
    width: Math.max(64, Math.min(4096, Math.round(width))),
    height: Math.max(64, Math.min(4096, Math.round(height))),
    backgroundColor: '#111111',
    transparentBackground,
    layers: [],
    globalEffects: [],
  };
}

export function createStarterProject(): ProjectData {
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
