import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'rgb-split',
  name: 'RGB Split / Chromatic',
  category: 'glitch',
  description: 'Separates Red, Green, and Blue channels directionally or radially for optical chromatic aberration.',
  params: [
    { key: 'distance', label: 'Offset', type: 'slider', default: 10, min: 0, max: 80, step: 0.5, unit: 'px', animatable: true },
    { key: 'angle', label: 'Angle', type: 'angle', default: 12, animatable: true },
    { key: 'radial', label: 'Radial Lens Mode', type: 'checkbox', default: false },
  ],
  fragmentShader: `
void main() {
  vec2 offsetPx = vec2(cos(radians(u_angle)), sin(radians(u_angle))) * u_distance;
  if (u_radial == 1) {
    vec2 dir = vUv - 0.5;
    offsetPx = dir * u_distance * 2.4;
  }
  vec2 uvShift = offsetPx / uResolution;
  vec4 r = sampleClamp(uTex, vUv + uvShift);
  vec4 g = texture(uTex, vUv);
  vec4 b = sampleClamp(uTex, vUv - uvShift);
  float a = max(max(r.a, g.a), b.a);
  fragColor = vec4(r.r, g.g, b.b, a);
}
`,
};

export default effect;
