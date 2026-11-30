import '@fontsource/anton/400.css';
import '@fontsource/archivo-narrow/600.css';
import '@fontsource/archivo-narrow/700.css';
import '@fontsource/jetbrains-mono/400.css';
import '@fontsource/jetbrains-mono/600.css';
import '@fontsource/jetbrains-mono/700.css';
import '@fontsource/libre-baskerville/400.css';
import '@fontsource/libre-baskerville/700.css';
import './demos.css';

import { createEngine, type DitherEngine, type EngineAssets, type ProjectData } from '@anaspect/ditherbox-engine';

export function createDemoAssets(): EngineAssets {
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
        img.onload = () => resolve(img);
        img.onerror = () => reject(new Error(`Failed to decode image: ${src.slice(0, 64)}`));
        img.src = src;
      });
    },
    async ready() {
      if (document.fonts?.ready) {
        await document.fonts.ready;
      }
    },
  };
}

export function mountDemoLoop(
  canvas: HTMLCanvasElement,
  project: ProjectData,
  onTick?: (dt: number, engine: DitherEngine) => void
): { engine: DitherEngine; stop: () => void } {
  const engine = createEngine({
    canvas,
    assets: createDemoAssets(),
    initialProject: project,
  });

  document.fonts?.ready.then(() => {
    engine.invalidateTextCaches();
    engine.markDirty();
  });

  let rafId = 0;
  let last = performance.now();

  const tick = (now: number) => {
    rafId = requestAnimationFrame(tick);
    const dt = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    onTick?.(dt, engine);
    engine.advanceTime(dt);
    if (engine.isDirty()) {
      engine.renderFrame();
    }
  };
  rafId = requestAnimationFrame(tick);

  return {
    engine,
    stop: () => {
      cancelAnimationFrame(rafId);
      engine.dispose();
    },
  };
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
