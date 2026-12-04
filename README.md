# DITHERBOX

> Local-first **WebGL2 dithering, risograph, halftone, CRT, and procedural shader studio** — runs 100% in your browser with zero backend.

[![Live Studio](https://img.shields.io/badge/Live_Studio-myditherbox.vercel.app-FF5CC8?style=for-the-badge)](https://myditherbox.vercel.app)
[![@anaspect/ditherbox-engine](https://img.shields.io/npm/v/@anaspect/ditherbox-engine?style=for-the-badge&label=%40anaspect%2Fditherbox-engine&color=111111)](https://www.npmjs.com/package/@anaspect/ditherbox-engine)
[![@anaspect/ditherbox-mcp](https://img.shields.io/npm/v/@anaspect/ditherbox-mcp?style=for-the-badge&label=%40anaspect%2Fditherbox-mcp&color=FF6A1A)](https://www.npmjs.com/package/@anaspect/ditherbox-mcp)
[![License: MIT](https://img.shields.io/badge/License-MIT-ECE6D8?style=for-the-badge)](./LICENSE)
[![Donate](https://img.shields.io/badge/Donate-%E2%99%A5-FF5CC8?style=for-the-badge)](https://myditherbox.vercel.app/?donate)

If you find DITHERBOX useful, please consider **starring the repository** or [sharing feedback / requesting an effect](https://github.com/Pouria7/DITHERBOX/issues/new)!

![DITHERBOX Studio UI](docs/media/studio-ui.png)

---

## Sample Outputs

<table>
  <tr>
    <td align="center" width="50%">
      <img src="docs/media/output-bayer.png" alt="8x8 Bayer Dither Plasma Output" width="100%" /><br />
      <sub><strong>8×8 Ordered Bayer Dither + Plasma Typography</strong></sub>
    </td>
    <td align="center" width="50%">
      <img src="docs/media/output-filmstrip.png" alt="6-Frame Animated LFO Filmstrip" width="100%" /><br />
      <sub><strong>Live Multi-Frame Animated Shader Strip (via MCP)</strong></sub>
    </td>
  </tr>
</table>

---

## Highlights

- **Compositing & Masking**: Generator layers (`16` procedural GLSL shaders), Typography, Image/SVG (drag-and-drop & paste), Vector SDF Shapes, Mask Groups, Adjustment layers, and recursive Groups with `17` blend modes.
- **65 Built-in WebGL2 Effects**: Bayer/IGN/White Noise dither, CMYK & Risograph halftone/overprint, CRT/VHS/RGB-split glitch, domain warp, metaballs, stipple, contours, multi-pass blur/bloom, and per-parameter LFO animation.
- **Standalone Export**: Lossless `PNG` / `JPEG` / `WebP` (`1×`–`4×` + transparent background), animated `GIF` / `WebM`, and **Web HTML / Starter ZIP** (tiny jsDelivr CDN or 100% offline bundle with inline JSON for `file://`).
- **Chromium HTML-in-Canvas (Experimental)**: Bind interactive live DOM elements inside WebGL2 layers via `engine.bindElement()`.
- **Local AI MCP Control**: Drive Studio directly from Claude Desktop, Cursor, or Antigravity via `@anaspect/ditherbox-mcp`.

---

## Live Interactive Demos

- [01 · 1-Bit Parallax Dossier](https://myditherbox.vercel.app/demos/1bit-dossier.html) — Scroll-driven layer parallax via `engine.update()`
- [02 · 313 MP3 Audio Sleeve](https://myditherbox.vercel.app/demos/detroit-synth.html) — 60fps Web Audio FFT modulation
- [03 · CRT Mouse Look](https://myditherbox.vercel.app/demos/crt-archive.html) — Interactive Mask Group spotlight & `engine.apply(ops)`
- [04 · HTML-in-Canvas Lab (Beta)](https://myditherbox.vercel.app/demos/html-canvas-lab.html) — Interactive DOM bound via `bindElement()`

---

## Packages

### 1. `@anaspect/ditherbox-engine`

Zero-dependency headless WebGL2 compositing & shader engine ([Engine README](./packages/engine/README.md)):

```bash
npm install @anaspect/ditherbox-engine
```

Or use directly in any browser HTML file via **jsDelivr CDN**:

```html
<script src="https://cdn.jsdelivr.net/npm/@anaspect/ditherbox-engine@0.1.1/dist/ditherbox-engine.iife.min.js"></script>
<script>
  const engine = DitherboxEngine.createEngine({ canvas: document.querySelector('canvas') });
</script>
```

### 2. `@anaspect/ditherbox-mcp`

Control DITHERBOX Studio locally over WebSocket (`ws://127.0.0.1:41937`) from your AI agent ([MCP README](./packages/mcp/README.md)):

```json
{
  "mcpServers": {
    "ditherbox": {
      "command": "npx",
      "args": ["-y", "@anaspect/ditherbox-mcp"]
    }
  }
}
```

---

## Local Development

```bash
pnpm install
pnpm run dev        # Start Studio & demos locally
pnpm run build      # Build engine, MCP, and Studio app
pnpm run lint       # Lint engine DOM-free boundary
pnpm run check      # TypeScript + Svelte check
pnpm test -- --run  # Run Vitest unit tests
```

Contributions welcome — see [CONTRIBUTING.md](./CONTRIBUTING.md) and [SECURITY.md](./SECURITY.md).

---

## Support / Donate

DITHERBOX is free, open-source, and built independently. If it helps your art, design, or web experiments, consider starring the repo or supporting development.

Open the [interactive Donate panel in DITHERBOX Studio](https://myditherbox.vercel.app/?donate) for one-click copy, or use the addresses below:

| Asset | Network | Address |
| --- | --- | --- |
| **Bitcoin (`BTC`)** | Native SegWit | `bc1qv82vc5tyrxtkqu6qyrfc9743u3wzxngk9f7nk9` |
| **Ethereum (`ETH`)** | ERC-20 | `0x165b5F7016a19079dc3DE36956157082A8D5284A` |
| **Tether / BNB (`USDT`)** | BEP-20 (BSC) · ERC-20 | `0x165b5F7016a19079dc3DE36956157082A8D5284A` |

Made by [@Pouria7](https://github.com/Pouria7) · [MIT License](./LICENSE)
