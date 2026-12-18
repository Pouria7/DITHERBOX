import { describe, expect, it, vi } from 'vitest';
import type { GLContext } from '../engine/GLContext';
import { LayerRasterizer, resolveCanvasFillStyle } from '../engine/LayerRasterizer';
import {
  createBlankProject,
  createDefaultLayerFillGradient,
  createShapeLayer,
  createTextLayer,
} from '../layers/defaults';
import { applyPatchOpsAtomic, setLeafAtPathFast } from '../patch';
import type { ResolvedAssets, Surface2D } from '../platform';
import type { LayerFillGradient, ShapeKind, ShapeLayer, TextLayer } from '../types/project';
import {
  normalizeLayerFillGradient,
  parseAndValidateProject,
  serializeProject,
} from '../utils/serialization';

interface RecordedGradientCall {
  type: 'linear' | 'radial';
  args: number[];
  stops: Array<{ pos: number; color: string }>;
}

function createMockContext2D() {
  const gradients: RecordedGradientCall[] = [];
  const fills: unknown[] = [];
  const strokes: unknown[] = [];
  const fillTexts: Array<{ text: string; x: number; y: number; fillStyle: unknown }> = [];

  const ctx = {
    font: '',
    textBaseline: 'alphabetic',
    fillStyle: '#000000' as unknown,
    strokeStyle: '#000000' as unknown,
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    save: vi.fn(),
    restore: vi.fn(),
    clearRect: vi.fn(),
    scale: vi.fn(),
    beginPath: vi.fn(),
    closePath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    quadraticCurveTo: vi.fn(),
    ellipse: vi.fn(),
    fill: vi.fn(() => {
      fills.push(ctx.fillStyle);
    }),
    stroke: vi.fn(() => {
      strokes.push(ctx.strokeStyle);
    }),
    measureText: vi.fn((str: string) => ({ width: str.length * 10 })),
    fillText: vi.fn((text: string, x: number, y: number) => {
      fillTexts.push({ text, x, y, fillStyle: ctx.fillStyle });
    }),
    strokeText: vi.fn(),
    createLinearGradient: vi.fn((x0: number, y0: number, x1: number, y1: number) => {
      const rec: RecordedGradientCall = {
        type: 'linear',
        args: [x0, y0, x1, y1],
        stops: [],
      };
      gradients.push(rec);
      return {
        addColorStop(pos: number, color: string) {
          rec.stops.push({ pos, color });
        },
      } as unknown as CanvasGradient;
    }),
    createRadialGradient: vi.fn(
      (x0: number, y0: number, r0: number, x1: number, y1: number, r1: number) => {
        const rec: RecordedGradientCall = {
          type: 'radial',
          args: [x0, y0, r0, x1, y1, r1],
          stops: [],
        };
        gradients.push(rec);
        return {
          addColorStop(pos: number, color: string) {
            rec.stops.push({ pos, color });
          },
        } as unknown as CanvasGradient;
      }
    ),
  };

  return {
    ctx: ctx as unknown as CanvasRenderingContext2D,
    gradients,
    fills,
    strokes,
    fillTexts,
  };
}

function createMockRasterizerHarness() {
  const mock2d = createMockContext2D();
  let texCounter = 0;

  const surface = {
    width: 1,
    height: 1,
    getContext: vi.fn(() => mock2d.ctx),
  } as unknown as Surface2D;

  const assets: ResolvedAssets = {
    createCanvas: vi.fn(() => surface),
    loadImage: vi.fn(async () => ({}) as CanvasImageSource),
    ready: vi.fn(async () => {}),
  };

  const gl = {
    deleteTexture: vi.fn(),
  } as unknown as WebGL2RenderingContext;

  const glCtx = {
    gl,
    createTextureFromSource: vi.fn(() => ({ id: ++texCounter }) as unknown as WebGLTexture),
    updateTextureFromSource: vi.fn(),
  } as unknown as GLContext;

  const rasterizer = new LayerRasterizer(glCtx, assets);
  return { rasterizer, glCtx, mock2d };
}

describe('ShapeLayer & TextLayer gradient fills', () => {
  it('preserves full backward compatibility with legacy version 1 projects without fillType/fillGradient', () => {
    const legacyJson = JSON.stringify({
      version: 1,
      id: 'proj-legacy',
      name: 'Legacy Poster',
      width: 1080,
      height: 1350,
      backgroundColor: '#111111',
      transparentBackground: false,
      layers: [
        {
          id: 'shp-1',
          name: 'Legacy Shape',
          kind: 'shape',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
          effects: [],
          shapeKind: 'ellipse',
          fillColor: '#FF5CC8',
          strokeColor: '#111111',
          strokeWidth: 0,
          width: 400,
          height: 400,
          cornerRadius: 0,
          sides: 6,
          innerRadius: 0.45,
        },
        {
          id: 'txt-1',
          name: 'Legacy Text',
          kind: 'text',
          visible: true,
          locked: false,
          opacity: 1,
          blendMode: 'normal',
          transform: { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
          effects: [],
          text: 'HELLO',
          fontFamily: 'Anton',
          fontSize: 120,
          fontWeight: 400,
          letterSpacing: 0,
          lineHeight: 1,
          align: 'center',
          color: '#FFFFFF',
          italic: false,
          uppercase: false,
          maxWidth: 0,
          strokeColor: '#000000',
          strokeWidth: 0,
        },
      ],
      globalEffects: [],
    });

    const parsed = parseAndValidateProject(legacyJson);
    expect(parsed.version).toBe(1);
    const shape = parsed.layers[0] as ShapeLayer;
    const text = parsed.layers[1] as TextLayer;
    expect(shape.fillColor).toBe('#FF5CC8');
    expect(shape.fillType).toBeUndefined();
    expect(shape.fillGradient).toBeUndefined();
    expect(text.color).toBe('#FFFFFF');
    expect(text.fillType).toBeUndefined();
    expect(text.fillGradient).toBeUndefined();
  });

  it('normalizes and clamps LayerFillGradient stops, angles, centers, and radii', () => {
    const normalized = normalizeLayerFillGradient(
      {
        kind: 'radial',
        stops: [
          { pos: -0.5, color: '#111111' },
          { pos: 1.8, color: '#FF5CC8' },
        ],
        angle: -45,
        center: { x: -1, y: 2.5 },
        radius: 5,
      },
      '#111111'
    );

    expect(normalized.kind).toBe('radial');
    expect(normalized.stops).toEqual([
      { pos: 0, color: '#111111' },
      { pos: 1, color: '#FF5CC8' },
    ]);
    expect(normalized.angle).toBe(315);
    expect(normalized.center).toEqual({ x: 0, y: 1 });
    expect(normalized.radius).toBe(2.0);

    // Falls back cleanly when fewer than 2 valid stops are supplied
    const fallback = normalizeLayerFillGradient({ kind: 'linear', stops: [{ pos: 0, color: '#000' }] }, '#123456', '#ABCDEF');
    expect(fallback.kind).toBe('linear');
    expect(fallback.stops).toEqual([
      { pos: 0, color: '#123456' },
      { pos: 1, color: '#ABCDEF' },
    ]);
  });

  it('seeds gradient defaults in createShapeLayer and createTextLayer and round-trips through JSON', () => {
    const proj = createBlankProject(1080, 1080);
    const gradShape = createShapeLayer('star', {
      fillColor: '#FF5CC8',
      fillType: 'gradient',
    });
    const gradText = createTextLayer({
      color: '#111111',
      fillType: 'gradient',
      fillGradient: createDefaultLayerFillGradient('#111111', '#00FFAA', 'radial'),
    });
    proj.layers = [gradText, gradShape];

    const restored = parseAndValidateProject(serializeProject(proj));
    const rText = restored.layers[0] as TextLayer;
    const rShape = restored.layers[1] as ShapeLayer;

    expect(rText.fillType).toBe('gradient');
    expect(rText.fillGradient?.kind).toBe('radial');
    expect(rText.fillGradient?.stops).toEqual([
      { pos: 0, color: '#111111' },
      { pos: 1, color: '#00FFAA' },
    ]);

    expect(rShape.fillType).toBe('gradient');
    expect(rShape.fillGradient?.kind).toBe('linear');
    expect(rShape.fillGradient?.stops).toEqual([
      { pos: 0, color: '#FF5CC8' },
      { pos: 1, color: '#111111' },
    ]);
  });

  it('resolveCanvasFillStyle creates sorted linear/radial CanvasGradients or falls back to solid color', () => {
    const { ctx, gradients } = createMockContext2D();

    expect(
      resolveCanvasFillStyle(
        ctx,
        { fillType: 'solid', solidColor: '#FF5CC8' },
        { x: 0, y: 0, width: 200, height: 100 }
      )
    ).toBe('#FF5CC8');

    const linearGrad = resolveCanvasFillStyle(
      ctx,
      {
        fillType: 'gradient',
        solidColor: '#FF5CC8',
        fillGradient: {
          kind: 'linear',
          angle: 0,
          stops: [
            { pos: 1, color: '#FFFFFF' },
            { pos: 0, color: '#000000' },
          ],
        },
      },
      { x: 10, y: 20, width: 200, height: 100 }
    );
    expect(typeof linearGrad).toBe('object');
    expect(gradients[0]).toEqual({
      type: 'linear',
      args: [10, 70, 210, 70],
      stops: [
        { pos: 0, color: '#000000' },
        { pos: 1, color: '#FFFFFF' },
      ],
    });

    resolveCanvasFillStyle(
      ctx,
      {
        fillType: 'gradient',
        solidColor: '#FF5CC8',
        fillGradient: {
          kind: 'radial',
          angle: 0,
          center: { x: 0.25, y: 0.5 },
          radius: 0.5,
          stops: [
            { pos: 0, color: '#111111' },
            { pos: 1, color: '#FF5CC8' },
          ],
        },
      },
      { x: 100, y: 50, width: 400, height: 200 }
    );
    expect(gradients[1]).toEqual({
      type: 'radial',
      args: [200, 150, 0, 200, 150, 200],
      stops: [
        { pos: 0, color: '#111111' },
        { pos: 1, color: '#FF5CC8' },
      ],
    });
  });

  it('renders all ShapeLayer kinds with gradients and invalidates texture cache on fill updates', () => {
    const { rasterizer, glCtx, mock2d } = createMockRasterizerHarness();
    const kinds: ShapeKind[] = ['rect', 'ellipse', 'line', 'polygon', 'star'];

    for (const kind of kinds) {
      const shape = createShapeLayer(kind, {
        id: `shp-${kind}`,
        fillType: 'gradient',
        fillGradient: createDefaultLayerFillGradient('#111111', '#FF5CC8', 'linear'),
      });
      rasterizer.getShapeTexture(shape, 1080, 1350);
    }

    expect(mock2d.gradients).toHaveLength(5);
    expect(glCtx.createTextureFromSource).toHaveBeenCalledTimes(5);

    const proj = createBlankProject(1080, 1350);
    const liveShape = createShapeLayer('rect', {
      id: 'shp-live',
      fillColor: '#FF5CC8',
      fillType: 'solid',
    });
    proj.layers = [liveShape];

    // First draw + cache hit
    rasterizer.getShapeTexture(liveShape, 1080, 1350);
    rasterizer.getShapeTexture(liveShape, 1080, 1350);
    expect(glCtx.createTextureFromSource).toHaveBeenCalledTimes(6);
    expect(glCtx.updateTextureFromSource).toHaveBeenCalledTimes(0);

    // Mutate fillType & fillGradient via setLeafAtPathFast -> immediate re-rasterization
    setLeafAtPathFast(proj, 'layers.#shp-live.fillType', 'gradient');
    setLeafAtPathFast(
      proj,
      'layers.#shp-live.fillGradient',
      createDefaultLayerFillGradient('#000000', '#00FF88', 'radial')
    );
    rasterizer.getShapeTexture(proj.layers[0] as ShapeLayer, 1080, 1350);
    expect(glCtx.updateTextureFromSource).toHaveBeenCalledTimes(1);
    expect(mock2d.gradients[mock2d.gradients.length - 1]!.type).toBe('radial');

    // Mutate stop color via applyPatchOpsAtomic -> re-rasterizes again
    const patched = applyPatchOpsAtomic(proj, [
      {
        op: 'replace',
        path: 'layers.#shp-live.fillGradient.stops.1.color',
        value: '#FFEE00',
      },
    ]);
    rasterizer.getShapeTexture(patched.layers[0] as ShapeLayer, 1080, 1350);
    expect(glCtx.updateTextureFromSource).toHaveBeenCalledTimes(2);
    expect(mock2d.gradients[mock2d.gradients.length - 1]!.stops[1]).toEqual({
      pos: 1,
      color: '#FFEE00',
    });
  });

  it('renders TextLayer with gradient fill and invalidates cache on live gradient edits', () => {
    const { rasterizer, glCtx, mock2d } = createMockRasterizerHarness();
    const proj = createBlankProject(1080, 1350);
    const textLayer = createTextLayer({
      id: 'txt-live',
      text: 'GRADIENT\nTYPE',
      color: '#111111',
      fillType: 'solid',
    });
    proj.layers = [textLayer];

    // Solid text + cache hit
    rasterizer.getTextTexture(textLayer, 1080, 1350);
    rasterizer.getTextTexture(textLayer, 1080, 1350);
    expect(glCtx.createTextureFromSource).toHaveBeenCalledTimes(1);
    expect(glCtx.updateTextureFromSource).toHaveBeenCalledTimes(0);
    expect(mock2d.fillTexts[0]!.fillStyle).toBe('#111111');

    // Switch to linear gradient
    const grad: LayerFillGradient = {
      kind: 'linear',
      angle: 90,
      stops: [
        { pos: 0, color: '#FF5CC8' },
        { pos: 1, color: '#111111' },
      ],
    };
    setLeafAtPathFast(proj, 'layers.#txt-live.fillType', 'gradient');
    setLeafAtPathFast(proj, 'layers.#txt-live.fillGradient', grad);

    rasterizer.getTextTexture(proj.layers[0] as TextLayer, 1080, 1350);
    expect(glCtx.updateTextureFromSource).toHaveBeenCalledTimes(1);
    expect(mock2d.gradients).toHaveLength(1);
    expect(mock2d.gradients[0]!.type).toBe('linear');

    // Update angle -> cache invalidates and re-rasterizes
    setLeafAtPathFast(proj, 'layers.#txt-live.fillGradient.angle', 180);
    rasterizer.getTextTexture(proj.layers[0] as TextLayer, 1080, 1350);
    expect(glCtx.updateTextureFromSource).toHaveBeenCalledTimes(2);
    expect(mock2d.gradients).toHaveLength(2);
  });
});
