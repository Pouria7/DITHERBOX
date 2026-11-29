<script module lang="ts">
  export type ContextMenuItem =
    | {
        kind?: 'action';
        label: string;
        shortcut?: string;
        danger?: boolean;
        disabled?: boolean;
        checked?: boolean;
        action: () => void;
      }
    | {
        kind: 'separator';
      };
</script>

<script lang="ts">
  interface Props {
    open: boolean;
    x: number;
    y: number;
    items: ContextMenuItem[];
    onClose: () => void;
  }

  let { open, x, y, items, onClose }: Props = $props();

  let menuEl: HTMLDivElement | undefined = $state();
  let posX = $state(0);
  let posY = $state(0);

  $effect(() => {
    if (!open) return;
    posX = x;
    posY = y;

    const rafId = requestAnimationFrame(() => {
      if (!menuEl) return;
      const rect = menuEl.getBoundingClientRect();
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      posX = Math.max(8, Math.min(x, vw - rect.width - 8));
      posY = Math.max(8, Math.min(y, vh - rect.height - 8));
      menuEl.focus({ preventScroll: true });
    });

    const onOutsidePointer = (e: PointerEvent) => {
      if (menuEl && !menuEl.contains(e.target as Node)) {
        onClose();
      }
    };
    const onScroll = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' || e.code === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (!menuEl) return;
      const btns = Array.from(
        menuEl.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]:not(:disabled)')
      );
      if (btns.length === 0) return;
      const activeIdx = btns.indexOf(document.activeElement as HTMLButtonElement);
      if (e.key === 'ArrowDown' || e.code === 'ArrowDown') {
        e.preventDefault();
        const next = btns[(activeIdx + 1) % btns.length];
        next?.focus();
      } else if (e.key === 'ArrowUp' || e.code === 'ArrowUp') {
        e.preventDefault();
        const prev = btns[(activeIdx - 1 + btns.length) % btns.length];
        prev?.focus();
      } else if (e.key === 'Home' || e.code === 'Home') {
        e.preventDefault();
        btns[0]?.focus();
      } else if (e.key === 'End' || e.code === 'End') {
        e.preventDefault();
        btns[btns.length - 1]?.focus();
      }
    };

    window.addEventListener('pointerdown', onOutsidePointer, true);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('keydown', onKey, true);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('pointerdown', onOutsidePointer, true);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('keydown', onKey, true);
    };
  });

  function triggerItem(item: Extract<ContextMenuItem, { kind?: 'action' }>): void {
    if (item.disabled) return;
    onClose();
    item.action();
  }
</script>

{#if open}
  <div
    bind:this={menuEl}
    class="ctx-menu"
    role="menu"
    tabindex="-1"
    style="left: {posX}px; top: {posY}px;"
    oncontextmenu={(e) => e.preventDefault()}
  >
    {#each items as item, i (i)}
      {#if item.kind === 'separator'}
        <div class="ctx-sep" role="separator"></div>
      {:else}
        <button
          type="button"
          role="menuitem"
          class="ctx-item"
          class:is-danger={Boolean(item.danger)}
          disabled={Boolean(item.disabled)}
          onclick={() => triggerItem(item)}
        >
          <span class="ctx-check" aria-hidden="true">
            {item.checked === true ? '✓' : ''}
          </span>
          <span class="ctx-label">{item.label}</span>
          {#if item.shortcut}
            <span class="ctx-shortcut">{item.shortcut}</span>
          {/if}
        </button>
      {/if}
    {/each}
  </div>
{/if}

<style>
  .ctx-menu {
    position: fixed;
    z-index: 100;
    min-inline-size: 204px;
    max-inline-size: 280px;
    background: var(--bg-paper);
    color: var(--ink);
    border: var(--border);
    box-shadow: var(--shadow-hard);
    padding: 4px;
    display: flex;
    flex-direction: column;
    gap: 2px;
    outline: none;
  }

  .ctx-sep {
    block-size: 1.5px;
    background: var(--ink);
    opacity: 0.28;
    margin: 3px 4px;
  }

  .ctx-item {
    display: flex;
    align-items: center;
    gap: 6px;
    width: 100%;
    border: 1px solid transparent;
    background: transparent;
    color: inherit;
    padding: 5px 8px;
    font-size: 11px;
    font-weight: 600;
    text-align: start;
    cursor: pointer;

    &:hover:not(:disabled),
    &:focus-visible:not(:disabled) {
      background: var(--accent-pink);
      color: var(--accent-ink);
      border-color: var(--ink);
      outline: none;
    }

    &.is-danger:hover:not(:disabled),
    &.is-danger:focus-visible:not(:disabled) {
      background: var(--accent-orange);
      color: var(--accent-ink);
    }

    &:disabled {
      opacity: 0.38;
      cursor: not-allowed;
    }
  }

  .ctx-check {
    inline-size: 12px;
    font-size: 11px;
    font-weight: 700;
    flex-shrink: 0;
  }

  .ctx-label {
    flex: 1 1 auto;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .ctx-shortcut {
    font-family: var(--font-mono);
    font-size: 9px;
    opacity: 0.72;
    flex-shrink: 0;
  }
</style>
