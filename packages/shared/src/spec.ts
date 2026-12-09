import { z } from 'zod';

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

// ---------------------------------------------------------------------------
// Task 2.1: schema, repair and migration.
// Structure is checked strictly (wrong types, unknown families and malformed
// numbers are rejected); values that are merely out of range are clamped and
// reported as `repaired`, so an old or hand-edited link still opens.
// ---------------------------------------------------------------------------

export const SPEC_VERSION = 1 as const;

export const LIMITS = {
  maxIter: [10, 1_000_000],
  bailout: [2, 1e6],
  power: [2, 8],
  density: [1, 1000],
  stops: [2, 32],
  decimalChars: 400,
  minZoomLog10: -3,
} as const;

/** The plan's "Geometric parameter meaning" table: [min, max, default] per kind. */
export const GEOMETRIC_RANGES: Record<
  GeometricKind,
  { depth: [number, number, number]; angleDeg: [number, number, number]; scale: [number, number, number] }
> = {
  sierpinskiTriangle: { depth: [0, 10, 7], angleDeg: [0, 60, 0], scale: [0.3, 0.6, 0.5] },
  sierpinskiCarpet: { depth: [0, 6, 5], angleDeg: [0, 45, 0], scale: [0.2, 0.45, 1 / 3] },
  koch: { depth: [0, 8, 5], angleDeg: [30, 90, 60], scale: [0.2, 0.45, 1 / 3] },
  dragon: { depth: [0, 18, 14], angleDeg: [45, 135, 90], scale: [1, 1, 1] },
  barnsleyFern: { depth: [0, 10, 6], angleDeg: [-30, 30, 0], scale: [0.7, 1, 0.85] },
};

const DECIMAL = /^-?\d+(\.\d+)?(e[-+]?\d+)?$/i;
const ZOOM = /^\d+(\.\d+)?(e\d+)?$/;
const HEX = /^#[0-9a-f]{6}$/i;

const finite = z.number().refine(Number.isFinite, 'must be a finite number');
const decimal = z.string().max(LIMITS.decimalChars).regex(DECIMAL, 'must be a decimal number');
const hex = z.string().regex(HEX, "must be a colour like '#1a2b3c'");

const ViewSchema = z.object({
  cx: decimal,
  cy: decimal,
  zoom: z.string().max(LIMITS.decimalChars).regex(ZOOM, 'must be a positive decimal number'),
  rotationDeg: finite,
});
const ColorSchema = z.object({
  paletteId: z.string().min(1).max(40),
  stops: z.array(z.object({ pos: finite, color: hex })).min(LIMITS.stops[0]),
  density: finite,
  offset: finite,
  shading: z.enum(['smooth', 'banded']),
  trap: z.enum(['none', 'point', 'cross', 'circle']),
  distanceEstimate: z.boolean(),
  interior: hex,
});
const EscapeInput = z.object({
  v: z.number().optional(),
  family: z.literal('escape'),
  variant: z.enum(['mandelbrot', 'burningShip', 'tricorn']),
  power: finite,
  mode: z.enum(['mandelbrot', 'julia']),
  juliaC: z.object({ re: finite, im: finite }),
  maxIter: finite,
  bailout: finite,
  view: ViewSchema,
  color: ColorSchema,
});
const GeometricInput = z.object({
  v: z.number().optional(),
  family: z.literal('geometric'),
  kind: z.enum(['sierpinskiTriangle', 'sierpinskiCarpet', 'koch', 'dragon', 'barnsleyFern']),
  depth: finite,
  angleDeg: finite,
  scale: finite,
  view: ViewSchema,
  color: ColorSchema,
});
const InputSchema = z.discriminatedUnion('family', [EscapeInput, GeometricInput]);

/** Zoom is ≥ 0.001; deep values (1e500 and beyond) stay exact as strings. */
/** log10 of a decimal zoom string without converting it to a double, so 1e500 works. */
export function zoomLog10(zoom: string): number {
  const [mant = '0', exp = '0'] = zoom.toLowerCase().split('e');
  return Math.log10(Number(mant)) + Number(exp);
}

/** The schema a stored or shared spec satisfies once repaired: structure plus every limit. */
export const FractalSpecSchema = InputSchema.superRefine((s, ctx) => {
  const r = parseSpec(s);
  if (!r.ok) ctx.addIssue({ code: 'custom', message: r.error });
  else if (r.repaired) ctx.addIssue({ code: 'custom', message: 'value out of range' });
});

export type ParseResult = { ok: true; spec: FractalSpec; repaired: boolean } | { ok: false; error: string };

export function parseSpec(input: unknown): ParseResult {
  if (typeof input !== 'object' || input === null) return { ok: false, error: 'spec must be an object' };
  const v = (input as { v?: unknown }).v;
  if (v !== undefined && v !== 0 && v !== SPEC_VERSION)
    return { ok: false, error: `unsupported spec version ${String(v)}` };
  const parsed = InputSchema.safeParse(input);
  if (!parsed.success) {
    const i = parsed.error.issues[0]!;
    return { ok: false, error: `${i.path.join('.') || 'spec'}: ${i.message}` };
  }
  let repaired = v !== SPEC_VERSION; // migrated from an unversioned (v0) spec
  const fix = <T>(before: T, after: T): T => {
    if (before !== after) repaired = true;
    return after;
  };
  const clamp = (x: number, [lo, hi]: readonly [number, number]) => fix(x, Math.min(hi, Math.max(lo, x)));
  const int = (x: number, range: readonly [number, number]) => clamp(fix(x, Math.round(x)), range);

  const p = parsed.data;
  const view: ViewState = { ...p.view };
  if (zoomLog10(view.zoom) < LIMITS.minZoomLog10) view.zoom = fix(view.zoom, '0.001');
  const stops = p.color.stops.slice(0, LIMITS.stops[1]).map((s) => ({ pos: clamp(s.pos, [0, 1]), color: s.color }));
  if (stops.length !== p.color.stops.length) repaired = true;
  const color: ColorSpec = {
    ...p.color,
    stops,
    density: clamp(p.color.density, LIMITS.density),
    offset: fix(p.color.offset, p.color.offset - Math.floor(p.color.offset)),
  };

  if (p.family === 'escape') {
    const spec: EscapeSpec = {
      v: SPEC_VERSION,
      family: 'escape',
      variant: p.variant,
      power: int(p.power, LIMITS.power) as Power,
      mode: p.mode,
      juliaC: { ...p.juliaC },
      maxIter: int(p.maxIter, LIMITS.maxIter),
      bailout: clamp(p.bailout, LIMITS.bailout),
      view,
      color,
    };
    return { ok: true, spec, repaired };
  }
  const g = GEOMETRIC_RANGES[p.kind];
  const spec: GeometricSpec = {
    v: SPEC_VERSION,
    family: 'geometric',
    kind: p.kind,
    depth: int(p.depth, [g.depth[0], g.depth[1]]),
    angleDeg: clamp(p.angleDeg, [g.angleDeg[0], g.angleDeg[1]]),
    scale: clamp(p.scale, [g.scale[0], g.scale[1]]),
    view,
    color,
  };
  return { ok: true, spec, repaired };
}

/** The jewel palette, the default for every fractal (mirrors engine PALETTES.jewel; a test keeps them equal). */
export const JEWEL_STOPS: readonly PaletteStop[] = [
  { pos: 0, color: '#0b4f58' },
  { pos: 0.3, color: '#5b2a86' },
  { pos: 0.6, color: '#d9a93a' },
  { pos: 0.85, color: '#f6efe2' },
];

export function defaultColor(paletteId = 'jewel', stops: readonly PaletteStop[] = JEWEL_STOPS): ColorSpec {
  return {
    paletteId,
    stops: stops.map((s) => ({ ...s })),
    density: 1,
    offset: 0,
    shading: 'smooth',
    trap: 'none',
    distanceEstimate: false,
    interior: '#0e0b14',
  };
}

export function defaultSpec(family: 'escape'): EscapeSpec;
export function defaultSpec(family: 'geometric', kind?: GeometricKind): GeometricSpec;
export function defaultSpec(family: FractalSpec['family'], kind?: GeometricKind): FractalSpec;
export function defaultSpec(family: FractalSpec['family'], kind: GeometricKind = 'sierpinskiTriangle'): FractalSpec {
  if (family === 'escape')
    return {
      v: SPEC_VERSION,
      family: 'escape',
      variant: 'mandelbrot',
      power: 2,
      mode: 'mandelbrot',
      juliaC: { re: -0.8, im: 0.156 },
      maxIter: 500,
      bailout: 256,
      view: { cx: '-0.75', cy: '0', zoom: '1', rotationDeg: 0 },
      color: defaultColor(),
    };
  const g = GEOMETRIC_RANGES[kind];
  return {
    v: SPEC_VERSION,
    family: 'geometric',
    kind,
    depth: g.depth[2],
    angleDeg: g.angleDeg[2],
    scale: g.scale[2],
    view: { cx: '0', cy: '0', zoom: '1', rotationDeg: 0 },
    color: defaultColor(),
  };
}
