<script lang="ts">
  import { RISO_SWATCHES } from '@anaspect/ditherbox-engine';

  interface Props {
    id: string;
    label: string;
    value: string;
    onchange: (next: string) => void;
    compact?: boolean;
  }

  let { id, label, value, onchange, compact = false }: Props = $props();

  let open = $state(false);
  let svEl: HTMLDivElement | undefined = $state();
  let hueEl: HTMLDivElement | undefined = $state();
  let draggingSv = false;
  let draggingHue = false;

  function hexToHsv(hex: string): [number, number, number] {
    const clean = hex.replace('#', '');
    const full =
      clean.length === 3
        ? clean[0]! + clean[0]! + clean[1]! + clean[1]! + clean[2]! + clean[2]!
        : clean.padEnd(6, '0').slice(0, 6);
    const r = (parseInt(full.slice(0, 2), 16) || 0) / 255;
    const g = (parseInt(full.slice(2, 4), 16) || 0) / 255;
    const b = (parseInt(full.slice(4, 6), 16) || 0) / 255;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    const d = max - min;
    let h = 0;
    if (d > 1e-5) {
      if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
      else if (max === g) h = ((b - r) / d + 2) / 6;
      else h = ((r - g) / d + 4) / 6;
    }
    const s = max <= 1e-5 ? 0 : d / max;
    return [h * 360, s, max];
  }

  function hsvToHex(h: number, s: number, v: number): string {
    const c = v * s;
    const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
    const m = v - c;
    let r = 0,
      g = 0,
      b = 0;
    if (h < 60) [r, g, b] = [c, x, 0];
    else if (h < 120) [r, g, b] = [x, c, 0];
    else if (h < 180) [r, g, b] = [0, c, x];
    else if (h < 240) [r, g, b] = [0, x, c];
    else if (h < 300) [r, g, b] = [x, 0, c];
    else [r, g, b] = [c, 0, x];

    const toHex = (n: number) =>
      Math.max(0, Math.min(255, Math.round((n + m) * 255)))
        .toString(16)
        .padStart(2, '0')
        .toUpperCase();
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }

  let hsv = $derived(hexToHsv(value));
  let hueHex = $derived(hsvToHex(hsv[0], 1, 1));

  function updateSv(e: PointerEvent): void {
    if (!svEl) return;
    const r = svEl.getBoundingClientRect();
    const s = Math.max(0, Math.min(1, (e.clientX - r.left) / Math.max(r.width, 1)));
    const v = Math.max(0, Math.min(1, 1 - (e.clientY - r.top) / Math.max(r.height, 1)));
    onchange(hsvToHex(hsv[0], s, v));
  }

  function updateHue(e: PointerEvent): void {
    if (!hueEl) return;
    const r = hueEl.getBoundingClientRect();
    const h = Math.max(0, Math.min(359.9, ((e.clientX - r.left) / Math.max(r.width, 1)) * 360));
    onchange(hsvToHex(h, hsv[1], hsv[2]));
  }

  function handleHexInput(e: Event): void {
    const raw = (e.currentTarget as HTMLInputElement).value.trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(raw)) {
      onchange(raw.startsWith('#') ? raw.toUpperCase() : `#${raw.toUpperCase()}`);
    }
  }
</script>

<div class="color-ctrl">
  <div class="color-row">
    {#if !compact && label}
      <label for={id} class="ctrl-label">{label}</label>
    {/if}
    <div class="color-trigger-wrap">
      <button
        type="button"
        class="swatch-btn"
        aria-expanded={open}
        aria-label="{label || 'Color'} picker ({value})"
        style="background: {value};"
        onclick={() => (open = !open)}
      ></button>
      <input
        {id}
        type="text"
        class="studio-input hex-input"
        value={value.toUpperCase()}
        maxlength="7"
        onchange={handleHexInput}
        aria-label="{label || 'Color'} hex code"
      />
    </div>
  </div>

  {#if open}
    <div class="color-popover">
      <div
        bind:this={svEl}
        class="sv-box"
        style="background-color: {hueHex};"
        role="presentation"
        onpointerdown={(e) => {
          draggingSv = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          updateSv(e);
        }}
        onpointermove={(e) => {
          if (draggingSv) updateSv(e);
        }}
        onpointerup={(e) => {
          draggingSv = false;
          try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
          } catch {}
        }}
      >
        <div class="sv-white"></div>
        <div class="sv-black"></div>
        <span
          class="sv-cursor"
          style="left: {hsv[1] * 100}%; top: {(1 - hsv[2]) * 100}%;"
          aria-hidden="true"
        ></span>
      </div>

      <div
        bind:this={hueEl}
        class="hue-bar"
        role="presentation"
        onpointerdown={(e) => {
          draggingHue = true;
          (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
          updateHue(e);
        }}
        onpointermove={(e) => {
          if (draggingHue) updateHue(e);
        }}
        onpointerup={(e) => {
          draggingHue = false;
          try {
            (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
          } catch {}
        }}
      >
        <span class="hue-thumb" style="left: {(hsv[0] / 360) * 100}%;" aria-hidden="true"></span>
      </div>

      <div class="riso-swatches">
        {#each RISO_SWATCHES as sw (sw)}
          <button
            type="button"
            class="mini-swatch"
            style="background: {sw};"
            aria-label="Pick swatch {sw}"
            title={sw}
            onclick={() => onchange(sw)}
          ></button>
        {/each}
      </div>
    </div>
  {/if}
</div>

<style>
  .color-ctrl {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .color-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ctrl-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
  }
  .color-trigger-wrap {
    display: flex;
    align-items: center;
    gap: 5px;
  }
  .swatch-btn {
    inline-size: 26px;
    block-size: 24px;
    border: 1.5px solid var(--ink);
    box-shadow: 2px 2px 0 var(--ink);
    cursor: pointer;
    padding: 0;
  }
  .hex-input {
    inline-size: 74px;
    font-size: 10px;
    font-weight: 700;
    text-transform: uppercase;
    min-block-size: 24px;
  }
  .color-popover {
    border: var(--border);
    background: var(--bg-paper);
    padding: 7px;
    display: flex;
    flex-direction: column;
    gap: 7px;
    box-shadow: var(--shadow-sm);
  }
  .sv-box {
    position: relative;
    block-size: 96px;
    border: 1.5px solid var(--ink);
    cursor: crosshair;
    touch-action: none;
    overflow: hidden;
  }
  .sv-white {
    position: absolute;
    inset: 0;
    background: linear-gradient(to right, #fff, transparent);
  }
  .sv-black {
    position: absolute;
    inset: 0;
    background: linear-gradient(to top, #000, transparent);
  }
  .sv-cursor {
    position: absolute;
    inline-size: 10px;
    block-size: 10px;
    border: 2px solid #fff;
    outline: 1.5px solid #111;
    transform: translate(-50%, -50%);
    pointer-events: none;
  }
  .hue-bar {
    position: relative;
    block-size: 14px;
    border: 1.5px solid var(--ink);
    background: linear-gradient(
      to right,
      #f00 0%,
      #ff0 17%,
      #0f0 33%,
      #0ff 50%,
      #00f 67%,
      #f0f 83%,
      #f00 100%
    );
    cursor: ew-resize;
    touch-action: none;
  }
  .hue-thumb {
    position: absolute;
    inset-block: -2px;
    inline-size: 6px;
    background: #fff;
    border: 1.5px solid #111;
    transform: translateX(-50%);
    pointer-events: none;
  }
  .riso-swatches {
    display: grid;
    grid-template-columns: repeat(6, 1fr);
    gap: 4px;
  }
  .mini-swatch {
    block-size: 16px;
    border: 1.5px solid var(--ink);
    cursor: pointer;
    padding: 0;
  }
</style>
