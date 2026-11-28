import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'curves',
  name: 'Tone Curves',
  category: 'color',
  description: 'Parametric tonal S-curve across shadows, midtones, highlights, and channel lift.',
  params: [
    { key: 'shadows', label: 'Shadows', type: 'slider', default: 0.0, min: -0.5, max: 0.5, step: 0.01 },
    { key: 'midtones', label: 'Midtones', type: 'slider', default: 0.0, min: -0.5, max: 0.5, step: 0.01, animatable: true },
    { key: 'highlights', label: 'Highlights', type: 'slider', default: 0.0, min: -0.5, max: 0.5, step: 0.01 },
    { key: 'sCurve', label: 'S-Curve Punch', type: 'slider', default: 0.15, min: -0.5, max: 1.0, step: 0.02 },
    { key: 'redBias', label: 'Red Bias', type: 'slider', default: 0.0, min: -0.3, max: 0.3, step: 0.01 },
    { key: 'blueBias', label: 'Blue Bias', type: 'slider', default: 0.0, min: -0.3, max: 0.3, step: 0.01 },
  ],
  fragmentShader: `
float evalCurve(float x) {
  float wSh = (1.0 - x) * (1.0 - x);
  float wMid = 4.0 * x * (1.0 - x);
  float wHi = x * x;
  float y = x + u_shadows * wSh * 0.5 + u_midtones * wMid * 0.5 + u_highlights * wHi * 0.5;
  float s = y * y * (3.0 - 2.0 * y);
  return clamp01(mix(y, s, u_sCurve));
}

void main() {
  vec4 src = texture(uTex, vUv);
  vec3 c = vec3(
    evalCurve(clamp01(src.r + u_redBias)),
    evalCurve(src.g),
    evalCurve(clamp01(src.b + u_blueBias))
  );
  fragColor = vec4(c, src.a);
}
`,
};

export default effect;
