import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'tint',
  name: 'Split-Tone / Tint',
  category: 'color',
  description: 'Applies a photographic color wash or dual shadow/highlight split-toning.',
  params: [
    { key: 'shadowTint', label: 'Shadow Tint', type: 'color', default: '#280726' },
    { key: 'highlightTint', label: 'Highlight Tint', type: 'color', default: '#FF5CC8' },
    { key: 'strength', label: 'Intensity', type: 'slider', default: 0.55, min: 0.0, max: 1.0, step: 0.02, animatable: true },
    { key: 'preserveLuma', label: 'Preserve Luma', type: 'checkbox', default: true },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float lum = luma(src.rgb);
  vec3 tone = mix(u_shadowTint, u_highlightTint, smoothstep(0.15, 0.85, lum));
  vec3 tinted = mix(src.rgb, tone * (u_preserveLuma == 1 ? (0.4 + lum * 0.9) : 1.0), u_strength);
  fragColor = vec4(clamp01(tinted), src.a);
}
`,
};

export default effect;
