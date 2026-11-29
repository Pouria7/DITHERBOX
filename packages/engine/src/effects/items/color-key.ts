import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'color-key',
  name: 'Color Key / Replace',
  category: 'color',
  description: 'Punches out a target color to transparency (chroma key) or swaps it with another color.',
  params: [
    {
      key: 'mode',
      label: 'Action',
      type: 'select',
      default: 0,
      options: [
        { label: 'Replace Color', value: 0 },
        { label: 'Chroma Key (Alpha)', value: 1 },
      ],
    },
    { key: 'targetColor', label: 'Match Color', type: 'color', default: '#FFFFFF' },
    {
      key: 'replaceColor',
      label: 'New Color',
      type: 'color',
      default: '#FF5CC8',
      showIf: (p) => Number(p.mode ?? 0) === 0,
    },
    { key: 'tolerance', label: 'Tolerance', type: 'slider', default: 0.25, min: 0.01, max: 0.9, step: 0.01 },
    { key: 'softness', label: 'Feather', type: 'slider', default: 0.08, min: 0.0, max: 0.4, step: 0.01 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float dist = distance(src.rgb, u_targetColor);
  float match = 1.0 - smoothstep(u_tolerance - u_softness * 0.5, u_tolerance + u_softness * 0.5, dist);
  if (u_mode == 1) {
    fragColor = vec4(src.rgb, src.a * (1.0 - match));
  } else {
    fragColor = vec4(mix(src.rgb, u_replaceColor, match), src.a);
  }
}
`,
};

export default effect;
