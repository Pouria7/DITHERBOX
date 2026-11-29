import type { EffectDefinition } from '../types';
import { PALETTE_PRESETS } from '../palettes';

const effect: EffectDefinition = {
  id: 'palette-quantize',
  name: 'Palette Quantize + Dither',
  category: 'dither',
  description: 'Maps image into an editable custom swatch palette (Game Boy, CGA, PICO-8, Riso) with ordered or blue-noise dithering.',
  params: [
    {
      key: 'palette',
      label: 'Color Palette',
      type: 'palette',
      default: [...PALETTE_PRESETS[0]!.colors],
      maxColors: 16,
    },
    {
      key: 'ditherMode',
      label: 'Dithering',
      type: 'select',
      default: 1,
      options: [
        { label: 'None (Nearest)', value: 0 },
        { label: 'Bayer 4×4', value: 1 },
        { label: 'Bayer 8×8', value: 2 },
        { label: 'Blue Noise', value: 3 },
      ],
    },
    { key: 'pixelSize', label: 'Pixel Size', type: 'slider', default: 2, min: 1, max: 24, step: 1, unit: 'px', animatable: true },
    { key: 'ditherAmount', label: 'Dither Strength', type: 'slider', default: 0.45, min: 0.0, max: 1.5, step: 0.02 },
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

  float thresh = 0.5;
  if (u_ditherMode == 1) {
    thresh = bayerValue(ivec2(cellCoord), 4);
  } else if (u_ditherMode == 2) {
    thresh = bayerValue(ivec2(cellCoord), 8);
  } else if (u_ditherMode == 3) {
    thresh = texture(uBlueNoiseTex, (cellCoord + 0.5) / 64.0).r;
  }

  vec3 targetCol = src.rgb;
  if (u_ditherMode != 0) {
    targetCol = clamp01(targetCol + (thresh - 0.5) * u_ditherAmount);
  }

  vec3 bestCol = u_palette[0];
  float bestDist = 1e9;
  for (int i = 0; i < 16; i++) {
    if (i >= u_palette_count) break;
    vec3 diff = targetCol - u_palette[i];
    // Perceptually weighted RGB distance
    float d = dot(diff * diff, vec3(0.299, 0.587, 0.114));
    if (d < bestDist) {
      bestDist = d;
      bestCol = u_palette[i];
    }
  }

  fragColor = vec4(bestCol, src.a);
}
`,
};

export default effect;
