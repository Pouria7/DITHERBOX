import type { EngineAssets } from '@anaspect/ditherbox-engine';

export function createBrowserEngineAssets(): EngineAssets {
  return {
    createCanvas(width: number, height: number) {
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      return canvas;
    },
    loadImage(src: string) {
      return new Promise<CanvasImageSource>((resolve, reject) => {
        const img = new Image();
        if (!src.startsWith('data:') && !src.startsWith('blob:')) {
          img.crossOrigin = 'anonymous';
        }
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to decode image: ${src.slice(0, 64)}`));
        img.src = src;
      });
    },
    async ready() {
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready;
      }
    },
  };
}
