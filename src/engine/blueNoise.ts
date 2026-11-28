/**
 * Deterministic 64x64 toroidal Void-and-Cluster blue-noise tile generator.
 * Produces an RGBA Uint8Array (64*64*4) with smooth blue-noise rank distribution.
 */
const SIZE = 64;
const TOTAL = SIZE * SIZE;

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateChannel(seed: number): Uint8Array {
  const rng = mulberry32(seed);
  const sigma2 = 1.5 * 1.5 * 2.0;
  const kernelR = 5;

  // Precompute Gaussian kernel weights for wrapped offsets
  const kSize = kernelR * 2 + 1;
  const kernel = new Float32Array(kSize * kSize);
  for (let dy = -kernelR; dy <= kernelR; dy++) {
    for (let dx = -kernelR; dx <= kernelR; dx++) {
      kernel[(dy + kernelR) * kSize + (dx + kernelR)] = Math.exp(
        -(dx * dx + dy * dy) / sigma2
      );
    }
  }

  const grid = new Uint8Array(TOTAL);
  const energy = new Float32Array(TOTAL);
  const ranks = new Float32Array(TOTAL);

  const addEnergy = (idx: number, sign: number) => {
    const cx = idx % SIZE;
    const cy = (idx / SIZE) | 0;
    for (let dy = -kernelR; dy <= kernelR; dy++) {
      const y = (cy + dy + SIZE) & (SIZE - 1);
      const rowOffset = y * SIZE;
      const kRow = (dy + kernelR) * kSize;
      for (let dx = -kernelR; dx <= kernelR; dx++) {
        const x = (cx + dx + SIZE) & (SIZE - 1);
        energy[rowOffset + x] = (energy[rowOffset + x] ?? 0) + sign * (kernel[kRow + dx + kernelR] ?? 0);
      }
    }
  };

  // Seed initial ~10% white pixels via shuffled coordinates
  const initialCount = Math.floor(TOTAL * 0.1);
  const indices = new Uint16Array(TOTAL);
  for (let i = 0; i < TOTAL; i++) indices[i] = i;
  for (let i = TOTAL - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = indices[i]!;
    indices[i] = indices[j]!;
    indices[j] = tmp;
  }
  for (let i = 0; i < initialCount; i++) {
    const idx = indices[i]!;
    grid[idx] = 1;
    addEnergy(idx, 1);
  }

  // Relax initial pattern: swap tightest cluster with widest void
  for (let iter = 0; iter < 150; iter++) {
    let maxE = -Infinity;
    let maxIdx = 0;
    let minE = Infinity;
    let minIdx = 0;
    for (let i = 0; i < TOTAL; i++) {
      const e = energy[i]!;
      if (grid[i] === 1 && e > maxE) {
        maxE = e;
        maxIdx = i;
      } else if (grid[i] === 0 && e < minE) {
        minE = e;
        minIdx = i;
      }
    }
    grid[maxIdx] = 0;
    addEnergy(maxIdx, -1);
    // Find void after removing cluster
    minE = Infinity;
    for (let i = 0; i < TOTAL; i++) {
      if (grid[i] === 0 && energy[i]! < minE) {
        minE = energy[i]!;
        minIdx = i;
      }
    }
    if (minIdx === maxIdx) {
      grid[maxIdx] = 1;
      addEnergy(maxIdx, 1);
      break;
    }
    grid[minIdx] = 1;
    addEnergy(minIdx, 1);
  }

  // Phase 1: remove remaining initial pixels from tightest clusters downward
  const p1Grid = new Uint8Array(grid);
  const p1Energy = new Float32Array(energy);
  const addP1 = (idx: number, sign: number) => {
    const cx = idx % SIZE;
    const cy = (idx / SIZE) | 0;
    for (let dy = -kernelR; dy <= kernelR; dy++) {
      const y = (cy + dy + SIZE) & (SIZE - 1);
      const rowOffset = y * SIZE;
      const kRow = (dy + kernelR) * kSize;
      for (let dx = -kernelR; dx <= kernelR; dx++) {
        const x = (cx + dx + SIZE) & (SIZE - 1);
        p1Energy[rowOffset + x] = (p1Energy[rowOffset + x] ?? 0) + sign * (kernel[kRow + dx + kernelR] ?? 0);
      }
    }
  };

  for (let rank = initialCount - 1; rank >= 0; rank--) {
    let maxE = -Infinity;
    let maxIdx = 0;
    for (let i = 0; i < TOTAL; i++) {
      if (p1Grid[i] === 1 && p1Energy[i]! > maxE) {
        maxE = p1Energy[i]!;
        maxIdx = i;
      }
    }
    p1Grid[maxIdx] = 0;
    addP1(maxIdx, -1);
    ranks[maxIdx] = rank;
  }

  // Phase 2 & 3: insert remaining ranks into widest voids
  for (let rank = initialCount; rank < TOTAL; rank++) {
    let minE = Infinity;
    let minIdx = 0;
    for (let i = 0; i < TOTAL; i++) {
      if (grid[i] === 0 && energy[i]! < minE) {
        minE = energy[i]!;
        minIdx = i;
      }
    }
    grid[minIdx] = 1;
    addEnergy(minIdx, 1);
    ranks[minIdx] = rank;
  }

  const out = new Uint8Array(TOTAL);
  for (let i = 0; i < TOTAL; i++) {
    out[i] = Math.min(255, Math.max(0, Math.round((ranks[i]! / (TOTAL - 1)) * 255)));
  }
  return out;
}

let cachedTile: Uint8Array | null = null;

export function getBlueNoiseTileData(): { width: number; height: number; data: Uint8Array } {
  if (!cachedTile) {
    const r = generateChannel(1337);
    const g = generateChannel(7331);
    const b = generateChannel(4242);
    const out = new Uint8Array(TOTAL * 4);
    for (let i = 0; i < TOTAL; i++) {
      out[i * 4 + 0] = r[i]!;
      out[i * 4 + 1] = g[i]!;
      out[i * 4 + 2] = b[i]!;
      out[i * 4 + 3] = 255;
    }
    cachedTile = out;
  }
  return { width: SIZE, height: SIZE, data: cachedTile };
}
