<script lang="ts">
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';

  interface Props {
    onDoubleClickText?: () => void;
  }

  let { onDoubleClickText }: Props = $props();

  type HandleMode = 'move' | 'rotate' | 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';

  let activeMode = $state<HandleMode | null>(null);
  let pointerStartX = 0;
  let pointerStartY = 0;
  let initX = 0;
  let initY = 0;
  let initScaleX = 1;
  let initScaleY = 1;
  let initRot = 0;
  let centerScreenX = 0;
  let centerScreenY = 0;
  let startAngle = 0;
  let boxEl: HTMLDivElement | undefined = $state();

  let layer = $derived(project.selectedLayer);
  let canShow = $derived(
    Boolean(
      layer &&
        layer.visible &&
        !layer.locked &&
        layer.kind !== 'adjustment' &&
        ui.activeTool === 'select'
    )
  );

  // Visual box size in document px before transform scale
  let baseDims = $derived.by(() => {
    if (!layer) return { w: project.data.width, h: project.data.height };
    if (layer.kind === 'shape' || layer.kind === 'html') {
      return { w: Math.max(40, layer.width), h: Math.max(40, layer.height) };
    }
    if (layer.kind === 'text') {
      const lines = layer.text.split('\n');
      const longest = Math.max(1, ...lines.map((l) => l.length));
      const estW = Math.min(project.data.width * 0.95, Math.max(120, longest * layer.fontSize * 0.56));
      const estH = Math.max(60, lines.length * layer.fontSize * layer.lineHeight * 1.05);
      return { w: estW, h: estH };
    }
    return { w: project.data.width, h: project.data.height };
  });

  let boxWidthPx = $derived(Math.abs(baseDims.w * (layer?.transform.scaleX ?? 1)) * ui.zoom);
  let boxHeightPx = $derived(Math.abs(baseDims.h * (layer?.transform.scaleY ?? 1)) * ui.zoom);
  let offsetLeftPx = $derived((layer?.transform.x ?? 0) * ui.zoom);
  let offsetTopPx = $derived((layer?.transform.y ?? 0) * ui.zoom);
  let rotDeg = $derived(layer?.transform.rotation ?? 0);

  function startHandle(e: PointerEvent, mode: HandleMode): void {
    if (!layer || layer.locked || e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    activeMode = mode;
    pointerStartX = e.clientX;
    pointerStartY = e.clientY;
    initX = layer.transform.x;
    initY = layer.transform.y;
    initScaleX = layer.transform.scaleX;
    initScaleY = layer.transform.scaleY;
    initRot = layer.transform.rotation;

    if (boxEl) {
      const r = boxEl.getBoundingClientRect();
      centerScreenX = r.left + r.width * 0.5;
      centerScreenY = r.top + r.height * 0.5;
      startAngle = Math.atan2(e.clientY - centerScreenY, e.clientX - centerScreenX);
    }

    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function moveHandle(e: PointerEvent): void {
    if (!activeMode || !layer) return;
    const dxDoc = (e.clientX - pointerStartX) / ui.zoom;
    const dyDoc = (e.clientY - pointerStartY) / ui.zoom;

    if (activeMode === 'move') {
      project.updateLayerTransform(layer.id, {
        x: Math.round(initX + dxDoc),
        y: Math.round(initY + dyDoc),
      });
      return;
    }

    if (activeMode === 'rotate') {
      const curAngle = Math.atan2(e.clientY - centerScreenY, e.clientX - centerScreenX);
      let deg = initRot + ((curAngle - startAngle) * 180) / Math.PI;
      if (e.shiftKey) {
        deg = Math.round(deg / 15) * 15;
      }
      project.updateLayerTransform(layer.id, { rotation: Math.round(deg * 10) / 10 });
      return;
    }

    // Scale handles projected onto rotated local axes
    const rad = (initRot * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const localDx = dxDoc * cos + dyDoc * sin;
    const localDy = -dxDoc * sin + dyDoc * cos;

    const signX = activeMode.includes('e') ? 1 : activeMode.includes('w') ? -1 : 0;
    const signY = activeMode.includes('s') ? 1 : activeMode.includes('n') ? -1 : 0;

    let nextSX = initScaleX + (signX * localDx * 2) / Math.max(baseDims.w, 40);
    let nextSY = initScaleY + (signY * localDy * 2) / Math.max(baseDims.h, 40);

    const isCorner = signX !== 0 && signY !== 0;
    if (isCorner && !e.shiftKey) {
      const avgRatio =
        (Math.abs(nextSX / Math.max(Math.abs(initScaleX), 0.05)) +
          Math.abs(nextSY / Math.max(Math.abs(initScaleY), 0.05))) *
        0.5;
      nextSX = initScaleX * avgRatio;
      nextSY = initScaleY * avgRatio;
    }

    project.updateLayerTransform(layer.id, {
      scaleX: Math.round(Math.max(0.05, Math.min(10, nextSX)) * 1000) / 1000,
      scaleY: Math.round(Math.max(0.05, Math.min(10, nextSY)) * 1000) / 1000,
    });
  }

  function endHandle(e: PointerEvent): void {
    if (!activeMode) return;
    activeMode = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  }

  const handles: { mode: HandleMode; cls: string; label: string }[] = [
    { mode: 'nw', cls: 'nw', label: 'Scale top-left' },
    { mode: 'n', cls: 'n', label: 'Scale top' },
    { mode: 'ne', cls: 'ne', label: 'Scale top-right' },
    { mode: 'e', cls: 'e', label: 'Scale right' },
    { mode: 'se', cls: 'se', label: 'Scale bottom-right' },
    { mode: 's', cls: 's', label: 'Scale bottom' },
    { mode: 'sw', cls: 'sw', label: 'Scale bottom-left' },
    { mode: 'w', cls: 'w', label: 'Scale left' },
  ];
</script>

{#if canShow && layer}
  <div
    bind:this={boxEl}
    class="transform-box"
    style="
      width: {boxWidthPx}px;
      height: {boxHeightPx}px;
      transform: translate(calc(-50% + {offsetLeftPx}px), calc(-50% + {offsetTopPx}px)) rotate({rotDeg}deg);
    "
    onpointerdown={(e) => startHandle(e, 'move')}
    onpointermove={moveHandle}
    onpointerup={endHandle}
    onpointercancel={endHandle}
    ondblclick={() => {
      if (layer?.kind === 'text') onDoubleClickText?.();
    }}
    role="presentation"
  >
    <div class="rot-stem" aria-hidden="true"></div>
    <button
      type="button"
      class="rot-handle"
      aria-label="Rotate layer"
      title="Drag to rotate (Shift snaps 15°)"
      onpointerdown={(e) => startHandle(e, 'rotate')}
      onpointermove={moveHandle}
      onpointerup={endHandle}
      onpointercancel={endHandle}
    ></button>

    {#each handles as h (h.mode)}
      <button
        type="button"
        class="scale-handle {h.cls}"
        aria-label={h.label}
        onpointerdown={(e) => startHandle(e, h.mode)}
        onpointermove={moveHandle}
        onpointerup={endHandle}
        onpointercancel={endHandle}
      ></button>
    {/each}
  </div>
{/if}

<style>
  .transform-box {
    position: absolute;
    inset-block-start: 50%;
    inset-inline-start: 50%;
    border: 1.5px solid #FF5CC8;
    box-shadow: inset 0 0 0 1px rgba(17, 17, 17, 0.7);
    cursor: move;
    z-index: 4;
    touch-action: none;
  }

  .rot-stem {
    position: absolute;
    inset-block-start: -22px;
    inset-inline-start: 50%;
    inline-size: 1.5px;
    block-size: 22px;
    background: #FF5CC8;
    transform: translateX(-50%);
    pointer-events: none;
  }

  .rot-handle {
    position: absolute;
    inset-block-start: -30px;
    inset-inline-start: 50%;
    inline-size: 11px;
    block-size: 11px;
    transform: translateX(-50%);
    border: 1.5px solid #111111;
    background: #FF5CC8;
    border-radius: 50%;
    padding: 0;
    cursor: crosshair;
  }

  .scale-handle {
    position: absolute;
    inline-size: 9px;
    block-size: 9px;
    border: 1.5px solid #111111;
    background: #ECE6D8;
    padding: 0;
    transform: translate(-50%, -50%);
  }

  .scale-handle.nw { inset-block-start: 0; inset-inline-start: 0; cursor: nwse-resize; }
  .scale-handle.n  { inset-block-start: 0; inset-inline-start: 50%; cursor: ns-resize; }
  .scale-handle.ne { inset-block-start: 0; inset-inline-start: 100%; cursor: nesw-resize; }
  .scale-handle.e  { inset-block-start: 50%; inset-inline-start: 100%; cursor: ew-resize; }
  .scale-handle.se { inset-block-start: 100%; inset-inline-start: 100%; cursor: nwse-resize; }
  .scale-handle.s  { inset-block-start: 100%; inset-inline-start: 50%; cursor: ns-resize; }
  .scale-handle.sw { inset-block-start: 100%; inset-inline-start: 0; cursor: nesw-resize; }
  .scale-handle.w  { inset-block-start: 50%; inset-inline-start: 0; cursor: ew-resize; }
</style>
