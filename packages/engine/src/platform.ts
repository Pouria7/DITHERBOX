export type RenderCanvas = HTMLCanvasElement | OffscreenCanvas;
export type Surface2D = HTMLCanvasElement | OffscreenCanvas;

export interface EngineAssets {
  /** Create an offscreen 2D drawing surface for text rasterization, image resizing, and procedural grain. */
  createCanvas?: (width: number, height: number) => Surface2D;
  /** Decode a data URL or URL string into a GPU-uploadable image source (HTMLImageElement or ImageBitmap). */
  loadImage?: (src: string) => Promise<CanvasImageSource>;
  /** Wait until external assets such as web fonts are ready before deterministic offline/export renders. */
  ready?: () => Promise<void>;
}

export interface ResolvedAssets {
  createCanvas: (width: number, height: number) => Surface2D;
  loadImage: (src: string) => Promise<CanvasImageSource>;
  ready: () => Promise<void>;
}

export function resolveAssets(assets?: EngineAssets): ResolvedAssets {
  return {
    createCanvas:
      assets?.createCanvas ??
      ((width: number, height: number) => {
        if (typeof OffscreenCanvas !== 'undefined') {
          return new OffscreenCanvas(width, height);
        }
        throw new Error(
          'OffscreenCanvas is unavailable; pass assets.createCanvas to createEngine().'
        );
      }),
    loadImage:
      assets?.loadImage ??
      (async (src: string) => {
        if (typeof fetch === 'function' && typeof createImageBitmap === 'function') {
          const res = await fetch(src);
          const blob = await res.blob();
          return createImageBitmap(blob);
        }
        throw new Error(
          'fetch/createImageBitmap unavailable; pass assets.loadImage to createEngine().'
        );
      }),
    ready: assets?.ready ?? (async () => {}),
  };
}

export async function surfaceToBlob(
  surface: Surface2D,
  format: 'image/png' | 'image/jpeg' | 'image/webp' = 'image/png',
  quality = 0.92
): Promise<Blob> {
  if ('convertToBlob' in surface && typeof surface.convertToBlob === 'function') {
    return surface.convertToBlob({ type: format, quality });
  }
  return new Promise<Blob>((resolve, reject) => {
    (surface as HTMLCanvasElement).toBlob(
      (blob) => {
        if (!blob) {
          reject(new Error(`Failed to encode surface as ${format}`));
          return;
        }
        resolve(blob);
      },
      format,
      quality
    );
  });
}
