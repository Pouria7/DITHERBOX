import { EFFECT_LIST, getEffectDefinition } from '../effects/registry';
import type { EffectInstance, ParamValue } from '../effects/types';
import { getDefaultParams } from '../effects/uniformBinder';
import {
  createAdjustmentLayer,
  createEffectInstance,
  createGeneratorLayer,
  createGroupLayer,
  createStarterProject,
  nextId,
} from '../layers/defaults';
import type { BlendMode, Layer, ProjectData, Transform2D } from '../types/project';

const MAX_HISTORY = 60;

export function clonePlain<T>(value: T): T {
  return structuredClone($state.snapshot(value) as T);
}

interface LayerRef {
  list: Layer[];
  index: number;
  layer: Layer;
  parentGroup: Layer | null;
}

function findLayerRef(layers: Layer[], id: string, parentGroup: Layer | null = null): LayerRef | null {
  for (let i = 0; i < layers.length; i++) {
    const l = layers[i]!;
    if (l.id === id) {
      return { list: layers, index: i, layer: l, parentGroup };
    }
    if (l.kind === 'group') {
      const child = findLayerRef(l.children, id, l);
      if (child) return child;
    }
  }
  return null;
}

class ProjectStore {
  data = $state<ProjectData>(createStarterProject());
  selectedLayerId = $state<string | null>(null);
  renderVersion = $state(0);

  private undoStack: ProjectData[] = [];
  private redoStack: ProjectData[] = [];
  private undoCount = $state(0);
  private redoCount = $state(0);
  private coalescingKey = '';
  private coalescingTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    this.selectedLayerId = this.data.layers[0]?.id ?? null;
  }

  get canUndo(): boolean {
    return this.undoCount > 0;
  }

  get canRedo(): boolean {
    return this.redoCount > 0;
  }

  private syncHistoryCounts(): void {
    this.undoCount = this.undoStack.length;
    this.redoCount = this.redoStack.length;
  }

  get selectedLayer(): Layer | null {
    if (!this.selectedLayerId) return null;
    return findLayerRef(this.data.layers, this.selectedLayerId)?.layer ?? null;
  }

  touch(): void {
    this.renderVersion++;
  }

  private pushHistorySnapshot(): void {
    this.undoStack.push(clonePlain(this.data));
    if (this.undoStack.length > MAX_HISTORY) {
      this.undoStack.shift();
    }
    this.redoStack = [];
    this.syncHistoryCounts();
  }

  /** Record undo checkpoint immediately before discrete actions */
  commit(fn: () => void): void {
    this.flushCoalesced();
    this.pushHistorySnapshot();
    fn();
    this.touch();
  }

  /** Coalesce rapid slider scrubs into a single undo step */
  mutateCoalesced(key: string, fn: () => void): void {
    if (this.coalescingKey !== key) {
      this.flushCoalesced();
      this.pushHistorySnapshot();
      this.coalescingKey = key;
    }
    if (this.coalescingTimer) clearTimeout(this.coalescingTimer);
    this.coalescingTimer = setTimeout(() => {
      this.coalescingKey = '';
      this.coalescingTimer = null;
    }, 450);
    fn();
    this.touch();
  }

  private flushCoalesced(): void {
    if (this.coalescingTimer) {
      clearTimeout(this.coalescingTimer);
      this.coalescingTimer = null;
    }
    this.coalescingKey = '';
  }

  undo(): void {
    this.flushCoalesced();
    const prev = this.undoStack.pop();
    if (!prev) return;
    this.redoStack.push(clonePlain(this.data));
    this.data = prev;
    if (this.selectedLayerId && !findLayerRef(this.data.layers, this.selectedLayerId)) {
      this.selectedLayerId = this.data.layers[0]?.id ?? null;
    }
    this.syncHistoryCounts();
    this.touch();
  }

  redo(): void {
    this.flushCoalesced();
    const next = this.redoStack.pop();
    if (!next) return;
    this.undoStack.push(clonePlain(this.data));
    this.data = next;
    if (this.selectedLayerId && !findLayerRef(this.data.layers, this.selectedLayerId)) {
      this.selectedLayerId = this.data.layers[0]?.id ?? null;
    }
    this.syncHistoryCounts();
    this.touch();
  }

  loadProject(next: ProjectData, recordHistory = false): void {
    if (recordHistory) {
      this.pushHistorySnapshot();
    } else {
      this.undoStack = [];
      this.redoStack = [];
      this.syncHistoryCounts();
    }
    this.data = structuredClone(next);
    this.selectedLayerId = this.data.layers[0]?.id ?? null;
    this.touch();
  }

  setCanvasSize(width: number, height: number): void {
    this.commit(() => {
      this.data.width = Math.max(64, Math.min(4096, Math.round(width)));
      this.data.height = Math.max(64, Math.min(4096, Math.round(height)));
    });
  }

  addLayer(layer: Layer, aboveSelected = true): void {
    this.commit(() => {
      if (aboveSelected && this.selectedLayerId) {
        const ref = findLayerRef(this.data.layers, this.selectedLayerId);
        if (ref) {
          ref.list.splice(ref.index, 0, layer);
          this.selectedLayerId = layer.id;
          return;
        }
      }
      this.data.layers.unshift(layer);
      this.selectedLayerId = layer.id;
    });
  }

  deleteLayer(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.commit(() => {
      ref.list.splice(ref.index, 1);
      if (this.selectedLayerId === id) {
        this.selectedLayerId =
          ref.list[ref.index]?.id ?? ref.list[ref.index - 1]?.id ?? this.data.layers[0]?.id ?? null;
      }
    });
  }

  duplicateLayer(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    const reassignIds = (l: Layer): Layer => {
      const copy = clonePlain(l);
      copy.id = nextId('lyr');
      copy.name = `${copy.name} Copy`;
      copy.effects = copy.effects.map((e) => ({ ...e, id: nextId('fx') }));
      if (copy.kind === 'group') {
        copy.children = copy.children.map(reassignIds);
      }
      return copy;
    };
    const dup = reassignIds(ref.layer);
    this.commit(() => {
      ref.list.splice(ref.index, 0, dup);
      this.selectedLayerId = dup.id;
    });
  }

  toggleVisibility(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.commit(() => {
      ref.layer.visible = !ref.layer.visible;
    });
  }

  toggleLock(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.commit(() => {
      ref.layer.locked = !ref.layer.locked;
    });
  }

  renameLayer(id: string, name: string): void {
    const trimmed = name.trim();
    if (!trimmed) return;
    const ref = findLayerRef(this.data.layers, id);
    if (!ref || ref.layer.name === trimmed) return;
    this.commit(() => {
      ref.layer.name = trimmed;
    });
  }

  reorderTopLevelLayer(fromIndex: number, toIndex: number): void {
    if (
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= this.data.layers.length ||
      toIndex >= this.data.layers.length
    ) {
      return;
    }
    this.commit(() => {
      const [moved] = this.data.layers.splice(fromIndex, 1);
      if (moved) {
        this.data.layers.splice(toIndex, 0, moved);
      }
    });
  }

  moveLayerStep(id: string, delta: -1 | 1): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    const target = ref.index + delta;
    if (target < 0 || target >= ref.list.length) return;
    this.commit(() => {
      const [moved] = ref.list.splice(ref.index, 1);
      if (moved) ref.list.splice(target, 0, moved);
    });
  }

  groupSelectedLayer(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    if (ref.layer.kind === 'group') {
      // Ungroup
      const group = ref.layer;
      this.commit(() => {
        ref.list.splice(ref.index, 1, ...group.children);
        this.selectedLayerId = group.children[0]?.id ?? this.data.layers[0]?.id ?? null;
      });
      return;
    }
    this.commit(() => {
      const [removed] = ref.list.splice(ref.index, 1);
      if (!removed) return;
      const grp = createGroupLayer(`${removed.name} Group`, [removed]);
      ref.list.splice(ref.index, 0, grp);
      this.selectedLayerId = grp.id;
    });
  }

  setLayerOpacity(id: string, opacity: number): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.mutateCoalesced(`opacity:${id}`, () => {
      ref.layer.opacity = Math.max(0, Math.min(1, opacity));
    });
  }

  setLayerBlendMode(id: string, mode: BlendMode): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.commit(() => {
      ref.layer.blendMode = mode;
    });
  }

  updateLayerTransform(id: string, patch: Partial<Transform2D>, coalesce = true): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref || ref.layer.locked) return;
    const apply = () => {
      Object.assign(ref.layer.transform, patch);
    };
    if (coalesce) {
      this.mutateCoalesced(`transform:${id}`, apply);
    } else {
      this.commit(apply);
    }
  }

  addEffect(target: 'layer' | 'global', effectId: string, layerId?: string): void {
    const inst = createEffectInstance(effectId);
    this.commit(() => {
      if (target === 'global') {
        this.data.globalEffects.push(inst);
      } else if (layerId) {
        const ref = findLayerRef(this.data.layers, layerId);
        if (ref) ref.layer.effects.push(inst);
      }
    });
  }

  removeEffect(target: 'layer' | 'global', effectInstanceId: string, layerId?: string): void {
    this.commit(() => {
      const list =
        target === 'global'
          ? this.data.globalEffects
          : findLayerRef(this.data.layers, layerId ?? '')?.layer.effects;
      if (!list) return;
      const idx = list.findIndex((e) => e.id === effectInstanceId);
      if (idx !== -1) list.splice(idx, 1);
    });
  }

  duplicateEffect(target: 'layer' | 'global', effectInstanceId: string, layerId?: string): void {
    this.commit(() => {
      const list =
        target === 'global'
          ? this.data.globalEffects
          : findLayerRef(this.data.layers, layerId ?? '')?.layer.effects;
      if (!list) return;
      const idx = list.findIndex((e) => e.id === effectInstanceId);
      if (idx === -1) return;
      const copy = clonePlain(list[idx]!);
      copy.id = nextId('fx');
      list.splice(idx + 1, 0, copy);
    });
  }

  toggleEffect(target: 'layer' | 'global', effectInstanceId: string, layerId?: string): void {
    this.commit(() => {
      const list =
        target === 'global'
          ? this.data.globalEffects
          : findLayerRef(this.data.layers, layerId ?? '')?.layer.effects;
      if (!list) return;
      const fx = list.find((e) => e.id === effectInstanceId);
      if (fx) fx.enabled = !fx.enabled;
    });
  }

  reorderEffect(
    target: 'layer' | 'global',
    fromIndex: number,
    toIndex: number,
    layerId?: string
  ): void {
    const list =
      target === 'global'
        ? this.data.globalEffects
        : findLayerRef(this.data.layers, layerId ?? '')?.layer.effects;
    if (
      !list ||
      fromIndex === toIndex ||
      fromIndex < 0 ||
      toIndex < 0 ||
      fromIndex >= list.length ||
      toIndex >= list.length
    ) {
      return;
    }
    this.commit(() => {
      const [moved] = list.splice(fromIndex, 1);
      if (moved) list.splice(toIndex, 0, moved);
    });
  }

  setEffectParam(
    target: 'layer' | 'global',
    effectInstanceId: string,
    key: string,
    value: ParamValue,
    layerId?: string,
    coalesce = true
  ): void {
    const list =
      target === 'global'
        ? this.data.globalEffects
        : findLayerRef(this.data.layers, layerId ?? '')?.layer.effects;
    if (!list) return;
    const fx = list.find((e) => e.id === effectInstanceId);
    if (!fx) return;
    const apply = () => {
      fx.params[key] = value;
    };
    if (coalesce) {
      this.mutateCoalesced(`fx:${effectInstanceId}:${key}`, apply);
    } else {
      this.commit(apply);
    }
  }

  setEffectAnimation(
    target: 'layer' | 'global',
    effectInstanceId: string,
    key: string,
    anim: import('../effects/types').ParamAnimationConfig,
    layerId?: string
  ): void {
    const list =
      target === 'global'
        ? this.data.globalEffects
        : findLayerRef(this.data.layers, layerId ?? '')?.layer.effects;
    if (!list) return;
    const fx = list.find((e) => e.id === effectInstanceId);
    if (!fx) return;
    this.commit(() => {
      if (!fx.animations) fx.animations = {};
      fx.animations[key] = anim;
    });
  }

  surpriseMe(): void {
    if (EFFECT_LIST.length === 0) return;
    const pick = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)]!;

    const randomiseEffect = (effectId: string): EffectInstance => {
      const def = getEffectDefinition(effectId);
      const params = def ? getDefaultParams(def.params) : {};
      if (def) {
        for (const p of def.params) {
          if (p.type === 'slider') {
            const span = p.max - p.min;
            // Stay within middle 65% sane range
            const raw = p.min + span * (0.18 + Math.random() * 0.64);
            params[p.key] = Math.round(raw / p.step) * p.step;
          } else if (p.type === 'angle') {
            params[p.key] = Math.round(Math.random() * 360);
          } else if (p.type === 'select' && p.options.length > 0) {
            params[p.key] = pick(p.options).value;
          }
        }
      }
      return {
        id: nextId('fx'),
        effectId,
        enabled: true,
        params,
        animations: {},
      };
    };

    const ditherCandidates = EFFECT_LIST.filter((e) => e.category === 'dither');
    const otherCandidates = EFFECT_LIST.filter((e) => e.category !== 'dither');

    this.commit(() => {
      let targetLayer = this.selectedLayer;
      if (!targetLayer) {
        targetLayer = createAdjustmentLayer('Surprise FX');
        this.data.layers.unshift(targetLayer);
        this.selectedLayerId = targetLayer.id;
      }

      const chosen: EffectInstance[] = [];
      if (otherCandidates.length > 0) {
        chosen.push(randomiseEffect(pick(otherCandidates).id));
      }
      if (ditherCandidates.length > 0) {
        chosen.push(randomiseEffect(pick(ditherCandidates).id));
      }
      if (chosen.length === 0) {
        chosen.push(randomiseEffect(pick(EFFECT_LIST).id));
      }
      targetLayer.effects = [...targetLayer.effects.slice(0, 1), ...chosen];
    });
  }
}

export const project = new ProjectStore();

export { createAdjustmentLayer, createGeneratorLayer };
