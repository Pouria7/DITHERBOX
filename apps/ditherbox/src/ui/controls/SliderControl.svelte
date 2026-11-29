<script lang="ts">
  interface Props {
    id: string;
    label: string;
    value: number;
    min: number;
    max: number;
    step: number;
    unit?: string;
    onchange: (next: number) => void;
  }

  let { id, label, value, min, max, step, unit = '', onchange }: Props = $props();

  let editing = $state(false);
  let draft = $state('');
  let scrubbing = false;
  let scrubStartX = 0;
  let scrubInitVal = 0;

  function clampStep(v: number): number {
    const clamped = Math.max(min, Math.min(max, v));
    const rounded = Math.round(clamped / step) * step;
    const dec = step < 1 ? Math.min(4, (String(step).split('.')[1] ?? '').length) : 0;
    return Number(rounded.toFixed(dec));
  }

  function startLabelScrub(e: PointerEvent): void {
    if (e.button !== 0) return;
    scrubbing = true;
    scrubStartX = e.clientX;
    scrubInitVal = value;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  }

  function moveLabelScrub(e: PointerEvent): void {
    if (!scrubbing) return;
    const dx = e.clientX - scrubStartX;
    const span = max - min;
    const sensitivity = e.shiftKey ? 450 : 180;
    onchange(clampStep(scrubInitVal + (dx / sensitivity) * span));
  }

  function endLabelScrub(e: PointerEvent): void {
    if (!scrubbing) return;
    scrubbing = false;
    try {
      (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
    } catch {}
  }

  function openNumericEdit(): void {
    draft = String(value);
    editing = true;
  }

  function commitNumericEdit(): void {
    editing = false;
    const parsed = parseFloat(draft);
    if (!Number.isNaN(parsed)) {
      onchange(clampStep(parsed));
    }
  }

  let formatted = $derived.by(() => {
    const dec = step < 1 ? Math.min(3, (String(step).split('.')[1] ?? '').length) : 0;
    return `${Number(value.toFixed(dec))}${unit}`;
  });
</script>

<div class="ctrl-slider">
  <div class="ctrl-head">
    <label
      for={id}
      class="ctrl-label scrubbable"
      title="Drag horizontally to scrub"
      onpointerdown={startLabelScrub}
      onpointermove={moveLabelScrub}
      onpointerup={endLabelScrub}
      onpointercancel={endLabelScrub}
    >
      {label}
    </label>

    {#if editing}
      <input
        type="number"
        class="num-edit"
        {min}
        {max}
        {step}
        bind:value={draft}
        onblur={commitNumericEdit}
        onkeydown={(e) => {
          if (e.key === 'Enter' || e.code === 'Enter' || e.code === 'NumpadEnter') commitNumericEdit();
          if (e.key === 'Escape' || e.code === 'Escape') editing = false;
        }}
        aria-label="{label} value"
      />
    {:else}
      <button type="button" class="val-btn" onclick={openNumericEdit} title="Click to type exact value">
        {formatted}
      </button>
    {/if}
  </div>

  <input
    {id}
    type="range"
    class="brutal-range"
    {min}
    {max}
    {step}
    value={value}
    aria-valuetext={formatted}
    style="--attr-min: {min}; --attr-max: {max}; --control-value: {value};"
    oninput={(e) => onchange(clampStep(parseFloat((e.currentTarget as HTMLInputElement).value)))}
  />
</div>

<style>
  .ctrl-slider {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .ctrl-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .ctrl-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .ctrl-label.scrubbable {
    cursor: ew-resize;
    user-select: none;
  }

  .val-btn {
    border: 1px solid transparent;
    background: transparent;
    padding: 0 3px;
    font-size: 10px;
    font-weight: 700;
    cursor: text;
    font-variant-numeric: tabular-nums;

    &:hover {
      border-color: var(--ink);
      background: var(--bg-paper);
    }
  }

  .num-edit {
    inline-size: 62px;
    border: 1.5px solid var(--ink);
    background: var(--bg-paper);
    padding: 0 4px;
    font-size: 10px;
    text-align: end;
  }
</style>
