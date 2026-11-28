import type { ParamDef } from '../effects/types';
import type { GeneratorKind } from '../types/project';

export interface GeneratorMeta {
  kind: GeneratorKind;
  name: string;
  params: ParamDef[];
  usesTime?: boolean;
}

export const GENERATOR_META: Record<GeneratorKind, GeneratorMeta> = {
  solid: {
    kind: 'solid',
    name: 'Solid Color',
    params: [{ key: 'color', label: 'Color', type: 'color', default: '#FF86EB' }],
  },
  'linear-gradient': {
    kind: 'linear-gradient',
    name: 'Linear Gradient',
    params: [
      {
        key: 'gradient',
        label: 'Stops',
        type: 'gradient',
        default: [
          { pos: 0, color: '#111111' },
          { pos: 1, color: '#FF86EB' },
        ],
      },
      { key: 'angle', label: 'Angle', type: 'angle', default: 135, animatable: true },
      { key: 'repeat', label: 'Repeat', type: 'slider', default: 1, min: 0.25, max: 8, step: 0.05 },
      { key: 'mirror', label: 'Mirror Repeat', type: 'checkbox', default: false },
    ],
  },
  'radial-gradient': {
    kind: 'radial-gradient',
    name: 'Radial Gradient',
    params: [
      {
        key: 'gradient',
        label: 'Stops',
        type: 'gradient',
        default: [
          { pos: 0, color: '#111111' },
          { pos: 0.65, color: '#FF5CC8' },
          { pos: 1, color: '#ECE6D8' },
        ],
      },
      { key: 'center', label: 'Center', type: 'point', default: { x: 0.5, y: 0.5 } },
      { key: 'radius', label: 'Radius', type: 'slider', default: 0.65, min: 0.1, max: 2.0, step: 0.01 },
    ],
  },
  'conic-gradient': {
    kind: 'conic-gradient',
    name: 'Conic Gradient',
    params: [
      {
        key: 'gradient',
        label: 'Stops',
        type: 'gradient',
        default: [
          { pos: 0, color: '#111111' },
          { pos: 0.5, color: '#FF5CC8' },
          { pos: 1, color: '#111111' },
        ],
      },
      { key: 'center', label: 'Center', type: 'point', default: { x: 0.5, y: 0.5 } },
      { key: 'angle', label: 'Start Angle', type: 'angle', default: 0, animatable: true },
      { key: 'repeat', label: 'Repeat', type: 'slider', default: 1, min: 1, max: 12, step: 1 },
    ],
  },
  'spiral-gradient': {
    kind: 'spiral-gradient',
    name: 'Spiral Gradient',
    usesTime: true,
    params: [
      {
        key: 'gradient',
        label: 'Stops',
        type: 'gradient',
        default: [
          { pos: 0, color: '#111111' },
          { pos: 0.5, color: '#FF5CC8' },
          { pos: 1, color: '#ECE6D8' },
        ],
      },
      { key: 'center', label: 'Center', type: 'point', default: { x: 0.5, y: 0.5 } },
      { key: 'arms', label: 'Arms', type: 'slider', default: 3, min: 1, max: 16, step: 1 },
      { key: 'twist', label: 'Twist', type: 'slider', default: 6, min: -20, max: 20, step: 0.1 },
      { key: 'speed', label: 'Spin Speed', type: 'slider', default: 0, min: -3, max: 3, step: 0.05 },
    ],
  },
  noise: {
    kind: 'noise',
    name: 'Procedural Noise',
    usesTime: true,
    params: [
      {
        key: 'noiseType',
        label: 'Algorithm',
        type: 'select',
        default: 0,
        options: [
          { label: 'FBM (Simplex)', value: 0 },
          { label: 'Ridged FBM', value: 1 },
          { label: 'Perlin', value: 2 },
          { label: 'Value', value: 3 },
        ],
      },
      { key: 'scale', label: 'Scale', type: 'slider', default: 4.5, min: 0.5, max: 30, step: 0.1 },
      { key: 'octaves', label: 'Octaves', type: 'slider', default: 4, min: 1, max: 8, step: 1 },
      { key: 'contrast', label: 'Contrast', type: 'slider', default: 1.2, min: 0.2, max: 4, step: 0.05 },
      { key: 'seed', label: 'Seed', type: 'slider', default: 1, min: 0, max: 100, step: 0.1 },
      { key: 'speed', label: 'Drift Speed', type: 'slider', default: 0, min: 0, max: 2, step: 0.05 },
      { key: 'colorA', label: 'Dark Color', type: 'color', default: '#111111' },
      { key: 'colorB', label: 'Light Color', type: 'color', default: '#ECE6D8' },
    ],
  },
  stripes: {
    kind: 'stripes',
    name: 'Stripes',
    params: [
      { key: 'frequency', label: 'Count', type: 'slider', default: 18, min: 2, max: 120, step: 1 },
      { key: 'angle', label: 'Angle', type: 'angle', default: 45, animatable: true },
      { key: 'duty', label: 'Duty Cycle', type: 'slider', default: 0.5, min: 0.05, max: 0.95, step: 0.01 },
      { key: 'softness', label: 'Softness', type: 'slider', default: 0.02, min: 0.0, max: 0.5, step: 0.01 },
      { key: 'colorA', label: 'Color A', type: 'color', default: '#111111' },
      { key: 'colorB', label: 'Color B', type: 'color', default: '#ECE6D8' },
    ],
  },
  checker: {
    kind: 'checker',
    name: 'Checkerboard',
    params: [
      { key: 'scale', label: 'Cells', type: 'slider', default: 12, min: 2, max: 80, step: 1 },
      { key: 'angle', label: 'Angle', type: 'angle', default: 0 },
      { key: 'colorA', label: 'Color A', type: 'color', default: '#111111' },
      { key: 'colorB', label: 'Color B', type: 'color', default: '#ECE6D8' },
    ],
  },
  grid: {
    kind: 'grid',
    name: 'Technical Grid',
    params: [
      { key: 'scale', label: 'Cells', type: 'slider', default: 12, min: 2, max: 80, step: 1 },
      { key: 'thickness', label: 'Line Width', type: 'slider', default: 0.08, min: 0.01, max: 0.45, step: 0.005 },
      { key: 'angle', label: 'Angle', type: 'angle', default: 0 },
      { key: 'lineColor', label: 'Line Color', type: 'color', default: '#111111' },
      { key: 'bgColor', label: 'Background', type: 'color', default: '#ECE6D8' },
    ],
  },
  dots: {
    kind: 'dots',
    name: 'Dot Grid',
    params: [
      { key: 'scale', label: 'Density', type: 'slider', default: 16, min: 2, max: 80, step: 1 },
      { key: 'radius', label: 'Dot Radius', type: 'slider', default: 0.34, min: 0.05, max: 0.65, step: 0.01 },
      { key: 'stagger', label: 'Hex Stagger', type: 'checkbox', default: false },
      { key: 'angle', label: 'Angle', type: 'angle', default: 0 },
      { key: 'dotColor', label: 'Dot Color', type: 'color', default: '#111111' },
      { key: 'bgColor', label: 'Background', type: 'color', default: '#ECE6D8' },
    ],
  },
  rings: {
    kind: 'rings',
    name: 'Concentric Rings',
    usesTime: true,
    params: [
      { key: 'center', label: 'Center', type: 'point', default: { x: 0.5, y: 0.42 } },
      { key: 'count', label: 'Ring Count', type: 'slider', default: 7, min: 1, max: 48, step: 0.5 },
      { key: 'softness', label: 'Softness', type: 'slider', default: 0.72, min: 0.02, max: 1.0, step: 0.01 },
      { key: 'falloff', label: 'Edge Fade', type: 'slider', default: 0.85, min: 0.0, max: 2.5, step: 0.02 },
      { key: 'speed', label: 'Pulse Speed', type: 'slider', default: 0, min: -3, max: 3, step: 0.05 },
      { key: 'colorA', label: 'Ring Ink', type: 'color', default: '#280726' },
      { key: 'colorB', label: 'Field Color', type: 'color', default: '#FF86EB' },
    ],
  },
  waves: {
    kind: 'waves',
    name: 'Wave Lines',
    usesTime: true,
    params: [
      { key: 'lines', label: 'Line Count', type: 'slider', default: 22, min: 3, max: 90, step: 1 },
      { key: 'amplitude', label: 'Amplitude', type: 'slider', default: 0.06, min: 0.0, max: 0.3, step: 0.005 },
      { key: 'frequency', label: 'Wave Freq', type: 'slider', default: 4, min: 0.5, max: 20, step: 0.25 },
      { key: 'thickness', label: 'Thickness', type: 'slider', default: 0.25, min: 0.02, max: 0.8, step: 0.01 },
      { key: 'angle', label: 'Angle', type: 'angle', default: 0 },
      { key: 'speed', label: 'Flow Speed', type: 'slider', default: 0, min: -3, max: 3, step: 0.05 },
      { key: 'lineColor', label: 'Line Color', type: 'color', default: '#111111' },
      { key: 'bgColor', label: 'Background', type: 'color', default: '#ECE6D8' },
    ],
  },
  truchet: {
    kind: 'truchet',
    name: 'Truchet Tiles',
    params: [
      { key: 'scale', label: 'Tiles', type: 'slider', default: 10, min: 2, max: 50, step: 1 },
      { key: 'thickness', label: 'Stroke', type: 'slider', default: 0.16, min: 0.03, max: 0.45, step: 0.01 },
      { key: 'seed', label: 'Seed', type: 'slider', default: 4, min: 0, max: 100, step: 1 },
      { key: 'lineColor', label: 'Stroke Color', type: 'color', default: '#111111' },
      { key: 'bgColor', label: 'Background', type: 'color', default: '#ECE6D8' },
    ],
  },
  voronoi: {
    kind: 'voronoi',
    name: 'Voronoi / Cellular',
    usesTime: true,
    params: [
      { key: 'scale', label: 'Cells', type: 'slider', default: 8, min: 2, max: 40, step: 0.5 },
      { key: 'jitter', label: 'Jitter', type: 'slider', default: 0.9, min: 0, max: 1, step: 0.02 },
      {
        key: 'mode',
        label: 'Output',
        type: 'select',
        default: 0,
        options: [
          { label: 'Distance Field', value: 0 },
          { label: 'Cell Borders', value: 1 },
          { label: 'Flat Cells', value: 2 },
        ],
      },
      { key: 'speed', label: 'Morph Speed', type: 'slider', default: 0, min: 0, max: 2, step: 0.05 },
      { key: 'colorA', label: 'Color A', type: 'color', default: '#111111' },
      { key: 'colorB', label: 'Color B', type: 'color', default: '#FF5CC8' },
    ],
  },
  plasma: {
    kind: 'plasma',
    name: 'Synth Plasma',
    usesTime: true,
    params: [
      { key: 'scale', label: 'Scale', type: 'slider', default: 3.5, min: 0.5, max: 15, step: 0.1 },
      { key: 'complexity', label: 'Harmonics', type: 'slider', default: 3, min: 1, max: 6, step: 0.2 },
      { key: 'speed', label: 'Speed', type: 'slider', default: 0.4, min: 0, max: 3, step: 0.05 },
      {
        key: 'gradient',
        label: 'Color Ramp',
        type: 'gradient',
        default: [
          { pos: 0, color: '#111111' },
          { pos: 0.5, color: '#FF5CC8' },
          { pos: 0.85, color: '#FF6A1A' },
          { pos: 1, color: '#ECE6D8' },
        ],
      },
    ],
  },
  'flow-field': {
    kind: 'flow-field',
    name: 'Flow Field Contours',
    usesTime: true,
    params: [
      { key: 'scale', label: 'Warp Scale', type: 'slider', default: 3.2, min: 0.5, max: 12, step: 0.1 },
      { key: 'density', label: 'Lines', type: 'slider', default: 16, min: 4, max: 60, step: 1 },
      { key: 'thickness', label: 'Line Weight', type: 'slider', default: 0.24, min: 0.04, max: 0.7, step: 0.01 },
      { key: 'seed', label: 'Seed', type: 'slider', default: 7, min: 0, max: 100, step: 0.5 },
      { key: 'speed', label: 'Flow Speed', type: 'slider', default: 0, min: 0, max: 2, step: 0.05 },
      { key: 'lineColor', label: 'Line Color', type: 'color', default: '#111111' },
      { key: 'bgColor', label: 'Background', type: 'color', default: '#ECE6D8' },
    ],
  },
};

export const GENERATOR_LIST: GeneratorMeta[] = Object.values(GENERATOR_META);
