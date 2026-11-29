import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'pixelate',
  name: 'Pixelate / Mosaic',
  category: 'distortion',
  description: 'Quantizes sampling coordinates into crisp square or staggered brick mosaic tiles.',
  params: [
    { key: 'size', label: 'Cell Size', type: 'slider', default: 12, min: 2, max: 96, step: 1, unit: 'px', animatable: true },
    { key: 'brickOffset', label: 'Brick Stagger', type: 'checkbox', default: false },
    { key: 'gap', label: 'Tile Gap', type: 'slider', default: 0.0, min: 0.0, max: 0.3, step: 0.01 },
  ],
  fragmentShader: `
void main() {
  float s = max(u_size, 1.0);
  vec2 px = gl_FragCoord.xy / s;
  if (u_brickOffset == 1) {
    px.x += mod(floor(px.y), 2.0) * 0.5;
  }
  vec2 cell = floor(px);
  vec2 frac = fract(px) - 0.5;
  if (u_gap > 0.005 && max(abs(frac.x), abs(frac.y)) > 0.5 - u_gap) {
    fragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }
  vec2 samplePx = (cell + 0.5 - (u_brickOffset == 1 ? vec2(mod(cell.y, 2.0) * 0.5, 0.0) : vec2(0.0))) * s;
  fragColor = texture(uTex, clamp(samplePx / uResolution, vec2(0.0), vec2(1.0)));
}
`,
};

export default effect;
