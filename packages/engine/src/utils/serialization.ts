import type { GradientStop } from '../effects/types';
import {
  createDefaultLayerFillGradient,
  createDefaultMaskShape,
  defaultTransform,
} from '../layers/defaults';
import type {
  BlendMode,
  Layer,
  LayerFillGradient,
  MaskConfig,
  ProjectData,
} from '../types/project';

const VALID_MASK_SOURCES = new Set<MaskConfig['sourceType']>([
  'shape',
  'bitmap',
  'layer',
  'generator',
]);

const VALID_LAYER_KINDS = new Set([
  'generator',
  'text',
  'image',
  'shape',
  'adjustment',
  'html',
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

export function normalizeLayerFillGradient(
  raw: unknown,
  fallbackStartColor: string,
  fallbackEndColor = '#FF5CC8'
): LayerFillGradient {
  const def = createDefaultLayerFillGradient(fallbackStartColor, fallbackEndColor);
  if (!raw || typeof raw !== 'object') {
    return def;
  }
  const g = raw as Record<string, unknown>;
  const kind = g.kind === 'radial' ? 'radial' : 'linear';

  const stops: GradientStop[] = [];
  if (Array.isArray(g.stops)) {
    for (const item of g.stops) {
      if (!item || typeof item !== 'object') continue;
      const st = item as Record<string, unknown>;
      const color = typeof st.color === 'string' ? st.color.trim() : '';
      if (!color) continue;
      const rawPos = typeof st.pos === 'number' && Number.isFinite(st.pos) ? st.pos : 0;
      stops.push({
        pos: Math.max(0, Math.min(1, rawPos)),
        color,
      });
    }
  }

  const rawAngle = typeof g.angle === 'number' && Number.isFinite(g.angle) ? g.angle : def.angle;
  const angle = ((rawAngle % 360) + 360) % 360;

  let center = def.center!;
  if (g.center && typeof g.center === 'object') {
    const cObj = g.center as Record<string, unknown>;
    const cx = typeof cObj.x === 'number' && Number.isFinite(cObj.x) ? cObj.x : 0.5;
    const cy = typeof cObj.y === 'number' && Number.isFinite(cObj.y) ? cObj.y : 0.5;
    center = {
      x: Math.max(0, Math.min(1, cx)),
      y: Math.max(0, Math.min(1, cy)),
    };
  }

  const rawRadius = typeof g.radius === 'number' && Number.isFinite(g.radius) ? g.radius : 0.65;
  const radius = Math.max(0.1, Math.min(2.0, rawRadius));

  return {
    kind,
    stops: stops.length >= 2 ? stops : def.stops,
    angle,
    center,
    radius,
  };
}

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
  if (typeof obj.invertGroupMask === 'boolean') {
    copy.invertGroupMask = obj.invertGroupMask;
  } else {
    delete copy.invertGroupMask;
  }

  if (obj.mask && typeof obj.mask === 'object') {
    const rawMask = obj.mask as Record<string, unknown>;
    const sourceType =
      typeof rawMask.sourceType === 'string' &&
      VALID_MASK_SOURCES.has(rawMask.sourceType as MaskConfig['sourceType'])
        ? (rawMask.sourceType as MaskConfig['sourceType'])
        : 'generator';
    const normMask: MaskConfig = {
      enabled: typeof rawMask.enabled === 'boolean' ? rawMask.enabled : true,
      sourceType,
      invert: Boolean(rawMask.invert),
      feather:
        typeof rawMask.feather === 'number' && Number.isFinite(rawMask.feather)
          ? Math.max(0, rawMask.feather)
          : 0,
    };
    if (typeof rawMask.sourceLayerId === 'string') {
      normMask.sourceLayerId = rawMask.sourceLayerId;
    }
    if (typeof rawMask.generatorKind === 'string') {
      normMask.generatorKind = rawMask.generatorKind as MaskConfig['generatorKind'];
    }
    if (rawMask.generatorParams && typeof rawMask.generatorParams === 'object') {
      normMask.generatorParams = structuredClone(
        rawMask.generatorParams
      ) as MaskConfig['generatorParams'];
    }
    if (rawMask.shape && typeof rawMask.shape === 'object') {
      const defShape = createDefaultMaskShape();
      const sObj = rawMask.shape as Record<string, unknown>;
      normMask.shape = {
        ...defShape,
        ...(sObj as object),
        transform:
          sObj.transform && typeof sObj.transform === 'object'
            ? { ...defaultTransform(), ...(sObj.transform as object) }
            : defaultTransform(),
      };
    }
    if (rawMask.bitmap && typeof rawMask.bitmap === 'object') {
      const bObj = rawMask.bitmap as Record<string, unknown>;
      normMask.bitmap = {
        dataUrl: typeof bObj.dataUrl === 'string' ? bObj.dataUrl : '',
        fileName: typeof bObj.fileName === 'string' ? bObj.fileName : 'mask.png',
        naturalWidth:
          typeof bObj.naturalWidth === 'number' && bObj.naturalWidth > 0
            ? bObj.naturalWidth
            : 1024,
        naturalHeight:
          typeof bObj.naturalHeight === 'number' && bObj.naturalHeight > 0
            ? bObj.naturalHeight
            : 1024,
        fitMode:
          bObj.fitMode === 'cover' || bObj.fitMode === 'stretch' || bObj.fitMode === 'original'
            ? bObj.fitMode
            : 'contain',
        transform:
          bObj.transform && typeof bObj.transform === 'object'
            ? { ...defaultTransform(), ...(bObj.transform as object) }
            : defaultTransform(),
      };
      if (typeof bObj.assetRef === 'string' && bObj.assetRef.trim()) {
        normMask.bitmap.assetRef = bObj.assetRef.trim();
      }
      if (typeof bObj.mimeType === 'string' && bObj.mimeType.trim()) {
        normMask.bitmap.mimeType = bObj.mimeType.trim();
      }
    }
    copy.mask = normMask;
  } else {
    delete copy.mask;
  }

  if (copy.kind === 'shape' || copy.kind === 'text') {
    const baseColor = copy.kind === 'shape' ? copy.fillColor : copy.color;
    const altColor = baseColor.toLowerCase() === '#ff5cc8' ? '#111111' : '#FF5CC8';
    const hasGradientObj = Boolean(obj.fillGradient && typeof obj.fillGradient === 'object');

    if (obj.fillType === 'gradient') {
      copy.fillType = 'gradient';
      copy.fillGradient = normalizeLayerFillGradient(obj.fillGradient, baseColor, altColor);
    } else if (obj.fillType === 'solid') {
      copy.fillType = 'solid';
      if (hasGradientObj) {
        copy.fillGradient = normalizeLayerFillGradient(obj.fillGradient, baseColor, altColor);
      } else {
        delete copy.fillGradient;
      }
    } else {
      delete copy.fillType;
      if (hasGradientObj) {
        copy.fillGradient = normalizeLayerFillGradient(obj.fillGradient, baseColor, altColor);
      } else {
        delete copy.fillGradient;
      }
    }
  }

  if (copy.kind === 'image') {
    copy.dataUrl = typeof obj.dataUrl === 'string' ? obj.dataUrl : '';
    if (typeof obj.assetRef === 'string' && obj.assetRef.trim()) {
      copy.assetRef = obj.assetRef.trim();
    } else {
      delete copy.assetRef;
    }
    if (typeof obj.mimeType === 'string' && obj.mimeType.trim()) {
      copy.mimeType = obj.mimeType.trim();
    } else {
      delete copy.mimeType;
    }
  }

  if (copy.kind === 'html') {
    const rawId = typeof obj.elementId === 'string' ? obj.elementId.trim() : '';
    copy.elementId = rawId || 'dom-slot-1';
    const rawW = typeof obj.width === 'number' && Number.isFinite(obj.width) ? Math.round(obj.width) : 760;
    const rawH = typeof obj.height === 'number' && Number.isFinite(obj.height) ? Math.round(obj.height) : 480;
    copy.width = Math.max(32, Math.min(4096, rawW));
    copy.height = Math.max(32, Math.min(4096, rawH));
    copy.fitMode =
      obj.fitMode === 'cover' || obj.fitMode === 'stretch' || obj.fitMode === 'original'
        ? obj.fitMode
        : 'contain';
  }

  if (copy.kind === 'group') {
    copy.children = Array.isArray(obj.children) ? obj.children.map(normalizeLayer) : [];
    copy.maskGroup = Boolean(obj.maskGroup);
    copy.maskChannel = obj.maskChannel === 'luminance' ? 'luminance' : 'alpha';
    copy.maskInvert = Boolean(obj.maskInvert);
    copy.maskFeather =
      typeof obj.maskFeather === 'number' && Number.isFinite(obj.maskFeather)
        ? Math.max(0, obj.maskFeather)
        : 0;
    copy.showMaskLayer = Boolean(obj.showMaskLayer);
  }
  return copy;
}

export function serializeProject(projectData: ProjectData): string {
  return JSON.stringify(projectData, null, 2);
}

export function normalizeProjectData(parsed: unknown): ProjectData {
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
    id: typeof obj.id === 'string' ? obj.id : 'proj-normalized',
    name: typeof obj.name === 'string' && obj.name.trim() ? obj.name : 'Imported Project',
    width,
    height,
    backgroundColor: typeof obj.backgroundColor === 'string' ? obj.backgroundColor : '#111111',
    transparentBackground: Boolean(obj.transparentBackground),
    layers: obj.layers.map(normalizeLayer),
    globalEffects: Array.isArray(obj.globalEffects) ? structuredClone(obj.globalEffects) : [],
  };
}

export function parseAndValidateProject(rawJson: string): ProjectData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Project file is not valid JSON.');
  }
  return normalizeProjectData(parsed);
}
