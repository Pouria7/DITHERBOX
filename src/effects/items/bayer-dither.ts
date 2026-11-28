import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'bayer-dither',
  name: 'Ordered Bayer Dither',
  category: 'dither',
  description: 'Classic ordered Bayer matrix dithering with chunky pixel scaling and duotone or RGB channel modes.',
  params: [
    {
      key: 'matrixSize',
      label: 'Matrix Size',
      type: 'select',
      default: 8,
      options: [
        { label: '2 × 2', value: 2 },
        { label: '4 × 4', value: 4 },
        { label: '8 × 8', value: 8 },
        { label: '16 × 16', value: 16 },
      ],
    },
    {
      key: 'pixelSize',
      label: 'Pixel Size',
      type: 'slider',
      default: 4,
      min: 1,
      max: 32,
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
    {
      key: 'levels',
      label: 'Levels',
      type: 'slider',
      default: 2,
      min: 2,
      max: 16,
      step: 1,
    },
    {
      key: 'spread',
      label: 'Dither Spread',
      type: 'slider',
      default: 1.0,
      min: 0.0,
      max: 1.5,
      step: 0.02,
      animatable: true,
    },
    {
      key: 'bias',
      label: 'Luminance Bias',
      type: 'slider',
      default: 0.0,
      min: -0.5,
      max: 0.5,
      step: 0.01,
      animatable: true,
    },
    {
      key: 'shadowColor',
      label: 'Shadow Ink',
      type: 'color',
      default: '#280726',
      showIf: (p) => Number(p.mode ?? 0) === 0,
    },
    {
      key: 'highlightColor',
      label: 'Highlight Ink',
      type: 'color',
      default: '#FF86EB',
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

  float bayer = bayerValue(ivec2(cellCoord), u_matrixSize);
  float thresh = (bayer - 0.5) * u_spread + 0.5;
  float steps = max(float(int(u_levels) - 1), 1.0);

  vec3 outCol;
  if (u_mode == 1) {
    vec3 c = clamp01(src.rgb + u_bias);
    outCol = clamp01(floor(c * steps + thresh) / steps);
  } else {
    float lum = clamp01(luma(src.rgb) + u_bias);
    float q = clamp01(floor(lum * steps + thresh) / steps);
    if (u_mode == 0) {
      outCol = mix(u_shadowColor, u_highlightColor, q);
    } else {
      outCol = vec3(q);
    }
  }

  fragColor = vec4(outCol, src.a);
}
`,
};

export default effect;
