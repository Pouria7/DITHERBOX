<script lang="ts">
  import { onMount } from 'svelte';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';

  let topCanvas: HTMLCanvasElement | undefined = $state();
  let leftCanvas: HTMLCanvasElement | undefined = $state();

  function pickStep(zoom: number): number {
    const minPxBetweenMajor = 64;
    const raw = minPxBetweenMajor / Math.max(zoom, 0.05);
    const steps = [10, 25, 50, 100, 200, 250, 500, 1000];
    return steps.find((s) => s >= raw) ?? 1000;
  }

  function drawRulers(): void {
    const zoom = ui.zoom;
    const step = pickStep(zoom);
    const minor = step / 5;

    if (topCanvas) {
      const w = Math.max(1, Math.round(ui.stageWidth));
      if (topCanvas.width !== w) topCanvas.width = w;
      topCanvas.height = 20;
      const ctx = topCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#141413';
        ctx.fillRect(0, 0, w, 20);
        ctx.strokeStyle = '#555147';
        ctx.fillStyle = '#B8B09E';
        ctx.font = '9px "JetBrains Mono", monospace';
        ctx.textBaseline = 'top';

        const docOriginX = w * 0.5 + ui.panX - (project.data.width * zoom) * 0.5;
        const startDoc = Math.floor(-docOriginX / (zoom * minor)) * minor;
        const endDoc = Math.ceil((w - docOriginX) / (zoom * minor)) * minor;

        for (let d = startDoc; d <= endDoc; d += minor) {
          const sx = Math.round(docOriginX + d * zoom) + 0.5;
          const isMajor = Math.abs(d % step) < 0.01;
          ctx.beginPath();
          ctx.moveTo(sx, isMajor ? 2 : 13);
          ctx.lineTo(sx, 20);
          ctx.stroke();
          if (isMajor) {
            ctx.fillText(String(Math.round(d)), sx + 3, 2);
          }
        }

        if (ui.pointerDocX !== null) {
          const px = Math.round(docOriginX + ui.pointerDocX * zoom) + 0.5;
          ctx.strokeStyle = '#FF5CC8';
          ctx.beginPath();
          ctx.moveTo(px, 0);
          ctx.lineTo(px, 20);
          ctx.stroke();
        }
      }
    }

    if (leftCanvas) {
      const h = Math.max(1, Math.round(ui.stageHeight));
      leftCanvas.width = 20;
      if (leftCanvas.height !== h) leftCanvas.height = h;
      const ctx = leftCanvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#141413';
        ctx.fillRect(0, 0, 20, h);
        ctx.strokeStyle = '#555147';
        ctx.fillStyle = '#B8B09E';
        ctx.font = '9px "JetBrains Mono", monospace';

        const docOriginY = h * 0.5 + ui.panY - (project.data.height * zoom) * 0.5;
        const startDoc = Math.floor(-docOriginY / (zoom * minor)) * minor;
        const endDoc = Math.ceil((h - docOriginY) / (zoom * minor)) * minor;

        for (let d = startDoc; d <= endDoc; d += minor) {
          const sy = Math.round(docOriginY + d * zoom) + 0.5;
          const isMajor = Math.abs(d % step) < 0.01;
          ctx.beginPath();
          ctx.moveTo(isMajor ? 2 : 13, sy);
          ctx.lineTo(20, sy);
          ctx.stroke();
          if (isMajor) {
            ctx.save();
            ctx.translate(10, sy + 3);
            ctx.rotate(-Math.PI / 2);
            ctx.fillText(String(Math.round(d)), -18, -7);
            ctx.restore();
          }
        }

        if (ui.pointerDocY !== null) {
          const py = Math.round(docOriginY + ui.pointerDocY * zoom) + 0.5;
          ctx.strokeStyle = '#FF5CC8';
          ctx.beginPath();
          ctx.moveTo(0, py);
          ctx.lineTo(20, py);
          ctx.stroke();
        }
      }
    }
  }

  onMount(() => {
    drawRulers();
  });

  $effect(() => {
    void ui.zoom;
    void ui.panX;
    void ui.panY;
    void ui.stageWidth;
    void ui.stageHeight;
    void ui.pointerDocX;
    void ui.pointerDocY;
    void project.data.width;
    void project.data.height;
    drawRulers();
  });
</script>

<div class="ruler-corner" aria-hidden="true">PX</div>
<canvas bind:this={topCanvas} class="ruler-top" aria-hidden="true"></canvas>
<canvas bind:this={leftCanvas} class="ruler-left" aria-hidden="true"></canvas>

<style>
  .ruler-corner {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: 20px;
    block-size: 20px;
    background: #111111;
    color: #ECE6D8;
    border-inline-end: 1px solid #3a3730;
    border-block-end: 1px solid #3a3730;
    font-size: 8px;
    font-weight: 700;
    display: grid;
    place-items: center;
    z-index: 6;
    pointer-events: none;
  }

  .ruler-top {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: 100%;
    block-size: 20px;
    border-block-end: 1px solid #3a3730;
    z-index: 5;
    pointer-events: none;
  }

  .ruler-left {
    position: absolute;
    inset-block-start: 0;
    inset-inline-start: 0;
    inline-size: 20px;
    block-size: 100%;
    border-inline-end: 1px solid #3a3730;
    z-index: 5;
    pointer-events: none;
  }
</style>
