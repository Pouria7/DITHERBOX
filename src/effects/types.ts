export type EffectCategory =
  | 'dither'
  | 'pattern'
  | 'distortion'
  | 'glitch'
  | 'color'
  | 'blur-stylize';

export interface GradientStop {
  pos: number; // 0..1
  color: string; // #RRGGBB
}

export interface PointValue {
  x: number; // 0..1 normalized unless unit specifies otherwise
  y: number; // 0..1 normalized
}

export type TextureValue =
  | { kind: 'preset'; presetId: string }
  | { kind: 'dataUrl'; dataUrl: string; name?: string };

export type ParamValue =
  | number
  | string
  | boolean
  | PointValue
  | GradientStop[]
  | string[]
  | TextureValue;

export type ParamAnimMode = 'sine' | 'triangle' | 'saw' | 'pulse';

export interface ParamAnimationConfig {
  enabled: boolean;
  mode: ParamAnimMode;
  speed: number;
  min: number;
  max: number;
  phase?: number;
}

export type ParamVisibilityRule = (params: Record<string, ParamValue>) => boolean;

interface BaseParamDef {
  key: string;
  label: string;
  group?: string;
  showIf?: ParamVisibilityRule;
}

export interface SliderParamDef extends BaseParamDef {
  type: 'slider';
  default: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  animatable?: boolean;
}

export interface NumberParamDef extends BaseParamDef {
  type: 'number';
  default: number;
  min: number;
  max: number;
  step: number;
  unit?: string;
  animatable?: boolean;
}

export interface ColorParamDef extends BaseParamDef {
  type: 'color';
  default: string;
}

export interface CheckboxParamDef extends BaseParamDef {
  type: 'checkbox';
  default: boolean;
}

export interface SelectOption {
  label: string;
  value: number | string;
}

export interface SelectParamDef extends BaseParamDef {
  type: 'select';
  default: number | string;
  options: SelectOption[];
  /** Optional integer mapping when select options use string values */
  shaderMap?: Record<string, number>;
}

export interface PointParamDef extends BaseParamDef {
  type: 'point';
  default: PointValue;
}

export interface AngleParamDef extends BaseParamDef {
  type: 'angle';
  default: number; // degrees 0..360
  animatable?: boolean;
}

export interface GradientParamDef extends BaseParamDef {
  type: 'gradient';
  default: GradientStop[];
}

export interface PaletteParamDef extends BaseParamDef {
  type: 'palette';
  default: string[];
  maxColors?: number;
}

export interface TextureParamDef extends BaseParamDef {
  type: 'texture';
  default: TextureValue;
}

export type ParamDef =
  | SliderParamDef
  | NumberParamDef
  | ColorParamDef
  | CheckboxParamDef
  | SelectParamDef
  | PointParamDef
  | AngleParamDef
  | GradientParamDef
  | PaletteParamDef
  | TextureParamDef;

export interface EffectPassDef {
  /** Pass index or semantic tag passed to shader via uPass */
  name?: string;
  fragmentShader: string;
  /** Optional resolution divisor (1 = full, 2 = half) */
  scale?: number;
  /** Extra integer uniforms passed per-pass (e.g. u_passDir: [1, 0]) */
  uniforms?: Record<string, number | [number, number]>;
}

export interface EffectDefinition {
  id: string;
  name: string;
  category: EffectCategory;
  description: string;
  usesTime?: boolean;
  params: ParamDef[];
  /** Single-pass fragment shader body (excluding uniform header if autoUniforms !== false) */
  fragmentShader?: string;
  /** Multi-pass definition; executes passes sequentially via ping-pong FBOs */
  passes?: EffectPassDef[];
}

export interface EffectInstance {
  id: string;
  effectId: string;
  enabled: boolean;
  params: Record<string, ParamValue>;
  animations?: Record<string, ParamAnimationConfig>;
}
