<script lang="ts">
  import type { GradientStop } from '@anaspect/ditherbox-engine';
  import ColorControl from './ColorControl.svelte';

  interface Props {
    id: string;
    label: string;
    value: GradientStop[];
    onchange: (next: GradientStop[]) => void;
  }

  let { id, label, value, onchange }: Props = $props();

  let selectedIdx = $state(0);
  let barEl: HTMLDivElement | undefined = $state();
  let draggingStopIdx = $state<number | null>(null);

  let stops = $derived(
    value.length > 0
      ? value
      : [
          { pos: 0, color: '#111111' },
          { pos: 1, color: '#FF5CC8' },
        ]
  );

  let gradientCss = $derived.by(() => {
    const sorted = [...stops].sort((a, b) => a.pos - b.pos);
    return `linear-gradient(to right, ${sorted.map((s) => `${s.color} ${Math.round(s.pos * 100)}%`).join(', ')})`;
  });

  function addStopAtPointer(e: MouseEvent): void {
    if (!barEl || e.target !== barEl) return;
    const r = barEl.getBoundingClientRect();
    const pos = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(r.width, 1))) * 1000) / 1000;
    const next = [...stops, { pos, color: '#FF5CC8' }].sort((a, b) => a.pos - b.pos);
    selectedIdx = next.findIndex((s) => s.pos === pos);
    onchange(next);
  }

  function startStopDrag(e: PointerEvent, idx: number): void {
    e.stopPropagation();
    selectedIdx = idx;
    draggingStopIdx = idx;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function moveStopDrag(e: PointerEvent): void {
    if (draggingStopIdx === null || !barEl) return;
    const r = barEl.getBoundingClientRect();
    const pos = Math.round(Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(r.width, 1))) * 1000) / 1000;
    const next = stops.map((s, i) => (i === draggingStopIdx ? { ...s, pos } : s));
    onchange(next);
  }

  function endStopDrag(e: PointerEvent): void {
    if (draggingStopIdx === null) return;
    draggingStopIdx = null;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  }

  function updateSelectedColor(col: string): void {
    const idx = Math.min(selectedIdx, stops.length - 1);
    const next = stops.map((s, i) => (i === idx ? { ...s, color: col } : s));
    onchange(next);
  }

  function deleteSelectedStop(): void {
    if (stops.length <= 2) return;
    const idx = Math.min(selectedIdx, stops.length - 1);
    const next = stops.filter((_, i) => i !== idx);
    selectedIdx = Math.max(0, idx - 1);
    onchange(next);
  }

  let activeStop = $derived(stops[Math.min(selectedIdx, stops.length - 1)] ?? stops[0]!);
</script>

<div class="grad-wrap">
  <div class="grad-head">
    <span class="ctrl-label">{label}</span>
    <span class="hint">Click bar to add stop</span>
  </div>

  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    bind:this={barEl}
    class="grad-bar"
    style="background: {gradientCss};"
    onclick={addStopAtPointer}
  >
    {#each stops as stop, i (i)}
      <button
        type="button"
        class="stop-handle"
        class:is-selected={i === Math.min(selectedIdx, stops.length - 1)}
        style="left: {stop.pos * 100}%; background: {stop.color};"
        aria-label="Gradient stop {i + 1} at {Math.round(stop.pos * 100)}%"
        onpointerdown={(e) => startStopDrag(e, i)}
        onpointermove={moveStopDrag}
        onpointerup={endStopDrag}
        onpointercancel={endStopDrag}
      ></button>
    {/each}
  </div>

  <div class="stop-editor">
    <ColorControl
      id="{id}-stop-col"
      label="Stop #{Math.min(selectedIdx, stops.length - 1) + 1} ({Math.round(activeStop.pos * 100)}%)"
      value={activeStop.color}
      onchange={updateSelectedColor}
    />
    {#if stops.length > 2}
      <button type="button" class="studio-btn del-stop-btn" onclick={deleteSelectedStop}>
        DEL STOP
      </button>
    {/if}
  </div>
</div>

<style>
  .grad-wrap {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .grad-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
  }
  .ctrl-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
  }
  .hint {
    font-size: 9px;
    color: var(--ink-muted);
  }
  .grad-bar {
    position: relative;
    block-size: 22px;
    border: var(--border);
    cursor: copy;
    margin-block: 4px;
  }
  .stop-handle {
    position: absolute;
    inset-block-start: -4px;
    inline-size: 12px;
    block-size: 28px;
    border: 2px solid var(--ink);
    transform: translateX(-50%);
    cursor: ew-resize;
    padding: 0;
    touch-action: none;

    &.is-selected {
      outline: 2px solid var(--accent-pink);
      z-index: 3;
    }
  }
  .stop-editor {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 6px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
  }
  .del-stop-btn {
    align-self: flex-end;
    font-size: 10px;
    min-block-size: 22px;
    padding: 2px 6px;
  }
</style>
