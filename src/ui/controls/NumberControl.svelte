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

  function clampStep(v: number): number {
    if (Number.isNaN(v)) return value;
    const clamped = Math.max(min, Math.min(max, v));
    return Math.round(clamped / step) * step;
  }
</script>

<div class="ctrl-row">
  <label for={id} class="ctrl-label">{label}</label>
  <div class="num-wrap">
    <input
      {id}
      type="number"
      class="studio-input num-input"
      {min}
      {max}
      {step}
      value={value}
      onchange={(e) => onchange(clampStep(parseFloat((e.currentTarget as HTMLInputElement).value)))}
    />
    {#if unit}
      <span class="unit-tag">{unit}</span>
    {/if}
  </div>
</div>

<style>
  .ctrl-row {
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
  .num-wrap {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .num-input {
    inline-size: 76px;
    text-align: end;
  }
  .unit-tag {
    font-size: 10px;
    color: var(--ink-muted);
  }
</style>
