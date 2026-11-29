import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'wave-ripple',
  name: 'Wave / Ripple',
  category: 'distortion',
  usesTime: true,
  description: 'Sinusoidal directional wave or radial water-drop ripple displacement.',
  params: [
    {
      key: 'mode',
      label: 'Wave Mode',
      type: 'select',
      default: 0,
      options: [
        { label: 'Directional Wave', value: 0 },
        { label: 'Radial Ripple', value: 1 },
      ],
    },
    { key: 'center', label: 'Ripple Center', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'amplitude', label: 'Amplitude', type: 'slider', default: 0.04, min: 0.0, max: 0.25, step: 0.002, animatable: true },
    { key: 'frequency', label: 'Frequency', type: 'slider', default: 12, min: 1, max: 60, step: 0.5, animatable: true },
    { key: 'angle', label: 'Angle', type: 'angle', default: 0 },
    { key: 'speed', label: 'Speed', type: 'slider', default: 1.0, min: -4, max: 4, step: 0.05 },
  ],
  fragmentShader: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 uvOut = vUv;
  if (u_mode == 0) {
    vec2 dir = vec2(cos(radians(u_angle)), sin(radians(u_angle)));
    vec2 perp = vec2(-dir.y, dir.x);
    float w = sin(dot(p, dir) * u_frequency * TAU + uTime * u_speed * TAU) * u_amplitude;
    uvOut = unAspectUv(p + perp * w, uResolution);
  } else {
    vec2 c = aspectUv(u_center, uResolution);
    vec2 d = p - c;
    float r = length(d);
    vec2 n = r > 1e-4 ? d / r : vec2(0.0);
    float w = sin(r * u_frequency * TAU - uTime * u_speed * TAU) * u_amplitude;
    uvOut = unAspectUv(p + n * w, uResolution);
  }
  fragColor = sampleClamp(uTex, uvOut);
}
`,
};

export default effect;
