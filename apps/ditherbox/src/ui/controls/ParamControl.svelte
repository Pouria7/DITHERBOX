<script lang="ts">
  import type {
    GradientStop,
    ParamAnimMode,
    ParamAnimationConfig,
    ParamDef,
    ParamValue,
    PointValue,
    TextureValue,
  } from '@anaspect/ditherbox-engine';
  import AngleControl from './AngleControl.svelte';
  import CheckboxControl from './CheckboxControl.svelte';
  import ColorControl from './ColorControl.svelte';
  import GradientControl from './GradientControl.svelte';
  import NumberControl from './NumberControl.svelte';
  import PaletteControl from './PaletteControl.svelte';
  import PointControl from './PointControl.svelte';
  import SelectControl from './SelectControl.svelte';
  import SliderControl from './SliderControl.svelte';
  import TextureControl from './TextureControl.svelte';

  interface Props {
    prefixId: string;
    param: ParamDef;
    allValues: Record<string, ParamValue>;
    animation?: ParamAnimationConfig;
    onChangeValue: (key: string, next: ParamValue, coalesce?: boolean) => void;
    onChangeAnimation?: (key: string, anim: ParamAnimationConfig) => void;
  }

  let {
    prefixId,
    param,
    allValues,
    animation,
    onChangeValue,
    onChangeAnimation,
  }: Props = $props();

  let animOpen = $state(false);

  let visible = $derived(!param.showIf || param.showIf(allValues));
  let val = $derived(allValues[param.key] ?? param.default);
  let ctrlId = $derived(`${prefixId}-${param.key}`);
  let isAnimatable = $derived(
    (param.type === 'slider' || param.type === 'number' || param.type === 'angle') &&
      Boolean(param.animatable) &&
      Boolean(onChangeAnimation)
  );

  function getAnimBounds(): { min: number; max: number } {
    if (param.type === 'angle') return { min: 0, max: 360 };
    if (param.type === 'slider' || param.type === 'number') {
      return { min: param.min, max: param.max };
    }
    return { min: 0, max: 1 };
  }

  function toggleAnimEnabled(): void {
    if (!onChangeAnimation) return;
    const bounds = getAnimBounds();
    const cur: ParamAnimationConfig = animation ?? {
      enabled: false,
      mode: 'sine',
      speed: 0.5,
      min: bounds.min,
      max: bounds.max,
    };
    const nextEnabled = !cur.enabled;
    animOpen = nextEnabled;
    onChangeAnimation(param.key, { ...cur, enabled: nextEnabled });
  }

  function patchAnim(patch: Partial<ParamAnimationConfig>): void {
    if (!onChangeAnimation) return;
    const bounds = getAnimBounds();
    const cur: ParamAnimationConfig = animation ?? {
      enabled: true,
      mode: 'sine',
      speed: 0.5,
      min: bounds.min,
      max: bounds.max,
    };
    onChangeAnimation(param.key, { ...cur, ...patch });
  }
</script>

{#if visible}
  <div class="param-block">
    <div class="param-main-line">
      <div class="param-widget">
        {#if param.type === 'slider'}
          <SliderControl
            id={ctrlId}
            label={param.label}
            value={typeof val === 'number' ? val : param.default}
            min={param.min}
            max={param.max}
            step={param.step}
            unit={param.unit}
            onchange={(v) => onChangeValue(param.key, v, true)}
          />
        {:else if param.type === 'number'}
          <NumberControl
            id={ctrlId}
            label={param.label}
            value={typeof val === 'number' ? val : param.default}
            min={param.min}
            max={param.max}
            step={param.step}
            unit={param.unit}
            onchange={(v) => onChangeValue(param.key, v, true)}
          />
        {:else if param.type === 'color'}
          <ColorControl
            id={ctrlId}
            label={param.label}
            value={typeof val === 'string' ? val : param.default}
            onchange={(v) => onChangeValue(param.key, v, true)}
          />
        {:else if param.type === 'checkbox'}
          <CheckboxControl
            id={ctrlId}
            label={param.label}
            value={Boolean(val)}
            onchange={(v) => onChangeValue(param.key, v, false)}
          />
        {:else if param.type === 'select'}
          <SelectControl
            id={ctrlId}
            label={param.label}
            value={typeof val === 'number' || typeof val === 'string' ? val : param.default}
            options={param.options}
            onchange={(v) => onChangeValue(param.key, v, false)}
          />
        {:else if param.type === 'point'}
          <PointControl
            id={ctrlId}
            label={param.label}
            value={(typeof val === 'object' && val !== null && 'x' in val ? val : param.default) as PointValue}
            onchange={(v) => onChangeValue(param.key, v, true)}
          />
        {:else if param.type === 'angle'}
          <AngleControl
            id={ctrlId}
            label={param.label}
            value={typeof val === 'number' ? val : param.default}
            onchange={(v) => onChangeValue(param.key, v, true)}
          />
        {:else if param.type === 'gradient'}
          <GradientControl
            id={ctrlId}
            label={param.label}
            value={Array.isArray(val) ? (val as GradientStop[]) : param.default}
            onchange={(v) => onChangeValue(param.key, v, true)}
          />
        {:else if param.type === 'palette'}
          <PaletteControl
            id={ctrlId}
            label={param.label}
            value={Array.isArray(val) ? (val as string[]) : param.default}
            maxColors={param.maxColors}
            onchange={(v) => onChangeValue(param.key, v, false)}
          />
        {:else if param.type === 'texture'}
          <TextureControl
            id={ctrlId}
            label={param.label}
            value={(typeof val === 'object' && val !== null && 'kind' in val ? val : param.default) as TextureValue}
            onchange={(v) => onChangeValue(param.key, v, false)}
          />
        {/if}
      </div>

      {#if isAnimatable}
        <button
          type="button"
          class="anim-toggle-btn"
          aria-pressed={Boolean(animation?.enabled)}
          title="Toggle LFO time animation for {param.label}"
          onclick={toggleAnimEnabled}
        >
          ~
        </button>
      {/if}
    </div>

    {#if isAnimatable && (animation?.enabled || animOpen)}
      {@const bounds = getAnimBounds()}
      {@const anim = animation ?? { enabled: false, mode: 'sine', speed: 0.5, min: bounds.min, max: bounds.max }}
      <div class="lfo-drawer">
        <select
          class="studio-select lfo-sel"
          value={anim.mode}
          aria-label="LFO wave mode"
          onchange={(e) => patchAnim({ mode: (e.currentTarget as HTMLSelectElement).value as ParamAnimMode })}
        >
          <option value="sine">SINE</option>
          <option value="triangle">TRI</option>
          <option value="saw">SAW</option>
          <option value="pulse">PULSE</option>
        </select>
        <label class="lfo-field">
          <span>SPD</span>
          <input
            type="number"
            class="studio-input lfo-num"
            min="0.05"
            max="10"
            step="0.05"
            value={anim.speed}
            onchange={(e) => patchAnim({ speed: parseFloat((e.currentTarget as HTMLInputElement).value) || 0.5 })}
          />
        </label>
        <label class="lfo-field">
          <span>MIN</span>
          <input
            type="number"
            class="studio-input lfo-num"
            step="0.1"
            value={anim.min}
            onchange={(e) => patchAnim({ min: parseFloat((e.currentTarget as HTMLInputElement).value) || 0 })}
          />
        </label>
        <label class="lfo-field">
          <span>MAX</span>
          <input
            type="number"
            class="studio-input lfo-num"
            step="0.1"
            value={anim.max}
            onchange={(e) => patchAnim({ max: parseFloat((e.currentTarget as HTMLInputElement).value) || 1 })}
          />
        </label>
      </div>
    {/if}
  </div>
{/if}

<style>
  .param-block {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .param-main-line {
    display: flex;
    align-items: flex-start;
    gap: 6px;
  }
  .param-widget {
    flex: 1 1 auto;
    min-inline-size: 0;
  }
  .anim-toggle-btn {
    margin-block-start: 1px;
    inline-size: 20px;
    block-size: 20px;
    border: 1.5px solid var(--ink);
    background: var(--bg-paper);
    font-weight: 700;
    cursor: pointer;
    padding: 0;
    flex-shrink: 0;

    &[aria-pressed="true"] {
      background: var(--accent-pink);
      color: var(--accent-ink);
    }
  }
  .lfo-drawer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px;
    padding: 4px 6px;
    border: 1px solid var(--ink);
    background: var(--bg-recessed);
    font-size: 9px;
  }
  .lfo-sel {
    padding: 1px 4px;
    min-block-size: 22px;
    font-size: 9px;
  }
  .lfo-field {
    display: inline-flex;
    align-items: center;
    gap: 2px;
    font-weight: 700;
  }
  .lfo-num {
    inline-size: 46px;
    min-block-size: 20px;
    padding: 1px 3px;
    font-size: 9px;
    text-align: end;
  }
</style>
