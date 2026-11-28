import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'emboss',
  name: 'Emboss Relief',
  category: 'blur-stylize',
  description: 'Directional sculpted relief bevel in grayscale or tinted source color.',
  params: [
    { key: 'strength', label: 'Depth', type: 'slider', default: 2.0, min: 0.2, max: 6.0, step: 0.1, animatable: true },
    { key: 'distance', label: 'Bevel Width', type: 'slider', default: 2.0, min: 0.5, max: 8.0, step: 0.25, unit: 'px' },
    { key: 'angle', label: 'Light Angle', type: 'angle', default: 135, animatable: true },
    { key: 'blendOriginal', label: 'Preserve Color', type: 'slider', default: 0.25, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 dir = vec2(cos(radians(u_angle)), sin(radians(u_angle))) * (u_distance / uResolution);
  float a = luma(texture(uTex, clamp(vUv - dir, vec2(0.0), vec2(1.0))).rgb);
  float b = luma(texture(uTex, clamp(vUv + dir, vec2(0.0), vec2(1.0))).rgb);
  float relief = clamp01(0.5 + (a - b) * u_strength);
  vec3 col = mix(vec3(relief), src.rgb * (0.4 + relief * 1.2), u_blendOriginal);
  fragColor = vec4(clamp01(col), src.a);
}
`,
};

export default effect;
