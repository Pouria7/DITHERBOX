import type {
  GradientStop,
  ParamAnimationConfig,
  ParamDef,
  ParamValue,
  PointValue,
  TextureValue,
} from './types';
import type { CompiledProgram, GLContext } from '../engine/GLContext';
import { getProceduralTextureCanvas } from '../engine/proceduralTextures';
import type { ResolvedAssets } from '../platform';
import { GLSL_BAYER } from '../engine/glsl/bayer.glsl';
import { GLSL_COLOR } from '../engine/glsl/color.glsl';
import { GLSL_COMMON, GLSL_HEADER } from '../engine/glsl/common.glsl';
import { GLSL_NOISE } from '../engine/glsl/noise.glsl';

export function parseHexColorNormalized(hex: unknown): [number, number, number] {
  if (typeof hex !== 'string') return [0, 0, 0];
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16) || 0;
    const g = parseInt(clean[1]! + clean[1]!, 16) || 0;
    const b = parseInt(clean[2]! + clean[2]!, 16) || 0;
    return [r / 255, g / 255, b / 255];
  }
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r / 255, g / 255, b / 255];
}

export function evaluateParamLfo(anim: ParamAnimationConfig, timeSec: number): number {
  const phase = ((timeSec * anim.speed + (anim.phase ?? 0)) % 1 + 1) % 1;
  let norm = 0.5;
  switch (anim.mode) {
    case 'sine':
      norm = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      break;
    case 'triangle':
      norm = phase < 0.5 ? phase * 2 : 2 - phase * 2;
      break;
    case 'saw':
      norm = phase;
      break;
    case 'pulse':
      norm = phase < 0.5 ? 0 : 1;
      break;
  }
  return anim.min + (anim.max - anim.min) * norm;
}

export function generateUniformDeclarations(params: ParamDef[]): string {
  const lines: string[] = [
    'uniform sampler2D uTex;',
    'uniform sampler2D uInputTex;',
    'uniform sampler2D uBlueNoiseTex;',
    'uniform vec2 uResolution;',
    'uniform float uTime;',
    'uniform int uPass;',
    'uniform vec2 uPassDir;',
  ];

  for (const p of params) {
    switch (p.type) {
      case 'slider':
      case 'number':
      case 'angle':
        lines.push(`uniform float u_${p.key};`);
        break;
      case 'checkbox':
      case 'select':
        lines.push(`uniform int u_${p.key};`);
        break;
      case 'color':
        lines.push(`uniform vec3 u_${p.key};`);
        break;
      case 'point':
        lines.push(`uniform vec2 u_${p.key};`);
        break;
      case 'gradient':
      case 'texture':
        lines.push(`uniform sampler2D u_${p.key};`);
        break;
      case 'palette':
        lines.push(`uniform vec3 u_${p.key}[16];`);
        lines.push(`uniform int u_${p.key}_count;`);
        break;
    }
  }

  return lines.join('\n');
}

export function buildFragmentShaderSource(params: ParamDef[], body: string): string {
  return [
    GLSL_HEADER,
    'in vec2 vUv;',
    'out vec4 fragColor;',
    generateUniformDeclarations(params),
    GLSL_COMMON,
    GLSL_NOISE,
    GLSL_COLOR,
    GLSL_BAYER,
    body,
  ].join('\n');
}

export interface TextureResolver {
  getCustomTexture(dataUrl: string): WebGLTexture | null;
  getPresetTexture(presetId: string): WebGLTexture;
  preloadCustomTextures(urls: string[]): Promise<void>;
}

export function createTextureResolver(
  ctx: GLContext,
  assets: ResolvedAssets,
  onAsyncUpdate?: () => void
): TextureResolver {
  const presetTextures = new Map<string, WebGLTexture>();
  const customTextures = new Map<string, WebGLTexture | 'loading'>();
  const pendingLoads = new Map<string, Promise<WebGLTexture | null>>();

  const loadCustom = (dataUrl: string): Promise<WebGLTexture | null> => {
    const existing = customTextures.get(dataUrl);
    if (existing && existing !== 'loading') return Promise.resolve(existing);
    const inflight = pendingLoads.get(dataUrl);
    if (inflight) return inflight;

    customTextures.set(dataUrl, 'loading');
    const promise = assets
      .loadImage(dataUrl)
      .then((img) => {
        const tex = ctx.createTextureFromSource(img as TexImageSource, {
          repeat: true,
          linear: true,
          flipY: true,
        });
        customTextures.set(dataUrl, tex);
        pendingLoads.delete(dataUrl);
        onAsyncUpdate?.();
        return tex;
      })
      .catch(() => {
        customTextures.delete(dataUrl);
        pendingLoads.delete(dataUrl);
        return null;
      });
    pendingLoads.set(dataUrl, promise);
    return promise;
  };

  return {
    getPresetTexture(presetId: string): WebGLTexture {
      const existing = presetTextures.get(presetId);
      if (existing) return existing;
      const canvas = getProceduralTextureCanvas(presetId, assets.createCanvas);
      const tex = ctx.createTextureFromSource(canvas, { repeat: true, linear: true, flipY: true });
      presetTextures.set(presetId, tex);
      return tex;
    },
    getCustomTexture(dataUrl: string): WebGLTexture | null {
      const cached = customTextures.get(dataUrl);
      if (cached && cached !== 'loading') return cached;
      if (cached === 'loading') return null;
      void loadCustom(dataUrl);
      return null;
    },
    async preloadCustomTextures(urls: string[]): Promise<void> {
      const unique = Array.from(new Set(urls.filter(Boolean)));
      await Promise.all(unique.map((url) => loadCustom(url)));
    },
  };
}

export function getDefaultParams(params: ParamDef[]): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  for (const p of params) {
    if (p.type === 'point') {
      out[p.key] = { ...p.default };
    } else if (p.type === 'gradient') {
      out[p.key] = p.default.map((s) => ({ ...s }));
    } else if (p.type === 'palette') {
      out[p.key] = [...p.default];
    } else if (p.type === 'texture') {
      out[p.key] = { ...p.default };
    } else {
      out[p.key] = p.default;
    }
  }
  return out;
}

export function bindSchemaUniforms(
  ctx: GLContext,
  program: CompiledProgram,
  paramsSchema: ParamDef[],
  values: Record<string, ParamValue>,
  animations: Record<string, ParamAnimationConfig> | undefined,
  timeSec: number,
  textureResolver: TextureResolver
): void {
  const gl = ctx.gl;
  // TEXTURE0 = uTex, TEXTURE1 = uInputTex, TEXTURE7 = uBlueNoiseTex; user samplers start at TEXTURE2
  let nextTextureUnit = 2;

  for (const p of paramsSchema) {
    const rawVal = values[p.key] ?? p.default;

    switch (p.type) {
      case 'slider':
      case 'number':
      case 'angle': {
        let num = typeof rawVal === 'number' ? rawVal : p.default;
        const anim = animations?.[p.key];
        if (anim?.enabled) {
          num = evaluateParamLfo(anim, timeSec);
        }
        const loc = ctx.getUniformLocation(program, `u_${p.key}`);
        if (loc) gl.uniform1f(loc, num);
        break;
      }

      case 'checkbox': {
        const loc = ctx.getUniformLocation(program, `u_${p.key}`);
        if (loc) gl.uniform1i(loc, rawVal ? 1 : 0);
        break;
      }

      case 'select': {
        let intVal = 0;
        if (typeof rawVal === 'number') {
          intVal = Math.round(rawVal);
        } else if (typeof rawVal === 'string') {
          intVal = p.shaderMap?.[rawVal] ?? (parseInt(rawVal, 10) || 0);
        }
        const loc = ctx.getUniformLocation(program, `u_${p.key}`);
        if (loc) gl.uniform1i(loc, intVal);
        break;
      }

      case 'color': {
        const [r, g, b] = parseHexColorNormalized(rawVal);
        const loc = ctx.getUniformLocation(program, `u_${p.key}`);
        if (loc) gl.uniform3f(loc, r, g, b);
        break;
      }

      case 'point': {
        const pt = (typeof rawVal === 'object' && rawVal !== null && 'x' in rawVal
          ? rawVal
          : p.default) as PointValue;
        const loc = ctx.getUniformLocation(program, `u_${p.key}`);
        // Convert top-left UI coordinates (y=0 top) to WebGL UV coordinates (y=1 top)
        if (loc) gl.uniform2f(loc, pt.x, 1.0 - pt.y);
        break;
      }

      case 'gradient': {
        const stops = Array.isArray(rawVal) ? (rawVal as GradientStop[]) : p.default;
        const tex = ctx.getGradientTexture(stops);
        const unit = nextTextureUnit++;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        const loc = ctx.getUniformLocation(program, `u_${p.key}`);
        if (loc) gl.uniform1i(loc, unit);
        break;
      }

      case 'texture': {
        const texVal = (typeof rawVal === 'object' && rawVal !== null && 'kind' in rawVal
          ? rawVal
          : p.default) as TextureValue;
        let tex: WebGLTexture | null = null;
        if (texVal.kind === 'dataUrl' && texVal.dataUrl) {
          tex = textureResolver.getCustomTexture(texVal.dataUrl);
        }
        if (!tex) {
          const presetId = texVal.kind === 'preset' ? texVal.presetId : 'paper-warm';
          tex = textureResolver.getPresetTexture(presetId);
        }
        const unit = nextTextureUnit++;
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, tex);
        const loc = ctx.getUniformLocation(program, `u_${p.key}`);
        if (loc) gl.uniform1i(loc, unit);
        break;
      }

      case 'palette': {
        const colors = Array.isArray(rawVal) ? (rawVal as string[]) : p.default;
        const count = Math.min(16, Math.max(1, colors.length));
        const flat = new Float32Array(16 * 3);
        for (let i = 0; i < count; i++) {
          const [r, g, b] = parseHexColorNormalized(colors[i] ?? '#000000');
          flat[i * 3 + 0] = r;
          flat[i * 3 + 1] = g;
          flat[i * 3 + 2] = b;
        }
        const arrLoc = ctx.getUniformLocation(program, `u_${p.key}`);
        if (arrLoc) gl.uniform3fv(arrLoc, flat);
        const cntLoc = ctx.getUniformLocation(program, `u_${p.key}_count`);
        if (cntLoc) gl.uniform1i(cntLoc, count);
        break;
      }
    }
  }
}
