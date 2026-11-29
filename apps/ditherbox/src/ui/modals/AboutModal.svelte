<script lang="ts">
  import { onMount } from 'svelte';
  import { ui } from '../../stores/ui.svelte';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';

  let dialogEl: HTMLDialogElement | undefined = $state();

  export function open(): void {
    if (dialogEl?.open) {
      dialogEl.close();
    } else {
      dialogEl?.showModal();
    }
  }

  onMount(() => {
    ui.openAboutModal = open;
    if (!dialogEl) return;
    return attachDialogLightDismiss(dialogEl);
  });
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog about-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  aria-labelledby="about-title"
>
  <header class="dlg-head">
    <h2 id="about-title" class="dlg-title">ABOUT DITHERBOX</h2>
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
  </header>

  <div class="dlg-body panel-scroll">
    <div class="author-card">
      <img
        src="https://avatars.githubusercontent.com/u/2221032?v=4"
        alt="Pouria7 GitHub Avatar"
        width="76"
        height="76"
        class="author-avatar"
        referrerpolicy="no-referrer"
      />
      <div class="author-meta">
        <div class="author-title-row">
          <span class="author-handle">Pouria7</span>
          <span class="creator-badge">CREATOR</span>
        </div>
        <p class="author-sub">Creator &amp; maintainer of DITHERBOX</p>
        <div class="author-links">
          <a
            href="https://github.com/Pouria7"
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn is-cta"
          >
            GITHUB PROFILE ↗
          </a>
          <a
            href="https://github.com/Pouria7/DITHERBOX"
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn"
          >
            DITHERBOX REPO ↗
          </a>
        </div>
      </div>
    </div>

    <div class="about-copy">
      <p>
        <strong>DITHERBOX</strong> is a local-first WebGL2 dithering, risograph, halftone, CRT, and
        procedural shader studio featuring 90+ real-time GPU effects and print-shop compositing.
      </p>
      <p>
        Powered by the zero-dependency <code>@ditherbox/engine</code> package with Mask Groups,
        Chromium HTML-in-Canvas binding, lossless PNG/JPEG/WebP and GIF/WebM loop export, and a
        local WebSocket MCP bridge for AI agents.
      </p>
    </div>

    <div class="spec-bar">
      WEBGL2 · LOCAL-FIRST · ZERO-BACKEND · @DITHERBOX/ENGINE
    </div>
  </div>
</dialog>

<style>
  .about-dialog {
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

  .dlg-body {
    padding: 14px;
    display: flex;
    flex-direction: column;
    gap: 14px;
    max-block-size: 74dvh;
  }

  .author-card {
    display: flex;
    align-items: center;
    gap: 14px;
    padding: 12px;
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
  }

  .author-avatar {
    inline-size: 76px;
    block-size: 76px;
    flex-shrink: 0;
    object-fit: cover;
    border: 2px solid var(--ink);
    box-shadow: var(--shadow-sm);
    background: var(--bg-recessed);
  }

  .author-meta {
    display: flex;
    flex-direction: column;
    gap: 6px;
    min-inline-size: 0;
  }

  .author-title-row {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
  }

  .author-handle {
    font-family: var(--font-display);
    font-size: 20px;
    font-weight: 700;
    letter-spacing: 0.04em;
    line-height: 1;
  }

  .creator-badge {
    padding: 2px 6px;
    border: 1.5px solid var(--ink);
    background: var(--accent-pink);
    color: var(--accent-ink);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
  }

  .author-sub {
    font-size: 11px;
    color: var(--ink-muted);
  }

  .author-links {
    display: flex;
    align-items: center;
    gap: 8px;
    flex-wrap: wrap;
    margin-block-start: 2px;
  }

  .author-links :global(.studio-btn) {
    text-decoration: none;
    font-size: 10px;
    padding: 4px 9px;
  }

  .about-copy {
    display: flex;
    flex-direction: column;
    gap: 8px;
    font-size: 12px;
    line-height: 1.55;
  }

  .about-copy code {
    font-family: var(--font-mono);
    font-size: 11px;
    padding: 1px 4px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
  }

  .spec-bar {
    padding: 7px 10px;
    border: var(--border);
    background: var(--bg-recessed);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.06em;
    text-align: center;
  }
</style>
