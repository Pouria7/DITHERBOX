import type { EffectInstance, GradientStop, ParamValue, PointValue } from '../effects/types';

export type BlendMode =
  | 'normal'
  | 'multiply'
  | 'screen'
  | 'overlay'
  | 'darken'
  | 'lighten'
  | 'color-dodge'
  | 'color-burn'
  | 'hard-light'
  | 'soft-light'
  | 'difference'
  | 'exclusion'
  | 'hue'
  | 'saturation'
  | 'color'
  | 'luminosity'
  | 'add';

export const BLEND_MODES: { value: BlendMode; label: string }[] = [
  { value: 'normal', label: 'Normal' },
  { value: 'multiply', label: 'Multiply' },
  { value: 'screen', label: 'Screen' },
  { value: 'overlay', label: 'Overlay' },
  { value: 'add', label: 'Add (Linear Dodge)' },
  { value: 'darken', label: 'Darken' },
  { value: 'lighten', label: 'Lighten' },
  { value: 'color-dodge', label: 'Color Dodge' },
  { value: 'color-burn', label: 'Color Burn' },
  { value: 'hard-light', label: 'Hard Light' },
  { value: 'soft-light', label: 'Soft Light' },
  { value: 'difference', label: 'Difference' },
  { value: 'exclusion', label: 'Exclusion' },
  { value: 'hue', label: 'Hue' },
  { value: 'saturation', label: 'Saturation' },
  { value: 'color', label: 'Color' },
  { value: 'luminosity', label: 'Luminosity' },
];

export type GeneratorKind =
  | 'solid'
  | 'linear-gradient'
  | 'radial-gradient'
  | 'conic-gradient'
  | 'spiral-gradient'
  | 'noise'
  | 'stripes'
  | 'checker'
  | 'grid'
  | 'dots'
  | 'rings'
  | 'waves'
  | 'truchet'
  | 'voronoi'
  | 'plasma'
  | 'flow-field';

export type ShapeKind = 'rect' | 'ellipse' | 'line' | 'polygon' | 'star';

export type LayerFillType = 'solid' | 'gradient';
export type LayerFillGradientKind = 'linear' | 'radial';

export interface LayerFillGradient {
  kind: LayerFillGradientKind;
  stops: GradientStop[];
  /** Linear gradient angle in degrees (0..360), matching linear-gradient generator */
  angle: number;
  /** Radial gradient center in normalized 0..1 coordinates (default { x: 0.5, y: 0.5 }) */
  center?: PointValue;
  /** Radial gradient radius in normalized 0.1..2.0 units (default 0.65), matching radial-gradient generator */
  radius?: number;
}

export interface Transform2D {
  /** Offset X in document pixels from canvas center */
  x: number;
  /** Offset Y in document pixels from canvas center (positive = down) */
  y: number;
  scaleX: number;
  scaleY: number;
  /** Rotation in degrees clockwise */
  rotation: number;
}

export interface MaskShapeConfig {
  shapeKind: ShapeKind;
  width: number;
  height: number;
  cornerRadius: number;
  sides: number;
  innerRadius: number;
  transform: Transform2D;
}

export interface MaskBitmapConfig {
  dataUrl: string;
  assetRef?: string;
  mimeType?: string;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
  fitMode: ImageLayer['fitMode'];
  transform: Transform2D;
}

export interface MaskConfig {
  enabled: boolean;
  sourceType: 'shape' | 'bitmap' | 'layer' | 'generator';
  shape?: MaskShapeConfig;
  bitmap?: MaskBitmapConfig;
  sourceLayerId?: string;
  generatorKind?: GeneratorKind;
  generatorParams?: Record<string, ParamValue>;
  invert: boolean;
  feather: number;
}

export interface BaseLayer {
  id: string;
  name: string;
  visible: boolean;
  locked: boolean;
  opacity: number; // 0..1
  blendMode: BlendMode;
  transform: Transform2D;
  mask?: MaskConfig;
  invertGroupMask?: boolean;
  effects: EffectInstance[];
}

export interface GeneratorLayer extends BaseLayer {
  kind: 'generator';
  generatorKind: GeneratorKind;
  generatorParams: Record<string, ParamValue>;
}

export interface TextLayer extends BaseLayer {
  kind: 'text';
  text: string;
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  letterSpacing: number;
  lineHeight: number;
  align: 'left' | 'center' | 'right';
  color: string;
  fillType?: LayerFillType;
  fillGradient?: LayerFillGradient;
  italic: boolean;
  uppercase: boolean;
  maxWidth: number; // 0 = auto single-line/explicit line breaks, >0 = wrap width in px
  strokeColor: string;
  strokeWidth: number;
}

export interface ImageLayer extends BaseLayer {
  kind: 'image';
  dataUrl: string;
  assetRef?: string;
  mimeType?: string;
  fileName: string;
  naturalWidth: number;
  naturalHeight: number;
  fitMode: 'contain' | 'cover' | 'stretch' | 'original';
}

export interface ShapeLayer extends BaseLayer {
  kind: 'shape';
  shapeKind: ShapeKind;
  fillColor: string;
  fillType?: LayerFillType;
  fillGradient?: LayerFillGradient;
  strokeColor: string;
  strokeWidth: number;
  width: number;
  height: number;
  cornerRadius: number;
  sides: number;
  innerRadius: number; // 0.1..0.95 for star
}

export interface AdjustmentLayer extends BaseLayer {
  kind: 'adjustment';
}

export interface HtmlLayer extends BaseLayer {
  kind: 'html';
  /** Developer binding ID used with engine.bindElement(elementId, domElement) */
  elementId: string;
  /** Logical box width in document pixels */
  width: number;
  /** Logical box height in document pixels */
  height: number;
  /** Fit mode for bound DOM element / fallback source */
  fitMode: 'contain' | 'cover' | 'stretch' | 'original';
}

export interface GroupLayer extends BaseLayer {
  kind: 'group';
  children: Layer[];
  expanded: boolean;
  maskGroup?: boolean;
  maskChannel?: 'alpha' | 'luminance';
  maskInvert?: boolean;
  maskFeather?: number;
  showMaskLayer?: boolean;
}

export type Layer =
  | GeneratorLayer
  | TextLayer
  | ImageLayer
  | ShapeLayer
  | AdjustmentLayer
  | HtmlLayer
  | GroupLayer;

export interface ProjectData {
  version: number;
  id: string;
  name: string;
  width: number;
  height: number;
  backgroundColor: string;
  transparentBackground: boolean;
  /** Ordered top-to-bottom (layers[0] is rendered last / on top) */
  layers: Layer[];
  globalEffects: EffectInstance[];
}
