import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'scanlines',
  name: 'Scanlines',
  category: 'glitch',
  usesTime: true,
  description: 'Crisp horizontal or vertical cathode-ray scanlines with optional rolling sync bar.',
  params: [
    { key: 'density', label: 'Line Pitch', type: 'slider', default: 4, min: 2, max: 32, step: 1, unit: 'px', animatable: true },
    { key: 'strength', label: 'Darkness', type: 'slider', default: 0.45, min: 0.0, max: 1.0, step: 0.02 },
    { key: 'duty', label: 'Gap Duty', type: 'slider', default: 0.5, min: 0.1, max: 0.9, step: 0.02 },
    { key: 'vertical', label: 'Vertical Lines', type: 'checkbox', default: false },
    { key: 'rollSpeed', label: 'Roll Speed', type: 'slider', default: 0, min: -4, max: 4, step: 0.1 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float coord = (u_vertical == 1 ? gl_FragCoord.x : gl_FragCoord.y) + uTime * u_rollSpeed * 30.0;
  float phase = mod(coord, max(u_density, 2.0)) / max(u_density, 2.0);
  float mask = step(u_duty, phase);
  vec3 col = src.rgb * (1.0 - mask * u_strength);
  fragColor = vec4(col, src.a);
}
`,
};

export default effect;
