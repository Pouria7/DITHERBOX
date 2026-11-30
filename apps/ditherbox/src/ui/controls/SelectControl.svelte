<script lang="ts">
  import type { SelectOption } from '@anaspect/ditherbox-engine';

  interface Props {
    id: string;
    label: string;
    value: string | number;
    options: SelectOption[];
    onchange: (next: string | number) => void;
  }

  let { id, label, value, options, onchange }: Props = $props();

  function handleChange(e: Event): void {
    const raw = (e.currentTarget as HTMLSelectElement).value;
    const match = options.find((o) => String(o.value) === raw);
    onchange(match ? match.value : raw);
  }
</script>

<div class="ctrl-row">
  <label for={id} class="ctrl-label">{label}</label>
  <select {id} class="studio-select ctrl-select" value={String(value)} onchange={handleChange}>
    {#each options as opt (String(opt.value))}
      <option value={String(opt.value)}>{opt.label}</option>
    {/each}
  </select>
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
    letter-spacing: 0.04em;
  }
  .ctrl-select {
    flex: 1 1 auto;
    max-inline-size: 170px;
  }
</style>
