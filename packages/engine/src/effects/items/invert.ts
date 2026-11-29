import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'invert',
  name: 'Invert Negative',
  category: 'color',
  description: 'Inverts RGB channels or perceptual lightness with adjustable blend.',
  params: [
    { key: 'amount', label: 'Amount', type: 'slider', default: 1.0, min: 0.0, max: 1.0, step: 0.02, animatable: true },
    { key: 'keepHue', label: 'Luminance Only', type: 'checkbox', default: false },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec3 inv = 1.0 - src.rgb;
  if (u_keepHue == 1) {
    vec3 hsl = rgb2hsl(src.rgb);
    hsl.z = 1.0 - hsl.z;
    inv = hsl2rgb(hsl);
  }
  fragColor = vec4(mix(src.rgb, inv, u_amount), src.a);
}
`,
};

export default effect;
