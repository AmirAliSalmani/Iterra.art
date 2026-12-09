/**
 * Curated starting points. Free: at least three per v1 fractal. Pro: deep spots
 * worth the trip, with zooms far past what floating point alone can reach.
 */
import {
  defaultColor,
  defaultSpec,
  type EscapeSpec,
  type FractalSpec,
  type GeometricKind,
  type GeometricSpec,
  type PaletteStop,
} from './spec';

export interface Preset {
  id: string;
  title: string;
  spec: FractalSpec;
  tier: 'free' | 'pro';
}

const s = (...pairs: [number, string][]): PaletteStop[] => pairs.map(([pos, color]) => ({ pos, color }));
/** Copies of engine PALETTES stops (engine test presets-palettes guards drift); carried in the spec so links are self-contained. */
const PAL = {
  jewel: s([0, '#0b4f58'], [0.3, '#5b2a86'], [0.6, '#d9a93a'], [0.85, '#f6efe2']),
  violetGold: s([0, '#1e0f33'], [0.45, '#6b3fa0'], [0.8, '#e7bd57']),
  teal: s([0, '#04262a'], [0.5, '#12707a'], [0.85, '#a8dccf']),
  cividis: s([0, '#00204c'], [0.2, '#31446b'], [0.4, '#666970'], [0.6, '#958f78'], [0.8, '#cbba69'], [1, '#ffe945']),
  // Pro palettes
  ember: s([0, '#1a0606'], [0.35, '#8c1c13'], [0.65, '#e8692c'], [0.9, '#f7d27a']),
  ocean: s([0, '#021526'], [0.4, '#0c4a6e'], [0.75, '#38a3c9'], [0.95, '#e0f4ff']),
  aurora: s([0, '#0b1d3a'], [0.35, '#1f8a70'], [0.65, '#bdf2c4'], [0.85, '#8f5bd6']),
  opal: s([0, '#e9e3f5'], [0.3, '#9fd3e8'], [0.6, '#f2c6de'], [0.85, '#fff4d6']),
  magma: s([0, '#000004'], [0.2, '#3b0f70'], [0.4, '#8c2981'], [0.6, '#de4968'], [0.8, '#fe9f6d'], [1, '#fcfdbf']),
  forest: s([0, '#0b1f12'], [0.35, '#1f5c3a'], [0.7, '#7fae5a'], [0.9, '#e6dba4']),
} satisfies Record<string, PaletteStop[]>;
const color = (id: keyof typeof PAL, extra: Partial<FractalSpec['color']> = {}) => ({
  ...defaultColor(id, PAL[id]),
  ...extra,
});

type EscapeOpts = {
  variant?: EscapeSpec['variant'];
  power?: EscapeSpec['power'];
  julia?: [number, number];
  maxIter?: number;
  palette?: keyof typeof PAL;
};
function escape(cx: string, cy: string, zoom: string, o: EscapeOpts = {}): EscapeSpec {
  const d = defaultSpec('escape');
  return {
    ...d,
    variant: o.variant ?? 'mandelbrot',
    power: o.power ?? 2,
    mode: o.julia ? 'julia' : 'mandelbrot',
    juliaC: o.julia ? { re: o.julia[0], im: o.julia[1] } : d.juliaC,
    maxIter: o.maxIter ?? 500,
    view: { cx, cy, zoom, rotationDeg: 0 },
    color: color(o.palette ?? 'jewel'),
  };
}
function geometric(
  kind: GeometricKind,
  depth: number,
  angleDeg: number,
  scale: number,
  palette: keyof typeof PAL = 'jewel',
): GeometricSpec {
  return { ...defaultSpec('geometric', kind), depth, angleDeg, scale, color: color(palette) };
}

const free = (id: string, title: string, spec: FractalSpec): Preset => ({ id, title, spec, tier: 'free' });
const pro = (id: string, title: string, spec: FractalSpec): Preset => ({ id, title, spec, tier: 'pro' });

export const PRESETS: readonly Preset[] = [
  // Mandelbrot
  free('mandelbrot-whole', 'The whole set', defaultSpec('escape')),
  free('seahorse-valley', 'Seahorse Valley', escape('-0.7453', '0.1127', '40', { maxIter: 800 })),
  free('elephant-valley', 'Elephant Valley', escape('0.3245', '0.0429', '90', { maxIter: 900 })),
  free('lightning-tree', 'Lightning tree', escape('-0.1011', '0.9563', '25', { maxIter: 900 })),
  free('tiny-copy', 'A tiny copy on the spike', escape('-1.7549', '0', '90', { maxIter: 900 })),
  free('double-spiral', 'Double spiral', escape('-0.7746', '0.1243', '400', { maxIter: 1200, palette: 'violetGold' })),
  // Julia
  free('julia-rabbit', "Douady's rabbit", escape('0', '0', '1.2', { julia: [-0.123, 0.745] })),
  free('julia-dragon', 'Sea dragon', escape('0', '0', '1.3', { julia: [-0.8, 0.156] })),
  free('julia-basilica', 'The Basilica', escape('0', '0', '1.2', { julia: [-1, 0] })),
  free('julia-dendrite', 'Dendrite', escape('0', '0', '1.2', { julia: [0, 1], palette: 'teal' })),
  // Burning Ship
  free('ship-whole', 'The Burning Ship', escape('-0.4', '-0.5', '0.9', { variant: 'burningShip', palette: 'cividis' })),
  free(
    'ship-armada',
    'The Armada',
    escape('-1.762', '-0.028', '22', { variant: 'burningShip', palette: 'cividis', maxIter: 800 }),
  ),
  free(
    'ship-mast',
    'Mast and rigging',
    escape('-1.7616', '-0.0283', '80', { variant: 'burningShip', palette: 'cividis', maxIter: 1000 }),
  ),
  // Tricorn
  free('tricorn-whole', 'The Tricorn', escape('-0.3', '0', '1', { variant: 'tricorn', palette: 'violetGold' })),
  free(
    'tricorn-wing',
    'Tricorn wing',
    escape('-1.12', '0.25', '8', { variant: 'tricorn', palette: 'violetGold', maxIter: 700 }),
  ),
  free('tricorn-cubic', 'Tricorn, power 3', escape('0', '0', '1', { variant: 'tricorn', power: 3, palette: 'teal' })),
  // Geometric
  free('sierpinski-classic', 'Sierpinski triangle', geometric('sierpinskiTriangle', 7, 0, 0.5)),
  free('sierpinski-twist', 'Twisted Sierpinski', geometric('sierpinskiTriangle', 6, 20, 0.5, 'violetGold')),
  free('sierpinski-open', 'Open Sierpinski', geometric('sierpinskiTriangle', 6, 0, 0.4, 'teal')),
  free('carpet-classic', 'Sierpinski carpet', geometric('sierpinskiCarpet', 5, 0, 1 / 3)),
  free('carpet-lace', 'Lace carpet', geometric('sierpinskiCarpet', 4, 0, 0.25, 'teal')),
  free('carpet-spin', 'Spinning carpet', geometric('sierpinskiCarpet', 4, 15, 1 / 3, 'violetGold')),
  free('koch-classic', 'Koch snowflake', geometric('koch', 5, 60, 1 / 3)),
  free('koch-star', 'Koch star', geometric('koch', 5, 75, 0.3, 'cividis')),
  free('koch-soft', 'Soft snowflake', geometric('koch', 5, 40, 0.4, 'teal')),
  free('dragon-classic', 'Heighway dragon', geometric('dragon', 14, 90, 1)),
  free('dragon-wide', 'Wide-folded dragon', geometric('dragon', 12, 110, 1, 'teal')),
  free('dragon-tight', 'Tight-folded dragon', geometric('dragon', 12, 70, 1, 'cividis')),
  free('fern-classic', 'Barnsley fern', geometric('barnsleyFern', 6, 0, 0.85, 'teal')),
  free('fern-windy', 'Windswept fern', geometric('barnsleyFern', 6, 18, 0.85, 'cividis')),
  free('fern-delicate', 'Delicate fern', geometric('barnsleyFern', 7, -8, 0.75, 'teal')),

  // Pro: curated deep spots
  pro(
    'deep-seahorse',
    'Seahorse spiral, a hundred million times closer',
    escape('-0.743643887037158704752191506114774', '0.131825904205311970493132056385139', '1e8', {
      maxIter: 6000,
      palette: 'opal',
    }),
  ),
  pro(
    'deep-seahorse-2',
    'Seahorse spiral, the far end',
    escape('-0.743643887037158704752191506114774', '0.131825904205311970493132056385139', '1e14', { maxIter: 20000 }),
  ),
  pro(
    'feigenbaum',
    'The Feigenbaum point',
    escape('-1.401155189092050598', '0', '1e6', { maxIter: 8000, palette: 'violetGold' }),
  ),
  pro('misiurewicz-i', 'Where c is i', escape('0', '1', '1e4', { maxIter: 4000, palette: 'teal' })),
  pro(
    'lightning-root',
    'Root of the lightning tree',
    escape('-0.10109636384562', '0.95628651080914', '1e5', { maxIter: 5000 }),
  ),
  pro(
    'airship',
    'The airship, up close',
    escape('-1.75487766624669276', '0', '1e5', { maxIter: 6000, palette: 'ocean' }),
  ),
  pro('elephant-deep', 'Elephant herd', escape('0.2925755', '-0.0149977', '2000', { maxIter: 3000, palette: 'magma' })),
  pro('triple-spiral', 'Triple spiral valley', escape('-0.088', '0.654', '600', { maxIter: 2500, palette: 'forest' })),
  pro(
    'double-spiral-deep',
    'Double spiral, deeper',
    escape('-0.77568377', '0.13646737', '2e5', { maxIter: 8000, palette: 'opal' }),
  ),
  pro(
    'ship-deep',
    'Ghost ship',
    escape('-1.7617', '-0.0284', '3e4', { variant: 'burningShip', palette: 'ember', maxIter: 6000 }),
  ),
  pro(
    'ship-cathedral',
    'Cathedral of the Armada',
    escape('-1.7754', '-0.0175', '5000', { variant: 'burningShip', palette: 'ember', maxIter: 4000 }),
  ),
  pro(
    'tricorn-deep',
    'Tricorn filigree',
    escape('-1.3155', '0.0175', '3000', { variant: 'tricorn', palette: 'violetGold', maxIter: 4000 }),
  ),
  pro(
    'cubic-spiral',
    'Cubic spirals',
    escape('-0.5446', '0.6011', '400', { power: 3, palette: 'teal', maxIter: 2500 }),
  ),
  pro(
    'quartic-flower',
    'Quartic flower',
    escape('0.3608', '0.3254', '200', { power: 4, palette: 'opal', maxIter: 2000 }),
  ),
  pro(
    'julia-spiral-deep',
    'Inside a spiral Julia set',
    escape('0.1', '0.2', '300', { julia: [-0.7269, 0.1889], palette: 'opal', maxIter: 3000 }),
  ),
  pro(
    'julia-galaxy',
    'Galaxy Julia',
    escape('0', '0', '1.3', { julia: [-0.7454, 0.113], palette: 'ocean', maxIter: 3000 }),
  ),
  pro(
    'julia-siegel',
    'Siegel disk',
    escape('0', '0', '1.2', { julia: [-0.390541, -0.586788], palette: 'aurora', maxIter: 2500 }),
  ),
  pro(
    'julia-dust-lace',
    'Lace on the edge of dust',
    escape('0', '0', '1.3', { julia: [0.285, 0.01], palette: 'violetGold', maxIter: 2500 }),
  ),
  pro(
    'julia-cubic',
    'Three-armed Julia',
    escape('0', '0', '1.1', { julia: [0.4, 0.6], power: 3, palette: 'ember', maxIter: 2000 }),
  ),
  pro(
    'mini-in-seahorse',
    'A tiny copy in Seahorse Valley',
    escape('-0.74364990', '0.13188204', '1e6', { maxIter: 9000, palette: 'teal' }),
  ),
];
