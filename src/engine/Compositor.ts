import { EFFECT_LIST, getEffectDefinition } from '../effects/registry';
import type { EffectDefinition, EffectInstance } from '../effects/types';
import {
  bindSchemaUniforms,
  buildFragmentShaderSource,
  createTextureResolver,
  parseHexColorNormalized,
  type TextureResolver,
} from '../effects/uniformBinder';
import { GENERATOR_LIST, GENERATOR_META } from '../layers/generatorSchema';
import {
  BLEND_MODES,
  type BlendMode,
  type GeneratorLayer,
  type GroupLayer,
  type Layer,
  type MaskConfig,
  type ProjectData,
  type ShapeLayer,
  type Transform2D,
} from '../types/project';
import { FramebufferPool, type FramebufferHandle } from './FramebufferPool';
import { GLContext } from './GLContext';
import { GLSL_BLEND } from './glsl/blend.glsl';
import { GLSL_HEADER } from './glsl/common.glsl';
import { getGeneratorFragmentShader } from './glsl/generators.glsl';
import { SHAPE_FRAGMENT_SHADER } from './glsl/shapes.glsl';
import { LayerRasterizer } from './LayerRasterizer';

const BLEND_MODE_INDEX = new Map<BlendMode, number>(
  BLEND_MODES.map((m, i) => [m.value, i])
);

const SHAPE_KIND_INDEX: Record<ShapeLayer['shapeKind'], number> = {
  rect: 0,
  ellipse: 1,
  line: 2,
  polygon: 3,
  star: 4,
};

const TRANSFORM_FRAG = `${GLSL_HEADER}
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTex;
uniform vec2 uResolution;
uniform vec2 uTranslate;
uniform vec2 uScale;
uniform float uRotationRad;

void main() {
  vec2 d = (vUv - 0.5) * uResolution;
  vec2 p = d - vec2(uTranslate.x, -uTranslate.y);
  float c = cos(uRotationRad);
  float s = sin(uRotationRad);
  // Inverse screen-clockwise transform into bottom-up local pixels
  vec2 local = vec2(c * p.x - s * p.y, s * p.x + c * p.y);
  vec2 safeScale = vec2(
    abs(uScale.x) < 1e-4 ? (uScale.x < 0.0 ? -1e-4 : 1e-4) : uScale.x,
    abs(uScale.y) < 1e-4 ? (uScale.y < 0.0 ? -1e-4 : 1e-4) : uScale.y
  );
  local /= safeScale;
  vec2 srcUv = local / uResolution + 0.5;
  if (srcUv.x < 0.0 || srcUv.x > 1.0 || srcUv.y < 0.0 || srcUv.y > 1.0) {
    fragColor = vec4(0.0);
    return;
  }
  fragColor = texture(uTex, srcUv);
}
`;

const BLEND_FRAG = `${GLSL_HEADER}
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uDstTex;
uniform sampler2D uSrcTex;
uniform sampler2D uMaskTex;
uniform int uHasMask;
uniform int uMaskInvert;
uniform float uMaskFeather;
uniform float uOpacity;
uniform int uBlendMode;
uniform vec2 uResolution;

${GLSL_BLEND}

float sampleMaskValue(vec2 uv) {
  vec4 m = texture(uMaskTex, uv);
  float lum = dot(m.rgb, vec3(0.2126, 0.7152, 0.0722)) * m.a;
  if (uMaskFeather > 0.01) {
    vec2 px = uMaskFeather / uResolution;
    float sum = lum;
    sum += dot(texture(uMaskTex, uv + vec2(px.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    sum += dot(texture(uMaskTex, uv - vec2(px.x, 0.0)).rgb, vec3(0.2126, 0.7152, 0.0722));
    sum += dot(texture(uMaskTex, uv + vec2(0.0, px.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
    sum += dot(texture(uMaskTex, uv - vec2(0.0, px.y)).rgb, vec3(0.2126, 0.7152, 0.0722));
    lum = sum * 0.2;
  }
  return uMaskInvert == 1 ? (1.0 - lum) : lum;
}

void main() {
  vec4 dst = texture(uDstTex, vUv);
  vec4 src = texture(uSrcTex, vUv);
  float maskFactor = uHasMask == 1 ? clamp(sampleMaskValue(vUv), 0.0, 1.0) : 1.0;
  fragColor = compositeOver(dst, src, uOpacity * maskFactor, uBlendMode);
}
`;

const BLIT_FRAG = `${GLSL_HEADER}
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
void main() {
  fragColor = texture(uTex, vUv);
}
`;

const SOLID_BG_FRAG = `${GLSL_HEADER}
out vec4 fragColor;
uniform vec4 uColor;
void main() {
  fragColor = uColor;
}
`;

function isIdentityTransform(t: Transform2D): boolean {
  return (
    Math.abs(t.x) < 0.01 &&
    Math.abs(t.y) < 0.01 &&
    Math.abs(t.scaleX - 1) < 0.001 &&
    Math.abs(t.scaleY - 1) < 0.001 &&
    Math.abs(t.rotation) < 0.01
  );
}

function collectLayerIds(layers: Layer[], out = new Set<string>()): Set<string> {
  for (const l of layers) {
    out.add(l.id);
    if (l.kind === 'group') {
      collectLayerIds(l.children, out);
    }
  }
  return out;
}

function findLayerById(layers: Layer[], id: string): Layer | undefined {
  for (const l of layers) {
    if (l.id === id) return l;
    if (l.kind === 'group') {
      const found = findLayerById(l.children, id);
      if (found) return found;
    }
  }
  return undefined;
}

export class Compositor {
  readonly ctx: GLContext;
  readonly pool: FramebufferPool;
  readonly rasterizer: LayerRasterizer;
  readonly textureResolver: TextureResolver;
  private onAsyncUpdate?: () => void;

  constructor(
    canvas: HTMLCanvasElement,
    options?: {
      onAsyncUpdate?: () => void;
      onContextLost?: () => void;
      onContextRestored?: () => void;
    }
  ) {
    this.onAsyncUpdate = options?.onAsyncUpdate;
    this.ctx = new GLContext(canvas, options?.onContextLost, () => {
      this.pool.disposeAll();
      this.rasterizer.dispose();
      options?.onContextRestored?.();
    });
    this.pool = new FramebufferPool(this.ctx.gl);
    this.rasterizer = new LayerRasterizer(this.ctx, () => this.onAsyncUpdate?.());
    this.textureResolver = createTextureResolver(this.ctx);
  }

  get rendererName(): string {
    return this.ctx.rendererName;
  }

  hasAnimatedEffects(project: ProjectData): boolean {
    const checkEffects = (effects: EffectInstance[]): boolean => {
      for (const inst of effects) {
        if (!inst.enabled) continue;
        const def = getEffectDefinition(inst.effectId);
        if (def?.usesTime) return true;
        if (inst.animations) {
          for (const anim of Object.values(inst.animations)) {
            if (anim?.enabled) return true;
          }
        }
      }
      return false;
    };

    const checkLayers = (layers: Layer[]): boolean => {
      for (const l of layers) {
        if (!l.visible) continue;
        if (l.kind === 'generator') {
          const meta = GENERATOR_META[l.generatorKind];
          if (meta.usesTime && Number(l.generatorParams.speed ?? 0) !== 0) {
            return true;
          }
        }
        if (checkEffects(l.effects)) return true;
        if (l.kind === 'group' && checkLayers(l.children)) return true;
      }
      return false;
    };

    return checkLayers(project.layers) || checkEffects(project.globalEffects);
  }

  renderToScreen(project: ProjectData, timeSec: number): number {
    if (this.ctx.isContextLost) return 0;
    const t0 = performance.now();
    const w = Math.max(1, Math.round(project.width));
    const h = Math.max(1, Math.round(project.height));

    if (this.ctx.canvas.width !== w || this.ctx.canvas.height !== h) {
      this.ctx.canvas.width = w;
      this.ctx.canvas.height = h;
    }

    const activeIds = collectLayerIds(project.layers);
    this.rasterizer.pruneUnused(activeIds);

    const composite = this.renderProjectFbo(project, timeSec, w, h, project.transparentBackground);
    this.blitFboToScreen(composite.tex, w, h);
    this.pool.release(composite);
    this.pool.pruneExcept(w, h);
    return performance.now() - t0;
  }

  renderToCanvas(
    project: ProjectData,
    timeSec: number,
    targetWidth: number,
    targetHeight: number,
    transparentBg: boolean
  ): HTMLCanvasElement {
    const w = Math.max(1, Math.round(targetWidth));
    const h = Math.max(1, Math.round(targetHeight));
    const composite = this.renderProjectFbo(project, timeSec, w, h, transparentBg);

    const gl = this.ctx.gl;
    const pixels = new Uint8Array(w * h * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, composite.fbo);
    gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.pool.release(composite);

    const out = document.createElement('canvas');
    out.width = w;
    out.height = h;
    const c = out.getContext('2d');
    if (c) {
      const img = c.createImageData(w, h);
      // Flip vertically because WebGL readPixels row 0 is bottom
      const rowBytes = w * 4;
      for (let y = 0; y < h; y++) {
        const srcStart = (h - 1 - y) * rowBytes;
        const dstStart = y * rowBytes;
        img.data.set(pixels.subarray(srcStart, srcStart + rowBytes), dstStart);
      }
      c.putImageData(img, 0, 0);
    }
    return out;
  }

  private renderProjectFbo(
    project: ProjectData,
    timeSec: number,
    w: number,
    h: number,
    transparentBg: boolean
  ): FramebufferHandle {
    let accum = this.pool.acquire(w, h);
    if (transparentBg) {
      this.pool.clearHandle(accum, 0, 0, 0, 0);
    } else {
      const [r, g, b] = parseHexColorNormalized(project.backgroundColor);
      this.fillSolidColor(accum, r, g, b, 1.0);
    }

    accum = this.compositeLayers(
      project.layers,
      accum,
      project,
      timeSec,
      w,
      h
    );

    if (project.globalEffects.some((e) => e.enabled)) {
      const processed = this.runEffectStack(accum, project.globalEffects, timeSec, w, h);
      this.pool.release(accum);
      accum = processed;
    }

    return accum;
  }

  private compositeLayers(
    layers: Layer[],
    initialAccum: FramebufferHandle,
    project: ProjectData,
    timeSec: number,
    w: number,
    h: number
  ): FramebufferHandle {
    let accum = initialAccum;
    // layers[0] is top of visual stack -> render bottom-to-top
    for (let i = layers.length - 1; i >= 0; i--) {
      const layer = layers[i]!;
      if (!layer.visible || layer.opacity <= 0.001) continue;

      if (layer.kind === 'adjustment') {
        const enabledFx = layer.effects.filter((e) => e.enabled);
        if (enabledFx.length === 0) continue;
        const filtered = this.runEffectStack(accum, enabledFx, timeSec, w, h);
        const maskFbo = this.renderMaskFbo(layer.mask, project, timeSec, w, h);
        const nextAccum = this.blendFbos(
          accum,
          filtered,
          maskFbo,
          layer.mask,
          layer.opacity,
          layer.blendMode,
          w,
          h
        );
        this.pool.release(filtered);
        if (maskFbo) this.pool.release(maskFbo);
        this.pool.release(accum);
        accum = nextAccum;
        continue;
      }

      const layerFbo = this.renderSingleLayer(layer, project, timeSec, w, h);
      if (!layerFbo) continue;

      const maskFbo = this.renderMaskFbo(layer.mask, project, timeSec, w, h);
      const nextAccum = this.blendFbos(
        accum,
        layerFbo,
        maskFbo,
        layer.mask,
        layer.opacity,
        layer.blendMode,
        w,
        h
      );
      this.pool.release(layerFbo);
      if (maskFbo) this.pool.release(maskFbo);
      this.pool.release(accum);
      accum = nextAccum;
    }
    return accum;
  }

  private renderSingleLayer(
    layer: Layer,
    project: ProjectData,
    timeSec: number,
    w: number,
    h: number
  ): FramebufferHandle | null {
    let baseFbo: FramebufferHandle | null = null;

    if (layer.kind === 'generator') {
      baseFbo = this.renderGeneratorFbo(layer, timeSec, w, h);
    } else if (layer.kind === 'shape') {
      baseFbo = this.renderShapeFbo(layer, project.width, project.height, w, h);
    } else if (layer.kind === 'text') {
      const tex = this.rasterizer.getTextTexture(layer, project.width, project.height, w, h);
      baseFbo = this.applyTransformToTexture(tex, layer.transform, project.width, w, h);
    } else if (layer.kind === 'image') {
      const tex = this.rasterizer.getImageTexture(layer, w, h);
      if (!tex) return null;
      baseFbo = this.applyTransformToTexture(tex, layer.transform, project.width, w, h);
    } else if (layer.kind === 'group') {
      baseFbo = this.renderGroupFbo(layer, project, timeSec, w, h);
    }

    if (!baseFbo) return null;

    // Apply transform for GPU-generated/group layers when non-identity
    if (
      (layer.kind === 'generator' || layer.kind === 'shape' || layer.kind === 'group') &&
      !isIdentityTransform(layer.transform)
    ) {
      const transformed = this.applyTransformToTexture(
        baseFbo.tex,
        layer.transform,
        project.width,
        w,
        h
      );
      this.pool.release(baseFbo);
      baseFbo = transformed;
    }

    const enabledFx = layer.effects.filter((e) => e.enabled);
    if (enabledFx.length > 0) {
      const processed = this.runEffectStack(baseFbo, enabledFx, timeSec, w, h);
      this.pool.release(baseFbo);
      baseFbo = processed;
    }

    return baseFbo;
  }

  private renderGroupFbo(
    group: GroupLayer,
    project: ProjectData,
    timeSec: number,
    w: number,
    h: number
  ): FramebufferHandle {
    const empty = this.pool.acquire(w, h);
    this.pool.clearHandle(empty, 0, 0, 0, 0);
    return this.compositeLayers(group.children, empty, project, timeSec, w, h);
  }

  private renderMaskFbo(
    mask: MaskConfig | undefined,
    project: ProjectData,
    timeSec: number,
    w: number,
    h: number
  ): FramebufferHandle | null {
    if (!mask || !mask.enabled) return null;
    if (mask.sourceType === 'generator' && mask.generatorKind) {
      const fakeGen: GeneratorLayer = {
        id: '__mask_gen__',
        name: 'Mask',
        kind: 'generator',
        visible: true,
        locked: false,
        opacity: 1,
        blendMode: 'normal',
        transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
        effects: [],
        generatorKind: mask.generatorKind,
        generatorParams: mask.generatorParams ?? {},
      };
      return this.renderGeneratorFbo(fakeGen, timeSec, w, h);
    }
    if (mask.sourceType === 'layer' && mask.sourceLayerId) {
      const target = findLayerById(project.layers, mask.sourceLayerId);
      if (target && target.kind !== 'adjustment') {
        return this.renderSingleLayer(target, project, timeSec, w, h);
      }
    }
    return null;
  }

  private renderGeneratorFbo(
    layer: GeneratorLayer,
    timeSec: number,
    w: number,
    h: number
  ): FramebufferHandle {
    const out = this.pool.acquire(w, h);
    const meta = GENERATOR_META[layer.generatorKind];
    const fragSrc = getGeneratorFragmentShader(layer.generatorKind);
    const prog = this.ctx.getProgram(`gen:${layer.generatorKind}`, fragSrc);
    const gl = this.ctx.gl;

    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.program);

    const resLoc = this.ctx.getUniformLocation(prog, 'uResolution');
    if (resLoc) gl.uniform2f(resLoc, w, h);
    const timeLoc = this.ctx.getUniformLocation(prog, 'uTime');
    if (timeLoc) gl.uniform1f(timeLoc, timeSec);

    bindSchemaUniforms(
      this.ctx,
      prog,
      meta.params,
      layer.generatorParams,
      undefined,
      timeSec,
      this.textureResolver
    );

    this.ctx.drawFullscreenTriangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  }

  private renderShapeFbo(
    layer: ShapeLayer,
    logicalW: number,
    logicalH: number,
    w: number,
    h: number
  ): FramebufferHandle {
    const out = this.pool.acquire(w, h);
    const prog = this.ctx.getProgram('shape:sdf', SHAPE_FRAGMENT_SHADER);
    const gl = this.ctx.gl;
    const scaleFactor = w / Math.max(logicalW, 1);
    const scaleFactorY = h / Math.max(logicalH, 1);

    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.program);

    const set1f = (n: string, v: number) => {
      const loc = this.ctx.getUniformLocation(prog, n);
      if (loc) gl.uniform1f(loc, v);
    };
    const set1i = (n: string, v: number) => {
      const loc = this.ctx.getUniformLocation(prog, n);
      if (loc) gl.uniform1i(loc, v);
    };
    const set2f = (n: string, x: number, y: number) => {
      const loc = this.ctx.getUniformLocation(prog, n);
      if (loc) gl.uniform2f(loc, x, y);
    };
    const set3f = (n: string, hex: string) => {
      const [r, g, b] = parseHexColorNormalized(hex);
      const loc = this.ctx.getUniformLocation(prog, n);
      if (loc) gl.uniform3f(loc, r, g, b);
    };

    set2f('uResolution', w, h);
    set1i('uShapeKind', SHAPE_KIND_INDEX[layer.shapeKind]);
    set2f('uSize', layer.width * scaleFactor, layer.height * scaleFactorY);
    set1f('uCornerRadius', layer.cornerRadius * scaleFactor);
    set1f('uStrokeWidth', layer.strokeWidth * scaleFactor);
    set1i('uSides', layer.sides);
    set1f('uInnerRadius', layer.innerRadius);
    set3f('uFillColor', layer.fillColor);
    set3f('uStrokeColor', layer.strokeColor);

    this.ctx.drawFullscreenTriangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  }

  private applyTransformToTexture(
    srcTex: WebGLTexture,
    t: Transform2D,
    logicalW: number,
    w: number,
    h: number
  ): FramebufferHandle {
    const out = this.pool.acquire(w, h);
    if (isIdentityTransform(t)) {
      this.blitTexToFbo(srcTex, out, w, h);
      return out;
    }

    const scaleRatio = w / Math.max(logicalW, 1);
    const prog = this.ctx.getProgram('util:transform', TRANSFORM_FRAG);
    const gl = this.ctx.gl;

    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    const texLoc = this.ctx.getUniformLocation(prog, 'uTex');
    if (texLoc) gl.uniform1i(texLoc, 0);

    const resLoc = this.ctx.getUniformLocation(prog, 'uResolution');
    if (resLoc) gl.uniform2f(resLoc, w, h);

    const trLoc = this.ctx.getUniformLocation(prog, 'uTranslate');
    if (trLoc) gl.uniform2f(trLoc, t.x * scaleRatio, t.y * scaleRatio);

    const scLoc = this.ctx.getUniformLocation(prog, 'uScale');
    if (scLoc) gl.uniform2f(scLoc, t.scaleX, t.scaleY);

    const rotLoc = this.ctx.getUniformLocation(prog, 'uRotationRad');
    if (rotLoc) gl.uniform1f(rotLoc, (t.rotation * Math.PI) / 180);

    this.ctx.drawFullscreenTriangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  }

  private runEffectStack(
    inputFbo: FramebufferHandle,
    effects: EffectInstance[],
    timeSec: number,
    w: number,
    h: number
  ): FramebufferHandle {
    let current = this.pool.acquire(w, h);
    this.blitTexToFbo(inputFbo.tex, current, w, h);

    for (const inst of effects) {
      if (!inst.enabled) continue;
      const def = getEffectDefinition(inst.effectId);
      if (!def) continue;

      const next = this.runSingleEffect(current, def, inst, timeSec, w, h);
      this.pool.release(current);
      current = next;
    }
    return current;
  }

  private runSingleEffect(
    layerInput: FramebufferHandle,
    def: EffectDefinition,
    inst: EffectInstance,
    timeSec: number,
    w: number,
    h: number
  ): FramebufferHandle {
    const passes =
      def.passes && def.passes.length > 0
        ? def.passes
        : [{ fragmentShader: def.fragmentShader ?? '' }];

    let prevPassFbo = layerInput;
    let allocatedPrev: FramebufferHandle | null = null;
    const gl = this.ctx.gl;

    for (let i = 0; i < passes.length; i++) {
      const pass = passes[i]!;
      const scaleDiv = Math.max(1, pass.scale ?? 1);
      const pw = Math.max(1, Math.round(w / scaleDiv));
      const ph = Math.max(1, Math.round(h / scaleDiv));
      const isLast = i === passes.length - 1;
      const outW = isLast ? w : pw;
      const outH = isLast ? h : ph;

      const outFbo = this.pool.acquire(outW, outH);
      const fragSrc = buildFragmentShaderSource(def.params, pass.fragmentShader);
      const prog = this.ctx.getProgram(`fx:${def.id}:${i}`, fragSrc);

      gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo.fbo);
      gl.viewport(0, 0, outW, outH);
      gl.useProgram(prog.program);

      // TEXTURE0: uTex (previous pass)
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, prevPassFbo.tex);
      const uTexLoc = this.ctx.getUniformLocation(prog, 'uTex');
      if (uTexLoc) gl.uniform1i(uTexLoc, 0);

      // TEXTURE1: uInputTex (pre-effect texture)
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, layerInput.tex);
      const uInputLoc = this.ctx.getUniformLocation(prog, 'uInputTex');
      if (uInputLoc) gl.uniform1i(uInputLoc, 1);

      // TEXTURE7: uBlueNoiseTex
      gl.activeTexture(gl.TEXTURE7);
      gl.bindTexture(gl.TEXTURE_2D, this.ctx.getBlueNoiseTexture());
      const bnLoc = this.ctx.getUniformLocation(prog, 'uBlueNoiseTex');
      if (bnLoc) gl.uniform1i(bnLoc, 7);

      const resLoc = this.ctx.getUniformLocation(prog, 'uResolution');
      if (resLoc) gl.uniform2f(resLoc, outW, outH);
      const timeLoc = this.ctx.getUniformLocation(prog, 'uTime');
      if (timeLoc) gl.uniform1f(timeLoc, timeSec);
      const passLoc = this.ctx.getUniformLocation(prog, 'uPass');
      if (passLoc) gl.uniform1i(passLoc, i);

      const dir = pass.uniforms?.uPassDir;
      const dirLoc = this.ctx.getUniformLocation(prog, 'uPassDir');
      if (dirLoc) {
        if (Array.isArray(dir)) gl.uniform2f(dirLoc, dir[0], dir[1]);
        else gl.uniform2f(dirLoc, 1, 0);
      }

      bindSchemaUniforms(
        this.ctx,
        prog,
        def.params,
        inst.params,
        inst.animations,
        timeSec,
        this.textureResolver
      );

      this.ctx.drawFullscreenTriangle();
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      if (allocatedPrev) {
        this.pool.release(allocatedPrev);
      }
      allocatedPrev = outFbo;
      prevPassFbo = outFbo;
    }

    return allocatedPrev!;
  }

  private blendFbos(
    dst: FramebufferHandle,
    src: FramebufferHandle,
    maskFbo: FramebufferHandle | null,
    maskCfg: MaskConfig | undefined,
    opacity: number,
    blendMode: BlendMode,
    w: number,
    h: number
  ): FramebufferHandle {
    const out = this.pool.acquire(w, h);
    const prog = this.ctx.getProgram('util:blend', BLEND_FRAG);
    const gl = this.ctx.gl;

    gl.bindFramebuffer(gl.FRAMEBUFFER, out.fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.program);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, dst.tex);
    const dstLoc = this.ctx.getUniformLocation(prog, 'uDstTex');
    if (dstLoc) gl.uniform1i(dstLoc, 0);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    const srcLoc = this.ctx.getUniformLocation(prog, 'uSrcTex');
    if (srcLoc) gl.uniform1i(srcLoc, 1);

    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, maskFbo ? maskFbo.tex : src.tex);
    const maskLoc = this.ctx.getUniformLocation(prog, 'uMaskTex');
    if (maskLoc) gl.uniform1i(maskLoc, 2);

    const hasMaskLoc = this.ctx.getUniformLocation(prog, 'uHasMask');
    if (hasMaskLoc) gl.uniform1i(hasMaskLoc, maskFbo ? 1 : 0);

    const invLoc = this.ctx.getUniformLocation(prog, 'uMaskInvert');
    if (invLoc) gl.uniform1i(invLoc, maskCfg?.invert ? 1 : 0);

    const fthLoc = this.ctx.getUniformLocation(prog, 'uMaskFeather');
    if (fthLoc) gl.uniform1f(fthLoc, maskCfg?.feather ?? 0);

    const opLoc = this.ctx.getUniformLocation(prog, 'uOpacity');
    if (opLoc) gl.uniform1f(opLoc, opacity);

    const modeLoc = this.ctx.getUniformLocation(prog, 'uBlendMode');
    if (modeLoc) gl.uniform1i(modeLoc, BLEND_MODE_INDEX.get(blendMode) ?? 0);

    const resLoc = this.ctx.getUniformLocation(prog, 'uResolution');
    if (resLoc) gl.uniform2f(resLoc, w, h);

    this.ctx.drawFullscreenTriangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return out;
  }

  private fillSolidColor(
    target: FramebufferHandle,
    r: number,
    g: number,
    b: number,
    a: number
  ): void {
    const prog = this.ctx.getProgram('util:solid', SOLID_BG_FRAG);
    const gl = this.ctx.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.viewport(0, 0, target.width, target.height);
    gl.useProgram(prog.program);
    const colLoc = this.ctx.getUniformLocation(prog, 'uColor');
    if (colLoc) gl.uniform4f(colLoc, r, g, b, a);
    this.ctx.drawFullscreenTriangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private blitTexToFbo(srcTex: WebGLTexture, dst: FramebufferHandle, w: number, h: number): void {
    const prog = this.ctx.getProgram('util:blit', BLIT_FRAG);
    const gl = this.ctx.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst.fbo);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    const loc = this.ctx.getUniformLocation(prog, 'uTex');
    if (loc) gl.uniform1i(loc, 0);
    this.ctx.drawFullscreenTriangle();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  private blitFboToScreen(tex: WebGLTexture, w: number, h: number): void {
    const prog = this.ctx.getProgram('util:blit', BLIT_FRAG);
    const gl = this.ctx.gl;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.useProgram(prog.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    const loc = this.ctx.getUniformLocation(prog, 'uTex');
    if (loc) gl.uniform1i(loc, 0);
    this.ctx.drawFullscreenTriangle();
  }

  validateAllShaders(): { ok: boolean; total: number; errors: string[] } {
    const errors: string[] = [];
    let total = 0;
    for (const gen of GENERATOR_LIST) {
      total++;
      try {
        this.ctx.getProgram(`gen:${gen.kind}`, getGeneratorFragmentShader(gen.kind));
      } catch (err) {
        errors.push(`Generator ${gen.kind}: ${String(err)}`);
      }
    }
    total += 5;
    try {
      this.ctx.getProgram('shape:sdf', SHAPE_FRAGMENT_SHADER);
      this.ctx.getProgram('util:transform', TRANSFORM_FRAG);
      this.ctx.getProgram('util:blend', BLEND_FRAG);
      this.ctx.getProgram('util:blit', BLIT_FRAG);
      this.ctx.getProgram('util:solid', SOLID_BG_FRAG);
    } catch (err) {
      errors.push(`Core utility shader: ${String(err)}`);
    }
    for (const def of EFFECT_LIST) {
      const passes =
        def.passes && def.passes.length > 0
          ? def.passes
          : [{ fragmentShader: def.fragmentShader ?? '' }];
      for (let i = 0; i < passes.length; i++) {
        total++;
        try {
          const src = buildFragmentShaderSource(def.params, passes[i]!.fragmentShader);
          this.ctx.getProgram(`fx:${def.id}:${i}`, src);
        } catch (err) {
          errors.push(`Effect ${def.id} pass ${i}: ${String(err)}`);
        }
      }
    }
    return { ok: errors.length === 0, total, errors };
  }

  dispose(): void {
    this.pool.disposeAll();
    this.rasterizer.dispose();
    this.ctx.dispose();
  }
}
