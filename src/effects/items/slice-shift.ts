import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'slice-shift',
  name: 'Slice Shift',
  category: 'distortion',
  usesTime: true,
  description: 'Cuts the frame into irregular strips and offsets each slice transversely.',
  params: [
    { key: 'slices', label: 'Slice Count', type: 'slider', default: 20, min: 2, max: 120, step: 1, animatable: true },
    { key: 'amount', label: 'Shift Amount', type: 'slider', default: 0.06, min: 0.0, max: 0.4, step: 0.005, animatable: true },
    { key: 'seed', label: 'Seed', type: 'slider', default: 7, min: 0, max: 100, step: 1 },
    { key: 'angle', label: 'Slice Angle', type: 'angle', default: 0 },
    { key: 'speed', label: 'Animate Speed', type: 'slider', default: 0, min: 0, max: 5, step: 0.1 },
  ],
  fragmentShader: `
void main() {
  vec2 p = rot2(radians(u_angle)) * (vUv - 0.5);
  float band = floor((p.y + 0.5) * u_slices);
  float tStep = floor(uTime * u_speed * 6.0);
  float rnd = hash12(vec2(band, u_seed + tStep * 0.37)) * 2.0 - 1.0;
  float gate = step(0.35, hash12(vec2(band + 19.3, u_seed * 2.1 + tStep)));
  p.x += rnd * gate * u_amount;
  vec2 uvOut = rot2(-radians(u_angle)) * p + 0.5;
  fragColor = sampleClamp(uTex, uvOut);
}
`,
};

export default effect;
