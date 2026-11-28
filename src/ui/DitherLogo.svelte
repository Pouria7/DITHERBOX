<script lang="ts">
  import { onMount } from 'svelte';
  import { ui } from '../stores/ui.svelte';

  let canvasEl: HTMLCanvasElement | undefined = $state();

  const BAYER4 = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  function drawLogo(): void {
    if (!canvasEl) return;
    const w = 128;
    const h = 26;
    canvasEl.width = w;
    canvasEl.height = h;
    const ctx = canvasEl.getContext('2d');
    if (!ctx) return;

    const dark = ui.resolvedScheme === 'dark';
    const bgRgb: [number, number, number] = dark ? [20, 20, 19] : [236, 230, 216];
    const inkRgb: [number, number, number] = dark ? [236, 230, 216] : [17, 17, 17];
    const pinkRgb: [number, number, number] = [255, 92, 200];

    // Draw gradient background + bold wordmark onto offscreen source
    const src = document.createElement('canvas');
    src.width = w;
    src.height = h;
    const sc = src.getContext('2d');
    if (!sc) return;

    const grad = sc.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.55, '#dcdcdc');
    grad.addColorStop(1, '#787878');
    sc.fillStyle = grad;
    sc.fillRect(0, 0, w, h);

    sc.fillStyle = '#000000';
    sc.font = '700 19px "Archivo Narrow", "Anton", sans-serif';
    sc.textBaseline = 'middle';
    sc.fillText('DITHERBOX', 5, h * 0.55);

    const img = sc.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = img.data[idx]!;
        const lum = r / 255;
        const bayer = ((BAYER4[Math.floor(y / 2) & 3]![Math.floor(x / 2) & 3]!) + 0.5) / 16;
        const isInk = lum < bayer;
        const isAccent = !isInk && x > w * 0.64 && lum > 0.65;
        const col = isInk ? inkRgb : isAccent ? pinkRgb : bgRgb;
        out.data[idx + 0] = col[0];
        out.data[idx + 1] = col[1];
        out.data[idx + 2] = col[2];
        out.data[idx + 3] = 255;
      }
    }
    ctx.putImageData(out, 0, 0);
  }

  onMount(() => {
    document.fonts?.ready.then(drawLogo);
    drawLogo();
  });

  $effect(() => {
    void ui.resolvedScheme;
    drawLogo();
  });
</script>

<canvas bind:this={canvasEl} class="dither-logo" width="128" height="26" aria-hidden="true"></canvas>

<style>
  .dither-logo {
    inline-size: 128px;
    block-size: 26px;
    border: var(--border);
    image-rendering: pixelated;
    flex-shrink: 0;
  }
</style>
