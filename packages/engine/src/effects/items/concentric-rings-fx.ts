import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'concentric-rings-fx',
  name: 'Concentric Rings Overlay',
  category: 'pattern',
  usesTime: true,
  description: 'Overlays concentric rings or spiral interference modulated by source luminance.',
  params: [
    { key: 'center', label: 'Center', type: 'point', default: { x: 0.5, y: 0.5 } },
    { key: 'count', label: 'Ring Density', type: 'slider', default: 18, min: 2, max: 90, step: 1, animatable: true },
    { key: 'spiral', label: 'Spiral Twist', type: 'slider', default: 0, min: -6, max: 6, step: 0.2 },
    { key: 'lumaMod', label: 'Luminance Warp', type: 'slider', default: 0.35, min: 0.0, max: 2.0, step: 0.05 },
    { key: 'thickness', label: 'Line Duty', type: 'slider', default: 0.45, min: 0.05, max: 0.95, step: 0.01 },
    { key: 'speed', label: 'Pulse Speed', type: 'slider', default: 0, min: -3, max: 3, step: 0.05 },
    { key: 'ringColor', label: 'Ring Color', type: 'color', default: '#111111' },
    { key: 'mixAmount', label: 'Mix', type: 'slider', default: 0.7, min: 0.0, max: 1.0, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec4 src = texture(uTex, vUv);
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  vec2 d = p - c;
  float dist = length(d);
  float ang = atan(d.y, d.x);
  float lum = luma(src.rgb);
  float phase = dist * u_count + (ang / TAU) * u_spiral + lum * u_lumaMod - uTime * u_speed;
  float band = fract(phase);
  float fw = max(fwidth(phase), 0.03);
  float ring = 1.0 - smoothstep(u_thickness - fw, u_thickness + fw, abs(band - 0.5) * 2.0);
  vec3 outCol = mix(src.rgb, u_ringColor, ring * u_mixAmount);
  fragColor = vec4(outCol, src.a);
}
`,
};

export default effect;
