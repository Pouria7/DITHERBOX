import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'moire-fx',
  name: 'Moiré Interference',
  category: 'pattern',
  usesTime: true,
  description: 'Interfering dual wave/grating fields producing razor-sharp optical moiré patterns.',
  params: [
    { key: 'freqA', label: 'Grating A Freq', type: 'slider', default: 36, min: 4, max: 140, step: 1, animatable: true },
    { key: 'freqB', label: 'Grating B Freq', type: 'slider', default: 39, min: 4, max: 140, step: 1, animatable: true },
    { key: 'angleDelta', label: 'Angle Offset', type: 'angle', default: 7, animatable: true },
    { key: 'radialMode', label: 'Radial Interference', type: 'checkbox', default: false },
    { key: 'speed', label: 'Drift Speed', type: 'slider', default: 0, min: -2, max: 2, step: 0.05 },
    { key: 'colorA', label: 'Color A', type: 'color', default: '#111111' },
    { key: 'colorB', label: 'Color B', type: 'color', default: '#FF5CC8' },
    { key: 'mixAmount', label: 'Mix', type: 'slider', default: 0.85, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = aspectUv(vUv, uResolution);
  float m1 = 0.0;
  float m2 = 0.0;
  float lum = luma(src.rgb);
  if (u_radialMode == 1) {
    m1 = sin((length(p - vec2(-0.06, 0.0)) * u_freqA + lum * 0.6 - uTime * u_speed) * TAU);
    m2 = sin((length(p - vec2(0.06, 0.0)) * u_freqB - lum * 0.6 + uTime * u_speed) * TAU);
  } else {
    vec2 p1 = p;
    vec2 p2 = rot2(radians(u_angleDelta)) * p;
    m1 = sin((p1.x * u_freqA + lum * 0.5 + uTime * u_speed) * TAU);
    m2 = sin((p2.x * u_freqB - lum * 0.5 - uTime * u_speed) * TAU);
  }
  float interf = clamp01((m1 * m2) * 0.5 + 0.5);
  vec3 pat = mix(u_colorA, u_colorB, smoothstep(0.35, 0.65, interf));
  fragColor = vec4(mix(src.rgb, pat, u_mixAmount), src.a);
}
`,
};

export default effect;
