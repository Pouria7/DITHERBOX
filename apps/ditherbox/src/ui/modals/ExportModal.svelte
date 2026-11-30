<script lang="ts">
  import { onMount } from 'svelte';
  import type { DitherEngine } from '@anaspect/ditherbox-engine';
  import { clonePlain, project } from '../../stores/project.svelte';
  import { ui } from '../../stores/ui.svelte';
  import {
    GITHUB_FEEDBACK_URL,
    GITHUB_STAR_URL,
    getXShareIntentUrl,
    shareDitherbox,
  } from '../../utils/community';
  import { DEMO_PAGES, ENGINE_README_URL } from '../../utils/demos';
  import { trackEvent } from '../../utils/analytics';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';
  import {
    exportAnimatedGif,
    exportAnimatedWebm,
    exportStillImage,
    type StillFormat,
  } from '../../utils/exporter';
  import { exportWebHtml, exportWebZip } from '../../utils/webExporter';

  interface Props {
    engine: DitherEngine | null;
  }

  let { engine }: Props = $props();

  let dialogEl: HTMLDialogElement | undefined = $state();
  let mode = $state<'still' | 'loop' | 'web'>('still');

  let format = $state<StillFormat>('image/png');
  let scaleMode = $state<'1' | '2' | '4' | 'custom'>('1');
  let customW = $state(1080);
  let customH = $state(1350);
  let quality = $state(92);
  let transparentBg = $state(false);

  let loopFormat = $state<'gif' | 'webm'>('gif');
  let durationSec = $state(3);
  let fps = $state(20);

  let webPackage = $state<'html' | 'zip'>('html');
  let inlineJson = $state(true);
  let useCdn = $state(true);

  let exporting = $state(false);
  let progress = $state(0);
  let errorMsg = $state('');
  let exportSuccessMsg = $state('');
  let shareState = $state<'idle' | 'copied' | 'shared'>('idle');
  let shareTimer: ReturnType<typeof setTimeout> | null = null;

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

  let ctaLabel = $derived.by(() => {
    if (exporting) return mode === 'web' ? 'PACKAGING...' : 'RENDERING...';
    if (mode === 'web') return webPackage === 'html' ? 'DOWNLOAD HTML' : 'DOWNLOAD ZIP';
    return 'DOWNLOAD EXPORT';
  });

  export function open(): void {
    customW = project.data.width;
    customH = project.data.height;
    transparentBg = project.data.transparentBackground;
    errorMsg = '';
    exportSuccessMsg = '';
    shareState = 'idle';
    progress = 0;
    dialogEl?.showModal();
  }

  function selectMode(next: 'still' | 'loop' | 'web'): void {
    mode = next;
    errorMsg = '';
    exportSuccessMsg = '';
  }

  async function handlePostExportShare(): Promise<void> {
    const res = await shareDitherbox('export_share');
    if (res === 'copied' || res === 'shared') {
      shareState = res;
      trackEvent('share_click', { medium: 'export_share', result: res });
      ui.announce(res === 'copied' ? 'Copied share link' : 'Shared DITHERBOX');
      if (shareTimer) clearTimeout(shareTimer);
      shareTimer = setTimeout(() => {
        shareState = 'idle';
      }, 1600);
    }
  }

  onMount(() => {
    ui.openExportModal = open;
    if (!dialogEl) return;
    const detach = attachDialogLightDismiss(dialogEl);
    return () => {
      detach();
      if (shareTimer) clearTimeout(shareTimer);
    };
  });

  async function runExport(): Promise<void> {
    if (exporting) return;
    if (mode !== 'web' && !engine) return;
    exporting = true;
    errorMsg = '';
    exportSuccessMsg = '';
    progress = 0;
    try {
      if (mode === 'still' && engine) {
        await exportStillImage(engine, project.data, ui.timeSec, {
          format,
          width: outWidth,
          height: outHeight,
          quality: quality / 100,
          transparentBackground: transparentBg && format !== 'image/jpeg',
        });
        trackEvent('export_artwork', { mode: 'still', format });
        exportSuccessMsg = `Exported ${outWidth}×${outHeight} still image`;
        ui.announce(exportSuccessMsg);
      } else if (mode === 'loop' && engine) {
        if (loopFormat === 'gif') {
          await exportAnimatedGif(engine, project.data, {
            format: 'gif',
            width: Math.min(1080, outWidth),
            height: Math.min(1080, outHeight),
            durationSec,
            fps,
            onProgress: (r) => (progress = r),
          });
          trackEvent('export_artwork', { mode: 'loop', format: 'gif' });
          exportSuccessMsg = 'Exported animated GIF loop';
          ui.announce(exportSuccessMsg);
        } else {
          await exportAnimatedWebm(engine, project.data, {
            format: 'webm',
            width: outWidth,
            height: outHeight,
            durationSec,
            fps,
            onProgress: (r) => (progress = r),
          });
          trackEvent('export_artwork', { mode: 'loop', format: 'webm' });
          exportSuccessMsg = 'Exported animated WebM video';
          ui.announce(exportSuccessMsg);
        }
      } else if (mode === 'web') {
        const snap = clonePlain(project.data);
        if (webPackage === 'html') {
          await exportWebHtml(snap, { inlineJson, useCdn });
          trackEvent('export_artwork', { mode: 'web', package: 'html', use_cdn: useCdn });
          exportSuccessMsg = 'Exported standalone HTML page';
          ui.announce(exportSuccessMsg);
        } else {
          await exportWebZip(snap, { inlineJson, useCdn });
          trackEvent('export_artwork', { mode: 'web', package: 'zip', use_cdn: useCdn });
          exportSuccessMsg = 'Exported standalone Web ZIP package';
          ui.announce(exportSuccessMsg);
        }
      }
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
      onclick={() => selectMode('still')}
    >
      STILL IMAGE
    </button>
    <button
      type="button"
      role="tab"
      class="dlg-tab"
      aria-selected={mode === 'loop'}
      onclick={() => selectMode('loop')}
    >
      ANIMATED LOOP
    </button>
    <button
      type="button"
      role="tab"
      class="dlg-tab"
      aria-selected={mode === 'web'}
      onclick={() => selectMode('web')}
    >
      WEB (HTML)
    </button>
  </div>

  <div class="dlg-body panel-scroll">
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
    {:else if mode === 'loop'}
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
    {:else}
      <div class="form-row">
        <span class="field-lbl">Web Package</span>
        <div class="scale-pills">
          <button
            type="button"
            class="studio-btn"
            aria-pressed={webPackage === 'html'}
            onclick={() => (webPackage = 'html')}
          >
            SINGLE HTML (.html)
          </button>
          <button
            type="button"
            class="studio-btn"
            aria-pressed={webPackage === 'zip'}
            onclick={() => (webPackage = 'zip')}
          >
            STARTER ZIP (.zip)
          </button>
        </div>
      </div>

      <label class="check-line">
        <input type="checkbox" class="brutal-checkbox" bind:checked={inlineJson} />
        <span>Embed project JSON inside HTML (double-click ready, no server needed)</span>
      </label>

      <label class="check-line">
        <input type="checkbox" class="brutal-checkbox" bind:checked={useCdn} />
        <span>Load @anaspect/ditherbox-engine from jsDelivr CDN (tiny file; uncheck for 100% offline bundle)</span>
      </label>

      <div class="dim-preview">
        {#if webPackage === 'html'}
          {#if useCdn}
            {inlineJson
              ? 'TINY CDN HTML: inline project JSON + jsDelivr CDN engine (~few KB, double-click ready).'
              : 'TINY CDN SHELL: jsDelivr CDN engine + fetch(./project.ditherbox.json) over HTTP.'}
          {:else}
            {inlineJson
              ? 'OFFLINE SELF-CONTAINED HTML: @anaspect/ditherbox-engine + inline JSON string in 1 portable file.'
              : 'OFFLINE HTML SHELL: bundled engine + fetch(./project.ditherbox.json) over HTTP.'}
          {/if}
        {:else if useCdn}
          {inlineJson
            ? 'STARTER ZIP (CDN): index.html (inline JSON + CDN engine) + project.ditherbox.json + README.txt.'
            : 'STARTER ZIP (CDN): index.html (CDN engine) + project.ditherbox.json + README.txt (serve via HTTP).'}
        {:else}
          {inlineJson
            ? 'STARTER ZIP (OFFLINE): index.html (inline JSON) + ditherbox-engine.min.js + project.ditherbox.json + README.txt.'
            : 'STARTER ZIP (OFFLINE): index.html + ditherbox-engine.min.js + project.ditherbox.json + README.txt (serve via HTTP).'}
        {/if}
      </div>

      <div class="web-links-box">
        <div class="web-links-head">
          <span>@ANASPECT/DITHERBOX-ENGINE DOCS &amp; DEMOS</span>
          <a
            href={ENGINE_README_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="ext-pill"
          >
            CORE README ↗
          </a>
        </div>
        <div class="web-demo-links">
          {#each DEMO_PAGES as demo (demo.href)}
            <a
              href={demo.href}
              target="_blank"
              rel="noopener noreferrer"
              class="web-demo-pill"
              title={demo.description}
            >
              {demo.label} ↗
            </a>
          {/each}
        </div>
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

    {#if exportSuccessMsg}
      <div class="export-success-card" role="status">
        <div class="success-title">✓ {exportSuccessMsg}</div>
        <p class="success-sub">Enjoying DITHERBOX? Help others discover it:</p>
        <div class="success-actions">
          <a
            href={GITHUB_STAR_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn is-cta"
          >
            ★ STAR ON GITHUB ↗
          </a>
          <button type="button" class="studio-btn" onclick={handlePostExportShare}>
            {shareState === 'copied' ? 'COPIED ✓' : shareState === 'shared' ? 'SHARED ✓' : 'SHARE LINK'}
          </button>
          <a
            href={getXShareIntentUrl('export_share')}
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn"
          >
            POST ON X ↗
          </a>
          <a
            href={GITHUB_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn"
          >
            FEEDBACK ↗
          </a>
          <button
            type="button"
            class="studio-btn"
            onclick={() => {
              dialogEl?.close();
              ui.openAboutModal?.('donate');
            }}
          >
            SUPPORT ♥
          </button>
        </div>
      </div>
    {/if}
  </div>

  <footer class="dlg-foot">
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>
      {exportSuccessMsg ? 'DONE' : 'CANCEL'}
    </button>
    <button type="button" class="studio-btn is-cta" disabled={exporting} onclick={runExport}>
      {ctaLabel}
    </button>
  </footer>
</dialog>

<style>
  .export-dialog {
    inline-size: min(92vw, 520px);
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
    padding: 8px 6px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;

    &:last-child {
      border-inline-end: 0;
    }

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
    max-block-size: 68dvh;
  }
  .form-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    font-size: 11px;
    font-weight: 600;
    flex-wrap: wrap;
  }
  .scale-pills {
    display: flex;
    gap: 5px;
    flex-wrap: wrap;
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
    padding: 7px 9px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
    font-size: 11px;
    font-weight: 700;
    line-height: 1.4;
  }
  .check-line {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 11px;
    cursor: pointer;
  }
  .web-links-box {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 9px 10px;
    border: var(--border);
    background: var(--bg-elevated);
  }
  .web-links-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
  }
  .ext-pill,
  .web-demo-pill {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    text-decoration: none;
    color: var(--ink);
    padding: 3px 6px;
    border: 1px solid var(--ink);
    background: var(--bg-paper);

    &:hover,
    &:focus-visible {
      background: var(--accent-pink);
      color: var(--accent-ink);
      outline: none;
    }
  }
  .ext-pill {
    background: var(--accent-pink);
    color: var(--accent-ink);
  }
  .web-demo-links {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 5px;
  }
  @media (max-width: 480px) {
    .web-demo-links {
      grid-template-columns: 1fr;
    }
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
  .export-success-card {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 10px 12px;
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
  }
  .success-title {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 700;
  }
  .success-sub {
    font-size: 11px;
    color: var(--ink-muted);
  }
  .success-actions {
    display: flex;
    align-items: center;
    gap: 6px;
    flex-wrap: wrap;
  }
  .success-actions :global(.studio-btn) {
    text-decoration: none;
    font-size: 10px;
    padding: 4px 8px;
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
