import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'domain-warp',
  name: 'Liquid Domain Warp',
  category: 'distortion',
  usesTime: true,
  description: 'Iterative FBM curl-like noise displacement for fluid, melted, and marbled ink distortions.',
  params: [
    { key: 'amount', label: 'Warp Strength', type: 'slider', default: 0.08, min: 0.0, max: 0.35, step: 0.005, animatable: true },
    { key: 'scale', label: 'Fluid Scale', type: 'slider', default: 3.2, min: 0.5, max: 16, step: 0.1 },
    { key: 'octaves', label: 'Detail', type: 'slider', default: 4, min: 1, max: 6, step: 1 },
    { key: 'speed', label: 'Flow Speed', type: 'slider', default: 0.2, min: 0, max: 2, step: 0.05 },
    { key: 'seed', label: 'Seed', type: 'slider', default: 1, min: 0, max: 50, step: 0.5 },
  ],
  fragmentShader: `
void main() {
  vec2 p = aspectUv(vUv, uResolution) * u_scale + vec2(u_seed * 4.3, u_seed * 9.1);
  float t = uTime * u_speed * 0.45;
  int oct = int(u_octaves);
  vec2 q = vec2(
    fbm(p + vec2(t, 1.3), oct) - 0.5,
    fbm(p + vec2(5.2, -t + 2.8), oct) - 0.5
  );
  vec2 r = vec2(
    fbm(p + q * 2.5 + vec2(1.7, 9.2), oct) - 0.5,
    fbm(p + q * 2.5 + vec2(8.3, 2.8), oct) - 0.5
  );
  vec2 uvOut = vUv + r * u_amount * 2.2;
  fragColor = texture(uTex, clamp(uvOut, vec2(0.0), vec2(1.0)));
}
`,
};

export default effect;
