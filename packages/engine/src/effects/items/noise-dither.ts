import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'noise-dither',
  name: 'Noise Dither (Blue / IGN / White)',
  category: 'dither',
  description: 'Stochastic dithering using genuine 64×64 Void-and-Cluster Blue Noise, Interleaved Gradient Noise, or White Noise.',
  params: [
    {
      key: 'algorithm',
      label: 'Noise Type',
      type: 'select',
      default: 0,
      options: [
        { label: 'Blue Noise (64×64)', value: 0 },
        { label: 'Interleaved Gradient', value: 1 },
        { label: 'White Noise', value: 2 },
      ],
    },
    {
      key: 'pixelSize',
      label: 'Pixel Size',
      type: 'slider',
      default: 3,
      min: 1,
      max: 24,
      step: 1,
      unit: 'px',
      animatable: true,
    },
    {
      key: 'mode',
      label: 'Color Mode',
      type: 'select',
      default: 0,
      options: [
        { label: 'Duotone Ink', value: 0 },
        { label: 'RGB Channels', value: 1 },
        { label: 'Monochrome', value: 2 },
      ],
    },
    { key: 'levels', label: 'Levels', type: 'slider', default: 2, min: 2, max: 16, step: 1 },
    { key: 'spread', label: 'Spread', type: 'slider', default: 1.0, min: 0.1, max: 1.5, step: 0.02 },
    { key: 'animatedSeed', label: 'Animate Grain', type: 'checkbox', default: false },
    {
      key: 'shadowColor',
      label: 'Shadow Color',
      type: 'color',
      default: '#111111',
      showIf: (p) => Number(p.mode ?? 0) === 0,
    },
    {
      key: 'highlightColor',
      label: 'Highlight Color',
      type: 'color',
      default: '#ECE6D8',
      showIf: (p) => Number(p.mode ?? 0) === 0,
    },
  ],
  fragmentShader: `
void main() {
  float pxSize = max(u_pixelSize, 1.0);
  vec2 cellCoord = floor(gl_FragCoord.xy / pxSize);
  vec2 sampleUv = clamp((cellCoord + 0.5) * pxSize / uResolution, vec2(0.0), vec2(1.0));
  vec4 src = texture(uTex, sampleUv);
  if (src.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 jitterShift = u_animatedSeed == 1 ? floor(vec2(uTime * 24.0, uTime * 17.0)) : vec2(0.0);
  vec2 c = cellCoord + jitterShift;

  vec3 nVec;
  if (u_algorithm == 0) {
    vec2 bnUv = (c + 0.5) / 64.0;
    nVec = texture(uBlueNoiseTex, bnUv).rgb;
  } else if (u_algorithm == 1) {
    nVec = vec3(ign(c), ign(c + vec2(17.0, 9.0)), ign(c + vec2(3.0, 29.0)));
  } else {
    nVec = vec3(hash12(c), hash12(c + 31.7), hash12(c + 71.3));
  }

  float steps = max(float(int(u_levels) - 1), 1.0);
  vec3 thresh = (nVec - 0.5) * u_spread + 0.5;
  vec3 outCol;
  if (u_mode == 1) {
    outCol = clamp01(floor(src.rgb * steps + thresh) / steps);
  } else {
    float lum = luma(src.rgb);
    float q = clamp01(floor(lum * steps + thresh.r) / steps);
    outCol = u_mode == 0 ? mix(u_shadowColor, u_highlightColor, q) : vec3(q);
  }
  fragColor = vec4(outCol, src.a);
}
`,
};

export default effect;
