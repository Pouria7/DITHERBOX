import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'vignette',
  name: 'Lens Vignette',
  category: 'blur-stylize',
  description: 'Darkens or tints outer corners around a configurable radial lens falloff.',
  params: [
    { key: 'center', label: 'Center', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'radius', label: 'Inner Radius', type: 'slider', default: 0.45, min: 0.1, max: 1.1, step: 0.01 },
    { key: 'softness', label: 'Falloff', type: 'slider', default: 0.45, min: 0.05, max: 1.0, step: 0.01 },
    { key: 'strength', label: 'Opacity', type: 'slider', default: 0.65, min: 0.0, max: 1.0, step: 0.02, animatable: true },
    { key: 'color', label: 'Edge Color', type: 'color', default: '#111111' },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float d = length(aspectUv(vUv, uResolution) - aspectUv(u_center, uResolution));
  float vig = smoothstep(u_radius, u_radius + max(u_softness, 0.02), d);
  fragColor = vec4(mix(src.rgb, u_color, vig * u_strength), src.a);
}
`,
};

export default effect;
