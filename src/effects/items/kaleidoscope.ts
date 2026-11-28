import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'kaleidoscope',
  name: 'Kaleidoscope',
  category: 'distortion',
  description: 'Mirrors radial wedges around a center point into symmetric mandala patterns.',
  params: [
    { key: 'center', label: 'Center', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'segments', label: 'Segments', type: 'slider', default: 8, min: 2, max: 24, step: 1, animatable: true },
    { key: 'angle', label: 'Rotation', type: 'angle', default: 0, animatable: true },
    { key: 'zoom', label: 'Zoom', type: 'slider', default: 1.0, min: 0.3, max: 3.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  vec2 d = p - c;
  float r = length(d) / max(u_zoom, 0.1);
  float seg = max(u_segments, 2.0);
  float wedge = TAU / seg;
  float a = atan(d.y, d.x) + radians(u_angle);
  a = mod(a, wedge);
  if (a > wedge * 0.5) a = wedge - a;
  vec2 mapped = c + vec2(cos(a), sin(a)) * r;
  fragColor = texture(uTex, clamp(unAspectUv(mapped, uResolution), vec2(0.0), vec2(1.0)));
}
`,
};

export default effect;
