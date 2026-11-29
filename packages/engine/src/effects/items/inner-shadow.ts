import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'inner-shadow',
  name: 'Inner Shadow',
  category: 'blur-stylize',
  description: 'Casts an interior recessed shadow along alpha silhouette edges.',
  params: [
    { key: 'offsetX', label: 'Offset X', type: 'slider', default: 8, min: -50, max: 50, step: 1, unit: 'px' },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', default: 8, min: -50, max: 50, step: 1, unit: 'px' },
    { key: 'spread', label: 'Softness', type: 'slider', default: 12, min: 1, max: 48, step: 1, unit: 'px' },
    { key: 'opacity', label: 'Opacity', type: 'slider', default: 0.7, min: 0.0, max: 1.0, step: 0.02 },
    { key: 'color', label: 'Shadow Color', type: 'color', default: '#111111' },
  ],
  fragmentShader: `
void main() {
  vec4 fg = texture(uTex, vUv);
  if (fg.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }
  vec2 baseShift = vec2(-u_offsetX, u_offsetY) / uResolution;
  float alphaAvg = 0.0;
  float wSum = 0.0;
  for (int i = -2; i <= 2; i++) {
    for (int j = -2; j <= 2; j++) {
      vec2 off = baseShift + vec2(float(i), float(j)) * (u_spread * 0.25) / uResolution;
      float sA = sampleClamp(uTex, vUv + off).a;
      alphaAvg += sA;
      wSum += 1.0;
    }
  }
  float inner = clamp01(1.0 - alphaAvg / max(wSum, 1.0));
  vec3 outCol = mix(fg.rgb, u_color, inner * u_opacity);
  fragColor = vec4(outCol, fg.a);
}
`,
};

export default effect;
