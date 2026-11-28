import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'long-shadow',
  name: 'Long Shadow / Extrude',
  category: 'blur-stylize',
  description: 'Sweeping directional flat shadow or stepped 3D poster extrusion behind alpha shapes and text.',
  params: [
    { key: 'length', label: 'Extrude Length', type: 'slider', default: 48, min: 4, max: 220, step: 2, unit: 'px', animatable: true },
    { key: 'angle', label: 'Angle', type: 'angle', default: 45, animatable: true },
    { key: 'fade', label: 'Fade Tail', type: 'slider', default: 0.15, min: 0.0, max: 1.0, step: 0.02 },
    { key: 'color', label: 'Extrude Color', type: 'color', default: '#111111' },
  ],
  fragmentShader: `
void main() {
  vec4 fg = texture(uTex, vUv);
  vec2 dir = vec2(-cos(radians(u_angle)), sin(radians(u_angle))) / uResolution;

  float shadowAlpha = 0.0;
  const int STEPS = 32;
  for (int i = 1; i <= STEPS; i++) {
    float frac = float(i) / float(STEPS);
    vec2 sUv = vUv + dir * (frac * u_length);
    if (sUv.x < 0.0 || sUv.x > 1.0 || sUv.y < 0.0 || sUv.y > 1.0) continue;
    float a = texture(uTex, sUv).a * (1.0 - frac * u_fade);
    shadowAlpha = max(shadowAlpha, a);
  }

  float as = fg.a;
  float ad = shadowAlpha;
  float outA = as + ad * (1.0 - as);
  vec3 premul = fg.rgb * as + u_color * ad * (1.0 - as);
  vec3 outRgb = outA > 1e-4 ? (premul / outA) : vec3(0.0);
  fragColor = vec4(clamp01(outRgb), clamp01(outA));
}
`,
};

export default effect;
