import type { EffectInstance } from '../effects/types';
import { createEffectInstance, nextId } from '../layers/defaults';
import { clonePlain } from './project.svelte';

export interface EffectPreset {
  id: string;
  name: string;
  builtin?: boolean;
  effects: Omit<EffectInstance, 'id'>[];
}

const PRESET_STORAGE_KEY = 'ditherbox:effect-presets-v1';

const BUILTIN_PRESETS: EffectPreset[] = [
  {
    id: 'builtin-bayer-zine',
    name: 'Chunky 8×8 Bayer Zine',
    builtin: true,
    effects: [
      {
        effectId: 'bayer-dither',
        enabled: true,
        params: {
          matrixSize: 8,
          pixelSize: 4,
          mode: 0,
          levels: 2,
          spread: 1.0,
          bias: 0,
          shadowColor: '#111111',
          highlightColor: '#ECE6D8',
        },
      },
    ],
  },
  {
    id: 'builtin-riso-two-ink',
    name: 'Riso 2-Ink Misregister',
    builtin: true,
    effects: [
      {
        effectId: 'halftone',
        enabled: true,
        params: {
          shape: 0,
          frequency: 52,
          angle: 22,
          contrast: 1.15,
          colorMode: 0,
          inkColor: '#111111',
          paperColor: '#F5EFE2',
        },
      },
      {
        effectId: 'riso-overprint',
        enabled: true,
        params: {
          inkA: '#FF5CC8',
          inkB: '#1638C7',
          paperColor: '#F5EFE2',
          offsetX: 6,
          offsetY: 4,
          dotFreq: 64,
          bleed: 0.25,
        },
      },
    ],
  },
  {
    id: 'builtin-crt-phosphor',
    name: 'CRT P39 Phosphor',
    builtin: true,
    effects: [
      {
        effectId: 'ascii',
        enabled: true,
        params: {
          cellSize: 10,
          charset: 0,
          colorMode: 1,
          fgColor: '#6AFF9B',
          bgColor: '#041208',
          contrast: 1.2,
        },
      },
      {
        effectId: 'crt',
        enabled: true,
        params: {
          curvature: 0.14,
          scanlineStrength: 0.35,
          maskStrength: 0.3,
          vignette: 0.38,
          bloom: 0.22,
        },
      },
    ],
  },
  {
    id: 'builtin-vhs-glitch',
    name: 'VHS Tracking Tear',
    builtin: true,
    effects: [
      {
        effectId: 'slice-shift',
        enabled: true,
        params: { slices: 22, amount: 0.04, seed: 4, angle: 0, speed: 0.8 },
      },
      {
        effectId: 'rgb-split',
        enabled: true,
        params: { distance: 12, angle: 8, radial: false },
      },
      {
        effectId: 'vhs',
        enabled: true,
        params: { tracking: 0.35, bleed: 0.55, noise: 0.22, wobble: 0.4, speed: 1.0 },
      },
    ],
  },
  {
    id: 'builtin-sticker-cut',
    name: 'Sticker Outline + Shadow',
    builtin: true,
    effects: [
      {
        effectId: 'outline',
        enabled: true,
        params: { width: 10, color: '#FFFFFF', mode: 0, threshold: 0.15 },
      },
      {
        effectId: 'drop-shadow',
        enabled: true,
        params: { offsetX: 12, offsetY: 12, blur: 0, opacity: 1.0, color: '#111111' },
      },
    ],
  },
];

function readCustomPresets(): EffectPreset[] {
  try {
    const raw = localStorage.getItem(PRESET_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // ignore invalid localStorage data
  }
  return [];
}

class PresetsStore {
  custom = $state<EffectPreset[]>(readCustomPresets());

  get all(): EffectPreset[] {
    return [...BUILTIN_PRESETS, ...this.custom];
  }

  savePreset(name: string, stack: EffectInstance[]): void {
    const cleanName = name.trim();
    if (!cleanName || stack.length === 0) return;
    const preset: EffectPreset = {
      id: nextId('preset'),
      name: cleanName,
      effects: clonePlain(stack).map(({ id: _omit, ...rest }) => rest),
    };
    this.custom = [preset, ...this.custom];
    this.persist();
  }

  deletePreset(id: string): void {
    this.custom = this.custom.filter((p) => p.id !== id);
    this.persist();
  }

  instantiatePreset(preset: EffectPreset): EffectInstance[] {
    return preset.effects.map((e) => {
      const base = createEffectInstance(e.effectId, clonePlain(e.params));
      base.enabled = e.enabled;
      if (e.animations) {
        base.animations = clonePlain(e.animations);
      }
      return base;
    });
  }

  private persist(): void {
    try {
      localStorage.setItem(PRESET_STORAGE_KEY, JSON.stringify($state.snapshot(this.custom)));
    } catch {
      // ignore quota errors
    }
  }
}

export const presets = new PresetsStore();
