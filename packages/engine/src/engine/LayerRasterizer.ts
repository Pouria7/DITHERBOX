import type { ResolvedAssets, Surface2D } from '../platform';
import type {
  HtmlLayer,
  ImageLayer,
  Layer,
  LayerFillGradient,
  LayerFillType,
  ProjectData,
  ShapeLayer,
  TextLayer,
} from '../types/project';
import type { GLContext } from './GLContext';

export interface BindElementOptions {
  /** Optional fallback CanvasImageSource (or callback returning one) used when Chromium HTML-in-Canvas is unavailable */
  fallbackSource?: CanvasImageSource | (() => CanvasImageSource | null);
}

export interface HtmlInCanvasSupport {
  webgl: boolean;
  canvas2d: boolean;
  supported: boolean;
}

export interface HtmlTextureResult {
  tex: WebGLTexture;
  directElementDims?: { w: number; h: number };
}

interface BoundElementEntry {
  element: unknown;
  fallbackSource?: CanvasImageSource | (() => CanvasImageSource | null);
  version: number;
}

interface CachedLayerTex {
  tex: WebGLTexture;
  hash: string;
}

function getSourceDimensions(src: CanvasImageSource): { w: number; h: number } {
  if ('naturalWidth' in src && typeof src.naturalWidth === 'number' && src.naturalWidth > 0) {
    return { w: src.naturalWidth, h: src.naturalHeight };
  }
  if (
    'width' in src &&
    typeof src.width === 'number' &&
    'height' in src &&
    typeof src.height === 'number'
  ) {
    return { w: src.width, h: src.height };
  }
  return { w: 0, h: 0 };
}

function measureBoundElement(el: unknown): { w: number; h: number } {
  if (el && typeof el === 'object') {
    const obj = el as {
      offsetWidth?: unknown;
      offsetHeight?: unknown;
      getBoundingClientRect?: () => { width: number; height: number };
    };
    if (
      typeof obj.offsetWidth === 'number' &&
      typeof obj.offsetHeight === 'number' &&
      obj.offsetWidth > 0 &&
      obj.offsetHeight > 0
    ) {
      return { w: Math.round(obj.offsetWidth), h: Math.round(obj.offsetHeight) };
    }
    if (typeof obj.getBoundingClientRect === 'function') {
      const rect = obj.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        return { w: Math.round(rect.width), h: Math.round(rect.height) };
      }
    }
  }
  return { w: 0, h: 0 };
}

function computeFitRect(
  srcW: number,
  srcH: number,
  boxW: number,
  boxH: number,
  fitMode: HtmlLayer['fitMode']
): { dw: number; dh: number } {
  if (fitMode === 'contain') {
    const s = Math.min(boxW / Math.max(srcW, 1), boxH / Math.max(srcH, 1));
    return { dw: srcW * s, dh: srcH * s };
  }
  if (fitMode === 'cover') {
    const s = Math.max(boxW / Math.max(srcW, 1), boxH / Math.max(srcH, 1));
    return { dw: srcW * s, dh: srcH * s };
  }
  if (fitMode === 'stretch') {
    return { dw: boxW, dh: boxH };
  }
  return { dw: srcW, dh: srcH };
}

export interface FillBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CanvasFillOptions {
  fillType?: LayerFillType;
  fillGradient?: LayerFillGradient;
  solidColor: string;
}

/**
 * Resolves a Canvas2D fillStyle (solid color string or CanvasGradient) for TextLayer and ShapeLayer.
 */
export function resolveCanvasFillStyle(
  c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  options: CanvasFillOptions,
  bounds: FillBounds
): string | CanvasGradient {
  const grad = options.fillGradient;
  if (options.fillType !== 'gradient' || !grad || !Array.isArray(grad.stops)) {
    return options.solidColor;
  }

  const validStops = grad.stops
    .filter((s) => s && typeof s.color === 'string' && s.color.trim().length > 0)
    .map((s) => ({
      pos: Math.max(0, Math.min(1, Number.isFinite(s.pos) ? s.pos : 0)),
      color: s.color,
    }))
    .sort((a, b) => a.pos - b.pos);

  if (validStops.length === 0) {
    return options.solidColor;
  }

  const w = Math.max(1, bounds.width);
  const h = Math.max(1, bounds.height);

  let canvasGrad: CanvasGradient;
  if (grad.kind === 'radial') {
    const cx = bounds.x + (grad.center?.x ?? 0.5) * w;
    const cy = bounds.y + (grad.center?.y ?? 0.5) * h;
    const radiusScale = Math.max(0.01, Number.isFinite(grad.radius) ? (grad.radius as number) : 0.65);
    const r = Math.max(1, Math.max(w, h) * radiusScale);
    canvasGrad = c.createRadialGradient(cx, cy, 0, cx, cy, r);
  } else {
    const angleDeg = Number.isFinite(grad.angle) ? grad.angle : 135;
    const rad = (angleDeg * Math.PI) / 180;
    const dx = Math.cos(rad);
    const dy = Math.sin(rad);
    const halfLen = Math.max(0.5, (Math.abs(dx) * w + Math.abs(dy) * h) * 0.5);
    const cx = bounds.x + w * 0.5;
    const cy = bounds.y + h * 0.5;
    canvasGrad = c.createLinearGradient(
      cx - dx * halfLen,
      cy - dy * halfLen,
      cx + dx * halfLen,
      cy + dy * halfLen
    );
  }

  for (const stop of validStops) {
    canvasGrad.addColorStop(stop.pos, stop.color);
  }

  return canvasGrad;
}

function serializeFillHash(fillType?: LayerFillType, fillGradient?: LayerFillGradient): string {
  if (fillType !== 'gradient' || !fillGradient) {
    return 'solid';
  }
  const stops = Array.isArray(fillGradient.stops)
    ? fillGradient.stops
        .map((s) => `${(Number.isFinite(s.pos) ? s.pos : 0).toFixed(4)}:${s.color}`)
        .join(',')
    : '';
  const cx = fillGradient.center?.x ?? 0.5;
  const cy = fillGradient.center?.y ?? 0.5;
  const rad = fillGradient.radius ?? 0.65;
  const ang = Number.isFinite(fillGradient.angle) ? fillGradient.angle : 135;
  return `gradient:${fillGradient.kind}:${ang}:${cx}:${cy}:${rad}:${stops}`;
}

function drawRoundedPath(
  c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.max(0, Math.min(r, w * 0.5, h * 0.5));
  c.beginPath();
  c.moveTo(x + rad, y);
  c.lineTo(x + w - rad, y);
  c.quadraticCurveTo(x + w, y, x + w, y + rad);
  c.lineTo(x + w, y + h - rad);
  c.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  c.lineTo(x + rad, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - rad);
  c.lineTo(x, y + rad);
  c.quadraticCurveTo(x, y, x + rad, y);
  c.closePath();
}

export class LayerRasterizer {
  private ctx: GLContext;
  private assets: ResolvedAssets;
  private layerCache = new Map<string, CachedLayerTex>();
  private decodedImages = new Map<string, CanvasImageSource | 'loading' | 'error'>();
  private pendingLoads = new Map<string, Promise<CanvasImageSource | null>>();
  private boundElements = new Map<string, BoundElementEntry>();
  private bindVersion = 1;
  private canvas2d: Surface2D;
  private onAssetLoaded?: () => void;

  constructor(ctx: GLContext, assets: ResolvedAssets, onAssetLoaded?: () => void) {
    this.ctx = ctx;
    this.assets = assets;
    this.onAssetLoaded = onAssetLoaded;
    this.canvas2d = this.assets.createCanvas(1, 1);
  }

  private ensureImageLoad(dataUrl: string): Promise<CanvasImageSource | null> {
    const existing = this.decodedImages.get(dataUrl);
    if (existing && existing !== 'loading' && existing !== 'error') {
      return Promise.resolve(existing);
    }
    if (existing === 'error') {
      return Promise.resolve(null);
    }
    const inflight = this.pendingLoads.get(dataUrl);
    if (inflight) return inflight;

    this.decodedImages.set(dataUrl, 'loading');
    const promise = this.assets
      .loadImage(dataUrl)
      .then((img) => {
        this.decodedImages.set(dataUrl, img);
        this.pendingLoads.delete(dataUrl);
        this.onAssetLoaded?.();
        return img;
      })
      .catch(() => {
        this.decodedImages.set(dataUrl, 'error');
        this.pendingLoads.delete(dataUrl);
        return null;
      });
    this.pendingLoads.set(dataUrl, promise);
    return promise;
  }

  async preloadProject(project: ProjectData): Promise<void> {
    const urls = new Set<string>();
    const collect = (layers: Layer[]) => {
      for (const l of layers) {
        if (l.kind === 'image' && l.dataUrl) {
          urls.add(l.dataUrl);
        }
        if (l.mask?.sourceType === 'bitmap' && l.mask.bitmap?.dataUrl) {
          urls.add(l.mask.bitmap.dataUrl);
        }
        if (l.kind === 'group') {
          collect(l.children);
        }
      }
    };
    collect(project.layers);
    await Promise.all(Array.from(urls, (url) => this.ensureImageLoad(url)));
  }

  invalidateTextCaches(): void {
    for (const entry of this.layerCache.values()) {
      if (entry.hash.startsWith('text:')) {
        entry.hash = '';
      }
    }
  }

  private getTextHash(
    layer: TextLayer,
    logicalW: number,
    logicalH: number,
    pixelW: number,
    pixelH: number
  ): string {
    return [
      'text',
      logicalW,
      logicalH,
      pixelW,
      pixelH,
      layer.text,
      layer.fontFamily,
      layer.fontSize,
      layer.fontWeight,
      layer.letterSpacing,
      layer.lineHeight,
      layer.align,
      layer.color,
      serializeFillHash(layer.fillType, layer.fillGradient),
      layer.italic ? 1 : 0,
      layer.uppercase ? 1 : 0,
      layer.maxWidth,
      layer.strokeColor,
      layer.strokeWidth,
    ].join('|');
  }

  private getShapeHash(
    layer: ShapeLayer,
    logicalW: number,
    logicalH: number,
    pixelW: number,
    pixelH: number
  ): string {
    return [
      'shape',
      logicalW,
      logicalH,
      pixelW,
      pixelH,
      layer.shapeKind,
      layer.fillColor,
      serializeFillHash(layer.fillType, layer.fillGradient),
      layer.strokeColor,
      layer.strokeWidth,
      layer.width,
      layer.height,
      layer.cornerRadius,
      layer.sides,
      layer.innerRadius,
    ].join('|');
  }

  private getImageHash(layer: ImageLayer, pixelW: number, pixelH: number): string {
    return [
      'image',
      pixelW,
      pixelH,
      layer.fitMode,
      layer.dataUrl.length,
      layer.dataUrl.slice(0, 64),
      layer.dataUrl.slice(-32),
    ].join('|');
  }

  getTextTexture(
    layer: TextLayer,
    logicalW: number,
    logicalH: number,
    pixelW = logicalW,
    pixelH = logicalH
  ): WebGLTexture {
    const hash = this.getTextHash(layer, logicalW, logicalH, pixelW, pixelH);
    const cached = this.layerCache.get(layer.id);
    if (cached && cached.hash === hash) {
      return cached.tex;
    }

    this.canvas2d.width = pixelW;
    this.canvas2d.height = pixelH;
    const c = this.canvas2d.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (c) {
      c.save();
      c.clearRect(0, 0, pixelW, pixelH);
      const sx = pixelW / Math.max(logicalW, 1);
      const sy = pixelH / Math.max(logicalH, 1);
      c.scale(sx, sy);

      const rawText = layer.uppercase ? layer.text.toUpperCase() : layer.text;
      const fontStyle = layer.italic ? 'italic' : 'normal';
      c.font = `${fontStyle} ${layer.fontWeight} ${layer.fontSize}px "${layer.fontFamily}", sans-serif`;
      c.textBaseline = 'top';

      const paragraphs = rawText.split('\n');
      const lines: string[] = [];

      const measureLine = (str: string): number => {
        if (!str) return 0;
        const base = c.measureText(str).width;
        const extra = Math.max(0, str.length - 1) * layer.letterSpacing;
        return base + extra;
      };

      for (const para of paragraphs) {
        if (layer.maxWidth > 20) {
          const words = para.split(' ');
          let current = '';
          for (const word of words) {
            const candidate = current ? `${current} ${word}` : word;
            if (current && measureLine(candidate) > layer.maxWidth) {
              lines.push(current);
              current = word;
            } else {
              current = candidate;
            }
          }
          lines.push(current);
        } else {
          lines.push(para);
        }
      }

      const linePx = layer.fontSize * layer.lineHeight;
      const totalHeight = Math.max(linePx, lines.length * linePx);
      const lineWidths = lines.map(measureLine);
      const blockWidth = Math.max(1, ...lineWidths);
      const containerWidth = layer.maxWidth > 20 ? Math.max(blockWidth, layer.maxWidth) : blockWidth;

      const startY = logicalH * 0.5 - totalHeight * 0.5;
      const blockLeft = logicalW * 0.5 - containerWidth * 0.5;

      const lineXs: number[] = [];
      let minX = Number.POSITIVE_INFINITY;
      let maxX = Number.NEGATIVE_INFINITY;
      for (let i = 0; i < lines.length; i++) {
        const lw = lineWidths[i]!;
        let x = blockLeft;
        if (layer.align === 'center') {
          x = logicalW * 0.5 - lw * 0.5;
        } else if (layer.align === 'right') {
          x = blockLeft + (containerWidth - lw);
        }
        lineXs.push(x);
        if (lw > 0) {
          minX = Math.min(minX, x);
          maxX = Math.max(maxX, x + lw);
        }
      }

      const textBounds: FillBounds =
        minX < maxX
          ? { x: minX, y: startY, width: maxX - minX, height: totalHeight }
          : { x: blockLeft, y: startY, width: Math.max(1, containerWidth), height: totalHeight };

      c.fillStyle = resolveCanvasFillStyle(
        c,
        {
          fillType: layer.fillType,
          fillGradient: layer.fillGradient,
          solidColor: layer.color,
        },
        textBounds
      );

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const x = lineXs[i]!;
        const y = startY + i * linePx;

        if (Math.abs(layer.letterSpacing) < 0.1) {
          if (layer.strokeWidth > 0) {
            c.lineWidth = layer.strokeWidth * 2;
            c.lineJoin = 'round';
            c.strokeStyle = layer.strokeColor;
            c.strokeText(line, x, y);
          }
          c.fillText(line, x, y);
        } else {
          let cursorX = x;
          for (const ch of line) {
            if (layer.strokeWidth > 0) {
              c.lineWidth = layer.strokeWidth * 2;
              c.lineJoin = 'round';
              c.strokeStyle = layer.strokeColor;
              c.strokeText(ch, cursorX, y);
            }
            c.fillText(ch, cursorX, y);
            cursorX += c.measureText(ch).width + layer.letterSpacing;
          }
        }
      }
      c.restore();
    }

    if (cached) {
      this.ctx.updateTextureFromSource(cached.tex, this.canvas2d, { flipY: true });
      cached.hash = hash;
      return cached.tex;
    }

    const tex = this.ctx.createTextureFromSource(this.canvas2d, {
      flipY: true,
      repeat: false,
      linear: true,
    });
    this.layerCache.set(layer.id, { tex, hash });
    return tex;
  }

  getShapeTexture(
    layer: ShapeLayer,
    logicalW: number,
    logicalH: number,
    pixelW = logicalW,
    pixelH = logicalH
  ): WebGLTexture {
    const hash = this.getShapeHash(layer, logicalW, logicalH, pixelW, pixelH);
    const cached = this.layerCache.get(layer.id);
    if (cached && cached.hash === hash) {
      return cached.tex;
    }

    this.canvas2d.width = pixelW;
    this.canvas2d.height = pixelH;
    const c = this.canvas2d.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (c) {
      c.save();
      c.clearRect(0, 0, pixelW, pixelH);
      const sx = pixelW / Math.max(logicalW, 1);
      const sy = pixelH / Math.max(logicalH, 1);
      c.scale(sx, sy);

      const cx = logicalW * 0.5;
      const cy = logicalH * 0.5;
      const shapeW = Math.max(2, layer.width);
      const shapeH = Math.max(2, layer.height);
      const halfW = shapeW * 0.5;
      const halfH = shapeH * 0.5;

      const fillOptions: CanvasFillOptions = {
        fillType: layer.fillType,
        fillGradient: layer.fillGradient,
        solidColor: layer.fillColor,
      };

      if (layer.shapeKind === 'line') {
        const thickness = Math.max(layer.strokeWidth, 4);
        const lineBounds: FillBounds = {
          x: cx - halfW,
          y: cy - thickness * 0.5,
          width: shapeW,
          height: thickness,
        };
        c.beginPath();
        c.moveTo(cx - halfW, cy);
        c.lineTo(cx + halfW, cy);
        c.lineCap = 'round';
        c.lineWidth = thickness;
        c.strokeStyle = resolveCanvasFillStyle(c, fillOptions, lineBounds);
        c.stroke();
      } else {
        const shapeBounds: FillBounds = {
          x: cx - halfW,
          y: cy - halfH,
          width: shapeW,
          height: shapeH,
        };

        if (layer.shapeKind === 'rect') {
          drawRoundedPath(c, shapeBounds.x, shapeBounds.y, shapeW, shapeH, layer.cornerRadius);
        } else if (layer.shapeKind === 'ellipse') {
          c.beginPath();
          c.ellipse(cx, cy, halfW, halfH, 0, 0, Math.PI * 2);
          c.closePath();
        } else if (layer.shapeKind === 'polygon') {
          const n = Math.max(3, Math.round(layer.sides));
          c.beginPath();
          for (let i = 0; i < n; i++) {
            const theta = Math.PI / n + i * ((Math.PI * 2) / n);
            const vx = cx + Math.sin(theta) * halfW;
            const vy = cy - Math.cos(theta) * halfH;
            if (i === 0) c.moveTo(vx, vy);
            else c.lineTo(vx, vy);
          }
          c.closePath();
        } else {
          const n = Math.max(3, Math.round(layer.sides));
          const inner = Math.max(0.1, Math.min(0.95, layer.innerRadius));
          const count = n * 2;
          c.beginPath();
          for (let i = 0; i < count; i++) {
            const theta = (i + 1) * (Math.PI / n);
            const rScale = i % 2 === 0 ? 1 : inner;
            const vx = cx + Math.sin(theta) * halfW * rScale;
            const vy = cy - Math.cos(theta) * halfH * rScale;
            if (i === 0) c.moveTo(vx, vy);
            else c.lineTo(vx, vy);
          }
          c.closePath();
        }

        c.fillStyle = resolveCanvasFillStyle(c, fillOptions, shapeBounds);
        c.fill();

        if (layer.strokeWidth > 0.1) {
          c.lineWidth = layer.strokeWidth;
          c.lineJoin = 'round';
          c.strokeStyle = layer.strokeColor;
          c.stroke();
        }
      }

      c.restore();
    }

    if (cached) {
      this.ctx.updateTextureFromSource(cached.tex, this.canvas2d, { flipY: true });
      cached.hash = hash;
      return cached.tex;
    }

    const tex = this.ctx.createTextureFromSource(this.canvas2d, {
      flipY: true,
      repeat: false,
      linear: true,
    });
    this.layerCache.set(layer.id, { tex, hash });
    return tex;
  }

  getImageTexture(layer: ImageLayer, pixelW: number, pixelH: number): WebGLTexture | null {
    if (!layer.dataUrl) return null;

    const imgEntry = this.decodedImages.get(layer.dataUrl);
    if (!imgEntry) {
      void this.ensureImageLoad(layer.dataUrl);
      return null;
    }
    if (imgEntry === 'loading' || imgEntry === 'error') {
      return null;
    }

    const hash = this.getImageHash(layer, pixelW, pixelH);
    const cached = this.layerCache.get(layer.id);
    if (cached && cached.hash === hash) {
      return cached.tex;
    }

    this.canvas2d.width = pixelW;
    this.canvas2d.height = pixelH;
    const c = this.canvas2d.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (c) {
      c.clearRect(0, 0, pixelW, pixelH);
      const dims = getSourceDimensions(imgEntry);
      const iw = dims.w || layer.naturalWidth || pixelW;
      const ih = dims.h || layer.naturalHeight || pixelH;

      let dw = iw;
      let dh = ih;
      if (layer.fitMode === 'contain') {
        const s = Math.min(pixelW / Math.max(iw, 1), pixelH / Math.max(ih, 1));
        dw = iw * s;
        dh = ih * s;
      } else if (layer.fitMode === 'cover') {
        const s = Math.max(pixelW / Math.max(iw, 1), pixelH / Math.max(ih, 1));
        dw = iw * s;
        dh = ih * s;
      } else if (layer.fitMode === 'stretch') {
        dw = pixelW;
        dh = pixelH;
      } else {
        // original
        const scale = Math.min(pixelW / Math.max(iw, 1), pixelH / Math.max(ih, 1));
        if (pixelW > iw || pixelH > ih) {
          dw = iw;
          dh = ih;
        } else {
          void scale;
        }
      }

      const dx = (pixelW - dw) * 0.5;
      const dy = (pixelH - dh) * 0.5;
      c.drawImage(imgEntry, dx, dy, dw, dh);
    }

    if (cached) {
      this.ctx.updateTextureFromSource(cached.tex, this.canvas2d, { flipY: true });
      cached.hash = hash;
      return cached.tex;
    }

    const tex = this.ctx.createTextureFromSource(this.canvas2d, {
      flipY: true,
      repeat: false,
      linear: true,
    });
    this.layerCache.set(layer.id, { tex, hash });
    return tex;
  }

  bindElement(elementId: string, element: unknown | null, options?: BindElementOptions): void {
    const key = elementId.trim();
    if (!key) return;
    if (element == null) {
      this.boundElements.delete(key);
    } else {
      this.boundElements.set(key, {
        element,
        fallbackSource: options?.fallbackSource,
        version: ++this.bindVersion,
      });
    }
    for (const entry of this.layerCache.values()) {
      if (entry.hash.startsWith('html')) {
        entry.hash = '';
      }
    }
  }

  markElementDirty(elementId?: string): void {
    if (elementId) {
      const entry = this.boundElements.get(elementId.trim());
      if (entry) {
        entry.version = ++this.bindVersion;
      }
    } else {
      for (const entry of this.boundElements.values()) {
        entry.version = ++this.bindVersion;
      }
    }
    for (const cached of this.layerCache.values()) {
      if (cached.hash.startsWith('html')) {
        cached.hash = '';
      }
    }
  }

  clearBoundElements(): void {
    this.boundElements.clear();
  }

  getHtmlInCanvasSupport(): HtmlInCanvasSupport {
    const glRec = this.ctx.gl as unknown as Record<string, unknown>;
    const webgl =
      typeof glRec.texElementSubImage2D === 'function' ||
      typeof glRec.texElementImage2D === 'function';
    const c = this.canvas2d.getContext('2d') as unknown as Record<string, unknown> | null;
    const canvas2d = Boolean(c && typeof c.drawElementImage === 'function');
    return { webgl, canvas2d, supported: webgl || canvas2d };
  }

  private tryUploadElementViaWebGL(
    tex: WebGLTexture,
    element: unknown,
    uploadW: number,
    uploadH: number
  ): boolean {
    const gl = this.ctx.gl;
    const glRec = gl as unknown as Record<string, ((...args: unknown[]) => unknown) | undefined>;
    const texElSub = glRec.texElementSubImage2D;
    const texElImg = glRec.texElementImage2D;
    if (typeof texElSub !== 'function' && typeof texElImg !== 'function') return false;

    // Drain any pre-existing GL error flags before probing experimental signatures
    while (gl.getError() !== gl.NO_ERROR) {
      /* drain */
    }

    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    if (typeof texElSub === 'function') {
      try {
        gl.texImage2D(
          gl.TEXTURE_2D,
          0,
          gl.RGBA8,
          Math.max(1, uploadW),
          Math.max(1, uploadH),
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          null
        );
        texElSub.call(
          gl,
          gl.TEXTURE_2D,
          0,
          0,
          0,
          gl.RGBA,
          gl.UNSIGNED_BYTE,
          element
        );
        if (gl.getError() === gl.NO_ERROR) {
          gl.bindTexture(gl.TEXTURE_2D, null);
          return true;
        }
      } catch {
        while (gl.getError() !== gl.NO_ERROR) {
          /* drain */
        }
      }
    }

    if (typeof texElImg === 'function') {
      const argVariants: unknown[][] = [
        [gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, element],
        [gl.TEXTURE_2D, gl.RGBA8, element],
        [gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, element],
      ];
      for (const args of argVariants) {
        try {
          texElImg.apply(gl, args);
          if (gl.getError() === gl.NO_ERROR) {
            gl.bindTexture(gl.TEXTURE_2D, null);
            return true;
          }
        } catch {
          while (gl.getError() !== gl.NO_ERROR) {
            /* drain */
          }
        }
      }
    }

    gl.bindTexture(gl.TEXTURE_2D, null);
    return false;
  }

  private drawHtmlMockup(
    c: CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D,
    layer: HtmlLayer,
    logicalW: number,
    logicalH: number
  ): void {
    const bw = Math.max(120, layer.width);
    const bh = Math.max(100, layer.height);
    const bx = (logicalW - bw) * 0.5;
    const by = (logicalH - bh) * 0.5;
    const pad = Math.max(18, Math.min(36, bw * 0.045));

    c.save();
    // Outer sleek dark slate card simulating a live DOM container
    drawRoundedPath(c, bx, by, bw, bh, 22);
    c.fillStyle = '#0F172A';
    c.fill();
    c.lineWidth = 2;
    c.strokeStyle = '#334155';
    c.stroke();
    c.clip();

    // Subtle colored top bar indicator
    const headerH = Math.max(40, Math.min(64, bh * 0.16));
    drawRoundedPath(c, bx + pad, by + pad, bw - pad * 2, headerH, 12);
    c.fillStyle = '#1E293B';
    c.fill();

    // Status pill inside header
    c.fillStyle = '#6366F1';
    drawRoundedPath(c, bx + pad + 14, by + pad + headerH * 0.5 - 12, Math.min(220, bw * 0.42), 24, 12);
    c.fill();
    c.fillStyle = '#EEF2FF';
    c.font = '700 13px "JetBrains Mono", monospace';
    c.textBaseline = 'middle';
    c.fillText(`#${layer.elementId || 'dom-slot-1'}`, bx + pad + 26, by + pad + headerH * 0.5);

    // Heading & caption
    const titleY = by + pad + headerH + 22;
    c.fillStyle = '#F8FAFC';
    c.textBaseline = 'top';
    c.font = '700 32px system-ui, -apple-system, sans-serif';
    c.fillText('HTML Element Layer', bx + pad, titleY);

    c.fillStyle = '#94A3B8';
    c.font = '500 17px system-ui, -apple-system, sans-serif';
    c.fillText('Live DOM placeholder — bind with engine.bindElement()', bx + pad, titleY + 42);

    // 3 colored div blocks mimicking dashboard/card widgets
    const cardsY = titleY + 86;
    const cardsH = Math.max(72, by + bh - pad - cardsY);
    const gap = 14;
    const cols = bw >= 420 ? 3 : 2;
    const cardW = (bw - pad * 2 - gap * (cols - 1)) / cols;
    const swatches = [
      { bg: '#4F46E5', tag: 'DIV 01', text: 'Signal' },
      { bg: '#E11D48', tag: 'DIV 02', text: 'Pulse' },
      { bg: '#059669', tag: 'DIV 03', text: 'Sync' },
    ];
    for (let i = 0; i < cols; i++) {
      const sw = swatches[i]!;
      const cx = bx + pad + i * (cardW + gap);
      drawRoundedPath(c, cx, cardsY, cardW, cardsH, 14);
      c.fillStyle = sw.bg;
      c.fill();

      c.fillStyle = 'rgba(255,255,255,0.85)';
      c.font = '700 12px "JetBrains Mono", monospace';
      c.fillText(sw.tag, cx + 14, cardsY + 14);

      if (cardsH > 72) {
        c.fillStyle = '#FFFFFF';
        c.font = '700 22px system-ui, -apple-system, sans-serif';
        c.fillText(sw.text, cx + 14, cardsY + cardsH - 38);
      }
    }

    c.restore();
  }

  getHtmlTexture(
    layer: HtmlLayer,
    logicalW: number,
    logicalH: number,
    pixelW = logicalW,
    pixelH = logicalH
  ): HtmlTextureResult {
    const binding =
      this.boundElements.get(layer.elementId) ?? this.boundElements.get(layer.id) ?? null;

    if (binding) {
      const dims = measureBoundElement(binding.element);
      const elemW = Math.max(32, dims.w || layer.width);
      const elemH = Math.max(32, dims.h || layer.height);
      const glHash = [
        'html-gl',
        layer.elementId,
        binding.version,
        elemW,
        elemH,
      ].join('|');
      const fbHash = [
        'html-fb',
        layer.elementId,
        binding.version,
        logicalW,
        logicalH,
        pixelW,
        pixelH,
        layer.width,
        layer.height,
        layer.fitMode,
      ].join('|');

      let entry = this.layerCache.get(layer.id);
      if (entry) {
        if (entry.hash === glHash) {
          return { tex: entry.tex, directElementDims: { w: elemW, h: elemH } };
        }
        if (entry.hash === fbHash) {
          return { tex: entry.tex };
        }
      }

      if (!entry) {
        const gl = this.ctx.gl;
        const tex = gl.createTexture();
        if (!tex) throw new Error('Failed to create HTML layer texture');
        gl.bindTexture(gl.TEXTURE_2D, tex);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.bindTexture(gl.TEXTURE_2D, null);
        entry = { tex, hash: '' };
        this.layerCache.set(layer.id, entry);
      }

      if (this.tryUploadElementViaWebGL(entry.tex, binding.element, elemW, elemH)) {
        entry.hash = glHash;
        return { tex: entry.tex, directElementDims: { w: elemW, h: elemH } };
      }

      // Ensure failed WebGL probe never leaves a stale hash
      entry.hash = '';

      // Fallback 1: 2D drawElementImage or caller-supplied fallbackSource (or mockup if none)

      this.canvas2d.width = pixelW;
      this.canvas2d.height = pixelH;
      const c = this.canvas2d.getContext('2d') as
        | CanvasRenderingContext2D
        | OffscreenCanvasRenderingContext2D
        | null;
      if (c) {
        c.save();
        c.clearRect(0, 0, pixelW, pixelH);
        const sx = pixelW / Math.max(logicalW, 1);
        const sy = pixelH / Math.max(logicalH, 1);
        c.scale(sx, sy);

        const boxW = Math.max(32, layer.width);
        const boxH = Math.max(32, layer.height);
        const boxX = (logicalW - boxW) * 0.5;
        const boxY = (logicalH - boxH) * 0.5;
        let drew = false;

        // Try 2D drawElementImage if present
        const cRec = c as unknown as Record<string, ((...args: unknown[]) => unknown) | undefined>;
        const drawEl = cRec.drawElementImage;
        if (typeof drawEl === 'function') {
          const { dw, dh } = computeFitRect(elemW, elemH, boxW, boxH, layer.fitMode);
          const dx = boxX + (boxW - dw) * 0.5;
          const dy = boxY + (boxH - dh) * 0.5;
          c.save();
          c.beginPath();
          c.rect(boxX, boxY, boxW, boxH);
          c.clip();
          try {
            drawEl.call(c, binding.element, dx, dy, dw, dh);
            drew = true;
          } catch {
            try {
              drawEl.call(c, binding.element, dx, dy);
              drew = true;
            } catch {
              drew = false;
            }
          }
          c.restore();
        }

        if (!drew && binding.fallbackSource) {
          const src =
            typeof binding.fallbackSource === 'function'
              ? binding.fallbackSource()
              : binding.fallbackSource;
          if (src) {
            const srcDims = getSourceDimensions(src);
            const sw = srcDims.w || boxW;
            const sh = srcDims.h || boxH;
            const { dw, dh } = computeFitRect(sw, sh, boxW, boxH, layer.fitMode);
            const dx = boxX + (boxW - dw) * 0.5;
            const dy = boxY + (boxH - dh) * 0.5;
            c.save();
            c.beginPath();
            c.rect(boxX, boxY, boxW, boxH);
            c.clip();
            c.drawImage(src, dx, dy, dw, dh);
            c.restore();
            drew = true;
          }
        }

        if (!drew) {
          this.drawHtmlMockup(c, layer, logicalW, logicalH);
        }
        c.restore();
      }

      this.ctx.updateTextureFromSource(entry.tex, this.canvas2d, { flipY: true });
      entry.hash = fbHash;
      return { tex: entry.tex };
    }

    // Unbound (Studio preview mode): draw clean colored-div placeholder mockup
    const mockHash = [
      'html-mock',
      logicalW,
      logicalH,
      pixelW,
      pixelH,
      layer.elementId,
      layer.width,
      layer.height,
    ].join('|');
    const cached = this.layerCache.get(layer.id);
    if (cached && cached.hash === mockHash) {
      return { tex: cached.tex };
    }

    this.canvas2d.width = pixelW;
    this.canvas2d.height = pixelH;
    const c = this.canvas2d.getContext('2d') as
      | CanvasRenderingContext2D
      | OffscreenCanvasRenderingContext2D
      | null;
    if (c) {
      c.save();
      c.clearRect(0, 0, pixelW, pixelH);
      c.scale(pixelW / Math.max(logicalW, 1), pixelH / Math.max(logicalH, 1));
      this.drawHtmlMockup(c, layer, logicalW, logicalH);
      c.restore();
    }

    if (cached) {
      this.ctx.updateTextureFromSource(cached.tex, this.canvas2d, { flipY: true });
      cached.hash = mockHash;
      return { tex: cached.tex };
    }

    const tex = this.ctx.createTextureFromSource(this.canvas2d, {
      flipY: true,
      repeat: false,
      linear: true,
    });
    this.layerCache.set(layer.id, { tex, hash: mockHash });
    return { tex };
  }

  pruneUnused(activeLayerIds: Set<string>): void {
    const gl = this.ctx.gl;
    for (const [id, entry] of this.layerCache.entries()) {
      if (!activeLayerIds.has(id)) {
        gl.deleteTexture(entry.tex);
        this.layerCache.delete(id);
      }
    }
  }

  dispose(): void {
    const gl = this.ctx.gl;
    for (const entry of this.layerCache.values()) {
      gl.deleteTexture(entry.tex);
    }
    this.layerCache.clear();
    this.decodedImages.clear();
  }
}
