import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'paper-texture',
  name: 'Paper / Material Texture',
  category: 'blur-stylize',
  description: 'Overlays seamless cotton paper, newsprint, bookcloth linen, or custom uploaded paper grain.',
  params: [
    {
      key: 'paperTex',
      label: 'Surface Stock',
      type: 'texture',
      default: { kind: 'preset', presetId: 'paper-warm' },
    },
    { key: 'scale', label: 'Tile Scale', type: 'slider', default: 2.0, min: 0.25, max: 8.0, step: 0.05 },
    { key: 'multiplyAmt', label: 'Fiber Tint', type: 'slider', default: 0.55, min: 0.0, max: 1.0, step: 0.02 },
    { key: 'relief', label: 'Surface Emboss', type: 'slider', default: 0.4, min: 0.0, max: 1.5, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 tUv = aspectUv(vUv, uResolution) * u_scale + 0.5;
  vec3 texCol = texture(u_paperTex, tUv).rgb;
  float px = 1.5 / 256.0;
  float hL = luma(texture(u_paperTex, tUv - vec2(px, 0.0)).rgb);
  float hR = luma(texture(u_paperTex, tUv + vec2(px, 0.0)).rgb);
  float hD = luma(texture(u_paperTex, tUv - vec2(0.0, px)).rgb);
  float hU = luma(texture(u_paperTex, tUv + vec2(0.0, px)).rgb);
  float bump = ((hL - hR) + (hU - hD)) * u_relief * 0.5;

  vec3 multiplied = src.rgb * mix(vec3(1.0), texCol * 1.12, u_multiplyAmt);
  fragColor = vec4(clamp01(multiplied + bump), src.a);
}
`,
};

export default effect;
