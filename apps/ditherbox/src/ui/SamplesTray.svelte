<script lang="ts">
  import { onMount } from 'svelte';
  import type { DitherEngine } from '@anaspect/ditherbox-engine';
  import { BUILTIN_SAMPLES, type SampleDefinition } from '../samples';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';

  interface Props {
    engine: DitherEngine | null;
  }

  let { engine }: Props = $props();

  let trayEl: HTMLElement | undefined = $state();
  let thumbnails = $state<Record<string, string>>({});
  let generating = false;
  let traySkipped = $state(false);

  async function generateThumbnails(eng: DitherEngine): Promise<void> {
    if (generating) return;
    generating = true;
    try {
      for (const sample of BUILTIN_SAMPLES) {
        if (thumbnails[sample.id] || traySkipped) continue;
        const proj = sample.create();
        const aspect = proj.width / Math.max(proj.height, 1);
        const h = 148;
        const w = Math.max(80, Math.round(h * aspect));
        const surface = eng.renderToSurface({
          projectOverride: proj,
          time: 0.35,
          size: { width: w, height: h },
          transparentBackground: false,
        });
        thumbnails = { ...thumbnails, [sample.id]: (surface as HTMLCanvasElement).toDataURL('image/png') };
        await new Promise((r) => setTimeout(r, 12));
      }
    } finally {
      generating = false;
    }
  }

  onMount(() => {
    if (!trayEl) return;
    const onAutoState = (e: Event) => {
      const ev = e as Event & { skipped?: boolean };
      traySkipped = Boolean(ev.skipped);
      if (!traySkipped && engine && Object.keys(thumbnails).length < BUILTIN_SAMPLES.length) {
        void generateThumbnails(engine);
      }
    };
    trayEl.addEventListener('contentvisibilityautostatechange', onAutoState);
    return () => {
      trayEl?.removeEventListener('contentvisibilityautostatechange', onAutoState);
    };
  });

  $effect(() => {
    if (engine && ui.samplesOpen && !traySkipped) {
      // Wait briefly for bundled fonts so thumbnails capture exact typography
      document.fonts?.ready.then(() => {
        if (engine) void generateThumbnails(engine);
      });
    }
  });

  function loadSample(sample: SampleDefinition): void {
    const next = sample.create();
    project.loadProject(next, true);
    ui.fitToStage(next.width, next.height);
    ui.inspectorTab = 'layer';
    ui.announce(`Loaded sample ${sample.name}`);
  }
</script>

{#if ui.samplesOpen}
  <section
    bind:this={trayEl}
    class="samples-tray"
    aria-label="Sample Projects Gallery"
  >
    <div class="tray-head">
      <span class="section-label">BUILT-IN SAMPLES ({BUILTIN_SAMPLES.length})</span>
      <div class="tray-head-actions">
        <button
          type="button"
          class="tray-close"
          onclick={() => ui.openGalleryModal?.()}
        >
          OPEN GALLERY
        </button>
        <button
          type="button"
          class="tray-close"
          onclick={() => (ui.samplesOpen = false)}
          aria-label="Hide Samples Gallery"
        >
          HIDE ×
        </button>
      </div>
    </div>

    <div class="tray-scroll">
      {#each BUILTIN_SAMPLES as sample (sample.id)}
        {@const isCurrent = project.data.name === sample.name}
        <button
          type="button"
          class="sample-card"
          class:is-current={isCurrent}
          onclick={() => loadSample(sample)}
        >
          <div class="thumb-box">
            {#if thumbnails[sample.id]}
              <img src={thumbnails[sample.id]} alt="{sample.name} preview" />
            {:else}
              <span class="thumb-loading">RENDERING...</span>
            {/if}
          </div>
          <div class="sample-meta">
            <span class="sample-title">{sample.name}</span>
            <span class="sample-sub">{sample.subtitle}</span>
          </div>
        </button>
      {/each}
    </div>
  </section>
{/if}

<style>
  .samples-tray {
    border-block-start: var(--border);
    background: var(--bg-paper);
    display: flex;
    flex-direction: column;
    content-visibility: auto;
    contain-intrinsic-size: auto none auto 138px;
    flex-shrink: 0;
  }

  .tray-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 10px;
    border-block-end: 1px solid var(--ink);
    background: var(--bg-recessed);
  }

  .tray-head-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .tray-close {
    border: 1px solid var(--ink);
    background: var(--bg-elevated);
    font-size: 9px;
    font-weight: 700;
    padding: 1px 6px;
    cursor: pointer;

    &:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .tray-scroll {
    display: flex;
    gap: 8px;
    padding: 8px 10px;
    overflow-x: auto;
    overscroll-behavior: contain;
    scrollbar-width: thin;
    scrollbar-color: var(--scrollbar-thumb) var(--scrollbar-track);
  }

  .sample-card {
    flex: 0 0 auto;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 5px;
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
    cursor: pointer;
    text-align: start;
    min-inline-size: 196px;

    &:hover,
    &.is-current {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .thumb-box {
    inline-size: 58px;
    block-size: 72px;
    border: 1px solid var(--ink);
    background: #1A1A1A;
    display: grid;
    place-items: center;
    overflow: hidden;
    flex-shrink: 0;
  }

  .thumb-box img {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .thumb-loading {
    font-size: 7px;
    color: #ECE6D8;
  }

  .sample-meta {
    display: flex;
    flex-direction: column;
    gap: 3px;
  }

  .sample-title {
    font-family: var(--font-display);
    font-size: 13px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .sample-sub {
    font-size: 9px;
    opacity: 0.85;
  }
</style>
