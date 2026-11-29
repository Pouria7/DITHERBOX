import type { Surface2D } from '../platform';

export interface ProceduralTexturePreset {
  id: string;
  name: string;
}

export const PROCEDURAL_TEXTURE_PRESETS: ProceduralTexturePreset[] = [
  { id: 'paper-warm', name: 'Warm Cotton Paper' },
  { id: 'paper-rough', name: 'Cold-Press Rough Paper' },
  { id: 'newsprint', name: 'Newsprint Fiber' },
  { id: 'linen', name: 'Bookcloth Linen' },
  { id: 'film-dust', name: 'Analog Dust & Scratches' },
];

const cachedCanvases = new Map<string, Surface2D>();

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function getProceduralTextureCanvas(
  presetId: string,
  createCanvas: (width: number, height: number) => Surface2D
): Surface2D {
  const existing = cachedCanvases.get(presetId);
  if (existing) return existing;

  const size = 256;
  const canvas = createCanvas(size, size);
  const ctx = canvas.getContext('2d') as
    | CanvasRenderingContext2D
    | OffscreenCanvasRenderingContext2D
    | null;
  if (!ctx) return canvas;

  const img = ctx.createImageData(size, size);
  const d = img.data;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const n1 = hash(x * 1.13 + y * 57.31);
      const n2 = hash(Math.floor(x / 2) * 3.17 + Math.floor(y / 2) * 29.73);
      const n3 = hash(Math.floor(x / 4) * 7.91 + Math.floor(y / 4) * 19.37);

      let v = 128;
      if (presetId === 'paper-warm') {
        v = 198 + (n1 - 0.5) * 36 + (n2 - 0.5) * 24 + (n3 - 0.5) * 18;
      } else if (presetId === 'paper-rough') {
        v = 180 + (n1 - 0.5) * 60 + (n2 - 0.5) * 52 + (n3 - 0.5) * 36;
      } else if (presetId === 'newsprint') {
        const fiber = Math.sin(x * 0.25 + n2 * 4.0) * 8 + Math.cos(y * 0.22 + n3 * 4.0) * 8;
        v = 190 + (n1 - 0.5) * 48 + fiber;
      } else if (presetId === 'linen') {
        const warp = Math.sin(x * 0.9) * 18;
        const weft = Math.sin(y * 0.9) * 18;
        v = 185 + warp + weft + (n1 - 0.5) * 24;
      } else {
        // film-dust
        const speck = n1 > 0.992 ? 255 : n1 < 0.008 ? 20 : 128 + (n1 - 0.5) * 26;
        v = speck;
      }

      const c = Math.max(0, Math.min(255, Math.round(v)));
      d[idx] = c;
      d[idx + 1] = Math.max(0, Math.min(255, Math.round(c * (presetId === 'paper-warm' ? 0.98 : 1))));
      d[idx + 2] = Math.max(0, Math.min(255, Math.round(c * (presetId === 'paper-warm' ? 0.93 : 1))));
      d[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);

  if (presetId === 'film-dust') {
    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 0.8;
    for (let i = 0; i < 24; i++) {
      const sx = hash(i * 19.3) * size;
      const sy = hash(i * 41.7) * size;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo(
        sx + (hash(i * 7.1) - 0.5) * 30,
        sy + (hash(i * 13.7) - 0.5) * 30,
        sx + (hash(i * 3.9) - 0.5) * 50,
        sy + (hash(i * 23.1) - 0.5) * 50
      );
      ctx.stroke();
    }
  }

  cachedCanvases.set(presetId, canvas);
  return canvas;
}
