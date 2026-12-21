import {
  createBlankProject,
  createImageLayer,
  serializeProject,
} from '@anaspect/ditherbox-engine';
import { strFromU8, strToU8, unzipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import {
  collectReferencedObjectUrls,
  detectProjectFormat,
  getManagedObjectUrlCount,
  loadProjectFromBytes,
  materializeProjectDataUrls,
  packProjectBundle,
  revokeUnusedObjectUrls,
} from '../projectBundle';

const SAMPLE_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const SAMPLE_PNG_BYTES = Uint8Array.from(atob(SAMPLE_PNG_BASE64), (c) => c.charCodeAt(0));
const SAMPLE_PNG_DATA_URL = `data:image/png;base64,${SAMPLE_PNG_BASE64}`;

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><rect width="16" height="16" fill="#ff5cc8"/></svg>';
const SAMPLE_SVG_DATA_URL = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(SAMPLE_SVG)}`;

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const digest = await crypto.subtle.digest('SHA-256', copy);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}

function readZipEntryCompressionMethods(zipBytes: Uint8Array): Map<string, number> {
  const methods = new Map<string, number>();
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  let offset = 0;

  while (offset + 30 <= zipBytes.byteLength) {
    const sig = view.getUint32(offset, true);
    if (sig !== 0x04034b50) break;
    const method = view.getUint16(offset + 8, true);
    const compSize = view.getUint32(offset + 18, true);
    const nameLen = view.getUint16(offset + 26, true);
    const extraLen = view.getUint16(offset + 28, true);
    const nameBytes = zipBytes.subarray(offset + 30, offset + 30 + nameLen);
    const name = strFromU8(nameBytes);
    methods.set(name, method);
    offset += 30 + nameLen + extraLen + compSize;
  }

  return methods;
}

describe('Project Format v2 (.ditherbox ZIP bundle) & backward compatibility', () => {
  afterEach(() => {
    revokeUnusedObjectUrls(new Set());
  });

  it('packs v2 ZIP with DEFLATE project.json, STORE binaries, zero base64, and SHA-256 deduplication', async () => {
    const proj = createBlankProject(1080, 1350, false);
    proj.name = 'Bundle Roundtrip';

    // Two layers referencing identical PNG bytes should deduplicate to one asset entry
    const imgA = createImageLayer(SAMPLE_PNG_DATA_URL, 'pixel-a.png', 1, 1, {
      name: 'Pixel A',
      fitMode: 'cover',
    });
    const imgB = createImageLayer(SAMPLE_PNG_DATA_URL, 'pixel-b.png', 1, 1, {
      name: 'Pixel B',
      fitMode: 'contain',
    });
    // Distinct SVG layer
    const svgLayer = createImageLayer(SAMPLE_SVG_DATA_URL, 'badge.svg', 16, 16, {
      name: 'Badge SVG',
      fitMode: 'original',
    });
    // Bitmap mask reusing the same PNG bytes should also deduplicate
    svgLayer.mask = {
      enabled: true,
      sourceType: 'bitmap',
      bitmap: {
        dataUrl: SAMPLE_PNG_DATA_URL,
        fileName: 'mask-pixel.png',
        naturalWidth: 1,
        naturalHeight: 1,
        fitMode: 'cover',
        transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
      },
      invert: false,
      feather: 0,
    };

    proj.layers = [imgA, imgB, svgLayer];

    const previewBytes = new Uint8Array(SAMPLE_PNG_BYTES);
    const packed = await packProjectBundle(proj, { previewPng: previewBytes });

    expect(packed.format).toBe('v2-zip');
    expect(packed.assetCount).toBe(2); // 1 deduplicated PNG + 1 SVG
    expect(detectProjectFormat(packed.bytes)).toBe('v2-zip');

    // Verify ZIP compression methods directly from local file headers
    const methods = readZipEntryCompressionMethods(packed.bytes);
    expect(methods.get('project.json')).toBe(8); // DEFLATE
    expect(methods.get('preview.png')).toBe(0); // STORE

    const pngHash = await sha256Hex(SAMPLE_PNG_BYTES);
    const svgHash = await sha256Hex(strToU8(SAMPLE_SVG));
    const expectedPngRef = `assets/${pngHash}.png`;
    const expectedSvgRef = `assets/${svgHash}.svg`;

    expect(methods.get(expectedPngRef)).toBe(0); // STORE
    expect(methods.get(expectedSvgRef)).toBe(0); // STORE

    // Verify project.json has version: 2 and zero inline base64 / data: URLs
    const unzipped = unzipSync(packed.bytes);
    const jsonText = strFromU8(unzipped['project.json']!);
    expect(jsonText).not.toContain('data:image/');
    expect(jsonText).not.toContain(SAMPLE_PNG_BASE64);

    const parsedJson = JSON.parse(jsonText);
    expect(parsedJson.version).toBe(2);
    expect(parsedJson.layers[0].assetRef).toBe(expectedPngRef);
    expect(parsedJson.layers[0].mimeType).toBe('image/png');
    expect(parsedJson.layers[0].dataUrl).toBeUndefined();
    expect(parsedJson.layers[0].fileName).toBe('pixel-a.png');
    expect(parsedJson.layers[0].naturalWidth).toBe(1);
    expect(parsedJson.layers[0].naturalHeight).toBe(1);
    expect(parsedJson.layers[1].assetRef).toBe(expectedPngRef);
    expect(parsedJson.layers[2].assetRef).toBe(expectedSvgRef);
    expect(parsedJson.layers[2].mask.bitmap.assetRef).toBe(expectedPngRef);

    // Unpack back into Studio-ready project with blob: URLs
    const loaded = loadProjectFromBytes(packed.bytes);
    expect(loaded.format).toBe('v2-zip');
    expect(loaded.assetCount).toBe(2);
    expect(loaded.createdObjectUrls).toHaveLength(2);
    expect(getManagedObjectUrlCount()).toBe(2);

    const rA = loaded.project.layers[0]!;
    const rB = loaded.project.layers[1]!;
    const rS = loaded.project.layers[2]!;
    expect(rA.kind === 'image' && rA.dataUrl.startsWith('blob:')).toBe(true);
    expect(rB.kind === 'image' && rA.kind === 'image' && rB.dataUrl === rA.dataUrl).toBe(true);
    expect(rS.kind === 'image' && rS.dataUrl.startsWith('blob:')).toBe(true);
    expect(rA.kind === 'image' && rS.mask?.bitmap?.dataUrl === rA.dataUrl).toBe(true);

    // Verify materializeProjectDataUrls restores self-contained data: URLs for v1/autosave
    const materialized = await materializeProjectDataUrls(loaded.project);
    const mA = materialized.layers[0]!;
    expect(mA.kind === 'image' && mA.dataUrl).toBe(SAMPLE_PNG_DATA_URL);
    expect(mA.kind === 'image' && mA.assetRef).toBeUndefined();

    // Verify unused object URL revocation
    const activeAfterDrop = collectReferencedObjectUrls([
      {
        ...loaded.project,
        layers: [rA],
      },
    ]);
    const revoked = revokeUnusedObjectUrls(activeAfterDrop);
    expect(revoked).toBe(1);
    expect(getManagedObjectUrlCount()).toBe(1);
  });

  it('auto-detects and loads legacy v1 .ditherbox.json (including UTF-8 BOM & leading whitespace)', () => {
    const v1Project = createBlankProject(800, 600, true);
    v1Project.name = 'Legacy V1 Poster';
    v1Project.layers = [createImageLayer(SAMPLE_PNG_DATA_URL, 'legacy.png', 1, 1)];
    const rawJson = `\uFEFF   \n${serializeProject(v1Project)}`;
    const fileBytes = strToU8(rawJson);

    expect(detectProjectFormat(fileBytes)).toBe('v1-json');

    const loaded = loadProjectFromBytes(fileBytes);
    expect(loaded.format).toBe('v1-json');
    expect(loaded.assetCount).toBe(0);
    expect(loaded.project.version).toBe(1);
    expect(loaded.project.name).toBe('Legacy V1 Poster');
    expect(loaded.project.layers).toHaveLength(1);
    const layer = loaded.project.layers[0]!;
    expect(layer.kind).toBe('image');
    if (layer.kind === 'image') {
      expect(layer.dataUrl).toBe(SAMPLE_PNG_DATA_URL);
      expect(layer.fileName).toBe('legacy.png');
    }
  });

  it('rejects unrecognized binary payloads cleanly', () => {
    const garbage = new Uint8Array([0xde, 0xad, 0xbe, 0xef]);
    expect(() => detectProjectFormat(garbage)).toThrow(/Unrecognized project format/i);
    expect(() => loadProjectFromBytes(garbage)).toThrow(/Unrecognized project format/i);
  });
});
