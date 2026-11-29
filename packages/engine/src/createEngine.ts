import { Compositor } from './engine/Compositor';
import type { BindElementOptions, HtmlInCanvasSupport } from './engine/LayerRasterizer';
import { createBlankProject } from './layers/defaults';
import { applyPatchOpsAtomic, getAtPath, setLeafAtPathFast, type PatchOp } from './patch';
import { surfaceToBlob, type EngineAssets, type RenderCanvas, type Surface2D } from './platform';
import type { ProjectData } from './types/project';
import { normalizeProjectData, parseAndValidateProject } from './utils/serialization';

export interface RenderSize {
  width: number;
  height: number;
}

export interface RenderFrameOptions {
  time?: number;
  size?: RenderSize;
  transparentBackground?: boolean;
}

export interface RenderSurfaceOptions extends RenderFrameOptions {
  projectOverride?: ProjectData;
}

export interface ToBlobOptions extends RenderSurfaceOptions {
  format?: 'image/png' | 'image/jpeg' | 'image/webp';
  quality?: number;
}

export interface UpdateOptions {
  silent?: boolean;
}

export interface ApplyOptions {
  silent?: boolean;
}

export type EngineChangeEvent =
  | { kind: 'load'; project: ProjectData }
  | { kind: 'update'; path: string }
  | { kind: 'apply'; ops: PatchOp[] };

export interface CreateEngineOptions {
  canvas: RenderCanvas;
  assets?: EngineAssets;
  initialProject?: ProjectData;
  onAsyncAssetLoaded?: () => void;
  onContextLost?: () => void;
  onContextRestored?: () => void;
}

export interface DitherEngine {
  readonly rendererName: string;
  load(json: ProjectData | string): void;
  get<T = unknown>(path?: string): T;
  update(path: string, value: unknown, options?: UpdateOptions): void;
  apply(ops: PatchOp[], options?: ApplyOptions): void;
  renderFrame(options?: RenderFrameOptions): void;
  renderToSurface(options?: RenderSurfaceOptions): Surface2D;
  toBlob(options?: ToBlobOptions): Promise<Blob>;
  play(): void;
  pause(): void;
  isPlaying(): boolean;
  getTime(): number;
  setTime(timeSec: number): void;
  advanceTime(dtSec: number): boolean;
  hasAnimatedEffects(): boolean;
  isDirty(): boolean;
  markDirty(): void;
  preload(): Promise<void>;
  invalidateTextCaches(): void;
  bindElement(elementId: string, element: unknown | null, options?: BindElementOptions): void;
  unbindElement(elementId: string): void;
  markElementDirty(elementId?: string): void;
  getHtmlInCanvasSupport(): HtmlInCanvasSupport;
  validateAllShaders(): { ok: boolean; total: number; errors: string[] };
  isContextLost(): boolean;
  onChange(listener: (event: EngineChangeEvent) => void): () => void;
  dispose(): void;
}

export function createEngine(options: CreateEngineOptions): DitherEngine {
  let state: ProjectData = options.initialProject
    ? normalizeProjectData(options.initialProject)
    : createBlankProject(1080, 1350, false);

  let playing = true;
  let timeSec = 0;
  let dirty = true;
  let disposed = false;
  const listeners = new Set<(event: EngineChangeEvent) => void>();

  const compositor = new Compositor(options.canvas, {
    assets: options.assets,
    onAsyncUpdate: () => {
      dirty = true;
      options.onAsyncAssetLoaded?.();
    },
    onContextLost: () => {
      options.onContextLost?.();
    },
    onContextRestored: () => {
      dirty = true;
      options.onContextRestored?.();
    },
  });

  function emit(event: EngineChangeEvent): void {
    for (const listener of listeners) {
      listener(event);
    }
  }

  function assertAlive(): void {
    if (disposed) {
      throw new Error('DitherEngine has been disposed.');
    }
  }

  return {
    get rendererName(): string {
      return compositor.rendererName;
    },

    load(json: ProjectData | string): void {
      assertAlive();
      state =
        typeof json === 'string'
          ? parseAndValidateProject(json)
          : normalizeProjectData(json);
      dirty = true;
      emit({ kind: 'load', project: state });
    },

    get<T = unknown>(path?: string): T {
      return getAtPath<T>(state, path);
    },

    update(path: string, value: unknown, updateOptions?: UpdateOptions): void {
      assertAlive();
      setLeafAtPathFast(state, path, value);
      dirty = true;
      if (!updateOptions?.silent) {
        emit({ kind: 'update', path });
      }
    },

    apply(ops: PatchOp[], applyOptions?: ApplyOptions): void {
      assertAlive();
      if (ops.length === 0) return;
      state = applyPatchOpsAtomic(state, ops);
      dirty = true;
      if (!applyOptions?.silent) {
        emit({ kind: 'apply', ops });
      }
    },

    renderFrame(renderOptions?: RenderFrameOptions): void {
      assertAlive();
      const targetTime = renderOptions?.time ?? timeSec;
      const w = renderOptions?.size?.width ?? state.width;
      const h = renderOptions?.size?.height ?? state.height;
      const transparentBg =
        renderOptions?.transparentBackground ?? state.transparentBackground;
      dirty = false;
      compositor.renderToScreen(state, targetTime, w, h, transparentBg);
    },

    renderToSurface(renderOptions?: RenderSurfaceOptions): Surface2D {
      assertAlive();
      const proj = renderOptions?.projectOverride ?? state;
      const targetTime = renderOptions?.time ?? timeSec;
      const w = renderOptions?.size?.width ?? proj.width;
      const h = renderOptions?.size?.height ?? proj.height;
      const transparentBg =
        renderOptions?.transparentBackground ?? proj.transparentBackground;
      return compositor.renderToSurface(proj, targetTime, w, h, transparentBg);
    },

    async toBlob(blobOptions?: ToBlobOptions): Promise<Blob> {
      assertAlive();
      const proj = blobOptions?.projectOverride ?? state;
      await compositor.preload(proj);
      const surface = this.renderToSurface(blobOptions);
      return surfaceToBlob(
        surface,
        blobOptions?.format ?? 'image/png',
        blobOptions?.quality ?? 0.92
      );
    },

    play(): void {
      if (!playing) {
        playing = true;
        if (this.hasAnimatedEffects()) {
          dirty = true;
        }
      }
    },

    pause(): void {
      playing = false;
    },

    isPlaying(): boolean {
      return playing;
    },

    getTime(): number {
      return timeSec;
    },

    setTime(nextTimeSec: number): void {
      const clamped = Math.max(0, Number.isFinite(nextTimeSec) ? nextTimeSec : 0);
      if (clamped !== timeSec) {
        timeSec = clamped;
        dirty = true;
      }
    },

    advanceTime(dtSec: number): boolean {
      if (!playing || !this.hasAnimatedEffects()) return false;
      const safeDt = Math.max(0, Math.min(0.25, dtSec));
      if (safeDt <= 0) return false;
      timeSec += safeDt;
      dirty = true;
      return true;
    },

    hasAnimatedEffects(): boolean {
      return compositor.hasAnimatedEffects(state);
    },

    isDirty(): boolean {
      return dirty;
    },

    markDirty(): void {
      dirty = true;
    },

    async preload(): Promise<void> {
      assertAlive();
      await compositor.preload(state);
    },

    invalidateTextCaches(): void {
      compositor.rasterizer.invalidateTextCaches();
      dirty = true;
    },

    bindElement(elementId: string, element: unknown | null, bindOptions?: BindElementOptions): void {
      assertAlive();
      compositor.rasterizer.bindElement(elementId, element, bindOptions);
      dirty = true;
    },

    unbindElement(elementId: string): void {
      assertAlive();
      compositor.rasterizer.bindElement(elementId, null);
      dirty = true;
    },

    markElementDirty(elementId?: string): void {
      if (disposed) return;
      compositor.rasterizer.markElementDirty(elementId);
      dirty = true;
    },

    getHtmlInCanvasSupport(): HtmlInCanvasSupport {
      return compositor.rasterizer.getHtmlInCanvasSupport();
    },

    validateAllShaders(): { ok: boolean; total: number; errors: string[] } {
      return compositor.validateAllShaders();
    },

    isContextLost(): boolean {
      return compositor.ctx.isContextLost;
    },

    onChange(listener: (event: EngineChangeEvent) => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      listeners.clear();
      compositor.rasterizer.clearBoundElements();
      compositor.dispose();
    },
  };
}
