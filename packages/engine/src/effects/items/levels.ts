import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'levels',
  name: 'Levels (Black / Gamma / White)',
  category: 'color',
  description: 'Input black/white clipping points, midtone gamma curve, and output tonal range.',
  params: [
    { key: 'inBlack', label: 'In Black', type: 'slider', default: 0.0, min: 0.0, max: 0.85, step: 0.01 },
    { key: 'gamma', label: 'Gamma', type: 'slider', default: 1.0, min: 0.2, max: 3.0, step: 0.02, animatable: true },
    { key: 'inWhite', label: 'In White', type: 'slider', default: 1.0, min: 0.15, max: 1.0, step: 0.01 },
    { key: 'outBlack', label: 'Out Black', type: 'slider', default: 0.0, min: 0.0, max: 0.9, step: 0.01 },
    { key: 'outWhite', label: 'Out White', type: 'slider', default: 1.0, min: 0.1, max: 1.0, step: 0.01 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float span = max(u_inWhite - u_inBlack, 0.01);
  vec3 norm = clamp01((src.rgb - u_inBlack) / span);
  vec3 gam = pow(norm, vec3(1.0 / max(u_gamma, 0.05)));
  vec3 outCol = mix(vec3(u_outBlack), vec3(u_outWhite), gam);
  fragColor = vec4(clamp01(outCol), src.a);
}
`,
};

export default effect;
