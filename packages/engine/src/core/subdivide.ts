/**
 * Geometric fractals built by subdivision (Sierpinski) or L-systems (Koch, Dragon).
 * Every builder checks the predicted size first and throws GeometryTooLargeError
 * before allocating, so a bad depth can never freeze the page.
 */
import type { GeometricKind } from '@iterra/shared';
import { expand, turtle } from './lsystem';

type Built = Exclude<GeometricKind, 'barnsleyFern'>;

/** Items per depth: triangles, squares or segments. */
const BASE: Record<Built, [first: number, ratio: number]> = {
  sierpinskiTriangle: [1, 3],
  sierpinskiCarpet: [1, 8],
  koch: [3, 4],
  dragon: [1, 2],
};

export const GEOMETRY_LIMITS: Record<Built, number> = {
  sierpinskiTriangle: 3 ** 10,
  sierpinskiCarpet: 8 ** 6,
  koch: 3 * 4 ** 8,
  dragon: 2 ** 18,
};

export class GeometryTooLargeError extends Error {
  readonly predicted: number;
  readonly limit: number;
  constructor(kind: Built, predicted: number, limit: number) {
    super(`${kind} would need ${predicted} items; the limit is ${limit}`);
    this.name = 'GeometryTooLargeError';
    this.predicted = predicted;
    this.limit = limit;
  }
}

/** Number of items a construction produces at `depth`. */
export function countFor(kind: Built, depth: number): number {
  const [first, ratio] = BASE[kind];
  return first * ratio ** depth;
}

function guard(kind: Built, depth: number): void {
  if (!Number.isInteger(depth) || depth < 0) throw new RangeError(`depth must be a whole number ≥ 0, got ${depth}`);
  const predicted = countFor(kind, depth);
  if (predicted > GEOMETRY_LIMITS[kind]) throw new GeometryTooLargeError(kind, predicted, GEOMETRY_LIMITS[kind]);
}

const rad = (deg: number) => (deg * Math.PI) / 180;

/** Sierpinski triangle: 3^depth triangles (x1, y1, x2, y2, x3, y3), side `scale`, centred, rotated by angleDeg. */
export function sierpinskiTriangles(depth: number, scale: number, angleDeg: number): Float32Array {
  guard('sierpinskiTriangle', depth);
  const out = new Float32Array(countFor('sierpinskiTriangle', depth) * 6);
  const r = scale / Math.sqrt(3);
  const v = [90, 210, 330].map((d) => [r * Math.cos(rad(d + angleDeg)), r * Math.sin(rad(d + angleDeg))] as const);
  let i = 0;
  const rec = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number, d: number): void => {
    if (d === 0) {
      out[i++] = ax;
      out[i++] = ay;
      out[i++] = bx;
      out[i++] = by;
      out[i++] = cx;
      out[i++] = cy;
      return;
    }
    const abx = (ax + bx) / 2,
      aby = (ay + by) / 2;
    const bcx = (bx + cx) / 2,
      bcy = (by + cy) / 2;
    const cax = (cx + ax) / 2,
      cay = (cy + ay) / 2;
    rec(ax, ay, abx, aby, cax, cay, d - 1);
    rec(abx, aby, bx, by, bcx, bcy, d - 1);
    rec(cax, cay, bcx, bcy, cx, cy, d - 1);
  };
  rec(v[0]![0], v[0]![1], v[1]![0], v[1]![1], v[2]![0], v[2]![1], depth);
  return out;
}

/** Sierpinski carpet: 8^depth squares (centre x, centre y, side, rotation in radians), side `scale`, centred. */
export function sierpinskiCarpet(depth: number, scale: number, angleDeg: number): Float32Array {
  guard('sierpinskiCarpet', depth);
  const out = new Float32Array(countFor('sierpinskiCarpet', depth) * 4);
  const rot = rad(angleDeg);
  const cos = Math.cos(rot),
    sin = Math.sin(rot);
  let i = 0;
  const rec = (x: number, y: number, size: number, d: number): void => {
    if (d === 0) {
      out[i++] = x * cos - y * sin;
      out[i++] = x * sin + y * cos;
      out[i++] = size;
      out[i++] = rot;
      return;
    }
    const s = size / 3;
    for (let gy = -1; gy <= 1; gy++)
      for (let gx = -1; gx <= 1; gx++) if (gx !== 0 || gy !== 0) rec(x + gx * s, y + gy * s, s, d - 1);
  };
  rec(0, 0, scale, depth);
  return out;
}

/**
 * Koch snowflake: 3·4^depth segments. The triangle (side `scale`, centred) is walked clockwise so every
 * bump of angle `angleDeg` points outward; 60° gives the classic snowflake.
 */
export function kochSnowflake(depth: number, angleDeg: number, scale: number): Float32Array {
  guard('koch', depth);
  const program = expand('F>F>F', { F: 'F+F--F+F' }, depth);
  // Side length of the middle bump's legs so the four pieces still span one segment: 2·(1 + cos θ)·leg = 1.
  const leg = 1 / (2 + 2 * Math.cos(rad(angleDeg)));
  const h = (Math.sqrt(3) / 2) * scale;
  return turtle(program, angleDeg, {
    step: scale * leg ** depth,
    x: -scale / 2,
    y: h / 3,
    headingDeg: 0,
    turns: { '>': -120 },
  });
}

/** Heighway dragon: 2^depth segments, turn angle `angleDeg` (90° is classic), start-to-end distance 1. */
export function dragonCurve(depth: number, angleDeg: number): Float32Array {
  guard('dragon', depth);
  const program = expand('FX', { X: 'X+YF+', Y: '-FX-Y' }, depth);
  return turtle(program, angleDeg, { step: 2 ** (-depth / 2) });
}
