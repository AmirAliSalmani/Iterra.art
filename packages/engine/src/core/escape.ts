import type { ColorSpec, EscapeVariant } from '@iterra/shared';
import { abs, abs2, type Complex } from './complex.ts';

export type Step = (z: Complex, c: Complex) => Complex;
export interface IterateResult {
  /** Index of the first iterate outside the bailout radius, or maxIter if it never left. */
  n: number;
  z: Complex;
  escaped: boolean;
}

/** z^p with the cheapest multiplication chain for p ≤ 8 (no allocation per step). */
function powXY(x: number, y: number, p: number): [number, number] {
  let rx = x;
  let ry = y;
  for (let i = 1; i < p; i++) {
    const t = rx * x - ry * y;
    ry = rx * y + ry * x;
    rx = t;
  }
  return [rx, ry];
}

/**
 * The iteration rule for each v1 variant:
 * mandelbrot z^p + c · burningShip (|Re z| + i|Im z|)^p + c · tricorn conj(z)^p + c.
 */
export function stepFor(variant: EscapeVariant, power: number): Step {
  const p = Math.round(power);
  switch (variant) {
    case 'mandelbrot':
      return (z, c) => {
        const [x, y] = powXY(z.re, z.im, p);
        return { re: x + c.re, im: y + c.im };
      };
    case 'burningShip':
      return (z, c) => {
        const [x, y] = powXY(Math.abs(z.re), Math.abs(z.im), p);
        return { re: x + c.re, im: y + c.im };
      };
    case 'tricorn':
      return (z, c) => {
        const [x, y] = powXY(z.re, -z.im, p);
        return { re: x + c.re, im: y + c.im };
      };
    default:
      throw new Error(`Unknown escape variant: ${String(variant)}`);
  }
}

/** Iterates until |z| > bailout (or z stops being finite) or maxIter steps. */
export function iterate(z0: Complex, c: Complex, step: Step, maxIter: number, bailout: number): IterateResult {
  const b2 = bailout * bailout;
  let z = z0;
  for (let n = 0; n < maxIter; n++) {
    z = step(z, c);
    const m = abs2(z);
    if (!(m <= b2)) return { n: n + 1, z, escaped: true }; // NaN and Infinity count as escaped
  }
  return { n: maxIter, z, escaped: false };
}

/**
 * Continuous ("smooth") iteration count ν = n + 1 − ln(ln|z| / ln B) / ln p, normalised by the
 * bailout B so ν ∈ [n, n + 1) and the colour has no bands. Points that never escaped return n.
 */
export function smoothIter(r: IterateResult, power: number, bailout = 2): number {
  if (!r.escaped) return r.n;
  const lz = Math.log(abs(r.z));
  if (!Number.isFinite(lz) || lz <= 0) return r.n;
  const v = r.n + 1 - Math.log(lz / Math.log(Math.max(bailout, 1.000001))) / Math.log(power);
  return Math.min(r.n + 1 - Number.EPSILON * r.n, Math.max(r.n, v));
}

/** Where the orbit starts: Mandelbrot mode z0 = 0, c = pixel; Julia mode z0 = pixel, c = juliaC. */
export function seedFor(mode: 'mandelbrot' | 'julia', pixel: Complex, juliaC: Complex): { z0: Complex; c: Complex } {
  return mode === 'julia' ? { z0: pixel, c: juliaC } : { z0: { re: 0, im: 0 }, c: pixel };
}

/**
 * Exterior distance estimate 0.5·|z|·ln|z| / |dz| for z^p + c, tracking the derivative.
 * Mandelbrot mode (no juliaC): `point` is c, dz/dc. Julia mode: `point` is z0, dz/dz0.
 * Returns 0 for points that never escape.
 */
export function distanceEstimate(
  point: Complex,
  maxIter: number,
  bailout: number,
  power: number,
  juliaC?: Complex,
): number {
  const julia = juliaC !== undefined;
  const c = julia ? juliaC : point;
  let zx = julia ? point.re : 0;
  let zy = julia ? point.im : 0;
  let dx = julia ? 1 : 0;
  let dy = 0;
  const b2 = bailout * bailout;
  for (let n = 0; n < maxIter; n++) {
    // dz' = p·z^(p−1)·dz (+ 1 in Mandelbrot mode)
    const [px, py] = powXY(zx, zy, power - 1);
    const kx = power * px;
    const ky = power * py;
    const ndx = kx * dx - ky * dy + (julia ? 0 : 1);
    const ndy = kx * dy + ky * dx;
    dx = ndx;
    dy = ndy;
    const [nx, ny] = powXY(zx, zy, power);
    zx = nx + c.re;
    zy = ny + c.im;
    const m = zx * zx + zy * zy;
    if (m > b2) {
      const r = Math.sqrt(m);
      const dz = Math.hypot(dx, dy);
      if (!Number.isFinite(dz) || dz === 0) return 0;
      return (0.5 * r * Math.log(r)) / dz;
    }
  }
  return 0;
}

/** Distance from z to an orbit trap: the origin, the two axes, or the unit circle. */
export function trapDistance(z: Complex, trap: ColorSpec['trap']): number {
  switch (trap) {
    case 'point':
      return abs(z);
    case 'cross':
      return Math.min(Math.abs(z.re), Math.abs(z.im));
    case 'circle':
      return Math.abs(abs(z) - 1);
    default:
      return Infinity;
  }
}
