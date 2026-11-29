import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'edge-detect',
  name: 'Sobel Edge Detect',
  category: 'blur-stylize',
  description: 'Extracts luminance gradient contours via 3×3 Sobel convolution.',
  params: [
    { key: 'strength', label: 'Edge Gain', type: 'slider', default: 2.2, min: 0.2, max: 6.0, step: 0.1, animatable: true },
    { key: 'threshold', label: 'Cut Threshold', type: 'slider', default: 0.1, min: 0.0, max: 0.8, step: 0.01 },
    { key: 'lineWidth', label: 'Sample Spread', type: 'slider', default: 1.2, min: 0.5, max: 4.0, step: 0.1, unit: 'px' },
    { key: 'overlayOriginal', label: 'Overlay on Source', type: 'checkbox', default: false },
    { key: 'edgeColor', label: 'Edge Ink', type: 'color', default: '#FF5CC8' },
    { key: 'bgColor', label: 'Background', type: 'color', default: '#111111' },
  ],
  fragmentShader: `
float sampleLuma(vec2 uv) {
  return luma(texture(uTex, clamp(uv, vec2(0.0), vec2(1.0))).rgb);
}

void main() {
  vec4 src = texture(uTex, vUv);
  vec2 px = u_lineWidth / uResolution;
  float tl = sampleLuma(vUv + vec2(-px.x,  px.y));
  float tc = sampleLuma(vUv + vec2( 0.0,   px.y));
  float tr = sampleLuma(vUv + vec2( px.x,  px.y));
  float ml = sampleLuma(vUv + vec2(-px.x,  0.0));
  float mr = sampleLuma(vUv + vec2( px.x,  0.0));
  float bl = sampleLuma(vUv + vec2(-px.x, -px.y));
  float bc = sampleLuma(vUv + vec2( 0.0,  -px.y));
  float br = sampleLuma(vUv + vec2( px.x, -px.y));

  float gx = -tl - 2.0 * ml - bl + tr + 2.0 * mr + br;
  float gy = -tl - 2.0 * tc - tr + bl + 2.0 * bc + br;
  float mag = clamp01(sqrt(gx * gx + gy * gy) * u_strength - u_threshold);

  vec3 base = u_overlayOriginal == 1 ? src.rgb : u_bgColor;
  fragColor = vec4(mix(base, u_edgeColor, mag), src.a);
}
`,
};

export default effect;
