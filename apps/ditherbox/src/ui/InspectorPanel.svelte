<script lang="ts">
  import {
    BLEND_MODES,
    GENERATOR_LIST,
    GENERATOR_META,
    createDefaultLayerFillGradient,
    getDefaultParams,
    type BlendMode,
    type GeneratorKind,
    type HtmlLayer,
    type ImageLayer,
    type LayerFillGradient,
    type LayerFillType,
    type ShapeKind,
    type ShapeLayer,
    type TextLayer,
  } from '@anaspect/ditherbox-engine';
  import { project } from '../stores/project.svelte';
  import { ui } from '../stores/ui.svelte';
  import EffectStack from './EffectStack.svelte';
  import ColorControl from './controls/ColorControl.svelte';
  import FillControl from './controls/FillControl.svelte';
  import ParamControl from './controls/ParamControl.svelte';
  import SliderControl from './controls/SliderControl.svelte';

  interface Props {
    collapsed?: boolean;
    onToggleCollapse?: () => void;
  }

  let { collapsed = false, onToggleCollapse }: Props = $props();

  let replaceFileEl: HTMLInputElement | undefined = $state();
  let textInputEl: HTMLTextAreaElement | undefined = $state();
  let copiedBindSnippet = $state(false);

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

  function setTextFillType(nextType: LayerFillType): void {
    if (!layer || layer.kind !== 'text') return;
    project.commit(() => {
      layer.fillType = nextType;
      if (nextType === 'gradient' && !layer.fillGradient) {
        const alt = layer.color.toLowerCase() === '#ff5cc8' ? '#111111' : '#FF5CC8';
        layer.fillGradient = createDefaultLayerFillGradient(layer.color, alt);
      }
    });
  }

  function setShapeFillType(nextType: LayerFillType): void {
    if (!layer || layer.kind !== 'shape') return;
    project.commit(() => {
      layer.fillType = nextType;
      if (nextType === 'gradient' && !layer.fillGradient) {
        const alt = layer.fillColor.toLowerCase() === '#111111' ? '#FF5CC8' : '#111111';
        layer.fillGradient = createDefaultLayerFillGradient(layer.fillColor, alt);
      }
    });
  }

  function updateTextGradient(next: LayerFillGradient, coalesce = true): void {
    updateTextField('fillGradient', next, coalesce);
  }

  function updateShapeGradient(next: LayerFillGradient, coalesce = true): void {
    updateShapeField('fillGradient', next, coalesce);
  }

  function updateHtmlField<K extends keyof HtmlLayer>(key: K, value: HtmlLayer[K], coalesce = false): void {
    if (!layer || layer.kind !== 'html') return;
    const apply = () => {
      layer[key] = value;
    };
    if (coalesce) {
      project.mutateCoalesced(`html:${layer.id}:${String(key)}`, apply);
    } else {
      project.commit(apply);
    }
  }

  async function copyBindSnippet(elementId: string): Promise<void> {
    const code = `engine.bindElement('${elementId}', element);`;
    try {
      await navigator.clipboard.writeText(code);
      copiedBindSnippet = true;
      setTimeout(() => {
        copiedBindSnippet = false;
      }, 1500);
    } catch {
      /* ignore clipboard denial */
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

            <FillControl
              id="txt-fill"
              label="Text Fill"
              fillType={layer.fillType ?? 'solid'}
              solidColor={layer.color}
              fillGradient={layer.fillGradient}
              onChangeFillType={setTextFillType}
              onChangeSolidColor={(c) => updateTextField('color', c, true)}
              onChangeGradient={updateTextGradient}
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

            <FillControl
              id="shp-fill"
              label="Fill"
              fillType={layer.fillType ?? 'solid'}
              solidColor={layer.fillColor}
              fillGradient={layer.fillGradient}
              onChangeFillType={setShapeFillType}
              onChangeSolidColor={(c) => updateShapeField('fillColor', c, true)}
              onChangeGradient={updateShapeGradient}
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
        {:else if layer.kind === 'html'}
          <div class="insp-section">
            <div class="section-row">
              <span class="section-label">HTML ELEMENT SLOT</span>
              <span class="dev-badge-pill">FOR DEVS · BETA</span>
            </div>

            <div class="dev-callout" role="note">
              <div class="dev-callout-title">DEVELOPER INTEGRATION (HTML-IN-CANVAS)</div>
              <p class="dev-callout-body">
                Studio renders a placeholder card for styling effects and placement. Export this project's JSON and bind any real DOM node in your web app — rendered directly via Chromium's experimental HTML-in-Canvas API with automatic fallback.
              </p>
              <div class="dev-snippet-row">
                <code class="dev-snippet">engine.bindElement('{layer.elementId || 'dom-slot-1'}', el);</code>
                <button
                  type="button"
                  class="mini-reset"
                  onclick={() => copyBindSnippet(layer.elementId || 'dom-slot-1')}
                >
                  {copiedBindSnippet ? 'COPIED' : 'COPY'}
                </button>
              </div>
            </div>

            <div class="field-row">
              <label for="html-bind-id" class="field-label">Bind ID</label>
              <input
                id="html-bind-id"
                type="text"
                class="studio-input bind-id-input"
                value={layer.elementId}
                placeholder="dom-slot-1"
                oninput={(e) => {
                  const val = (e.currentTarget as HTMLInputElement).value.trim() || 'dom-slot-1';
                  updateHtmlField('elementId', val, true);
                }}
              />
            </div>

            <SliderControl
              id="html-w"
              label="Slot Width"
              value={layer.width}
              min={64}
              max={2048}
              step={2}
              unit="px"
              onchange={(v) => updateHtmlField('width', v, true)}
            />
            <SliderControl
              id="html-h"
              label="Slot Height"
              value={layer.height}
              min={64}
              max={2048}
              step={2}
              unit="px"
              onchange={(v) => updateHtmlField('height', v, true)}
            />

            <div class="field-row">
              <label for="html-fit" class="field-label">Fit Mode</label>
              <select
                id="html-fit"
                class="studio-select"
                value={layer.fitMode}
                onchange={(e) =>
                  updateHtmlField(
                    'fitMode',
                    (e.currentTarget as HTMLSelectElement).value as HtmlLayer['fitMode']
                  )}
              >
                <option value="contain">Contain</option>
                <option value="cover">Cover</option>
                <option value="stretch">Stretch</option>
                <option value="original">Original Size</option>
              </select>
            </div>
          </div>
        {:else if layer.kind === 'group'}
          {@const bottomChild = layer.children[layer.children.length - 1]}
          <div class="insp-section">
            <div class="section-row">
              <span class="section-label">MASK GROUP</span>
              <button
                type="button"
                class="mini-reset"
                aria-pressed={Boolean(layer.maskGroup)}
                onclick={() => project.toggleGroupMaskMode(layer.id)}
              >
                {layer.maskGroup ? 'ON' : 'OFF'}
              </button>
            </div>
            {#if layer.maskGroup}
              <div class="mask-box">
                <div class="section-row">
                  <span class="img-meta">
                    Mask Source: <strong>{bottomChild ? bottomChild.name : 'None — drop a layer inside'}</strong>
                  </span>
                  {#if bottomChild}
                    <button
                      type="button"
                      class="mini-reset"
                      onclick={() => (project.selectedLayerId = bottomChild.id)}
                    >
                      SELECT MASK
                    </button>
                  {/if}
                </div>
                <div class="field-row">
                  <label for="grp-mask-ch" class="field-label">Mask Channel</label>
                  <select
                    id="grp-mask-ch"
                    class="studio-select"
                    value={layer.maskChannel ?? 'alpha'}
                    onchange={(e) =>
                      project.commit(() => {
                        if (layer?.kind === 'group') {
                          layer.maskChannel = (
                            e.currentTarget as HTMLSelectElement
                          ).value as 'alpha' | 'luminance';
                        }
                      })}
                  >
                    <option value="alpha">Alpha (Shape / Text / PNG)</option>
                    <option value="luminance">Luminance (Grayscale Bitmap)</option>
                  </select>
                </div>
                <label class="inline-check">
                  <input
                    type="checkbox"
                    class="brutal-checkbox"
                    checked={Boolean(layer.maskInvert)}
                    onchange={(e) =>
                      project.commit(() => {
                        if (layer?.kind === 'group') {
                          layer.maskInvert = (e.currentTarget as HTMLInputElement).checked;
                        }
                      })}
                  />
                  <span>Invert Mask</span>
                </label>
                <label class="inline-check">
                  <input
                    type="checkbox"
                    class="brutal-checkbox"
                    checked={Boolean(layer.showMaskLayer)}
                    onchange={(e) =>
                      project.commit(() => {
                        if (layer?.kind === 'group') {
                          layer.showMaskLayer = (e.currentTarget as HTMLInputElement).checked;
                        }
                      })}
                  />
                  <span>Show Mask Base</span>
                </label>
                <SliderControl
                  id="grp-mask-feather"
                  label="Feather"
                  value={layer.maskFeather ?? 0}
                  min={0}
                  max={64}
                  step={0.5}
                  unit="px"
                  onchange={(v) =>
                    project.mutateCoalesced(`grp-mask:${layer.id}`, () => {
                      if (layer?.kind === 'group') layer.maskFeather = v;
                    })}
                />
              </div>
            {:else}
              <p class="img-meta">
                Enable Mask Group to use the bottom child layer as a live movable mask for all layers above it.
              </p>
            {/if}
          </div>
        {/if}

        {@const groupMaskRole = project.getGroupMaskRole(layer.id)}
        {#if groupMaskRole.role === 'mask-source'}
          <div class="insp-section">
            <div class="section-row">
              <span class="section-label">MASK SOURCE</span>
              {#if groupMaskRole.groupId}
                <button
                  type="button"
                  class="mini-reset"
                  onclick={() => (project.selectedLayerId = groupMaskRole.groupId)}
                >
                  GROUP SETTINGS
                </button>
              {/if}
            </div>
            <p class="img-meta">
              This layer masks all layers above it inside "{groupMaskRole.groupName}". Move, scale, or rotate it directly on the canvas.
            </p>
          </div>
        {:else if groupMaskRole.role === 'masked-child'}
          <div class="insp-section">
            <div class="section-row">
              <span class="section-label">GROUP MASK</span>
              <div class="mask-head-actions">
                {#if groupMaskRole.maskLayerId}
                  <button
                    type="button"
                    class="mini-reset"
                    onclick={() => (project.selectedLayerId = groupMaskRole.maskLayerId)}
                  >
                    MASK LAYER
                  </button>
                {/if}
                {#if groupMaskRole.groupId}
                  <button
                    type="button"
                    class="mini-reset"
                    onclick={() => (project.selectedLayerId = groupMaskRole.groupId)}
                  >
                    GROUP SETTINGS
                  </button>
                {/if}
              </div>
            </div>
            <label class="inline-check">
              <input
                type="checkbox"
                class="brutal-checkbox"
                checked={Boolean(layer.invertGroupMask)}
                onchange={() => project.toggleChildInvertGroupMask(layer.id)}
              />
              <span>Invert Mask for this Layer</span>
            </label>
          </div>
        {/if}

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

  .mask-head-actions {
    display: flex;
    align-items: center;
    gap: 4px;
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

  .dev-badge-pill {
    font-size: 9px;
    font-weight: 700;
    padding: 1px 6px;
    border: 1px solid var(--ink);
    background: #6366f1;
    color: #ffffff;
    letter-spacing: 0.04em;
  }

  .dev-callout {
    border: 1.5px solid var(--ink);
    background: var(--bg-paper);
    padding: 8px;
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .dev-callout-title {
    font-size: 10px;
    font-weight: 700;
    letter-spacing: 0.05em;
    color: #4f46e5;
  }

  .dev-callout-body {
    font-size: 10px;
    line-height: 1.45;
    color: var(--ink-muted);
    margin: 0;
  }

  .dev-snippet-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    background: #0f172a;
    color: #e2e8f0;
    padding: 5px 6px;
    border: 1px solid var(--ink);
  }

  .dev-snippet {
    font-family: var(--font-mono);
    font-size: 9.5px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    min-inline-size: 0;
  }

  .bind-id-input {
    inline-size: 145px;
    font-family: var(--font-mono);
    font-size: 11px;
  }

  .no-selection {
    padding: 16px;
    border: 1.5px dashed var(--ink);
    font-size: 11px;
    color: var(--ink-muted);
    text-align: center;
  }
</style>
