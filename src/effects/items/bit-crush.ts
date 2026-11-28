import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'bit-crush',
  name: 'Bit-Crush Color Depth',
  category: 'glitch',
  description: 'Reduces bit depth per channel (1–6 bits) with optional chunky resolution downsampling.',
  params: [
    { key: 'bits', label: 'Bit Depth', type: 'slider', default: 3, min: 1, max: 6, step: 1, animatable: true },
    { key: 'pixelSize', label: 'Sample Step', type: 'slider', default: 2, min: 1, max: 16, step: 1, unit: 'px' },
    { key: 'ditherMix', label: 'Bayer Pre-Dither', type: 'slider', default: 0.15, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  float px = max(u_pixelSize, 1.0);
  vec2 cell = floor(gl_FragCoord.xy / px);
  vec2 uv = clamp((cell + 0.5) * px / uResolution, vec2(0.0), vec2(1.0));
  vec4 src = texture(uTex, uv);
  float levels = pow(2.0, clamp(u_bits, 1.0, 6.0)) - 1.0;
  float b = bayerValue(ivec2(cell), 4);
  vec3 crushed = floor(src.rgb * levels + mix(vec3(0.5), vec3(b), u_ditherMix)) / levels;
  fragColor = vec4(clamp01(crushed), src.a);
}
`,
};

export default effect;
