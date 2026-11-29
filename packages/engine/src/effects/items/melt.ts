import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'melt',
  name: 'Gravity Melt / Drip',
  category: 'distortion',
  usesTime: true,
  description: 'Pulls bright or dark regions downward in organic viscous drips.',
  params: [
    { key: 'dripLength', label: 'Melt Distance', type: 'slider', default: 0.14, min: 0.0, max: 0.5, step: 0.005, animatable: true },
    { key: 'frequency', label: 'Column Freq', type: 'slider', default: 18, min: 3, max: 64, step: 1 },
    { key: 'seed', label: 'Seed', type: 'slider', default: 2, min: 0, max: 100, step: 1 },
    { key: 'speed', label: 'Drip Speed', type: 'slider', default: 0, min: 0, max: 2, step: 0.05 },
  ],
  fragmentShader: `
void main() {
  float xNoise = fbm(vec2(vUv.x * u_frequency + u_seed * 3.1, uTime * u_speed * 0.5), 3);
  float ridge = pow(xNoise, 1.8);
  vec2 srcUv = vec2(vUv.x, vUv.y + ridge * u_dripLength);
  fragColor = sampleClamp(uTex, srcUv);
}
`,
};

export default effect;
