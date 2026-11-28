# DITHERBOX

A client-side, layer-based WebGL2 image-effects and generative graphic design studio built with **Vite + Svelte 5 (runes) + TypeScript + raw WebGL2** and plain CSS custom properties.

## Features

- **Layer Compositing Pipeline**: Generator layers (16 procedural shaders), Typography layers (installed fonts, weight, tracking, line height, outline), Image/SVG layers (drag & drop, paste, file picker), Vector SDF Shape layers, Adjustment layers, and recursive Group layers — each with opacity, 17 Porter-Duff blend modes, 2D transform handles, optional luminance masks, and an ordered GPU effect stack.
- **65 Built-in WebGL2 Effects** across 6 categories:
  - **Dither & Halftone**: Ordered Bayer (2×2 to 16×16), Blue/IGN/White Noise Dither, 1-Bit Threshold, Halftone (dots/squares/lines/crosses), CMYK Multi-Angle Halftone, Stipple/Crosshatch, Palette Quantize (Game Boy, CGA, Mac, PICO-8, Riso presets + custom swatches), Gradient Map.
  - **Pattern & Field**: Concentric Rings, Moiré Interference, Stripes/Checker/Grid, Rutt-Etra Wave Lines, Truchet Maze, Voronoi, Perlin/FBM/Plasma Wash, Flow Field, Topographic Contours.
  - **Distortion**: Pixelate/Mosaic, Wave/Ripple, Swirl/Vortex, Bulge/Pinch/Fisheye, Kaleidoscope, Symmetry Mirror, Polar Coordinates, Liquid Domain Warp, Gravity Melt, Slice Shift, Spatial Jitter, Metaballs/Gooey Blob.
  - **Glitch & Retro**: RGB Split, Scanlines, CRT Monitor, VHS Tape Degradation, Datamosh, Pixel Sort, ASCII 5×7 Character Matrix, LED Matrix, Bit-Crush.
  - **Color & Tone**: Brightness/Contrast, HSL, Levels, Tone Curves, Invert, Posterize, Solarize, Channel Mixer, Color Key/Replace, Split-Tone/Tint.
  - **Blur, Light & Stylize**: Multi-pass Gaussian & Box Blur, Motion Blur, Radial/Zoom Blur, Multi-pass Bloom, Sharpen, Sobel Edge Detect, Emboss, Sticker Outline, Multi-pass Drop Shadow, Inner Shadow, Long Shadow/Extrude, Vignette, Film Grain, Paper Texture, Ink Bleed, Riso Misregistration Overprint.
- **Per-Parameter LFO Animation**: Animate sliders, numbers, and angles with sine/triangle/saw/pulse LFOs (`uTime` loop runs only when active).
- **7 Built-in Editable Samples** with live WebGL-rendered gallery thumbnails.
- **Export & Persistence**: Still export (`PNG`, `JPG`, `WebP` at `1×`/`2×`/`4×`/custom + transparent background), Animated export (`GIF` & `WebM`), JSON Save/Load, and automatic IndexedDB persistence.

## Commands

```sh
pnpm install
pnpm run dev        # Start local dev server
pnpm run check      # Svelte & strict TypeScript check
pnpm test -- --run  # Run Vitest unit suites
pnpm run build      # Production bundle
```

## Architecture

- `src/engine/` — Raw WebGL2 context (`GLContext.ts`), reusable FBO pool (`FramebufferPool.ts`), 2D Canvas rasterizer (`LayerRasterizer.ts`), shared GLSL chunks (`src/engine/glsl/`), and ping-pong compositor (`Compositor.ts`).
- `src/effects/` — Data-driven effect schema (`types.ts`), automatic GLSL uniform generator/binder (`uniformBinder.ts`), central `registry.ts`, and 1 file per effect under `src/effects/items/`.
- `src/stores/` — Svelte 5 rune stores for project state & Undo/Redo (`project.svelte.ts`), viewport/theme (`ui.svelte.ts`), and effect presets (`presets.svelte.ts`).
- `src/ui/` — Brutalist print-shop studio interface, auto-generated parameter controls (`src/ui/controls/`), and native `<dialog>` modals (`src/ui/modals/`).

---

## How to Add a New Effect in 5 Minutes

Effects are completely data-driven: the Inspector UI, GLSL uniform declarations, LFO animation controls, and serialization are all generated automatically from your effect definition.

1. **Create one file** in `src/effects/items/my-effect.ts`:

```ts
import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'my-effect',
  name: 'My Cool Effect',
  category: 'color', // 'dither' | 'pattern' | 'distortion' | 'glitch' | 'color' | 'blur-stylize'
  description: 'One-line description shown in tooltips.',
  usesTime: false, // set true if your shader uses uTime directly
  params: [
    { key: 'amount', label: 'Intensity', type: 'slider', default: 0.5, min: 0, max: 1, step: 0.01, animatable: true },
    { key: 'tint', label: 'Tint Ink', type: 'color', default: '#FF5CC8' },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  // Uniforms u_amount and u_tint are declared & bound automatically!
  // Built-in helpers available: luma(), snoise(), fbm(), bayerValue(), rot2(), aspectUv()
  fragColor = vec4(mix(src.rgb, u_tint, u_amount), src.a);
}
`,
};

export default effect;
```

2. **Register it** in `src/effects/registry.ts` by importing `myEffect` and adding it to `EFFECT_LIST`.
3. **Run `pnpm test -- --run`** (validates schema defaults and generated GLSL) and click **TEST SHADERS** in the bottom status bar to confirm WebGL2 compiles cleanly!
