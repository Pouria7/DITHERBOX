import { describe, expect, it } from 'vitest';
import { createZipBlob, createZipBytes } from '../zipBuilder';

describe('zipBuilder', () => {
  it('writes valid PKZIP local headers, central directory, and EOCD signatures', async () => {
    const payloadA = 'Hello DITHERBOX ZIP!';
    const payloadB = 'سلام دنیا UTF-8';
    const bytes = createZipBytes([
      { name: 'index.html', data: payloadA },
      { name: 'nested/project.json', data: payloadB },
    ]);

    // Local File Header signature at byte 0: PK\x03\x04
    expect(bytes[0]).toBe(0x50);
    expect(bytes[1]).toBe(0x4b);
    expect(bytes[2]).toBe(0x03);
    expect(bytes[3]).toBe(0x04);

    // End of Central Directory signature at last 22 bytes: PK\x05\x06
    const eocdOffset = bytes.byteLength - 22;
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    expect(view.getUint32(eocdOffset, true)).toBe(0x06054b50);
    expect(view.getUint16(eocdOffset + 8, true)).toBe(2);
    expect(view.getUint16(eocdOffset + 10, true)).toBe(2);

    const decoded = new TextDecoder().decode(bytes);
    expect(decoded).toContain('index.html');
    expect(decoded).toContain(payloadA);
    expect(decoded).toContain('nested/project.json');
    expect(decoded).toContain(payloadB);

    const blob = createZipBlob([{ name: 'a.txt', data: 'ok' }]);
    expect(blob.type).toBe('application/zip');
    expect(blob.size).toBeGreaterThan(22);
  });
});
