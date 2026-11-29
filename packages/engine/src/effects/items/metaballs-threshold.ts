import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'metaballs-threshold',
  name: 'Metaballs / Gooey Blob',
  category: 'distortion',
  usesTime: true,
  description: 'Blends local luminance with drifting organic metaballs and sharpens into gooey vector contours.',
  params: [
    { key: 'blobStrength', label: 'Blob Merge', type: 'slider', default: 0.65, min: 0.0, max: 1.5, step: 0.02, animatable: true },
    { key: 'threshold', label: 'Contour Cut', type: 'slider', default: 0.52, min: 0.1, max: 0.9, step: 0.01, animatable: true },
    { key: 'softness', label: 'Edge Softness', type: 'slider', default: 0.03, min: 0.002, max: 0.2, step: 0.002 },
    { key: 'speed', label: 'Orbit Speed', type: 'slider', default: 0.5, min: 0, max: 3, step: 0.05 },
    { key: 'inkColor', label: 'Blob Color', type: 'color', default: '#FF5CC8' },
    { key: 'bgColor', label: 'Outside Color', type: 'color', default: '#111111' },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = aspectUv(vUv, uResolution);
  float t = uTime * u_speed;

  float field = 0.0;
  for (int i = 0; i < 6; i++) {
    float fi = float(i);
    vec2 bp = vec2(
      sin(t * (0.7 + fi * 0.13) + fi * 2.1) * 0.28,
      cos(t * (0.6 + fi * 0.17) + fi * 1.4) * 0.28
    );
    float d = length(p - bp);
    field += 0.018 / max(d * d + 0.01, 0.001);
  }

  float lum = luma(src.rgb);
  float combined = mix(lum, clamp01(field * 0.35 + lum * 0.55), clamp01(u_blobStrength));
  float mask = smoothstep(u_threshold - u_softness, u_threshold + u_softness, combined);
  fragColor = vec4(mix(u_bgColor, u_inkColor, mask), src.a);
}
`,
};

export default effect;
