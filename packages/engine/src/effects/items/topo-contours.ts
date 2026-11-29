import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'topo-contours',
  name: 'Topographic Contours',
  category: 'pattern',
  description: 'Draws crisp elevation isolines along luminance contours — ideal over gradients and terrain noise.',
  params: [
    { key: 'levels', label: 'Elevation Levels', type: 'slider', default: 14, min: 2, max: 50, step: 1, animatable: true },
    { key: 'lineWidth', label: 'Line Width', type: 'slider', default: 1.4, min: 0.4, max: 5.0, step: 0.1, unit: 'px' },
    { key: 'majorEvery', label: 'Bold Index Every', type: 'slider', default: 4, min: 1, max: 10, step: 1 },
    { key: 'lineColor', label: 'Contour Ink', type: 'color', default: '#111111' },
    { key: 'fillBg', label: 'Replace Fill with Paper', type: 'checkbox', default: false },
    {
      key: 'paperColor',
      label: 'Paper Color',
      type: 'color',
      default: '#ECE6D8',
      showIf: (p) => Boolean(p.fillBg),
    },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  if (src.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }
  float lum = luma(src.rgb) * u_levels;
  float df = max(fwidth(lum), 0.002);
  float frac = abs(fract(lum - 0.5) - 0.5) / df;
  float majorBoost = mod(floor(lum + 0.5), max(u_majorEvery, 1.0)) < 0.5 ? 1.55 : 1.0;
  float line = 1.0 - smoothstep(u_lineWidth * majorBoost * 0.5, u_lineWidth * majorBoost * 0.5 + 1.0, frac);
  vec3 base = u_fillBg == 1 ? u_paperColor : src.rgb;
  fragColor = vec4(mix(base, u_lineColor, clamp01(line)), src.a);
}
`,
};

export default effect;
