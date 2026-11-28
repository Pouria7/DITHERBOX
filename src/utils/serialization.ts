import { defaultTransform } from '../layers/defaults';
import type { BlendMode, Layer, ProjectData } from '../types/project';

const VALID_LAYER_KINDS = new Set([
  'generator',
  'text',
  'image',
  'shape',
  'adjustment',
  'group',
]);

const VALID_BLENDS = new Set<BlendMode>([
  'normal',
  'multiply',
  'screen',
  'overlay',
  'darken',
  'lighten',
  'color-dodge',
  'color-burn',
  'hard-light',
  'soft-light',
  'difference',
  'exclusion',
  'hue',
  'saturation',
  'color',
  'luminosity',
  'add',
]);

function normalizeLayer(raw: unknown): Layer {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid layer entry in project JSON');
  }
  const obj = raw as Record<string, unknown>;
  if (typeof obj.kind !== 'string' || !VALID_LAYER_KINDS.has(obj.kind)) {
    throw new Error(`Unsupported layer kind: ${String(obj.kind)}`);
  }
  if (typeof obj.id !== 'string' || typeof obj.name !== 'string') {
    throw new Error('Layer missing id or name');
  }
  const copy = structuredClone(obj) as unknown as Layer;
  copy.visible = typeof obj.visible === 'boolean' ? obj.visible : true;
  copy.locked = typeof obj.locked === 'boolean' ? obj.locked : false;
  copy.opacity = typeof obj.opacity === 'number' ? Math.max(0, Math.min(1, obj.opacity)) : 1;
  copy.blendMode =
    typeof obj.blendMode === 'string' && VALID_BLENDS.has(obj.blendMode as BlendMode)
      ? (obj.blendMode as BlendMode)
      : 'normal';
  copy.transform =
    obj.transform && typeof obj.transform === 'object'
      ? { ...defaultTransform(), ...(obj.transform as object) }
      : defaultTransform();
  copy.effects = Array.isArray(obj.effects) ? structuredClone(obj.effects) : [];

  if (copy.kind === 'group') {
    copy.children = Array.isArray(obj.children) ? obj.children.map(normalizeLayer) : [];
  }
  return copy;
}

export function serializeProject(projectData: ProjectData): string {
  return JSON.stringify(projectData, null, 2);
}

export function parseAndValidateProject(rawJson: string): ProjectData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Project file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Project JSON must be an object.');
  }
  const obj = parsed as Record<string, unknown>;
  const width = typeof obj.width === 'number' ? Math.round(obj.width) : 0;
  const height = typeof obj.height === 'number' ? Math.round(obj.height) : 0;
  if (width < 64 || width > 4096 || height < 64 || height > 4096) {
    throw new Error('Project canvas dimensions must be between 64 and 4096 pixels.');
  }
  if (!Array.isArray(obj.layers)) {
    throw new Error('Project JSON missing layers array.');
  }

  return {
    version: typeof obj.version === 'number' ? obj.version : 1,
    id: typeof obj.id === 'string' ? obj.id : `proj-${Date.now()}`,
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name : 'Imported Project',
    width,
    height,
    backgroundColor: typeof obj.backgroundColor === 'string' ? obj.backgroundColor : '#111111',
    transparentBackground: Boolean(obj.transparentBackground),
    layers: obj.layers.map(normalizeLayer),
    globalEffects: Array.isArray(obj.globalEffects) ? structuredClone(obj.globalEffects) : [],
  };
}
