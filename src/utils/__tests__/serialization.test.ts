import { describe, expect, it } from 'vitest';
import { getEffectDefinition } from '../../effects/registry';
import { GENERATOR_META } from '../../layers/generatorSchema';
import { BUILTIN_SAMPLES } from '../../samples';
import type { Layer } from '../../types/project';
import { parseAndValidateProject, serializeProject } from '../serialization';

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
});
