<script lang="ts">
  import {
    createDefaultLayerFillGradient,
    type LayerFillGradient,
    type LayerFillGradientKind,
    type LayerFillType,
  } from '@anaspect/ditherbox-engine';
  import AngleControl from './AngleControl.svelte';
  import ColorControl from './ColorControl.svelte';
  import GradientControl from './GradientControl.svelte';
  import PointControl from './PointControl.svelte';
  import SliderControl from './SliderControl.svelte';

  interface Props {
    id: string;
    label: string;
    fillType: LayerFillType;
    solidColor: string;
    fillGradient?: LayerFillGradient;
    onChangeFillType: (next: LayerFillType) => void;
    onChangeSolidColor: (next: string) => void;
    onChangeGradient: (next: LayerFillGradient, coalesce?: boolean) => void;
  }

  let {
    id,
    label,
    fillType,
    solidColor,
    fillGradient,
    onChangeFillType,
    onChangeSolidColor,
    onChangeGradient,
  }: Props = $props();

  let fallbackSecondary = $derived(
    solidColor.toLowerCase() === '#ff5cc8' ? '#111111' : '#FF5CC8'
  );

  let activeGradient = $derived<LayerFillGradient>(
    fillGradient ?? createDefaultLayerFillGradient(solidColor, fallbackSecondary)
  );

  function patchGradient(patch: Partial<LayerFillGradient>, coalesce = true): void {
    const base = activeGradient;
    const next: LayerFillGradient = {
      kind: patch.kind ?? base.kind,
      stops: (patch.stops ?? base.stops).map((s) => ({ pos: s.pos, color: s.color })),
      angle: patch.angle ?? base.angle,
      center: patch.center
        ? { x: patch.center.x, y: patch.center.y }
        : base.center
          ? { x: base.center.x, y: base.center.y }
          : { x: 0.5, y: 0.5 },
      radius: patch.radius ?? base.radius ?? 0.65,
    };
    onChangeGradient(next, coalesce);
  }

  function setGradientKind(kind: LayerFillGradientKind): void {
    if (activeGradient.kind === kind) return;
    patchGradient({ kind }, false);
  }
</script>

<div class="fill-ctrl">
  <div class="fill-mode-row">
    <span class="ctrl-label">{label}</span>
    <div class="seg-group" role="group" aria-label="{label} mode">
      <button
        type="button"
        class="studio-btn seg-btn"
        aria-pressed={fillType === 'solid'}
        onclick={() => onChangeFillType('solid')}
      >
        SOLID
      </button>
      <button
        type="button"
        class="studio-btn seg-btn"
        aria-pressed={fillType === 'gradient'}
        onclick={() => onChangeFillType('gradient')}
      >
        GRADIENT
      </button>
    </div>
  </div>

  {#if fillType === 'solid'}
    <ColorControl
      id="{id}-solid"
      label="Color"
      value={solidColor}
      onchange={onChangeSolidColor}
    />
  {:else}
    <div class="grad-box">
      <div class="fill-mode-row">
        <span class="ctrl-label">Style</span>
        <div class="seg-group" role="group" aria-label="Gradient style">
          <button
            type="button"
            class="studio-btn seg-btn"
            aria-pressed={activeGradient.kind === 'linear'}
            onclick={() => setGradientKind('linear')}
          >
            LINEAR
          </button>
          <button
            type="button"
            class="studio-btn seg-btn"
            aria-pressed={activeGradient.kind === 'radial'}
            onclick={() => setGradientKind('radial')}
          >
            RADIAL
          </button>
        </div>
      </div>

      <GradientControl
        id="{id}-stops"
        label="Stops"
        value={activeGradient.stops}
        onchange={(stops) => patchGradient({ stops }, true)}
      />

      {#if activeGradient.kind === 'linear'}
        <AngleControl
          id="{id}-angle"
          label="Angle"
          value={activeGradient.angle}
          onchange={(angle) => patchGradient({ angle }, true)}
        />
      {:else}
        <PointControl
          id="{id}-center"
          label="Center"
          value={activeGradient.center ?? { x: 0.5, y: 0.5 }}
          onchange={(center) => patchGradient({ center }, true)}
        />
        <SliderControl
          id="{id}-radius"
          label="Radius"
          value={activeGradient.radius ?? 0.65}
          min={0.1}
          max={2.0}
          step={0.01}
          onchange={(radius) => patchGradient({ radius }, true)}
        />
      {/if}
    </div>
  {/if}
</div>

<style>
  .fill-ctrl {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .fill-mode-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }
  .ctrl-label {
    font-size: 10px;
    font-weight: 600;
    text-transform: uppercase;
  }
  .seg-group {
    display: flex;
    gap: 4px;
  }
  .seg-btn {
    min-block-size: 22px;
    padding: 2px 7px;
    font-size: 9px;
    font-weight: 700;
    letter-spacing: 0.04em;
  }
  .grad-box {
    display: flex;
    flex-direction: column;
    gap: 7px;
    padding: 6px;
    border: 1px solid var(--ink);
    background: var(--bg-paper);
  }
</style>
