import {
  GENERATOR_META,
  createBlankProject,
  createDefaultLayerFillGradient,
  createDefaultMask,
  createGeneratorLayer,
  createGroupLayer,
  createHtmlLayer,
  createMaskGroupLayer,
  createShapeLayer,
  createTextLayer,
  getEffectDefinition,
  parseAndValidateProject,
  serializeProject,
  type Layer,
} from '@anaspect/ditherbox-engine';
import { describe, expect, it } from 'vitest';
import { BUILTIN_SAMPLES } from '../../samples';

function collectAllLayers(layers: Layer[]): Layer[] {
  const out: Layer[] = [];
  for (const l of layers) {
    out.push(l);
    if (l.kind === 'group') {
      out.push(...collectAllLayers(l.children));
    }
  }
  return out;
}

describe('Project Serialization & Built-In Samples', () => {
  it('validates all 7 built-in samples round-trip cleanly and use valid effects/generators', () => {
    expect(BUILTIN_SAMPLES.length).toBeGreaterThanOrEqual(6);

    for (const sample of BUILTIN_SAMPLES) {
      const proj = sample.create();
      expect(proj.width).toBeGreaterThanOrEqual(64);
      expect(proj.height).toBeGreaterThanOrEqual(64);
      expect(proj.layers.length).toBeGreaterThan(0);

      for (const layer of collectAllLayers(proj.layers)) {
        if (layer.kind === 'generator') {
          expect(GENERATOR_META[layer.generatorKind]).toBeDefined();
        }
        for (const fx of layer.effects) {
          expect(getEffectDefinition(fx.effectId)).toBeDefined();
        }
      }
      for (const gfx of proj.globalEffects) {
        expect(getEffectDefinition(gfx.effectId)).toBeDefined();
      }

      const json = serializeProject(proj);
      const restored = parseAndValidateProject(json);
      expect(restored.name).toBe(proj.name);
      expect(restored.width).toBe(proj.width);
      expect(restored.height).toBe(proj.height);
      expect(restored.layers.length).toBe(proj.layers.length);
      expect(restored.globalEffects.length).toBe(proj.globalEffects.length);
    }
  });

  it('rejects malformed JSON or out-of-range canvas dimensions', () => {
    expect(() => parseAndValidateProject('{bad json')).toThrow();
    expect(() => parseAndValidateProject('{"width":10,"height":10,"layers":[]}')).toThrow();
    expect(() => parseAndValidateProject('{"width":1080,"height":1080}')).toThrow();
  });

  it('normalizes and round-trips SDF shape masks, bitmap masks, and nested groups', () => {
    const proj = createBlankProject(1080, 1080, true);
    const maskedShape = createShapeLayer('star');
    maskedShape.mask = createDefaultMask('shape');
    maskedShape.mask.feather = 12;
    maskedShape.mask.invert = true;
    maskedShape.mask.shape!.shapeKind = 'star';
    maskedShape.mask.shape!.transform.rotation = 45;

    const maskedBmp = createGeneratorLayer('noise');
    maskedBmp.mask = {
      enabled: true,
      sourceType: 'bitmap',
      bitmap: {
        dataUrl: 'data:image/png;base64,AAAA',
        fileName: 'alpha.png',
        naturalWidth: 512,
        naturalHeight: 512,
        fitMode: 'cover',
        transform: { x: 10, y: -20, scaleX: 1.2, scaleY: 1.2, rotation: 0 },
      },
      invert: false,
      feather: 6,
    };

    const grp = createGroupLayer('Nested', [maskedShape, maskedBmp]);
    proj.layers = [grp];

    const restored = parseAndValidateProject(serializeProject(proj));
    expect(restored.transparentBackground).toBe(true);
    expect(restored.layers.length).toBe(1);
    const rGrp = restored.layers[0]!;
    expect(rGrp.kind).toBe('group');
    if (rGrp.kind === 'group') {
      expect(rGrp.children.length).toBe(2);
      expect(rGrp.children[0]!.mask?.sourceType).toBe('shape');
      expect(rGrp.children[0]!.mask?.shape?.shapeKind).toBe('star');
      expect(rGrp.children[0]!.mask?.shape?.transform.rotation).toBe(45);
      expect(rGrp.children[0]!.mask?.invert).toBe(true);
      expect(rGrp.children[0]!.mask?.feather).toBe(12);

      expect(rGrp.children[1]!.mask?.sourceType).toBe('bitmap');
      expect(rGrp.children[1]!.mask?.bitmap?.fileName).toBe('alpha.png');
      expect(rGrp.children[1]!.mask?.bitmap?.fitMode).toBe('cover');
      expect(rGrp.children[1]!.mask?.bitmap?.transform.x).toBe(10);
    }
  });

  it('normalizes and round-trips Mask Group config and per-child invertGroupMask', () => {
    const proj = createBlankProject(1080, 1350, false);
    const maskGrp = createMaskGroupLayer('Hero Cutout');
    maskGrp.maskChannel = 'luminance';
    maskGrp.maskInvert = true;
    maskGrp.maskFeather = 18;
    maskGrp.showMaskLayer = true;

    const topLayer = createGeneratorLayer('stripes');
    topLayer.invertGroupMask = true;
    const midLayer = createGeneratorLayer('noise');
    maskGrp.children.unshift(topLayer, midLayer);
    proj.layers = [maskGrp];

    const restored = parseAndValidateProject(serializeProject(proj));
    const rGrp = restored.layers[0]!;
    expect(rGrp.kind).toBe('group');
    if (rGrp.kind === 'group') {
      expect(rGrp.maskGroup).toBe(true);
      expect(rGrp.maskChannel).toBe('luminance');
      expect(rGrp.maskInvert).toBe(true);
      expect(rGrp.maskFeather).toBe(18);
      expect(rGrp.showMaskLayer).toBe(true);
      expect(rGrp.children.length).toBe(3);
      expect(rGrp.children[0]!.invertGroupMask).toBe(true);
      expect(rGrp.children[1]!.invertGroupMask).toBeUndefined();
    }
  });

  it('normalizes and round-trips HtmlLayer with clamping and elementId defaults', () => {
    const proj = createBlankProject(1080, 1080, false);
    const html = createHtmlLayer({
      elementId: 'custom-card',
      width: 640,
      height: 360,
      fitMode: 'cover',
    });
    const invalidRawHtml = {
      id: 'lyr-raw-html',
      name: 'Raw HTML',
      kind: 'html',
      elementId: '   ',
      width: 8,
      height: 99999,
      fitMode: 'invalid-mode',
      effects: [],
    };
    proj.layers = [html];
    const jsonObj = JSON.parse(serializeProject(proj));
    jsonObj.layers.push(invalidRawHtml);

    const restored = parseAndValidateProject(JSON.stringify(jsonObj));
    expect(restored.layers.length).toBe(2);

    const first = restored.layers[0]!;
    expect(first.kind).toBe('html');
    if (first.kind === 'html') {
      expect(first.elementId).toBe('custom-card');
      expect(first.width).toBe(640);
      expect(first.height).toBe(360);
      expect(first.fitMode).toBe('cover');
    }

    const second = restored.layers[1]!;
    expect(second.kind).toBe('html');
    if (second.kind === 'html') {
      expect(second.elementId).toBe('dom-slot-1');
      expect(second.width).toBe(32);
      expect(second.height).toBe(4096);
      expect(second.fitMode).toBe('contain');
    }
  });

  it('normalizes and round-trips ShapeLayer and TextLayer gradient fills while preserving v1 defaults', () => {
    const proj = createBlankProject(1080, 1350, false);
    const gradShape = createShapeLayer('polygon', {
      fillColor: '#FF5CC8',
      fillType: 'gradient',
      fillGradient: {
        kind: 'radial',
        stops: [
          { pos: 0, color: '#111111' },
          { pos: 0.5, color: '#FF5CC8' },
          { pos: 1, color: '#ECE6D8' },
        ],
        angle: 90,
        center: { x: 0.4, y: 0.6 },
        radius: 0.85,
      },
    });
    const gradText = createTextLayer({
      color: '#111111',
      fillType: 'gradient',
      fillGradient: createDefaultLayerFillGradient('#111111', '#FF5CC8', 'linear'),
    });
    const solidLegacyShape = createShapeLayer('rect', { fillColor: '#222222' });
    delete solidLegacyShape.fillType;

    proj.layers = [gradText, gradShape, solidLegacyShape];
    const restored = parseAndValidateProject(serializeProject(proj));

    const rText = restored.layers[0]!;
    const rShape = restored.layers[1]!;
    const rLegacy = restored.layers[2]!;

    expect(rText.kind).toBe('text');
    if (rText.kind === 'text') {
      expect(rText.fillType).toBe('gradient');
      expect(rText.fillGradient?.kind).toBe('linear');
      expect(rText.fillGradient?.angle).toBe(135);
    }

    expect(rShape.kind).toBe('shape');
    if (rShape.kind === 'shape') {
      expect(rShape.fillType).toBe('gradient');
      expect(rShape.fillGradient?.kind).toBe('radial');
      expect(rShape.fillGradient?.center).toEqual({ x: 0.4, y: 0.6 });
      expect(rShape.fillGradient?.radius).toBe(0.85);
      expect(rShape.fillGradient?.stops).toHaveLength(3);
    }

    expect(rLegacy.kind).toBe('shape');
    if (rLegacy.kind === 'shape') {
      expect(rLegacy.fillType).toBeUndefined();
      expect(rLegacy.fillGradient).toBeUndefined();
    }
  });
});
