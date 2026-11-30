import type { DitherEngine, ProjectData } from '@anaspect/ditherbox-engine';
import { encodeAnimatedGif, type GifFrameInput } from './gifEncoder';

export type StillFormat = 'image/png' | 'image/jpeg' | 'image/webp';

export interface StillExportOptions {
  format: StillFormat;
  width: number;
  height: number;
  quality: number; // 0.1..1.0
  transparentBackground: boolean;
}

export interface VideoExportOptions {
  format: 'gif' | 'webm';
  width: number;
  height: number;
  durationSec: number;
  fps: number;
  onProgress?: (ratio: number) => void;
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

export function slugifyName(name: string): string {
  return (
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'ditherbox-artwork'
  );
}

function projectForTransparentExport(project: ProjectData, transparent: boolean): ProjectData {
  if (!transparent) return project;
  const copy = structuredClone(project);
  copy.transparentBackground = true;
  // Also hide bottom-most opaque solid fill generator if user explicitly requested transparent PNG/WebP
  const bottom = copy.layers[copy.layers.length - 1];
  if (bottom && bottom.kind === 'generator' && bottom.generatorKind === 'solid' && bottom.effects.length === 0) {
    bottom.visible = false;
  }
  return copy;
}

export async function exportStillImage(
  engine: DitherEngine,
  project: ProjectData,
  timeSec: number,
  options: StillExportOptions
): Promise<void> {
  const effective = projectForTransparentExport(project, options.transparentBackground);
  const blob = await engine.toBlob({
    projectOverride: effective,
    time: timeSec,
    size: { width: options.width, height: options.height },
    transparentBackground: options.transparentBackground,
    format: options.format,
    quality: options.quality,
  });

  const ext = options.format === 'image/png' ? 'png' : options.format === 'image/jpeg' ? 'jpg' : 'webp';
  downloadBlob(blob, `${slugifyName(project.name)}-${options.width}x${options.height}.${ext}`);
}

export async function exportAnimatedGif(
  engine: DitherEngine,
  project: ProjectData,
  options: VideoExportOptions
): Promise<void> {
  const totalFrames = Math.max(2, Math.round(options.durationSec * options.fps));
  const delayMs = 1000 / Math.max(1, options.fps);
  const frames: GifFrameInput[] = [];

  for (let i = 0; i < totalFrames; i++) {
    const t = (i / totalFrames) * options.durationSec;
    const surface = engine.renderToSurface({
      projectOverride: project,
      time: t,
      size: { width: options.width, height: options.height },
      transparentBackground: false,
    });
    const ctx = surface.getContext('2d') as CanvasRenderingContext2D | null;
    if (ctx) {
      const imgData = ctx.getImageData(0, 0, options.width, options.height);
      frames.push({
        width: options.width,
        height: options.height,
        rgba: imgData.data,
        delayMs,
      });
    }
    options.onProgress?.((i + 1) / totalFrames);
    await new Promise((r) => setTimeout(r, 0));
  }

  const bytes = encodeAnimatedGif(frames);
  const bufferCopy = new Uint8Array(bytes.byteLength);
  bufferCopy.set(bytes);
  downloadBlob(
    new Blob([bufferCopy.buffer], { type: 'image/gif' }),
    `${slugifyName(project.name)}-loop.gif`
  );
}

export async function exportAnimatedWebm(
  engine: DitherEngine,
  project: ProjectData,
  options: VideoExportOptions
): Promise<void> {
  if (typeof MediaRecorder === 'undefined') {
    throw new Error('MediaRecorder API is not supported in this browser.');
  }

  const recordCanvas = document.createElement('canvas');
  recordCanvas.width = options.width;
  recordCanvas.height = options.height;
  const rCtx = recordCanvas.getContext('2d');
  if (!rCtx) throw new Error('Unable to create recording canvas');

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = recordCanvas.captureStream(options.fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 8_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const stopped = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start();

  const totalFrames = Math.max(2, Math.round(options.durationSec * options.fps));
  const frameIntervalMs = 1000 / Math.max(1, options.fps);

  for (let i = 0; i < totalFrames; i++) {
    const t = (i / totalFrames) * options.durationSec;
    const frameCanvas = engine.renderToSurface({
      projectOverride: project,
      time: t,
      size: { width: options.width, height: options.height },
      transparentBackground: false,
    });
    rCtx.clearRect(0, 0, options.width, options.height);
    rCtx.drawImage(frameCanvas, 0, 0);
    options.onProgress?.((i + 1) / totalFrames);
    await new Promise((r) => setTimeout(r, frameIntervalMs));
  }

  recorder.stop();
  const blob = await stopped;
  downloadBlob(blob, `${slugifyName(project.name)}-loop.webm`);
}
