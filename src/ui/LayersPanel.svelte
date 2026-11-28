<script lang="ts">
  import {
    createAdjustmentLayer,
    createGeneratorLayer,
    createGroupLayer,
    createImageLayer,
    createShapeLayer,
    createTextLayer,
  } from '../layers/defaults';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';
  import type { Layer } from '../types/project';
  import { attachImeSafeEnter } from '../utils/ime';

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

  // Drag reorder state (top-level layers)
  let draggingIdx = $state<number | null>(null);
  let dropTargetIdx = $state<number | null>(null);
  let dropLineY = $state<number | null>(null);
  let dragPointerId = -1;
  let dragTranslateY = $state(0);
  let dragStartY = 0;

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

  function addPresetLayer(kind: 'generator' | 'text' | 'shape' | 'adjustment' | 'group' | 'image'): void {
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
    } else if (kind === 'group') {
      project.addLayer(createGroupLayer('Layer Group', []));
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

  function startDrag(e: PointerEvent, index: number): void {
    if (e.button !== 0 || !listEl) return;
    e.preventDefault();
    e.stopPropagation();
    const handle = e.currentTarget as HTMLElement;
    handle.setPointerCapture(e.pointerId);
    dragPointerId = e.pointerId;
    draggingIdx = index;
    dropTargetIdx = index;
    dragStartY = e.clientY;
    dragTranslateY = 0;
    document.documentElement.classList.add('is-dragging-list');
  }

  function moveDrag(e: PointerEvent): void {
    if (draggingIdx === null || e.pointerId !== dragPointerId || !listEl) return;
    dragTranslateY = e.clientY - dragStartY;
    const items = Array.from(listEl.children).filter(
      (el): el is HTMLElement => el.hasAttribute('data-layer-idx')
    );
    if (items.length === 0) return;

    const y = e.clientY;
    let target = items.length;
    let markerY = items[items.length - 1]!.getBoundingClientRect().bottom;

    for (let i = 0; i < items.length; i++) {
      const rect = items[i]!.getBoundingClientRect();
      const mid = rect.top + rect.height * 0.5;
      if (y < mid) {
        target = i;
        markerY = rect.top;
        break;
      }
    }

    dropTargetIdx = target;
    const listRect = listEl.getBoundingClientRect();
    dropLineY = markerY - listRect.top + listEl.scrollTop;
  }

  function endDrag(e: PointerEvent): void {
    if (draggingIdx === null || e.pointerId !== dragPointerId) return;
    const from = draggingIdx;
    let to = dropTargetIdx ?? from;
    if (to > from) to -= 1;
    if (to !== from && to >= 0 && to < project.data.layers.length) {
      project.reorderTopLevelLayer(from, to);
      ui.announce(`Moved layer to position ${to + 1}`);
    }
    cleanupDrag(e);
  }

  function cancelDrag(e?: PointerEvent | KeyboardEvent): void {
    if (draggingIdx === null) return;
    cleanupDrag(e instanceof PointerEvent ? e : undefined);
    ui.announce('Layer reorder cancelled');
  }

  function cleanupDrag(e?: PointerEvent): void {
    if (e) {
      try {
        (e.currentTarget as HTMLElement).releasePointerCapture(e.pointerId);
      } catch {}
    }
    draggingIdx = null;
    dropTargetIdx = null;
    dropLineY = null;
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
      case 'group':
        return 'GRP';
    }
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && draggingIdx !== null) {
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
        <button type="button" role="menuitem" class="menu-item" onclick={() => addPresetLayer('group')}>
          <span class="badge">GRP</span> Folder Group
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
      {#if dropLineY !== null && draggingIdx !== null}
        <li class="drop-marker" style="top: {dropLineY}px;" aria-hidden="true"></li>
      {/if}

      {#each project.data.layers as layer, index (layer.id)}
        {@const isSelected = project.selectedLayerId === layer.id && ui.inspectorTab === 'layer'}
        {@const isDragged = draggingIdx === index}
        <li
          data-layer-idx={index}
          class="layer-item"
          class:is-selected={isSelected}
          class:is-hidden={!layer.visible}
          class:is-dragged={isDragged}
          style={isDragged ? `transform: translateY(${dragTranslateY}px) scale(1.01);` : ''}
        >
          <div class="layer-row">
            <button
              type="button"
              class="drag-handle"
              aria-label="Drag to reorder {layer.name}"
              title="Drag to reorder"
              onpointerdown={(e) => startDrag(e, index)}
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
              <span class="kind-chip">{getLayerBadge(layer)}</span>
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
                    {layer.blendMode !== 'normal' ? layer.blendMode.toUpperCase() + ' · ' : ''}
                    {Math.round(layer.opacity * 100)}%
                    {#if layer.effects.length > 0}
                      · {layer.effects.filter((e) => e.enabled).length}FX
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
                class="mini-btn"
                aria-label="Move {layer.name} up"
                title="Move Up"
                disabled={index === 0}
                onclick={() => project.moveLayerStep(layer.id, -1)}
              >
                ▲
              </button>
              <button
                type="button"
                class="mini-btn"
                aria-label="Move {layer.name} down"
                title="Move Down"
                disabled={index === project.data.layers.length - 1}
                onclick={() => project.moveLayerStep(layer.id, 1)}
              >
                ▼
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

          {#if layer.kind === 'group'}
            <div class="group-children">
              <div class="group-bar">
                <button
                  type="button"
                  class="mini-btn"
                  onclick={() => project.groupSelectedLayer(layer.id)}
                >
                  UNGROUP ({layer.children.length})
                </button>
              </div>
              {#each layer.children as child (child.id)}
                <button
                  type="button"
                  class="child-row"
                  class:is-selected={project.selectedLayerId === child.id}
                  onclick={() => {
                    project.selectedLayerId = child.id;
                    ui.inspectorTab = 'layer';
                  }}
                >
                  <span class="kind-chip">{getLayerBadge(child)}</span>
                  <span class="layer-name">{child.name}</span>
                </button>
              {/each}
            </div>
          {/if}
        </li>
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
    padding: 4px 6px 6px 18px;
    display: flex;
    flex-direction: column;
    gap: 4px;
    background: var(--bg-recessed);
  }

  .group-bar {
    display: flex;
    justify-content: flex-end;
  }

  .child-row {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 4px 6px;
    border: 1px solid var(--ink);
    background: var(--bg-elevated);
    cursor: pointer;
    text-align: start;

    &.is-selected {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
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
