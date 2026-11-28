import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'radial-blur',
  name: 'Radial / Zoom Blur',
  category: 'blur-stylize',
  description: 'Zoom burst or spin blur centered on an interactive focal point.',
  params: [
    {
      key: 'mode',
      label: 'Blur Style',
      type: 'select',
      default: 0,
      options: [
        { label: 'Zoom Burst', value: 0 },
        { label: 'Rotary Spin', value: 1 },
      ],
    },
    { key: 'center', label: 'Focal Point', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'strength', label: 'Strength', type: 'slider', default: 0.18, min: 0.0, max: 0.8, step: 0.01, animatable: true },
  ],
  fragmentShader: `
void main() {
  vec2 d = vUv - u_center;
  vec4 accum = vec4(0.0);
  const int SAMPLES = 14;
  for (int i = 0; i < SAMPLES; i++) {
    float t = float(i) / float(SAMPLES - 1) - 0.5;
    vec2 uv;
    if (u_mode == 0) {
      uv = u_center + d * (1.0 - t * u_strength);
    } else {
      uv = u_center + rot2(t * u_strength * 1.4) * d;
    }
    vec4 s = sampleClamp(uTex, uv);
    accum.rgb += s.rgb * s.a;
    accum.a += s.a;
  }
  float outA = accum.a / float(SAMPLES);
  vec3 outRgb = outA > 1e-4 ? (accum.rgb / max(accum.a, 1e-4)) : vec3(0.0);
  fragColor = vec4(clamp01(outRgb), clamp01(outA));
}
`,
};

export default effect;
