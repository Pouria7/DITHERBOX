import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'pixel-sort',
  name: 'Pixel Sort',
  category: 'glitch',
  description: 'GPU directional luminance streak approximation sorting pixels within brightness threshold windows.',
  params: [
    { key: 'thresholdLow', label: 'Min Luma', type: 'slider', default: 0.25, min: 0.0, max: 0.9, step: 0.01 },
    { key: 'thresholdHigh', label: 'Max Luma', type: 'slider', default: 0.85, min: 0.1, max: 1.0, step: 0.01 },
    { key: 'streakLength', label: 'Sort Span', type: 'slider', default: 36, min: 4, max: 140, step: 2, unit: 'px', animatable: true },
    { key: 'angle', label: 'Sort Angle', type: 'angle', default: 90, animatable: true },
    { key: 'reverse', label: 'Sort Dark First', type: 'checkbox', default: false },
  ],
  fragmentShader: `
void main() {
  vec4 center = texture(uTex, vUv);
  float cLum = luma(center.rgb);
  if (cLum < u_thresholdLow || cLum > u_thresholdHigh) {
    fragColor = center;
    return;
  }

  vec2 dir = vec2(cos(radians(u_angle)), sin(radians(u_angle))) / uResolution;
  vec4 chosen = center;
  float bestLum = cLum;

  for (int i = -10; i <= 10; i++) {
    if (i == 0) continue;
    float fi = float(i) / 10.0;
    vec2 sUv = clamp(vUv + dir * (fi * u_streakLength), vec2(0.0), vec2(1.0));
    vec4 s = texture(uTex, sUv);
    float sLum = luma(s.rgb);
    if (sLum >= u_thresholdLow && sLum <= u_thresholdHigh) {
      bool take = u_reverse == 1 ? (sLum < bestLum) : (sLum > bestLum);
      if (take) {
        bestLum = sLum;
        chosen = s;
      }
    }
  }

  fragColor = vec4(mix(center.rgb, chosen.rgb, 0.9), max(center.a, chosen.a));
}
`,
};

export default effect;
