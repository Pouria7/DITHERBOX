import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'mirror',
  name: 'Symmetry Mirror',
  category: 'distortion',
  description: 'Reflects image horizontally, vertically, or across all four quadrants.',
  params: [
    {
      key: 'mode',
      label: 'Axis',
      type: 'select',
      default: 0,
      options: [
        { label: 'Left -> Right', value: 0 },
        { label: 'Right -> Left', value: 1 },
        { label: 'Top -> Bottom', value: 2 },
        { label: 'Quad Mirror', value: 3 },
      ],
    },
    { key: 'split', label: 'Axis Offset', type: 'slider', default: 0.5, min: 0.1, max: 0.9, step: 0.01, animatable: true },
  ],
  fragmentShader: `
void main() {
  vec2 uv = vUv;
  if (u_mode == 0) {
    if (uv.x > u_split) uv.x = u_split - (uv.x - u_split);
  } else if (u_mode == 1) {
    if (uv.x < u_split) uv.x = u_split + (u_split - uv.x);
  } else if (u_mode == 2) {
    if (uv.y < u_split) uv.y = u_split + (u_split - uv.y);
  } else {
    uv.x = uv.x > u_split ? u_split - (uv.x - u_split) : uv.x;
    uv.y = uv.y < u_split ? u_split + (u_split - uv.y) : uv.y;
  }
  fragColor = sampleClamp(uTex, uv);
}
`,
};

export default effect;
