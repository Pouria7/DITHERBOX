import { describe, expect, it } from 'vitest';
import { encodeAnimatedGif } from '../gifEncoder';

describe('GIF89a Encoder', () => {
  it('encodes valid multi-frame GIF89a binary with NETSCAPE2.0 loop block and trailer', () => {
    const w = 8;
    const h = 8;
    const f1 = new Uint8ClampedArray(w * h * 4);
    const f2 = new Uint8ClampedArray(w * h * 4);

    for (let i = 0; i < w * h; i++) {
      f1[i * 4 + 0] = 255;
      f1[i * 4 + 1] = 92;
      f1[i * 4 + 2] = 200;
      f1[i * 4 + 3] = 255;

      f2[i * 4 + 0] = 17;
      f2[i * 4 + 1] = 17;
      f2[i * 4 + 2] = 17;
      f2[i * 4 + 3] = 255;
    }

    const bytes = encodeAnimatedGif([
      { width: w, height: h, rgba: f1, delayMs: 50 },
      { width: w, height: h, rgba: f2, delayMs: 50 },
    ]);

    const header = String.fromCharCode(...bytes.slice(0, 6));
    expect(header).toBe('GIF89a');
    expect(bytes[6]).toBe(w);
    expect(bytes[8]).toBe(h);
    // Trailer byte 0x3B
    expect(bytes[bytes.length - 1]).toBe(0x3b);
    // Contains NETSCAPE2.0 string
    const ascii = String.fromCharCode(...bytes);
    expect(ascii).toContain('NETSCAPE2.0');
  });

  it('throws on empty frame list', () => {
    expect(() => encodeAnimatedGif([])).toThrow();
  });
});
