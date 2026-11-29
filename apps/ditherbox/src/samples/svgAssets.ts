function svgToDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg.trim())}`;
}

export const RISO_STAR_SEAL_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
  <circle cx="120" cy="120" r="108" fill="none" stroke="#111111" stroke-width="6" stroke-dasharray="14 8"/>
  <circle cx="120" cy="120" r="82" fill="#FF48B0" stroke="#111111" stroke-width="5"/>
  <path d="M120 48 L136 96 L186 96 L146 126 L160 174 L120 144 L80 174 L94 126 L54 96 L104 96 Z" fill="#1638C7"/>
</svg>
`);

export const RETRO_GRID_ARCH_SVG = svgToDataUrl(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400">
  <rect x="40" y="40" width="320" height="320" rx="160" fill="none" stroke="#111111" stroke-width="10"/>
  <rect x="85" y="85" width="230" height="230" rx="115" fill="none" stroke="#111111" stroke-width="8"/>
  <line x1="200" y1="20" x2="200" y2="380" stroke="#111111" stroke-width="8"/>
  <line x1="20" y1="200" x2="380" y2="200" stroke="#111111" stroke-width="8"/>
</svg>
`);
