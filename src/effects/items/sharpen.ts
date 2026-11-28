import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'sharpen',
  name: 'Unsharp Mask / Sharpen',
  category: 'blur-stylize',
  description: 'Crisp high-frequency edge micro-contrast enhancement.',
  params: [
    { key: 'amount', label: 'Strength', type: 'slider', default: 1.0, min: 0.0, max: 3.0, step: 0.05, animatable: true },
    { key: 'radius', label: 'Radius', type: 'slider', default: 1.5, min: 0.5, max: 5.0, step: 0.1, unit: 'px' },
  ],
  fragmentShader: `
void main() {
  vec2 px = u_radius / uResolution;
  vec4 c = texture(uTex, vUv);
  vec3 blur = (
    texture(uTex, clamp(vUv + vec2(px.x, 0.0), 0.0, 1.0)).rgb +
    texture(uTex, clamp(vUv - vec2(px.x, 0.0), 0.0, 1.0)).rgb +
    texture(uTex, clamp(vUv + vec2(0.0, px.y), 0.0, 1.0)).rgb +
    texture(uTex, clamp(vUv - vec2(0.0, px.y), 0.0, 1.0)).rgb
  ) * 0.25;
  vec3 sharp = c.rgb + (c.rgb - blur) * u_amount;
  fragColor = vec4(clamp01(sharp), c.a);
}
`,
};

export default effect;
