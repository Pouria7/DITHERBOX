import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'riso-overprint',
  name: 'Riso Misregistration Overprint',
  category: 'blur-stylize',
  description: 'Splits artwork into two soy-ink risograph halftone drums with physical plate registration offset and paper multiply.',
  params: [
    { key: 'inkA', label: 'Drum A Ink', type: 'color', default: '#FF48B0' },
    { key: 'inkB', label: 'Drum B Ink', type: 'color', default: '#1638C7' },
    { key: 'paperColor', label: 'Paper Stock', type: 'color', default: '#F4EDE0' },
    { key: 'offsetX', label: 'Plate Shift X', type: 'slider', default: 7, min: -40, max: 40, step: 0.5, unit: 'px', animatable: true },
    { key: 'offsetY', label: 'Plate Shift Y', type: 'slider', default: 5, min: -40, max: 40, step: 0.5, unit: 'px', animatable: true },
    { key: 'dotFreq', label: 'Grain Screen', type: 'slider', default: 72, min: 16, max: 180, step: 2 },
    { key: 'bleed', label: 'Paper Texture', type: 'slider', default: 0.25, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 center = texture(uTex, vUv);
  if (center.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 shift = vec2(u_offsetX, -u_offsetY) / uResolution;
  vec4 sampA = sampleClamp(uTex, vUv - shift * 0.5);
  vec4 sampB = sampleClamp(uTex, vUv + shift * 0.5);

  // Separate ink density from highlights + warm/cool channel bias
  float densA = clamp01((1.0 - luma(sampA.rgb)) * 0.75 + (sampA.r - sampA.b) * 0.45) * sampA.a;
  float densB = clamp01((1.0 - luma(sampB.rgb)) * 0.75 + (sampB.b - sampB.r) * 0.45) * sampB.a;

  // Riso stochastic soy-ink dot texture
  vec2 p = aspectUv(vUv, uResolution);
  vec2 cellA = rot2(radians(18.0)) * p * u_dotFreq;
  vec2 cellB = rot2(radians(72.0)) * p * u_dotFreq;
  float noiseA = texture(uBlueNoiseTex, (floor(gl_FragCoord.xy / 2.0) + 0.5) / 64.0).r;
  float dotA = smoothstep(0.0, 0.35, densA - (length(fract(cellA) - 0.5) * 0.9 + noiseA * 0.22 - 0.25));
  float dotB = smoothstep(0.0, 0.35, densB - (length(fract(cellB) - 0.5) * 0.9 + noiseA * 0.22 - 0.25));

  float paperNoise = (hash12(floor(gl_FragCoord.xy * 0.5)) - 0.5) * 0.08 * u_bleed;
  vec3 stock = clamp01(u_paperColor + paperNoise);

  // Transparent ink overprint multiply
  vec3 passA = mix(stock, stock * u_inkA, clamp01(dotA * 0.92));
  vec3 passB = mix(passA, passA * u_inkB, clamp01(dotB * 0.92));

  fragColor = vec4(clamp01(passB), max(sampA.a, sampB.a));
}
`,
};

export default effect;
