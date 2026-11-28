import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'threshold',
  name: '1-Bit Threshold',
  category: 'dither',
  description: 'Crisp photocopier / zine 1-bit luminance threshold with adjustable edge softness and custom inks.',
  params: [
    { key: 'level', label: 'Threshold', type: 'slider', default: 0.5, min: 0.02, max: 0.98, step: 0.01, animatable: true },
    { key: 'softness', label: 'Edge Softness', type: 'slider', default: 0.01, min: 0.0, max: 0.35, step: 0.005 },
    { key: 'invert', label: 'Invert', type: 'checkbox', default: false },
    { key: 'darkColor', label: 'Dark Ink', type: 'color', default: '#111111' },
    { key: 'lightColor', label: 'Paper / Light', type: 'color', default: '#ECE6D8' },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  if (src.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }
  float lum = luma(src.rgb);
  float s = max(u_softness, 0.001);
  float t = smoothstep(u_level - s, u_level + s, lum);
  if (u_invert == 1) t = 1.0 - t;
  fragColor = vec4(mix(u_darkColor, u_lightColor, t), src.a);
}
`,
};

export default effect;
