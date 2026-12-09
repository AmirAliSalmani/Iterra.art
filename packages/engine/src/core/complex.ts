import type { Complex } from '@iterra/shared';

export type { Complex };

export const c = (re: number, im = 0): Complex => ({ re, im });
export const add = (a: Complex, b: Complex): Complex => ({ re: a.re + b.re, im: a.im + b.im });
export const sub = (a: Complex, b: Complex): Complex => ({ re: a.re - b.re, im: a.im - b.im });
export const mul = (a: Complex, b: Complex): Complex => ({
  re: a.re * b.re - a.im * b.im,
  im: a.re * b.im + a.im * b.re,
});
export const abs2 = (a: Complex): number => a.re * a.re + a.im * a.im;
export const abs = (a: Complex): number => Math.hypot(a.re, a.im);
export const conj = (a: Complex): Complex => ({ re: a.re, im: -a.im });
export const isFiniteC = (a: Complex): boolean => Number.isFinite(a.re) && Number.isFinite(a.im);

/** a / b. Division by zero yields non-finite parts (callers treat that as escape), never a throw. */
export function div(a: Complex, b: Complex): Complex {
  const d = abs2(b);
  return { re: (a.re * b.re + a.im * b.im) / d, im: (a.im * b.re - a.re * b.im) / d };
}

/** z^n for a whole n ≥ 0 by binary exponentiation (exact for n = 0, 1, and small powers of i). */
export function powInt(z: Complex, n: number): Complex {
  if (!Number.isInteger(n) || n < 0) throw new RangeError(`powInt needs a whole exponent ≥ 0, got ${n}`);
  let result: Complex = { re: 1, im: 0 };
  let base = z;
  let e = n;
  while (e > 0) {
    if (e & 1) result = mul(result, base);
    e >>= 1;
    if (e > 0) base = mul(base, base);
  }
  return result;
}
