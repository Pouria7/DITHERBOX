<script lang="ts">
  import type { TextureValue } from '../../effects/types';
  import { PROCEDURAL_TEXTURE_PRESETS } from '../../engine/proceduralTextures';

  interface Props {
    id: string;
    label: string;
    value: TextureValue;
    onchange: (next: TextureValue) => void;
  }

  let { id, label, value, onchange }: Props = $props();
  let fileInputEl: HTMLInputElement | undefined = $state();

  function handlePresetChange(e: Event): void {
    const presetId = (e.currentTarget as HTMLSelectElement).value;
    onchange({ kind: 'preset', presetId });
  }

  function handleUpload(e: Event): void {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      if (dataUrl.startsWith('data:')) {
        onchange({ kind: 'dataUrl', dataUrl, name: file.name });
      }
    };
    reader.readAsDataURL(file);
  }
</script>

<div class="tex-wrap">
  <div class="tex-row">
    <label for={id} class="ctrl-label">{label}</label>
    <div class="tex-controls">
      <select
        {id}
        class="studio-select tex-select"
        value={value.kind === 'preset' ? value.presetId : '__custom__'}
        onchange={handlePresetChange}
      >
        {#each PROCEDURAL_TEXTURE_PRESETS as p (p.id)}
          <option value={p.id}>{p.name}</option>
        {/each}
        {#if value.kind === 'dataUrl'}
          <option value="__custom__" disabled>{value.name || 'Custom Texture'}</option>
        {/if}
      </select>
      <button type="button" class="studio-btn tex-btn" onclick={() => fileInputEl?.click()}>
        IMG
      </button>
    </div>
  </div>
  <input
    bind:this={fileInputEl}
    type="file"
    accept="image/png,image/jpeg,image/webp"
    class="visually-hidden"
    onchange={handleUpload}
  />
</div>

<style>
  .tex-wrap {
    display: flex;
    flex-direction: column;
  }
  .tex-row {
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
  .tex-controls {
    display: flex;
    align-items: center;
    gap: 4px;
  }
  .tex-select {
    max-inline-size: 140px;
    font-size: 10px;
  }
  .tex-btn {
    min-block-size: 24px;
    padding: 2px 6px;
    font-size: 10px;
  }
</style>
