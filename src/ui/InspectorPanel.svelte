<script lang="ts">
  import { GENERATOR_LIST, GENERATOR_META } from '../layers/generatorSchema';
  import { getDefaultParams } from '../effects/uniformBinder';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';
  import { BLEND_MODES, type BlendMode, type GeneratorKind, type ImageLayer, type ShapeKind, type ShapeLayer, type TextLayer } from '../types/project';
  import EffectStack from './EffectStack.svelte';
  import ColorControl from './controls/ColorControl.svelte';
  import ParamControl from './controls/ParamControl.svelte';
  import SliderControl from './controls/SliderControl.svelte';

  interface Props {
    collapsed?: boolean;
    onToggleCollapse?: () => void;
  }

  let { collapsed = false, onToggleCollapse }: Props = $props();

  let replaceFileEl: HTMLInputElement | undefined = $state();
  let textInputEl: HTMLTextAreaElement | undefined = $state();

  export function focusTextEditor(): void {
    ui.inspectorTab = 'layer';
    setTimeout(() => textInputEl?.focus(), 20);
  }

  let layer = $derived(project.selectedLayer);

  const FONT_OPTIONS = [
    'Anton',
    'Archivo Narrow',
    'Syne',
    'JetBrains Mono',
    'Libre Baskerville',
    'Impact',
    'Arial Black',
    'Georgia',
    'Courier New',
  ];

  function updateImageFitMode(fitMode: ImageLayer['fitMode']): void {
    if (!layer || layer.kind !== 'image') return;
    project.commit(() => {
      layer.fitMode = fitMode;
    });
  }

  function updateTextField<K extends keyof TextLayer>(key: K, value: TextLayer[K], coalesce = false): void {
    if (!layer || layer.kind !== 'text') return;
    const apply = () => {
      layer[key] = value;
    };
    if (coalesce) {
      project.mutateCoalesced(`txt:${layer.id}:${String(key)}`, apply);
    } else {
      project.commit(apply);
    }
  }

  function updateShapeField<K extends keyof ShapeLayer>(key: K, value: ShapeLayer[K], coalesce = false): void {
    if (!layer || layer.kind !== 'shape') return;
    const apply = () => {
      layer[key] = value;
    };
    if (coalesce) {
      project.mutateCoalesced(`shp:${layer.id}:${String(key)}`, apply);
    } else {
      project.commit(apply);
    }
  }

  function changeGeneratorKind(kind: GeneratorKind): void {
    if (!layer || layer.kind !== 'generator') return;
    const meta = GENERATOR_META[kind];
    project.commit(() => {
      layer.generatorKind = kind;
      layer.generatorParams = getDefaultParams(meta.params);
    });
  }

  function replaceImageFile(e: Event): void {
    if (!layer || layer.kind !== 'image') return;
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        project.commit(() => {
          if (layer && layer.kind === 'image') {
            layer.dataUrl = dataUrl;
            layer.fileName = file.name;
            layer.naturalWidth = img.naturalWidth || 1024;
            layer.naturalHeight = img.naturalHeight || 1024;
          }
        });
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  }

  function toggleMask(): void {
    if (!layer) return;
    project.commit(() => {
      if (!layer.mask) {
        layer.mask = {
          enabled: true,
          sourceType: 'generator',
          generatorKind: 'radial-gradient',
          generatorParams: getDefaultParams(GENERATOR_META['radial-gradient'].params),
          invert: false,
          feather: 0,
        };
      } else {
        layer.mask.enabled = !layer.mask.enabled;
      }
    });
  }
</script>

{#if collapsed}
  <aside class="rail-collapsed right" aria-label="Inspector Collapsed">
    <button
      type="button"
      class="studio-btn rail-expand-btn"
      onclick={onToggleCollapse}
      aria-label="Expand Inspector"
      title="Expand Inspector"
    >
      &laquo;
    </button>
    <span class="vertical-rail-label">INSPECTOR</span>
  </aside>
{:else}
  <aside class="inspector-panel" aria-label="Inspector">
    <div class="inspector-tabs" role="tablist" aria-label="Inspector Mode">
      <button
        type="button"
        role="tab"
        class="tab-btn"
        aria-selected={ui.inspectorTab === 'layer'}
        onclick={() => (ui.inspectorTab = 'layer')}
      >
        LAYER
      </button>
      <button
        type="button"
        role="tab"
        class="tab-btn"
        aria-selected={ui.inspectorTab === 'global'}
        onclick={() => (ui.inspectorTab = 'global')}
      >
        GLOBAL FX ({project.data.globalEffects.filter((e) => e.enabled).length})
      </button>
      {#if onToggleCollapse}
        <button
          type="button"
          class="studio-btn collapse-btn"
          onclick={onToggleCollapse}
          aria-label="Collapse Inspector"
          title="Collapse Inspector"
        >
          &raquo;
        </button>
      {/if}
    </div>

    <div class="inspector-body panel-scroll">
      {#if ui.inspectorTab === 'global'}
        <div class="insp-section">
          <div class="section-label">CANVAS COMPOSITE</div>
          <ColorControl
            id="doc-bg-color"
            label="Canvas Base"
            value={project.data.backgroundColor}
            onchange={(col) =>
              project.mutateCoalesced('doc:bg', () => {
                project.data.backgroundColor = col;
              })}
          />
          <label class="inline-check">
            <input
              type="checkbox"
              class="brutal-checkbox"
              checked={project.data.transparentBackground}
              onchange={(e) =>
                project.commit(() => {
                  project.data.transparentBackground = (e.currentTarget as HTMLInputElement).checked;
                })}
            />
            <span>Transparent Background</span>
          </label>
        </div>

        <EffectStack target="global" effects={project.data.globalEffects} />
      {:else if !layer}
        <p class="no-selection">Select a layer from the left rail to edit its source, transform, blend mode, and GPU effects.</p>
      {:else}
        <div class="insp-section">
          <div class="section-row">
            <span class="section-label">{layer.kind.toUpperCase()} COMPOSITING</span>
            <span class="layer-tag">{layer.name}</span>
          </div>

          <SliderControl
            id="lyr-opacity"
            label="Opacity"
            value={Math.round(layer.opacity * 100)}
            min={0}
            max={100}
            step={1}
            unit="%"
            onchange={(v) => project.setLayerOpacity(layer.id, v / 100)}
          />

          <div class="field-row">
            <label for="lyr-blend" class="field-label">Blend Mode</label>
            <select
              id="lyr-blend"
              class="studio-select"
              value={layer.blendMode}
              onchange={(e) =>
                project.setLayerBlendMode(
                  layer.id,
                  (e.currentTarget as HTMLSelectElement).value as BlendMode
                )}
            >
              {#each BLEND_MODES as m (m.value)}
                <option value={m.value}>{m.label}</option>
              {/each}
            </select>
          </div>
        </div>

        {#if layer.kind !== 'adjustment'}
          <div class="insp-section">
            <div class="section-row">
              <span class="section-label">TRANSFORM</span>
              <button
                type="button"
                class="mini-reset"
                onclick={() =>
                  project.updateLayerTransform(
                    layer.id,
                    { x: 0, y: 0, scaleX: 1, scaleY: 1, rotation: 0 },
                    false
                  )}
              >
                RESET
              </button>
            </div>
            <div class="transform-grid">
              <label class="t-cell">
                <span>X</span>
                <input
                  type="number"
                  class="studio-input t-num"
                  value={Math.round(layer.transform.x)}
                  onchange={(e) =>
                    project.updateLayerTransform(layer.id, {
                      x: parseFloat((e.currentTarget as HTMLInputElement).value) || 0,
                    })}
                />
              </label>
              <label class="t-cell">
                <span>Y</span>
                <input
                  type="number"
                  class="studio-input t-num"
                  value={Math.round(layer.transform.y)}
                  onchange={(e) =>
                    project.updateLayerTransform(layer.id, {
                      y: parseFloat((e.currentTarget as HTMLInputElement).value) || 0,
                    })}
                />
              </label>
              <label class="t-cell">
                <span>SX</span>
                <input
                  type="number"
                  class="studio-input t-num"
                  step="0.05"
                  value={layer.transform.scaleX}
                  onchange={(e) =>
                    project.updateLayerTransform(layer.id, {
                      scaleX: parseFloat((e.currentTarget as HTMLInputElement).value) || 1,
                    })}
                />
              </label>
              <label class="t-cell">
                <span>SY</span>
                <input
                  type="number"
                  class="studio-input t-num"
                  step="0.05"
                  value={layer.transform.scaleY}
                  onchange={(e) =>
                    project.updateLayerTransform(layer.id, {
                      scaleY: parseFloat((e.currentTarget as HTMLInputElement).value) || 1,
                    })}
                />
              </label>
              <label class="t-cell">
                <span>ROT°</span>
                <input
                  type="number"
                  class="studio-input t-num"
                  step="1"
                  value={Math.round(layer.transform.rotation)}
                  onchange={(e) =>
                    project.updateLayerTransform(layer.id, {
                      rotation: parseFloat((e.currentTarget as HTMLInputElement).value) || 0,
                    })}
                />
              </label>
            </div>
          </div>
        {/if}

        <!-- Layer Source Inspector -->
        {#if layer.kind === 'generator'}
          {@const meta = GENERATOR_META[layer.generatorKind]}
          <div class="insp-section">
            <div class="section-label">GENERATOR SOURCE</div>
            <div class="field-row">
              <label for="gen-kind" class="field-label">Pattern</label>
              <select
                id="gen-kind"
                class="studio-select"
                value={layer.generatorKind}
                onchange={(e) =>
                  changeGeneratorKind((e.currentTarget as HTMLSelectElement).value as GeneratorKind)}
              >
                {#each GENERATOR_LIST as g (g.kind)}
                  <option value={g.kind}>{g.name}</option>
                {/each}
              </select>
            </div>

            {#each meta.params as param (param.key)}
              <ParamControl
                prefixId={`gen-${layer.id}`}
                {param}
                allValues={layer.generatorParams}
                onChangeValue={(key, val, col) => {
                  const apply = () => {
                    if (layer && layer.kind === 'generator') {
                      layer.generatorParams[key] = val;
                    }
                  };
                  if (col) project.mutateCoalesced(`gen:${layer.id}:${key}`, apply);
                  else project.commit(apply);
                }}
              />
            {/each}
          </div>
        {:else if layer.kind === 'text'}
          <div class="insp-section">
            <div class="section-label">TYPOGRAPHY</div>
            <textarea
              id="inspector-text-input"
              bind:this={textInputEl}
              class="studio-textarea text-box"
              rows="3"
              value={layer.text}
              oninput={(e) =>
                updateTextField('text', (e.currentTarget as HTMLTextAreaElement).value, true)}
              aria-label="Layer text content"
            ></textarea>

            <div class="field-row">
              <label for="txt-font" class="field-label">Font</label>
              <select
                id="txt-font"
                class="studio-select"
                value={layer.fontFamily}
                onchange={(e) =>
                  updateTextField('fontFamily', (e.currentTarget as HTMLSelectElement).value)}
              >
                {#each FONT_OPTIONS as f (f)}
                  <option value={f}>{f}</option>
                {/each}
              </select>
            </div>

            <SliderControl
              id="txt-size"
              label="Font Size"
              value={layer.fontSize}
              min={12}
              max={640}
              step={2}
              unit="px"
              onchange={(v) => updateTextField('fontSize', v, true)}
            />

            <SliderControl
              id="txt-weight"
              label="Weight"
              value={layer.fontWeight}
              min={100}
              max={900}
              step={100}
              onchange={(v) => updateTextField('fontWeight', v, true)}
            />

            <SliderControl
              id="txt-tracking"
              label="Tracking"
              value={layer.letterSpacing}
              min={-20}
              max={60}
              step={0.5}
              unit="px"
              onchange={(v) => updateTextField('letterSpacing', v, true)}
            />

            <SliderControl
              id="txt-lh"
              label="Line Height"
              value={layer.lineHeight}
              min={0.6}
              max={2.4}
              step={0.02}
              onchange={(v) => updateTextField('lineHeight', v, true)}
            />

            <div class="field-row">
              <span class="field-label">Align</span>
              <div class="align-group">
                {#each (['left', 'center', 'right'] as const) as al (al)}
                  <button
                    type="button"
                    class="studio-btn align-btn"
                    aria-pressed={layer.align === al}
                    onclick={() => updateTextField('align', al)}
                  >
                    {al[0]!.toUpperCase()}
                  </button>
                {/each}
                <button
                  type="button"
                  class="studio-btn align-btn"
                  aria-pressed={layer.uppercase}
                  onclick={() => updateTextField('uppercase', !layer.uppercase)}
                >
                  AA
                </button>
              </div>
            </div>

            <ColorControl
              id="txt-color"
              label="Text Fill"
              value={layer.color}
              onchange={(c) => updateTextField('color', c, true)}
            />

            <SliderControl
              id="txt-stroke-w"
              label="Outline Width"
              value={layer.strokeWidth}
              min={0}
              max={40}
              step={1}
              unit="px"
              onchange={(v) => updateTextField('strokeWidth', v, true)}
            />

            {#if layer.strokeWidth > 0}
              <ColorControl
                id="txt-stroke-c"
                label="Outline Color"
                value={layer.strokeColor}
                onchange={(c) => updateTextField('strokeColor', c, true)}
              />
            {/if}
          </div>
        {:else if layer.kind === 'shape'}
          <div class="insp-section">
            <div class="section-label">VECTOR SHAPE</div>
            <div class="field-row">
              <label for="shp-kind" class="field-label">Shape</label>
              <select
                id="shp-kind"
                class="studio-select"
                value={layer.shapeKind}
                onchange={(e) =>
                  updateShapeField('shapeKind', (e.currentTarget as HTMLSelectElement).value as ShapeKind)}
              >
                <option value="rect">Rectangle</option>
                <option value="ellipse">Ellipse / Circle</option>
                <option value="line">Line</option>
                <option value="polygon">Polygon</option>
                <option value="star">Starburst</option>
              </select>
            </div>

            <SliderControl
              id="shp-w"
              label="Width"
              value={layer.width}
              min={16}
              max={2048}
              step={2}
              unit="px"
              onchange={(v) => updateShapeField('width', v, true)}
            />
            <SliderControl
              id="shp-h"
              label="Height"
              value={layer.height}
              min={16}
              max={2048}
              step={2}
              unit="px"
              onchange={(v) => updateShapeField('height', v, true)}
            />

            {#if layer.shapeKind === 'rect'}
              <SliderControl
                id="shp-rad"
                label="Corner Radius"
                value={layer.cornerRadius}
                min={0}
                max={400}
                step={2}
                unit="px"
                onchange={(v) => updateShapeField('cornerRadius', v, true)}
              />
            {/if}

            {#if layer.shapeKind === 'polygon' || layer.shapeKind === 'star'}
              <SliderControl
                id="shp-sides"
                label="Sides / Points"
                value={layer.sides}
                min={3}
                max={24}
                step={1}
                onchange={(v) => updateShapeField('sides', v, true)}
              />
            {/if}

            {#if layer.shapeKind === 'star'}
              <SliderControl
                id="shp-inner"
                label="Inner Ratio"
                value={layer.innerRadius}
                min={0.1}
                max={0.95}
                step={0.01}
                onchange={(v) => updateShapeField('innerRadius', v, true)}
              />
            {/if}

            <ColorControl
              id="shp-fill"
              label="Fill"
              value={layer.fillColor}
              onchange={(c) => updateShapeField('fillColor', c, true)}
            />
            <SliderControl
              id="shp-sw"
              label="Stroke Width"
              value={layer.strokeWidth}
              min={0}
              max={80}
              step={1}
              unit="px"
              onchange={(v) => updateShapeField('strokeWidth', v, true)}
            />
            {#if layer.strokeWidth > 0}
              <ColorControl
                id="shp-sc"
                label="Stroke Color"
                value={layer.strokeColor}
                onchange={(c) => updateShapeField('strokeColor', c, true)}
              />
            {/if}
          </div>
        {:else if layer.kind === 'image'}
          <div class="insp-section">
            <div class="section-label">IMAGE / SVG SOURCE</div>
            <div class="img-meta">{layer.fileName} ({layer.naturalWidth}×{layer.naturalHeight})</div>
            <div class="field-row">
              <label for="img-fit" class="field-label">Fit Mode</label>
              <select
                id="img-fit"
                class="studio-select"
                value={layer.fitMode}
                onchange={(e) =>
                  updateImageFitMode(
                    (e.currentTarget as HTMLSelectElement).value as ImageLayer['fitMode']
                  )}
              >
                <option value="contain">Contain</option>
                <option value="cover">Cover</option>
                <option value="stretch">Stretch</option>
                <option value="original">Original Size</option>
              </select>
            </div>
            <button type="button" class="studio-btn" onclick={() => replaceFileEl?.click()}>
              REPLACE IMAGE / SVG
            </button>
            <input
              bind:this={replaceFileEl}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/svg+xml,.svg"
              class="visually-hidden"
              onchange={replaceImageFile}
            />
          </div>
        {/if}

        <!-- Optional Luminance Mask -->
        <div class="insp-section">
          <div class="section-row">
            <span class="section-label">LUMINANCE MASK</span>
            <button
              type="button"
              class="mini-reset"
              aria-pressed={Boolean(layer.mask?.enabled)}
              onclick={toggleMask}
            >
              {layer.mask?.enabled ? 'ON' : 'OFF'}
            </button>
          </div>
          {#if layer.mask?.enabled}
            <div class="mask-box">
              <div class="field-row">
                <label for="mask-src-type" class="field-label">Source</label>
                <select
                  id="mask-src-type"
                  class="studio-select"
                  value={layer.mask.sourceType}
                  onchange={(e) =>
                    project.commit(() => {
                      if (!layer?.mask) return;
                      layer.mask.sourceType = (e.currentTarget as HTMLSelectElement).value as 'layer' | 'generator';
                    })}
                >
                  <option value="generator">Generator</option>
                  <option value="layer">Other Layer</option>
                </select>
              </div>
              {#if layer.mask.sourceType === 'layer'}
                <select
                  class="studio-select"
                  value={layer.mask.sourceLayerId ?? ''}
                  aria-label="Mask Source Layer"
                  onchange={(e) =>
                    project.commit(() => {
                      if (!layer?.mask) return;
                      layer.mask.sourceLayerId = (e.currentTarget as HTMLSelectElement).value;
                    })}
                >
                  <option value="" disabled>Select layer...</option>
                  {#each project.data.layers.filter((l) => l.id !== layer.id && l.kind !== 'adjustment') as other (other.id)}
                    <option value={other.id}>{other.name}</option>
                  {/each}
                </select>
              {:else}
                <select
                  class="studio-select"
                  value={layer.mask.generatorKind ?? 'radial-gradient'}
                  aria-label="Mask Generator"
                  onchange={(e) => {
                    const gk = (e.currentTarget as HTMLSelectElement).value as GeneratorKind;
                    project.commit(() => {
                      if (!layer?.mask) return;
                      layer.mask.generatorKind = gk;
                      layer.mask.generatorParams = getDefaultParams(GENERATOR_META[gk].params);
                    });
                  }}
                >
                  {#each GENERATOR_LIST as g (g.kind)}
                    <option value={g.kind}>{g.name}</option>
                  {/each}
                </select>
              {/if}
              <label class="inline-check">
                <input
                  type="checkbox"
                  class="brutal-checkbox"
                  checked={layer.mask.invert}
                  onchange={(e) =>
                    project.commit(() => {
                      if (layer?.mask) layer.mask.invert = (e.currentTarget as HTMLInputElement).checked;
                    })}
                />
                <span>Invert Mask</span>
              </label>
              <SliderControl
                id="mask-feather"
                label="Feather"
                value={layer.mask.feather}
                min={0}
                max={24}
                step={0.5}
                unit="px"
                onchange={(v) =>
                  project.mutateCoalesced(`mask:${layer.id}`, () => {
                    if (layer?.mask) layer.mask.feather = v;
                  })}
              />
            </div>
          {/if}
        </div>

        <EffectStack target="layer" layerId={layer.id} effects={layer.effects} />
      {/if}
    </div>
  </aside>
{/if}

<style>
  .inspector-panel {
    inline-size: 316px;
    flex-shrink: 0;
    display: flex;
    flex-direction: column;
    background: var(--bg-paper);
    border-inline-start: var(--border);
    min-block-size: 0;
  }

  .rail-collapsed.right {
    inline-size: 36px;
    flex-shrink: 0;
    background: var(--bg-paper);
    border-inline-start: var(--border);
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
    font-family: var(--font-display);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.14em;
    color: var(--ink-muted);
  }

  .inspector-tabs {
    display: flex;
    align-items: stretch;
    border-block-end: var(--border);
    background: var(--bg-recessed);
  }

  .tab-btn {
    flex: 1 1 0;
    border: 0;
    border-inline-end: var(--border);
    background: transparent;
    padding: 8px 6px;
    font-family: var(--font-display);
    font-size: 13px;
    font-weight: 700;
    letter-spacing: 0.08em;
    cursor: pointer;

    &[aria-selected="true"] {
      background: var(--bg-paper);
      box-shadow: inset 0 -3px 0 var(--accent-pink);
    }
  }

  .collapse-btn {
    border: 0;
    border-radius: 0;
    box-shadow: none;
    padding: 2px 8px;
  }

  .inspector-body {
    flex: 1 1 auto;
    min-block-size: 0;
    padding: 10px;
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .insp-section {
    border: var(--border);
    background: var(--bg-elevated);
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 7px;
  }

  .section-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .layer-tag {
    font-size: 10px;
    font-weight: 700;
    color: var(--ink-muted);
    max-inline-size: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .field-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .field-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
  }

  .transform-grid {
    display: grid;
    grid-template-columns: repeat(5, minmax(0, 1fr));
    gap: 4px;
  }

  .t-cell {
    display: flex;
    flex-direction: column;
    gap: 2px;
    font-size: 9px;
    font-weight: 700;
    color: var(--ink-muted);
  }

  .t-num {
    inline-size: 100%;
    padding: 2px 3px;
    min-block-size: 22px;
    text-align: end;
    font-size: 10px;
  }

  .mini-reset {
    border: 1px solid var(--ink);
    background: var(--bg-paper);
    font-size: 9px;
    font-weight: 700;
    padding: 1px 5px;
    cursor: pointer;

    &[aria-pressed="true"] {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }

  .text-box {
    inline-size: 100%;
    resize: vertical;
  }

  .align-group {
    display: flex;
    gap: 4px;
  }

  .align-btn {
    min-inline-size: 26px;
    min-block-size: 24px;
    padding: 2px 6px;
  }

  .inline-check {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 10px;
    font-weight: 600;
    cursor: pointer;
  }

  .mask-box {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding-top: 4px;
    border-block-start: 1px dashed var(--ink);
  }

  .img-meta {
    font-size: 10px;
    color: var(--ink-muted);
  }

  .no-selection {
    padding: 16px;
    border: 1.5px dashed var(--ink);
    font-size: 11px;
    color: var(--ink-muted);
    text-align: center;
  }
</style>
