import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'halftone',
  name: 'Halftone Screen',
  category: 'dither',
  description: 'Print-shop halftone screen with round dots, squares, lines, or crosses, angle and frequency.',
  params: [
    {
      key: 'shape',
      label: 'Dot Shape',
      type: 'select',
      default: 0,
      options: [
        { label: 'Round Dots', value: 0 },
        { label: 'Squares', value: 1 },
        { label: 'Lines', value: 2 },
        { label: 'Crosses', value: 3 },
      ],
    },
    { key: 'frequency', label: 'Frequency', type: 'slider', default: 55, min: 8, max: 180, step: 1, animatable: true },
    { key: 'angle', label: 'Screen Angle', type: 'angle', default: 24, animatable: true },
    { key: 'contrast', label: 'Contrast', type: 'slider', default: 1.15, min: 0.4, max: 2.5, step: 0.02 },
    {
      key: 'colorMode',
      label: 'Color Mode',
      type: 'select',
      default: 0,
      options: [
        { label: 'Monochrome Ink', value: 0 },
        { label: 'Tinted Original', value: 1 },
      ],
    },
    { key: 'inkColor', label: 'Ink Color', type: 'color', default: '#111111' },
    { key: 'paperColor', label: 'Paper Color', type: 'color', default: '#ECE6D8' },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  if (src.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 p = aspectUv(vUv, uResolution);
  vec2 rp = rot2(radians(u_angle)) * p * u_frequency;
  vec2 cellCenterUv = unAspectUv(rot2(-radians(u_angle)) * ((floor(rp) + 0.5) / u_frequency), uResolution);
  vec4 cellCol = texture(uTex, clamp(cellCenterUv, vec2(0.0), vec2(1.0)));

  float lum = clamp01((luma(cellCol.rgb) - 0.5) * u_contrast + 0.5);
  float inkAmt = 1.0 - lum;

  vec2 f = fract(rp) - 0.5;
  float dist = 0.0;
  if (u_shape == 0) {
    dist = length(f) * 1.414;
  } else if (u_shape == 1) {
    dist = max(abs(f.x), abs(f.y)) * 2.0;
  } else if (u_shape == 2) {
    dist = abs(f.y) * 2.0;
  } else {
    dist = min(abs(f.x), abs(f.y)) * 2.0;
  }

  float r = sqrt(clamp01(inkAmt));
  float aa = max(fwidth(dist), 0.04);
  float dotMask = 1.0 - smoothstep(r - aa, r + aa, dist);

  vec3 inkCol = u_colorMode == 1 ? cellCol.rgb * 0.85 : u_inkColor;
  vec3 outCol = mix(u_paperColor, inkCol, dotMask);
  fragColor = vec4(outCol, src.a);
}
`,
};

export default effect;
