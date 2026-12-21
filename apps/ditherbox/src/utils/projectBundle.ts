import {
  parseAndValidateProject,
  type Layer,
  type MaskBitmapConfig,
  type ProjectData,
} from '@anaspect/ditherbox-engine';
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';

export type ProjectBundleFormat = 'v2-zip' | 'v1-json';

export interface PackProjectBundleOptions {
  previewPng?: Uint8Array | null;
}

export interface PackedProjectBundle {
  bytes: Uint8Array;
  assetCount: number;
  format: 'v2-zip';
}

export interface LoadedProjectBundle {
  project: ProjectData;
  format: ProjectBundleFormat;
  assetCount: number;
  createdObjectUrls: string[];
}

interface ManagedAssetEntry {
  bytes: Uint8Array;
  mimeType: string;
}

const MIME_TO_EXT: Record<string, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/webp': 'webp',
  'image/svg+xml': 'svg',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  gif: 'image/gif',
  avif: 'image/avif',
};

const managedObjectUrls = new Map<string, ManagedAssetEntry>();

function toArrayBufferCopy(bytes: Uint8Array): Uint8Array<ArrayBuffer> {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy;
}

export function detectProjectFormat(bytes: Uint8Array): ProjectBundleFormat {
  if (bytes.byteLength === 0) {
    throw new Error('Project file is empty.');
  }

  // PK\x03\x04 -> ZIP archive (v2 .ditherbox)
  if (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04
  ) {
    return 'v2-zip';
  }

  // Skip optional UTF-8 BOM and ASCII whitespace
  let idx = 0;
  if (
    bytes.byteLength >= 3 &&
    bytes[0] === 0xef &&
    bytes[1] === 0xbb &&
    bytes[2] === 0xbf
  ) {
    idx = 3;
  }
  while (idx < bytes.byteLength) {
    const b = bytes[idx]!;
    if (b === 0x20 || b === 0x09 || b === 0x0a || b === 0x0d) {
      idx++;
      continue;
    }
    if (b === 0x7b) {
      // '{' -> JSON (legacy v1 .ditherbox.json)
      return 'v1-json';
    }
    break;
  }

  throw new Error('Unrecognized project format. Expected a .ditherbox ZIP bundle or .ditherbox.json file.');
}

function extensionForMime(mimeType: string, fallbackFileName?: string): string {
  const normalized = mimeType.toLowerCase().split(';')[0]!.trim();
  const mapped = MIME_TO_EXT[normalized];
  if (mapped) return mapped;
  if (fallbackFileName) {
    const m = fallbackFileName.toLowerCase().match(/\.([a-z0-9]+)$/);
    if (m && m[1] && m[1] in EXT_TO_MIME) {
      return m[1] === 'jpeg' ? 'jpg' : m[1];
    }
  }
  return 'bin';
}

function mimeForAssetPath(assetPath: string): string {
  const m = assetPath.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (m && m[1] && EXT_TO_MIME[m[1]]) {
    return EXT_TO_MIME[m[1]]!;
  }
  return 'application/octet-stream';
}

async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const cryptoObj = globalThis.crypto;
  if (!cryptoObj?.subtle) {
    throw new Error('Web Crypto SubtleCrypto API is unavailable for SHA-256 hashing.');
  }
  const digest = await cryptoObj.subtle.digest('SHA-256', toArrayBufferCopy(bytes));
  const arr = new Uint8Array(digest);
  let hex = '';
  for (let i = 0; i < arr.length; i++) {
    hex += arr[i]!.toString(16).padStart(2, '0');
  }
  return hex;
}

function bytesToBase64(bytes: Uint8Array): string {
  const chunkSize = 0x4000;
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    let chunkStr = '';
    for (let j = 0; j < slice.length; j++) {
      chunkStr += String.fromCharCode(slice[j]!);
    }
    parts.push(chunkStr);
  }
  return btoa(parts.join(''));
}

function base64ToBytes(base64: string): Uint8Array {
  const cleaned = base64.replace(/\s+/g, '');
  const bin = atob(cleaned);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function parseDataUrl(dataUrl: string): ManagedAssetEntry {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid data URL (missing comma separator).');
  }
  const header = dataUrl.slice(5, commaIdx);
  const payload = dataUrl.slice(commaIdx + 1);
  const parts = header.split(';').map((p) => p.trim()).filter(Boolean);
  const isBase64 = parts.some((p) => p.toLowerCase() === 'base64');
  const rawMime = parts[0] && parts[0].includes('/') ? parts[0].toLowerCase() : 'application/octet-stream';

  if (isBase64) {
    return {
      bytes: base64ToBytes(payload),
      mimeType: rawMime,
    };
  }

  let decoded: string;
  try {
    decoded = decodeURIComponent(payload);
  } catch {
    decoded = payload;
  }
  return {
    bytes: strToU8(decoded),
    mimeType: rawMime,
  };
}

function bytesToDataUrl(bytes: Uint8Array, mimeType: string): string {
  const cleanMime = mimeType.split(';')[0]!.trim() || 'application/octet-stream';
  return `data:${cleanMime};base64,${bytesToBase64(bytes)}`;
}

async function resolveAssetEntry(
  src: string,
  hintMimeType?: string
): Promise<ManagedAssetEntry> {
  if (src.startsWith('blob:')) {
    const cached = managedObjectUrls.get(src);
    if (cached) {
      return {
        bytes: cached.bytes,
        mimeType: hintMimeType || cached.mimeType,
      };
    }
  }

  if (src.startsWith('data:')) {
    const parsed = parseDataUrl(src);
    return {
      bytes: parsed.bytes,
      mimeType:
        hintMimeType ||
        (parsed.mimeType !== 'application/octet-stream' ? parsed.mimeType : 'image/png'),
    };
  }

  const res = await fetch(src);
  if (!res.ok) {
    throw new Error(`Failed to read asset (${res.status}): ${src.slice(0, 80)}`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  const contentType = res.headers.get('content-type')?.split(';')[0]?.trim();
  return {
    bytes: buf,
    mimeType: hintMimeType || contentType || 'application/octet-stream',
  };
}

function walkLayers(layers: Layer[], visit: (layer: Layer) => Promise<void> | void): Promise<void> {
  const chain = async () => {
    for (const layer of layers) {
      await visit(layer);
      if (layer.kind === 'group') {
        await walkLayers(layer.children, visit);
      }
    }
  };
  return chain();
}

function walkLayersSync(layers: Layer[], visit: (layer: Layer) => void): void {
  for (const layer of layers) {
    visit(layer);
    if (layer.kind === 'group') {
      walkLayersSync(layer.children, visit);
    }
  }
}

export function collectReferencedObjectUrls(projects: Iterable<ProjectData>): Set<string> {
  const active = new Set<string>();
  for (const proj of projects) {
    if (!proj || !Array.isArray(proj.layers)) continue;
    walkLayersSync(proj.layers, (layer) => {
      if (layer.kind === 'image' && layer.dataUrl?.startsWith('blob:')) {
        active.add(layer.dataUrl);
      }
      if (layer.mask?.bitmap?.dataUrl?.startsWith('blob:')) {
        active.add(layer.mask.bitmap.dataUrl);
      }
    });
  }
  return active;
}

export function revokeUnusedObjectUrls(activeUrls: Set<string>): number {
  let revoked = 0;
  for (const url of Array.from(managedObjectUrls.keys())) {
    if (!activeUrls.has(url)) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore environments where URL.revokeObjectURL may be unavailable
      }
      managedObjectUrls.delete(url);
      revoked++;
    }
  }
  return revoked;
}

export function getManagedObjectUrlCount(): number {
  return managedObjectUrls.size;
}

export async function materializeProjectDataUrls(projectData: ProjectData): Promise<ProjectData> {
  const cloned = structuredClone(projectData);

  const materializeBitmap = async (target: {
    dataUrl?: string;
    assetRef?: string;
    mimeType?: string;
    fileName?: string;
  }) => {
    if (!target.dataUrl || !target.dataUrl.startsWith('blob:')) {
      return;
    }
    const entry = await resolveAssetEntry(target.dataUrl, target.mimeType);
    const mime =
      entry.mimeType && entry.mimeType !== 'application/octet-stream'
        ? entry.mimeType
        : mimeForAssetPath(target.assetRef || target.fileName || '');
    target.dataUrl = bytesToDataUrl(entry.bytes, mime);
    target.mimeType = mime;
    delete target.assetRef;
  };

  await walkLayers(cloned.layers, async (layer) => {
    if (layer.kind === 'image') {
      await materializeBitmap(layer);
    }
    if (layer.mask?.bitmap) {
      await materializeBitmap(layer.mask.bitmap);
    }
  });

  return cloned;
}

export async function packProjectBundle(
  projectData: ProjectData,
  options: PackProjectBundleOptions = {}
): Promise<PackedProjectBundle> {
  const cloned = structuredClone(projectData);
  cloned.version = 2;

  const assetsMap = new Map<string, Uint8Array>();

  const externalizeAsset = async (
    target: {
      dataUrl?: string;
      assetRef?: string;
      mimeType?: string;
      fileName: string;
    }
  ) => {
    const src = target.dataUrl;
    if (!src) return;

    const entry = await resolveAssetEntry(src, target.mimeType);
    const mime =
      entry.mimeType && entry.mimeType !== 'application/octet-stream'
        ? entry.mimeType
        : mimeForAssetPath(target.assetRef || target.fileName || '');
    const hash = await sha256Hex(entry.bytes);
    const ext = extensionForMime(mime, target.fileName);
    const assetRef = `assets/${hash}.${ext}`;

    if (!assetsMap.has(assetRef)) {
      assetsMap.set(assetRef, entry.bytes);
    }

    target.assetRef = assetRef;
    target.mimeType = mime;
    delete target.dataUrl;
  };

  await walkLayers(cloned.layers, async (layer) => {
    if (layer.kind === 'image') {
      await externalizeAsset(layer);
    }
    if (layer.mask?.bitmap) {
      await externalizeAsset(layer.mask.bitmap as MaskBitmapConfig);
    }
  });

  const zipEntries: Zippable = {
    'project.json': [strToU8(JSON.stringify(cloned, null, 2)), { level: 6 }],
  };

  if (options.previewPng && options.previewPng.byteLength > 0) {
    zipEntries['preview.png'] = [options.previewPng, { level: 0 }];
  }

  for (const [assetRef, assetBytes] of assetsMap.entries()) {
    zipEntries[assetRef] = [assetBytes, { level: 0 }];
  }

  const zipBytes = zipSync(zipEntries);
  return {
    bytes: zipBytes,
    assetCount: assetsMap.size,
    format: 'v2-zip',
  };
}

export function unpackProjectBundle(bytes: Uint8Array): LoadedProjectBundle {
  const archive = unzipSync(bytes);
  const projectJsonBytes = archive['project.json'];
  if (!projectJsonBytes) {
    throw new Error('Invalid .ditherbox bundle: missing project.json entry.');
  }

  const projectJsonText = strFromU8(projectJsonBytes);
  const project = parseAndValidateProject(projectJsonText);

  const refToObjectUrl = new Map<string, string>();
  const createdObjectUrls: string[] = [];

  const hydrateTarget = (target: {
    dataUrl: string;
    assetRef?: string;
    mimeType?: string;
    fileName: string;
  }) => {
    const assetRef = target.assetRef;
    if (!assetRef) return;

    const existingUrl = refToObjectUrl.get(assetRef);
    if (existingUrl) {
      target.dataUrl = existingUrl;
      if (!target.mimeType) {
        target.mimeType = mimeForAssetPath(assetRef);
      }
      return;
    }

    const assetBytes = archive[assetRef];
    if (!assetBytes) {
      throw new Error(`Invalid .ditherbox bundle: missing asset "${assetRef}".`);
    }

    const mimeType = target.mimeType || mimeForAssetPath(assetRef);
    const copy = toArrayBufferCopy(assetBytes);
    const blob = new Blob([copy], { type: mimeType });
    const objectUrl = URL.createObjectURL(blob);

    managedObjectUrls.set(objectUrl, { bytes: copy, mimeType });
    refToObjectUrl.set(assetRef, objectUrl);
    createdObjectUrls.push(objectUrl);

    target.dataUrl = objectUrl;
    target.mimeType = mimeType;
  };

  walkLayersSync(project.layers, (layer) => {
    if (layer.kind === 'image') {
      hydrateTarget(layer);
    }
    if (layer.mask?.bitmap) {
      hydrateTarget(layer.mask.bitmap);
    }
  });

  return {
    project,
    format: 'v2-zip',
    assetCount: refToObjectUrl.size,
    createdObjectUrls,
  };
}

export function loadProjectFromBytes(bytes: Uint8Array): LoadedProjectBundle {
  const format = detectProjectFormat(bytes);
  if (format === 'v2-zip') {
    return unpackProjectBundle(bytes);
  }

  let text = strFromU8(bytes);
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  const project = parseAndValidateProject(text);
  return {
    project,
    format: 'v1-json',
    assetCount: 0,
    createdObjectUrls: [],
  };
}
