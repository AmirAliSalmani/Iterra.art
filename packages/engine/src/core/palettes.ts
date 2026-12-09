import type { PaletteStop } from '@iterra/shared';

export interface PaletteDef {
  name: string;
  stops: PaletteStop[];
  tier: 'free' | 'pro';
  /** Lightness stays monotonic for deuteranopes and protanopes (checked in palette.test.ts). */
  cbSafe: boolean;
}

const s = (...pairs: [number, string][]): PaletteStop[] => pairs.map(([pos, color]) => ({ pos, color }));

export const DEFAULT_PALETTE_ID = 'jewel';

export const PALETTES: Record<string, PaletteDef> = {
  jewel: {
    name: 'Jewel',
    tier: 'free',
    cbSafe: false,
    stops: s([0, '#0b4f58'], [0.3, '#5b2a86'], [0.6, '#d9a93a'], [0.85, '#f6efe2']),
  },
  violetGold: {
    name: 'Violet gold',
    tier: 'free',
    cbSafe: false,
    stops: s([0, '#1e0f33'], [0.45, '#6b3fa0'], [0.8, '#e7bd57']),
  },
  teal: { name: 'Teal', tier: 'free', cbSafe: false, stops: s([0, '#04262a'], [0.5, '#12707a'], [0.85, '#a8dccf']) },
  mono: { name: 'Mono', tier: 'free', cbSafe: true, stops: s([0, '#121016'], [0.5, '#77727f'], [1, '#f3f0ea']) },
  cividis: {
    name: 'Cividis',
    tier: 'free',
    cbSafe: true,
    stops: s([0, '#00204c'], [0.2, '#31446b'], [0.4, '#666970'], [0.6, '#958f78'], [0.8, '#cbba69'], [1, '#ffe945']),
  },
  ember: {
    name: 'Ember',
    tier: 'pro',
    cbSafe: false,
    stops: s([0, '#1a0606'], [0.35, '#8c1c13'], [0.65, '#e8692c'], [0.9, '#f7d27a']),
  },
  ocean: {
    name: 'Ocean',
    tier: 'pro',
    cbSafe: false,
    stops: s([0, '#021526'], [0.4, '#0c4a6e'], [0.75, '#38a3c9'], [0.95, '#e0f4ff']),
  },
  aurora: {
    name: 'Aurora',
    tier: 'pro',
    cbSafe: false,
    stops: s([0, '#0b1d3a'], [0.35, '#1f8a70'], [0.65, '#bdf2c4'], [0.85, '#8f5bd6']),
  },
  magma: {
    name: 'Magma',
    tier: 'pro',
    cbSafe: true,
    stops: s([0, '#000004'], [0.2, '#3b0f70'], [0.4, '#8c2981'], [0.6, '#de4968'], [0.8, '#fe9f6d'], [1, '#fcfdbf']),
  },
  viridis: {
    name: 'Viridis',
    tier: 'pro',
    cbSafe: true,
    stops: s([0, '#440154'], [0.2, '#414487'], [0.4, '#2a788e'], [0.6, '#22a884'], [0.8, '#7ad151'], [1, '#fde725']),
  },
  opal: {
    name: 'Opal',
    tier: 'pro',
    cbSafe: false,
    stops: s([0, '#e9e3f5'], [0.3, '#9fd3e8'], [0.6, '#f2c6de'], [0.85, '#fff4d6']),
  },
  forest: {
    name: 'Forest',
    tier: 'pro',
    cbSafe: false,
    stops: s([0, '#0b1f12'], [0.35, '#1f5c3a'], [0.7, '#7fae5a'], [0.9, '#e6dba4']),
  },
  ink: {
    name: 'Ink',
    tier: 'pro',
    cbSafe: false,
    stops: s([0, '#0d0d14'], [0.35, '#2b2e4a'], [0.7, '#6d6a9c'], [0.92, '#e8e4f0']),
  },
};
