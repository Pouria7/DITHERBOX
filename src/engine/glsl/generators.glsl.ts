import { buildFragmentShaderSource } from '../../effects/uniformBinder';
import { GENERATOR_META } from '../../layers/generatorSchema';
import type { GeneratorKind } from '../../types/project';

const GENERATOR_BODIES: Record<GeneratorKind, string> = {
  solid: `
void main() {
  fragColor = vec4(u_color, 1.0);
}
`,
  'linear-gradient': `
void main() {
  float rad = radians(u_angle);
  vec2 dir = vec2(cos(rad), -sin(rad));
  vec2 p = aspectUv(vUv, uResolution);
  float proj = dot(p, dir) + 0.5;
  float t = proj * u_repeat;
  if (u_mirror == 1) {
    t = abs(mod(t, 2.0) - 1.0);
  } else {
    t = clamp01(u_repeat > 1.01 ? fract(t) : t);
  }
  vec3 col = texture(u_gradient, vec2(t, 0.5)).rgb;
  fragColor = vec4(col, 1.0);
}
`,
  'radial-gradient': `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  float d = length(p - c) / max(u_radius, 0.01);
  vec3 col = texture(u_gradient, vec2(clamp01(d), 0.5)).rgb;
  fragColor = vec4(col, 1.0);
}
`,
  'conic-gradient': `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  vec2 d = p - c;
  float ang = atan(d.y, d.x) + radians(u_angle);
  float t = fract((ang / TAU + 0.5) * u_repeat);
  vec3 col = texture(u_gradient, vec2(t, 0.5)).rgb;
  fragColor = vec4(col, 1.0);
}
`,
  'spiral-gradient': `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  vec2 d = p - c;
  float r = length(d);
  float ang = atan(d.y, d.x);
  float t = fract((ang / TAU) * u_arms + r * u_twist - uTime * u_speed);
  vec3 col = texture(u_gradient, vec2(t, 0.5)).rgb;
  fragColor = vec4(col, 1.0);
}
`,
  noise: `
void main() {
  vec2 p = aspectUv(vUv, uResolution) * u_scale + vec2(u_seed * 13.7, u_seed * 7.3) + vec2(uTime * u_speed * 0.4, -uTime * u_speed * 0.25);
  float n = 0.5;
  int oct = int(u_octaves);
  if (u_noiseType == 0) {
    n = fbm(p, oct);
  } else if (u_noiseType == 1) {
    n = ridgedFbm(p, oct);
  } else if (u_noiseType == 2) {
    n = perlinNoise(p);
  } else {
    n = valueNoise(p);
  }
  n = clamp01((n - 0.5) * u_contrast + 0.5);
  fragColor = vec4(mix(u_colorA, u_colorB, n), 1.0);
}
`,
  stripes: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 rp = rot2(radians(u_angle)) * p;
  float v = fract(rp.x * u_frequency + 0.5);
  float fw = max(fwidth(rp.x * u_frequency), 0.002);
  float edge = max(u_softness * 0.5, fw);
  float mask = smoothstep(u_duty - edge, u_duty + edge, v);
  if (u_softness <= 0.01) {
    float a = smoothstep(0.0, fw, v) * (1.0 - smoothstep(u_duty - fw, u_duty + fw, v));
    mask = 1.0 - a;
  }
  fragColor = vec4(mix(u_colorA, u_colorB, mask), 1.0);
}
`,
  checker: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 rp = rot2(radians(u_angle)) * p * u_scale;
  vec2 f = floor(rp);
  float m = mod(f.x + f.y, 2.0);
  fragColor = vec4(mix(u_colorA, u_colorB, m), 1.0);
}
`,
  grid: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 rp = rot2(radians(u_angle)) * p * u_scale;
  vec2 cell = abs(fract(rp) - 0.5);
  float d = min(cell.x, cell.y);
  float fw = max(fwidth(rp.x), 0.002);
  float line = 1.0 - smoothstep(u_thickness * 0.5 - fw, u_thickness * 0.5 + fw, d);
  fragColor = vec4(mix(u_bgColor, u_lineColor, line), 1.0);
}
`,
  dots: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 rp = rot2(radians(u_angle)) * p * u_scale;
  if (u_stagger == 1) {
    float row = floor(rp.y);
    rp.x += mod(row, 2.0) * 0.5;
  }
  vec2 cell = fract(rp) - 0.5;
  float d = length(cell);
  float fw = max(fwidth(d), 0.003);
  float dotMask = 1.0 - smoothstep(u_radius - fw, u_radius + fw, d);
  fragColor = vec4(mix(u_bgColor, u_dotColor, dotMask), 1.0);
}
`,
  rings: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 c = aspectUv(u_center, uResolution);
  float dist = length(p - c);
  float phase = dist * u_count * TAU - uTime * u_speed * TAU;
  float wave = cos(phase) * 0.5 + 0.5;
  float ring = smoothstep(0.5 - u_softness * 0.49, 0.5 + u_softness * 0.49, wave);
  // Radial envelope so rings fade smoothly into field color toward outer canvas edges
  float envelope = clamp01(1.0 - pow(clamp01(dist * 1.45), max(1.0 / max(u_falloff, 0.05), 0.4)));
  if (u_falloff <= 0.01) envelope = 1.0;
  float inkAmt = (1.0 - ring) * envelope;
  fragColor = vec4(mix(u_colorB, u_colorA, inkAmt), 1.0);
}
`,
  waves: `
void main() {
  vec2 p = aspectUv(vUv, uResolution);
  vec2 rp = rot2(radians(u_angle)) * p;
  float yOffset = sin(rp.x * u_frequency * TAU + uTime * u_speed * TAU) * u_amplitude;
  float v = fract((rp.y + yOffset) * u_lines);
  float d = abs(v - 0.5);
  float fw = max(fwidth((rp.y + yOffset) * u_lines), 0.004);
  float line = 1.0 - smoothstep(u_thickness * 0.5 - fw, u_thickness * 0.5 + fw, d);
  fragColor = vec4(mix(u_bgColor, u_lineColor, line), 1.0);
}
`,
  truchet: `
void main() {
  vec2 p = aspectUv(vUv, uResolution) * u_scale;
  vec2 id = floor(p);
  vec2 f = fract(p);
  float rnd = hash12(id + vec2(u_seed * 17.1, u_seed * 5.3));
  if (rnd > 0.5) f.x = 1.0 - f.x;
  float d1 = abs(length(f) - 0.5);
  float d2 = abs(length(f - vec2(1.0)) - 0.5);
  float d = min(d1, d2);
  float fw = max(fwidth(p.x), 0.005);
  float line = 1.0 - smoothstep(u_thickness * 0.5 - fw, u_thickness * 0.5 + fw, d);
  fragColor = vec4(mix(u_bgColor, u_lineColor, line), 1.0);
}
`,
  voronoi: `
void main() {
  vec2 p = aspectUv(vUv, uResolution) * u_scale;
  vec3 vor = voronoi(p + vec2(sin(uTime * u_speed) * 0.25, cos(uTime * u_speed) * 0.25), u_jitter);
  float val = 0.0;
  if (u_mode == 0) {
    val = clamp01(vor.x);
  } else if (u_mode == 1) {
    val = 1.0 - smoothstep(0.02, 0.08, vor.y);
  } else {
    val = vor.z;
  }
  fragColor = vec4(mix(u_colorA, u_colorB, val), 1.0);
}
`,
  plasma: `
void main() {
  vec2 p = aspectUv(vUv, uResolution) * u_scale;
  float t = uTime * u_speed;
  float v = sin(p.x + t)
          + sin(p.y * u_complexity * 0.5 + t * 0.7)
          + sin((p.x + p.y) * 0.8 - t * 0.5)
          + sin(length(p) * u_complexity + t * 1.1);
  float norm = clamp01(v * 0.125 + 0.5);
  vec3 col = texture(u_gradient, vec2(norm, 0.5)).rgb;
  fragColor = vec4(col, 1.0);
}
`,
  'flow-field': `
void main() {
  vec2 p = aspectUv(vUv, uResolution) * u_scale + vec2(u_seed * 11.3, u_seed * 3.7);
  float t = uTime * u_speed * 0.3;
  vec2 q = vec2(fbm(p + vec2(t, 0.0), 3), fbm(p + vec2(5.2, 1.3 - t), 3));
  float f = fbm(p + q * 2.4, 4);
  float band = fract(f * u_density);
  float d = abs(band - 0.5);
  float fw = max(fwidth(f * u_density), 0.015);
  float line = 1.0 - smoothstep(u_thickness * 0.5 - fw, u_thickness * 0.5 + fw, d);
  fragColor = vec4(mix(u_bgColor, u_lineColor, line), 1.0);
}
`,
};

const SHADER_CACHE = new Map<GeneratorKind, string>();

export function getGeneratorFragmentShader(kind: GeneratorKind): string {
  const cached = SHADER_CACHE.get(kind);
  if (cached) return cached;
  const meta = GENERATOR_META[kind];
  const src = buildFragmentShaderSource(meta.params, GENERATOR_BODIES[kind]);
  SHADER_CACHE.set(kind, src);
  return src;
}
