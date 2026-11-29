import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'brightness-contrast',
  name: 'Brightness & Contrast',
  category: 'color',
  description: 'Linear exposure brightness and centered contrast adjustment.',
  params: [
    { key: 'brightness', label: 'Brightness', type: 'slider', default: 0.0, min: -0.6, max: 0.6, step: 0.01, animatable: true },
    { key: 'contrast', label: 'Contrast', type: 'slider', default: 1.0, min: 0.0, max: 3.0, step: 0.02, animatable: true },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec3 col = clamp01((src.rgb + u_brightness - 0.5) * u_contrast + 0.5);
  fragColor = vec4(col, src.a);
}
`,
};

export default effect;
