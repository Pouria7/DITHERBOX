import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'stripes-checker-fx',
  name: 'Stripes / Checker / Grid',
  category: 'pattern',
  description: 'Overlays crisp geometric stripes, checkerboard, dot grid, or technical grid onto the layer.',
  params: [
    {
      key: 'pattern',
      label: 'Pattern Type',
      type: 'select',
      default: 0,
      options: [
        { label: 'Stripes', value: 0 },
        { label: 'Checkerboard', value: 1 },
        { label: 'Technical Grid', value: 2 },
        { label: 'Dot Matrix', value: 3 },
      ],
    },
    { key: 'scale', label: 'Frequency', type: 'slider', default: 24, min: 2, max: 120, step: 1, animatable: true },
    { key: 'angle', label: 'Angle', type: 'angle', default: 0, animatable: true },
    { key: 'duty', label: 'Width / Radius', type: 'slider', default: 0.25, min: 0.04, max: 0.9, step: 0.01 },
    { key: 'color', label: 'Pattern Ink', type: 'color', default: '#111111' },
    { key: 'mixAmount', label: 'Opacity', type: 'slider', default: 0.65, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = rot2(radians(u_angle)) * aspectUv(vUv, uResolution) * u_scale;
  float pat = 0.0;
  if (u_pattern == 0) {
    float f = fract(p.x);
    pat = step(f, u_duty);
  } else if (u_pattern == 1) {
    vec2 fl = floor(p);
    pat = mod(fl.x + fl.y, 2.0);
  } else if (u_pattern == 2) {
    vec2 cell = abs(fract(p) - 0.5);
    float d = min(cell.x, cell.y);
    float aa = max(fwidth(p.x), 0.03);
    pat = 1.0 - smoothstep(u_duty * 0.5 - aa, u_duty * 0.5 + aa, d);
  } else {
    float d = length(fract(p) - 0.5);
    float aa = max(fwidth(d), 0.04);
    pat = 1.0 - smoothstep(u_duty - aa, u_duty + aa, d);
  }
  fragColor = vec4(mix(src.rgb, u_color, pat * u_mixAmount), src.a);
}
`,
};

export default effect;
