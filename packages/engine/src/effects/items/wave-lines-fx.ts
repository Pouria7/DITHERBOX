import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'wave-lines-fx',
  name: 'Rutt-Etra Wave Lines',
  category: 'pattern',
  usesTime: true,
  description: 'Oscilloscope scanlines displaced vertically by image luminance.',
  params: [
    { key: 'lines', label: 'Scan Lines', type: 'slider', default: 42, min: 8, max: 140, step: 1, animatable: true },
    { key: 'displacement', label: 'Luma Displacement', type: 'slider', default: 0.65, min: 0.0, max: 2.0, step: 0.02, animatable: true },
    { key: 'thickness', label: 'Line Thickness', type: 'slider', default: 0.28, min: 0.04, max: 0.85, step: 0.01 },
    { key: 'waveFreq', label: 'Ripple Freq', type: 'slider', default: 0, min: 0, max: 20, step: 0.5 },
    { key: 'speed', label: 'Wave Speed', type: 'slider', default: 0, min: -3, max: 3, step: 0.05 },
    { key: 'lineColor', label: 'Line Color', type: 'color', default: '#ECE6D8' },
    { key: 'bgColor', label: 'Background', type: 'color', default: '#111111' },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  float lum = luma(src.rgb);
  float ripple = sin(vUv.x * u_waveFreq * TAU + uTime * u_speed * TAU) * 0.18 * step(0.1, u_waveFreq);
  float yCoord = vUv.y * u_lines + (lum - 0.5) * u_displacement + ripple;
  float dist = abs(fract(yCoord) - 0.5);
  float aa = max(fwidth(yCoord), 0.03);
  float line = 1.0 - smoothstep(u_thickness * 0.5 - aa, u_thickness * 0.5 + aa, dist);
  fragColor = vec4(mix(u_bgColor, u_lineColor, line), src.a);
}
`,
};

export default effect;
