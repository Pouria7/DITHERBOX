import type { EffectDefinition } from '../types';

const BLOOM_EXTRACT = `
void main() {
  vec4 s = texture(uTex, vUv);
  float lum = luma(s.rgb) * s.a;
  float soft = smoothstep(u_threshold - 0.15, u_threshold + 0.15, lum);
  fragColor = vec4(s.rgb * soft, s.a * soft);
}
`;

const BLOOM_BLUR = `
void main() {
  vec2 stepUv = (uPassDir * max(u_radius, 1.0) / 5.0) / uResolution;
  vec4 sum = vec4(0.0);
  float wSum = 0.0;
  for (int i = -6; i <= 6; i++) {
    float fi = float(i);
    float w = exp(-(fi * fi) / 14.0);
    vec2 uv = clamp(vUv + stepUv * fi, vec2(0.0), vec2(1.0));
    sum += texture(uTex, uv) * w;
    wSum += w;
  }
  fragColor = sum / max(wSum, 1e-4);
}
`;

const BLOOM_COMBINE = `
void main() {
  vec4 base = texture(uInputTex, vUv);
  vec4 glow = texture(uTex, vUv);
  vec3 col = clamp01(base.rgb + glow.rgb * u_intensity);
  float a = max(base.a, glow.a * clamp01(u_intensity * 0.5));
  fragColor = vec4(col, a);
}
`;

const effect: EffectDefinition = {
  id: 'bloom',
  name: 'Bloom / Halation Glow',
  category: 'blur-stylize',
  description: 'Multi-pass bright-pass threshold, downsampled blur, and additive optical glow.',
  params: [
    { key: 'threshold', label: 'Threshold', type: 'slider', default: 0.55, min: 0.05, max: 0.98, step: 0.01 },
    { key: 'radius', label: 'Glow Radius', type: 'slider', default: 22, min: 2, max: 72, step: 1, unit: 'px', animatable: true },
    { key: 'intensity', label: 'Intensity', type: 'slider', default: 1.1, min: 0.0, max: 3.0, step: 0.05, animatable: true },
  ],
  passes: [
    { name: 'extract', scale: 2, fragmentShader: BLOOM_EXTRACT },
    { name: 'blur-h', scale: 2, fragmentShader: BLOOM_BLUR, uniforms: { uPassDir: [1, 0] } },
    { name: 'blur-v', scale: 2, fragmentShader: BLOOM_BLUR, uniforms: { uPassDir: [0, 1] } },
    { name: 'composite', scale: 1, fragmentShader: BLOOM_COMBINE },
  ],
};

export default effect;
