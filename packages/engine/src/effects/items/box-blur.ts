import type { EffectDefinition } from '../types';

const BOX_PASS_FRAG = `
void main() {
  vec2 stepUv = (uPassDir * max(u_radius, 0.0) / 4.0) / uResolution;
  vec4 accum = vec4(0.0);
  float count = 0.0;
  for (int i = -4; i <= 4; i++) {
    vec2 uv = clamp(vUv + stepUv * float(i), vec2(0.0), vec2(1.0));
    vec4 s = texture(uTex, uv);
    accum.rgb += s.rgb * s.a;
    accum.a += s.a;
    count += 1.0;
  }
  float outA = accum.a / max(count, 1.0);
  vec3 outRgb = outA > 1e-4 ? (accum.rgb / max(accum.a, 1e-4)) : vec3(0.0);
  fragColor = vec4(clamp01(outRgb), clamp01(outA));
}
`;

const effect: EffectDefinition = {
  id: 'box-blur',
  name: 'Box Blur',
  category: 'blur-stylize',
  description: 'Two-pass uniform box blur producing crisp mechanical print softness.',
  params: [
    { key: 'radius', label: 'Size', type: 'slider', default: 8, min: 0, max: 48, step: 0.5, unit: 'px', animatable: true },
  ],
  passes: [
    { name: 'horizontal', fragmentShader: BOX_PASS_FRAG, uniforms: { uPassDir: [1, 0] } },
    { name: 'vertical', fragmentShader: BOX_PASS_FRAG, uniforms: { uPassDir: [0, 1] } },
  ],
};

export default effect;
