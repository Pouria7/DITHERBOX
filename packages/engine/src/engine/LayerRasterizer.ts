import type { ResolvedAssets, Surface2D } from '../platform';
import type { ImageLayer, Layer, ProjectData, TextLayer } from '../types/project';
import type { GLContext } from './GLContext';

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

export class LayerRasterizer {
  private ctx: GLContext;
  private assets: ResolvedAssets;
  private layerCache = new Map<string, CachedLayerTex>();
  private decodedImages = new Map<string, CanvasImageSource | 'loading' | 'error'>();
  private pendingLoads = new Map<string, Promise<CanvasImageSource | null>>();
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
      layer.italic ? 1 : 0,
      layer.uppercase ? 1 : 0,
      layer.maxWidth,
      layer.strokeColor,
      layer.strokeWidth,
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
      c.fillStyle = layer.color;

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

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i]!;
        const lw = lineWidths[i]!;
        let x = blockLeft;
        if (layer.align === 'center') {
          x = logicalW * 0.5 - lw * 0.5;
        } else if (layer.align === 'right') {
          x = blockLeft + (containerWidth - lw);
        }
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
