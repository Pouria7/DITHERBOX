import { GLSL_COMMON, GLSL_HEADER } from './common.glsl';

/**
 * Crisp anti-aliased 2D SDF fragment shader for ShapeLayer (rect, ellipse, line, polygon, star).
 * Uses screen-space fwidth() for resolution-independent razor-sharp edges.
 */
export const SHAPE_FRAGMENT_SHADER = `${GLSL_HEADER}
in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform int uShapeKind;      // 0=rect, 1=ellipse, 2=line, 3=polygon, 4=star
uniform vec2 uSize;          // width, height in normalized aspectUv units
uniform float uCornerRadius; // pixels
uniform float uStrokeWidth;  // pixels
uniform int uSides;          // polygon/star point count
uniform float uInnerRadius;  // 0.1..0.95 for star
uniform vec3 uFillColor;
uniform vec3 uStrokeColor;

${GLSL_COMMON}

float sdRoundedBox(vec2 p, vec2 b, float r) {
  vec2 q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.0) + length(max(q, 0.0)) - r;
}

float sdEllipse(vec2 p, vec2 ab) {
  vec2 q = p / max(ab, vec2(1e-4));
  float d = (length(q) - 1.0) * min(ab.x, ab.y);
  return d;
}

float sdSegment(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(dot(ba, ba), 1e-6), 0.0, 1.0);
  return length(pa - ba * h);
}

float sdPolygon(vec2 p, float r, int n) {
  float fn  = float(max(n, 3));
  float an  = PI / fn;
  float acs = cos(an);
  float asn = sin(an);
  vec2  nrm = vec2(acs, asn);    // outward normal of the near edge
  vec2  dir = vec2(-asn, acs);   // unit vector along that edge

  // Fold into the wedge [0, an] around +x (rotation + mirror symmetry)
  float bn = mod(atan(p.x, p.y), 2.0 * an) - an;
  vec2  q  = length(p) * vec2(cos(bn), abs(sin(bn)));

  // In this wedge the boundary is the half-edge from V = (r,0) to the midpoint.
  vec2  w = q - vec2(r, 0.0);
  float s = dot(w, dir);         // position along edge, measured from V
  w -= max(s, 0.0) * dir;        // clamp the projection at the vertex V
  float u = dot(w, nrm);         // signed distance to the edge line

  return length(w) * sign(u);
}

float sdStar(vec2 p, float r, int n, float innerRatio) {
  float fn = float(max(n, 3));
  float an = PI / fn;
  float m = clamp(innerRatio, 0.1, 0.95);
  vec2 acs = vec2(cos(an), sin(an));
  float a = atan(p.x, p.y);
  float bn = mod(a, 2.0 * an) - an;
  vec2 q = length(p) * vec2(cos(bn), abs(sin(bn)));
  vec2 p1 = r * vec2(1.0, 0.0);
  vec2 p2 = r * m * acs;
  vec2 e = p2 - p1;
  vec2 w = q - p1;
  float h = clamp(dot(w, e) / max(dot(e, e), 1e-6), 0.0, 1.0);
  vec2 d = w - e * h;
  float s = sign(w.x * e.y - w.y * e.x);
  return length(d) * s;
}

void main() {
  vec2 pxPos = (vUv - 0.5) * uResolution;
  vec2 halfSize = max(uSize * 0.5, vec2(1.0));
  float d = 1e4;

  if (uShapeKind == 0) {
    float r = min(uCornerRadius, min(halfSize.x, halfSize.y));
    d = sdRoundedBox(pxPos, halfSize, r);
  } else if (uShapeKind == 1) {
    d = sdEllipse(pxPos, halfSize);
  } else if (uShapeKind == 2) {
    vec2 a = vec2(-halfSize.x, 0.0);
    vec2 b = vec2(halfSize.x, 0.0);
    d = sdSegment(pxPos, a, b) - max(uStrokeWidth * 0.5, 2.0);
    float aa = max(fwidth(d), 0.75);
    float alpha = 1.0 - smoothstep(-aa, aa, d);
    fragColor = vec4(uFillColor, alpha);
    return;
  } else if (uShapeKind == 3) {
    float rad = min(halfSize.x, halfSize.y);
    // Anisotropic scale support
    vec2 scaled = pxPos * vec2(rad / halfSize.x, rad / halfSize.y);
    d = sdPolygon(scaled, rad, uSides);
  } else {
    float rad = min(halfSize.x, halfSize.y);
    vec2 scaled = pxPos * vec2(rad / halfSize.x, rad / halfSize.y);
    d = sdStar(scaled, rad, uSides, uInnerRadius);
  }

  float aa = max(fwidth(d), 0.75);
  float fillAlpha = 1.0 - smoothstep(-aa, aa, d);

  if (uStrokeWidth > 0.1) {
    float strokeHalf = uStrokeWidth * 0.5;
    float strokeD = abs(d) - strokeHalf;
    float strokeAlpha = 1.0 - smoothstep(-aa, aa, strokeD);
    float outA = max(fillAlpha, strokeAlpha);
    vec3 col = mix(uFillColor, uStrokeColor, clamp(strokeAlpha / max(outA, 1e-4), 0.0, 1.0));
    fragColor = vec4(col, outA);
  } else {
    fragColor = vec4(uFillColor, fillAlpha);
  }
}
`;
