import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'vhs',
  name: 'VHS Tape Degradation',
  category: 'glitch',
  usesTime: true,
  description: 'Analog magnetic tape tracking bar, horizontal color bleed, wobble, and head-switching noise.',
  params: [
    { key: 'tracking', label: 'Tracking Tear', type: 'slider', default: 0.35, min: 0.0, max: 1.0, step: 0.02, animatable: true },
    { key: 'bleed', label: 'Chroma Bleed', type: 'slider', default: 0.55, min: 0.0, max: 1.5, step: 0.02 },
    { key: 'noise', label: 'Tape Static', type: 'slider', default: 0.2, min: 0.0, max: 0.8, step: 0.02 },
    { key: 'wobble', label: 'Line Wobble', type: 'slider', default: 0.35, min: 0.0, max: 1.0, step: 0.02 },
    { key: 'speed', label: 'Tape Speed', type: 'slider', default: 1.0, min: 0.0, max: 3.0, step: 0.05 },
  ],
  fragmentShader: `
void main() {
  float t = uTime * u_speed;
  float lineJitter = (hash12(vec2(floor(gl_FragCoord.y * 0.5), floor(t * 24.0))) - 0.5) * 0.006 * u_wobble;
  float barPos = fract(0.22 + t * 0.18);
  float barDist = abs(vUv.y - barPos);
  float trackingMask = smoothstep(0.08, 0.0, barDist) * u_tracking;
  float tearShift = sin(vUv.y * 90.0 + t * 18.0) * 0.025 * trackingMask;

  vec2 uv = vec2(vUv.x + lineJitter + tearShift, vUv.y);
  vec4 base = texture(uTex, clamp(uv, vec2(0.0), vec2(1.0)));

  // Horizontal chroma smear
  float smear = u_bleed * 10.0 / uResolution.x;
  vec3 cLeft = texture(uTex, clamp(uv - vec2(smear, 0.0), vec2(0.0), vec2(1.0))).rgb;
  vec3 cRight = texture(uTex, clamp(uv + vec2(smear * 0.6, 0.0), vec2(0.0), vec2(1.0))).rgb;
  float lum = luma(base.rgb);
  vec3 chromaMix = mix(base.rgb, (cLeft + cRight) * 0.5, 0.65 * clamp01(u_bleed));
  float mLum = max(luma(chromaMix), 1e-4);
  vec3 col = clamp01(chromaMix * (lum / mLum));

  // Tracking snow specks
  float snow = hash12(vec2(gl_FragCoord.x * 0.7, gl_FragCoord.y + floor(t * 30.0) * 17.0));
  float snowBit = step(1.0 - (u_noise * 0.12 + trackingMask * 0.25), snow);
  col = mix(col, vec3(0.95), snowBit);

  fragColor = vec4(col, base.a);
}
`,
};

export default effect;
