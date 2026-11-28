import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'hsl',
  name: 'Hue / Saturation / Light',
  category: 'color',
  description: 'Shifts hue rotation, saturation boost/desaturate, and lightness.',
  params: [
    { key: 'hue', label: 'Hue Shift', type: 'slider', default: 0, min: -180, max: 180, step: 1, unit: '°', animatable: true },
    { key: 'saturation', label: 'Saturation', type: 'slider', default: 1.0, min: 0.0, max: 2.5, step: 0.02, animatable: true },
    { key: 'lightness', label: 'Lightness', type: 'slider', default: 0.0, min: -0.5, max: 0.5, step: 0.01 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec3 hsl = rgb2hsl(src.rgb);
  hsl.x = fract(hsl.x + u_hue / 360.0);
  hsl.y = clamp01(hsl.y * u_saturation);
  hsl.z = clamp01(hsl.z + u_lightness);
  fragColor = vec4(hsl2rgb(hsl), src.a);
}
`,
};

export default effect;
