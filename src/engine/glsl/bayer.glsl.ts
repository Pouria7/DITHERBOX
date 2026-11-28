export const GLSL_BAYER = `
// Recursive bit-interleaved Bayer rank for 2x2 .. 16x16 matrices
int bayer2i(ivec2 p) {
  int x = p.x & 1;
  int y = p.y & 1;
  return ((x ^ y) << 1) | y;
}

int bayer4i(ivec2 p) {
  return (bayer2i(p & 1) << 2) | bayer2i(p >> 1);
}

int bayer8i(ivec2 p) {
  return (bayer2i(p & 1) << 4) | (bayer2i((p >> 1) & 1) << 2) | bayer2i(p >> 2);
}

int bayer16i(ivec2 p) {
  return (bayer2i(p & 1) << 6)
       | (bayer2i((p >> 1) & 1) << 4)
       | (bayer2i((p >> 2) & 1) << 2)
       | bayer2i(p >> 3);
}

// Returns normalized Bayer threshold in (0, 1)
float bayerValue(ivec2 px, int matrixSize) {
  if (matrixSize <= 2) {
    return (float(bayer2i(px)) + 0.5) / 4.0;
  } else if (matrixSize <= 4) {
    return (float(bayer4i(px)) + 0.5) / 16.0;
  } else if (matrixSize <= 8) {
    return (float(bayer8i(px)) + 0.5) / 64.0;
  }
  return (float(bayer16i(px)) + 0.5) / 256.0;
}
`;
