export interface GifFrameInput {
  width: number;
  height: number;
  rgba: Uint8ClampedArray | Uint8Array;
  delayMs: number;
}

function buildUniversalPalette(): Uint8Array {
  const pal = new Uint8Array(256 * 3);
  let idx = 0;
  // 6x6x6 RGB cube (216 colors)
  for (let r = 0; r < 6; r++) {
    for (let g = 0; g < 6; g++) {
      for (let b = 0; b < 6; b++) {
        pal[idx * 3 + 0] = Math.round((r / 5) * 255);
        pal[idx * 3 + 1] = Math.round((g / 5) * 255);
        pal[idx * 3 + 2] = Math.round((b / 5) * 255);
        idx++;
      }
    }
  }
  // 40-step grayscale ramp (216..255)
  for (let k = 0; k < 40; k++) {
    const v = Math.round((k / 39) * 255);
    pal[idx * 3 + 0] = v;
    pal[idx * 3 + 1] = v;
    pal[idx * 3 + 2] = v;
    idx++;
  }
  return pal;
}

function quantizeFrame(rgba: Uint8ClampedArray | Uint8Array, pixelCount: number): Uint8Array {
  const out = new Uint8Array(pixelCount);
  for (let i = 0; i < pixelCount; i++) {
    const r = rgba[i * 4 + 0] ?? 0;
    const g = rgba[i * 4 + 1] ?? 0;
    const b = rgba[i * 4 + 2] ?? 0;

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC < 14) {
      const lum = (r * 77 + g * 150 + b * 29) >> 8;
      out[i] = 216 + Math.min(39, Math.round((lum / 255) * 39));
    } else {
      const ri = Math.min(5, Math.round((r / 255) * 5));
      const gi = Math.min(5, Math.round((g / 255) * 5));
      const bi = Math.min(5, Math.round((b / 255) * 5));
      out[i] = ri * 36 + gi * 6 + bi;
    }
  }
  return out;
}

function lzwCompress(indices: Uint8Array): number[] {
  const minCodeSize = 8;
  const clearCode = 1 << minCodeSize; // 256
  const eoiCode = clearCode + 1; // 257

  const outBytes: number[] = [minCodeSize];
  const subBlock: number[] = [];
  let bitBuf = 0;
  let bitCount = 0;

  const flushSubBlock = () => {
    if (subBlock.length > 0) {
      outBytes.push(subBlock.length, ...subBlock);
      subBlock.length = 0;
    }
  };

  const emitBits = (code: number, size: number) => {
    bitBuf |= code << bitCount;
    bitCount += size;
    while (bitCount >= 8) {
      subBlock.push(bitBuf & 0xff);
      if (subBlock.length === 255) {
        flushSubBlock();
      }
      bitBuf >>>= 8;
      bitCount -= 8;
    }
  };

  let codeSize = minCodeSize + 1; // 9
  let nextCode = eoiCode + 1; // 258
  let dict = new Map<number, number>();

  const resetDict = () => {
    dict = new Map<number, number>();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emitBits(clearCode, codeSize);

  if (indices.length === 0) {
    emitBits(eoiCode, codeSize);
  } else {
    let prefix = indices[0]!;
    for (let i = 1; i < indices.length; i++) {
      const k = indices[i]!;
      const key = (prefix << 8) | k;
      const hit = dict.get(key);
      if (hit !== undefined) {
        prefix = hit;
      } else {
        emitBits(prefix, codeSize);
        if (nextCode < 4096) {
          dict.set(key, nextCode);
          if (nextCode === 1 << codeSize && codeSize < 12) {
            codeSize++;
          }
          nextCode++;
        } else {
          emitBits(clearCode, codeSize);
          resetDict();
        }
        prefix = k;
      }
    }
    emitBits(prefix, codeSize);
    emitBits(eoiCode, codeSize);
  }

  if (bitCount > 0) {
    subBlock.push(bitBuf & 0xff);
  }
  flushSubBlock();
  outBytes.push(0x00); // Block Terminator
  return outBytes;
}

function pushU16LE(arr: number[], val: number): void {
  arr.push(val & 0xff, (val >> 8) & 0xff);
}

export function encodeAnimatedGif(frames: GifFrameInput[]): Uint8Array {
  if (frames.length === 0) {
    throw new Error('Cannot encode GIF with zero frames');
  }
  const width = Math.max(1, Math.round(frames[0]!.width));
  const height = Math.max(1, Math.round(frames[0]!.height));
  const palette = buildUniversalPalette();
  const bytes: number[] = [];

  // Header: GIF89a
  bytes.push(0x47, 0x49, 0x46, 0x38, 0x39, 0x61);

  // Logical Screen Descriptor
  pushU16LE(bytes, width);
  pushU16LE(bytes, height);
  // Global color table flag (1) + color resolution (7) + sort (0) + size of GCT (7 => 256 colors)
  bytes.push(0xf7, 0x00, 0x00);

  // Global Color Table (768 bytes)
  for (let i = 0; i < palette.length; i++) {
    bytes.push(palette[i]!);
  }

  // Netscape 2.0 Application Extension for infinite looping
  bytes.push(
    0x21,
    0xff,
    0x0b,
    0x4e,
    0x45,
    0x54,
    0x53,
    0x43,
    0x41,
    0x50,
    0x45,
    0x32,
    0x2e,
    0x30,
    0x03,
    0x01,
    0x00,
    0x00,
    0x00
  );

  for (const frame of frames) {
    const delayCs = Math.max(2, Math.round(frame.delayMs / 10));
    // Graphic Control Extension
    bytes.push(0x21, 0xf9, 0x04, 0x04);
    pushU16LE(bytes, delayCs);
    bytes.push(0x00, 0x00);

    // Image Descriptor
    bytes.push(0x2c);
    pushU16LE(bytes, 0);
    pushU16LE(bytes, 0);
    pushU16LE(bytes, width);
    pushU16LE(bytes, height);
    bytes.push(0x00); // No local color table

    // Image Data
    const quantized = quantizeFrame(frame.rgba, width * height);
    const lzw = lzwCompress(quantized);
    for (let i = 0; i < lzw.length; i++) {
      bytes.push(lzw[i]!);
    }
  }

  // GIF Trailer
  bytes.push(0x3b);
  return new Uint8Array(bytes);
}
