import { describe, expect, it } from 'vitest';
import {
  createBlankProject,
  createEffectInstance,
  createGeneratorLayer,
  createGroupLayer,
  createHtmlLayer,
} from '../layers/defaults';
import {
  applyPatchOpsAtomic,
  getAtPath,
  parsePathSegments,
  setLeafAtPathFast,
} from '../patch';

describe('@anaspect/ditherbox-engine JSON Patch & #id Path Resolver', () => {
  it('resolves #id and index paths across nested groups and effects', () => {
    const proj = createBlankProject(1080, 1080);
    const dither = createEffectInstance('bayer-dither', { spread: 1.0, bias: 0 });
    dither.id = 'fx-dither';
    const rings = createGeneratorLayer('rings');
    rings.id = 'lyr-rings';
    rings.effects = [dither];

    const grp = createGroupLayer('Group', [rings]);
    grp.id = 'grp-main';
    proj.layers = [grp];

    expect(parsePathSegments('layers.#grp-main.children.#lyr-rings.effects.#fx-dither.params.spread')).toEqual([
      'layers',
      '#grp-main',
      'children',
      '#lyr-rings',
      'effects',
      '#fx-dither',
      'params',
      'spread',
    ]);
    expect(
      parsePathSegments('/layers/#grp-main/children/#lyr-rings/effects/0/params/spread')
    ).toEqual([
      'layers',
      '#grp-main',
      'children',
      '#lyr-rings',
      'effects',
      '0',
      'params',
      'spread',
    ]);

    expect(getAtPath(proj, 'layers.#grp-main.children.#lyr-rings.effects.#fx-dither.params.spread')).toBe(
      1.0
    );
    expect(getAtPath(proj, '/layers/0/children/0/effects/0/params/bias')).toBe(0);
  });

  it('supports high-frequency zero-clone updates via setLeafAtPathFast', () => {
    const proj = createBlankProject(1080, 1080);
    const fx = createEffectInstance('rgb-split', { offset: 4 });
    fx.id = 'rgb';
    const layer = createGeneratorLayer('noise');
    layer.id = 'bg';
    layer.effects = [fx];
    proj.layers = [layer];

    for (let i = 0; i < 2000; i++) {
      setLeafAtPathFast(proj, 'layers.#bg.effects.#rgb.params.offset', i * 0.01);
    }

    expect(getAtPath(proj, 'layers.#bg.effects.#rgb.params.offset')).toBeCloseTo(19.99, 5);
  });

  it('applies add/remove/replace/move ops atomically and rolls back on failure', () => {
    const proj = createBlankProject(1080, 1080);
    const l1 = createGeneratorLayer('solid', { color: '#111111' }, 'Bottom');
    l1.id = 'bg';
    const l2 = createGeneratorLayer('rings', {}, 'Top');
    l2.id = 'rings';
    proj.layers = [l2, l1];

    const fxNew = createEffectInstance('bayer-dither', { pixelSize: 4 });
    fxNew.id = 'dither';

    const updated = applyPatchOpsAtomic(proj, [
      { op: 'add', path: 'layers.#bg.effects.-', value: fxNew },
      { op: 'replace', path: 'layers.#bg.opacity', value: 0.75 },
      { op: 'move', from: 'layers.#rings', path: 'layers.1' },
    ]);

    expect(updated.layers.map((l) => l.id)).toEqual(['bg', 'rings']);
    expect(updated.layers[0]!.opacity).toBe(0.75);
    expect(updated.layers[0]!.effects[0]!.id).toBe('dither');

    // Original remains untouched
    expect(proj.layers.map((l) => l.id)).toEqual(['rings', 'bg']);
    expect(proj.layers[1]!.effects.length).toBe(0);

    // Atomic failure leaves proj unchanged and rejects invalid duplicate id or bad path
    expect(() =>
      applyPatchOpsAtomic(updated, [
        { op: 'replace', path: 'name', value: 'Should Rollback' },
        { op: 'remove', path: 'layers.#missing-id' },
      ])
    ).toThrow();
    expect(updated.name).toBe('Untitled Project');
  });

  it('supports HtmlLayer creation and elementId updates via fast update and atomic apply', () => {
    const proj = createBlankProject(1200, 800);
    const html = createHtmlLayer({ id: 'lyr-html', elementId: 'hero-widget', width: 700, height: 420 });
    proj.layers = [html];

    setLeafAtPathFast(proj, 'layers.#lyr-html.elementId', 'card-a');
    expect(getAtPath(proj, 'layers.#lyr-html.elementId')).toBe('card-a');

    const updated = applyPatchOpsAtomic(proj, [
      { op: 'replace', path: 'layers.#lyr-html.elementId', value: 'card-b' },
      { op: 'replace', path: 'layers.#lyr-html.fitMode', value: 'cover' },
    ]);
    expect(updated.layers[0]!.kind).toBe('html');
    if (updated.layers[0]!.kind === 'html') {
      expect(updated.layers[0]!.elementId).toBe('card-b');
      expect(updated.layers[0]!.fitMode).toBe('cover');
    }
  });
});
