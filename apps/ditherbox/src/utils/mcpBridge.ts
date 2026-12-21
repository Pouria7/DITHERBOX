import {
  applyPatchOpsAtomic,
  createAdjustmentLayer,
  createBlankProject,
  createDefaultLayerFillGradient,
  createEffectInstance,
  createGeneratorLayer,
  createGroupLayer,
  createHtmlLayer,
  createImageLayer,
  createMaskGroupLayer,
  createShapeLayer,
  createStarterProject,
  createTextLayer,
  getEffectDefinition,
  normalizeLayerFillGradient,
  normalizeProjectData,
  parseAndValidateProject,
  serializeProject,
  surfaceToBlob,
  type BlendMode,
  type DitherEngine,
  type EffectInstance,
  type GeneratorKind,
  type GroupLayer,
  type HtmlLayer,
  type ImageLayer,
  type Layer,
  type LayerFillType,
  type ParamAnimationConfig,
  type ParamValue,
  type PatchOp,
  type ProjectData,
  type ShapeKind,
  type Transform2D,
} from '@anaspect/ditherbox-engine';
import { clonePlain, project } from '../stores/project.svelte';
import { ui } from '../stores/ui.svelte';
import {
  loadProjectFromBytes,
  materializeProjectDataUrls,
  packProjectBundle,
} from './projectBundle';

const DEFAULT_WS_PORT = 41937;

interface WsIncomingMessage {
  type: string;
  active?: boolean;
  totalTabs?: number;
  busy?: boolean;
  operation?: string;
  id?: string;
  method?: string;
  params?: Record<string, unknown>;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function resolveWsPort(): number | null {
  if (typeof window === 'undefined') return null;
  const qs = new URLSearchParams(window.location.search);
  if (qs.get('mcp') === '0') return null;
  const rawPort = qs.get('mcpPort');
  if (rawPort) {
    const parsed = Number.parseInt(rawPort, 10);
    if (Number.isFinite(parsed) && parsed > 0 && parsed <= 65535) {
      return parsed;
    }
  }
  return DEFAULT_WS_PORT;
}

async function blobToBase64(blob: Blob): Promise<string> {
  return bytesToBase64(new Uint8Array(await blob.arrayBuffer()));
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
  const bin = atob(base64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

function measureImageDimensions(src: string): Promise<{ width: number; height: number } | null> {
  if (typeof Image === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (!src.startsWith('data:') && !src.startsWith('blob:')) {
      img.crossOrigin = 'anonymous';
    }
    img.onload = () => {
      resolve({
        width: img.naturalWidth || 1024,
        height: img.naturalHeight || 1024,
      });
    };
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function findLayerRecursive(layers: Layer[], id: string): Layer | null {
  for (const l of layers) {
    if (l.id === id) return l;
    if (l.kind === 'group') {
      const found = findLayerRecursive(l.children, id);
      if (found) return found;
    }
  }
  return null;
}

function stripLargeDataUrls(value: unknown): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.length > 256) {
      return `<dataUrl omitted: ${Math.round(value.length / 1024)}KB>`;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map(stripLargeDataUrls);
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = stripLargeDataUrls(v);
    }
    return out;
  }
  return value;
}

function summarizeLayer(layer: Layer): Record<string, unknown> {
  const base: Record<string, unknown> = {
    id: layer.id,
    kind: layer.kind,
    name: layer.name,
    visible: layer.visible,
    locked: layer.locked,
    opacity: layer.opacity,
    blendMode: layer.blendMode,
    transform: layer.transform,
    effectsCount: layer.effects.length,
    effectIds: layer.effects.map((e) => ({ id: e.id, effectId: e.effectId, enabled: e.enabled })),
  };
  if (layer.kind === 'generator') {
    base.generatorKind = layer.generatorKind;
  } else if (layer.kind === 'text') {
    base.text = layer.text;
    base.fontFamily = layer.fontFamily;
    base.fontSize = layer.fontSize;
    base.fillType = layer.fillType ?? 'solid';
    if (layer.fillGradient) base.fillGradient = layer.fillGradient;
  } else if (layer.kind === 'shape') {
    base.shapeKind = layer.shapeKind;
    base.width = layer.width;
    base.height = layer.height;
    base.fillType = layer.fillType ?? 'solid';
    if (layer.fillGradient) base.fillGradient = layer.fillGradient;
  } else if (layer.kind === 'html') {
    base.elementId = layer.elementId;
    base.width = layer.width;
    base.height = layer.height;
  } else if (layer.kind === 'image') {
    base.fileName = layer.fileName;
    base.naturalWidth = layer.naturalWidth;
    base.naturalHeight = layer.naturalHeight;
    base.fitMode = layer.fitMode;
    if (layer.mimeType) base.mimeType = layer.mimeType;
  } else if (layer.kind === 'group') {
    base.childCount = layer.children.length;
    base.maskGroup = Boolean(layer.maskGroup);
  }
  return base;
}

function drawCheckerboard(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  cellSize = 8
): void {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.fillStyle = '#20201e';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#2d2d2a';
  const cols = Math.ceil(w / cellSize);
  const rows = Math.ceil(h / cellSize);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r + c) % 2 === 0) {
        ctx.fillRect(x + c * cellSize, y + r * cellSize, cellSize, cellSize);
      }
    }
  }
  ctx.restore();
}

export function createStudioMcpBridge(getEngine: () => DitherEngine | null): () => void {
  const wsPort = resolveWsPort();
  if (wsPort === null || typeof window === 'undefined' || typeof WebSocket === 'undefined') {
    return () => {};
  }

  const clientId = `tab-${Math.random().toString(36).slice(2, 10)}`;
  const baseTitle = document.title.replace(/^🤖\s+/, '');

  let disposed = false;
  let ws: WebSocket | null = null;
  let isActive = false;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let backoffMs = 2000;

  function syncDocumentTitle(active: boolean): void {
    document.title = active ? `🤖 ${baseTitle}` : baseTitle;
  }

  function resetUiState(): void {
    isActive = false;
    ui.mcpStatus = 'disconnected';
    ui.mcpBusy = false;
    ui.mcpOperation = '';
    ui.mcpTabCount = 0;
    syncDocumentTitle(false);
  }

  function sendJson(payload: Record<string, unknown>): void {
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function syncEngineNow(engine: DitherEngine | null): void {
    if (!engine) return;
    engine.load(clonePlain(project.data));
    engine.renderFrame();
  }

  ui.claimMcpControl = () => {
    sendJson({ type: 'claim_active', clientId });
  };

  async function handleRpc(
    method: string,
    params: Record<string, unknown> = {}
  ): Promise<unknown> {
    const engine = getEngine();

    switch (method) {
      case 'get_status': {
        return {
          clientId,
          active: isActive,
          totalTabs: ui.mcpTabCount,
          projectName: project.data.name,
          width: project.data.width,
          height: project.data.height,
          layerCount: project.data.layers.length,
          globalEffectCount: project.data.globalEffects.length,
          selectedLayerId: project.selectedLayerId,
          zoom: ui.zoom,
          panX: ui.panX,
          panY: ui.panY,
          playing: ui.playing,
          timeSec: ui.timeSec,
          gpuName: ui.gpuName,
          htmlInCanvasSupport: engine?.getHtmlInCanvasSupport() ?? null,
        };
      }

      case 'get_project': {
        const stripImageDataUrls = params.stripImageDataUrls !== false;
        const snap = clonePlain(project.data);
        return {
          selectedLayerId: project.selectedLayerId,
          project: stripImageDataUrls ? stripLargeDataUrls(snap) : snap,
        };
      }

      case 'new_project': {
        const starter = params.starter === true;
        const width =
          typeof params.width === 'number'
            ? clamp(Math.round(params.width), 64, 4096)
            : 1080;
        const height =
          typeof params.height === 'number'
            ? clamp(Math.round(params.height), 64, 4096)
            : 1350;
        const transparentBackground = params.transparentBackground === true;
        const next: ProjectData = starter
          ? createStarterProject()
          : createBlankProject(width, height, transparentBackground);
        if (typeof params.width === 'number') next.width = width;
        if (typeof params.height === 'number') next.height = height;
        if (typeof params.name === 'string' && params.name.trim()) {
          next.name = params.name.trim();
        }
        if (typeof params.backgroundColor === 'string' && params.backgroundColor.trim()) {
          next.backgroundColor = params.backgroundColor.trim();
        }
        if (typeof params.transparentBackground === 'boolean') {
          next.transparentBackground = params.transparentBackground;
        }
        project.loadProject(next, true);
        ui.fitToStage(next.width, next.height);
        syncEngineNow(engine);
        return {
          name: next.name,
          width: next.width,
          height: next.height,
          layerCount: next.layers.length,
          selectedLayerId: project.selectedLayerId,
        };
      }

      case 'load_project': {
        if (typeof params.fileBase64 === 'string') {
          const bytes = base64ToBytes(params.fileBase64);
          const loaded = loadProjectFromBytes(bytes);
          project.loadProject(loaded.project, true);
          ui.fitToStage(loaded.project.width, loaded.project.height);
          syncEngineNow(engine);
          if (engine) {
            await engine.preload();
            engine.renderFrame();
          }
          return {
            name: loaded.project.name,
            width: loaded.project.width,
            height: loaded.project.height,
            layerCount: loaded.project.layers.length,
            selectedLayerId: project.selectedLayerId,
            format: loaded.format,
            assetCount: loaded.assetCount,
          };
        }

        const raw = params.project;
        if (raw === undefined) {
          throw new Error('Missing "project" or "fileBase64" parameter.');
        }
        const parsed =
          typeof raw === 'string'
            ? parseAndValidateProject(raw)
            : normalizeProjectData(raw);
        project.loadProject(parsed, true);
        ui.fitToStage(parsed.width, parsed.height);
        syncEngineNow(engine);
        if (engine) {
          await engine.preload();
          engine.renderFrame();
        }
        return {
          name: parsed.name,
          width: parsed.width,
          height: parsed.height,
          layerCount: parsed.layers.length,
          selectedLayerId: project.selectedLayerId,
        };
      }

      case 'save_project': {
        const format = params.format === 'v1-json' ? 'v1-json' : 'v2-zip';
        const snap = clonePlain(project.data);

        if (format === 'v1-json') {
          const materialized = await materializeProjectDataUrls(snap);
          materialized.version = 1;
          const json = serializeProject(materialized);
          const bytes = new TextEncoder().encode(json);
          return {
            base64: bytesToBase64(bytes),
            format: 'v1-json',
            byteLength: bytes.byteLength,
            assetCount: 0,
            projectName: snap.name,
            layerCount: snap.layers.length,
          };
        }

        let previewPng: Uint8Array | null = null;
        if (engine) {
          try {
            const maxDim = 512;
            const scale = Math.min(1, maxDim / Math.max(snap.width, snap.height, 1));
            const w = Math.max(64, Math.round(snap.width * scale));
            const h = Math.max(64, Math.round(snap.height * scale));
            const previewBlob = await engine.toBlob({
              projectOverride: snap,
              time: ui.timeSec,
              size: { width: w, height: h },
              format: 'image/png',
              transparentBackground: snap.transparentBackground,
            });
            previewPng = new Uint8Array(await previewBlob.arrayBuffer());
          } catch {
            previewPng = null;
          }
        }

        const packed = await packProjectBundle(snap, { previewPng });
        return {
          base64: bytesToBase64(packed.bytes),
          format: 'v2-zip',
          byteLength: packed.bytes.byteLength,
          assetCount: packed.assetCount,
          projectName: snap.name,
          layerCount: snap.layers.length,
        };
      }

      case 'update_project_settings': {
        let sizeChanged = false;
        project.commit(() => {
          if (typeof params.name === 'string' && params.name.trim()) {
            project.data.name = params.name.trim();
          }
          if (typeof params.width === 'number' && Number.isFinite(params.width)) {
            project.data.width = clamp(Math.round(params.width), 64, 4096);
            sizeChanged = true;
          }
          if (typeof params.height === 'number' && Number.isFinite(params.height)) {
            project.data.height = clamp(Math.round(params.height), 64, 4096);
            sizeChanged = true;
          }
          if (typeof params.backgroundColor === 'string' && params.backgroundColor.trim()) {
            project.data.backgroundColor = params.backgroundColor.trim();
          }
          if (typeof params.transparentBackground === 'boolean') {
            project.data.transparentBackground = params.transparentBackground;
          }
        });
        if (sizeChanged) {
          ui.fitToStage(project.data.width, project.data.height);
        }
        syncEngineNow(engine);
        return {
          name: project.data.name,
          width: project.data.width,
          height: project.data.height,
          backgroundColor: project.data.backgroundColor,
          transparentBackground: project.data.transparentBackground,
        };
      }

      case 'undo': {
        project.undo();
        syncEngineNow(engine);
        return {
          canUndo: project.canUndo,
          canRedo: project.canRedo,
          selectedLayerId: project.selectedLayerId,
        };
      }

      case 'redo': {
        project.redo();
        syncEngineNow(engine);
        return {
          canUndo: project.canUndo,
          canRedo: project.canRedo,
          selectedLayerId: project.selectedLayerId,
        };
      }

      case 'add_layer': {
        const kind = String(params.kind ?? '');
        const customName = typeof params.name === 'string' ? params.name : undefined;
        let layer: Layer;

        switch (kind) {
          case 'generator': {
            const gKind = (typeof params.generatorKind === 'string'
              ? params.generatorKind
              : 'rings') as GeneratorKind;
            const gParams =
              params.generatorParams && typeof params.generatorParams === 'object'
                ? (params.generatorParams as Record<string, ParamValue>)
                : undefined;
            layer = createGeneratorLayer(gKind, gParams, customName);
            break;
          }
          case 'text': {
            const baseColor = typeof params.color === 'string' ? params.color : '#111111';
            const altColor = baseColor.toLowerCase() === '#ff5cc8' ? '#111111' : '#FF5CC8';
            const hasFillGradient =
              params.fillGradient !== undefined &&
              params.fillGradient !== null &&
              typeof params.fillGradient === 'object';
            const fillType: LayerFillType | undefined =
              params.fillType === 'gradient' || params.fillType === 'solid'
                ? params.fillType
                : hasFillGradient
                  ? 'gradient'
                  : undefined;
            layer = createTextLayer({
              name: customName,
              ...(typeof params.text === 'string' ? { text: params.text } : {}),
              ...(typeof params.fontFamily === 'string' ? { fontFamily: params.fontFamily } : {}),
              ...(typeof params.fontSize === 'number' ? { fontSize: params.fontSize } : {}),
              ...(typeof params.fontWeight === 'number' ? { fontWeight: params.fontWeight } : {}),
              ...(typeof params.color === 'string' ? { color: params.color } : {}),
              ...(fillType ? { fillType } : {}),
              ...(hasFillGradient
                ? {
                    fillGradient: normalizeLayerFillGradient(
                      params.fillGradient,
                      baseColor,
                      altColor
                    ),
                  }
                : {}),
              ...(typeof params.align === 'string'
                ? { align: params.align as 'left' | 'center' | 'right' }
                : {}),
              ...(typeof params.strokeColor === 'string'
                ? { strokeColor: params.strokeColor }
                : {}),
              ...(typeof params.strokeWidth === 'number'
                ? { strokeWidth: params.strokeWidth }
                : {}),
            });
            break;
          }
          case 'shape': {
            const sKind = (typeof params.shapeKind === 'string'
              ? params.shapeKind
              : 'ellipse') as ShapeKind;
            const baseFillColor =
              typeof params.fillColor === 'string' ? params.fillColor : '#FF5CC8';
            const altColor = baseFillColor.toLowerCase() === '#111111' ? '#FF5CC8' : '#111111';
            const hasFillGradient =
              params.fillGradient !== undefined &&
              params.fillGradient !== null &&
              typeof params.fillGradient === 'object';
            const fillType: LayerFillType | undefined =
              params.fillType === 'gradient' || params.fillType === 'solid'
                ? params.fillType
                : hasFillGradient
                  ? 'gradient'
                  : undefined;
            layer = createShapeLayer(sKind, {
              name: customName,
              ...(typeof params.fillColor === 'string' ? { fillColor: params.fillColor } : {}),
              ...(fillType ? { fillType } : {}),
              ...(hasFillGradient
                ? {
                    fillGradient: normalizeLayerFillGradient(
                      params.fillGradient,
                      baseFillColor,
                      altColor
                    ),
                  }
                : {}),
              ...(typeof params.strokeColor === 'string'
                ? { strokeColor: params.strokeColor }
                : {}),
              ...(typeof params.strokeWidth === 'number'
                ? { strokeWidth: params.strokeWidth }
                : {}),
              ...(typeof params.width === 'number' ? { width: params.width } : {}),
              ...(typeof params.height === 'number' ? { height: params.height } : {}),
              ...(typeof params.cornerRadius === 'number'
                ? { cornerRadius: params.cornerRadius }
                : {}),
              ...(typeof params.sides === 'number' ? { sides: params.sides } : {}),
              ...(typeof params.innerRadius === 'number'
                ? { innerRadius: params.innerRadius }
                : {}),
            });
            break;
          }
          case 'adjustment': {
            layer = createAdjustmentLayer(customName ?? 'Adjustment FX');
            break;
          }
          case 'html': {
            layer = createHtmlLayer({
              name: customName,
              ...(typeof params.elementId === 'string' ? { elementId: params.elementId } : {}),
              ...(typeof params.width === 'number' ? { width: params.width } : {}),
              ...(typeof params.height === 'number' ? { height: params.height } : {}),
              ...(typeof params.fitMode === 'string'
                ? { fitMode: params.fitMode as HtmlLayer['fitMode'] }
                : {}),
            });
            break;
          }
          case 'group': {
            layer =
              params.maskGroup === true
                ? createMaskGroupLayer(customName ?? 'Mask Group')
                : createGroupLayer(customName ?? 'Group');
            break;
          }
          case 'image': {
            const dataUrl = typeof params.dataUrl === 'string' ? params.dataUrl : '';
            if (!dataUrl) {
              throw new Error('Image layer requires a "dataUrl" string.');
            }
            const fileName =
              typeof params.fileName === 'string' ? params.fileName : 'mcp-image.png';
            let nw = typeof params.width === 'number' ? params.width : 0;
            let nh = typeof params.height === 'number' ? params.height : 0;
            if (!nw || !nh) {
              const measured = await measureImageDimensions(dataUrl);
              nw = nw || measured?.width || 1024;
              nh = nh || measured?.height || 1024;
            }
            layer = createImageLayer(dataUrl, fileName, nw, nh, {
              name: customName,
              ...(typeof params.mimeType === 'string' && params.mimeType.trim()
                ? { mimeType: params.mimeType.trim() }
                : {}),
              ...(typeof params.fitMode === 'string'
                ? { fitMode: params.fitMode as ImageLayer['fitMode'] }
                : {}),
            });
            break;
          }
          default:
            throw new Error(`Unsupported layer kind "${kind}".`);
        }

        if (typeof params.opacity === 'number') {
          layer.opacity = clamp(params.opacity, 0, 1);
        }
        if (typeof params.blendMode === 'string') {
          layer.blendMode = params.blendMode as BlendMode;
        }
        if (typeof params.visible === 'boolean') {
          layer.visible = params.visible;
        }
        if (typeof params.locked === 'boolean') {
          layer.locked = params.locked;
        }
        if (params.transform && typeof params.transform === 'object') {
          Object.assign(layer.transform, params.transform as Partial<Transform2D>);
        }

        const aboveSelected = params.aboveSelected !== false;
        project.addLayer(layer, aboveSelected);
        syncEngineNow(engine);
        if (kind === 'image' && engine) {
          await engine.preload();
          engine.renderFrame();
        }
        return { layerId: layer.id, layer: summarizeLayer(layer) };
      }

      case 'update_layer': {
        const layerId = String(params.layerId ?? '');
        const patch =
          params.patch && typeof params.patch === 'object'
            ? (params.patch as Record<string, unknown>)
            : null;
        if (!layerId || !patch) {
          throw new Error('update_layer requires "layerId" and "patch" object.');
        }
        const target = findLayerRecursive(project.data.layers, layerId);
        if (!target) {
          throw new Error(`Layer "${layerId}" not found.`);
        }

        project.commit(() => {
          if (typeof patch.name === 'string' && patch.name.trim()) {
            target.name = patch.name.trim();
          }
          if (typeof patch.visible === 'boolean') target.visible = patch.visible;
          if (typeof patch.locked === 'boolean') target.locked = patch.locked;
          if (typeof patch.opacity === 'number') target.opacity = clamp(patch.opacity, 0, 1);
          if (typeof patch.blendMode === 'string') target.blendMode = patch.blendMode as BlendMode;
          if (typeof patch.invertGroupMask === 'boolean') {
            target.invertGroupMask = patch.invertGroupMask;
          }
          if (patch.transform && typeof patch.transform === 'object') {
            Object.assign(target.transform, patch.transform as Partial<Transform2D>);
          }

          if (target.kind === 'generator') {
            if (typeof patch.generatorKind === 'string') {
              target.generatorKind = patch.generatorKind as GeneratorKind;
            }
            if (patch.generatorParams && typeof patch.generatorParams === 'object') {
              target.generatorParams = {
                ...target.generatorParams,
                ...(patch.generatorParams as Record<string, ParamValue>),
              };
            }
          } else if (target.kind === 'text') {
            const textFields = [
              'text',
              'fontFamily',
              'fontSize',
              'fontWeight',
              'letterSpacing',
              'lineHeight',
              'align',
              'color',
              'italic',
              'uppercase',
              'maxWidth',
              'strokeColor',
              'strokeWidth',
            ] as const;
            for (const f of textFields) {
              if (f in patch && patch[f] !== undefined) {
                (target as unknown as Record<string, unknown>)[f] = patch[f];
              }
            }
            const altColor = target.color.toLowerCase() === '#ff5cc8' ? '#111111' : '#FF5CC8';
            if (patch.fillType === 'solid' || patch.fillType === 'gradient') {
              target.fillType = patch.fillType;
            }
            if (patch.fillGradient && typeof patch.fillGradient === 'object') {
              const mergedGrad = {
                ...(target.fillGradient ?? createDefaultLayerFillGradient(target.color, altColor)),
                ...(patch.fillGradient as Record<string, unknown>),
              };
              target.fillGradient = normalizeLayerFillGradient(mergedGrad, target.color, altColor);
              if (patch.fillType === undefined && !target.fillType) {
                target.fillType = 'gradient';
              }
            } else if (target.fillType === 'gradient' && !target.fillGradient) {
              target.fillGradient = createDefaultLayerFillGradient(target.color, altColor);
            }
          } else if (target.kind === 'shape') {
            const shapeFields = [
              'shapeKind',
              'fillColor',
              'strokeColor',
              'strokeWidth',
              'width',
              'height',
              'cornerRadius',
              'sides',
              'innerRadius',
            ] as const;
            for (const f of shapeFields) {
              if (f in patch && patch[f] !== undefined) {
                (target as unknown as Record<string, unknown>)[f] = patch[f];
              }
            }
            const altColor = target.fillColor.toLowerCase() === '#111111' ? '#FF5CC8' : '#111111';
            if (patch.fillType === 'solid' || patch.fillType === 'gradient') {
              target.fillType = patch.fillType;
            }
            if (patch.fillGradient && typeof patch.fillGradient === 'object') {
              const mergedGrad = {
                ...(target.fillGradient ??
                  createDefaultLayerFillGradient(target.fillColor, altColor)),
                ...(patch.fillGradient as Record<string, unknown>),
              };
              target.fillGradient = normalizeLayerFillGradient(
                mergedGrad,
                target.fillColor,
                altColor
              );
              if (patch.fillType === undefined && !target.fillType) {
                target.fillType = 'gradient';
              }
            } else if (target.fillType === 'gradient' && !target.fillGradient) {
              target.fillGradient = createDefaultLayerFillGradient(target.fillColor, altColor);
            }
          } else if (target.kind === 'html') {
            const htmlFields = ['elementId', 'width', 'height', 'fitMode'] as const;
            for (const f of htmlFields) {
              if (f in patch && patch[f] !== undefined) {
                (target as unknown as Record<string, unknown>)[f] = patch[f];
              }
            }
          } else if (target.kind === 'image') {
            const imageFields = ['dataUrl', 'fileName', 'naturalWidth', 'naturalHeight', 'fitMode'] as const;
            for (const f of imageFields) {
              if (f in patch && patch[f] !== undefined) {
                (target as unknown as Record<string, unknown>)[f] = patch[f];
              }
            }
          } else if (target.kind === 'group') {
            const grp = target as GroupLayer;
            const grpFields = [
              'expanded',
              'maskGroup',
              'maskChannel',
              'maskInvert',
              'maskFeather',
              'showMaskLayer',
            ] as const;
            for (const f of grpFields) {
              if (f in patch && patch[f] !== undefined) {
                (grp as unknown as Record<string, unknown>)[f] = patch[f];
              }
            }
          }
        });

        syncEngineNow(engine);
        return { layer: summarizeLayer(target) };
      }

      case 'delete_layer': {
        const layerId = String(params.layerId ?? '');
        if (!findLayerRecursive(project.data.layers, layerId)) {
          throw new Error(`Layer "${layerId}" not found.`);
        }
        project.deleteLayer(layerId);
        syncEngineNow(engine);
        return { deletedId: layerId, selectedLayerId: project.selectedLayerId };
      }

      case 'move_layer': {
        const layerId = String(params.layerId ?? '');
        const targetParentId =
          typeof params.targetParentId === 'string' && params.targetParentId.length > 0
            ? params.targetParentId
            : null;
        const targetIndex =
          typeof params.targetIndex === 'number' ? Math.max(0, Math.round(params.targetIndex)) : 0;
        project.moveLayer(layerId, targetParentId, targetIndex);
        syncEngineNow(engine);
        return { layerId, targetParentId, targetIndex };
      }

      case 'select_layer': {
        const layerId =
          params.layerId === null || params.layerId === undefined || params.layerId === ''
            ? null
            : String(params.layerId);
        if (layerId && !findLayerRecursive(project.data.layers, layerId)) {
          throw new Error(`Layer "${layerId}" not found.`);
        }
        project.selectedLayerId = layerId;
        return { selectedLayerId: project.selectedLayerId };
      }

      case 'add_effect': {
        const target = params.target === 'global' ? 'global' : 'layer';
        const effectId = String(params.effectId ?? '');
        if (!getEffectDefinition(effectId)) {
          throw new Error(`Unknown effectId "${effectId}". Call list_effects first.`);
        }
        const layerId =
          typeof params.layerId === 'string' && params.layerId.length > 0
            ? params.layerId
            : (project.selectedLayerId ?? undefined);
        const layerObj =
          target === 'layer' && layerId ? findLayerRecursive(project.data.layers, layerId) : null;
        if (target === 'layer' && !layerObj) {
          throw new Error(`Target layer "${layerId ?? ''}" not found.`);
        }

        const paramOverrides =
          params.params && typeof params.params === 'object'
            ? (params.params as Record<string, ParamValue>)
            : undefined;
        const inst: EffectInstance = createEffectInstance(effectId, paramOverrides);
        if (typeof params.enabled === 'boolean') {
          inst.enabled = params.enabled;
        }
        if (params.animations && typeof params.animations === 'object') {
          inst.animations = params.animations as Record<string, ParamAnimationConfig>;
        }

        project.commit(() => {
          if (target === 'global') {
            project.data.globalEffects.push(inst);
          } else if (layerObj) {
            layerObj.effects.push(inst);
          }
        });
        syncEngineNow(engine);
        return { effectInstanceId: inst.id, effect: inst };
      }

      case 'update_effect': {
        const target = params.target === 'global' ? 'global' : 'layer';
        const effectInstanceId = String(params.effectInstanceId ?? '');
        const layerId =
          typeof params.layerId === 'string' && params.layerId.length > 0
            ? params.layerId
            : (project.selectedLayerId ?? undefined);
        const list =
          target === 'global'
            ? project.data.globalEffects
            : findLayerRecursive(project.data.layers, layerId ?? '')?.effects;
        const fx = list?.find((e) => e.id === effectInstanceId);
        if (!fx) {
          throw new Error(`Effect instance "${effectInstanceId}" not found.`);
        }

        project.commit(() => {
          if (typeof params.enabled === 'boolean') fx.enabled = params.enabled;
          if (params.params && typeof params.params === 'object') {
            fx.params = {
              ...fx.params,
              ...(params.params as Record<string, ParamValue>),
            };
          }
          if (params.animations && typeof params.animations === 'object') {
            fx.animations = {
              ...(fx.animations ?? {}),
              ...(params.animations as Record<string, ParamAnimationConfig>),
            };
          }
        });
        syncEngineNow(engine);
        return { effect: fx };
      }

      case 'remove_effect': {
        const target = params.target === 'global' ? 'global' : 'layer';
        const effectInstanceId = String(params.effectInstanceId ?? '');
        const layerId =
          typeof params.layerId === 'string' && params.layerId.length > 0
            ? params.layerId
            : (project.selectedLayerId ?? undefined);
        project.removeEffect(target, effectInstanceId, layerId);
        syncEngineNow(engine);
        return { removedId: effectInstanceId };
      }

      case 'apply_patch': {
        const ops = Array.isArray(params.ops) ? (params.ops as PatchOp[]) : null;
        if (!ops) {
          throw new Error('apply_patch requires an "ops" array.');
        }
        const next = applyPatchOpsAtomic(clonePlain(project.data), ops);
        project.loadProject(next, true);
        syncEngineNow(engine);
        return {
          ok: true,
          layerCount: next.layers.length,
          globalEffectCount: next.globalEffects.length,
        };
      }

      case 'set_playback': {
        if (typeof params.playing === 'boolean') {
          ui.playing = params.playing;
        }
        if (typeof params.timeSec === 'number' && Number.isFinite(params.timeSec)) {
          const t = Math.max(0, params.timeSec);
          ui.timeSec = t;
          if (engine) {
            engine.setTime(t);
            engine.renderFrame();
          }
        }
        return { playing: ui.playing, timeSec: ui.timeSec };
      }

      case 'set_viewport': {
        if (params.action === 'fit') {
          ui.fitToStage(project.data.width, project.data.height);
        } else if (params.action === 'zoom100') {
          ui.setZoom100();
        }
        if (typeof params.zoom === 'number' && Number.isFinite(params.zoom)) {
          ui.zoom = clamp(Math.round(params.zoom * 1000) / 1000, 0.06, 8);
        }
        if (typeof params.panX === 'number' && Number.isFinite(params.panX)) {
          ui.panX = params.panX;
        }
        if (typeof params.panY === 'number' && Number.isFinite(params.panY)) {
          ui.panY = params.panY;
        }
        return { zoom: ui.zoom, panX: ui.panX, panY: ui.panY };
      }

      case 'render_image': {
        if (!engine) throw new Error('WebGL2 engine is not initialized yet.');
        const snap = clonePlain(project.data);
        const format =
          params.format === 'image/jpeg' || params.format === 'image/webp'
            ? params.format
            : 'image/png';
        const width =
          typeof params.width === 'number' ? clamp(Math.round(params.width), 64, 4096) : snap.width;
        const height =
          typeof params.height === 'number'
            ? clamp(Math.round(params.height), 64, 4096)
            : snap.height;
        const time =
          typeof params.time === 'number' && Number.isFinite(params.time)
            ? Math.max(0, params.time)
            : ui.timeSec;
        const quality =
          typeof params.quality === 'number' ? clamp(params.quality, 0.1, 1) : 0.92;
        const transparentBackground =
          typeof params.transparentBackground === 'boolean'
            ? params.transparentBackground && format !== 'image/jpeg'
            : snap.transparentBackground && format !== 'image/jpeg';

        const blob = await engine.toBlob({
          projectOverride: snap,
          time,
          size: { width, height },
          format,
          quality,
          transparentBackground,
        });
        const base64 = await blobToBase64(blob);
        return {
          base64,
          mimeType: format,
          width,
          height,
          time,
          byteLength: blob.size,
        };
      }

      case 'capture_screenshot': {
        if (!engine) throw new Error('WebGL2 engine is not initialized yet.');
        const snap = clonePlain(project.data);
        const mode = params.mode === 'canvas' ? 'canvas' : 'stage';
        const format =
          params.format === 'image/jpeg' || params.format === 'image/webp'
            ? params.format
            : 'image/png';
        const quality =
          typeof params.quality === 'number' ? clamp(params.quality, 0.1, 1) : 0.9;
        const time = ui.timeSec;

        if (mode === 'canvas') {
          const maxDim =
            typeof params.maxDimension === 'number'
              ? clamp(Math.round(params.maxDimension), 128, 2048)
              : 1024;
          const scale = Math.min(1, maxDim / Math.max(snap.width, snap.height, 1));
          const w = Math.max(64, Math.round(snap.width * scale));
          const h = Math.max(64, Math.round(snap.height * scale));
          const blob = await engine.toBlob({
            projectOverride: snap,
            time,
            size: { width: w, height: h },
            format,
            quality,
            transparentBackground: snap.transparentBackground && format !== 'image/jpeg',
          });
          const base64 = await blobToBase64(blob);
          return {
            base64,
            mimeType: format,
            width: w,
            height: h,
            mode: 'canvas',
            time,
          };
        }

        // Faithful visual composite of the live Studio viewport stage
        await engine.preload();
        const maxDim =
          typeof params.maxDimension === 'number'
            ? clamp(Math.round(params.maxDimension), 256, 2048)
            : 1280;
        const stageW = Math.max(320, Math.round(ui.stageWidth || 960));
        const stageH = Math.max(240, Math.round(ui.stageHeight || 680));
        const scale = Math.min(1, maxDim / Math.max(stageW, stageH));
        const outW = Math.max(160, Math.round(stageW * scale));
        const outH = Math.max(120, Math.round(stageH * scale));

        const shotCanvas = document.createElement('canvas');
        shotCanvas.width = outW;
        shotCanvas.height = outH;
        const ctx = shotCanvas.getContext('2d');
        if (!ctx) throw new Error('Could not create 2D canvas for stage screenshot.');

        ctx.save();
        ctx.scale(scale, scale);

        // Dark print-bed dot-grid background
        ctx.fillStyle = '#1A1A1A';
        ctx.fillRect(0, 0, stageW, stageH);
        ctx.fillStyle = '#262624';
        for (let gy = 0; gy < stageH; gy += 16) {
          for (let gx = 0; gx < stageW; gx += 16) {
            ctx.fillRect(gx, gy, 2, 2);
            if (gx + 8 < stageW && gy + 8 < stageH) {
              ctx.fillRect(gx + 8, gy + 8, 2, 2);
            }
          }
        }

        // Artwork frame positioned by current zoom/pan
        const frameW = Math.max(1, snap.width * ui.zoom);
        const frameH = Math.max(1, snap.height * ui.zoom);
        const frameX = stageW * 0.5 + ui.panX - frameW * 0.5;
        const frameY = stageH * 0.5 + ui.panY - frameH * 0.5;

        // Hard drop shadow + border
        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(frameX + 8, frameY + 8, frameW, frameH);

        if (snap.transparentBackground) {
          drawCheckerboard(ctx, frameX, frameY, frameW, frameH, 8);
        }

        const renderW = clamp(Math.round(frameW), 16, 2048);
        const renderH = clamp(Math.round(frameH), 16, 2048);
        const surface = engine.renderToSurface({
          projectOverride: snap,
          time,
          size: { width: renderW, height: renderH },
          transparentBackground: snap.transparentBackground,
        });
        ctx.drawImage(surface as CanvasImageSource, frameX, frameY, frameW, frameH);

        ctx.strokeStyle = '#000000';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(frameX, frameY, frameW, frameH);

        // Print-shop crop marks
        ctx.strokeStyle = 'rgba(236, 230, 216, 0.55)';
        ctx.lineWidth = 1.5;
        const cm = 12;
        const gap = 4;
        ctx.beginPath();
        // TL
        ctx.moveTo(frameX - gap - cm, frameY - gap);
        ctx.lineTo(frameX - gap, frameY - gap);
        ctx.lineTo(frameX - gap, frameY - gap - cm);
        // TR
        ctx.moveTo(frameX + frameW + gap + cm, frameY - gap);
        ctx.lineTo(frameX + frameW + gap, frameY - gap);
        ctx.lineTo(frameX + frameW + gap, frameY - gap - cm);
        // BL
        ctx.moveTo(frameX - gap - cm, frameY + frameH + gap);
        ctx.lineTo(frameX - gap, frameY + frameH + gap);
        ctx.lineTo(frameX - gap, frameY + frameH + gap + cm);
        // BR
        ctx.moveTo(frameX + frameW + gap + cm, frameY + frameH + gap);
        ctx.lineTo(frameX + frameW + gap, frameY + frameH + gap);
        ctx.lineTo(frameX + frameW + gap, frameY + frameH + gap + cm);
        ctx.stroke();

        // Selection Transform Overlay bounding box if present in DOM
        const stageEl = document.querySelector('.stage-viewport');
        const boxEl = document.querySelector('.transform-box');
        if (stageEl && boxEl) {
          const sRect = stageEl.getBoundingClientRect();
          const bRect = boxEl.getBoundingClientRect();
          const bx = bRect.left - sRect.left;
          const by = bRect.top - sRect.top;
          const bw = bRect.width;
          const bh = bRect.height;
          if (bw > 2 && bh > 2) {
            ctx.save();
            ctx.strokeStyle = '#FF5CC8';
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(bx, by, bw, bh);
            ctx.setLineDash([]);
            ctx.fillStyle = '#ECE6D8';
            const hs = 6;
            const corners: [number, number][] = [
              [bx, by],
              [bx + bw, by],
              [bx, by + bh],
              [bx + bw, by + bh],
            ];
            for (const [cx, cy] of corners) {
              ctx.fillRect(cx - hs / 2, cy - hs / 2, hs, hs);
              ctx.strokeRect(cx - hs / 2, cy - hs / 2, hs, hs);
            }
            ctx.restore();
          }
        }

        // Top HUD info strip
        const dark = ui.resolvedScheme === 'dark';
        const hudH = 28;
        ctx.fillStyle = dark ? '#141413' : '#ECE6D8';
        ctx.fillRect(0, 0, stageW, hudH);
        ctx.fillStyle = dark ? '#ECE6D8' : '#111111';
        ctx.fillRect(0, hudH - 1.5, stageW, 1.5);
        ctx.font = 'bold 11px "JetBrains Mono", monospace';
        ctx.textBaseline = 'middle';
        const selName = project.selectedLayer?.name ?? 'None';
        const hudText =
          `DITHERBOX STUDIO · ${snap.name} · ${snap.width}x${snap.height} · ` +
          `ZOOM ${Math.round(ui.zoom * 100)}% · ${ui.playing ? 'PLAY' : 'PAUSE'} ${time.toFixed(2)}s · SEL: ${selName}`;
        ctx.fillText(hudText, 10, hudH * 0.5);

        ctx.restore();

        const blob = await surfaceToBlob(shotCanvas, format, quality);
        const base64 = await blobToBase64(blob);
        return {
          base64,
          mimeType: format,
          width: outW,
          height: outH,
          mode: 'stage',
          time,
          zoom: ui.zoom,
          panX: ui.panX,
          panY: ui.panY,
          selectedLayerId: project.selectedLayerId,
        };
      }

      case 'capture_filmstrip': {
        if (!engine) throw new Error('WebGL2 engine is not initialized yet.');
        const snap = clonePlain(project.data);
        const frames =
          typeof params.frames === 'number' ? clamp(Math.round(params.frames), 2, 12) : 6;
        const startTime =
          typeof params.startTime === 'number' && Number.isFinite(params.startTime)
            ? Math.max(0, params.startTime)
            : 0;
        const duration =
          typeof params.duration === 'number' && Number.isFinite(params.duration)
            ? Math.max(0.1, params.duration)
            : 3.0;
        const endTime =
          typeof params.endTime === 'number' && Number.isFinite(params.endTime)
            ? Math.max(startTime + 0.05, params.endTime)
            : startTime + duration;
        const frameWidth =
          typeof params.frameWidth === 'number'
            ? clamp(Math.round(params.frameWidth), 120, 640)
            : 360;
        const frameHeight = Math.max(
          64,
          Math.round(frameWidth * (snap.height / Math.max(1, snap.width)))
        );
        const autoCols =
          frames === 10
            ? 5
            : frames <= 3
              ? frames
              : frames === 4
                ? 2
                : frames <= 9
                  ? 3
                  : 4;
        const columns =
          typeof params.columns === 'number'
            ? clamp(Math.round(params.columns), 1, frames)
            : autoCols;
        const rows = Math.ceil(frames / columns);
        const format =
          params.format === 'image/jpeg' || params.format === 'image/webp'
            ? params.format
            : 'image/png';
        const quality =
          typeof params.quality === 'number' ? clamp(params.quality, 0.1, 1) : 0.92;

        const pad = 12;
        const gap = 10;
        const headerH = 34;
        const labelH = 22;
        const sheetW = pad * 2 + columns * frameWidth + (columns - 1) * gap;
        const sheetH =
          headerH + pad * 2 + rows * (frameHeight + labelH) + (rows - 1) * gap;

        const sheetCanvas = document.createElement('canvas');
        sheetCanvas.width = sheetW;
        sheetCanvas.height = sheetH;
        const ctx = sheetCanvas.getContext('2d');
        if (!ctx) throw new Error('Could not create 2D canvas for filmstrip.');

        // Sheet background & header bar
        ctx.fillStyle = '#141413';
        ctx.fillRect(0, 0, sheetW, sheetH);
        ctx.fillStyle = '#ECE6D8';
        ctx.fillRect(0, 0, sheetW, headerH);
        ctx.fillStyle = '#111111';
        ctx.fillRect(0, headerH - 2, sheetW, 2);
        ctx.font = 'bold 12px "JetBrains Mono", monospace';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          `FILMSTRIP · ${snap.name} · ${frames} FRAMES · ${startTime.toFixed(2)}s -> ${endTime.toFixed(2)}s`,
          pad,
          headerH * 0.5
        );

        await engine.preload();
        const timestamps: number[] = [];

        for (let i = 0; i < frames; i++) {
          const t = startTime + (i / (frames - 1)) * (endTime - startTime);
          const roundedT = Math.round(t * 1000) / 1000;
          timestamps.push(roundedT);

          const col = i % columns;
          const row = Math.floor(i / columns);
          const x = pad + col * (frameWidth + gap);
          const y = headerH + pad + row * (frameHeight + labelH + gap);

          if (snap.transparentBackground) {
            drawCheckerboard(ctx, x, y, frameWidth, frameHeight, 8);
          } else {
            ctx.fillStyle = '#1E1E1C';
            ctx.fillRect(x, y, frameWidth, frameHeight);
          }

          const surface = engine.renderToSurface({
            projectOverride: snap,
            time: roundedT,
            size: { width: frameWidth, height: frameHeight },
            transparentBackground: snap.transparentBackground,
          });
          ctx.drawImage(surface as CanvasImageSource, x, y, frameWidth, frameHeight);

          // Label footer bar
          ctx.fillStyle = '#1E1E1C';
          ctx.fillRect(x, y + frameHeight, frameWidth, labelH);
          ctx.fillStyle = '#FF5CC8';
          ctx.fillRect(x, y + frameHeight, 4, labelH);

          ctx.fillStyle = '#ECE6D8';
          ctx.font = 'bold 11px "JetBrains Mono", monospace';
          ctx.textBaseline = 'middle';
          const numStr = `#${String(i + 1).padStart(2, '0')} · ${roundedT.toFixed(2)}s`;
          ctx.fillText(numStr, x + 10, y + frameHeight + labelH * 0.5);

          ctx.strokeStyle = '#ECE6D8';
          ctx.lineWidth = 1;
          ctx.strokeRect(x, y, frameWidth, frameHeight + labelH);
        }

        const blob = await surfaceToBlob(sheetCanvas, format, quality);
        const base64 = await blobToBase64(blob);
        return {
          base64,
          mimeType: format,
          width: sheetW,
          height: sheetH,
          frames,
          columns,
          rows,
          timestamps,
        };
      }

      default:
        throw new Error(`Unknown MCP RPC method: "${method}"`);
    }
  }

  function scheduleReconnect(): void {
    if (disposed || reconnectTimer !== null) return;
    const delay = backoffMs;
    backoffMs = Math.min(6000, backoffMs + 2000);
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      connect();
    }, delay);
  }

  function connect(): void {
    if (disposed) return;
    try {
      const socket = new WebSocket(`ws://127.0.0.1:${wsPort}`);
      ws = socket;

      socket.onopen = () => {
        if (disposed) {
          socket.close();
          return;
        }
        backoffMs = 2000;
        sendJson({
          type: 'hello',
          clientId,
          projectName: project.data.name,
          width: project.data.width,
          height: project.data.height,
          url: window.location.href,
        });
      };

      socket.onmessage = (ev) => {
        let msg: WsIncomingMessage;
        try {
          msg = JSON.parse(String(ev.data)) as WsIncomingMessage;
        } catch {
          return;
        }

        if (msg.type === 'role') {
          const active = msg.active === true;
          const totalTabs = typeof msg.totalTabs === 'number' ? msg.totalTabs : 1;
          isActive = active;
          ui.mcpStatus = active ? 'active' : 'standby';
          ui.mcpTabCount = totalTabs;
          if (!active) {
            ui.mcpBusy = false;
            ui.mcpOperation = '';
          }
          syncDocumentTitle(active);
          return;
        }

        if (msg.type === 'busy') {
          if (!isActive) return;
          ui.mcpBusy = msg.busy === true;
          ui.mcpOperation = ui.mcpBusy ? (msg.operation ?? '') : '';
          return;
        }

        if (msg.type === 'rpc' && typeof msg.id === 'string' && typeof msg.method === 'string') {
          const rpcId = msg.id;
          if (!isActive) {
            sendJson({
              type: 'rpc_result',
              id: rpcId,
              ok: false,
              error: 'Tab is in standby mode (disabled for MCP).',
            });
            return;
          }

          void handleRpc(msg.method, msg.params ?? {})
            .then((result) => {
              sendJson({ type: 'rpc_result', id: rpcId, ok: true, result });
            })
            .catch((err) => {
              sendJson({
                type: 'rpc_result',
                id: rpcId,
                ok: false,
                error: err instanceof Error ? err.message : String(err),
              });
            });
        }
      };

      socket.onclose = () => {
        if (ws === socket) {
          ws = null;
          resetUiState();
          scheduleReconnect();
        }
      };

      socket.onerror = () => {
        // Close event handles cleanup & reconnect backoff
      };
    } catch {
      resetUiState();
      scheduleReconnect();
    }
  }

  connect();

  return () => {
    disposed = true;
    ui.claimMcpControl = null;
    if (reconnectTimer !== null) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    if (ws) {
      try {
        ws.close();
      } catch {
        // ignore close errors
      }
      ws = null;
    }
    resetUiState();
  };
}
