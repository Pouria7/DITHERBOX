import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'swirl-twirl',
  name: 'Swirl / Vortex',
  category: 'distortion',
  description: 'Twists coordinates smoothly around an interactive center point.',
  params: [
    { key: 'center', label: 'Vortex Center', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'angle', label: 'Twist Angle', type: 'slider', default: 180, min: -720, max: 720, step: 5, unit: '°', animatable: true },
    { key: 'radius', label: 'Radius', type: 'slider', default: 0.45, min: 0.05, max: 1.2, step: 0.01 },
  ],
  fragmentShader: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  vec2 d = p - c;
  float r = length(d);
  if (r < u_radius) {
    float norm = (u_radius - r) / max(u_radius, 1e-4);
    float theta = radians(u_angle) * norm * norm;
    d = rot2(theta) * d;
  }
  fragColor = sampleClamp(uTex, unAspectUv(c + d, uResolution));
}
`,
};

export default effect;
