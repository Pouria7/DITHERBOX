import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'solarize',
  name: 'Solarize (Sabattier)',
  category: 'color',
  description: 'Darkroom Sabattier effect folding values above a threshold back down.',
  params: [
    { key: 'threshold', label: 'Fold Point', type: 'slider', default: 0.5, min: 0.05, max: 0.95, step: 0.01, animatable: true },
    { key: 'mixAmount', label: 'Mix', type: 'slider', default: 1.0, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec3 sol = mix(src.rgb, 1.0 - src.rgb, step(vec3(u_threshold), src.rgb));
  // Normalize back to full range
  sol = clamp01(sol / max(max(u_threshold, 1.0 - u_threshold), 0.1));
  fragColor = vec4(mix(src.rgb, sol, u_mixAmount), src.a);
}
`,
};

export default effect;
