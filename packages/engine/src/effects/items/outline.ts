import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'outline',
  name: 'Sticker Outline / Stroke',
  category: 'blur-stylize',
  description: 'Crisp outer stroke around alpha shapes/typography or high-contrast luminance boundaries.',
  params: [
    { key: 'width', label: 'Stroke Width', type: 'slider', default: 8, min: 1, max: 48, step: 1, unit: 'px', animatable: true },
    { key: 'color', label: 'Stroke Color', type: 'color', default: '#FFFFFF' },
    {
      key: 'mode',
      label: 'Source Edge',
      type: 'select',
      default: 0,
      options: [
        { label: 'Alpha Silhouette', value: 0 },
        { label: 'Dark Luma Ink', value: 1 },
      ],
    },
    { key: 'threshold', label: 'Edge Cut', type: 'slider', default: 0.25, min: 0.05, max: 0.9, step: 0.01 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float maxMask = 0.0;
  vec2 px = u_width / uResolution;
  const int DIRS = 16;
  for (int i = 0; i < DIRS; i++) {
    float a = (float(i) / float(DIRS)) * TAU;
    vec2 dir = vec2(cos(a), sin(a));
    for (int stepIdx = 1; stepIdx <= 2; stepIdx++) {
      vec2 sUv = vUv + dir * px * (float(stepIdx) * 0.5);
      if (sUv.x < 0.0 || sUv.x > 1.0 || sUv.y < 0.0 || sUv.y > 1.0) continue;
      vec4 s = texture(uTex, sUv);
      float val = u_mode == 0 ? s.a : (s.a * step(luma(s.rgb), 1.0 - u_threshold));
      maxMask = max(maxMask, val);
    }
  }

  float selfMask = u_mode == 0 ? src.a : (src.a * step(luma(src.rgb), 1.0 - u_threshold));
  float strokeAlpha = clamp01(maxMask - selfMask);
  if (strokeAlpha <= 0.01) {
    fragColor = src;
    return;
  }
  float outA = max(src.a, maxMask);
  vec3 outCol = mix(u_color, src.rgb, clamp01(src.a / max(outA, 1e-4)));
  fragColor = vec4(outCol, outA);
}
`,
};

export default effect;
