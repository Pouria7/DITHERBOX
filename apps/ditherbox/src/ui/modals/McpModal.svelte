<script lang="ts">
  import { onMount } from 'svelte';
  import { ui } from '../../stores/ui.svelte';
  import { MCP_README_URL } from '../../utils/demos';
  import { trackEvent } from '../../utils/analytics';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';

  let dialogEl: HTMLDialogElement | undefined = $state();
  let copiedKey = $state<'json' | 'cmd' | null>(null);
  let copyTimer: ReturnType<typeof setTimeout> | null = null;

  let activeWsPort = $derived.by(() => {
    if (typeof window === 'undefined') return 41937;
    const raw = new URLSearchParams(window.location.search).get('mcpPort');
    const parsed = raw ? Number.parseInt(raw, 10) : 41937;
    return Number.isFinite(parsed) && parsed > 0 && parsed <= 65535 ? parsed : 41937;
  });

  let mcpConfigJson = $derived.by(() => {
    const serverConfig: Record<string, unknown> = {
      command: 'npx',
      args: ['-y', '@anaspect/ditherbox-mcp'],
    };
    if (activeWsPort !== 41937) {
      serverConfig.env = { DITHERBOX_WS_PORT: String(activeWsPort) };
    }
    return JSON.stringify(
      {
        mcpServers: {
          ditherbox: serverConfig,
        },
      },
      null,
      2
    );
  });

  const NPX_COMMAND = 'npx -y @anaspect/ditherbox-mcp';

  const CAPABILITIES = [
    {
      title: '90+ GPU SHADERS & LAYERS',
      desc: 'Create layers, Mask Groups, LFO animations & global passes.',
    },
    {
      title: 'CLEAN RENDER OUTPUT',
      desc: 'render_image exports crisp PNG/JPEG/WebP artwork.',
    },
    {
      title: 'LIVE STAGE SCREENSHOT',
      desc: 'capture_screenshot shows zoom, pan & selection bounds.',
    },
    {
      title: 'MULTI-FRAME FILMSTRIP',
      desc: 'capture_filmstrip stitches 5–10 frames into 1 sheet.',
    },
  ];

  export function open(): void {
    if (dialogEl?.open) {
      dialogEl.close();
    } else {
      dialogEl?.showModal();
    }
  }

  async function copyText(text: string, kind: 'json' | 'cmd'): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      copiedKey = kind;
      trackEvent('mcp_copy_config', { kind });
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copiedKey = null;
      }, 1600);
      ui.announce(kind === 'json' ? 'Copied MCP JSON config' : 'Copied npx command');
    } catch {
      ui.announce('Clipboard access unavailable — copy manually');
    }
  }

  onMount(() => {
    ui.openMcpModal = open;
    if (!dialogEl) return;
    const detach = attachDialogLightDismiss(dialogEl);
    return () => {
      detach();
      if (copyTimer) clearTimeout(copyTimer);
    };
  });
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog mcp-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  aria-labelledby="mcp-modal-title"
>
  <header class="dlg-head">
    <h2 id="mcp-modal-title" class="dlg-title">🤖 AI AGENTS · LOCAL MCP</h2>
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
  </header>

  <div class="dlg-body panel-scroll">
    <div
      class="status-card"
      class:is-active={ui.mcpStatus === 'active'}
      class:is-standby={ui.mcpStatus === 'standby'}
    >
      <div class="status-main">
        <span class="status-badge">
          {#if ui.mcpStatus === 'active'}
            {ui.mcpBusy ? '⚡ WORKING' : '● ACTIVE TAB'}
          {:else if ui.mcpStatus === 'standby'}
            ◐ STANDBY TAB
          {:else}
            ○ NOT CONNECTED
          {/if}
        </span>
        <span class="status-endpoint">
          ws://127.0.0.1:{activeWsPort}
          {#if ui.mcpTabCount > 1}
            · {ui.mcpTabCount} tabs connected
          {/if}
        </span>
      </div>
      {#if ui.mcpStatus === 'standby'}
        <button
          type="button"
          class="studio-btn is-cta"
          onclick={() => ui.claimMcpControl?.()}
        >
          SWITCH CONTROL TO THIS TAB
        </button>
      {/if}
    </div>

    <p class="mcp-intro">
      Let <strong>Claude Desktop</strong>, <strong>Cursor</strong>, <strong>Antigravity</strong>, or
      any MCP client build posters, tweak shaders, and inspect renders directly in this browser tab
      over local WebSocket — 100% local, zero cloud upload.
    </p>

    <div class="snippet-block">
      <div class="snippet-head">
        <span>MCP CLIENT CONFIG (JSON)</span>
        <button
          type="button"
          class="studio-btn is-cta"
          onclick={() => copyText(mcpConfigJson, 'json')}
        >
          {copiedKey === 'json' ? 'COPIED ✓' : 'COPY JSON'}
        </button>
      </div>
      <pre class="code-box"><code>{mcpConfigJson}</code></pre>
    </div>

    <div class="cmd-row">
      <code class="cmd-code">{NPX_COMMAND}</code>
      <button
        type="button"
        class="studio-btn"
        onclick={() => copyText(NPX_COMMAND, 'cmd')}
      >
        {copiedKey === 'cmd' ? 'COPIED ✓' : 'COPY CMD'}
      </button>
    </div>

    <div class="cap-grid">
      {#each CAPABILITIES as cap (cap.title)}
        <div class="cap-card">
          <div class="cap-title">{cap.title}</div>
          <div class="cap-desc">{cap.desc}</div>
        </div>
      {/each}
    </div>
  </div>

  <footer class="dlg-foot">
    <a
      href={MCP_README_URL}
      target="_blank"
      rel="noopener noreferrer"
      class="studio-btn"
    >
      MCP README &amp; FULL TOOL LIST ↗
    </a>
    <button type="button" class="studio-btn is-cta" onclick={() => dialogEl?.close()}>DONE</button>
  </footer>
</dialog>

<style>
  .mcp-dialog {
    inline-size: min(94vw, 560px);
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
    max-block-size: 72dvh;
  }

  .status-card {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    flex-wrap: wrap;
    padding: 10px 12px;
    border: var(--border);
    background: var(--bg-recessed);

    &.is-active {
      background: var(--bg-elevated);
      box-shadow: var(--shadow-sm);
    }
  }

  .status-main {
    display: flex;
    align-items: center;
    gap: 10px;
    flex-wrap: wrap;
  }

  .status-badge {
    padding: 2px 7px;
    border: 1.5px solid var(--ink);
    background: var(--bg-paper);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.05em;
  }

  .status-card.is-active .status-badge {
    background: var(--accent-pink);
    color: var(--accent-ink);
  }

  .status-card.is-standby .status-badge {
    background: var(--accent-orange);
    color: var(--accent-ink);
  }

  .status-endpoint {
    font-family: var(--font-mono);
    font-size: 11px;
    color: var(--ink-muted);
  }

  .mcp-intro {
    font-size: 12px;
    line-height: 1.55;
  }

  .snippet-block {
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
  }

  .snippet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 6px 10px;
    border-block-end: var(--border);
    background: var(--bg-recessed);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.05em;
  }

  .snippet-head :global(.studio-btn) {
    padding: 2px 8px;
    font-size: 10px;
  }

  .code-box {
    margin: 0;
    padding: 10px 12px;
    overflow-x: auto;
    font-family: var(--font-mono);
    font-size: 11px;
    line-height: 1.45;
  }

  .cmd-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 7px 10px;
    border: var(--border);
    background: var(--bg-recessed);
  }

  .cmd-code {
    font-family: var(--font-mono);
    font-size: 11px;
    font-weight: 700;
    overflow-x: auto;
  }

  .cap-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
  }

  @media (max-width: 500px) {
    .cap-grid {
      grid-template-columns: 1fr;
    }
  }

  .cap-card {
    padding: 8px 10px;
    border: var(--border);
    background: var(--bg-elevated);
  }

  .cap-title {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
    margin-block-end: 3px;
  }

  .cap-desc {
    font-size: 10px;
    color: var(--ink-muted);
    line-height: 1.35;
  }

  .dlg-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
    padding: 10px 14px;
    border-block-start: var(--border);
    background: var(--bg-elevated);
  }

  .dlg-foot :global(.studio-btn) {
    text-decoration: none;
  }
</style>
