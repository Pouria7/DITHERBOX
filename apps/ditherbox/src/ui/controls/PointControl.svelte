<script lang="ts">
  import type { PointValue } from '@anaspect/ditherbox-engine';

  interface Props {
    id: string;
    label: string;
    value: PointValue;
    onchange: (next: PointValue) => void;
  }

  let { id, label, value, onchange }: Props = $props();

  let padEl: HTMLDivElement | undefined = $state();
  let dragging = false;

  function updateFromPointer(e: PointerEvent): void {
    if (!padEl) return;
    const r = padEl.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(r.width, 1)));
    const y = Math.max(0, Math.min(1, (e.clientY - r.top) / Math.max(r.height, 1)));
    onchange({
      x: Math.round(x * 1000) / 1000,
      y: Math.round(y * 1000) / 1000,
    });
  }
</script>

<div class="point-wrap">
  <div class="point-head">
    <span class="ctrl-label">{label}</span>
    <div class="xy-inputs">
      <label class="axis-tag" for="{id}-x">X</label>
      <input
        id="{id}-x"
        type="number"
        class="studio-input xy-num"
        min="0"
        max="1"
        step="0.01"
        value={value.x}
        onchange={(e) =>
          onchange({ ...value, x: Math.max(0, Math.min(1, parseFloat((e.currentTarget as HTMLInputElement).value) || 0)) })}
      />
      <label class="axis-tag" for="{id}-y">Y</label>
      <input
        id="{id}-y"
        type="number"
        class="studio-input xy-num"
        min="0"
        max="1"
        step="0.01"
        value={value.y}
        onchange={(e) =>
          onchange({ ...value, y: Math.max(0, Math.min(1, parseFloat((e.currentTarget as HTMLInputElement).value) || 0)) })}
      />
    </div>
  </div>

  <div
    bind:this={padEl}
    class="xy-pad"
    role="presentation"
    onpointerdown={(e) => {
      dragging = true;
      (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
      updateFromPointer(e);
    }}
    onpointermove={(e) => {
      if (dragging) updateFromPointer(e);
    }}
    onpointerup={(e) => {
      dragging = false;
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }}
  >
    <span class="crosshair-v" style="left: {value.x * 100}%;" aria-hidden="true"></span>
    <span class="crosshair-h" style="top: {value.y * 100}%;" aria-hidden="true"></span>
    <span class="dot-handle" style="left: {value.x * 100}%; top: {value.y * 100}%;" aria-hidden="true"></span>
  </div>
</div>

<style>
  .point-wrap {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .point-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .ctrl-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
  }
  .xy-inputs {
    display: flex;
    align-items: center;
    gap: 3px;
  }
  .axis-tag {
    font-size: 9px;
    color: var(--ink-muted);
    font-weight: 700;
  }
  .xy-num {
    inline-size: 50px;
    padding: 2px 3px;
    min-block-size: 22px;
    font-size: 10px;
    text-align: end;
  }
  .xy-pad {
    position: relative;
    block-size: 62px;
    border: var(--border);
    background: var(--bg-recessed);
    cursor: crosshair;
    touch-action: none;
    overflow: hidden;
  }
  .crosshair-v {
    position: absolute;
    inset-block: 0;
    inline-size: 1px;
    background: rgba(17, 17, 17, 0.28);
    pointer-events: none;
  }
  .crosshair-h {
    position: absolute;
    inset-inline: 0;
    block-size: 1px;
    background: rgba(17, 17, 17, 0.28);
    pointer-events: none;
  }
  .dot-handle {
    position: absolute;
    inline-size: 10px;
    block-size: 10px;
    background: var(--accent-pink);
    border: 1.5px solid var(--ink);
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
</style>
