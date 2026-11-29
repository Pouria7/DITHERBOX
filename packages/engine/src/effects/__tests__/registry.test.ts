import { describe, expect, it } from 'vitest';
import { EFFECT_CATEGORIES, EFFECT_LIST, getEffectDefinition } from '../registry';
import { buildFragmentShaderSource, generateUniformDeclarations } from '../uniformBinder';

describe('Effect Registry & Schema Validation', () => {
  it('registers at least 55 unique effects across all 6 categories', () => {
    expect(EFFECT_LIST.length).toBeGreaterThanOrEqual(55);

    const seenIds = new Set<string>();
    const validCategories = new Set(EFFECT_CATEGORIES.map((c) => c.id));

    for (const def of EFFECT_LIST) {
      expect(def.id).toMatch(/^[a-z0-9-]+$/);
      expect(seenIds.has(def.id)).toBe(false);
      seenIds.add(def.id);

      expect(validCategories.has(def.category)).toBe(true);
      expect(def.name.trim().length).toBeGreaterThan(0);
      expect(def.description.trim().length).toBeGreaterThan(0);
      expect(getEffectDefinition(def.id)).toBe(def);

      const hasSinglePass = typeof def.fragmentShader === 'string' && def.fragmentShader.includes('void main()');
      const hasMultiPass = Array.isArray(def.passes) && def.passes.length > 0;
      expect(hasSinglePass || hasMultiPass).toBe(true);

      const passSources = hasMultiPass
        ? def.passes!.map((p) => p.fragmentShader)
        : [def.fragmentShader!];

      for (const body of passSources) {
        const fullSrc = buildFragmentShaderSource(def.params, body);
        expect(fullSrc.startsWith('#version 300 es')).toBe(true);
        expect(fullSrc).toContain('out vec4 fragColor;');
        expect(fullSrc).toContain('void main()');
      }
    }
  });

  it('validates parameter schemas and generates GLSL uniform declarations', () => {
    for (const def of EFFECT_LIST) {
      const seenKeys = new Set<string>();
      for (const param of def.params) {
        expect(param.key).toMatch(/^[a-zA-Z0-9_]+$/);
        expect(seenKeys.has(param.key)).toBe(false);
        seenKeys.add(param.key);

        if (param.type === 'slider' || param.type === 'number') {
          expect(param.min).toBeLessThanOrEqual(param.max);
          expect(param.default).toBeGreaterThanOrEqual(param.min);
          expect(param.default).toBeLessThanOrEqual(param.max);
          expect(param.step).toBeGreaterThan(0);
        } else if (param.type === 'select') {
          expect(param.options.length).toBeGreaterThan(0);
          expect(param.options.some((o) => o.value === param.default)).toBe(true);
        } else if (param.type === 'color') {
          expect(param.default).toMatch(/^#[0-9a-fA-F]{6}$/);
        } else if (param.type === 'palette') {
          expect(param.default.length).toBeGreaterThanOrEqual(2);
          expect(param.default.length).toBeLessThanOrEqual(16);
        } else if (param.type === 'gradient') {
          expect(param.default.length).toBeGreaterThanOrEqual(2);
        }
      }

      const decls = generateUniformDeclarations(def.params);
      for (const param of def.params) {
        expect(decls).toContain(`u_${param.key}`);
      }
    }
  });
});
