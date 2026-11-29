export interface PalettePreset {
  id: string;
  name: string;
  colors: string[];
}

export const PALETTE_PRESETS: PalettePreset[] = [
  {
    id: 'gameboy',
    name: 'Game Boy (DMG)',
    colors: ['#0f380f', '#306230', '#8bac0f', '#9bbc0f'],
  },
  {
    id: 'cga-1',
    name: 'CGA Mode 4 (Cyan/Magenta)',
    colors: ['#000000', '#55ffff', '#ff55ff', '#ffffff'],
  },
  {
    id: 'mac-1bit',
    name: 'Mac Classic 1-Bit',
    colors: ['#111111', '#ece6d8'],
  },
  {
    id: 'pico8',
    name: 'PICO-8 (16)',
    colors: [
      '#000000',
      '#1d2b53',
      '#7e2553',
      '#008751',
      '#ab5236',
      '#5f574f',
      '#c2c3c7',
      '#fff1e8',
      '#ff004d',
      '#ffa300',
      '#ffec27',
      '#00e436',
      '#29adff',
      '#83769c',
      '#ff77a8',
      '#ffccaa',
    ],
  },
  {
    id: 'riso-pop',
    name: 'Riso (Fluo Pink / Cobalt / Cream)',
    colors: ['#181726', '#2539c8', '#ff48b0', '#f7f2e7'],
  },
  {
    id: 'riso-warm',
    name: 'Riso (Orange / Teal / Ink / Paper)',
    colors: ['#141414', '#00786c', '#ff6a1a', '#f2ebdc'],
  },
  {
    id: 'c64',
    name: 'Commodore 64 (8-Core)',
    colors: [
      '#000000',
      '#ffffff',
      '#880000',
      '#aaffee',
      '#cc44cc',
      '#00cc55',
      '#0000aa',
      '#eeee77',
    ],
  },
  {
    id: 'phosphor-crt',
    name: 'Phosphor P39 Green',
    colors: ['#031108', '#0d4a22', '#26b857', '#9dffb8'],
  },
  {
    id: 'plum-orchid',
    name: 'Orchid & Plum',
    colors: ['#260624', '#6d135d', '#ff5cc8', '#ff9df0'],
  },
];

export const RISO_SWATCHES: string[] = [
  '#111111',
  '#ECE6D8',
  '#FFFFFF',
  '#FF5CC8',
  '#FF86EB',
  '#FF6A1A',
  '#FF2E54',
  '#FFE800',
  '#00B86B',
  '#0066FF',
  '#280726',
  '#231F20',
];
