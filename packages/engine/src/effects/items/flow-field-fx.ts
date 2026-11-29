import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'flow-field-fx',
  name: 'Flow Field Hatching',
  category: 'pattern',
  usesTime: true,
  description: 'Organic curl-like flow contour lines warped by source brightness.',
  params: [
    { key: 'scale', label: 'Field Scale', type: 'slider', default: 3.5, min: 0.5, max: 14, step: 0.1 },
    { key: 'density', label: 'Line Density', type: 'slider', default: 18, min: 4, max: 60, step: 1 },
    { key: 'thickness', label: 'Line Width', type: 'slider', default: 0.25, min: 0.04, max: 0.7, step: 0.01 },
    { key: 'speed', label: 'Flow Speed', type: 'slider', default: 0, min: 0, max: 2, step: 0.05 },
    { key: 'lineColor', label: 'Line Color', type: 'color', default: '#111111' },
    { key: 'mixAmount', label: 'Mix', type: 'slider', default: 0.75, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = aspectUv(vUv, uResolution) * u_scale;
  float t = uTime * u_speed * 0.4;
  float lum = luma(src.rgb);
  vec2 q = vec2(fbm(p + vec2(t, 0.0), 3), fbm(p + vec2(3.1, 7.2 - t), 3));
  float f = fbm(p + q * 2.2 + lum * 0.7, 3);
  float band = abs(fract(f * u_density) - 0.5);
  float aa = max(fwidth(f * u_density), 0.02);
  float line = 1.0 - smoothstep(u_thickness * 0.5 - aa, u_thickness * 0.5 + aa, band);
  fragColor = vec4(mix(src.rgb, u_lineColor, line * u_mixAmount), src.a);
}
`,
};

export default effect;
