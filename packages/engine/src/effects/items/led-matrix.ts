import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'led-matrix',
  name: 'LED / Dot-Matrix Display',
  category: 'glitch',
  description: 'Simulates an illuminated hardware LED signboard with discrete rounded pixels or RGB sub-diodes.',
  params: [
    { key: 'pitch', label: 'LED Pitch', type: 'slider', default: 10, min: 4, max: 40, step: 1, unit: 'px', animatable: true },
    { key: 'radius', label: 'Diode Size', type: 'slider', default: 0.38, min: 0.15, max: 0.49, step: 0.01 },
    { key: 'rgbSubpixels', label: 'RGB Sub-Diodes', type: 'checkbox', default: false },
    { key: 'glow', label: 'Brightness Boost', type: 'slider', default: 1.2, min: 0.5, max: 2.5, step: 0.05 },
    { key: 'bezelColor', label: 'Bezel Dark', type: 'color', default: '#0B0B0A' },
  ],
  fragmentShader: `
void main() {
  float p = max(u_pitch, 4.0);
  vec2 cell = floor(gl_FragCoord.xy / p);
  vec2 sampleUv = clamp((cell + 0.5) * p / uResolution, vec2(0.0), vec2(1.0));
  vec4 src = texture(uTex, sampleUv);
  vec2 f = fract(gl_FragCoord.xy / p) - 0.5;
  float d = length(f);
  float mask = 1.0 - smoothstep(u_radius - 0.06, u_radius + 0.04, d);

  vec3 diode = src.rgb * u_glow;
  if (u_rgbSubpixels == 1) {
    float subX = fract(gl_FragCoord.x / (p / 3.0));
    int lane = int(floor(fract(gl_FragCoord.x / p) * 3.0));
    vec3 subMask = lane == 0 ? vec3(1.0, 0.1, 0.1) : (lane == 1 ? vec3(0.1, 1.0, 0.1) : vec3(0.1, 0.1, 1.0));
    float bar = smoothstep(0.05, 0.25, subX) * (1.0 - smoothstep(0.75, 0.95, subX));
    diode *= subMask * bar * 1.6;
  }

  vec3 outCol = mix(u_bezelColor, clamp01(diode), mask);
  fragColor = vec4(outCol, src.a);
}
`,
};

export default effect;
