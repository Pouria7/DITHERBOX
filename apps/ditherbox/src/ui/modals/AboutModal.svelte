<script lang="ts">
  import { onMount } from 'svelte';
  import { ui } from '../../stores/ui.svelte';
  import {
    DONATION_WALLETS,
    GITHUB_FEEDBACK_URL,
    GITHUB_STAR_URL,
    getXShareIntentUrl,
    isPlaceholderAddress,
    shareDitherbox,
  } from '../../utils/community';
  import {
    DEMO_PAGES,
    ENGINE_README_URL,
    GITHUB_PROFILE_URL,
  } from '../../utils/demos';
  import { attachDialogLightDismiss } from '../../utils/dialogPolyfill';
  import { trackEvent } from '../../utils/analytics';
  import {
    resolveAboutDeepLink,
    stripAboutDeepLinkFromUrl,
    type AboutModalTab,
  } from '../../utils/aboutDeepLink';

  let dialogEl: HTMLDialogElement | undefined = $state();
  let activeTab = $state<AboutModalTab>('overview');
  let copiedWalletId = $state<string | null>(null);
  let shareState = $state<'idle' | 'copied' | 'shared'>('idle');
  let feedbackTimer: ReturnType<typeof setTimeout> | null = null;

  export function open(tab: AboutModalTab = 'overview'): void {
    activeTab = tab;
    if (!dialogEl?.open) {
      dialogEl?.showModal();
    }
  }

  function handleDialogClose(): void {
    if (typeof window === 'undefined') return;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    const cleaned = stripAboutDeepLinkFromUrl(window.location.href);
    if (cleaned !== current) {
      window.history.replaceState(null, '', cleaned);
    }
  }

  function clearTimerLater(reset: () => void): void {
    if (feedbackTimer) clearTimeout(feedbackTimer);
    feedbackTimer = setTimeout(reset, 1600);
  }

  async function copyWalletAddress(id: string, address: string): Promise<void> {
    if (isPlaceholderAddress(address)) return;
    try {
      await navigator.clipboard.writeText(address);
      copiedWalletId = id;
      trackEvent('donate_copy', { currency: id });
      ui.announce(`Copied ${id.toUpperCase()} donation address`);
      clearTimerLater(() => {
        copiedWalletId = null;
      });
    } catch {
      ui.announce('Clipboard access unavailable — select and copy manually');
    }
  }

  async function handleShare(): Promise<void> {
    const res = await shareDitherbox('about_share');
    if (res === 'copied' || res === 'shared') {
      shareState = res;
      trackEvent('share_click', { medium: 'about_share', result: res });
      ui.announce(res === 'copied' ? 'Copied share link with UTM' : 'Shared DITHERBOX link');
      clearTimerLater(() => {
        shareState = 'idle';
      });
    }
  }

  onMount(() => {
    ui.openAboutModal = open;
    if (!dialogEl) return;
    const detach = attachDialogLightDismiss(dialogEl);
    if (typeof window !== 'undefined') {
      const initialTab = resolveAboutDeepLink(window.location.search, window.location.hash);
      if (initialTab) {
        open(initialTab);
      }
    }
    return () => {
      detach();
      if (feedbackTimer) clearTimeout(feedbackTimer);
    };
  });
</script>

<dialog
  bind:this={dialogEl}
  class="brutal-dialog about-dialog"
  {...({ closedby: 'any' } as Record<string, string>)}
  onclose={handleDialogClose}
  aria-labelledby="about-title"
>
  <header class="dlg-head">
    <h2 id="about-title" class="dlg-title">ABOUT DITHERBOX</h2>
          <button
        type="button"
        class="studio-btn"
        onclick={() => ui.openShortcutsModal?.()}
        title="Keyboard Shortcuts (?)" >Shortcuts ?</button>
    <button type="button" class="studio-btn" onclick={() => dialogEl?.close()}>CLOSE ×</button>
    
  </header>

  <div class="dlg-tabs" role="tablist">
    <button
      type="button"
      role="tab"
      class="dlg-tab"
      aria-selected={activeTab === 'overview'}
      onclick={() => (activeTab = 'overview')}
    >
      OVERVIEW &amp; DEMOS
    </button>
    <button
      type="button"
      role="tab"
      class="dlg-tab"
      aria-selected={activeTab === 'donate'}
      onclick={() => (activeTab = 'donate')}
    >
      SUPPORT / DONATE ♥
    </button>
  </div>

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
            href={GITHUB_STAR_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn is-cta"
          >
            ★ STAR ON GITHUB ↗
          </a>
          <a
            href={GITHUB_FEEDBACK_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn"
          >
            FEEDBACK ↗
          </a>
          <button type="button" class="studio-btn" onclick={handleShare}>
            {shareState === 'copied' ? 'LINK COPIED ✓' : shareState === 'shared' ? 'SHARED ✓' : 'SHARE'}
          </button>
          <button
            type="button"
            class="studio-btn"
            onclick={() => {
              dialogEl?.close();
              ui.openMcpModal?.();
            }}
          >
            🤖 AI / MCP
          </button>
          <a
            href={GITHUB_PROFILE_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="studio-btn"
          >
            GITHUB ↗
          </a>
        </div>
      </div>
    </div>

    {#if activeTab === 'overview'}
      <div class="about-copy">
        <p>
          <strong>DITHERBOX</strong> is a local-first WebGL2 dithering, risograph, halftone, CRT, and
          procedural shader studio featuring 90+ real-time GPU effects and print-shop compositing.
        </p>
        <p>
          Powered by the zero-dependency <code>@anaspect/ditherbox-engine</code> package with Mask Groups,
          Chromium HTML-in-Canvas binding, standalone HTML/ZIP web export, GIF/WebM loops, and a
          local WebSocket MCP bridge for AI agents.
        </p>
      </div>

      <section class="demos-section" aria-label="Web Engine Demos">
        <div class="demos-head">
          <h3 class="section-title">WEB ENGINE DEMOS</h3>
          <a
            href={ENGINE_README_URL}
            target="_blank"
            rel="noopener noreferrer"
            class="readme-link"
          >
            @ANASPECT/DITHERBOX-ENGINE README ↗
          </a>
        </div>
        <div class="demos-grid">
          {#each DEMO_PAGES as demo (demo.href)}
            <a
              href={demo.href}
              target="_blank"
              rel="noopener noreferrer"
              class="demo-card"
            >
              <span class="demo-card-title">{demo.label} ↗</span>
              <span class="demo-card-desc">{demo.description}</span>
            </a>
          {/each}
        </div>
      </section>

      <div class="spec-bar">
        WEBGL2 · LOCAL-FIRST · ZERO-BACKEND · @ANASPECT/DITHERBOX-ENGINE
      </div>
    {:else}
      <div class="donate-intro">
        <strong>DITHERBOX is free, open-source, and 100% client-side.</strong>
        If it saved you time or powered a cool poster, you can fuel future shader &amp; engine work
        below — or support for free by starring on GitHub and sharing!
      </div>

      <div class="wallet-list">
        {#each DONATION_WALLETS as wallet (wallet.id)}
          {@const isPlaceholder = isPlaceholderAddress(wallet.address)}
          <div class="wallet-card">
            <div class="wallet-head">
              <div class="wallet-id-group">
                <span class="coin-pill">{wallet.symbol}</span>
                <span class="wallet-name">{wallet.name}</span>
              </div>
              <span class="wallet-net">{wallet.network}</span>
            </div>
            <div class="wallet-addr-row">
              {#if isPlaceholder}
                <span class="placeholder-badge">SET IN community.ts</span>
              {:else}
                <code class="wallet-addr">{wallet.address}</code>
              {/if}
              <button
                type="button"
                class="studio-btn is-cta"
                disabled={isPlaceholder}
                onclick={() => copyWalletAddress(wallet.id, wallet.address)}
              >
                {copiedWalletId === wallet.id ? 'COPIED ✓' : 'COPY'}
              </button>
            </div>
          </div>
        {/each}
      </div>

      <div class="free-support-row">
        <a
          href={GITHUB_STAR_URL}
          target="_blank"
          rel="noopener noreferrer"
          class="studio-btn is-cta"
        >
          ★ STAR REPO ↗
        </a>
        <a
          href={getXShareIntentUrl('x_share')}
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
          REPORT BUG / IDEA ↗
        </a>
      </div>
    {/if}
  </div>
</dialog>

<style>
  .about-dialog {
    inline-size: min(94vw, 570px);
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
    gap: 6px;
    flex-wrap: wrap;
    margin-block-start: 2px;
  }

  .author-links :global(.studio-btn),
  .free-support-row :global(.studio-btn) {
    text-decoration: none;
    font-size: 10px;
    padding: 4px 8px;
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

  .demos-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .demos-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    flex-wrap: wrap;
  }

  .section-title {
    font-family: var(--font-display);
    font-size: 13px;
    letter-spacing: 0.06em;
  }

  .readme-link {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    color: var(--ink);
    text-decoration: none;
    padding: 2px 6px;
    border: 1px solid var(--ink);
    background: var(--bg-elevated);

    &:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .demos-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 7px;
  }

  @media (max-width: 520px) {
    .demos-grid {
      grid-template-columns: 1fr;
    }
  }

  .demo-card {
    display: flex;
    flex-direction: column;
    gap: 3px;
    padding: 8px 10px;
    border: var(--border);
    background: var(--bg-elevated);
    text-decoration: none;
    color: var(--ink);
    box-shadow: var(--shadow-sm);

    &:hover,
    &:focus-visible {
      background: var(--accent-pink);
      color: var(--accent-ink);
      outline: none;
    }
  }

  .demo-card-title {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }

  .demo-card-desc {
    font-size: 10px;
    opacity: 0.82;
    line-height: 1.35;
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

  .donate-intro {
    padding: 9px 11px;
    border: var(--border);
    background: var(--bg-recessed);
    font-size: 11px;
    line-height: 1.5;
  }

  .wallet-list {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .wallet-card {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 10px 12px;
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
  }

  .wallet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .wallet-id-group {
    display: flex;
    align-items: center;
    gap: 7px;
  }

  .coin-pill {
    padding: 1px 6px;
    border: 1.5px solid var(--ink);
    background: var(--accent-pink);
    color: var(--accent-ink);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
  }

  .wallet-name {
    font-family: var(--font-display);
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }

  .wallet-net {
    font-family: var(--font-mono);
    font-size: 10px;
    color: var(--ink-muted);
  }

  .wallet-addr-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 6px 8px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
  }

  .wallet-addr {
    font-family: var(--font-mono);
    font-size: 11px;
    word-break: break-all;
    user-select: all;
  }

  .placeholder-badge {
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    color: var(--ink-muted);
    letter-spacing: 0.04em;
  }

  .free-support-row {
    display: flex;
    align-items: center;
    gap: 7px;
    flex-wrap: wrap;
  }
</style>
