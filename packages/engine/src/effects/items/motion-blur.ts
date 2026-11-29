import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'motion-blur',
  name: 'Directional / Motion Blur',
  category: 'blur-stylize',
  description: 'Streaks the image smoothly along any directional angle.',
  params: [
    { key: 'distance', label: 'Streak Length', type: 'slider', default: 24, min: 0, max: 120, step: 1, unit: 'px', animatable: true },
    { key: 'angle', label: 'Direction', type: 'angle', default: 0, animatable: true },
  ],
  fragmentShader: `
void main() {
  vec2 dir = vec2(cos(radians(u_angle)), sin(radians(u_angle))) * (u_distance / 14.0) / uResolution;
  vec4 accum = vec4(0.0);
  for (int i = -7; i <= 7; i++) {
    vec2 uv = clamp(vUv + dir * float(i), vec2(0.0), vec2(1.0));
    vec4 s = texture(uTex, uv);
    accum.rgb += s.rgb * s.a;
    accum.a += s.a;
  }
  float outA = accum.a / 15.0;
  vec3 outRgb = outA > 1e-4 ? (accum.rgb / max(accum.a, 1e-4)) : vec3(0.0);
  fragColor = vec4(clamp01(outRgb), clamp01(outA));
}
`,
};

export default effect;
