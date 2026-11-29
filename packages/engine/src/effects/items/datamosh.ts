import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'datamosh',
  name: 'Datamosh Block Shift',
  category: 'glitch',
  usesTime: true,
  description: 'Simulates corrupted P-frame macroblocks with directional vector dragging and chroma quantization.',
  params: [
    { key: 'blockSize', label: 'Macroblock', type: 'slider', default: 28, min: 8, max: 96, step: 2, unit: 'px' },
    { key: 'intensity', label: 'Corruption', type: 'slider', default: 0.45, min: 0.0, max: 1.0, step: 0.02, animatable: true },
    { key: 'displacement', label: 'Motion Drag', type: 'slider', default: 0.08, min: 0.0, max: 0.35, step: 0.005 },
    { key: 'seed', label: 'Seed', type: 'slider', default: 5, min: 0, max: 100, step: 1 },
    { key: 'speed', label: 'Glitch Rate', type: 'slider', default: 0, min: 0, max: 4, step: 0.1 },
  ],
  fragmentShader: `
void main() {
  float bs = max(u_blockSize, 4.0);
  vec2 block = floor(gl_FragCoord.xy / bs);
  float t = floor(uTime * u_speed * 4.0);
  float rnd = hash12(block + vec2(u_seed * 7.3, t * 1.9));
  vec4 src = texture(uTex, vUv);

  if (rnd > 1.0 - u_intensity) {
    vec2 motion = (hash22(block * 1.7 + vec2(u_seed, t)) - 0.5) * u_displacement * 2.0;
    vec2 mUv = clamp(vUv + motion, vec2(0.0), vec2(1.0));
    vec4 mosh = texture(uTex, mUv);
    if (hash12(block + 91.2) > 0.72) {
      // Luma-chroma swap artifact
      mosh.rgb = vec3(mosh.g, mosh.b, mosh.r);
    }
    fragColor = vec4(mosh.rgb, max(src.a, mosh.a));
    return;
  }
  fragColor = src;
}
`,
};

export default effect;
