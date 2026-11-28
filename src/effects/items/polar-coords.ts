import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'polar-coords',
  name: 'Polar Coordinates',
  category: 'distortion',
  description: 'Wraps rectangular strips into circular rings or unwraps rings into linear strips.',
  params: [
    {
      key: 'direction',
      label: 'Transform',
      type: 'select',
      default: 0,
      options: [
        { label: 'Rectangular -> Polar', value: 0 },
        { label: 'Polar -> Rectangular', value: 1 },
      ],
    },
    { key: 'center', label: 'Origin', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'angle', label: 'Phase Angle', type: 'angle', default: 0, animatable: true },
    { key: 'scale', label: 'Radial Scale', type: 'slider', default: 1.0, min: 0.25, max: 3.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  vec2 uvOut = vUv;

  if (u_direction == 0) {
    vec2 d = p - c;
    float r = length(d) * 2.0 * u_scale;
    float a = fract((atan(d.y, d.x) + radians(u_angle)) / TAU + 0.5);
    uvOut = vec2(a, 1.0 - clamp01(r));
  } else {
    float a = vUv.x * TAU - radians(u_angle);
    float r = (1.0 - vUv.y) * 0.5 / max(u_scale, 0.1);
    uvOut = unAspectUv(c + vec2(cos(a), sin(a)) * r, uResolution);
  }
  fragColor = texture(uTex, clamp(uvOut, vec2(0.0), vec2(1.0)));
}
`,
};

export default effect;
