<script lang="ts">
  import {
    EFFECT_CATEGORIES,
    EFFECT_LIST,
    getEffectDefinition,
    type EffectInstance,
    type ParamAnimationConfig,
    type ParamValue,
  } from '@anaspect/ditherbox-engine';
  import { presets } from '../stores/presets.svelte';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';
  import { attachImeSafeEnter } from '../utils/ime';
  import ParamControl from './controls/ParamControl.svelte';

  interface Props {
    target: 'layer' | 'global';
    layerId?: string;
    effects: EffectInstance[];
  }

  let { target, layerId, effects }: Props = $props();

  let pickerOpen = $state(false);
  let search = $state('');
  let presetMenuOpen = $state(false);
  let newPresetName = $state('');
  let listEl: HTMLDivElement | undefined = $state();

  let draggingIdx = $state<number | null>(null);
  let dropTargetIdx = $state<number | null>(null);
  let dropLineY = $state<number | null>(null);
  let dragPointerId = -1;
  let dragStartY = 0;
  let dragTranslateY = $state(0);

  let filteredCategories = $derived.by(() => {
    const q = search.trim().toLowerCase();
    return EFFECT_CATEGORIES.map((cat) => ({
      ...cat,
      items: EFFECT_LIST.filter(
        (fx) =>
          fx.category === cat.id &&
          (!q ||
            fx.name.toLowerCase().includes(q) ||
            fx.description.toLowerCase().includes(q) ||
            fx.id.includes(q))
      ),
    })).filter((c) => c.items.length > 0);
  });

  function pickEffect(effectId: string): void {
    project.addEffect(target, effectId, layerId);
    pickerOpen = false;
    search = '';
  }

  function applyPreset(presetId: string): void {
    const found = presets.all.find((p) => p.id === presetId);
    if (!found) return;
    const instances = presets.instantiatePreset(found);
    project.commit(() => {
      if (target === 'global') {
        project.data.globalEffects = [...project.data.globalEffects, ...instances];
      } else if (project.selectedLayer) {
        project.selectedLayer.effects = [...project.selectedLayer.effects, ...instances];
      }
    });
    presetMenuOpen = false;
  }

  function saveCurrentAsPreset(): void {
    if (!newPresetName.trim() || effects.length === 0) return;
    presets.savePreset(newPresetName, effects);
    newPresetName = '';
  }

  function imePresetInput(node: HTMLInputElement) {
    const detach = attachImeSafeEnter(node, saveCurrentAsPreset);
    return { destroy: detach };
  }

  function startDrag(e: PointerEvent, idx: number): void {
    if (e.button !== 0 || !listEl) return;
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragPointerId = e.pointerId;
    draggingIdx = idx;
    dropTargetIdx = idx;
    dragStartY = e.clientY;
    dragTranslateY = 0;
  }

  function moveDrag(e: PointerEvent): void {
    if (draggingIdx === null || e.pointerId !== dragPointerId || !listEl) return;
    dragTranslateY = e.clientY - dragStartY;
    const cards = Array.from(listEl.children).filter(
      (el): el is HTMLElement => el.hasAttribute('data-fx-idx')
    );
    if (cards.length === 0) return;

    const y = e.clientY;
    let targetIdx = cards.length;
    let markerY = cards[cards.length - 1]!.getBoundingClientRect().bottom;
    for (let i = 0; i < cards.length; i++) {
      const r = cards[i]!.getBoundingClientRect();
      if (y < r.top + r.height * 0.5) {
        targetIdx = i;
        markerY = r.top;
        break;
      }
    }
    dropTargetIdx = targetIdx;
    const listRect = listEl.getBoundingClientRect();
    dropLineY = markerY - listRect.top;
  }

  function endDrag(e: PointerEvent): void {
    if (draggingIdx === null || e.pointerId !== dragPointerId) return;
    const from = draggingIdx;
    let to = dropTargetIdx ?? from;
    if (to > from) to -= 1;
    if (to !== from && to >= 0 && to < effects.length) {
      project.reorderEffect(target, from, to, layerId);
      ui.announce(`Moved effect to slot ${to + 1}`);
    }
    cancelDrag(e);
  }

  function cancelDrag(e?: PointerEvent): void {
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
  }

  function handleParamChange(fxId: string, key: string, val: ParamValue, coalesce = true): void {
    project.setEffectParam(target, fxId, key, val, layerId, coalesce);
  }

  function handleAnimChange(fxId: string, key: string, anim: ParamAnimationConfig): void {
    project.setEffectAnimation(target, fxId, key, anim, layerId);
  }
</script>

<svelte:window
  onkeydown={(e) => {
    if ((e.key === 'Escape' || e.code === 'Escape') && draggingIdx !== null) cancelDrag();
  }}
/>

<section class="fx-section" aria-label="Effect Stack">
  <div class="fx-bar">
    <h3 class="section-label">EFFECT STACK ({effects.length})</h3>
    <div class="fx-bar-actions">
      <button
        type="button"
        class="studio-btn small-btn"
        aria-expanded={presetMenuOpen}
        onclick={() => {
          presetMenuOpen = !presetMenuOpen;
          pickerOpen = false;
        }}
      >
        PRESETS
      </button>
      <button
        type="button"
        class="studio-btn small-btn is-cta"
        aria-expanded={pickerOpen}
        onclick={() => {
          pickerOpen = !pickerOpen;
          presetMenuOpen = false;
        }}
      >
        + EFFECT
      </button>
    </div>
  </div>

  {#if presetMenuOpen}
    <div class="drawer-box">
      <div class="preset-save-row">
        <input
          use:imePresetInput
          type="text"
          class="studio-input preset-input"
          placeholder="Save stack preset name..."
          bind:value={newPresetName}
        />
        <button
          type="button"
          class="studio-btn small-btn"
          disabled={!newPresetName.trim() || effects.length === 0}
          onclick={saveCurrentAsPreset}
        >
          SAVE
        </button>
      </div>
      <div class="preset-list">
        {#each presets.all as p (p.id)}
          <div class="preset-item">
            <button type="button" class="preset-apply" onclick={() => applyPreset(p.id)}>
              {p.name} ({p.effects.length})
            </button>
            {#if !p.builtin}
              <button
                type="button"
                class="mini-x"
                aria-label="Delete preset {p.name}"
                onclick={() => presets.deletePreset(p.id)}
              >
                ×
              </button>
            {/if}
          </div>
        {/each}
      </div>
    </div>
  {/if}

  {#if pickerOpen}
    <div class="drawer-box picker-box">
      <input
        type="search"
        class="studio-input search-input"
        placeholder="Filter effects (bayer, halftone, crt, warp...)"
        bind:value={search}
        aria-label="Filter effects"
      />
      <div class="picker-scroll panel-scroll">
        {#each filteredCategories as cat (cat.id)}
          <div class="cat-group">
            <div class="cat-title">{cat.label}</div>
            <div class="cat-grid">
              {#each cat.items as item (item.id)}
                <button
                  type="button"
                  class="fx-pick-btn"
                  title={item.description}
                  onclick={() => pickEffect(item.id)}
                >
                  {item.name}
                </button>
              {/each}
            </div>
          </div>
        {/each}
        {#if filteredCategories.length === 0}
          <p class="empty-msg">No effects match "{search}".</p>
        {/if}
      </div>
    </div>
  {/if}

  <div bind:this={listEl} class="fx-cards">
    {#if dropLineY !== null && draggingIdx !== null}
      <div class="drop-line" style="top: {dropLineY}px;" aria-hidden="true"></div>
    {/if}

    {#if effects.length === 0}
      <p class="empty-msg">No effects applied. Click + EFFECT to stack GPU shaders.</p>
    {/if}

    {#each effects as inst, idx (inst.id)}
      {@const def = getEffectDefinition(inst.effectId)}
      {@const isDragged = draggingIdx === idx}
      <article
        data-fx-idx={idx}
        class="fx-sticker"
        class:is-disabled={!inst.enabled}
        class:is-dragged={isDragged}
        style={isDragged ? `transform: translateY(${dragTranslateY}px);` : ''}
      >
        <header class="fx-sticker-head">
          <button
            type="button"
            class="fx-grip"
            aria-label="Reorder {def?.name ?? inst.effectId}"
            onpointerdown={(e) => startDrag(e, idx)}
            onpointermove={moveDrag}
            onpointerup={endDrag}
            onpointercancel={() => cancelDrag()}
          >
            ⋮⋮
          </button>

          <input
            type="checkbox"
            class="brutal-checkbox"
            checked={inst.enabled}
            aria-label="Toggle {def?.name ?? inst.effectId}"
            onchange={() => project.toggleEffect(target, inst.id, layerId)}
          />

          <span class="fx-title">{def?.name ?? inst.effectId}</span>

          <div class="fx-card-btns">
            <button
              type="button"
              class="card-act"
              title="Move Up"
              disabled={idx === 0}
              onclick={() => project.reorderEffect(target, idx, idx - 1, layerId)}
            >
              ▲
            </button>
            <button
              type="button"
              class="card-act"
              title="Move Down"
              disabled={idx === effects.length - 1}
              onclick={() => project.reorderEffect(target, idx, idx + 1, layerId)}
            >
              ▼
            </button>
            <button
              type="button"
              class="card-act"
              title="Duplicate Effect"
              onclick={() => project.duplicateEffect(target, inst.id, layerId)}
            >
              +
            </button>
            <button
              type="button"
              class="card-act danger"
              title="Remove Effect"
              onclick={() => project.removeEffect(target, inst.id, layerId)}
            >
              ×
            </button>
          </div>
        </header>

        {#if def && inst.enabled}
          <div class="fx-params">
            {#each def.params as param (param.key)}
              <ParamControl
                prefixId={inst.id}
                {param}
                allValues={inst.params}
                animation={inst.animations?.[param.key]}
                onChangeValue={(key, val, col) => handleParamChange(inst.id, key, val, col)}
                onChangeAnimation={(key, anim) => handleAnimChange(inst.id, key, anim)}
              />
            {/each}
          </div>
        {/if}
      </article>
    {/each}
  </div>
</section>

<style>
  .fx-section {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .fx-bar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }
  .fx-bar-actions {
    display: flex;
    gap: 5px;
  }
  .small-btn {
    min-block-size: 24px;
    padding: 2px 7px;
    font-size: 10px;
  }
  .drawer-box {
    border: var(--border);
    background: var(--bg-elevated);
    padding: 7px;
    box-shadow: var(--shadow-sm);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .search-input,
  .preset-input {
    inline-size: 100%;
  }
  .preset-save-row {
    display: flex;
    gap: 5px;
  }
  .preset-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .preset-item {
    display: flex;
    gap: 4px;
  }
  .preset-apply {
    flex: 1 1 auto;
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    padding: 4px 6px;
    text-align: start;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;

    &:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }
  .mini-x {
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    padding: 0 6px;
    cursor: pointer;
    font-weight: 700;
  }
  .picker-scroll {
    max-block-size: 260px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .cat-title {
    font-family: var(--font-display);
    font-size: 11px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--ink-muted);
    border-block-end: 1px solid var(--ink);
    margin-block-end: 4px;
  }
  .cat-grid {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 4px;
  }
  .fx-pick-btn {
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    padding: 4px 5px;
    text-align: start;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;

    &:hover {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }
  .fx-cards {
    position: relative;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .drop-line {
    position: absolute;
    inset-inline: 0;
    block-size: 3px;
    background: var(--accent-pink);
    z-index: 20;
    pointer-events: none;
  }
  .fx-sticker {
    border: var(--border);
    background: var(--bg-elevated);
    box-shadow: var(--shadow-sm);
  }
  .fx-sticker.is-disabled {
    opacity: 0.6;
  }
  .fx-sticker.is-dragged {
    z-index: 15;
    box-shadow: var(--shadow-hard);
    pointer-events: none;
  }
  .fx-sticker-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 5px 6px;
    background: var(--bg-recessed);
    border-block-end: 1px solid var(--ink);
  }
  .fx-grip {
    border: 0;
    background: transparent;
    padding: 0 2px;
    cursor: grab;
    font-weight: 700;
    touch-action: none;
    user-select: none;
    -webkit-user-select: none;
  }
  .fx-title {
    flex: 1 1 auto;
    min-inline-size: 0;
    font-family: var(--font-display);
    font-size: 12px;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.05em;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .fx-card-btns {
    display: flex;
    gap: 2px;
  }
  .card-act {
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    inline-size: 18px;
    block-size: 18px;
    padding: 0;
    font-size: 9px;
    font-weight: 700;
    cursor: pointer;

    &:disabled {
      opacity: 0.3;
      cursor: not-allowed;
    }

    &:hover:not(:disabled) {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }

    &.danger:hover:not(:disabled) {
      background: var(--accent-orange);
    }
  }
  .fx-params {
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .empty-msg {
    font-size: 10px;
    color: var(--ink-muted);
    padding: 8px;
    border: 1px dashed var(--ink);
    text-align: center;
  }
</style>
