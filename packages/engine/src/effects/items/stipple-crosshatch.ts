import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'stipple-crosshatch',
  name: 'Stipple / Crosshatch',
  category: 'dither',
  description: 'Engraved pen crosshatching and stipple shading layered by tonal density.',
  params: [
    {
      key: 'style',
      label: 'Technique',
      type: 'select',
      default: 0,
      options: [
        { label: '4-Pass Crosshatch', value: 0 },
        { label: 'Organic Stipple', value: 1 },
      ],
    },
    { key: 'density', label: 'Density', type: 'slider', default: 80, min: 16, max: 220, step: 2, animatable: true },
    { key: 'thickness', label: 'Line Weight', type: 'slider', default: 0.28, min: 0.08, max: 0.85, step: 0.02 },
    { key: 'angle', label: 'Angle', type: 'angle', default: 42 },
    { key: 'inkColor', label: 'Ink Color', type: 'color', default: '#111111' },
    { key: 'paperColor', label: 'Paper Color', type: 'color', default: '#ECE6D8' },
  ],
  fragmentShader: `
float hatchLine(vec2 p, float deg, float freq, float width) {
  vec2 rp = rot2(radians(deg)) * p * freq;
  float d = abs(fract(rp.y) - 0.5);
  float aa = max(fwidth(rp.y), 0.04);
  return 1.0 - smoothstep(width * 0.5 - aa, width * 0.5 + aa, d);
}

void main() {
  vec4 src = texture(uTex, vUv);
  if (src.a <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  float lum = luma(src.rgb);
  vec2 p = aspectUv(vUv, uResolution);
  float ink = 0.0;

  if (u_style == 0) {
    if (lum < 0.82) ink = max(ink, hatchLine(p, u_angle, u_density, u_thickness));
    if (lum < 0.62) ink = max(ink, hatchLine(p, u_angle + 90.0, u_density, u_thickness));
    if (lum < 0.42) ink = max(ink, hatchLine(p, u_angle + 45.0, u_density * 1.1, u_thickness * 0.95));
    if (lum < 0.22) ink = max(ink, hatchLine(p, u_angle - 45.0, u_density * 1.1, u_thickness * 0.95));
  } else {
    vec2 cell = p * u_density;
    vec2 id = floor(cell);
    vec2 f = fract(cell) - 0.5;
    vec2 rnd = hash22(id) - 0.5;
    float d = length(f - rnd * 0.65);
    float rad = clamp01(1.0 - lum) * u_thickness * 1.45;
    ink = 1.0 - smoothstep(rad - 0.08, rad + 0.08, d);
  }

  fragColor = vec4(mix(u_paperColor, u_inkColor, clamp01(ink)), src.a);
}
`,
};

export default effect;
