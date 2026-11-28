export const GLSL_BLEND = `
float blendLum(vec3 c) {
  return 0.3 * c.r + 0.59 * c.g + 0.11 * c.b;
}

vec3 blendClipColor(vec3 c) {
  float l = blendLum(c);
  float n = min(min(c.r, c.g), c.b);
  float x = max(max(c.r, c.g), c.b);
  if (n < 0.0) c = l + ((c - l) * l) / max(l - n, 1e-5);
  if (x > 1.0) c = l + ((c - l) * (1.0 - l)) / max(x - l, 1e-5);
  return c;
}

vec3 blendSetLum(vec3 c, float l) {
  float d = l - blendLum(c);
  return blendClipColor(c + d);
}

float blendSat(vec3 c) {
  return max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
}

vec3 blendSetSat(vec3 c, float s) {
  float minC = min(min(c.r, c.g), c.b);
  float maxC = max(max(c.r, c.g), c.b);
  if (maxC <= minC) return vec3(0.0);
  return (c - minC) * (s / (maxC - minC));
}

float softLightChannel(float b, float s) {
  if (s <= 0.5) {
    return b - (1.0 - 2.0 * s) * b * (1.0 - b);
  }
  float d = (b <= 0.25) ? ((16.0 * b - 12.0) * b + 4.0) * b : sqrt(b);
  return b + (2.0 * s - 1.0) * (d - b);
}

vec3 applyBlendColor(vec3 dst, vec3 src, int mode) {
  if (mode == 0) return src; // normal
  if (mode == 1) return dst * src; // multiply
  if (mode == 2) return 1.0 - (1.0 - dst) * (1.0 - src); // screen
  if (mode == 3) { // overlay
    return mix(2.0 * dst * src, 1.0 - 2.0 * (1.0 - dst) * (1.0 - src), step(0.5, dst));
  }
  if (mode == 4) return min(dst + src, vec3(1.0)); // add
  if (mode == 5) return min(dst, src); // darken
  if (mode == 6) return max(dst, src); // lighten
  if (mode == 7) { // color-dodge
    return vec3(
      src.r >= 1.0 ? 1.0 : min(1.0, dst.r / max(1.0 - src.r, 1e-4)),
      src.g >= 1.0 ? 1.0 : min(1.0, dst.g / max(1.0 - src.g, 1e-4)),
      src.b >= 1.0 ? 1.0 : min(1.0, dst.b / max(1.0 - src.b, 1e-4))
    );
  }
  if (mode == 8) { // color-burn
    return vec3(
      src.r <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - dst.r) / max(src.r, 1e-4)),
      src.g <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - dst.g) / max(src.g, 1e-4)),
      src.b <= 0.0 ? 0.0 : 1.0 - min(1.0, (1.0 - dst.b) / max(src.b, 1e-4))
    );
  }
  if (mode == 9) { // hard-light
    return mix(2.0 * dst * src, 1.0 - 2.0 * (1.0 - dst) * (1.0 - src), step(0.5, src));
  }
  if (mode == 10) { // soft-light
    return vec3(
      softLightChannel(dst.r, src.r),
      softLightChannel(dst.g, src.g),
      softLightChannel(dst.b, src.b)
    );
  }
  if (mode == 11) return abs(dst - src); // difference
  if (mode == 12) return dst + src - 2.0 * dst * src; // exclusion
  if (mode == 13) return blendSetLum(blendSetSat(src, blendSat(dst)), blendLum(dst)); // hue
  if (mode == 14) return blendSetLum(blendSetSat(dst, blendSat(src)), blendLum(dst)); // saturation
  if (mode == 15) return blendSetLum(src, blendLum(dst)); // color
  if (mode == 16) return blendSetLum(dst, blendLum(src)); // luminosity
  return src;
}

// W3C Porter-Duff separable/non-separable straight-alpha compositing
vec4 compositeOver(vec4 dst, vec4 src, float opacity, int mode) {
  float as = clamp(src.a * opacity, 0.0, 1.0);
  if (as <= 0.0) return dst;
  float ad = clamp(dst.a, 0.0, 1.0);
  vec3 cs = clamp(src.rgb, 0.0, 1.0);
  vec3 cd = clamp(dst.rgb, 0.0, 1.0);
  vec3 blended = applyBlendColor(cd, cs, mode);
  float outA = as + ad * (1.0 - as);
  vec3 premul = as * (1.0 - ad) * cs + as * ad * blended + (1.0 - as) * ad * cd;
  return vec4(premul / max(outA, 1e-5), outA);
}
`;
