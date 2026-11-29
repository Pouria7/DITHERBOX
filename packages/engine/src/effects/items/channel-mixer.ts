import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'channel-mixer',
  name: 'Channel Mixer',
  category: 'color',
  description: 'Re-routes RGB channels or rotates RGB phase weights for infrared and cross-processed looks.',
  params: [
    { key: 'rToR', label: 'Red <- Red', type: 'slider', default: 1.0, min: -1.0, max: 2.0, step: 0.02 },
    { key: 'gToR', label: 'Red <- Green', type: 'slider', default: 0.0, min: -1.0, max: 2.0, step: 0.02 },
    { key: 'gToG', label: 'Green <- Green', type: 'slider', default: 1.0, min: -1.0, max: 2.0, step: 0.02 },
    { key: 'bToG', label: 'Green <- Blue', type: 'slider', default: 0.0, min: -1.0, max: 2.0, step: 0.02 },
    { key: 'bToB', label: 'Blue <- Blue', type: 'slider', default: 1.0, min: -1.0, max: 2.0, step: 0.02 },
    { key: 'rToB', label: 'Blue <- Red', type: 'slider', default: 0.0, min: -1.0, max: 2.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec3 c = vec3(
    src.r * u_rToR + src.g * u_gToR,
    src.g * u_gToG + src.b * u_bToG,
    src.b * u_bToB + src.r * u_rToB
  );
  fragColor = vec4(clamp01(c), src.a);
}
`,
};

export default effect;
