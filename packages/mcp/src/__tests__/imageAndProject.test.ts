import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket } from 'ws';
import {
  MAX_IMAGE_BYTES,
  StudioWsBridge,
  createDitherboxMcpServer,
  detectImageMimeType,
  loadImageSource,
} from '../index';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);
const JPG_MAGIC = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const WEBP_MAGIC = Buffer.from([
  0x52, 0x49, 0x46, 0x46, // RIFF
  0x10, 0x00, 0x00, 0x00, // size
  0x57, 0x45, 0x42, 0x50, // WEBP
  0x56, 0x50, 0x38, 0x20, // VP8 
]);
const SVG_TEXT = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><circle cx="4" cy="4" r="4"/></svg>';

interface MockStudio {
  close: () => Promise<void>;
  calls: Array<{ method: string; params: Record<string, unknown> }>;
}

async function connectMockStudio(
  port: number,
  handler: (method: string, params: Record<string, unknown>) => unknown
): Promise<MockStudio> {
  const calls: Array<{ method: string; params: Record<string, unknown> }> = [];
  const ws = new WebSocket(`ws://127.0.0.1:${port}`);
  await new Promise<void>((resolve, reject) => {
    ws.once('open', () => resolve());
    ws.once('error', reject);
  });
  ws.on('message', (raw) => {
    const msg = JSON.parse(raw.toString('utf8'));
    if (msg.type === 'rpc') {
      const params = (msg.params ?? {}) as Record<string, unknown>;
      calls.push({ method: msg.method, params });
      Promise.resolve(handler(msg.method, params))
        .then((result) => {
          ws.send(JSON.stringify({ type: 'rpc_result', id: msg.id, ok: true, result }));
        })
        .catch((err) => {
          ws.send(
            JSON.stringify({
              type: 'rpc_result',
              id: msg.id,
              ok: false,
              error: err instanceof Error ? err.message : String(err),
            })
          );
        });
    }
  });
  ws.send(JSON.stringify({ type: 'hello', clientId: 'mock-studio', projectName: 'Mock' }));
  await new Promise((r) => setTimeout(r, 30));
  return {
    calls,
    close: async () => {
      if (ws.readyState === WebSocket.CLOSED) return;
      await new Promise<void>((resolve) => {
        ws.once('close', () => resolve());
        ws.close();
      });
    },
  };
}

describe('imageLoader & MCP image/project tools', () => {
  const tempDirs: string[] = [];
  const closers: Array<() => Promise<unknown>> = [];

  afterEach(async () => {
    await Promise.all(closers.splice(0).map((fn) => fn()));
    await Promise.all(tempDirs.splice(0).map((d) => rm(d, { recursive: true, force: true })));
  });

  it('detects MIME types from magic bytes with extension fallback', () => {
    expect(detectImageMimeType(PNG_1X1, 'file.unknown')).toBe('image/png');
    expect(detectImageMimeType(JPG_MAGIC, 'file.unknown')).toBe('image/jpeg');
    expect(detectImageMimeType(WEBP_MAGIC, 'file.unknown')).toBe('image/webp');
    expect(detectImageMimeType(Buffer.from(SVG_TEXT, 'utf8'), 'file.unknown')).toBe('image/svg+xml');
    expect(detectImageMimeType(Buffer.from('fallback-bytes'), 'photo.avif')).toBe('image/avif');
    expect(detectImageMimeType(Buffer.from('not-an-image'), 'notes.txt')).toBeNull();
  });

  it('loads local PNG, JPG, WebP, and SVG files and rejects missing/invalid/oversized files', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ditherbox-img-'));
    tempDirs.push(dir);

    const pngPath = join(dir, 'sample.png');
    const jpgPath = join(dir, 'photo.jpg');
    const webpPath = join(dir, 'graphic.webp');
    const svgPath = join(dir, 'icon.svg');
    const txtPath = join(dir, 'bad.txt');
    const bigPath = join(dir, 'huge.png');

    await writeFile(pngPath, PNG_1X1);
    await writeFile(jpgPath, JPG_MAGIC);
    await writeFile(webpPath, WEBP_MAGIC);
    await writeFile(svgPath, SVG_TEXT, 'utf8');
    await writeFile(txtPath, 'hello world', 'utf8');
    await writeFile(bigPath, Buffer.alloc(MAX_IMAGE_BYTES + 16));

    const png = await loadImageSource({ filePath: pngPath });
    expect(png.mimeType).toBe('image/png');
    expect(png.fileName).toBe('sample.png');
    expect(png.name).toBe('sample.png');
    expect(png.dataUrl.startsWith('data:image/png;base64,')).toBe(true);

    const jpg = await loadImageSource({ filePath: jpgPath, name: 'Custom JPG' });
    expect(jpg.mimeType).toBe('image/jpeg');
    expect(jpg.fileName).toBe('photo.jpg');
    expect(jpg.name).toBe('Custom JPG');

    const webp = await loadImageSource({ filePath: webpPath });
    expect(webp.mimeType).toBe('image/webp');
    expect(webp.fileName).toBe('graphic.webp');

    const svg = await loadImageSource({ filePath: svgPath });
    expect(svg.mimeType).toBe('image/svg+xml');
    expect(svg.fileName).toBe('icon.svg');

    await expect(loadImageSource({ filePath: join(dir, 'missing.png') })).rejects.toThrow(/not found/i);
    await expect(loadImageSource({ filePath: txtPath })).rejects.toThrow(/Unsupported image format/i);
    await expect(loadImageSource({ filePath: bigPath })).rejects.toThrow(/exceeds maximum size/i);
    await expect(loadImageSource({})).rejects.toThrow(/Image source required/i);
  });

  it('wires add_image, add_layer(filePath), save_project, and load_project(filePath & inline) over WS bridge', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'ditherbox-mcp-'));
    tempDirs.push(dir);

    const pngPath = join(dir, 'poster.png');
    const savedZipPath = join(dir, 'out.ditherbox');
    const v1JsonPath = join(dir, 'legacy.ditherbox.json');
    await writeFile(pngPath, PNG_1X1);
    await writeFile(v1JsonPath, JSON.stringify({ version: 1, width: 512, height: 512, layers: [] }));

    const fakeZipBytes = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14, 0x00, 0x00, 0x00]);

    const bridge = new StudioWsBridge({ port: 0 });
    const port = await bridge.start();
    const studio = await connectMockStudio(port, (method, params) => {
      if (method === 'add_layer') {
        return {
          layerId: 'lyr-img-1',
          layer: {
            id: 'lyr-img-1',
            kind: params.kind,
            name: params.name,
            fileName: params.fileName,
            fitMode: params.fitMode,
            mimeType: params.mimeType,
          },
        };
      }
      if (method === 'save_project') {
        return {
          base64: fakeZipBytes.toString('base64'),
          format: params.format,
          byteLength: fakeZipBytes.byteLength,
          assetCount: 1,
          projectName: 'Saved Poster',
          layerCount: 2,
        };
      }
      if (method === 'load_project') {
        return {
          name: 'Loaded Poster',
          width: 512,
          height: 512,
          layerCount: 1,
          format: params.fileBase64 ? 'v2-zip' : 'v1-json',
        };
      }
      return { ok: true };
    });

    const server = createDitherboxMcpServer(bridge);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    closers.push(
      () => client.close(),
      () => server.close(),
      () => studio.close(),
      () => bridge.close()
    );

    // add_image with filePath (defaults fitMode to cover)
    const addImgRes = await client.callTool({
      name: 'add_image',
      arguments: { filePath: pngPath, opacity: 0.8 },
    });
    expect(addImgRes.isError).toBeFalsy();
    const addImgCall = studio.calls.find((c) => c.method === 'add_layer')!;
    expect(addImgCall.params.fitMode).toBe('cover');
    expect(addImgCall.params.opacity).toBe(0.8);
    expect(addImgCall.params.mimeType).toBe('image/png');
    expect(addImgCall.params.fileName).toBe('poster.png');
    expect(String(addImgCall.params.dataUrl).startsWith('data:image/png;base64,')).toBe(true);

    // add_image error handling for missing file
    const missingRes = await client.callTool({
      name: 'add_image',
      arguments: { filePath: join(dir, 'does-not-exist.png') },
    });
    expect(missingRes.isError).toBe(true);

    // add_layer with kind=image and filePath
    const addLayerRes = await client.callTool({
      name: 'add_layer',
      arguments: { kind: 'image', filePath: pngPath, fitMode: 'contain' },
    });
    expect(addLayerRes.isError).toBeFalsy();
    const secondAdd = studio.calls[1]!;
    expect(secondAdd.params.fitMode).toBe('contain');
    expect(secondAdd.params.filePath).toBeUndefined();
    expect(String(secondAdd.params.dataUrl).startsWith('data:image/png;base64,')).toBe(true);

    // save_project writes bytes to disk and returns metadata only (no base64)
    const saveRes = await client.callTool({
      name: 'save_project',
      arguments: { savePath: savedZipPath },
    });
    expect(saveRes.isError).toBeFalsy();
    const writtenZip = await readFile(savedZipPath);
    expect(writtenZip.equals(fakeZipBytes)).toBe(true);
    const saveMetaText = (saveRes.content as Array<{ type: string; text?: string }>)[0]?.text ?? '';
    expect(saveMetaText).not.toContain(fakeZipBytes.toString('base64'));
    expect(JSON.parse(saveMetaText)).toMatchObject({
      savedTo: savedZipPath,
      format: 'v2-zip',
      byteLength: fakeZipBytes.byteLength,
      assetCount: 1,
    });

    // load_project via filePath
    const loadFileRes = await client.callTool({
      name: 'load_project',
      arguments: { filePath: v1JsonPath },
    });
    expect(loadFileRes.isError).toBeFalsy();
    const loadFileCall = studio.calls.find((c) => c.method === 'load_project')!;
    expect(typeof loadFileCall.params.fileBase64).toBe('string');

    // load_project via inline JSON object (backward compatible)
    const loadInlineRes = await client.callTool({
      name: 'load_project',
      arguments: { project: { version: 1, width: 256, height: 256, layers: [] } },
    });
    expect(loadInlineRes.isError).toBeFalsy();
  });

  it('supports large (>2 MB) WebSocket bridge payloads', async () => {
    const bridge = new StudioWsBridge({ port: 0 });
    const port = await bridge.start();
    const studio = await connectMockStudio(port, (_method, params) => ({
      receivedLen: typeof params.blob === 'string' ? params.blob.length : 0,
    }));
    closers.push(() => studio.close(), () => bridge.close());

    const bigPayload = 'A'.repeat(3 * 1024 * 1024); // 3 MB
    const res = await bridge.call<{ receivedLen: number }>('echo_big', { blob: bigPayload });
    expect(res.receivedLen).toBe(bigPayload.length);
  });
});
