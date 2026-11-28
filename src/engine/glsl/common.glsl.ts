export const GLSL_HEADER = `#version 300 es
precision highp float;
precision highp int;
`;

export const FULLSCREEN_VERT_SHADER = `${GLSL_HEADER}
out vec2 vUv;

void main() {
  // Bufferless fullscreen triangle covering clip space [-1, 3] x [-1, 3]
  float x = float((gl_VertexID & 1) << 2) - 1.0;
  float y = float((gl_VertexID & 2) << 1) - 1.0;
  vUv = vec2(x, y) * 0.5 + 0.5;
  gl_Position = vec4(x, y, 0.0, 1.0);
}
`;

export const GLSL_COMMON = `
const float PI = 3.14159265359;
const float TAU = 6.28318530718;

float clamp01(float v) {
  return clamp(v, 0.0, 1.0);
}

vec3 clamp01(vec3 v) {
  return clamp(v, vec3(0.0), vec3(1.0));
}

mat2 rot2(float rad) {
  float c = cos(rad);
  float s = sin(rad);
  return mat2(c, -s, s, c);
}

vec2 aspectUv(vec2 uv, vec2 res) {
  float aspect = res.x / max(res.y, 1.0);
  return vec2((uv.x - 0.5) * aspect, uv.y - 0.5);
}

vec2 unAspectUv(vec2 p, vec2 res) {
  float aspect = res.x / max(res.y, 1.0);
  return vec2(p.x / aspect + 0.5, p.y + 0.5);
}

vec4 sampleClamp(sampler2D tex, vec2 uv) {
  if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
    return vec4(0.0);
  }
  return texture(tex, uv);
}
`;
