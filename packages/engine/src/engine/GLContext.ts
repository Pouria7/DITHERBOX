import type { GradientStop } from '../effects/types';
import type { RenderCanvas } from '../platform';
import { getBlueNoiseTileData } from './blueNoise';
import { FULLSCREEN_VERT_SHADER } from './glsl/common.glsl';

export interface CompiledProgram {
  program: WebGLProgram;
  uniforms: Map<string, WebGLUniformLocation>;
}

function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length === 3) {
    const r = parseInt(clean[0]! + clean[0]!, 16) || 0;
    const g = parseInt(clean[1]! + clean[1]!, 16) || 0;
    const b = parseInt(clean[2]! + clean[2]!, 16) || 0;
    return [r, g, b];
  }
  const r = parseInt(clean.slice(0, 2), 16) || 0;
  const g = parseInt(clean.slice(2, 4), 16) || 0;
  const b = parseInt(clean.slice(4, 6), 16) || 0;
  return [r, g, b];
}

export class GLContext {
  readonly canvas: RenderCanvas;
  readonly gl: WebGL2RenderingContext;
  private quadVao: WebGLVertexArrayObject;
  private vertShader: WebGLShader;
  private programCache = new Map<string, CompiledProgram>();
  private gradientTexCache = new Map<string, WebGLTexture>();
  private blueNoiseTex: WebGLTexture | null = null;
  private gpuRendererName = 'WebGL2';
  private contextLost = false;
  private onContextLostCb?: () => void;
  private onContextRestoredCb?: () => void;

  constructor(
    canvas: RenderCanvas,
    onContextLost?: () => void,
    onContextRestored?: () => void
  ) {
    this.canvas = canvas;
    this.onContextLostCb = onContextLost;
    this.onContextRestoredCb = onContextRestored;

    const gl = canvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    }) as WebGL2RenderingContext | null;

    if (!gl) {
      throw new Error('WebGL2 is required for DITHERBOX engine but is not available.');
    }

    this.gl = gl;
    this.quadVao = this.createEmptyVao();
    this.vertShader = this.compileShader(gl.VERTEX_SHADER, FULLSCREEN_VERT_SHADER);
    this.detectRendererName();
    this.initBlueNoiseTexture();
    this.bindContextEvents();
  }

  private detectRendererName(): void {
    const ext = this.gl.getExtension('WEBGL_debug_renderer_info');
    if (ext) {
      const raw = this.gl.getParameter(ext.UNMASKED_RENDERER_WEBGL);
      if (typeof raw === 'string' && raw.trim()) {
        this.gpuRendererName = raw.replace(/^ANGLE \((.+)\)$/, '$1').slice(0, 64);
        return;
      }
    }
    const fallback = this.gl.getParameter(this.gl.RENDERER);
    this.gpuRendererName = typeof fallback === 'string' ? fallback : 'WebGL2';
  }

  get rendererName(): string {
    return this.gpuRendererName;
  }

  get isContextLost(): boolean {
    return this.contextLost;
  }

  private bindContextEvents(): void {
    const target = this.canvas as EventTarget;
    target.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.contextLost = true;
      this.onContextLostCb?.();
    });
    target.addEventListener('webglcontextrestored', () => {
      this.contextLost = false;
      this.programCache.clear();
      this.gradientTexCache.clear();
      this.blueNoiseTex = null;
      this.quadVao = this.createEmptyVao();
      this.vertShader = this.compileShader(this.gl.VERTEX_SHADER, FULLSCREEN_VERT_SHADER);
      this.initBlueNoiseTexture();
      this.onContextRestoredCb?.();
    });
  }

  private createEmptyVao(): WebGLVertexArrayObject {
    const vao = this.gl.createVertexArray();
    if (!vao) throw new Error('Failed to create WebGL2 VAO');
    return vao;
  }

  private initBlueNoiseTexture(): void {
    const { width, height, data } = getBlueNoiseTileData();
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create blue-noise texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
    gl.bindTexture(gl.TEXTURE_2D, null);
    this.blueNoiseTex = tex;
  }

  getBlueNoiseTexture(): WebGLTexture {
    if (!this.blueNoiseTex) {
      this.initBlueNoiseTexture();
    }
    return this.blueNoiseTex!;
  }

  private compileShader(type: number, source: string): WebGLShader {
    const gl = this.gl;
    const shader = gl.createShader(type);
    if (!shader) throw new Error('Failed to allocate WebGLShader');
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(shader) ?? 'Unknown compile error';
      gl.deleteShader(shader);
      const numbered = source
        .split('\n')
        .map((line, i) => `${String(i + 1).padStart(3, ' ')}: ${line}`)
        .join('\n');
      throw new Error(`GLSL compile error:\n${log}\n\n${numbered}`);
    }
    return shader;
  }

  getProgram(key: string, fragmentSource: string): CompiledProgram {
    const cached = this.programCache.get(key);
    if (cached) return cached;

    const gl = this.gl;
    const fragShader = this.compileShader(gl.FRAGMENT_SHADER, fragmentSource);
    const program = gl.createProgram();
    if (!program) {
      gl.deleteShader(fragShader);
      throw new Error('Failed to allocate WebGLProgram');
    }
    gl.attachShader(program, this.vertShader);
    gl.attachShader(program, fragShader);
    gl.linkProgram(program);
    gl.deleteShader(fragShader);

    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const log = gl.getProgramInfoLog(program) ?? 'Unknown link error';
      gl.deleteProgram(program);
      throw new Error(`GLSL link error (${key}):\n${log}`);
    }

    const compiled: CompiledProgram = {
      program,
      uniforms: new Map(),
    };
    this.programCache.set(key, compiled);
    return compiled;
  }

  getUniformLocation(compiled: CompiledProgram, name: string): WebGLUniformLocation | null {
    if (compiled.uniforms.has(name)) {
      return compiled.uniforms.get(name)!;
    }
    const loc = this.gl.getUniformLocation(compiled.program, name);
    if (loc !== null) {
      compiled.uniforms.set(name, loc);
    }
    return loc;
  }

  drawFullscreenTriangle(): void {
    const gl = this.gl;
    gl.bindVertexArray(this.quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  createTextureFromSource(
    source: TexImageSource,
    options?: { flipY?: boolean; repeat?: boolean; linear?: boolean }
  ): WebGLTexture {
    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create texture');
    const flipY = options?.flipY ?? true;
    const wrap = options?.repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
    const filter = options?.linear === false ? gl.NEAREST : gl.LINEAR;

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, flipY);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
    gl.bindTexture(gl.TEXTURE_2D, null);
    return tex;
  }

  updateTextureFromSource(
    tex: WebGLTexture,
    source: TexImageSource,
    options?: { flipY?: boolean }
  ): void {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, options?.flipY ?? true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  getGradientTexture(stops: GradientStop[]): WebGLTexture {
    const sorted = [...stops].sort((a, b) => a.pos - b.pos);
    const key = sorted.map((s) => `${s.pos.toFixed(4)}:${s.color}`).join('|');
    const existing = this.gradientTexCache.get(key);
    if (existing) return existing;

    const width = 256;
    const data = new Uint8Array(width * 4);
    const safeStops =
      sorted.length > 0
        ? sorted
        : [
            { pos: 0, color: '#000000' },
            { pos: 1, color: '#ffffff' },
          ];

    for (let x = 0; x < width; x++) {
      const t = x / (width - 1);
      let left = safeStops[0]!;
      let right = safeStops[safeStops.length - 1]!;
      for (let i = 0; i < safeStops.length - 1; i++) {
        const a = safeStops[i]!;
        const b = safeStops[i + 1]!;
        if (t >= a.pos && t <= b.pos) {
          left = a;
          right = b;
          break;
        }
      }
      if (t <= safeStops[0]!.pos) {
        left = safeStops[0]!;
        right = safeStops[0]!;
      } else if (t >= safeStops[safeStops.length - 1]!.pos) {
        left = safeStops[safeStops.length - 1]!;
        right = safeStops[safeStops.length - 1]!;
      }

      const span = Math.max(right.pos - left.pos, 1e-6);
      const frac = left === right ? 0 : Math.min(1, Math.max(0, (t - left.pos) / span));
      const c1 = parseHexRgb(left.color);
      const c2 = parseHexRgb(right.color);
      data[x * 4 + 0] = Math.round(c1[0] + (c2[0] - c1[0]) * frac);
      data[x * 4 + 1] = Math.round(c1[1] + (c2[1] - c1[1]) * frac);
      data[x * 4 + 2] = Math.round(c1[2] + (c2[2] - c1[2]) * frac);
      data[x * 4 + 3] = 255;
    }

    const gl = this.gl;
    const tex = gl.createTexture();
    if (!tex) throw new Error('Failed to create gradient LUT texture');
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.bindTexture(gl.TEXTURE_2D, null);

    // Prevent unbounded growth if user scrubs gradient stops continuously
    if (this.gradientTexCache.size > 64) {
      const oldestKey = this.gradientTexCache.keys().next().value;
      if (oldestKey !== undefined) {
        const oldTex = this.gradientTexCache.get(oldestKey);
        if (oldTex) gl.deleteTexture(oldTex);
        this.gradientTexCache.delete(oldestKey);
      }
    }

    this.gradientTexCache.set(key, tex);
    return tex;
  }

  dispose(): void {
    const gl = this.gl;
    for (const p of this.programCache.values()) {
      gl.deleteProgram(p.program);
    }
    this.programCache.clear();
    for (const t of this.gradientTexCache.values()) {
      gl.deleteTexture(t);
    }
    this.gradientTexCache.clear();
    if (this.blueNoiseTex) {
      gl.deleteTexture(this.blueNoiseTex);
      this.blueNoiseTex = null;
    }
    gl.deleteShader(this.vertShader);
    gl.deleteVertexArray(this.quadVao);
  }
}
