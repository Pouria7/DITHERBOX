<script lang="ts">
  interface Props {
    id: string;
    label: string;
    value: boolean;
    onchange: (next: boolean) => void;
  }

  let { id, label, value, onchange }: Props = $props();
</script>

<label for={id} class="check-row">
  <input
    {id}
    type="checkbox"
    class="brutal-checkbox"
    checked={value}
    onchange={(e) => onchange((e.currentTarget as HTMLInputElement).checked)}
  />
  <span class="check-text">{label}</span>
</label>

<style>
  .check-row {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-block-size: 26px;
    cursor: pointer;
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }
</style>
