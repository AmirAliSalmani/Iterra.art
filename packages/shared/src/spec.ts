// Shared types every package uses (plan: "Shared Types"). Task 2.1 adds the
// Zod schema, repair and migration around these.
export type Complex = { re: number; im: number };
export interface PaletteStop {
  pos: number; // 0..1
  color: string; // '#rrggbb'
}

/** Decimal strings so deep zooms (1e300+) and long centres survive JSON. zoom 1 = 4 units across the short edge. */
export interface ViewState {
  cx: string;
  cy: string;
  zoom: string;
  rotationDeg: number;
}

export interface ColorSpec {
  paletteId: string;
  stops: PaletteStop[];
  density: number;
  offset: number;
  shading: 'smooth' | 'banded';
  trap: 'none' | 'point' | 'cross' | 'circle';
  distanceEstimate: boolean;
  interior: string;
}

export type EscapeVariant = 'mandelbrot' | 'burningShip' | 'tricorn';
export type Power = 2 | 3 | 4 | 5 | 6 | 7 | 8;

export interface EscapeSpec {
  v: 1;
  family: 'escape';
  variant: EscapeVariant;
  power: Power;
  mode: 'mandelbrot' | 'julia';
  juliaC: Complex;
  maxIter: number;
  bailout: number;
  view: ViewState;
  color: ColorSpec;
}

export type GeometricKind = 'sierpinskiTriangle' | 'sierpinskiCarpet' | 'koch' | 'dragon' | 'barnsleyFern';

export interface GeometricSpec {
  v: 1;
  family: 'geometric';
  kind: GeometricKind;
  depth: number;
  angleDeg: number;
  scale: number;
  view: ViewState;
  color: ColorSpec;
}

export type FractalSpec = EscapeSpec | GeometricSpec;
