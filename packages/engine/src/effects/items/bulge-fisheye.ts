import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'bulge-fisheye',
  name: 'Bulge / Pinch / Fisheye',
  category: 'distortion',
  description: 'Spherical optical lens distortion — positive bulges outward (fisheye), negative pinches inward.',
  params: [
    { key: 'center', label: 'Lens Center', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'strength', label: 'Bulge / Pinch', type: 'slider', default: 0.65, min: -1.5, max: 2.0, step: 0.02, animatable: true },
    { key: 'radius', label: 'Lens Radius', type: 'slider', default: 0.5, min: 0.1, max: 1.4, step: 0.01 },
  ],
  fragmentShader: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  vec2 d = p - c;
  float r = length(d);
  if (r < u_radius && r > 1e-5) {
    float nr = r / max(u_radius, 1e-4);
    float warped = pow(nr, max(1.0 + u_strength * (1.0 - nr * 0.25), 0.15)) * u_radius;
    d = (d / r) * warped;
  }
  fragColor = sampleClamp(uTex, unAspectUv(c + d, uResolution));
}
`,
};

export default effect;
