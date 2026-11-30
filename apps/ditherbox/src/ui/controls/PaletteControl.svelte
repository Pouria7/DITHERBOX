<script lang="ts">
  import { PALETTE_PRESETS } from '@anaspect/ditherbox-engine';
  import ColorControl from './ColorControl.svelte';

  interface Props {
    id: string;
    label: string;
    value: string[];
    maxColors?: number;
    onchange: (next: string[]) => void;
  }

  let { id, label, value, maxColors = 16, onchange }: Props = $props();

  let selectedIdx = $state(0);

  let colors = $derived(value.length > 0 ? value : ['#111111', '#ECE6D8']);

  function applyPreset(e: Event): void {
    const presetId = (e.currentTarget as HTMLSelectElement).value;
    const found = PALETTE_PRESETS.find((p) => p.id === presetId);
    if (found) {
      selectedIdx = 0;
      onchange(found.colors.slice(0, maxColors));
    }
  }

  function updateColor(col: string): void {
    const idx = Math.min(selectedIdx, colors.length - 1);
    onchange(colors.map((c, i) => (i === idx ? col : c)));
  }

  function addSwatch(): void {
    if (colors.length >= maxColors) return;
    const next = [...colors, '#FF5CC8'];
    selectedIdx = next.length - 1;
    onchange(next);
  }

  function removeSelected(): void {
    if (colors.length <= 2) return;
    const idx = Math.min(selectedIdx, colors.length - 1);
    const next = colors.filter((_, i) => i !== idx);
    selectedIdx = Math.max(0, idx - 1);
    onchange(next);
  }
</script>

<div class="pal-wrap">
  <div class="pal-head">
    <label for="{id}-preset" class="ctrl-label">{label} ({colors.length})</label>
    <select id="{id}-preset" class="studio-select pal-select" value="" onchange={applyPreset}>
      <option value="" disabled>Load Preset...</option>
      {#each PALETTE_PRESETS as preset (preset.id)}
        <option value={preset.id}>{preset.name}</option>
      {/each}
    </select>
  </div>

  <div class="swatch-grid">
    {#each colors as col, i (i)}
      <button
        type="button"
        class="pal-swatch"
        class:is-selected={i === Math.min(selectedIdx, colors.length - 1)}
        style="background: {col};"
        aria-label="Edit palette swatch {i + 1} ({col})"
        onclick={() => (selectedIdx = i)}
      ></button>
    {/each}
    {#if colors.length < maxColors}
      <button type="button" class="pal-add" onclick={addSwatch} title="Add swatch">+</button>
    {/if}
  </div>

  <div class="pal-editor">
    <ColorControl
      id="{id}-edit"
      label="Swatch #{Math.min(selectedIdx, colors.length - 1) + 1}"
      value={colors[Math.min(selectedIdx, colors.length - 1)] ?? '#111111'}
      onchange={updateColor}
    />
    {#if colors.length > 2}
      <button type="button" class="studio-btn del-sw-btn" onclick={removeSelected}>
        REMOVE SWATCH
      </button>
    {/if}
  </div>
</div>

<style>
  .pal-wrap {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .pal-head {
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
  .pal-select {
    max-inline-size: 145px;
    font-size: 10px;
  }
  .swatch-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
  }
  .pal-swatch,
  .pal-add {
    inline-size: 22px;
    block-size: 22px;
    border: 1.5px solid var(--ink);
    cursor: pointer;
    padding: 0;
  }
  .pal-swatch.is-selected {
    outline: 2px solid var(--accent-pink);
    outline-offset: 1px;
  }
  .pal-add {
    background: var(--bg-paper);
    font-weight: 700;
  }
  .pal-editor {
    padding: 6px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
    display: flex;
    flex-direction: column;
    gap: 5px;
  }
  .del-sw-btn {
    align-self: flex-end;
    font-size: 10px;
    min-block-size: 22px;
    padding: 2px 6px;
  }
</style>
