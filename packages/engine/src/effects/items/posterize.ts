import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'posterize',
  name: 'Posterize',
  category: 'color',
  description: 'Stepped tonal banding across discrete color levels.',
  params: [
    { key: 'levels', label: 'Steps', type: 'slider', default: 4, min: 2, max: 24, step: 1, animatable: true },
    { key: 'gamma', label: 'Curve', type: 'slider', default: 1.0, min: 0.4, max: 2.2, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float lv = max(u_levels - 1.0, 1.0);
  vec3 c = pow(clamp01(src.rgb), vec3(u_gamma));
  c = floor(c * lv + 0.5) / lv;
  c = pow(clamp01(c), vec3(1.0 / max(u_gamma, 0.1)));
  fragColor = vec4(c, src.a);
}
`,
};

export default effect;
