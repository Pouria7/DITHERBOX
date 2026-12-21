import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'crt',
  name: 'CRT Monitor',
  category: 'glitch',
  usesTime: true,
  description: 'Barrel screen curvature, RGB aperture/slot phosphor mask, scanlines, phosphor glow, and edge vignette.',
  params: [
    { key: 'curvature', label: 'Screen Curve', type: 'slider', default: 0.16, min: 0.0, max: 0.6, step: 0.01 },
    { key: 'scanlineStrength', label: 'Scanlines', type: 'slider', default: 0.36, min: 0.0, max: 0.9, step: 0.02 },
    { key: 'maskStrength', label: 'Phosphor Grille', type: 'slider', default: 0.32, min: 0.0, max: 0.85, step: 0.02 },
    { key: 'vignette', label: 'Vignette', type: 'slider', default: 0.38, min: 0.0, max: 1.0, step: 0.02 },
    { key: 'bloom', label: 'Tube Glow', type: 'slider', default: 0.25, min: 0.0, max: 0.8, step: 0.02 },
  ],
  fragmentShader: `
void main() {
  vec2 dc = vUv * 2.0 - 1.0;
  vec2 offset = dc.yx / max(4.2 - u_curvature * 4.5, 0.8);
  vec2 curved = dc + dc * offset * offset;
  vec2 uv = curved * 0.5 + 0.5;

  // The areas outside the curve should be completely transparent, rather than black.
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    fragColor = vec4(0.0);
    return;
  }

  vec2 px = 1.0 / uResolution;
  vec4 tex = texture(uTex, uv);
  float alpha = tex.a;

  
  if (alpha <= 0.001) {
    fragColor = vec4(0.0);
    return;
  }

  vec3 col = tex.rgb;
  if (u_bloom > 0.005) {
    vec3 blur = (
      texture(uTex, clamp(uv + vec2(px.x * 2.0, 0.0), 0.0, 1.0)).rgb +
      texture(uTex, clamp(uv - vec2(px.x * 2.0, 0.0), 0.0, 1.0)).rgb +
      texture(uTex, clamp(uv + vec2(0.0, px.y * 2.0), 0.0, 1.0)).rgb +
      texture(uTex, clamp(uv - vec2(0.0, px.y * 2.0), 0.0, 1.0)).rgb
    ) * 0.25;
    col += blur * u_bloom * 0.6;
  }

  // Scanlines
  float scan = 0.5 + 0.5 * sin(uv.y * uResolution.y * 1.4);
  col *= 1.0 - u_scanlineStrength * (1.0 - scan);

  // Aperture grille subpixel RGB stripes
  int sub = int(mod(gl_FragCoord.x, 3.0));
  vec3 grille = sub == 0 ? vec3(1.15, 0.78, 0.78) : (sub == 1 ? vec3(0.78, 1.15, 0.78) : vec3(0.78, 0.78, 1.15));
  col *= mix(vec3(1.0), grille, u_maskStrength);

  // Bezel vignette
  float vig = clamp01(1.0 - dot(dc * 0.65, dc * 0.65) * u_vignette * 1.4);
  col *= vig;

  // Keep main alpha
  fragColor = vec4(clamp01(col), alpha);
}
`,
};

export default effect;
