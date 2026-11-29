# `@ditherbox/engine`

Headless, pull-based WebGL2 compositing, dithering, procedural generator, and shader effects engine for **DITHERBOX** projects.

- **Zero runtime dependencies**
- **Framework-agnostic** (works in browsers, workers with `OffscreenCanvas`, or embedded WebGL2 hosts)
- **Deterministic rendering** (`renderFrame({ time, size })` and `toBlob({ time, size, format })`)
- **Zero-clone high-frequency `update()`** for 60–120fps audio-reactive / telemetry streams

---

## Installation

```bash
pnpm add @ditherbox/engine
```

---

## Quick Start

```ts
import { createEngine } from '@ditherbox/engine';
import projectJson from './artwork.ditherbox.json';

const canvas = document.querySelector('canvas')!;

const engine = createEngine({
  canvas,
  assets: {
    createCanvas: (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      return c;
    },
    loadImage: (src) =>
      new Promise((resolve, reject) => {
        const img = new Image();
        img.onload = () => resolve(img);
        img.onerror = reject;
        img.src = src;
      }),
    ready: () => document.fonts.ready.then(() => undefined),
  },
});

engine.load(projectJson);
await engine.preload(); // Ensure all image/font assets are decoded
engine.renderFrame({ time: 0 });
```

### `EngineAssets` Injection (Main Thread & `OffscreenCanvas` Workers)

`@ditherbox/engine` never accesses `document`, `window`, `performance`, or `Image` directly. If you omit `assets`, the engine defaults to `OffscreenCanvas` and `fetch` + `createImageBitmap`, making it Worker-compatible out of the box. On the main thread (especially when rasterizing SVG/HTML images or web fonts), pass `createCanvas`, `loadImage`, and `ready`.

---

## Project JSON Format

Input to `engine.load(json)` is the standard versioned `ProjectData` document (object or serialized JSON string):

```ts
interface ProjectData {
  version: number; // e.g. 1
  id: string;
  name: string;
  width: number; // 64..4096
  height: number; // 64..4096
  backgroundColor: string;
  transparentBackground: boolean;
  layers: Layer[]; // ordered top-to-bottom (layers[0] is rendered on top)
  globalEffects: EffectInstance[];
}
```

---

## Path Syntax (`#id` & Index Addressing)

Paths address nested fields inside `ProjectData` using either **dot notation** or **RFC 6902 slash pointers**:

- **Stable ID lookup (recommended):** Prefix a segment with `#` to match `{ id: "..." }` inside an array:
  - `layers.#bg.effects.#dither.params.spread`
  - `/layers/#bg/effects/#dither/params/spread`
  - `layers.#mask-grp.children.#hero-txt.transform.rotation`
- **Index lookup:** Zero-based array index (`layers.0.opacity`) or `-` at the tail of an `add` op to append (`layers.#bg.effects.-`).

---

## High-Frequency Audio-Reactive Updates (`update`)

`engine.update(path, value, options?)` is a **zero-clone fast path** backed by a parsed-path cache. It mutates the target leaf in-place and marks the engine dirty without cloning the document or running synchronous WebGL passes.

Pass `{ silent: true }` when driving parameters at 60–120Hz (e.g. from a Web Audio `AnalyserNode`) so `onChange` UI listeners are not flooded:

```ts
const analyser = audioCtx.createAnalyser();
const freqBins = new Uint8Array(analyser.frequencyBinCount);

function tick(nowMs: number) {
  requestAnimationFrame(tick);

  analyser.getByteFrequencyData(freqBins);
  const bass = freqBins[2]! / 255;

  // High-frequency, allocation-free parameter update
  engine.update('layers.#bg.effects.#rgb-split.params.offset', 2 + bass * 42, {
    silent: true,
  });

  engine.advanceTime(1 / 60);

  if (engine.isDirty()) {
    engine.renderFrame();
  }
}

requestAnimationFrame(tick);
```

---

## Atomic Batch Mutations (`apply`)

Use `engine.apply(ops)` for structural edits (adding, removing, reordering, or replacing layers and effects). Supported RFC 6902 operations are `add`, `remove`, `replace`, and `move`:

```ts
import { createEffectInstance } from '@ditherbox/engine';

engine.apply([
  {
    op: 'add',
    path: 'layers.#bg.effects.-',
    value: createEffectInstance('bayer-dither', { pixelSize: 4 }),
  },
  {
    op: 'replace',
    path: 'layers.#bg.opacity',
    value: 0.85,
  },
  {
    op: 'move',
    from: 'layers.#fg',
    path: 'layers.0',
  },
]);
```

All operations are validated atomically (including duplicate layer ID checks and dimension/schema normalization). If any operation fails, the previous state remains untouched.

---

## Playback & Animation Clock API

The engine is **pull-based** and does not own an internal `requestAnimationFrame` loop. Host applications drive the loop while the engine exposes explicit clock and playback state controls:

| Method | Description |
| :--- | :--- |
| `play()` | Marks playback active; marks state dirty if animated effects exist. |
| `pause()` | Pauses playback so `advanceTime(dt)` stops advancing the clock. |
| `isPlaying()` | Returns current play/pause boolean state. |
| `getTime()` | Returns the current animation time in seconds. |
| `setTime(timeSec)` | Jumps deterministically to `timeSec` and marks dirty. |
| `advanceTime(dtSec)` | Advances clock by `dtSec` only if `isPlaying()` and `hasAnimatedEffects()` are true; returns whether a re-render is needed. |
| `hasAnimatedEffects()` | Inspects active layers, generators, and LFO bindings to determine if time affects output. |

---

## Deterministic Rendering, Export & Lifecycle

- **`renderFrame({ time?, size?, transparentBackground? })`**: Renders immediately onto the bound WebGL2 canvas at the specified time and size, then clears `isDirty()`.
- **`renderToSurface({ time?, size?, transparentBackground?, projectOverride? })`**: Renders to an offscreen 2D surface via `assets.createCanvas`.
- **`toBlob({ time?, size?, format?, quality?, transparentBackground?, projectOverride? })`**: Awaits `preload()`, renders deterministically, and resolves with an encoded `Blob` (`image/png`, `image/jpeg`, or `image/webp`).
- **`get(path?)`**: Reads the full project state or a sub-value at a `#id`/index path.
- **`onChange(listener)`**: Subscribes to `load`, non-silent `update`, and `apply` events; returns an unsubscribe function.
- **`validateAllShaders()`**: Compiles all built-in generators, utilities, and effect passes; returns `{ ok, total, errors }`.
- **`dispose()`**: Frees all WebGL programs, framebuffers, cached textures, and listeners.
