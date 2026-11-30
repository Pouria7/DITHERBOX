<script lang="ts">
  import { onMount, untrack } from 'svelte';
  import { createEngine, createImageLayer, type DitherEngine } from '@anaspect/ditherbox-engine';
  import { clonePlain, project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';
  import { createBrowserEngineAssets } from '../utils/browserAssets';
  import CanvasRulers from './CanvasRulers.svelte';
  import ContextMenu, { type ContextMenuItem } from './ContextMenu.svelte';
  import TransformOverlay from './TransformOverlay.svelte';

  interface Props {
    onEngineReady?: (engine: DitherEngine) => void;
    onFocusTextEditor?: () => void;
  }

  let { onEngineReady, onFocusTextEditor }: Props = $props();

  let engine: DitherEngine | null = $state(null);

  let stageEl: HTMLDivElement | undefined = $state();
  let canvasEl: HTMLCanvasElement | undefined = $state();

  let isPanning = $state(false);
  let spaceHeld = $state(false);
  let dragFileOver = $state(false);
  let panStartX = 0;
  let panStartY = 0;
  let panInitX = 0;
  let panInitY = 0;
  let rafId = 0;
  let lastFrameAt = 0;
  let pageHidden = typeof document !== 'undefined' ? document.hidden : false;

  // Stage context menu state
  let ctxOpen = $state(false);
  let ctxX = $state(0);
  let ctxY = $state(0);

  function handleStageContextMenu(e: MouseEvent): void {
    if ((e.target as HTMLElement | null)?.closest('.stage-hud')) return;
    e.preventDefault();
    e.stopPropagation();
    ctxX = e.clientX;
    ctxY = e.clientY;
    ctxOpen = true;
  }

  let stageCtxItems = $derived.by((): ContextMenuItem[] => {
    const items: ContextMenuItem[] = [];
    const layer = project.selectedLayer;
    if (layer && layer.kind !== 'adjustment') {
      const maskRole = project.getGroupMaskRole(layer.id);
      const maskMenuItem: ContextMenuItem | null =
        layer.kind === 'group'
          ? {
              label: layer.maskGroup ? 'Disable Mask Group' : 'Enable Mask Group',
              checked: Boolean(layer.maskGroup),
              action: () => project.toggleGroupMaskMode(layer.id),
            }
          : maskRole.role === 'masked-child'
            ? {
                label: 'Invert Group Mask',
                checked: Boolean(layer.invertGroupMask),
                action: () => project.toggleChildInvertGroupMask(layer.id),
              }
            : maskRole.role === 'none'
              ? {
                  label: 'Use as Mask Group',
                  action: () => {
                    project.wrapInMaskGroup(layer.id);
                    ui.inspectorTab = 'layer';
                  },
                }
              : null;

      items.push(
        {
          label: 'Duplicate Layer',
          action: () => project.duplicateLayer(layer.id),
        },
        {
          label: 'Reset Transform',
          disabled: layer.locked,
          action: () =>
            project.updateLayerTransform(
              layer.id,
              { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
              false
            ),
        },
        {
          label: 'Center on Canvas',
          disabled: layer.locked,
          action: () => project.updateLayerTransform(layer.id, { x: 0, y: 0 }, false),
        },
        {
          label: 'Flip Horizontal',
          disabled: layer.locked,
          action: () =>
            project.updateLayerTransform(layer.id, { scaleX: -layer.transform.scaleX }, false),
        },
        {
          label: 'Flip Vertical',
          disabled: layer.locked,
          action: () =>
            project.updateLayerTransform(layer.id, { scaleY: -layer.transform.scaleY }, false),
        },
        { kind: 'separator' },
        {
          label: 'Bring Forward',
          action: () => project.moveLayerStep(layer.id, -1),
        },
        {
          label: 'Send Backward',
          action: () => project.moveLayerStep(layer.id, 1),
        },
        ...(maskMenuItem ? [maskMenuItem] : []),
        {
          label: layer.locked ? 'Unlock Layer' : 'Lock Layer',
          action: () => project.toggleLock(layer.id),
        },
        {
          label: 'Delete Layer',
          shortcut: 'Del',
          danger: true,
          action: () => project.deleteLayer(layer.id),
        },
        { kind: 'separator' }
      );
    }

    items.push(
      {
        label: 'Select Tool',
        shortcut: 'V',
        checked: ui.activeTool === 'select',
        action: () => (ui.activeTool = 'select'),
      },
      {
        label: 'Pan Tool',
        shortcut: 'H',
        checked: ui.activeTool === 'pan',
        action: () => (ui.activeTool = 'pan'),
      },
      {
        label: 'Fit to View',
        shortcut: '0',
        action: () => ui.fitToStage(project.data.width, project.data.height),
      },
      {
        label: 'Zoom 100%',
        shortcut: '1',
        action: () => ui.setZoom100(),
      }
    );

    return items;
  });

  export function requestRender(): void {
    engine?.markDirty();
  }

  function ingestImageFile(file: File): void {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      if (!dataUrl.startsWith('data:')) return;
      const img = new Image();
      img.onload = () => {
        project.addLayer(
          createImageLayer(
            dataUrl,
            file.name || 'Dropped Image',
            img.naturalWidth || 1024,
            img.naturalHeight || 1024
          )
        );
        ui.inspectorTab = 'layer';
        ui.announce(`Added image layer ${file.name || 'image'}`);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function handleDrop(e: DragEvent): void {
    e.preventDefault();
    dragFileOver = false;
    const files = e.dataTransfer?.files;
    if (!files) return;
    for (const file of Array.from(files)) {
      if (file.type.startsWith('image/') || file.name.toLowerCase().endsWith('.svg')) {
        ingestImageFile(file);
      }
    }
  }

  function handlePaste(e: ClipboardEvent): void {
    const tag = (e.target as HTMLElement | null)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const items = e.clipboardData?.items;
    if (items) {
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const blob = item.getAsFile();
          if (blob) {
            e.preventDefault();
            ingestImageFile(new File([blob], 'Pasted Image.png', { type: blob.type }));
            return;
          }
        }
      }
    }

    const txt = e.clipboardData?.getData('text/plain') ?? '';
    if (txt.trim().startsWith('<svg')) {
      e.preventDefault();
      const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(txt.trim())}`;
      const img = new Image();
      img.onload = () => {
        project.addLayer(
          createImageLayer(
            svgDataUrl,
            'Pasted Vector.svg',
            img.naturalWidth || 512,
            img.naturalHeight || 512
          )
        );
        ui.inspectorTab = 'layer';
        ui.announce('Added pasted SVG layer');
      };
      img.src = svgDataUrl;
    }
  }

  onMount(() => {
    if (!canvasEl || !stageEl) return;

    const eng = createEngine({
      canvas: canvasEl,
      assets: createBrowserEngineAssets(),
      initialProject: untrack(() => clonePlain(project.data)),
      onContextLost: () => {
        ui.contextLost = true;
      },
      onContextRestored: () => {
        ui.contextLost = false;
      },
    });
    engine = eng;
    ui.gpuName = eng.rendererName;
    onEngineReady?.(eng);

    (window as unknown as Record<string, unknown>).__ditherboxValidateShaders = () =>
      eng.validateAllShaders();

    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const firstInit = ui.stageWidth === 800 && ui.stageHeight === 600;
      ui.stageWidth = rect.width;
      ui.stageHeight = rect.height;
      if (firstInit) {
        ui.fitToStage(project.data.width, project.data.height);
      }
    });
    ro.observe(stageEl);

    const onVisibility = () => {
      pageHidden = document.hidden;
      if (!pageHidden) {
        lastFrameAt = performance.now();
        eng.markDirty();
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('paste', handlePaste);

    let fontAlive = true;
    document.fonts?.ready.then(() => {
      if (!fontAlive) return;
      eng.invalidateTextCaches();
      project.touch();
    });
    const onFontDone = () => {
      eng.invalidateTextCaches();
      project.touch();
    };
    document.fonts?.addEventListener?.('loadingdone', onFontDone);

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space' && !e.repeat) {
        spaceHeld = true;
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.code === 'Space') spaceHeld = false;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);

    lastFrameAt = performance.now();
    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      if (pageHidden || ui.contextLost) return;

      const dt = Math.min(0.1, Math.max(0, (now - lastFrameAt) / 1000));
      lastFrameAt = now;

      if (eng.advanceTime(dt)) {
        ui.timeSec = eng.getTime();
      }

      if (eng.isDirty()) {
        const t0 = performance.now();
        eng.renderFrame();
        const ms = performance.now() - t0;
        ui.renderMs = Math.round(ms * 10) / 10;
        const animated = eng.hasAnimatedEffects();
        ui.fps = animated && eng.isPlaying() ? Math.min(120, Math.round(1 / Math.max(dt, 0.008))) : 0;
      }
    };
    rafId = requestAnimationFrame(tick);

    return () => {
      fontAlive = false;
      cancelAnimationFrame(rafId);
      ro.disconnect();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('paste', handlePaste);
      document.fonts?.removeEventListener?.('loadingdone', onFontDone);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      eng.dispose();
      engine = null;
    };
  });

  $effect(() => {
    void project.renderVersion;
    void project.data.width;
    void project.data.height;
    if (!engine) return;
    const snap = untrack(() => clonePlain(project.data));
    engine.load(snap);
  });

  $effect(() => {
    if (!engine) return;
    if (ui.playing) {
      engine.play();
    } else {
      engine.pause();
    }
  });

  $effect(() => {
    if (engine && ui.timeSec === 0 && engine.getTime() !== 0) {
      engine.setTime(0);
    }
  });

  function handleWheel(e: WheelEvent): void {
    e.preventDefault();
    if (!stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const cx = e.clientX - rect.left - rect.width * 0.5;
    const cy = e.clientY - rect.top - rect.height * 0.5;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const prevZoom = ui.zoom;
    const nextZoom = Math.max(0.06, Math.min(8, prevZoom * factor));
    const ratio = nextZoom / prevZoom;
    ui.panX = cx - (cx - ui.panX) * ratio;
    ui.panY = cy - (cy - ui.panY) * ratio;
    ui.zoom = Math.round(nextZoom * 1000) / 1000;
  }

  function handlePointerDown(e: PointerEvent): void {
    if ((e.target as HTMLElement | null)?.closest('.stage-hud')) return;
    if (e.button === 1 || spaceHeld || ui.activeTool === 'pan') {
      isPanning = true;
      panStartX = e.clientX;
      panStartY = e.clientY;
      panInitX = ui.panX;
      panInitY = ui.panY;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    }
  }

  function handlePointerMove(e: PointerEvent): void {
    if (stageEl) {
      const rect = stageEl.getBoundingClientRect();
      const dx = (e.clientX - rect.left - rect.width * 0.5 - ui.panX) / ui.zoom + project.data.width * 0.5;
      const dy = (e.clientY - rect.top - rect.height * 0.5 - ui.panY) / ui.zoom + project.data.height * 0.5;
      ui.pointerDocX = Math.round(dx);
      ui.pointerDocY = Math.round(dy);
    }
    if (!isPanning) return;
    ui.panX = panInitX + (e.clientX - panStartX);
    ui.panY = panInitY + (e.clientY - panStartY);
  }

  function handlePointerUp(e: PointerEvent): void {
    if (!isPanning) return;
    isPanning = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  }

  let frameWidth = $derived(project.data.width * ui.zoom);
  let frameHeight = $derived(project.data.height * ui.zoom);
</script>

<div
  bind:this={stageEl}
  class="stage-viewport"
  class:is-panning={isPanning || spaceHeld || ui.activeTool === 'pan'}
  class:is-drop-active={dragFileOver}
  onwheel={handleWheel}
  onpointerdown={handlePointerDown}
  onpointermove={handlePointerMove}
  onpointerup={handlePointerUp}
  onpointercancel={handlePointerUp}
  oncontextmenu={handleStageContextMenu}
  ondragover={(e) => {
    e.preventDefault();
    dragFileOver = true;
  }}
  ondragleave={() => (dragFileOver = false)}
  ondrop={handleDrop}
  role="region"
  aria-label="Canvas Viewport"
>
  <CanvasRulers />

  <div
    class="artwork-frame"
    style="width: {frameWidth}px; height: {frameHeight}px; transform: translate({ui.panX}px, {ui.panY}px);"
  >
    <span class="crop-mark tl" aria-hidden="true"></span>
    <span class="crop-mark tr" aria-hidden="true"></span>
    <span class="crop-mark bl" aria-hidden="true"></span>
    <span class="crop-mark br" aria-hidden="true"></span>
    <svg class="reg-mark top" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.2" />
      <line x1="9" y1="0" x2="9" y2="18" stroke="currentColor" stroke-width="1.2" />
      <line x1="0" y1="9" x2="18" y2="9" stroke="currentColor" stroke-width="1.2" />
    </svg>
    <svg class="reg-mark bottom" viewBox="0 0 18 18" aria-hidden="true">
      <circle cx="9" cy="9" r="5" fill="none" stroke="currentColor" stroke-width="1.2" />
      <line x1="9" y1="0" x2="9" y2="18" stroke="currentColor" stroke-width="1.2" />
      <line x1="0" y1="9" x2="18" y2="9" stroke="currentColor" stroke-width="1.2" />
    </svg>

    <div class="canvas-checker" class:is-transparent={project.data.transparentBackground}>
      <canvas
        bind:this={canvasEl}
        class="webgl-canvas"
        aria-label="DITHERBOX Artwork Canvas ({project.data.width} by {project.data.height})"
      ></canvas>
    </div>

    <TransformOverlay onDoubleClickText={onFocusTextEditor} />

    {#if ui.contextLost}
      <div class="context-lost-banner" role="alert">
        WebGL2 context lost — waiting for GPU recovery...
      </div>
    {/if}
  </div>

  <!-- Floating Viewport Controls -->
  <div
    class="stage-hud"
    role="toolbar"
    tabindex="-1"
    aria-label="Viewport tools"
    onpointerdown={(e) => e.stopPropagation()}
  >
    <button
      type="button"
      class="hud-btn"
      aria-pressed={ui.activeTool === 'select'}
      onclick={() => (ui.activeTool = 'select')}
      title="Select & Transform (V)"
    >
      SEL
    </button>
    <button
      type="button"
      class="hud-btn"
      aria-pressed={ui.activeTool === 'pan'}
      onclick={() => (ui.activeTool = 'pan')}
      title="Pan View (H / Space)"
    >
      PAN
    </button>
    <span class="hud-sep" aria-hidden="true"></span>
    <button
      type="button"
      class="hud-btn"
      onclick={() => (ui.zoom = Math.max(0.06, Math.round(ui.zoom / 1.2 * 1000) / 1000))}
      aria-label="Zoom Out"
      title="Zoom Out (-)"
    >
      -
    </button>
    <button
      type="button"
      class="hud-btn"
      onclick={() => ui.fitToStage(project.data.width, project.data.height)}
      title="Fit Canvas to Viewport (0)"
    >
      FIT {Math.round(ui.zoom * 100)}%
    </button>
    <button
      type="button"
      class="hud-btn"
      onclick={() => ui.setZoom100()}
      title="100% Pixel-Perfect Zoom (1)"
    >
      1:1
    </button>
    <button
      type="button"
      class="hud-btn"
      onclick={() => (ui.zoom = Math.min(8, Math.round(ui.zoom * 1.2 * 1000) / 1000))}
      aria-label="Zoom In"
      title="Zoom In (+)"
    >
      +
    </button>
  </div>

  {#if dragFileOver}
    <div class="drop-overlay">DROP PNG / JPG / SVG TO IMPORT AS LAYER</div>
  {/if}
</div>

<ContextMenu
  open={ctxOpen}
  x={ctxX}
  y={ctxY}
  items={stageCtxItems}
  onClose={() => (ctxOpen = false)}
/>

<style>
  .stage-viewport {
    position: relative;
    flex: 1 1 auto;
    min-inline-size: 0;
    min-block-size: 0;
    overflow: hidden;
    display: grid;
    place-items: center;
    background-color: var(--stage-bg);
    background-image:
      radial-gradient(var(--stage-dot) 1.25px, transparent 1.25px),
      radial-gradient(var(--stage-dot) 1.25px, transparent 1.25px);
    background-size: 16px 16px;
    background-position: 0 0, 8px 8px;
    user-select: none;
    touch-action: none;
  }

  .stage-viewport.is-panning {
    cursor: grab;
  }

  .stage-viewport.is-drop-active {
    outline: 3px dashed var(--accent-pink);
    outline-offset: -8px;
  }

  .artwork-frame {
    position: relative;
    flex-shrink: 0;
    box-shadow: 0 0 0 1.5px #000000, 8px 8px 0 rgba(0, 0, 0, 0.6);
  }

  .canvas-checker {
    inline-size: 100%;
    block-size: 100%;
    position: relative;
  }

  .canvas-checker.is-transparent {
    background-image:
      linear-gradient(45deg, #2d2d2a 25%, transparent 25%),
      linear-gradient(-45deg, #2d2d2a 25%, transparent 25%),
      linear-gradient(45deg, transparent 75%, #2d2d2a 75%),
      linear-gradient(-45deg, transparent 75%, #2d2d2a 75%);
    background-size: 16px 16px;
    background-position: 0 0, 0 8px, 8px -8px, -8px 0;
    background-color: #20201e;
  }

  .webgl-canvas {
    inline-size: 100%;
    block-size: 100%;
    image-rendering: pixelated;
  }

  .crop-mark {
    position: absolute;
    inline-size: 12px;
    block-size: 12px;
    pointer-events: none;
    border-color: rgba(236, 230, 216, 0.55);
    border-style: solid;
    border-width: 0;
  }

  .crop-mark.tl {
    inset-block-start: -14px;
    inset-inline-start: -14px;
    border-inline-end-width: 1.5px;
    border-block-end-width: 1.5px;
  }
  .crop-mark.tr {
    inset-block-start: -14px;
    inset-inline-end: -14px;
    border-inline-start-width: 1.5px;
    border-block-end-width: 1.5px;
  }
  .crop-mark.bl {
    inset-block-end: -14px;
    inset-inline-start: -14px;
    border-inline-end-width: 1.5px;
    border-block-start-width: 1.5px;
  }
  .crop-mark.br {
    inset-block-end: -14px;
    inset-inline-end: -14px;
    border-inline-start-width: 1.5px;
    border-block-start-width: 1.5px;
  }

  .reg-mark {
    position: absolute;
    inline-size: 14px;
    block-size: 14px;
    color: rgba(236, 230, 216, 0.5);
    pointer-events: none;
    inset-inline-start: 50%;
    transform: translateX(-50%);
  }

  .reg-mark.top {
    inset-block-start: -22px;
  }

  .reg-mark.bottom {
    inset-block-end: -22px;
  }

  .stage-hud {
    position: absolute;
    inset-block-end: 12px;
    inset-inline-end: 12px;
    display: flex;
    align-items: center;
    background: var(--bg-paper);
    color: var(--ink);
    border: var(--border);
    box-shadow: var(--shadow-sm);
    z-index: 8;
  }

  .hud-btn {
    border: 0;
    background: transparent;
    padding: 4px 7px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;

    &[aria-pressed="true"] {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }

    &:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .hud-sep {
    inline-size: 1.5px;
    block-size: 18px;
    background: var(--ink);
  }

  .drop-overlay {
    position: absolute;
    inset: 28px;
    background: rgba(17, 17, 17, 0.85);
    color: var(--accent-pink);
    border: 2px dashed var(--accent-pink);
    display: grid;
    place-items: center;
    font-family: var(--font-display);
    font-size: 22px;
    letter-spacing: 0.08em;
    z-index: 30;
    pointer-events: none;
  }

  .context-lost-banner {
    position: absolute;
    inset: 50% auto auto 50%;
    transform: translate(-50%, -50%);
    background: var(--accent-orange);
    color: var(--accent-ink);
    border: 2px solid var(--ink);
    padding: 8px 12px;
    font-weight: 700;
    z-index: 25;
  }
</style>
