export {
  createEngine,
  type ApplyOptions,
  type CreateEngineOptions,
  type DitherEngine,
  type EngineChangeEvent,
  type RenderFrameOptions,
  type RenderSize,
  type RenderSurfaceOptions,
  type ToBlobOptions,
  type UpdateOptions,
} from './createEngine';

export {
  applyPatchOpsAtomic,
  getAtPath,
  parsePathSegments,
  setLeafAtPathFast,
  type PatchOp,
} from './patch';

export {
  resolveAssets,
  surfaceToBlob,
  type EngineAssets,
  type RenderCanvas,
  type ResolvedAssets,
  type Surface2D,
} from './platform';

export { Compositor } from './engine/Compositor';
export { GLContext, type CompiledProgram } from './engine/GLContext';
export { FramebufferPool, type FramebufferHandle } from './engine/FramebufferPool';
export {
  LayerRasterizer,
  resolveCanvasFillStyle,
  type BindElementOptions,
  type FillBounds,
  type HtmlInCanvasSupport,
} from './engine/LayerRasterizer';
export { PROCEDURAL_TEXTURE_PRESETS, type ProceduralTexturePreset } from './engine/proceduralTextures';

export {
  EFFECT_CATEGORIES,
  EFFECT_LIST,
  EFFECT_MAP,
  getEffectDefinition,
  getEffectsByCategory,
} from './effects/registry';
export { PALETTE_PRESETS, RISO_SWATCHES, type PalettePreset } from './effects/palettes';
export {
  buildFragmentShaderSource,
  createTextureResolver,
  evaluateParamLfo,
  generateUniformDeclarations,
  getDefaultParams,
  parseHexColorNormalized,
  type TextureResolver,
} from './effects/uniformBinder';
export type {
  CheckboxParamDef,
  ColorParamDef,
  EffectCategory,
  EffectDefinition,
  EffectInstance,
  EffectPassDef,
  GradientParamDef,
  GradientStop,
  NumberParamDef,
  PaletteParamDef,
  ParamAnimationConfig,
  ParamAnimMode,
  ParamDef,
  ParamValue,
  ParamVisibilityRule,
  PointParamDef,
  PointValue,
  SelectOption,
  SelectParamDef,
  SliderParamDef,
  TextureParamDef,
  TextureValue,
} from './effects/types';

export {
  GENERATOR_LIST,
  GENERATOR_META,
  type GeneratorMeta,
} from './layers/generatorSchema';
export {
  createAdjustmentLayer,
  createBlankProject,
  createDefaultLayerFillGradient,
  createDefaultMask,
  createDefaultMaskShape,
  createEffectInstance,
  createGeneratorLayer,
  createGroupLayer,
  createHtmlLayer,
  createImageLayer,
  createMaskGroupLayer,
  createShapeLayer,
  createStarterProject,
  createTextLayer,
  defaultTransform,
  nextId,
} from './layers/defaults';

export {
  BLEND_MODES,
  type AdjustmentLayer,
  type BaseLayer,
  type BlendMode,
  type GeneratorKind,
  type GeneratorLayer,
  type GroupLayer,
  type HtmlLayer,
  type ImageLayer,
  type Layer,
  type LayerFillGradient,
  type LayerFillGradientKind,
  type LayerFillType,
  type MaskBitmapConfig,
  type MaskConfig,
  type MaskShapeConfig,
  type ProjectData,
  type ShapeKind,
  type ShapeLayer,
  type TextLayer,
  type Transform2D,
} from './types/project';

export {
  normalizeLayerFillGradient,
  normalizeProjectData,
  parseAndValidateProject,
  serializeProject,
} from './utils/serialization';
