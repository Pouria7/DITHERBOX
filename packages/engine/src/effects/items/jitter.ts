import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'jitter',
  name: 'Spatial Jitter',
  category: 'distortion',
  usesTime: true,
  description: 'Scatters pixel or block samples locally for rough tactile print-ink chatter.',
  params: [
    { key: 'radius', label: 'Jitter Radius', type: 'slider', default: 6, min: 0, max: 40, step: 0.5, unit: 'px', animatable: true },
    { key: 'blockSize', label: 'Block Size', type: 'slider', default: 1, min: 1, max: 24, step: 1, unit: 'px' },
    { key: 'animate', label: 'Animate', type: 'checkbox', default: false },
  ],
  fragmentShader: `
void main() {
  float b = max(u_blockSize, 1.0);
  vec2 cell = floor(gl_FragCoord.xy / b);
  float t = u_animate == 1 ? floor(uTime * 12.0) : 0.0;
  vec2 rnd = hash22(cell + vec2(t * 7.1, t * 3.3)) * 2.0 - 1.0;
  vec2 uvOut = vUv + (rnd * u_radius) / uResolution;
  fragColor = texture(uTex, clamp(uvOut, vec2(0.0), vec2(1.0)));
}
`,
};

export default effect;
