import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'gradient-map',
  name: 'Duotone / Gradient Map',
  category: 'dither',
  description: 'Remaps luminance through a custom multi-stop gradient ramp with optional Bayer dithering.',
  params: [
    {
      key: 'gradient',
      label: 'Color Ramp',
      type: 'gradient',
      default: [
        { pos: 0.0, color: '#1A0724' },
        { pos: 0.5, color: '#FF5CC8' },
        { pos: 1.0, color: '#F5EFE2' },
      ],
    },
    { key: 'dither', label: 'Add 8×8 Dither', type: 'slider', default: 0.0, min: 0.0, max: 0.5, step: 0.01 },
    { key: 'pixelSize', label: 'Dither Pixel', type: 'slider', default: 3, min: 1, max: 16, step: 1, unit: 'px' },
    { key: 'mixAmount', label: 'Mix', type: 'slider', default: 1.0, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  if (src.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  float lum = luma(src.rgb);
  if (u_dither > 0.001) {
    float pxSize = max(u_pixelSize, 1.0);
    ivec2 cell = ivec2(floor(gl_FragCoord.xy / pxSize));
    float b = bayerValue(cell, 8);
    lum = clamp01(lum + (b - 0.5) * u_dither);
  }
  vec3 mapped = texture(u_gradient, vec2(lum, 0.5)).rgb;
  fragColor = vec4(mix(src.rgb, mapped, u_mixAmount), src.a);
}
`,
};

export default effect;
