import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'truchet-fx',
  name: 'Truchet Maze Tiles',
  category: 'pattern',
  description: 'Generative Truchet quarter-circle maze overlay oriented by seed and source brightness.',
  params: [
    { key: 'scale', label: 'Tile Grid', type: 'slider', default: 14, min: 2, max: 64, step: 1 },
    { key: 'thickness', label: 'Stroke Width', type: 'slider', default: 0.18, min: 0.04, max: 0.48, step: 0.01 },
    { key: 'seed', label: 'Pattern Seed', type: 'slider', default: 3, min: 0, max: 100, step: 1 },
    { key: 'lumaFlip', label: 'Flip by Luminance', type: 'checkbox', default: true },
    { key: 'lineColor', label: 'Stroke Color', type: 'color', default: '#111111' },
    { key: 'mixAmount', label: 'Mix', type: 'slider', default: 0.8, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = aspectUv(vUv, uResolution) * u_scale;
  vec2 id = floor(p);
  vec2 f = fract(p);
  float rnd = hash12(id + vec2(u_seed * 13.7, u_seed * 5.9));
  if (u_lumaFlip == 1) {
    vec2 cellUv = clamp(unAspectUv((id + 0.5) / u_scale, uResolution), vec2(0.0), vec2(1.0));
    rnd = fract(rnd * 0.4 + luma(texture(uTex, cellUv).rgb));
  }
  if (rnd > 0.5) f.x = 1.0 - f.x;
  float d = min(abs(length(f) - 0.5), abs(length(f - vec2(1.0)) - 0.5));
  float aa = max(fwidth(p.x), 0.02);
  float mask = 1.0 - smoothstep(u_thickness * 0.5 - aa, u_thickness * 0.5 + aa, d);
  fragColor = vec4(mix(src.rgb, u_lineColor, mask * u_mixAmount), src.a);
}
`,
};

export default effect;
