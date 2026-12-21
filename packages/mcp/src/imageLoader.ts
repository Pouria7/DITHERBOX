import { readFile, stat } from 'node:fs/promises';
import { basename, extname, resolve } from 'node:path';

export const MAX_IMAGE_BYTES = 25 * 1024 * 1024; // 25 MB

const EXT_TO_MIME: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.gif': 'image/gif',
  '.avif': 'image/avif',
};

const MIME_TO_EXT: Record<string, string> = {
  'image/png': '.png',
  'image/jpeg': '.jpg',
  'image/webp': '.webp',
  'image/svg+xml': '.svg',
  'image/gif': '.gif',
  'image/avif': '.avif',
};

const SUPPORTED_MIMES = new Set(Object.keys(MIME_TO_EXT));

export interface ImageSourceInput {
  filePath?: string;
  url?: string;
  dataUrl?: string;
  fileName?: string;
  name?: string;
}

export interface LoadedImageSource {
  dataUrl: string;
  mimeType: string;
  fileName: string;
  name: string;
  byteLength: number;
}

function readAscii(bytes: Uint8Array, start: number, length: number): string {
  const end = Math.min(bytes.length, start + length);
  let out = '';
  for (let i = start; i < end; i++) {
    out += String.fromCharCode(bytes[i]!);
  }
  return out;
}

function looksLikeSvg(bytes: Uint8Array): boolean {
  const sampleLen = Math.min(bytes.length, 1024);
  if (sampleLen === 0) return false;
  let text = Buffer.from(bytes.subarray(0, sampleLen)).toString('utf8');
  if (text.charCodeAt(0) === 0xfeff) {
    text = text.slice(1);
  }
  const trimmed = text.trimStart().toLowerCase();
  if (trimmed.startsWith('<svg')) return true;
  if ((trimmed.startsWith('<?xml') || trimmed.startsWith('<!--')) && trimmed.includes('<svg')) {
    return true;
  }
  return false;
}

export function detectImageMimeType(bytes: Uint8Array, fileNameOrUrl?: string): string | null {
  // Magic byte detection first
  if (bytes.length >= 8) {
    if (
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a
    ) {
      return 'image/png';
    }
  }

  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return 'image/jpeg';
  }

  if (
    bytes.length >= 12 &&
    readAscii(bytes, 0, 4) === 'RIFF' &&
    readAscii(bytes, 8, 4) === 'WEBP'
  ) {
    return 'image/webp';
  }

  if (bytes.length >= 6) {
    const sig6 = readAscii(bytes, 0, 6);
    if (sig6 === 'GIF87a' || sig6 === 'GIF89a') {
      return 'image/gif';
    }
  }

  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === 'ftyp') {
    const majorBrand = readAscii(bytes, 8, 4).toLowerCase();
    if (majorBrand === 'avif' || majorBrand === 'avis') {
      return 'image/avif';
    }
    const maxCompat = Math.min(bytes.length, 64);
    for (let offset = 16; offset + 4 <= maxCompat; offset += 4) {
      const brand = readAscii(bytes, offset, 4).toLowerCase();
      if (brand === 'avif' || brand === 'avis') {
        return 'image/avif';
      }
    }
  }

  if (looksLikeSvg(bytes)) {
    return 'image/svg+xml';
  }

  // Extension fallback
  if (fileNameOrUrl) {
    let cleanPath = fileNameOrUrl;
    try {
      if (/^https?:\/\//i.test(fileNameOrUrl)) {
        cleanPath = new URL(fileNameOrUrl).pathname;
      }
    } catch {
      // fall through
    }
    const ext = extname(cleanPath).toLowerCase();
    if (ext && EXT_TO_MIME[ext]) {
      return EXT_TO_MIME[ext]!;
    }
  }

  return null;
}

function defaultNameFromUrl(rawUrl: string, mimeType: string): string {
  try {
    const parsed = new URL(rawUrl);
    const base = basename(decodeURIComponent(parsed.pathname));
    if (base && base !== '/' && base !== '.') {
      return base;
    }
  } catch {
    // ignore
  }
  const ext = MIME_TO_EXT[mimeType] ?? '.png';
  return `remote-image${ext}`;
}

export async function loadImageSource(input: ImageSourceInput): Promise<LoadedImageSource> {
  const { filePath, url, dataUrl, fileName: explicitFileName, name: explicitName } = input;

  if (!filePath && !url && !dataUrl) {
    throw new Error('Image source required: provide one of "filePath", "url", or "dataUrl".');
  }

  if (filePath) {
    const resolved = resolve(filePath);
    let info;
    try {
      info = await stat(resolved);
    } catch (err) {
      const code = (err as NodeJS.ErrnoException)?.code;
      if (code === 'ENOENT') {
        throw new Error(`Image file not found: "${resolved}"`);
      }
      throw new Error(`Unable to access image file "${resolved}": ${err instanceof Error ? err.message : String(err)}`);
    }

    if (!info.isFile()) {
      throw new Error(`Image path is not a file: "${resolved}"`);
    }
    if (info.size === 0) {
      throw new Error(`Image file is empty: "${resolved}"`);
    }
    if (info.size > MAX_IMAGE_BYTES) {
      throw new Error(
        `Image file exceeds maximum size of ${MAX_IMAGE_BYTES / (1024 * 1024)} MB (${(info.size / (1024 * 1024)).toFixed(2)} MB): "${resolved}"`
      );
    }

    const buf = await readFile(resolved);
    const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const mimeType = detectImageMimeType(bytes, resolved);
    if (!mimeType || !SUPPORTED_MIMES.has(mimeType)) {
      throw new Error(
        `Unsupported image format for "${resolved}". Supported formats: PNG, JPEG, WebP, SVG, GIF, AVIF.`
      );
    }

    const baseName = basename(resolved);
    const fileName = explicitFileName?.trim() || baseName;
    const name = explicitName?.trim() || fileName;
    return {
      dataUrl: `data:${mimeType};base64,${buf.toString('base64')}`,
      mimeType,
      fileName,
      name,
      byteLength: buf.byteLength,
    };
  }

  if (url) {
    let parsedUrl: URL;
    try {
      parsedUrl = new URL(url);
    } catch {
      throw new Error(`Invalid image URL: "${url}"`);
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      throw new Error(`Unsupported URL protocol "${parsedUrl.protocol}". Only http:// and https:// are allowed.`);
    }

    const res = await fetch(parsedUrl.toString());
    if (!res.ok) {
      throw new Error(`Failed to fetch image from "${url}": HTTP ${res.status} ${res.statusText}`);
    }

    const contentLengthHeader = res.headers.get('content-length');
    if (contentLengthHeader) {
      const declaredSize = Number.parseInt(contentLengthHeader, 10);
      if (Number.isFinite(declaredSize) && declaredSize > MAX_IMAGE_BYTES) {
        throw new Error(
          `Remote image exceeds maximum size of ${MAX_IMAGE_BYTES / (1024 * 1024)} MB: "${url}"`
        );
      }
    }

    const arrayBuf = await res.arrayBuffer();
    if (arrayBuf.byteLength === 0) {
      throw new Error(`Remote image response is empty: "${url}"`);
    }
    if (arrayBuf.byteLength > MAX_IMAGE_BYTES) {
      throw new Error(
        `Remote image exceeds maximum size of ${MAX_IMAGE_BYTES / (1024 * 1024)} MB (${(arrayBuf.byteLength / (1024 * 1024)).toFixed(2)} MB): "${url}"`
      );
    }

    const buf = Buffer.from(arrayBuf);
    const bytes = new Uint8Array(buf.buffer, buf.byteOffset, buf.byteLength);
    const headerMime = res.headers.get('content-type')?.split(';')[0]?.trim().toLowerCase();
    const detected =
      detectImageMimeType(bytes, parsedUrl.toString()) ??
      (headerMime === 'image/jpg' ? 'image/jpeg' : headerMime && SUPPORTED_MIMES.has(headerMime) ? headerMime : null);

    if (!detected || !SUPPORTED_MIMES.has(detected)) {
      throw new Error(
        `Unsupported image format fetched from "${url}" (content-type: "${headerMime ?? 'unknown'}").`
      );
    }

    const derivedName = defaultNameFromUrl(parsedUrl.toString(), detected);
    const fileName = explicitFileName?.trim() || derivedName;
    const name = explicitName?.trim() || fileName;

    return {
      dataUrl: `data:${detected};base64,${buf.toString('base64')}`,
      mimeType: detected,
      fileName,
      name,
      byteLength: buf.byteLength,
    };
  }

  // dataUrl fallback
  const trimmed = dataUrl!.trim();
  if (!trimmed.startsWith('data:image/')) {
    throw new Error('Invalid "dataUrl": expected a "data:image/...;base64,..." URL.');
  }
  const commaIdx = trimmed.indexOf(',');
  if (commaIdx === -1) {
    throw new Error('Invalid "dataUrl": missing comma separator.');
  }
  const header = trimmed.slice(5, commaIdx);
  const payload = trimmed.slice(commaIdx + 1);
  const headerParts = header.split(';').map((p) => p.trim());
  const rawMime = headerParts[0]?.toLowerCase() ?? 'image/png';
  const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  if (!SUPPORTED_MIMES.has(normalizedMime)) {
    throw new Error(
      `Unsupported image MIME type "${rawMime}" in dataUrl. Supported: PNG, JPEG, WebP, SVG, GIF, AVIF.`
    );
  }

  const isBase64 = headerParts.some((p) => p.toLowerCase() === 'base64');
  let byteLength: number;
  if (isBase64) {
    const cleanLen = payload.replace(/\s+/g, '').length;
    const padding = payload.endsWith('==') ? 2 : payload.endsWith('=') ? 1 : 0;
    byteLength = Math.max(0, Math.floor((cleanLen * 3) / 4) - padding);
  } else {
    byteLength = Buffer.byteLength(payload, 'utf8');
  }

  if (byteLength > MAX_IMAGE_BYTES) {
    throw new Error(
      `Inline dataUrl image exceeds maximum size of ${MAX_IMAGE_BYTES / (1024 * 1024)} MB.`
    );
  }

  const ext = MIME_TO_EXT[normalizedMime] ?? '.png';
  const fileName = explicitFileName?.trim() || `inline-image${ext}`;
  const name = explicitName?.trim() || fileName;

  return {
    dataUrl: trimmed,
    mimeType: normalizedMime,
    fileName,
    name,
    byteLength,
  };
}
