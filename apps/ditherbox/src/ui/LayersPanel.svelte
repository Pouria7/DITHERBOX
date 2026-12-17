<script lang="ts">
  import {
    createAdjustmentLayer,
    createGeneratorLayer,
    createGroupLayer,
    createHtmlLayer,
    createImageLayer,
    createMaskGroupLayer,
    createShapeLayer,
    createTextLayer,
    type Layer,
  } from '@anaspect/ditherbox-engine';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';
  import { attachImeSafeEnter } from '../utils/ime';
  import ContextMenu, { type ContextMenuItem } from './ContextMenu.svelte';

  interface Props {
    collapsed?: boolean;
    onToggleCollapse?: () => void;
  }

  let { collapsed = false, onToggleCollapse }: Props = $props();

  let addMenuOpen = $state(false);
  let editingId = $state<string | null>(null);
  let editingName = $state('');
  let fileInputEl: HTMLInputElement | undefined = $state();
  let listEl: HTMLUListElement | undefined = $state();

  interface DropTarget {
    parentId: string | null;
    index: number;
    mode: 'before' | 'after' | 'into';
    intoGroupId: string | null;
  }

  // Drag reorder state (tree-aware)
  let draggingId = $state<string | null>(null);
  let dropTarget = $state<DropTarget | null>(null);
  let dropLineY = $state<number | null>(null);
  let dropLineIndent = $state(6);
  let dragPointerId = -1;
  let dragTranslateY = $state(0);
  let dragStartY = 0;

  // Context menu state
  let ctxOpen = $state(false);
  let ctxX = $state(0);
  let ctxY = $state(0);
  let ctxLayerId = $state<string | null>(null);

  function findLayerForCtx(layers: Layer[], id: string): { layer: Layer; index: number; siblingCount: number; parentId: string | null } | null {
    for (let i = 0; i < layers.length; i++) {
      const l = layers[i]!;
      if (l.id === id) {
        return { layer: l, index: i, siblingCount: layers.length, parentId: null };
      }
      if (l.kind === 'group') {
        for (let j = 0; j < l.children.length; j++) {
          const c = l.children[j]!;
          if (c.id === id) {
            return { layer: c, index: j, siblingCount: l.children.length, parentId: l.id };
          }
          if (c.kind === 'group') {
            const deep = findLayerForCtx(c.children, id);
            if (deep) {
              return deep.parentId ? deep : { ...deep, parentId: c.id };
            }
          }
        }
      }
    }
    return null;
  }

  function openLayerContextMenu(e: MouseEvent, layer: Layer): void {
    e.preventDefault();
    e.stopPropagation();
    project.selectedLayerId = layer.id;
    ui.inspectorTab = 'layer';
    ctxLayerId = layer.id;
    ctxX = e.clientX;
    ctxY = e.clientY;
    ctxOpen = true;
  }

  let ctxItems = $derived.by((): ContextMenuItem[] => {
    if (!ctxLayerId) return [];
    const info = findLayerForCtx(project.data.layers, ctxLayerId);
    if (!info) return [];
    const l = info.layer;
    const isInGroup = project.getParentGroupId(l.id) !== null;
    const maskRole = project.getGroupMaskRole(l.id);

    const items: ContextMenuItem[] = [
      {
        label: 'Rename',
        shortcut: 'DblClick',
        action: () => beginRename(l),
      },
      {
        label: 'Duplicate',
        action: () => project.duplicateLayer(l.id),
      },
      {
        label: l.visible ? 'Hide Layer' : 'Show Layer',
        action: () => project.toggleVisibility(l.id),
      },
      {
        label: l.locked ? 'Unlock Layer' : 'Lock Layer',
        action: () => project.toggleLock(l.id),
      },
      { kind: 'separator' },
      {
        label: 'Move Up',
        disabled: info.index <= 0,
        action: () => project.moveLayerStep(l.id, -1),
      },
      {
        label: 'Move Down',
        disabled: info.index >= info.siblingCount - 1,
        action: () => project.moveLayerStep(l.id, 1),
      },
      {
        label: l.kind === 'group' ? 'Ungroup' : 'Group Layer',
        action: () => project.groupSelectedLayer(l.id),
      },
    ];

    if (isInGroup) {
      items.push({
        label: 'Remove from Group',
        action: () => project.removeFromGroup(l.id),
      });
    }

    if (l.kind === 'group') {
      items.push({
        label: l.maskGroup ? 'Disable Mask Group' : 'Enable Mask Group',
        checked: Boolean(l.maskGroup),
        action: () => project.toggleGroupMaskMode(l.id),
      });
    } else if (l.kind !== 'adjustment' && maskRole.role !== 'mask-source') {
      items.push({
        label: 'Use as Mask Group',
        action: () => {
          project.wrapInMaskGroup(l.id);
          ui.inspectorTab = 'layer';
        },
      });
    }

    if (maskRole.role === 'masked-child') {
      items.push({
        label: 'Invert Group Mask',
        checked: Boolean(l.invertGroupMask),
        action: () => project.toggleChildInvertGroupMask(l.id),
      });
    }

    items.push(
      { kind: 'separator' },
      {
        label: 'Delete Layer',
        shortcut: 'Del',
        danger: true,
        action: () => project.deleteLayer(l.id),
      }
    );

    return items;
  });

  function beginRename(layer: Layer): void {
    editingId = layer.id;
    editingName = layer.name;
  }

  function commitRename(): void {
    if (editingId) {
      project.renameLayer(editingId, editingName);
      editingId = null;
    }
  }

  function cancelRename(): void {
    editingId = null;
  }

  function imeInputAction(node: HTMLInputElement) {
    node.focus();
    node.select();
    const detach = attachImeSafeEnter(node, commitRename, cancelRename);
    return {
      destroy() {
        detach();
      },
    };
  }

  function collectExistingElementIds(layers: Layer[], out = new Set<string>()): Set<string> {
    for (const l of layers) {
      if (l.kind === 'html' && l.elementId) {
        out.add(l.elementId);
      }
      if (l.kind === 'group') {
        collectExistingElementIds(l.children, out);
      }
    }
    return out;
  }

  function nextHtmlElementId(): string {
    const used = collectExistingElementIds(project.data.layers);
    let idx = 1;
    while (used.has(`dom-slot-${idx}`)) {
      idx++;
    }
    return `dom-slot-${idx}`;
  }

  function addPresetLayer(
    kind: 'generator' | 'text' | 'shape' | 'adjustment' | 'group' | 'mask-group' | 'image' | 'html'
  ): void {
    addMenuOpen = false;
    if (kind === 'image') {
      fileInputEl?.click();
      return;
    }
    if (kind === 'generator') {
      project.addLayer(createGeneratorLayer('noise'));
    } else if (kind === 'text') {
      project.addLayer(createTextLayer());
    } else if (kind === 'shape') {
      project.addLayer(createShapeLayer('ellipse'));
    } else if (kind === 'adjustment') {
      project.addLayer(createAdjustmentLayer());
    } else if (kind === 'html') {
      const elementId = nextHtmlElementId();
      project.addLayer(createHtmlLayer({ elementId, name: `HTML (${elementId})` }));
    } else if (kind === 'group') {
      project.addLayer(createGroupLayer('Layer Group', []));
    } else if (kind === 'mask-group') {
      project.addLayer(createMaskGroupLayer('Mask Group'));
    }
    ui.inspectorTab = 'layer';
  }

  function handleImagePicked(e: Event): void {
    const input = e.currentTarget as HTMLInputElement;
    const files = input.files;
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = String(reader.result ?? '');
        const img = new Image();
        img.onload = () => {
          project.addLayer(
            createImageLayer(
              dataUrl,
              file.name,
              img.naturalWidth || 1024,
              img.naturalHeight || 1024
            )
          );
        };
        img.src = dataUrl;
      };
      reader.readAsDataURL(file);
    }
    input.value = '';
  }

  function startDrag(e: PointerEvent, layerId: string): void {
    if (e.button !== 0 || !listEl) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget as HTMLElement;
    handle.setPointerCapture(e.pointerId);
    dragPointerId = e.pointerId;
    draggingId = layerId;
    dropTarget = null;
    dropLineY = null;
    dropLineIndent = 6;
    dragStartY = e.clientY;
    dragTranslateY = 0;
    document.documentElement.classList.add('is-dragging-list');
  }

  function moveDrag(e: PointerEvent): void {
    if (!draggingId || e.pointerId !== dragPointerId || !listEl) return;
    dragTranslateY = e.clientY - dragStartY;

    const allTargets = Array.from(
      listEl.querySelectorAll<HTMLElement>('[data-layer-row-id], [data-empty-group-id]')
    );
    const candidates = allTargets.filter((el) => {
      if (el.dataset.layerRowId === draggingId || el.dataset.emptyGroupId === draggingId) {
        return false;
      }
      const anc = (el.dataset.ancestorIds ?? '').split(',').filter(Boolean);
      return !anc.includes(draggingId!);
    });

    const listRect = listEl.getBoundingClientRect();
    const y = e.clientY;

    if (candidates.length === 0) {
      dropTarget = { parentId: null, index: 0, mode: 'before', intoGroupId: null };
      dropLineY = 6;
      dropLineIndent = 6;
      return;
    }

    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const emptyGroupId = el.dataset.emptyGroupId;
      if (emptyGroupId) {
        if (y <= rect.bottom) {
          dropTarget = { parentId: emptyGroupId, index: 0, mode: 'into', intoGroupId: emptyGroupId };
          dropLineY = null;
          return;
        }
        continue;
      }

      const rowId = el.dataset.layerRowId!;
      const parentId = el.dataset.parentId ? el.dataset.parentId : null;
      const idx = Number(el.dataset.index ?? 0);
      const depth = Number(el.dataset.depth ?? 0);
      const isGroup = el.dataset.isGroup === '1';
      const hasChildren = Number(el.dataset.childCount ?? 0) > 0;
      const isExpanded = el.dataset.expanded === '1';
      const indentPx = 6 + depth * 14;

      if (isGroup) {
        const h = rect.height;
        if (y < rect.top + h * 0.25) {
          dropTarget = { parentId, index: idx, mode: 'before', intoGroupId: null };
          dropLineY = rect.top - listRect.top + listEl.scrollTop;
          dropLineIndent = indentPx;
          return;
        }
        if (y <= rect.top + h * 0.75) {
          dropTarget = { parentId: rowId, index: 0, mode: 'into', intoGroupId: rowId };
          dropLineY = null;
          return;
        }
        if (y <= rect.bottom) {
          if (isExpanded && hasChildren) {
            dropTarget = { parentId: rowId, index: 0, mode: 'before', intoGroupId: null };
            dropLineIndent = 6 + (depth + 1) * 14;
          } else {
            dropTarget = { parentId, index: idx + 1, mode: 'after', intoGroupId: null };
            dropLineIndent = indentPx;
          }
          dropLineY = rect.bottom - listRect.top + listEl.scrollTop;
          return;
        }
      } else {
        const mid = rect.top + rect.height * 0.5;
        if (y < mid) {
          dropTarget = { parentId, index: idx, mode: 'before', intoGroupId: null };
          dropLineY = rect.top - listRect.top + listEl.scrollTop;
          dropLineIndent = indentPx;
          return;
        }
        if (y <= rect.bottom) {
          dropTarget = { parentId, index: idx + 1, mode: 'after', intoGroupId: null };
          dropLineY = rect.bottom - listRect.top + listEl.scrollTop;
          dropLineIndent = indentPx;
          return;
        }
      }
    }

    // Past the last element: drop at the end of root stack
    const lastRect = candidates[candidates.length - 1]!.getBoundingClientRect();
    dropTarget = {
      parentId: null,
      index: project.data.layers.length,
      mode: 'after',
      intoGroupId: null,
    };
    dropLineY = lastRect.bottom - listRect.top + listEl.scrollTop;
    dropLineIndent = 6;
  }

  function endDrag(e: PointerEvent): void {
    if (!draggingId || e.pointerId !== dragPointerId) return;
    if (dropTarget) {
      project.moveLayer(draggingId, dropTarget.parentId, dropTarget.index);
      ui.announce(dropTarget.parentId ? 'Moved layer into group' : 'Moved layer');
    }
    cleanupDrag(e);
  }

  function cancelDrag(e?: PointerEvent | KeyboardEvent): void {
    if (!draggingId) return;
    cleanupDrag(e instanceof PointerEvent ? e : undefined);
    ui.announce('Layer reorder cancelled');
  }

  function cleanupDrag(e?: PointerEvent): void {
    if (e) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
    draggingId = null;
    dropTarget = null;
    dropLineY = null;
    dropLineIndent = 6;
    dragTranslateY = 0;
    dragPointerId = -1;
    document.documentElement.classList.remove('is-dragging-list');
  }

  function getLayerBadge(layer: Layer): string {
    switch (layer.kind) {
      case 'generator':
        return 'GEN';
      case 'text':
        return 'TXT';
      case 'image':
        return 'IMG';
      case 'shape':
        return 'SHP';
      case 'adjustment':
        return 'ADJ';
      case 'html':
        return 'HTML';
      case 'group':
        return layer.maskGroup ? 'MSK GRP' : 'GRP';
    }
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if ((e.key === 'Escape' || e.code === 'Escape') && draggingId !== null) {
      cancelDrag(e);
    }
  }}
/>

{#if collapsed}
  <aside class="rail-collapsed left" aria-label="Layers Panel Collapsed">
    <button
      type="button"
      class="studio-btn rail-expand-btn"
      onclick={onToggleCollapse}
      aria-label="Expand Layers Panel"
      title="Expand Layers Panel"
    >
      &raquo;
    </button>
    <span class="vertical-rail-label">LAYERS</span>
  </aside>
{:else}
  <aside class="layers-panel" aria-label="Layers">
    <div class="panel-header">
      <div class="panel-title-row">
        <h2 class="panel-heading">LAYERS</h2>
        <span class="count-pill">{project.data.layers.length}</span>
      </div>
      <div class="panel-header-actions">
        <button
          type="button"
          class="studio-btn add-layer-btn"
          aria-expanded={addMenuOpen}
          onclick={() => (addMenuOpen = !addMenuOpen)}
        >
          + LAYER
        </button>
        {#if onToggleCollapse}
          <button
            type="button"
            class="studio-btn icon-sq"
            onclick={onToggleCollapse}
            aria-label="Collapse Layers Panel"
            title="Collapse Layers"
          >
            &laquo;
          </button>
        {/if}
      </div>
    </div>

    {#if addMenuOpen}
      <div class="add-layer-menu" role="menu" aria-label="Add Layer Type">
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('generator')}>
          <span class="badge">GEN</span> Generator Pattern / Gradient
        </button>
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('text')}>
          <span class="badge">TXT</span> Typography Layer
        </button>
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('shape')}>
          <span class="badge">SHP</span> Vector SDF Shape
        </button>
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('image')}>
          <span class="badge">IMG</span> Upload Image / SVG
        </button>
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('adjustment')}>
          <span class="badge">ADJ</span> Adjustment FX Layer
        </button>
        <button
          type="button"
          role="menuitem"
          class="menu-item menu-item-dev"
          onclick={() => addPresetLayer('html')}
          title="Developer slot: bind a live DOM element in code with engine.bindElement()"
        >
          <span class="badge badge-dev">HTML</span>
          <span>HTML Element Slot</span>
          <span class="dev-pill">DEV</span>
        </button>
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('group')}>
          <span class="badge">GRP</span> Folder Group
        </button>
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('mask-group')}>
          <span class="badge">MSK</span> Mask Group (Shape Mask)
        </button>
      </div>
    {/if}

    <input
      bind:this={fileInputEl}
      type="file"
      accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
      multiple
      class="visually-hidden"
      aria-label="Upload image or SVG file"
      onchange={handleImagePicked}
    />

    <ul
      bind:this={listEl}
      class="layer-list panel-scroll"
      aria-label="Layer stack (top to bottom)"
    >
      {#if dropLineY !== null && draggingId !== null}
        <li
          class="drop-marker"
          style="top: {dropLineY}px; inset-inline-start: {dropLineIndent}px;"
          aria-hidden="true"
        ></li>
      {/if}

      {#snippet renderLayer(
        layer: Layer,
        parentId: string | null,
        index: number,
        depth: number,
        ancestors: string
      )}
        {@const isSelected = project.selectedLayerId === layer.id && ui.inspectorTab === 'layer'}
        {@const isDragged = draggingId === layer.id}
        {@const isDropInto = dropTarget?.intoGroupId === layer.id}
        {@const maskRole = project.getGroupMaskRole(layer.id)}
        <li
          class="layer-item"
          class:is-selected={isSelected}
          class:is-hidden={!layer.visible}
          class:is-dragged={isDragged}
          class:is-drop-into={isDropInto}
          class:is-mask-source={maskRole.role === 'mask-source'}
          style={isDragged ? `transform: translateY(${dragTranslateY}px) scale(1.01);` : ''}
        >
          <div
            class="layer-row"
            role="group"
            aria-label={layer.name}
            data-layer-row-id={layer.id}
            data-parent-id={parentId ?? ''}
            data-index={index}
            data-depth={depth}
            data-is-group={layer.kind === 'group' ? '1' : '0'}
            data-child-count={layer.kind === 'group' ? layer.children.length : 0}
            data-expanded={layer.kind === 'group' && layer.expanded ? '1' : '0'}
            data-ancestor-ids={ancestors}
            oncontextmenu={(e) => openLayerContextMenu(e, layer)}
          >
            <button
              type="button"
              class="drag-handle"
              aria-label="Drag to reorder {layer.name}"
              title="Drag to reorder or drop onto a Group"
              onpointerdown={(e) => startDrag(e, layer.id)}
              onpointermove={moveDrag}
              onpointerup={endDrag}
              onpointercancel={cancelDrag}
            >
              <svg viewBox="0 0 10 14" width="10" height="14" aria-hidden="true">
                <circle cx="3" cy="3" r="1.1" fill="currentColor" />
                <circle cx="7" cy="3" r="1.1" fill="currentColor" />
                <circle cx="3" cy="7" r="1.1" fill="currentColor" />
                <circle cx="7" cy="7" r="1.1" fill="currentColor" />
                <circle cx="3" cy="11" r="1.1" fill="currentColor" />
                <circle cx="7" cy="11" r="1.1" fill="currentColor" />
              </svg>
            </button>

            <button
              type="button"
              class="vis-btn"
              aria-pressed={layer.visible}
              aria-label={layer.visible ? `Hide ${layer.name}` : `Show ${layer.name}`}
              title={layer.visible ? 'Hide layer' : 'Show layer'}
              onclick={() => project.toggleVisibility(layer.id)}
            >
              {#if layer.visible}
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <path d="M1.5 8s2.5-4.5 6.5-4.5S14.5 8 14.5 8s-2.5 4.5-6.5 4.5S1.5 8 1.5 8z" fill="none" stroke="currentColor" stroke-width="1.6"/>
                  <circle cx="8" cy="8" r="2" fill="currentColor"/>
                </svg>
              {:else}
                <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
                  <line x1="2" y1="2" x2="14" y2="14" stroke="currentColor" stroke-width="1.8"/>
                  <path d="M2 8s2.2-3.8 6-3.8c1.1 0 2.1.3 3 .8" fill="none" stroke="currentColor" stroke-width="1.4"/>
                </svg>
              {/if}
            </button>

            <div class="layer-main">
              {#if layer.kind === 'group'}
                <button
                  type="button"
                  class="grp-toggle-btn"
                  aria-expanded={layer.expanded}
                  aria-label={layer.expanded ? `Collapse ${layer.name}` : `Expand ${layer.name}`}
                  title={layer.expanded ? 'Collapse Group' : 'Expand Group'}
                  onclick={() => project.toggleGroupExpanded(layer.id)}
                >
                  {layer.expanded ? '▾' : '▸'}
                </button>
              {/if}
              <span class="kind-chip" class:is-dev={layer.kind === 'html'}>{getLayerBadge(layer)}</span>
              {#if layer.kind === 'html'}
                <span class="dev-role-chip" title="Developer DOM slot — bind via engine.bindElement()">DEV</span>
              {/if}
              {#if maskRole.role === 'mask-source'}
                <span class="mask-role-chip" title="Mask source for layers above in group">MASK</span>
              {/if}
              {#if maskRole.role === 'masked-child' && layer.invertGroupMask}
                <span class="mask-inv-chip" title="Inverted Group Mask">INV</span>
              {/if}
              {#if editingId === layer.id}
                <input
                  use:imeInputAction
                  type="text"
                  class="rename-input"
                  bind:value={editingName}
                  onblur={commitRename}
                  aria-label="Rename layer"
                />
              {:else}
                <button
                  type="button"
                  class="layer-select-btn"
                  aria-current={isSelected ? 'true' : undefined}
                  onclick={() => {
                    project.selectedLayerId = layer.id;
                    ui.inspectorTab = 'layer';
                  }}
                  ondblclick={() => beginRename(layer)}
                >
                  <span class="layer-name">{layer.name}</span>
                  <span class="layer-meta">
                    {layer.kind === 'html' ? `#${layer.elementId} · ` : ''}
                    {layer.blendMode !== 'normal' ? layer.blendMode.toUpperCase() + ' · ' : ''}
                    {Math.round(layer.opacity * 100)}%
                    {#if layer.effects.length > 0}
                      · {layer.effects.filter((e) => e.enabled).length}FX
                    {/if}
                    {#if layer.kind === 'group'}
                      · {layer.children.length} ITEMS
                    {/if}
                  </span>
                </button>
              {/if}
            </div>

            <div class="layer-quick-btns">
              <button
                type="button"
                class="mini-btn"
                aria-pressed={layer.locked}
                aria-label={layer.locked ? `Unlock ${layer.name}` : `Lock ${layer.name}`}
                title={layer.locked ? 'Unlock' : 'Lock'}
                onclick={() => project.toggleLock(layer.id)}
              >
                {layer.locked ? 'LCK' : 'ULK'}
              </button>
              <button
                type="button"
                class="mini-btn"
                aria-label="Duplicate {layer.name}"
                title="Duplicate"
                onclick={() => project.duplicateLayer(layer.id)}
              >
                DUP
              </button>
              <button
                type="button"
                class="mini-btn danger"
                aria-label="Delete {layer.name}"
                title="Delete Layer"
                onclick={() => project.deleteLayer(layer.id)}
              >
                ×
              </button>
            </div>
          </div>

          {#if layer.kind === 'group' && layer.expanded}
            {@const childAncestors = ancestors ? `${ancestors},${layer.id}` : layer.id}
            <div class="group-children">
              {#if layer.children.length === 0}
                <div
                  class="group-drop-empty"
                  data-empty-group-id={layer.id}
                  data-ancestor-ids={ancestors}
                >
                  Drop layers here
                </div>
              {:else}
                <ul class="group-children-list" aria-label="{layer.name} children">
                  {#each layer.children as child, childIdx (child.id)}
                    {@render renderLayer(child, layer.id, childIdx, depth + 1, childAncestors)}
                  {/each}
                </ul>
              {/if}
            </div>
          {/if}
        </li>
      {/snippet}

      {#each project.data.layers as layer, index (layer.id)}
        {@render renderLayer(layer, null, index, 0, '')}
      {/each}
    </ul>

    <div class="panel-footer-bar">
      <button
        type="button"
        class="studio-btn global-fx-btn"
        class:is-active={ui.inspectorTab === 'global'}
        onclick={() => (ui.inspectorTab = 'global')}
      >
        GLOBAL COMPOSITE FX ({project.data.globalEffects.filter((e) => e.enabled).length})
      </button>
      {#if project.selectedLayer}
        <button
          type="button"
          class="studio-btn"
          title="Group / Ungroup Selected Layer"
          onclick={() => project.selectedLayerId && project.groupSelectedLayer(project.selectedLayerId)}
        >
          {project.selectedLayer.kind === 'group' ? 'UNGRP' : 'GRP'}
        </button>
      {/if}
    </div>
  </aside>
{/if}

<ContextMenu
  open={ctxOpen}
  x={ctxX}
  y={ctxY}
  items={ctxItems}
  onClose={() => (ctxOpen = false)}
/>

<style>
  .layers-panel {
    inline-size: 272px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg-paper);
    border-inline-end: var(--border);
    min-block-size: 0;
    position: relative;
  }

  .rail-collapsed.left {
    inline-size: 36px;
    flex-shrink: 0;
    background: var(--bg-paper);
    border-inline-end: var(--border);
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 8px 4px;
    gap: 12px;
  }

  .rail-expand-btn {
    padding: 2px 6px;
    min-inline-size: 26px;
  }

  .vertical-rail-label {
    writing-mode: vertical-rl;
    transform: rotate(180deg);
    font-family: var(--font-display);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: var(--ink-muted);
  }

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 8px 10px;
    border-block-end: var(--border);
    background: var(--bg-elevated);
    gap: 6px;
  }

  .panel-title-row {
    display: flex;
    align-items: center;
    gap: 6px;
  }

  .panel-heading {
    font-family: var(--font-display);
    font-size: 15px;
    font-weight: 700;
    letter-spacing: 0.08em;
  }

  .count-pill {
    font-size: 10px;
    font-weight: 700;
    padding: 1px 5px;
    border: 1.5px solid var(--ink);
    background: var(--bg-recessed);
  }

  .panel-header-actions {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .icon-sq {
    padding: 2px 6px;
  }

  .add-layer-menu {
    display: flex;
    flex-direction: column;
    border-block-end: var(--border);
    background: var(--bg-elevated);
    padding: 6px;
    gap: 4px;
  }

  .menu-item {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 8px;
    border: 1.5px solid var(--ink);
    background: var(--bg-paper);
    text-align: start;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }

  @media (hover: hover) {
    .menu-item:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .badge,
  .kind-chip {
    font-size: 9px;
    font-weight: 700;
    padding: 1px 4px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
    color: var(--ink);
    flex-shrink: 0;
  }

  .badge-dev,
  .kind-chip.is-dev {
    background: #6366f1;
    color: #ffffff;
  }

  .dev-pill,
  .dev-role-chip {
    margin-inline-start: auto;
    font-size: 8px;
    font-weight: 700;
    padding: 1px 4px;
    border: 1px solid var(--ink);
    background: #0f172a;
    color: #a5b4fc;
    flex-shrink: 0;
  }

  .dev-role-chip {
    margin-inline-start: 0;
  }

  .layer-list {
    position: relative;
    flex: 1 1 auto;
    min-block-size: 0;
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .drop-marker {
    position: absolute;
    inset-inline: 6px;
    block-size: 3px;
    background: var(--accent-pink);
    z-index: 20;
    pointer-events: none;
  }

  .layer-item {
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
    position: relative;
  }

  .layer-item.is-selected {
    background: var(--accent-pink);
    color: var(--accent-ink);
    box-shadow: 3px 3px 0 var(--ink);
  }

  .layer-item.is-selected .group-children .layer-item{
    background-color: var(--accent-pink-40) ;
  }

  .layer-item.is-selected .drag-handle,
  .layer-item.is-selected .vis-btn,
  .layer-item.is-selected .layer-quick-btns,
  .layer-item.is-selected .mini-btn,
  .layer-item.is-selected .kind-chip {
    border-color: var(--accent-ink);
  }

  .layer-item.is-hidden {
    opacity: 0.62;
  }

  .layer-item.is-dragged {
    z-index: 15;
    box-shadow: var(--shadow-hard);
    pointer-events: none;
  }

  .layer-item.is-drop-into > .layer-row {
    outline: 2px dashed var(--ink);
    outline-offset: -3px;
    background: var(--accent-pink);
    color: var(--accent-ink);
  }

  .grp-toggle-btn {
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    color: var(--ink);
    inline-size: 16px;
    block-size: 16px;
    display: grid;
    place-items: center;
    font-size: 10px;
    line-height: 1;
    padding: 0;
    cursor: pointer;
    flex-shrink: 0;
  }

  .mask-role-chip {
    font-size: 8px;
    font-weight: 700;
    padding: 1px 4px;
    border: 1px solid var(--ink);
    background: var(--accent-orange);
    color: var(--accent-ink);
    flex-shrink: 0;
  }

  .mask-inv-chip {
    font-size: 8px;
    font-weight: 700;
    padding: 1px 3px;
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    color: var(--ink);
    flex-shrink: 0;
  }

  .layer-item.is-mask-source {
    border-top: 2px dashed var(--ink);
  }

  .layer-row {
    display: flex;
    align-items: stretch;
    min-block-size: 42px;
  }

  .drag-handle {
    display: grid;
    place-items: center;
    inline-size: 20px;
    border: 0;
    border-inline-end: 1px solid var(--ink);
    background: transparent;
    cursor: grab;
    touch-action: none;
    -webkit-user-select: none;
    user-select: none;
    padding: 0;
  }

  .vis-btn {
    display: grid;
    place-items: center;
    inline-size: 26px;
    border: 0;
    border-inline-end: 1px solid var(--ink);
    background: transparent;
    cursor: pointer;
    padding: 0;
  }

  .layer-main {
    flex: 1 1 auto;
    min-inline-size: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
  }

  .layer-select-btn {
    flex: 1 1 auto;
    min-inline-size: 0;
    border: 0;
    background: transparent;
    padding: 0;
    text-align: start;
    cursor: pointer;
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  .layer-name {
    font-size: 11px;
    font-weight: 700;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .layer-meta {
    font-size: 9px;
    opacity: 0.78;
    text-transform: uppercase;
  }

  .rename-input {
    inline-size: 100%;
    border: 1.5px solid var(--ink);
    background: var(--bg-paper);
    color: var(--ink);
    padding: 2px 4px;
    font-size: 11px;
  }

  .layer-quick-btns {
    display: grid;
    grid-template-columns: repeat(2, auto);
    border-inline-start: 1px solid var(--ink);
  }

  .mini-btn {
    border: 0;
    border-inline-end: 1px solid var(--ink);
    border-block-end: 1px solid var(--ink);
    background: transparent;
    font-size: 8px;
    font-weight: 700;
    padding: 1px 4px;
    cursor: pointer;
    line-height: 1.1;

    &:disabled {
      opacity: 0.3;
      cursor: not-allowed;
    }

    &[aria-pressed="true"] {
      background: var(--ink);
      color: var(--bg-paper);
    }

    &.danger:hover {
      background: var(--accent-orange);
      color: var(--accent-ink);
    }
  }

  .group-children {
    border-block-start: 1px solid var(--ink);
    padding: 6px 6px 6px 14px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    background: var(--bg-recessed);
  }

  .group-children-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .group-drop-empty {
    border: 1px dashed var(--ink-muted);
    padding: 8px 6px;
    text-align: center;
    font-size: 10px;
    color: var(--ink-muted);
    text-transform: uppercase;
    letter-spacing: 0.04em;
  }

  .panel-footer-bar {
    display: flex;
    gap: 6px;
    padding: 8px;
    border-block-start: var(--border);
    background: var(--bg-elevated);
  }

  .global-fx-btn {
    flex: 1 1 auto;
    font-size: 10px;
  }
</style>
