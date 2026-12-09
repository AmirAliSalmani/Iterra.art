/**
 * Geometric fractals built by subdivision (Sierpinski) or L-systems (Koch, Dragon).
 * Every builder checks the predicted size first and throws GeometryTooLargeError
 * before allocating, so a bad depth can never freeze the page.
 */
import type { GeometricKind } from '@iterra/shared';
import { expand, turtle } from './lsystem';

// Parameter meanings follow the plan's "Geometric parameter meaning" table.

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

/**
 * Sierpinski triangle: 3^depth triangles (x1, y1, x2, y2, x3, y3) inside a unit equilateral triangle centred
 * on the origin. Each level keeps three copies scaled by `ratio` (0.5 is classic) towards each corner,
 * each turned by `angleDeg` about its own centre.
 */
export function sierpinskiTriangles(depth: number, ratio: number, angleDeg: number): Float32Array {
  guard('sierpinskiTriangle', depth);
  const out = new Float32Array(countFor('sierpinskiTriangle', depth) * 6);
  const r = 1 / Math.sqrt(3);
  const v = [90, 210, 330].map((d) => [r * Math.cos(rad(d)), r * Math.sin(rad(d))]);
  const cos = Math.cos(rad(angleDeg)),
    sin = Math.sin(rad(angleDeg));
  let i = 0;
  const rec = (p: number[], d: number): void => {
    if (d === 0) {
      for (const n of p) out[i++] = n;
      return;
    }
    for (let k = 0; k < 3; k++) {
      const ax = p[2 * k]!,
        ay = p[2 * k + 1]!;
      const q: number[] = [];
      for (let j = 0; j < 3; j++) q.push(ax + ratio * (p[2 * j]! - ax), ay + ratio * (p[2 * j + 1]! - ay));
      const mx = (q[0]! + q[2]! + q[4]!) / 3,
        my = (q[1]! + q[3]! + q[5]!) / 3;
      for (let j = 0; j < 3; j++) {
        const dx = q[2 * j]! - mx,
          dy = q[2 * j + 1]! - my;
        q[2 * j] = mx + dx * cos - dy * sin;
        q[2 * j + 1] = my + dx * sin + dy * cos;
      }
      rec(q, d - 1);
    }
  };
  rec(v.flat(), depth);
  return out;
}

/**
 * Sierpinski carpet: 8^depth squares (centre x, centre y, side, rotation in radians) inside a unit square.
 * Each level keeps the eight outer cells, each of side `ratio` (1/3 is classic) pushed to the parent's
 * edges, and turned by a further `angleDeg`.
 */
export function sierpinskiCarpet(depth: number, ratio: number, angleDeg: number): Float32Array {
  guard('sierpinskiCarpet', depth);
  const out = new Float32Array(countFor('sierpinskiCarpet', depth) * 4);
  const step = rad(angleDeg);
  let i = 0;
  const rec = (x: number, y: number, size: number, rot: number, d: number): void => {
    if (d === 0) {
      out[i++] = x;
      out[i++] = y;
      out[i++] = size;
      out[i++] = rot;
      return;
    }
    const s = size * ratio;
    const off = (size - s) / 2;
    const cos = Math.cos(rot),
      sin = Math.sin(rot);
    for (let gy = -1; gy <= 1; gy++)
      for (let gx = -1; gx <= 1; gx++) {
        if (gx === 0 && gy === 0) continue;
        const lx = gx * off,
          ly = gy * off;
        rec(x + lx * cos - ly * sin, y + lx * sin + ly * cos, s, rot + step, d - 1);
      }
  };
  rec(0, 0, 1, 0, depth);
  return out;
}

/**
 * Koch snowflake: 3·4^depth segments around a unit equilateral triangle centred on the origin, walked
 * clockwise so spikes point outward. Each segment becomes: an outer piece, a spike over the middle
 * `ratio` of it (1/3 is classic) rising at `angleDeg` (60 is classic), and another outer piece.
 */
export function kochSnowflake(depth: number, angleDeg: number, ratio: number): Float32Array {
  guard('koch', depth);
  const out = new Float32Array(countFor('koch', depth) * 4);
  const lift = (ratio / 2) * Math.tan(rad(angleDeg));
  const a = (1 - ratio) / 2;
  let i = 0;
  const rec = (x1: number, y1: number, x2: number, y2: number, d: number): void => {
    if (d === 0) {
      out[i++] = x1;
      out[i++] = y1;
      out[i++] = x2;
      out[i++] = y2;
      return;
    }
    const dx = x2 - x1,
      dy = y2 - y1;
    const px = x1 + dx * a,
      py = y1 + dy * a;
    const qx = x2 - dx * a,
      qy = y2 - dy * a;
    // apex: middle of the segment, pushed to the left of travel (outward on a clockwise loop)
    const tx = (x1 + x2) / 2 - dy * lift,
      ty = (y1 + y2) / 2 + dx * lift;
    rec(x1, y1, px, py, d - 1);
    rec(px, py, tx, ty, d - 1);
    rec(tx, ty, qx, qy, d - 1);
    rec(qx, qy, x2, y2, d - 1);
  };
  const h = Math.sqrt(3) / 2;
  const A = [-0.5, h / 3],
    B = [0.5, h / 3],
    C = [0, (-2 * h) / 3];
  rec(A[0]!, A[1]!, B[0]!, B[1]!, depth);
  rec(B[0]!, B[1]!, C[0]!, C[1]!, depth);
  rec(C[0]!, C[1]!, A[0]!, A[1]!, depth);
  return out;
}

/** Heighway dragon: 2^depth segments, turn angle `angleDeg` (90° is classic), start-to-end distance 1. */
export function dragonCurve(depth: number, angleDeg: number): Float32Array {
  guard('dragon', depth);
  const program = expand('FX', { X: 'X+YF+', Y: '-FX-Y' }, depth);
  return turtle(program, angleDeg, { step: 2 ** (-depth / 2) });
}
