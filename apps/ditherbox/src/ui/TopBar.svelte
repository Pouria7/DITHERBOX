<script lang="ts">
  import { onMount } from 'svelte';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';
  import { attachToolbarFocusFallback } from '../utils/focusgroup';
  import { attachImeSafeEnter } from '../utils/ime';
  import DitherLogo from './DitherLogo.svelte';

  interface Props {
    onSaveJson?: () => void;
    onLoadJsonFile?: (file: File) => void;
    onOpenSamples?: () => void;
  }

  let { onSaveJson, onLoadJsonFile, onOpenSamples }: Props = $props();

  let toolbarEl: HTMLDivElement | undefined = $state();
  let jsonInputEl: HTMLInputElement | undefined = $state();
  let demosWrapEl: HTMLDivElement | undefined = $state();
  let demosMenuOpen = $state(false);
  let editingTitle = $state(false);
  let draftTitle = $state('');

  const DEMO_PAGES = [
    { href: '/demos/1bit-dossier.html', label: '01 · 1-BIT PARALLAX' },
    { href: '/demos/detroit-synth.html', label: '02 · 313 MP3 SLEEVE' },
    { href: '/demos/crt-archive.html', label: '03 · CRT MOUSE LOOK' },
    { href: '/demos/html-canvas-lab.html', label: '04 · HTML-IN-CANVAS (BETA)' },
  ];

  const SIZE_PRESETS = [
    { label: '1080×1080', value: '1080x1080' },
    { label: '1080×1350', value: '1080x1350' },
    { label: '1920×1080', value: '1920x1080' },
    { label: '2048×2048', value: '2048x2048' },
    { label: 'Custom...', value: 'custom' },
  ];

  let currentPresetVal = $derived.by(() => {
    const key = `${project.data.width}x${project.data.height}`;
    return SIZE_PRESETS.some((p) => p.value === key) ? key : 'custom';
  });

  onMount(() => {
    const detachToolbar = toolbarEl ? attachToolbarFocusFallback(toolbarEl) : () => {};
    const onPointerDown = (e: PointerEvent) => {
      if (demosMenuOpen && demosWrapEl && !demosWrapEl.contains(e.target as Node)) {
        demosMenuOpen = false;
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && demosMenuOpen) {
        demosMenuOpen = false;
      }
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      detachToolbar();
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  });

  function startTitleEdit(): void {
    draftTitle = project.data.name;
    editingTitle = true;
  }

  function commitTitle(): void {
    editingTitle = false;
    const t = draftTitle.trim();
    if (t && t !== project.data.name) {
      project.commit(() => {
        project.data.name = t;
      });
    }
  }

  function titleImeAction(node: HTMLInputElement) {
    node.focus();
    node.select();
    const detach = attachImeSafeEnter(node, commitTitle, () => (editingTitle = false));
    return { destroy: detach };
  }

  function handleSizeChange(e: Event): void {
    const val = (e.currentTarget as HTMLSelectElement).value;
    if (val === 'custom') {
      ui.openCustomSizeModal?.();
      return;
    }
    const [wStr, hStr] = val.split('x');
    const w = parseInt(wStr ?? '1080', 10);
    const h = parseInt(hStr ?? '1350', 10);
    if (w > 0 && h > 0) {
      project.setCanvasSize(w, h);
      ui.fitToStage(w, h);
    }
  }

  function handleJsonSelected(e: Event): void {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (file) onLoadJsonFile?.(file);
    (e.currentTarget as HTMLInputElement).value = '';
  }
</script>

<header class="topbar">
  <div class="brand-cluster">
    <DitherLogo />
    <h1 class="visually-hidden">DITHERBOX Studio</h1>
    {#if editingTitle}
      <input
        use:titleImeAction
        type="text"
        class="studio-input title-edit"
        bind:value={draftTitle}
        onblur={commitTitle}
        aria-label="Project title"
      />
    {:else}
      <button
        type="button"
        class="title-btn"
        onclick={startTitleEdit}
        title="Click to rename project"
      >
        {project.data.name}
      </button>
    {/if}
  </div>

  <!-- svelte-ignore a11y_unknown_aria_attribute -->
  <div
    bind:this={toolbarEl}
    class="topbar-toolbar"
    role="toolbar"
    {...({ focusgroup: 'toolbar wrap' } as Record<string, string>)}
    aria-label="Studio Actions"
  >
    <div class="tool-group" role="group" aria-label="History">
      <button
        type="button"
        class="studio-btn"
        aria-disabled={!project.canUndo}
        onclick={() => project.canUndo && project.undo()}
        title="Undo (Ctrl+Z)"
      >
        UNDO
      </button>
      <button
        type="button"
        class="studio-btn"
        aria-disabled={!project.canRedo}
        onclick={() => project.canRedo && project.redo()}
        title="Redo (Ctrl+Y)"
      >
        REDO
      </button>
    </div>

    <span class="bar-sep" role="separator" aria-orientation="vertical"></span>

    <div class="tool-group" role="group" aria-label="Canvas Size">
      <label for="canvas-size-select" class="visually-hidden">Canvas Size</label>
      <select
        id="canvas-size-select"
        class="studio-select size-select"
        value={currentPresetVal}
        onchange={handleSizeChange}
        aria-label="Canvas Size Preset"
      >
        {#each SIZE_PRESETS as p (p.value)}
          <option value={p.value}>{p.label}</option>
        {/each}
      </select>
      <button
        type="button"
        class="studio-btn"
        onclick={() => ui.openCustomSizeModal?.()}
        title="Custom Canvas Dimensions ({project.data.width}×{project.data.height})"
      >
        SIZE
      </button>
    </div>

    <span class="bar-sep" role="separator" aria-orientation="vertical"></span>

    <div class="tool-group" role="group" aria-label="Generative & Gallery">
      <button
        type="button"
        class="studio-btn"
        aria-pressed={ui.samplesOpen}
        onclick={() => {
          ui.samplesOpen = !ui.samplesOpen;
          onOpenSamples?.();
        }}
      >
        SAMPLES
      </button>
      <button
        type="button"
        class="studio-btn"
        onclick={() => ui.openGalleryModal?.()}
        title="Open Samples & User Gallery"
      >
        GALLERY
      </button>
      <div bind:this={demosWrapEl} class="demos-wrap">
        <button
          type="button"
          class="studio-btn"
          aria-expanded={demosMenuOpen}
          aria-haspopup="menu"
          onclick={() => (demosMenuOpen = !demosMenuOpen)}
          title="Open Standalone Web Engine Demos"
        >
          DEMOS ▾
        </button>
        {#if demosMenuOpen}
          <div class="demos-menu" role="menu" aria-label="Engine Web Demos">
            {#each DEMO_PAGES as demo (demo.href)}
              <a
                href={demo.href}
                target="_blank"
                rel="noopener"
                role="menuitem"
                class="demo-link"
                onclick={() => {
                  setTimeout(() => {
                    demosMenuOpen = false;
                  }, 0);
                }}
              >
                {demo.label}
              </a>
            {/each}
          </div>
        {/if}
      </div>
      <button
        type="button"
        class="studio-btn"
        onclick={() => {
          project.surpriseMe();
          ui.announce('Applied random generative effect stack');
        }}
        title="Randomize effects within sane bounds"
      >
        SURPRISE ME
      </button>
    </div>

    <span class="bar-sep" role="separator" aria-orientation="vertical"></span>

    <div class="tool-group" role="group" aria-label="Project & Export">
      <button
        type="button"
        class="studio-btn"
        onclick={() => ui.openNewProjectModal?.()}
        title="New Blank File"
      >
        NEW
      </button>
      <button type="button" class="studio-btn" onclick={() => onSaveJson?.()} title="Save JSON Project">
        SAVE
      </button>
      <button type="button" class="studio-btn" onclick={() => jsonInputEl?.click()} title="Open JSON Project">
        LOAD
      </button>
      <button
        type="button"
        class="studio-btn"
        onclick={() => ui.toggleTheme()}
        title="Toggle Warm Paper / Dark Ink UI"
      >
        {ui.resolvedScheme === 'dark' ? 'PAPER' : 'INK'}
      </button>
      <button
        type="button"
        class="studio-btn"
        onclick={() => ui.openShortcutsModal?.()}
        title="Keyboard Shortcuts (?)"
      >
        ?
      </button>
      <button
        type="button"
        class="studio-btn"
        onclick={() => ui.openAboutModal?.()}
        title="About DITHERBOX & GitHub"
      >
        ABOUT
      </button>
      <button
        type="button"
        class="studio-btn is-cta"
        onclick={() => ui.openExportModal?.()}
        title="Export PNG / JPG / WebP / GIF / WebM (Ctrl+E)"
      >
        EXPORT
      </button>
    </div>
  </div>

  <input
    bind:this={jsonInputEl}
    type="file"
    accept=".json,application/json"
    class="visually-hidden"
    onchange={handleJsonSelected}
  />
</header>

<style>
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 4px 8px;
    background: var(--bg-paper);
    border-block-end: var(--border);
    flex-wrap: wrap;
    z-index: 12;
  }

  .brand-cluster {
    display: flex;
    align-items: center;
    gap: 6px;
    min-inline-size: 0;
  }

  .title-btn {
    border: 1.5px solid transparent;
    background: transparent;
    font-family: var(--font-display);
    font-size: 14px;
    font-weight: 700;
    letter-spacing: 0.04em;
    text-transform: uppercase;
    padding: 2px 5px;
    cursor: text;
    max-inline-size: 165px;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;

    &:hover {
      border-color: var(--ink);
      background: var(--bg-elevated);
    }
  }

  .title-edit {
    inline-size: 165px;
    font-family: var(--font-display);
    font-size: 14px;
    font-weight: 700;
  }

  .topbar-toolbar {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 5px;
  }

  .topbar-toolbar :global(.studio-btn) {
    min-block-size: 25px;
    min-inline-size: 25px;
    padding: 2px 7px;
    font-size: 10px;
  }

  .tool-group {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .bar-sep {
    inline-size: 1.5px;
    block-size: 20px;
    background: var(--ink);
    opacity: 0.4;
  }

  .size-select {
    font-size: 10px;
    min-block-size: 25px;
    padding: 2px 5px;
  }

  .demos-wrap {
    position: relative;
  }

  .demos-menu {
    position: absolute;
    inset-block-start: calc(100% + 4px);
    inset-inline-start: 0;
    z-index: 60;
    min-inline-size: 190px;
    background: var(--bg-paper);
    border: var(--border);
    box-shadow: var(--shadow-hard);
    padding: 4px;
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .demo-link {
    display: block;
    padding: 5px 8px;
    font-size: 10px;
    font-weight: 700;
    text-decoration: none;
    color: var(--ink);
    border: 1px solid transparent;
    white-space: nowrap;

    &:hover,
    &:focus-visible {
      background: var(--accent-pink);
      color: var(--accent-ink);
      border-color: var(--ink);
      outline: none;
    }
  }
</style>
