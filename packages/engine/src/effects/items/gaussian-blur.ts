import type { EffectDefinition } from '../types';

const GAUSS_PASS_FRAG = `
void main() {
  vec2 stepUv = (uPassDir * max(u_radius, 0.0) / 5.0) / uResolution;
  vec4 accum = vec4(0.0);
  float weightSum = 0.0;
  for (int i = -6; i <= 6; i++) {
    float fi = float(i);
    float w = exp(-(fi * fi) / 14.0);
    vec2 uv = clamp(vUv + stepUv * fi, vec2(0.0), vec2(1.0));
    vec4 s = texture(uTex, uv);
    accum.rgb += s.rgb * s.a * w;
    accum.a += s.a * w;
    weightSum += w;
  }
  float outA = accum.a / max(weightSum, 1e-4);
  vec3 outRgb = outA > 1e-4 ? (accum.rgb / max(accum.a, 1e-4)) : vec3(0.0);
  fragColor = vec4(clamp01(outRgb), clamp01(outA));
}
`;

const effect: EffectDefinition = {
  id: 'gaussian-blur',
  name: 'Gaussian Blur',
  category: 'blur-stylize',
  description: 'Two-pass separable premultiplied Gaussian blur with zero dark edge halos.',
  params: [
    { key: 'radius', label: 'Blur Radius', type: 'slider', default: 10, min: 0, max: 60, step: 0.5, unit: 'px', animatable: true },
  ],
  passes: [
    { name: 'horizontal', fragmentShader: GAUSS_PASS_FRAG, uniforms: { uPassDir: [1, 0] } },
    { name: 'vertical', fragmentShader: GAUSS_PASS_FRAG, uniforms: { uPassDir: [0, 1] } },
  ],
};

export default effect;
