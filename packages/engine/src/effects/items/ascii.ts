import type { EffectDefinition } from '../types';

const effect: EffectDefinition = {
  id: 'ascii',
  name: 'ASCII Character Matrix',
  category: 'glitch',
  description: 'Maps pixel brightness to procedural 5×7 bitmap characters with selectable charsets and phosphor tinting.',
  params: [
    { key: 'cellSize', label: 'Char Size', type: 'slider', default: 10, min: 5, max: 32, step: 1, unit: 'px', animatable: true },
    {
      key: 'charset',
      label: 'Character Set',
      type: 'select',
      default: 0,
      options: [
        { label: 'Classic ( .:-=+*#%@ )', value: 0 },
        { label: 'Block Shades', value: 1 },
        { label: 'Matrix Binary / Hex', value: 2 },
        { label: 'Geometric Dots', value: 3 },
      ],
    },
    {
      key: 'colorMode',
      label: 'Color Mode',
      type: 'select',
      default: 1,
      options: [
        { label: 'Original Color', value: 0 },
        { label: 'Phosphor Monochrome', value: 1 },
        { label: 'Inverted Paper', value: 2 },
      ],
    },
    { key: 'contrast', label: 'Contrast', type: 'slider', default: 1.2, min: 0.4, max: 2.5, step: 0.05 },
    { key: 'fgColor', label: 'Glyph Color', type: 'color', default: '#6AFF9B' },
    { key: 'bgColor', label: 'Cell Bg', type: 'color', default: '#041208' },
  ],
  fragmentShader: `
// 5x7 bitmap glyph encoded as two 20-bit integers (hi: rows 0..3, lo: rows 4..6)
float sampleGlyph5x7(int hi, int lo, ivec2 g) {
  if (g.x < 0 || g.x > 4 || g.y < 0 || g.y > 6) return 0.0;
  int rowBits = 0;
  if (g.y < 4) {
    rowBits = (hi >> ((3 - g.y) * 5)) & 31;
  } else {
    rowBits = (lo >> ((6 - g.y) * 5)) & 31;
  }
  return float((rowBits >> (4 - g.x)) & 1);
}

float drawAsciiIdx(int idx, ivec2 g) {
  // 0:' ' 1:'.' 2:':' 3:'-' 4:'=' 5:'+' 6:'*' 7:'#' 8:'%' 9:'@'
  if (idx <= 0) return 0.0;
  if (idx == 1) return sampleGlyph5x7(0, 198, g);           // .
  if (idx == 2) return sampleGlyph5x7(12672, 198, g);       // :
  if (idx == 3) return sampleGlyph5x7(31, 0, g);            // -
  if (idx == 4) return sampleGlyph5x7(1007, 14, g);         // =
  if (idx == 5) return sampleGlyph5x7(4468, 4128, g);       // +
  if (idx == 6) return sampleGlyph5x7(21646, 4432, g);      // *
  if (idx == 7) return sampleGlyph5x7(339295, 11178, g);    // #
  if (idx == 8) return sampleGlyph5x7(804392, 5401, g);     // %
  return sampleGlyph5x7(477431, 20014, g);                  // @
}

void main() {
  float cs = max(u_cellSize, 5.0);
  vec2 cellCoord = floor(gl_FragCoord.xy / cs);
  vec2 sampleUv = clamp((cellCoord + 0.5) * cs / uResolution, vec2(0.0), vec2(1.0));
  vec4 src = texture(uTex, sampleUv);
  float lum = clamp01((luma(src.rgb) - 0.5) * u_contrast + 0.5);

  vec2 localUv = fract(gl_FragCoord.xy / cs);
  // Flip Y inside cell so row 0 is top
  ivec2 g = ivec2(floor(localUv.x * 6.0), floor((1.0 - localUv.y) * 8.0));

  float bit = 0.0;
  if (u_charset == 0) {
    int idx = int(clamp(floor(lum * 9.99), 0.0, 9.0));
    bit = drawAsciiIdx(idx, g);
  } else if (u_charset == 1) {
    // Block dithering charset
    float th = bayerValue(ivec2(floor(localUv * 4.0)), 4);
    bit = step(th, lum) * step(0.12, localUv.x) * step(localUv.x, 0.88);
  } else if (u_charset == 2) {
    // Matrix 0/1/+/=/# glyphs
    int pick = int(mod(floor(hash12(cellCoord) * 4.0 + lum * 5.0), 5.0));
    if (pick == 0) bit = sampleGlyph5x7(476821, 17870, g); // 0
    else if (pick == 1) bit = sampleGlyph5x7(135296, 4228, g); // 1
    else if (pick == 2) bit = drawAsciiIdx(5, g);
    else if (pick == 3) bit = drawAsciiIdx(4, g);
    else bit = drawAsciiIdx(7, g);
  } else {
    float d = length(localUv - 0.5);
    bit = 1.0 - step(lum * 0.46, d);
  }

  vec3 fg = u_colorMode == 0 ? src.rgb : (u_colorMode == 2 ? u_bgColor : u_fgColor);
  vec3 bg = u_colorMode == 2 ? u_fgColor : u_bgColor;
  fragColor = vec4(mix(bg, fg, bit), src.a);
}
`,
};

export default effect;
