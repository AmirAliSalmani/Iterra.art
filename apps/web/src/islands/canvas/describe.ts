import { addDecimal, zoomLog10, type FractalSpec, type GeometricKind } from '@iterra/shared';
import { PALETTES } from '@iterra/engine/core/palettes';

// One plain sentence for screen readers that says what the canvas shows.
// Read out through an aria-live region whenever the view settles.

const MINUS = '−';
const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
const en = (n: number, max = 1) => n.toLocaleString('en-US', { maximumFractionDigits: max });
const sup = (n: number) =>
  String(n)
    .replace(/\d/g, (d) => SUP[Number(d)] ?? d)
    .replace('-', '⁻');

const VARIANT = { mandelbrot: 'Mandelbrot set', burningShip: 'Burning Ship fractal', tricorn: 'Tricorn' } as const;
const GEOMETRIC: Record<GeometricKind, string> = {
  sierpinskiTriangle: 'Sierpiński triangle',
  sierpinskiCarpet: 'Sierpiński carpet',
  koch: 'Koch snowflake',
  dragon: 'Dragon curve',
  barnsleyFern: 'Barnsley fern',
};

/** A decimal string rounded to `digits` places, with a typographic minus. */
const num = (s: string, digits: number) => addDecimal(s, 0, digits).replace('-', MINUS);

function complex(re: string, im: string, digits: number): string {
  const r = num(re, digits);
  const i = addDecimal(im, 0, digits);
  return i.startsWith('-') ? `${r} ${MINUS} ${i.slice(1)}i` : `${r} + ${i}i`;
}

export function formatZoom(zoom: string): string {
  const L = zoomLog10(zoom);
  if (L < 6) return '×' + en(Number(zoom));
  let e = Math.floor(L);
  let m = Math.round(10 ** (L - e) * 10) / 10;
  if (m >= 10) {
    m = 1;
    e += 1;
  }
  return `×${en(m)} × 10${sup(e)}`;
}

function palette(id: string): string {
  const p = PALETTES[id];
  return p ? `${p.name} palette` : 'custom palette';
}

export function describeSpec(spec: FractalSpec): string {
  const v = spec.view;
  const zoom = `zoom ${formatZoom(v.zoom)}`;
  const turned = v.rotationDeg ? `, turned ${en(v.rotationDeg)}°` : '';
  if (spec.family === 'geometric')
    return `${GEOMETRIC[spec.kind]}, depth ${spec.depth}, ${zoom}${turned}, ${palette(spec.color.paletteId)}`;
  const digits = Math.max(2, Math.ceil(zoomLog10(v.zoom)) + 2);
  const what =
    spec.mode === 'julia'
      ? `Julia set for c = ${complex(String(spec.juliaC.re), String(spec.juliaC.im), 4)}`
      : VARIANT[spec.variant];
  return `${what}, power ${spec.power}, centred at ${complex(v.cx, v.cy, digits)}, ${zoom}${turned}, ${en(spec.maxIter)} iterations, ${palette(spec.color.paletteId)}`;
}
