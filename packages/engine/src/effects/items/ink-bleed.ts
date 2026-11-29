import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'ink-bleed',
  name: 'Print Ink Bleed',
  category: 'blur-stylize',
  description: 'Simulates wet riso/letterpress ink bleeding into organic paper fibers.',
  params: [
    { key: 'bleed', label: 'Bleed Radius', type: 'slider', default: 3.5, min: 0.0, max: 16.0, step: 0.25, unit: 'px', animatable: true },
    { key: 'grainScale', label: 'Fiber Scale', type: 'slider', default: 42, min: 8, max: 120, step: 2 },
    { key: 'darken', label: 'Ink Pooling', type: 'slider', default: 0.25, min: 0.0, max: 0.8, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec2 p = aspectUv(vUv, uResolution) * u_grainScale;
  vec2 fiberOffset = vec2(fbm(p, 3) - 0.5, fbm(p + vec2(11.7, 4.3), 3) - 0.5) * 2.0;
  vec2 uv1 = clamp(vUv + (fiberOffset * u_bleed) / uResolution, vec2(0.0), vec2(1.0));
  vec2 uv2 = clamp(vUv - (fiberOffset * u_bleed * 0.65) / uResolution, vec2(0.0), vec2(1.0));

  vec4 c0 = texture(uTex, vUv);
  vec4 c1 = texture(uTex, uv1);
  vec4 c2 = texture(uTex, uv2);

  // Darker ink spreads slightly farther into paper fibers
  vec3 minInk = min(c0.rgb, min(c1.rgb, c2.rgb));
  vec3 avgInk = (c0.rgb * 0.5 + c1.rgb * 0.25 + c2.rgb * 0.25);
  vec3 col = mix(avgInk, minInk, clamp01(u_darken + 0.35));
  float outA = max(c0.a, max(c1.a, c2.a) * 0.85);
  fragColor = vec4(col, outA);
}
`,
};

export default effect;
