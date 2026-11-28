<script lang="ts">
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';

  interface Props {
    onRunShaderTest?: () => { ok: boolean; total: number; errors: string[] };
  }

  let { onRunShaderTest }: Props = $props();

  let shaderDiag = $state<string | null>(null);

  function triggerShaderTest(): void {
    if (!onRunShaderTest) return;
    const res = onRunShaderTest();
    shaderDiag = res.ok
      ? `SHADERS ${res.total}/${res.total} OK`
      : `SHADERS ERR (${res.errors.length}): ${res.errors[0] ?? 'failed'}`;
  }
</script>

<footer class="statusbar">
  <div class="stat-left">
    <span class="stat-pill">ZOOM {Math.round(ui.zoom * 100)}%</span>
    <span class="stat-pill">{project.data.width}×{project.data.height}px</span>
    {#if ui.pointerDocX !== null && ui.pointerDocY !== null}
      <span class="stat-pill">XY {ui.pointerDocX}, {ui.pointerDocY}</span>
    {/if}
    <button
      type="button"
      class="stat-btn"
      aria-pressed={ui.playing}
      onclick={() => (ui.playing = !ui.playing)}
      title="Play/Pause animated effects"
    >
      {ui.playing ? 'PAUSE' : 'PLAY'} {ui.timeSec.toFixed(1)}s
    </button>
    <span class="stat-pill">RENDER {ui.renderMs}ms{ui.fps > 0 ? ` · ${ui.fps} FPS` : ''}</span>
  </div>

  <div class="stat-right">
    {#if onRunShaderTest}
      <button type="button" class="stat-btn" onclick={triggerShaderTest}>
        {shaderDiag ?? 'TEST SHADERS'}
      </button>
    {/if}
    <span class="gpu-pill" title={ui.gpuName}>{ui.gpuName}</span>
  </div>
</footer>

<style>
  .statusbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 4px 10px;
    background: var(--bg-paper);
    border-block-start: var(--border);
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    z-index: 12;
  }

  .stat-left,
  .stat-right {
    display: flex;
    align-items: center;
    gap: 10px;
    min-inline-size: 0;
  }

  .stat-pill {
    white-space: nowrap;
    font-variant-numeric: tabular-nums;
  }

  .stat-btn {
    border: 1px solid var(--ink);
    background: var(--bg-elevated);
    padding: 1px 6px;
    font-size: 10px;
    font-weight: 700;
    cursor: pointer;
    white-space: nowrap;

    &:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .gpu-pill {
    color: var(--ink-muted);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
    max-inline-size: 300px;
  }
</style>
