import {
  EFFECT_LIST,
  createAdjustmentLayer,
  createDefaultMask,
  createEffectInstance,
  createGeneratorLayer,
  createGroupLayer,
  createStarterProject,
  getDefaultParams,
  getEffectDefinition,
  nextId,
  type BlendMode,
  type EffectInstance,
  type GroupLayer,
  type Layer,
  type MaskConfig,
  type ParamAnimationConfig,
  type ParamValue,
  type ProjectData,
  type Transform2D,
} from '@anaspect/ditherbox-engine';
import {
  collectReferencedObjectUrls,
  revokeUnusedObjectUrls,
} from '../utils/projectBundle';

const MAX_HISTORY = 60;

export function clonePlain<T>(value: T): T {
  return structuredClone($state.snapshot(value) as T);
}

interface LayerRef {
  list: Layer[];
  index: number;
  layer: Layer;
  parentGroup: GroupLayer | null;
}

function findLayerRef(
  layers: Layer[],
  id: string,
  parentGroup: GroupLayer | null = null
): LayerRef | null {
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

function containsLayerId(layer: Layer, targetId: string): boolean {
  if (layer.id === targetId) return true;
  if (layer.kind === 'group') {
    return layer.children.some((c) => containsLayerId(c, targetId));
  }
  return false;
}

function findGroupById(layers: Layer[], id: string): GroupLayer | null {
  for (const l of layers) {
    if (l.kind === 'group') {
      if (l.id === id) return l;
      const nested = findGroupById(l.children, id);
      if (nested) return nested;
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

  private cleanupUnusedObjectUrls(): void {
    const active = collectReferencedObjectUrls([
      this.data,
      ...this.undoStack,
      ...this.redoStack,
    ]);
    revokeUnusedObjectUrls(active);
  }

  private pushHistorySnapshot(): void {
    this.undoStack.push(clonePlain(this.data));
    const trimmed = this.undoStack.length > MAX_HISTORY;
    if (trimmed) {
      this.undoStack.shift();
    }
    const hadRedo = this.redoStack.length > 0;
    this.redoStack = [];
    this.syncHistoryCounts();
    if (trimmed || hadRedo) {
      this.cleanupUnusedObjectUrls();
    }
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
    this.cleanupUnusedObjectUrls();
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
    this.cleanupUnusedObjectUrls();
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

  getParentGroupId(id: string): string | null {
    return findLayerRef(this.data.layers, id)?.parentGroup?.id ?? null;
  }

  moveLayer(layerId: string, targetParentId: string | null, targetIndex: number): void {
    const srcRef = findLayerRef(this.data.layers, layerId);
    if (!srcRef) return;

    let destGroup: GroupLayer | null = null;
    if (targetParentId !== null) {
      if (containsLayerId(srcRef.layer, targetParentId)) return;
      destGroup = findGroupById(this.data.layers, targetParentId);
      if (!destGroup) return;
    }

    const destList = destGroup ? destGroup.children : this.data.layers;
    let insertIdx = targetIndex;
    if (srcRef.list === destList && srcRef.index < targetIndex) {
      insertIdx = targetIndex - 1;
    }
    insertIdx = Math.max(0, Math.min(destList.length, insertIdx));

    if (srcRef.list === destList && srcRef.index === insertIdx) return;

    this.commit(() => {
      const [moved] = srcRef.list.splice(srcRef.index, 1);
      if (!moved) return;
      const clamped = Math.max(0, Math.min(destList.length, insertIdx));
      destList.splice(clamped, 0, moved);
      if (destGroup) {
        destGroup.expanded = true;
      }
      this.selectedLayerId = moved.id;
    });
  }

  toggleGroupExpanded(id: string): void {
    const grp = findGroupById(this.data.layers, id);
    if (!grp) return;
    grp.expanded = !grp.expanded;
    this.touch();
  }

  removeFromGroup(id: string): void {
    const srcRef = findLayerRef(this.data.layers, id);
    if (!srcRef || !srcRef.parentGroup) return;
    const parentRef = findLayerRef(this.data.layers, srcRef.parentGroup.id);
    if (!parentRef) return;

    this.commit(() => {
      const [moved] = srcRef.list.splice(srcRef.index, 1);
      if (!moved) return;
      parentRef.list.splice(parentRef.index, 0, moved);
      this.selectedLayerId = moved.id;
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

  setLayerMask(id: string, mask: MaskConfig | undefined): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.commit(() => {
      ref.layer.mask = mask;
    });
  }

  toggleLayerMask(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.commit(() => {
      if (!ref.layer.mask) {
        ref.layer.mask = createDefaultMask('shape');
      } else {
        ref.layer.mask.enabled = !ref.layer.mask.enabled;
      }
    });
  }

  getGroupMaskRole(id: string): {
    role: 'none' | 'mask-source' | 'masked-child';
    groupId: string | null;
    maskLayerId: string | null;
    groupName: string | null;
  } {
    const ref = findLayerRef(this.data.layers, id);
    if (ref?.parentGroup?.maskGroup) {
      const children = ref.parentGroup.children;
      const maskChild = children[children.length - 1];
      if (maskChild?.id === id) {
        return {
          role: 'mask-source',
          groupId: ref.parentGroup.id,
          maskLayerId: maskChild.id,
          groupName: ref.parentGroup.name,
        };
      }
      return {
        role: 'masked-child',
        groupId: ref.parentGroup.id,
        maskLayerId: maskChild?.id ?? null,
        groupName: ref.parentGroup.name,
      };
    }
    return { role: 'none', groupId: null, maskLayerId: null, groupName: null };
  }

  wrapInMaskGroup(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref || ref.layer.kind === 'adjustment') return;
    if (ref.layer.kind === 'group') {
      this.toggleGroupMaskMode(ref.layer.id);
      return;
    }
    this.commit(() => {
      const [removed] = ref.list.splice(ref.index, 1);
      if (!removed) return;
      const grp = createGroupLayer(`${removed.name} Mask`, [removed]);
      grp.maskGroup = true;
      grp.maskChannel =
        removed.kind === 'image' || removed.kind === 'generator' ? 'luminance' : 'alpha';
      grp.maskInvert = false;
      grp.maskFeather = 0;
      grp.showMaskLayer = false;
      ref.list.splice(ref.index, 0, grp);
      this.selectedLayerId = removed.id;
    });
  }

  toggleGroupMaskMode(id: string): void {
    const grp = findGroupById(this.data.layers, id);
    if (!grp) return;
    this.commit(() => {
      grp.maskGroup = !grp.maskGroup;
      if (grp.maskGroup) {
        grp.maskChannel ??= 'alpha';
        grp.maskInvert ??= false;
        grp.maskFeather ??= 0;
        grp.showMaskLayer ??= false;
      }
    });
  }

  toggleChildInvertGroupMask(id: string): void {
    const ref = findLayerRef(this.data.layers, id);
    if (!ref) return;
    this.commit(() => {
      ref.layer.invertGroupMask = !ref.layer.invertGroupMask;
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
    anim: ParamAnimationConfig,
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
