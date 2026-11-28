<script lang="ts">
  interface Props {
    id: string;
    label: string;
    value: number;
    onchange: (next: number) => void;
  }

  let { id, label, value, onchange }: Props = $props();

  let dialEl: HTMLDivElement | undefined = $state();
  let dragging = false;

  function updateFromPointer(e: PointerEvent): void {
    if (!dialEl) return;
    const r = dialEl.getBoundingClientRect();
    const cx = r.left + r.width * 0.5;
    const cy = r.top + r.height * 0.5;
    let deg = Math.round((Math.atan2(e.clientY - cy, e.clientX - cx) * 180) / Math.PI);
    if (deg < 0) deg += 360;
    if (e.shiftKey) deg = Math.round(deg / 15) * 15;
    onchange(deg % 360);
  }

  let rad = $derived((value * Math.PI) / 180);
  let tipX = $derived(16 + Math.cos(rad) * 11);
  let tipY = $derived(16 + Math.sin(rad) * 11);
</script>

<div class="angle-row">
  <label for={id} class="ctrl-label">{label}</label>
  <div class="angle-widgets">
    <div
      bind:this={dialEl}
      class="dial-pad"
      role="presentation"
      title="Drag to rotate (Shift snaps 15°)"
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
      <svg viewBox="0 0 32 32" width="28" height="28" aria-hidden="true">
        <circle cx="16" cy="16" r="13" fill="var(--bg-paper)" stroke="var(--ink)" stroke-width="1.6" />
        <line x1="16" y1="16" x2={tipX} y2={tipY} stroke="var(--accent-pink)" stroke-width="2.2" />
        <circle cx="16" cy="16" r="2.2" fill="var(--ink)" />
      </svg>
    </div>
    <input
      {id}
      type="number"
      class="studio-input deg-input"
      min="0"
      max="360"
      step="1"
      value={Math.round(value)}
      onchange={(e) => {
        const n = parseFloat((e.currentTarget as HTMLInputElement).value);
        if (!Number.isNaN(n)) onchange(((n % 360) + 360) % 360);
      }}
    />
    <span class="deg-unit">DEG</span>
  </div>
</div>

<style>
  .angle-row {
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
  .angle-widgets {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .dial-pad {
    cursor: crosshair;
    touch-action: none;
  }
  .deg-input {
    inline-size: 56px;
    text-align: end;
  }
  .deg-unit {
    font-size: 9px;
    color: var(--ink-muted);
  }
</style>
