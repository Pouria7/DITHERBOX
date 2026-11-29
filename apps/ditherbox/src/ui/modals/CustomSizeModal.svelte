<script lang="ts">
  import { onMount } from 'svelte';
  import { project } from '../../stores/project.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';

  let dialogEl: HTMLDialogElement | undefined = $state();
  let width = $state(1080);
  let height = $state(1350);

  export function open(): void {
    width = project.data.width;
    height = project.data.height;
    dialogEl?.showModal();
  }

  onMount(() => {
    ui.openCustomSizeModal = open;
    if (!dialogEl) return;
    return attachDialogLightDismiss(dialogEl);
  });

  function applySize(e: Event): void {
    e.preventDefault();
    project.setCanvasSize(width, height);
    ui.fitToStage(width, height);
    dialogEl?.close();
  }
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog size-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  aria-labelledby="size-title"
>
  <header class="dlg-head">
    <h2 id="size-title" class="dlg-title">CANVAS DIMENSIONS</h2>
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
  </header>

  <form class="dlg-body" onsubmit={applySize}>
    <div class="dim-row">
      <label class="dim-field">
        <span>WIDTH (PX)</span>
        <input type="number" class="studio-input" min="64" max="4096" bind:value={width} />
      </label>
      <button
        type="button"
        class="studio-btn"
        title="Swap Width & Height"
        onclick={() => {
          const tmp = width;
          width = height;
          height = tmp;
        }}
      >
        ⇄
      </button>
      <label class="dim-field">
        <span>HEIGHT (PX)</span>
        <input type="number" class="studio-input" min="64" max="4096" bind:value={height} />
      </label>
    </div>

    <div class="quick-grid">
      <button type="button" class="studio-btn" onclick={() => { width = 1080; height = 1080; }}>1080²</button>
      <button type="button" class="studio-btn" onclick={() => { width = 1080; height = 1350; }}>1080×1350</button>
      <button type="button" class="studio-btn" onclick={() => { width = 1920; height = 1080; }}>1920×1080</button>
      <button type="button" class="studio-btn" onclick={() => { width = 2048; height = 2048; }}>2048²</button>
    </div>

    <footer class="dlg-foot">
      <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CANCEL</button>
      <button type="submit" class="studio-btn is-cta">APPLY SIZE</button>
    </footer>
  </form>
</dialog>

<style>
  .size-dialog {
    inline-size: min(92vw, 380px);
  }
  .dlg-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 10px 14px;
    border-block-end: var(--border);
    background: var(--bg-elevated);
  }
  .dlg-title {
    font-family: var(--font-display);
    font-size: 18px;
    letter-spacing: 0.06em;
  }
  .dlg-body {
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .dim-row {
    display: flex;
    align-items: flex-end;
    gap: 8px;
  }
  .dim-field {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 10px;
    font-weight: 700;
  }
  .quick-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 6px;
  }
  .dlg-foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 6px;
  }
</style>
