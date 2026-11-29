<script lang="ts">
  import { ui } from '../stores/ui.svelte';

  function blockEvent(e: Event): void {
    e.preventDefault();
    e.stopPropagation();
  }
</script>

{#if ui.mcpBusy && ui.mcpStatus === 'active'}
  <!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
  <!-- svelte-ignore a11y_click_events_have_key_events -->
  <div
    class="mcp-block-overlay"
    role="presentation"
    onpointerdown={blockEvent}
    onpointermove={blockEvent}
    onpointerup={blockEvent}
    onclick={blockEvent}
    ondblclick={blockEvent}
    onwheel={blockEvent}
    oncontextmenu={blockEvent}
    ondragover={blockEvent}
    ondrop={blockEvent}
  >
    <div class="mcp-pill" role="status" aria-live="polite">
      <span class="mcp-dot" aria-hidden="true"></span>
      <span>🤖 MCP WORKING{ui.mcpOperation ? ` · ${ui.mcpOperation}` : ''}</span>
    </div>
  </div>
{/if}

<style>
  .mcp-block-overlay {
    position: fixed;
    inset: 0;
    z-index: 9999;
    background: transparent;
    cursor: wait;
    pointer-events: all;
    user-select: none;
  }

  .mcp-pill {
    position: fixed;
    inset-block-end: 36px;
    inset-inline-start: 50%;
    transform: translateX(-50%);
    pointer-events: none;
    display: inline-flex;
    align-items: center;
    gap: 7px;
    padding: 4px 10px;
    background: var(--bg-paper);
    color: var(--ink);
    border: 1.5px solid var(--ink);
    box-shadow: var(--shadow-sm);
    font-family: var(--font-mono);
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    white-space: nowrap;
  }

  .mcp-dot {
    inline-size: 7px;
    block-size: 7px;
    background: var(--accent-pink);
    border: 1px solid var(--ink);
    animation: mcp-pulse 800ms steps(2, end) infinite;
  }

  @keyframes mcp-pulse {
    0%, 100% {
      opacity: 1;
    }
    50% {
      opacity: 0.25;
    }
  }
</style>
