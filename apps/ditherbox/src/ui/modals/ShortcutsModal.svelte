<script lang="ts">
  import { onMount } from 'svelte';
  import { ui } from '../../stores/ui.svelte';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';

  let dialogEl: HTMLDialogElement | undefined = $state();

  const SHORTCUTS: [string, string][] = [
    ['Ctrl / Cmd + Z', 'Undo'],
    ['Ctrl / Cmd + Y or Shift+Z', 'Redo'],
    ['Ctrl / Cmd + E', 'Open Export Dialog'],
    ['Ctrl / Cmd + V', 'Paste Image or SVG as Layer'],
    ['Drag & Drop File', 'Import PNG / JPG / WebP / SVG onto Stage'],
    ['V', 'Select & Transform Tool'],
    ['H  or  Space + Drag', 'Pan Canvas Viewport'],
    ['Mouse Wheel / + / -', 'Zoom In / Out Around Cursor'],
    ['0', 'Fit Artwork to Viewport'],
    ['1', '100% Pixel-Perfect Zoom'],
    ['[  /  ]', 'Collapse Left Layers / Right Inspector'],
    ['Delete / Backspace', 'Delete Selected Layer'],
    ['Double-Click Layer Name', 'Rename Layer (IME-Safe)'],
    ['Double-Click Text Layer', 'Jump to Text Content Editor'],
    ['Shift + Drag Rotate', 'Snap Layer Rotation to 15° Increments'],
    ['?', 'Toggle This Shortcuts Sheet'],
  ];

  export function open(): void {
    if (dialogEl?.open) {
      dialogEl.close();
    } else {
      dialogEl?.showModal();
    }
  }

  onMount(() => {
    ui.openShortcutsModal = open;
    if (!dialogEl) return;
    return attachDialogLightDismiss(dialogEl);
  });
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog shortcuts-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  aria-labelledby="shortcuts-title"
>
  <header class="dlg-head">
    <h2 id="shortcuts-title" class="dlg-title">KEYBOARD & STUDIO SHORTCUTS</h2>
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
  </header>

  <div class="dlg-body panel-scroll">
    <table class="sc-table">
      <thead>
        <tr>
          <th scope="col">Input</th>
          <th scope="col">Action</th>
        </tr>
      </thead>
      <tbody>
        {#each SHORTCUTS as [keys, action] (keys)}
          <tr>
            <td><kbd>{keys}</kbd></td>
            <td>{action}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
</dialog>

<style>
  .shortcuts-dialog {
    inline-size: min(92vw, 540px);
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
    padding: 12px 14px;
    max-block-size: 68dvh;
  }
  .sc-table {
    inline-size: 100%;
    border-collapse: collapse;
    font-size: 11px;
  }
  .sc-table th {
    text-align: start;
    padding: 6px 8px;
    border-block-end: 2px solid var(--ink);
    font-family: var(--font-display);
    font-size: 12px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }
  .sc-table td {
    padding: 6px 8px;
    border-block-end: 1px solid var(--ink);
  }
  kbd {
    display: inline-block;
    padding: 1px 6px;
    border: 1.5px solid var(--ink);
    background: var(--bg-recessed);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
  }
</style>
