<script lang="ts">
  import { onMount } from 'svelte';
  import { createBlankProject } from '@anaspect/ditherbox-engine';
  import { project } from '../../stores/project.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';

  let dialogEl: HTMLDialogElement | undefined = $state();
  let width = $state(1080);
  let height = $state(1350);
  let transparentBg = $state(false);

  export function open(): void {
    width = project.data.width;
    height = project.data.height;
    transparentBg = project.data.transparentBackground;
    dialogEl?.showModal();
  }

  onMount(() => {
    ui.openNewProjectModal = open;
    if (!dialogEl) return;
    return attachDialogLightDismiss(dialogEl);
  });

  function confirmNewProject(e: Event): void {
    e.preventDefault();
    const w = Math.max(64, Math.min(4096, Math.round(width || 1080)));
    const h = Math.max(64, Math.min(4096, Math.round(height || 1350)));
    project.loadProject(createBlankProject(w, h, transparentBg), false);
    ui.timeSec = 0;
    ui.inspectorTab = 'layer';
    ui.fitToStage(w, h);
    ui.announce('Created new blank project');
    dialogEl?.close();
  }
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog new-proj-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  aria-labelledby="new-proj-title"
>
  <header class="dlg-head">
    <h2 id="new-proj-title" class="dlg-title">NEW FILE</h2>
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
  </header>

  <form class="dlg-body" onsubmit={confirmNewProject}>
    <div class="warn-box" role="note">
      Creating a new blank file resets all current layers, effects, and undo history. Export or save JSON first if needed.
    </div>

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

    <label class="inline-check">
      <input type="checkbox" class="brutal-checkbox" bind:checked={transparentBg} />
      <span>Transparent Background</span>
    </label>

    <footer class="dlg-foot">
      <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CANCEL</button>
      <button type="submit" class="studio-btn is-cta">CREATE BLANK FILE</button>
    </footer>
  </form>
</dialog>

<style>
  .new-proj-dialog {
    inline-size: min(92vw, 410px);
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
  .warn-box {
    border: 1.5px solid var(--ink);
    background: var(--bg-recessed);
    padding: 8px 10px;
    font-size: 11px;
    line-height: 1.4;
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
  .inline-check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }
  .dlg-foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding-top: 6px;
  }
</style>
