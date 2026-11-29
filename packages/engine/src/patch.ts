import type { ProjectData } from './types/project';
import { normalizeProjectData } from './utils/serialization';

export type PatchOp =
  | { op: 'add'; path: string; value: unknown }
  | { op: 'remove'; path: string }
  | { op: 'replace'; path: string; value: unknown }
  | { op: 'move'; from: string; path: string };

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const PATH_CACHE = new Map<string, string[]>();

export function parsePathSegments(path: string): string[] {
  const cached = PATH_CACHE.get(path);
  if (cached) return cached;

  const trimmed = path.trim();
  if (!trimmed || trimmed === '/') {
    return [];
  }

  let segments: string[];
  if (trimmed.startsWith('/')) {
    segments = trimmed
      .slice(1)
      .split('/')
      .map((s) => s.replace(/~1/g, '/').replace(/~0/g, '~'));
  } else {
    segments = trimmed.split('.');
  }

  if (segments.some((s) => s.length === 0 || FORBIDDEN_KEYS.has(s))) {
    throw new Error(`Invalid path: "${path}"`);
  }

  if (PATH_CACHE.size < 512) {
    PATH_CACHE.set(path, segments);
  }
  return segments;
}

function resolveArrayIndex(arr: unknown[], segment: string, allowAppend: boolean): number {
  if (segment === '-') {
    if (!allowAppend) {
      throw new Error('Append token "-" is only valid as the final segment of an "add" operation.');
    }
    return arr.length;
  }
  if (segment.startsWith('#')) {
    const id = segment.slice(1);
    const idx = arr.findIndex(
      (item) => typeof item === 'object' && item !== null && (item as { id?: unknown }).id === id
    );
    if (idx === -1) {
      throw new Error(`Could not find item with id "${id}" in array.`);
    }
    return idx;
  }
  if (/^\d+$/.test(segment)) {
    const idx = parseInt(segment, 10);
    const max = allowAppend ? arr.length : arr.length - 1;
    if (idx < 0 || idx > max) {
      throw new Error(`Array index ${idx} out of bounds (length ${arr.length}).`);
    }
    return idx;
  }
  throw new Error(`Expected array index or #id, got "${segment}".`);
}

function resolveParentContainer(
  root: unknown,
  segments: string[]
): { parent: unknown; lastSeg: string } {
  if (segments.length === 0) {
    throw new Error('Operation path cannot be empty.');
  }
  let cursor: unknown = root;
  for (let i = 0; i < segments.length - 1; i++) {
    const seg = segments[i]!;
    if (Array.isArray(cursor)) {
      const idx = resolveArrayIndex(cursor, seg, false);
      cursor = cursor[idx];
    } else if (typeof cursor === 'object' && cursor !== null) {
      cursor = (cursor as Record<string, unknown>)[seg];
    } else {
      throw new Error(`Cannot traverse segment "${seg}" on primitive value.`);
    }
    if (cursor === undefined || cursor === null) {
      throw new Error(`Missing container at segment "${seg}".`);
    }
  }
  return { parent: cursor, lastSeg: segments[segments.length - 1]! };
}

export function getAtPath<T = unknown>(root: unknown, path?: string): T {
  if (!path || path.trim() === '' || path.trim() === '/') {
    return root as T;
  }
  const segments = parsePathSegments(path);
  let cursor: unknown = root;
  for (const seg of segments) {
    if (Array.isArray(cursor)) {
      const idx = resolveArrayIndex(cursor, seg, false);
      cursor = cursor[idx];
    } else if (typeof cursor === 'object' && cursor !== null) {
      cursor = (cursor as Record<string, unknown>)[seg];
    } else {
      return undefined as T;
    }
  }
  return cursor as T;
}

/**
 * Zero-clone fast path for high-frequency parameter updates (e.g., audio-reactive streams).
 */
export function setLeafAtPathFast(root: ProjectData, path: string, value: unknown): void {
  const segments = parsePathSegments(path);
  const { parent, lastSeg } = resolveParentContainer(root, segments);

  if (Array.isArray(parent)) {
    const idx = resolveArrayIndex(parent, lastSeg, false);
    parent[idx] = value;
  } else if (typeof parent === 'object' && parent !== null) {
    (parent as Record<string, unknown>)[lastSeg] = value;
  } else {
    throw new Error(`Cannot set property "${lastSeg}" on non-object parent.`);
  }
}

function applySingleOp(root: Record<string, unknown>, op: PatchOp): void {
  const segments = parsePathSegments(op.path);
  const { parent, lastSeg } = resolveParentContainer(root, segments);

  if (op.op === 'replace') {
    if (Array.isArray(parent)) {
      const idx = resolveArrayIndex(parent, lastSeg, false);
      parent[idx] = structuredClone(op.value);
    } else if (typeof parent === 'object' && parent !== null) {
      (parent as Record<string, unknown>)[lastSeg] = structuredClone(op.value);
    } else {
      throw new Error(`Cannot replace "${op.path}": parent is not a container.`);
    }
    return;
  }

  if (op.op === 'add') {
    const val = structuredClone(op.value);
    if (Array.isArray(parent)) {
      const idx = resolveArrayIndex(parent, lastSeg, true);
      parent.splice(idx, 0, val);
    } else if (typeof parent === 'object' && parent !== null) {
      (parent as Record<string, unknown>)[lastSeg] = val;
    } else {
      throw new Error(`Cannot add at "${op.path}": parent is not a container.`);
    }
    return;
  }

  if (op.op === 'remove') {
    if (Array.isArray(parent)) {
      const idx = resolveArrayIndex(parent, lastSeg, false);
      parent.splice(idx, 1);
    } else if (typeof parent === 'object' && parent !== null) {
      const rec = parent as Record<string, unknown>;
      if (!(lastSeg in rec)) {
        throw new Error(`Cannot remove missing key "${lastSeg}" at "${op.path}".`);
      }
      delete rec[lastSeg];
    } else {
      throw new Error(`Cannot remove "${op.path}": parent is not a container.`);
    }
    return;
  }

  if (op.op === 'move') {
    const fromSegments = parsePathSegments(op.from);
    const { parent: fromParent, lastSeg: fromSeg } = resolveParentContainer(root, fromSegments);
    let movedValue: unknown;
    if (Array.isArray(fromParent)) {
      const fromIdx = resolveArrayIndex(fromParent, fromSeg, false);
      movedValue = fromParent.splice(fromIdx, 1)[0];
    } else if (typeof fromParent === 'object' && fromParent !== null) {
      const rec = fromParent as Record<string, unknown>;
      if (!(fromSeg in rec)) {
        throw new Error(`Cannot move missing source key "${op.from}".`);
      }
      movedValue = rec[fromSeg];
      delete rec[fromSeg];
    } else {
      throw new Error(`Cannot move from "${op.from}": parent is not a container.`);
    }

    // Re-resolve destination in case `from` and `path` shared the same array
    const { parent: destParent, lastSeg: destSeg } = resolveParentContainer(root, segments);
    if (Array.isArray(destParent)) {
      const destIdx = resolveArrayIndex(destParent, destSeg, true);
      destParent.splice(destIdx, 0, movedValue);
    } else if (typeof destParent === 'object' && destParent !== null) {
      (destParent as Record<string, unknown>)[destSeg] = movedValue;
    } else {
      throw new Error(`Cannot move to "${op.path}": destination parent is not a container.`);
    }
    return;
  }

  throw new Error(`Unsupported patch operation: ${String((op as { op?: unknown }).op)}`);
}

function assertUniqueLayerIds(layers: ProjectData['layers'], seen = new Set<string>()): void {
  for (const l of layers) {
    if (seen.has(l.id)) {
      throw new Error(`Duplicate layer id "${l.id}" after patch.`);
    }
    seen.add(l.id);
    if (l.kind === 'group') {
      assertUniqueLayerIds(l.children, seen);
    }
  }
}

/**
 * Validates and applies a batch of RFC 6902 patch ops atomically (with #id support).
 * If any operation fails validation, the existing project state remains untouched.
 */
export function applyPatchOpsAtomic(current: ProjectData, ops: PatchOp[]): ProjectData {
  if (ops.length === 0) return current;
  const working = structuredClone(current) as unknown as Record<string, unknown>;
  for (const op of ops) {
    applySingleOp(working, op);
  }
  const normalized = normalizeProjectData(working);
  assertUniqueLayerIds(normalized.layers);
  return normalized;
}
