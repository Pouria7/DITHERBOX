export const GLSL_COLOR = `
float luma(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

vec3 rgb2hsv(vec3 c) {
  vec4 K = vec4(0.0, -1.0 / 3.0, 2.0 / 3.0, -1.0);
  vec4 p = mix(vec4(c.bg, K.wz), vec4(c.gb, K.xy), step(c.b, c.g));
  vec4 q = mix(vec4(p.xyw, c.r), vec4(c.r, p.yzx), step(p.x, c.r));
  float d = q.x - min(q.w, q.y);
  float e = 1e-6;
  return vec3(abs(q.z + (q.w - q.y) / (6.0 * d + e)), d / (q.x + e), q.x);
}

vec3 hsv2rgb(vec3 c) {
  vec4 K = vec4(1.0, 2.0 / 3.0, 1.0 / 3.0, 3.0);
  vec3 p = abs(fract(c.xxx + K.xyz) * 6.0 - K.www);
  return c.z * mix(K.xxx, clamp(p - K.xxx, 0.0, 1.0), c.y);
}

vec3 rgb2hsl(vec3 c) {
  float cMax = max(max(c.r, c.g), c.b);
  float cMin = min(min(c.r, c.g), c.b);
  float l = (cMax + cMin) * 0.5;
  float d = cMax - cMin;
  float s = 0.0;
  float h = 0.0;
  if (d > 1e-6) {
    s = d / (1.0 - abs(2.0 * l - 1.0) + 1e-6);
    if (cMax == c.r) {
      h = mod((c.g - c.b) / d + (c.g < c.b ? 6.0 : 0.0), 6.0);
    } else if (cMax == c.g) {
      h = (c.b - c.r) / d + 2.0;
    } else {
      h = (c.r - c.g) / d + 4.0;
    }
    h /= 6.0;
  }
  return vec3(h, s, l);
}

float hue2rgb(float p, float q, float t) {
  if (t < 0.0) t += 1.0;
  if (t > 1.0) t -= 1.0;
  if (t < 1.0 / 6.0) return p + (q - p) * 6.0 * t;
  if (t < 0.5) return q;
  if (t < 2.0 / 3.0) return p + (q - p) * (2.0 / 3.0 - t) * 6.0;
  return p;
}

vec3 hsl2rgb(vec3 hsl) {
  if (hsl.y <= 1e-5) {
    return vec3(hsl.z);
  }
  float q = hsl.z < 0.5 ? hsl.z * (1.0 + hsl.y) : hsl.z + hsl.y - hsl.z * hsl.y;
  float p = 2.0 * hsl.z - q;
  return vec3(
    hue2rgb(p, q, hsl.x + 1.0 / 3.0),
    hue2rgb(p, q, hsl.x),
    hue2rgb(p, q, hsl.x - 1.0 / 3.0)
  );
}

vec3 srgbToLinear(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(2.2));
}

vec3 linearToSrgb(vec3 c) {
  return pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));
}

vec4 rgb2cmyk(vec3 rgb) {
  float k = 1.0 - max(max(rgb.r, rgb.g), rgb.b);
  float invK = max(1.0 - k, 1e-5);
  float c = (1.0 - rgb.r - k) / invK;
  float m = (1.0 - rgb.g - k) / invK;
  float y = (1.0 - rgb.b - k) / invK;
  return clamp(vec4(c, m, y, k), 0.0, 1.0);
}

vec3 cmyk2rgb(vec4 cmyk) {
  float invK = 1.0 - cmyk.w;
  return clamp(vec3(
    (1.0 - cmyk.x) * invK,
    (1.0 - cmyk.y) * invK,
    (1.0 - cmyk.z) * invK
  ), 0.0, 1.0);
}
`;
