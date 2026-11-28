import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'voronoi-fx',
  name: 'Voronoi / Stained Glass',
  category: 'pattern',
  usesTime: true,
  description: 'Cellular Voronoi mosaic or cracked edge overlay.',
  params: [
    { key: 'scale', label: 'Cell Scale', type: 'slider', default: 14, min: 2, max: 80, step: 1, animatable: true },
    { key: 'jitter', label: 'Jitter', type: 'slider', default: 0.9, min: 0.0, max: 1.0, step: 0.02 },
    {
      key: 'mode',
      label: 'Render Mode',
      type: 'select',
      default: 0,
      options: [
        { label: 'Stained Glass Mosaic', value: 0 },
        { label: 'Cell Wireframe', value: 1 },
        { label: 'Cell Shading', value: 2 },
      ],
    },
    { key: 'edgeWidth', label: 'Edge Thickness', type: 'slider', default: 0.06, min: 0.01, max: 0.25, step: 0.01 },
    { key: 'edgeColor', label: 'Edge Color', type: 'color', default: '#111111' },
    { key: 'speed', label: 'Animate Speed', type: 'slider', default: 0, min: 0, max: 2, step: 0.05 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = aspectUv(vUv, uResolution) * u_scale;
  vec3 vor = voronoi(p + vec2(sin(uTime * u_speed), cos(uTime * u_speed)) * 0.2, u_jitter);
  float edge = 1.0 - smoothstep(u_edgeWidth * 0.5, u_edgeWidth, vor.y);

  vec3 outCol = src.rgb;
  if (u_mode == 0) {
    vec2 cellCenter = unAspectUv((floor(p) + 0.5) / u_scale, uResolution);
    vec3 cellCol = texture(uTex, clamp(cellCenter, vec2(0.0), vec2(1.0))).rgb;
    outCol = mix(cellCol, u_edgeColor, edge);
  } else if (u_mode == 1) {
    outCol = mix(src.rgb, u_edgeColor, edge);
  } else {
    outCol = mix(src.rgb * (1.0 - vor.x * 0.5), u_edgeColor, edge * 0.7);
  }

  fragColor = vec4(outCol, src.a);
}
`,
};

export default effect;
