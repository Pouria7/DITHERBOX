import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, resolve } from 'node:path';
import {
  BLEND_MODES,
  EFFECT_CATEGORIES,
  EFFECT_LIST,
  GENERATOR_LIST,
  PALETTE_PRESETS,
  RISO_SWATCHES,
} from '@anaspect/ditherbox-engine';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { loadImageSource } from './imageLoader';
import { DEFAULT_WS_MAX_PAYLOAD_BYTES } from './protocol';
import { StudioWsBridge } from './wsBridge';

interface SaveProjectResult {
  base64: string;
  format: 'v2-zip' | 'v1-json';
  byteLength: number;
  assetCount: number;
  projectName: string;
  layerCount: number;
}

interface VisualCaptureResult {
  base64: string;
  mimeType: string;
  width: number;
  height: number;
  [key: string]: unknown;
}

function jsonText(data: unknown) {
  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(data, null, 2),
      },
    ],
  };
}

function toolError(err: unknown) {
  const message = err instanceof Error ? err.message : String(err);
  return {
    isError: true as const,
    content: [
      {
        type: 'text' as const,
        text: `Error: ${message}`,
      },
    ],
  };
}

export const fillTypeSchema = z.enum(['solid', 'gradient']);

const gradientStopSchema = z.object({
  pos: z.number().min(0).max(1),
  color: z.string().min(1),
});

const gradientCenterSchema = z.object({
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

export const fillGradientSchema = z.object({
  kind: z.enum(['linear', 'radial']).optional(),
  stops: z.array(gradientStopSchema).min(2),
  angle: z.number().optional(),
  center: gradientCenterSchema.optional(),
  radius: z.number().min(0.1).max(2.0).optional(),
});

export const fillGradientPatchSchema = z.object({
  kind: z.enum(['linear', 'radial']).optional(),
  stops: z.array(gradientStopSchema).min(2).optional(),
  angle: z.number().optional(),
  center: gradientCenterSchema.optional(),
  radius: z.number().min(0.1).max(2.0).optional(),
});

export function getEffectsCatalog(category?: string, query?: string) {
  const q = query?.trim().toLowerCase() ?? '';
  const items = EFFECT_LIST.filter((ef) => {
    if (category && ef.category !== category) return false;
    if (!q) return true;
    return (
      ef.id.toLowerCase().includes(q) ||
      ef.name.toLowerCase().includes(q) ||
      ef.category.toLowerCase().includes(q)
    );
  }).map((ef) => ({
    id: ef.id,
    name: ef.name,
    category: ef.category,
    params: ef.params.map((p) => ({
      key: p.key,
      label: p.label,
      type: p.type,
      default: p.default,
      min: 'min' in p ? p.min : undefined,
      max: 'max' in p ? p.max : undefined,
      step: 'step' in p ? p.step : undefined,
      options: 'options' in p ? p.options : undefined,
      animatable: 'animatable' in p ? p.animatable : undefined,
    })),
  }));

  return {
    categories: EFFECT_CATEGORIES,
    total: items.length,
    effects: items,
  };
}

export function getGeneratorsCatalog() {
  return {
    total: GENERATOR_LIST.length,
    generators: GENERATOR_LIST.map((g) => ({
      kind: g.kind,
      name: g.name,
      usesTime: Boolean(g.usesTime),
      params: g.params,
    })),
  };
}

export function getPalettesCatalog() {
  return {
    palettes: PALETTE_PRESETS,
    risoSwatches: RISO_SWATCHES,
    blendModes: BLEND_MODES,
  };
}

export function createDitherboxMcpServer(bridge: StudioWsBridge): McpServer {
  const server = new McpServer({
    name: 'ditherbox-mcp',
    version: '0.1.3',
  });

  // ── Offline Catalog Tools (Zero Browser Round-Trip) ──

  server.registerTool(
    'list_effects',
    {
      description:
        'List available DITHERBOX WebGL2 shader effects and their parameter schemas without contacting the browser.',
      inputSchema: {
        category: z
          .enum(['dither', 'pattern', 'distortion', 'glitch', 'color', 'blur-stylize'])
          .optional()
          .describe('Filter by effect category'),
        query: z.string().optional().describe('Search keyword matching id, name, or category'),
      },
    },
    async ({ category, query }) => jsonText(getEffectsCatalog(category, query))
  );

  server.registerTool(
    'list_generators',
    {
      description:
        'List all procedural generator layer kinds (noise, gradients, stripes, voronoi, plasma, flow-field, etc.) and their params.',
      inputSchema: {},
    },
    async () => jsonText(getGeneratorsCatalog())
  );

  server.registerTool(
    'list_palettes',
    {
      description:
        'List built-in dithering color palettes, Risograph swatches, and layer blend modes.',
      inputSchema: {},
    },
    async () => jsonText(getPalettesCatalog())
  );

  // ── Studio Connection & Project Tools ──

  server.registerTool(
    'get_studio_status',
    {
      description:
        'Check connection state to DITHERBOX Studio, active tab count, project dimensions, GPU name, and HTML-in-Canvas support. Automatically opens Studio in browser if autoOpen is true (default) and no tab is open.',
      inputSchema: {
        autoOpen: z
          .boolean()
          .optional()
          .describe('Open Studio URL in browser automatically when no tab is connected (default: true)'),
      },
    },
    async ({ autoOpen }) => {
      try {
        if (autoOpen === false && !bridge.hasActiveClient()) {
          return jsonText({
            connected: false,
            wsPort: bridge.getPort(),
            tabs: bridge.getConnectedTabs(),
          });
        }
        const status = await bridge.call('get_status', {}, { operationLabel: 'get_studio_status' });
        return jsonText({
          connected: true,
          wsPort: bridge.getPort(),
          tabs: bridge.getConnectedTabs(),
          status,
        });
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'get_project',
    {
      description:
        'Inspect the current DITHERBOX Studio project tree (canvas dimensions, layers, masks, effects, global effects, selected layer).',
      inputSchema: {
        stripImageDataUrls: z
          .boolean()
          .optional()
          .describe('Omit large base64 data: URLs to keep output compact (default: true)'),
      },
    },
    async ({ stripImageDataUrls }) => {
      try {
        const res = await bridge.call('get_project', { stripImageDataUrls }, { operationLabel: 'get_project' });
        return jsonText(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'new_project',
    {
      description: 'Create a blank or starter DITHERBOX project in Studio (pushes undo checkpoint).',
      inputSchema: {
        name: z.string().optional(),
        width: z.number().int().min(64).max(4096).optional(),
        height: z.number().int().min(64).max(4096).optional(),
        backgroundColor: z.string().optional(),
        transparentBackground: z.boolean().optional(),
        starter: z
          .boolean()
          .optional()
          .describe('Use the multi-layer starter composition instead of a blank canvas'),
      },
    },
    async (args) => {
      try {
        const res = await bridge.call('new_project', args, { operationLabel: 'new_project' });
        return jsonText(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'load_project',
    {
      description:
        'Load a DITHERBOX project from a local filePath (.ditherbox v2 ZIP bundle or legacy .ditherbox.json v1) or an inline ProjectData JSON object/string.',
      inputSchema: {
        project: z.union([z.string(), z.record(z.unknown())]).optional(),
        filePath: z
          .string()
          .min(1)
          .optional()
          .describe('Local path to a .ditherbox (v2 ZIP) or .ditherbox.json (v1 JSON) file'),
      },
    },
    async ({ project, filePath }) => {
      try {
        if (filePath) {
          const resolved = resolve(filePath);
          let info;
          try {
            info = await stat(resolved);
          } catch (err) {
            const code = (err as NodeJS.ErrnoException)?.code;
            if (code === 'ENOENT') {
              throw new Error(`Project file not found: "${resolved}"`);
            }
            throw err;
          }
          if (!info.isFile()) {
            throw new Error(`Project path is not a file: "${resolved}"`);
          }
          if (info.size > DEFAULT_WS_MAX_PAYLOAD_BYTES) {
            throw new Error(
              `Project file exceeds WebSocket payload limit (${Math.round(DEFAULT_WS_MAX_PAYLOAD_BYTES / (1024 * 1024))} MB): "${resolved}"`
            );
          }
          const buf = await readFile(resolved);
          const res = await bridge.call(
            'load_project',
            {
              fileBase64: buf.toString('base64'),
              fileName: basename(resolved),
            },
            {
              timeoutMs: 60_000,
              operationLabel: 'load_project',
            }
          );
          return jsonText(res);
        }

        if (project === undefined) {
          throw new Error('Provide either "filePath" or "project" to load_project.');
        }

        const res = await bridge.call(
          'load_project',
          { project },
          { timeoutMs: 60_000, operationLabel: 'load_project' }
        );
        return jsonText(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'save_project',
    {
      description:
        'Pack the current Studio project in the browser and write it directly to savePath on disk (defaults to v2-zip .ditherbox bundle; also supports legacy v1-json).',
      inputSchema: {
        savePath: z.string().min(1).describe('Local file path to save the project bundle'),
        format: z
          .enum(['v2-zip', 'v1-json'])
          .optional()
          .describe('Project format: "v2-zip" (default) or legacy "v1-json"'),
      },
    },
    async ({ savePath, format = 'v2-zip' }) => {
      try {
        const res = await bridge.call<SaveProjectResult>(
          'save_project',
          { format },
          {
            timeoutMs: 60_000,
            operationLabel: 'save_project',
          }
        );
        const bytes = Buffer.from(res.base64, 'base64');
        const resolved = resolve(savePath);
        await mkdir(dirname(resolved), { recursive: true });
        await writeFile(resolved, bytes);
        return jsonText({
          savedTo: resolved,
          format: res.format,
          byteLength: bytes.byteLength,
          assetCount: res.assetCount,
          projectName: res.projectName,
          layerCount: res.layerCount,
        });
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'update_project_settings',
    {
      description: 'Update project title, canvas width/height, or background color/transparency.',
      inputSchema: {
        name: z.string().optional(),
        width: z.number().int().min(64).max(4096).optional(),
        height: z.number().int().min(64).max(4096).optional(),
        backgroundColor: z.string().optional(),
        transparentBackground: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        const res = await bridge.call('update_project_settings', args, {
          operationLabel: 'update_project',
        });
        return jsonText(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'undo',
    {
      description: 'Undo the last editing action in Studio.',
      inputSchema: {},
    },
    async () => {
      try {
        return jsonText(await bridge.call('undo', {}, { operationLabel: 'undo' }));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'redo',
    {
      description: 'Redo the last undone editing action in Studio.',
      inputSchema: {},
    },
    async () => {
      try {
        return jsonText(await bridge.call('redo', {}, { operationLabel: 'redo' }));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  // ── Layer & Effect Editing Tools ──

  server.registerTool(
    'add_image',
    {
      description:
        'Add an image layer to Studio from a local filePath, remote http/https url, or inline dataUrl without passing binary/base64 data through the LLM.',
      inputSchema: {
        filePath: z.string().optional().describe('Local image file path on disk'),
        url: z.string().optional().describe('Remote http:// or https:// image URL'),
        dataUrl: z.string().optional().describe('Inline data:image/...;base64,... fallback'),
        name: z.string().optional().describe('Layer name (defaults to file basename)'),
        fitMode: z
          .enum(['contain', 'cover', 'stretch', 'original'])
          .optional()
          .describe('Image fit mode (default: "cover")'),
        opacity: z.number().min(0).max(1).optional(),
        blendMode: z.string().optional(),
        transform: z
          .object({
            x: z.number().optional(),
            y: z.number().optional(),
            scaleX: z.number().optional(),
            scaleY: z.number().optional(),
            rotation: z.number().optional(),
          })
          .optional(),
        aboveSelected: z.boolean().optional(),
      },
    },
    async ({ filePath, url, dataUrl, name, fitMode = 'cover', opacity, blendMode, transform, aboveSelected }) => {
      try {
        const loaded = await loadImageSource({ filePath, url, dataUrl, name });
        const res = await bridge.call(
          'add_layer',
          {
            kind: 'image',
            dataUrl: loaded.dataUrl,
            mimeType: loaded.mimeType,
            fileName: loaded.fileName,
            name: loaded.name,
            fitMode,
            ...(opacity !== undefined ? { opacity } : {}),
            ...(blendMode !== undefined ? { blendMode } : {}),
            ...(transform !== undefined ? { transform } : {}),
            ...(aboveSelected !== undefined ? { aboveSelected } : {}),
          },
          { timeoutMs: 60_000, operationLabel: 'add_image' }
        );
        return jsonText(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'add_layer',
    {
      description:
        'Add a new layer (generator, text, shape, adjustment, html slot, group, or image) to Studio and select it.',
      inputSchema: {
        kind: z.enum(['generator', 'text', 'shape', 'adjustment', 'html', 'group', 'image']),
        name: z.string().optional(),
        aboveSelected: z.boolean().optional(),
        opacity: z.number().min(0).max(1).optional(),
        blendMode: z.string().optional(),
        transform: z
          .object({
            x: z.number().optional(),
            y: z.number().optional(),
            scaleX: z.number().optional(),
            scaleY: z.number().optional(),
            rotation: z.number().optional(),
          })
          .optional(),
        generatorKind: z.string().optional(),
        generatorParams: z.record(z.unknown()).optional(),
        text: z.string().optional(),
        fontFamily: z.string().optional(),
        fontSize: z.number().optional(),
        fontWeight: z.number().optional(),
        color: z.string().optional(),
        fillType: fillTypeSchema.optional().describe("Fill mode for text or shape layers ('solid' | 'gradient')"),
        fillGradient: fillGradientSchema
          .optional()
          .describe('Gradient fill configuration for text or shape layers'),
        align: z.enum(['left', 'center', 'right']).optional(),
        strokeColor: z.string().optional(),
        strokeWidth: z.number().optional(),
        shapeKind: z.enum(['rect', 'ellipse', 'line', 'polygon', 'star']).optional(),
        width: z.number().optional(),
        height: z.number().optional(),
        fillColor: z.string().optional(),
        cornerRadius: z.number().optional(),
        sides: z.number().optional(),
        innerRadius: z.number().optional(),
        elementId: z.string().optional(),
        fitMode: z.enum(['contain', 'cover', 'stretch', 'original']).optional(),
        filePath: z.string().optional().describe('Local image file path (for kind="image")'),
        url: z.string().optional().describe('Remote http:// or https:// image URL (for kind="image")'),
        dataUrl: z.string().optional(),
        fileName: z.string().optional(),
        maskGroup: z.boolean().optional(),
      },
    },
    async (args) => {
      try {
        if (args.kind === 'image' && (args.filePath || args.url || args.dataUrl)) {
          const loaded = await loadImageSource({
            filePath: args.filePath,
            url: args.url,
            dataUrl: args.dataUrl,
            fileName: args.fileName,
            name: args.name,
          });
          const { filePath: _fp, url: _u, ...rest } = args;
          const res = await bridge.call(
            'add_layer',
            {
              ...rest,
              dataUrl: loaded.dataUrl,
              mimeType: loaded.mimeType,
              fileName: loaded.fileName,
              name: loaded.name,
            },
            { timeoutMs: 60_000, operationLabel: 'add_layer:image' }
          );
          return jsonText(res);
        }

        const res = await bridge.call('add_layer', args, { operationLabel: `add_layer:${args.kind}` });
        return jsonText(res);
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'update_layer',
    {
      description:
        'Update properties of an existing layer (transform, opacity, blendMode, generatorParams, text, shape, fillType, fillGradient, group mask settings, etc.).',
      inputSchema: {
        layerId: z.string(),
        fillType: fillTypeSchema.optional().describe("Shortcut to update fillType ('solid' | 'gradient') on text/shape layers"),
        fillGradient: fillGradientPatchSchema
          .optional()
          .describe('Shortcut to update or patch fillGradient on text/shape layers'),
        patch: z
          .record(z.unknown())
          .optional()
          .describe('Partial layer property patch (also supports fillType and fillGradient)'),
      },
    },
    async ({ layerId, fillType, fillGradient, patch }) => {
      try {
        if (patch && 'fillType' in patch && patch.fillType !== undefined) {
          fillTypeSchema.parse(patch.fillType);
        }
        if (patch && 'fillGradient' in patch && patch.fillGradient !== undefined) {
          fillGradientPatchSchema.parse(patch.fillGradient);
        }
        const hasOverrides = fillType !== undefined || fillGradient !== undefined;
        const mergedPatch =
          patch || hasOverrides
            ? {
                ...(patch ?? {}),
                ...(fillType !== undefined ? { fillType } : {}),
                ...(fillGradient !== undefined ? { fillGradient } : {}),
              }
            : undefined;
        return jsonText(
          await bridge.call(
            'update_layer',
            { layerId, patch: mergedPatch },
            { operationLabel: 'update_layer' }
          )
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'delete_layer',
    {
      description: 'Delete a layer by ID.',
      inputSchema: {
        layerId: z.string(),
      },
    },
    async (args) => {
      try {
        return jsonText(
          await bridge.call('delete_layer', args, { operationLabel: 'delete_layer' })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'move_layer',
    {
      description: 'Reorder a layer or move it inside/outside a Group or Mask Group.',
      inputSchema: {
        layerId: z.string(),
        targetParentId: z.string().nullable().optional(),
        targetIndex: z.number().int().min(0),
      },
    },
    async (args) => {
      try {
        return jsonText(await bridge.call('move_layer', args, { operationLabel: 'move_layer' }));
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'select_layer',
    {
      description: 'Select a layer in Studio (or pass null to clear selection).',
      inputSchema: {
        layerId: z.string().nullable(),
      },
    },
    async (args) => {
      try {
        return jsonText(
          await bridge.call('select_layer', args, { operationLabel: 'select_layer' })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'add_effect',
    {
      description:
        'Attach a GPU effect instance to either a specific layer (default: currently selected layer) or project globalEffects.',
      inputSchema: {
        target: z.enum(['layer', 'global']),
        effectId: z.string().describe('Effect ID from list_effects'),
        layerId: z.string().optional(),
        enabled: z.boolean().optional(),
        params: z.record(z.unknown()).optional(),
        animations: z.record(z.unknown()).optional(),
      },
    },
    async (args) => {
      try {
        return jsonText(
          await bridge.call('add_effect', args, { operationLabel: `add_effect:${args.effectId}` })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'update_effect',
    {
      description: 'Update enabled flag, params, or LFO animations of an existing effect instance.',
      inputSchema: {
        target: z.enum(['layer', 'global']),
        effectInstanceId: z.string(),
        layerId: z.string().optional(),
        enabled: z.boolean().optional(),
        params: z.record(z.unknown()).optional(),
        animations: z.record(z.unknown()).optional(),
      },
    },
    async (args) => {
      try {
        return jsonText(
          await bridge.call('update_effect', args, { operationLabel: 'update_effect' })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'remove_effect',
    {
      description: 'Remove an effect instance from a layer or globalEffects.',
      inputSchema: {
        target: z.enum(['layer', 'global']),
        effectInstanceId: z.string(),
        layerId: z.string().optional(),
      },
    },
    async (args) => {
      try {
        return jsonText(
          await bridge.call('remove_effect', args, { operationLabel: 'remove_effect' })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'apply_patch',
    {
      description:
        'Atomically apply RFC 6902 patch operations (add/remove/replace/move, supporting #id selectors like /layers/#myId/effects/#fxId/params/intensity).',
      inputSchema: {
        ops: z.array(
          z.object({
            op: z.enum(['add', 'remove', 'replace', 'move']),
            path: z.string(),
            value: z.unknown().optional(),
            from: z.string().optional(),
          })
        ),
      },
    },
    async ({ ops }) => {
      try {
        return jsonText(
          await bridge.call('apply_patch', { ops }, { operationLabel: 'apply_patch' })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  // ── Playback & Viewport Tools ──

  server.registerTool(
    'set_playback',
    {
      description: 'Control animation playback state and scrub current playback time (seconds).',
      inputSchema: {
        playing: z.boolean().optional(),
        timeSec: z.number().min(0).optional(),
      },
    },
    async (args) => {
      try {
        return jsonText(
          await bridge.call('set_playback', args, { operationLabel: 'set_playback' })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'set_viewport',
    {
      description: 'Fit artwork to stage, reset 1:1 zoom, or set explicit zoom/pan viewport values.',
      inputSchema: {
        action: z.enum(['fit', 'zoom100']).optional(),
        zoom: z.number().min(0.06).max(8).optional(),
        panX: z.number().optional(),
        panY: z.number().optional(),
      },
    },
    async (args) => {
      try {
        return jsonText(
          await bridge.call('set_viewport', args, { operationLabel: 'set_viewport' })
        );
      } catch (err) {
        return toolError(err);
      }
    }
  );

  // ── Distinct Visual Output Tools ──

  server.registerTool(
    'render_image',
    {
      description:
        'Render clean final artwork directly from @anaspect/ditherbox-engine WebGL2 pipeline (without Studio chrome or transform handles). Optionally save to disk via savePath.',
      inputSchema: {
        format: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional(),
        width: z.number().int().min(64).max(4096).optional(),
        height: z.number().int().min(64).max(4096).optional(),
        time: z.number().min(0).optional().describe('Render at specific timestamp (seconds)'),
        quality: z.number().min(0.1).max(1).optional(),
        transparentBackground: z.boolean().optional(),
        savePath: z
          .string()
          .optional()
          .describe('Optional local file path to save the rendered image'),
        includeImageInResponse: z
          .boolean()
          .optional()
          .describe('Return image content block to LLM (default: true)'),
      },
    },
    async ({ savePath, includeImageInResponse = true, ...rpcArgs }) => {
      try {
        const res = await bridge.call<VisualCaptureResult>('render_image', rpcArgs, {
          timeoutMs: 60_000,
          operationLabel: 'render_image',
        });

        let savedTo: string | undefined;
        if (savePath) {
          const resolved = resolve(savePath);
          await mkdir(dirname(resolved), { recursive: true });
          await writeFile(resolved, Buffer.from(res.base64, 'base64'));
          savedTo = resolved;
        }

        const meta = {
          mimeType: res.mimeType,
          width: res.width,
          height: res.height,
          time: res.time,
          byteLength: res.byteLength,
          ...(savedTo ? { savedTo } : {}),
        };

        const content: Array<
          | { type: 'image'; data: string; mimeType: string }
          | { type: 'text'; text: string }
        > = [];

        if (includeImageInResponse) {
          content.push({
            type: 'image',
            data: res.base64,
            mimeType: res.mimeType,
          });
        }
        content.push({
          type: 'text',
          text: JSON.stringify(meta, null, 2),
        });

        return { content };
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'capture_screenshot',
    {
      description:
        'Capture a live Studio viewport screenshot showing zoom/pan framing, crop marks, selection transform box, and HUD metadata (mode="stage", default) or a fast scaled canvas snapshot (mode="canvas").',
      inputSchema: {
        mode: z.enum(['stage', 'canvas']).optional(),
        maxDimension: z.number().int().min(128).max(2048).optional(),
        format: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional(),
        quality: z.number().min(0.1).max(1).optional(),
      },
    },
    async (args) => {
      try {
        const res = await bridge.call<VisualCaptureResult>('capture_screenshot', args, {
          timeoutMs: 45_000,
          operationLabel: 'capture_screenshot',
        });
        const { base64: _b64, ...meta } = res;
        return {
          content: [
            {
              type: 'image' as const,
              data: res.base64,
              mimeType: res.mimeType,
            },
            {
              type: 'text' as const,
              text: JSON.stringify(meta, null, 2),
            },
          ],
        };
      } catch (err) {
        return toolError(err);
      }
    }
  );

  server.registerTool(
    'capture_filmstrip',
    {
      description:
        'Render multiple frames (default 6; ideal 5-10) sampled across an animation time window and stitch them into a single labeled contact-sheet image for inspecting motion and LFOs.',
      inputSchema: {
        frames: z.number().int().min(2).max(12).optional().describe('Number of frames (default: 6)'),
        startTime: z.number().min(0).optional().describe('Start timestamp in seconds (default: 0)'),
        endTime: z.number().min(0).optional().describe('End timestamp in seconds'),
        duration: z
          .number()
          .min(0.1)
          .optional()
          .describe('Duration window if endTime omitted (default: 3.0s)'),
        columns: z.number().int().min(1).max(6).optional(),
        frameWidth: z.number().int().min(120).max(640).optional(),
        format: z.enum(['image/png', 'image/jpeg', 'image/webp']).optional(),
        quality: z.number().min(0.1).max(1).optional(),
      },
    },
    async (args) => {
      try {
        const res = await bridge.call<VisualCaptureResult>('capture_filmstrip', args, {
          timeoutMs: 60_000,
          operationLabel: 'capture_filmstrip',
        });
        const { base64: _b64, ...meta } = res;
        return {
          content: [
            {
              type: 'image' as const,
              data: res.base64,
              mimeType: res.mimeType,
            },
            {
              type: 'text' as const,
              text: JSON.stringify(meta, null, 2),
            },
          ],
        };
      } catch (err) {
        return toolError(err);
      }
    }
  );

  return server;
}
