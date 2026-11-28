<script lang="ts">
  import { onMount } from 'svelte';
  import type { Compositor } from '../../engine/Compositor';
  import { project } from '../../stores/project.svelte';
  import { ui } from '../../stores/ui.svelte';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';
  import {
    exportAnimatedGif,
    exportAnimatedWebm,
    exportStillImage,
    type StillFormat,
  } from '../../utils/exporter';

  interface Props {
    compositor: Compositor | null;
  }

  let { compositor }: Props = $props();

  let dialogEl: HTMLDialogElement | undefined = $state();
  let mode = $state<'still' | 'loop'>('still');

  let format = $state<StillFormat>('image/png');
  let scaleMode = $state<'1' | '2' | '4' | 'custom'>('1');
  let customW = $state(1080);
  let customH = $state(1350);
  let quality = $state(92);
  let transparentBg = $state(false);

  let loopFormat = $state<'gif' | 'webm'>('gif');
  let durationSec = $state(3);
  let fps = $state(20);
  let exporting = $state(false);
  let progress = $state(0);
  let errorMsg = $state('');

  let outWidth = $derived(
    scaleMode === 'custom'
      ? Math.max(64, Math.min(4096, Math.round(customW)))
      : Math.min(4096, project.data.width * Number(scaleMode))
  );
  let outHeight = $derived(
    scaleMode === 'custom'
      ? Math.max(64, Math.min(4096, Math.round(customH)))
      : Math.min(4096, project.data.height * Number(scaleMode))
  );

  export function open(): void {
    customW = project.data.width;
    customH = project.data.height;
    transparentBg = project.data.transparentBackground;
    errorMsg = '';
    progress = 0;
    dialogEl?.showModal();
  }

  onMount(() => {
    ui.openExportModal = open;
    if (!dialogEl) return;
    return attachDialogLightDismiss(dialogEl);
  });

  async function runExport(): Promise<void> {
    if (!compositor || exporting) return;
    exporting = true;
    errorMsg = '';
    progress = 0;
    try {
      if (mode === 'still') {
        await exportStillImage(compositor, project.data, ui.timeSec, {
          format,
          width: outWidth,
          height: outHeight,
          quality: quality / 100,
          transparentBackground: transparentBg && format !== 'image/jpeg',
        });
        ui.announce(`Exported ${outWidth}×${outHeight} still image`);
      } else if (loopFormat === 'gif') {
        await exportAnimatedGif(compositor, project.data, {
          format: 'gif',
          width: Math.min(1080, outWidth),
          height: Math.min(1080, outHeight),
          durationSec,
          fps,
          onProgress: (r) => (progress = r),
        });
        ui.announce('Exported animated GIF loop');
      } else {
        await exportAnimatedWebm(compositor, project.data, {
          format: 'webm',
          width: outWidth,
          height: outHeight,
          durationSec,
          fps,
          onProgress: (r) => (progress = r),
        });
        ui.announce('Exported animated WebM video');
      }
      dialogEl?.close();
    } catch (err) {
      errorMsg = err instanceof Error ? err.message : String(err);
    } finally {
      exporting = false;
    }
  }
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog export-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  aria-labelledby="export-title"
>
  <header class="dlg-head">
    <h2 id="export-title" class="dlg-title">EXPORT ARTWORK</h2>
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
  </header>

  <div class="dlg-tabs" role="tablist">
    <button
      type="button"
      role="tab"
      class="dlg-tab"
      aria-selected={mode === 'still'}
      onclick={() => (mode = 'still')}
    >
      STILL IMAGE (PNG / JPG / WEBP)
    </button>
    <button
      type="button"
      role="tab"
      class="dlg-tab"
      aria-selected={mode === 'loop'}
      onclick={() => (mode = 'loop')}
    >
      ANIMATED LOOP (GIF / WEBM)
    </button>
  </div>

  <div class="dlg-body">
    {#if mode === 'still'}
      <div class="form-row">
        <label for="exp-fmt">Format</label>
        <select id="exp-fmt" class="studio-select" bind:value={format}>
          <option value="image/png">PNG (Lossless)</option>
          <option value="image/webp">WebP</option>
          <option value="image/jpeg">JPEG</option>
        </select>
      </div>

      <div class="form-row">
        <span class="field-lbl">Resolution Scale</span>
        <div class="scale-pills">
          {#each (['1', '2', '4', 'custom'] as const) as sc (sc)}
            <button
              type="button"
              class="studio-btn"
              aria-pressed={scaleMode === sc}
              onclick={() => (scaleMode = sc)}
            >
              {sc === 'custom' ? 'CUSTOM' : `${sc}×`}
            </button>
          {/each}
        </div>
      </div>

      {#if scaleMode === 'custom'}
        <div class="custom-dims">
          <label>
            <span>W</span>
            <input type="number" class="studio-input" min="64" max="4096" bind:value={customW} />
          </label>
          <label>
            <span>H</span>
            <input type="number" class="studio-input" min="64" max="4096" bind:value={customH} />
          </label>
        </div>
      {/if}

      <div class="dim-preview">OUTPUT: {outWidth} × {outHeight} px</div>

      {#if format !== 'image/png'}
        <div class="form-row">
          <label for="exp-qual">Quality ({quality}%)</label>
          <input id="exp-qual" type="range" class="brutal-range" min="20" max="100" bind:value={quality} />
        </div>
      {/if}

      {#if format !== 'image/jpeg'}
        <label class="check-line">
          <input type="checkbox" class="brutal-checkbox" bind:checked={transparentBg} />
          <span>Transparent Background (ideal for stickers & overlays)</span>
        </label>
      {/if}
    {:else}
      <div class="form-row">
        <label for="loop-fmt">Video / Loop Format</label>
        <select id="loop-fmt" class="studio-select" bind:value={loopFormat}>
          <option value="gif">Animated GIF (256-color LZW)</option>
          <option value="webm">WebM Video (MediaRecorder VP9)</option>
        </select>
      </div>

      <div class="form-row">
        <label for="loop-dur">Duration ({durationSec}s)</label>
        <input id="loop-dur" type="range" class="brutal-range" min="1" max="10" step="0.5" bind:value={durationSec} />
      </div>

      <div class="form-row">
        <label for="loop-fps">Frame Rate</label>
        <select id="loop-fps" class="studio-select" bind:value={fps}>
          <option value={12}>12 FPS (Retro)</option>
          <option value={20}>20 FPS (GIF Standard)</option>
          <option value={30}>30 FPS (Smooth)</option>
        </select>
      </div>

      <div class="dim-preview">
        {loopFormat === 'gif'
          ? `GIF CAP: ${Math.min(1080, outWidth)} × ${Math.min(1080, outHeight)} px · ${Math.round(durationSec * fps)} frames`
          : `WEBM: ${outWidth} × ${outHeight} px · ${Math.round(durationSec * fps)} frames`}
      </div>
    {/if}

    {#if exporting}
      <div class="progress-wrap">
        <progress value={progress} max="1"></progress>
        <span>ENCODING {Math.round(progress * 100)}%...</span>
      </div>
    {/if}

    {#if errorMsg}
      <div class="err-box" role="alert">{errorMsg}</div>
    {/if}
  </div>

  <footer class="dlg-foot">
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CANCEL</button>
    <button type="button" class="studio-btn is-cta" disabled={exporting} onclick={runExport}>
      {exporting ? 'RENDERING...' : 'DOWNLOAD EXPORT'}
    </button>
  </footer>
</dialog>

<style>
  .export-dialog {
    inline-size: min(92vw, 480px);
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
  .dlg-tabs {
    display: flex;
    border-block-end: var(--border);
    background: var(--bg-recessed);
  }
  .dlg-tab {
    flex: 1 1 0;
    border: 0;
    border-inline-end: 1px solid var(--ink);
    background: transparent;
    padding: 8px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;

    &[aria-selected="true"] {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }
  .dlg-body {
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }
  .form-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 11px;
    font-weight: 600;
  }
  .scale-pills {
    display: flex;
    gap: 5px;
  }
  .custom-dims {
    display: flex;
    gap: 10px;
  }
  .custom-dims label {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .dim-preview {
    padding: 6px 8px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
    font-size: 11px;
    font-weight: 700;
  }
  .check-line {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    cursor: pointer;
  }
  .progress-wrap {
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: 11px;
    font-weight: 700;
  }
  .progress-wrap progress {
    inline-size: 100%;
    block-size: 14px;
  }
  .err-box {
    padding: 8px;
    border: var(--border);
    background: var(--accent-orange);
    color: var(--accent-ink);
    font-size: 11px;
    font-weight: 700;
  }
  .dlg-foot {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
    padding: 10px 14px;
    border-block-start: var(--border);
    background: var(--bg-elevated);
  }
</style>
