import type { EffectDefinition } from '../types';

const SHADOW_EXTRACT = `
void main() {
  // Note: vUv.y is bottom-up, so positive offsetY (down) means sampling upward in vUv
  vec2 shiftUv = vec2(-u_offsetX, u_offsetY) / uResolution;
  vec4 s = sampleClamp(uTex, vUv + shiftUv);
  fragColor = vec4(u_color, s.a * u_opacity);
}
`;

const SHADOW_BLUR = `
void main() {
  if (u_blur <= 0.1) {
    fragColor = texture(uTex, vUv);
    return;
  }
  vec2 stepUv = (uPassDir * u_blur / 4.0) / uResolution;
  float aSum = 0.0;
  float wSum = 0.0;
  for (int i = -5; i <= 5; i++) {
    float fi = float(i);
    float w = exp(-(fi * fi) / 10.0);
    aSum += texture(uTex, clamp(vUv + stepUv * fi, vec2(0.0), vec2(1.0))).a * w;
    wSum += w;
  }
  fragColor = vec4(u_color, clamp01(aSum / max(wSum, 1e-4)));
}
`;

const SHADOW_COMP = `
void main() {
  vec4 fg = texture(uInputTex, vUv);
  vec4 sh = texture(uTex, vUv);
  float as = fg.a;
  float ad = sh.a;
  float outA = as + ad * (1.0 - as);
  vec3 premul = fg.rgb * as + sh.rgb * ad * (1.0 - as);
  vec3 outRgb = outA > 1e-4 ? (premul / outA) : vec3(0.0);
  fragColor = vec4(clamp01(outRgb), clamp01(outA));
}
`;

const effect: EffectDefinition = {
  id: 'drop-shadow',
  name: 'Drop Shadow',
  category: 'blur-stylize',
  description: 'Multi-pass offset shadow — supports both zero-blur hard brutalist shadows and soft diffused shadows.',
  params: [
    { key: 'offsetX', label: 'Offset X', type: 'slider', default: 14, min: -80, max: 80, step: 1, unit: 'px', animatable: true },
    { key: 'offsetY', label: 'Offset Y', type: 'slider', default: 14, min: -80, max: 80, step: 1, unit: 'px', animatable: true },
    { key: 'blur', label: 'Blur Radius', type: 'slider', default: 10, min: 0, max: 50, step: 0.5, unit: 'px' },
    { key: 'opacity', label: 'Opacity', type: 'slider', default: 0.75, min: 0.0, max: 1.0, step: 0.02 },
    { key: 'color', label: 'Shadow Color', type: 'color', default: '#111111' },
  ],
  passes: [
    { name: 'extract', fragmentShader: SHADOW_EXTRACT },
    { name: 'blur-h', fragmentShader: SHADOW_BLUR, uniforms: { uPassDir: [1, 0] } },
    { name: 'blur-v', fragmentShader: SHADOW_BLUR, uniforms: { uPassDir: [0, 1] } },
    { name: 'composite', fragmentShader: SHADOW_COMP },
  ],
};

export default effect;
