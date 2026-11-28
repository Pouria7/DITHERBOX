import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'noise-overlay-fx',
  name: 'Perlin / FBM / Plasma Wash',
  category: 'pattern',
  usesTime: true,
  description: 'Blends procedural Simplex/FBM noise or iridescent plasma washes onto the layer.',
  params: [
    {
      key: 'noiseKind',
      label: 'Pattern',
      type: 'select',
      default: 0,
      options: [
        { label: 'FBM Clouds', value: 0 },
        { label: 'Ridged Electric', value: 1 },
        { label: 'Plasma Wave', value: 2 },
      ],
    },
    { key: 'scale', label: 'Scale', type: 'slider', default: 4.5, min: 0.5, max: 24, step: 0.2 },
    { key: 'speed', label: 'Drift Speed', type: 'slider', default: 0.2, min: 0, max: 2, step: 0.05 },
    { key: 'colorA', label: 'Tint A', type: 'color', default: '#FF5CC8' },
    { key: 'colorB', label: 'Tint B', type: 'color', default: '#FF6A1A' },
    { key: 'mixAmount', label: 'Blend Mix', type: 'slider', default: 0.45, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = aspectUv(vUv, uResolution) * u_scale;
  float t = uTime * u_speed;
  float n = 0.5;
  if (u_noiseKind == 0) {
    n = fbm(p + vec2(t, -t * 0.6), 4);
  } else if (u_noiseKind == 1) {
    n = ridgedFbm(p + vec2(-t * 0.5, t), 4);
  } else {
    float v = sin(p.x + t) + sin(p.y * 1.4 - t) + sin(length(p) * 1.6 + t);
    n = clamp01(v / 6.0 + 0.5);
  }
  vec3 tintCol = mix(u_colorA, u_colorB, n);
  vec3 blended = mix(src.rgb, mix(src.rgb * tintCol * 1.6, tintCol, 0.4), u_mixAmount);
  fragColor = vec4(clamp01(blended), src.a);
}
`,
};

export default effect;
