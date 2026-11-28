import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'cmyk-halftone',
  name: 'CMYK Multi-Angle Halftone',
  category: 'dither',
  description: '4-plate offset printing simulation (15° C, 75° M, 0° Y, 45° K) with plate misregistration.',
  params: [
    { key: 'frequency', label: 'Screen LPI', type: 'slider', default: 64, min: 12, max: 180, step: 1, animatable: true },
    { key: 'dotGain', label: 'Dot Gain', type: 'slider', default: 1.05, min: 0.5, max: 1.8, step: 0.02 },
    { key: 'misregister', label: 'Plate Shift', type: 'slider', default: 2.0, min: 0.0, max: 16.0, step: 0.25, unit: 'px', animatable: true },
    { key: 'paperColor', label: 'Paper Stock', type: 'color', default: '#F5EFE2' },
    { key: 'mixAmount', label: 'Effect Mix', type: 'slider', default: 1.0, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
float halftonePlate(vec2 uv, float deg, float freq, float val, vec2 res, float gain) {
  vec2 p = aspectUv(uv, res);
  vec2 rp = rot2(radians(deg)) * p * freq;
  vec2 f = fract(rp) - 0.5;
  float d = length(f) * 1.42;
  float r = sqrt(clamp01(val * gain));
  float aa = max(fwidth(d), 0.05);
  return 1.0 - smoothstep(r - aa, r + aa, d);
}

void main() {
  vec4 src = texture(uTex, vUv);
  if (src.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 px = 1.0 / uResolution;
  vec3 cCol = texture(uTex, clamp(vUv + vec2(u_misregister, -u_misregister * 0.5) * px, 0.0, 1.0)).rgb;
  vec3 mCol = texture(uTex, clamp(vUv + vec2(-u_misregister * 0.7, u_misregister * 0.6) * px, 0.0, 1.0)).rgb;
  vec3 yCol = texture(uTex, clamp(vUv + vec2(u_misregister * 0.4, u_misregister) * px, 0.0, 1.0)).rgb;
  vec3 kCol = src.rgb;

  float c = halftonePlate(vUv, 15.0, u_frequency, rgb2cmyk(cCol).x, uResolution, u_dotGain);
  float m = halftonePlate(vUv, 75.0, u_frequency, rgb2cmyk(mCol).y, uResolution, u_dotGain);
  float y = halftonePlate(vUv, 0.0,  u_frequency, rgb2cmyk(yCol).z, uResolution, u_dotGain);
  float k = halftonePlate(vUv, 45.0, u_frequency, rgb2cmyk(kCol).w, uResolution, u_dotGain);

  vec3 inkResult = u_paperColor;
  inkResult *= vec3(1.0 - c * 0.92, 1.0 - c * 0.08, 1.0 - c * 0.02);
  inkResult *= vec3(1.0 - m * 0.06, 1.0 - m * 0.90, 1.0 - m * 0.14);
  inkResult *= vec3(1.0 - y * 0.02, 1.0 - y * 0.08, 1.0 - y * 0.94);
  inkResult *= vec3(1.0 - k * 0.90);

  fragColor = vec4(mix(src.rgb, clamp01(inkResult), u_mixAmount), src.a);
}
`,
};

export default effect;
