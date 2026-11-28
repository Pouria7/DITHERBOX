import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'film-grain',
  name: 'Analog Film Grain',
  category: 'blur-stylize',
  usesTime: true,
  description: 'Organic monochrome or chromatic silver-halide film grain weighted toward midtones.',
  params: [
    { key: 'amount', label: 'Grain Amount', type: 'slider', default: 0.14, min: 0.0, max: 0.6, step: 0.01, animatable: true },
    { key: 'size', label: 'Grain Size', type: 'slider', default: 1.5, min: 1.0, max: 6.0, step: 0.25, unit: 'px' },
    { key: 'colored', label: 'Color Grain', type: 'checkbox', default: false },
    { key: 'animate', label: 'Animate Frames', type: 'checkbox', default: false },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 cell = floor(gl_FragCoord.xy / max(u_size, 1.0));
  float t = u_animate == 1 ? floor(uTime * 24.0) : 1.0;
  vec3 n;
  if (u_colored == 1) {
    n = vec3(
      hash12(cell + vec2(t * 11.3, 3.7)),
      hash12(cell + vec2(t * 23.1, 17.9)),
      hash12(cell + vec2(t * 7.7, 41.3))
    ) - 0.5;
  } else {
    n = vec3(hash12(cell + vec2(t * 17.3, t * 5.9)) - 0.5);
  }
  float lum = luma(src.rgb);
  float midWeight = 1.0 - abs(lum - 0.5) * 0.7;
  vec3 col = clamp01(src.rgb + n * u_amount * midWeight * 1.4);
  fragColor = vec4(col, src.a);
}
`,
};

export default effect;
