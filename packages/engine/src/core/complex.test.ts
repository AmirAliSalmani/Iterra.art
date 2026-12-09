import { describe, expect, it } from 'vitest';
import { abs, abs2, add, c, conj, div, isFiniteC, mul, powInt, sub } from './complex.ts';

describe('complex', () => {
  it('builds with an optional imaginary part', () => {
    expect(c(3)).toEqual({ re: 3, im: 0 });
  });
  it('adds, subtracts, multiplies and divides', () => {
    expect(add(c(1, 2), c(3, 4))).toEqual(c(4, 6));
    expect(sub(c(1, 2), c(3, 4))).toEqual(c(-2, -2));
    expect(mul(c(1, 2), c(3, 4))).toEqual(c(-5, 10));
    const q = div(c(-5, 10), c(3, 4));
    expect(q.re).toBeCloseTo(1, 12);
    expect(q.im).toBeCloseTo(2, 12);
  });
  it('dividing by zero gives a non-finite result, not a throw', () => {
    expect(isFiniteC(div(c(1, 1), c(0, 0)))).toBe(false);
  });
  it('has modulus, squared modulus and conjugate', () => {
    expect(abs2(c(3, 4))).toBe(25);
    expect(abs(c(3, 4))).toBe(5);
    expect(conj(c(1, 2))).toEqual(c(1, -2));
  });
  it('raises to integer powers by binary exponentiation', () => {
    expect(powInt(c(0, 1), 4)).toEqual(c(1, 0));
    expect(powInt(c(2, 0), 0)).toEqual(c(1, 0));
    expect(powInt(c(1, 1), 1)).toEqual(c(1, 1));
    const z = c(0.3, -0.7);
    let r = c(1, 0);
    for (let i = 0; i < 7; i++) r = mul(r, z);
    const p = powInt(z, 7);
    expect(p.re).toBeCloseTo(r.re, 14);
    expect(p.im).toBeCloseTo(r.im, 14);
  });
  it('rejects negative or fractional exponents', () => {
    expect(() => powInt(c(1, 1), -1)).toThrow(RangeError);
    expect(() => powInt(c(1, 1), 1.5)).toThrow(RangeError);
  });
  it('detects non-finite values', () => {
    expect(isFiniteC(c(1, 2))).toBe(true);
    expect(isFiniteC(c(NaN, 0))).toBe(false);
    expect(isFiniteC(c(0, Infinity))).toBe(false);
  });
});
