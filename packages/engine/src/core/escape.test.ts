import { describe, expect, it } from 'vitest';
import { c, type Complex } from './complex.ts';
import { distanceEstimate, iterate, seedFor, smoothIter, stepFor, trapDistance } from './escape.ts';

function expectClose(a: Complex, b: Complex, eps: number) {
  expect(Math.abs(a.re - b.re)).toBeLessThan(eps);
  expect(Math.abs(a.im - b.im)).toBeLessThan(eps);
}

describe('escape-time iteration', () => {
  const m2 = stepFor('mandelbrot', 2);

  it('c = 1 escapes radius 2 on step 3 (0, 1, 2, 5)', () => {
    expect(iterate(c(0, 0), c(1, 0), m2, 100, 2)).toMatchObject({ n: 3, escaped: true });
  });
  it('c = −2 stays bounded (tip of the antenna)', () => {
    expect(iterate(c(0, 0), c(-2, 0), m2, 100, 2)).toMatchObject({ n: 100, escaped: false });
  });
  it('c = i is in the set (pre-periodic orbit)', () => {
    expect(iterate(c(0, 0), c(0, 1), m2, 1000, 2).escaped).toBe(false);
  });
  it('Burning Ship folds both parts to positive before powering: (1+i)^2 = 2i', () => {
    expectClose(stepFor('burningShip', 2)(c(-1, -1), c(0, 0)), c(0, 2), 1e-12);
  });
  it('Tricorn conjugates first: conj(i)^2 = −1', () => {
    expectClose(stepFor('tricorn', 2)(c(0, 1), c(0, 0)), c(-1, 0), 1e-12);
  });
  it('the origin is in every Mandelbrot power 2–8', () => {
    for (const p of [2, 3, 4, 5, 6, 7, 8])
      expect(iterate(c(0, 0), c(0, 0), stepFor('mandelbrot', p), 50, 2).escaped).toBe(false);
  });
  it('higher powers use z^p', () => {
    expectClose(stepFor('mandelbrot', 3)(c(0, 1), c(1, 0)), c(1, -1), 1e-12);
  });
  it('a non-finite orbit counts as escaped', () => {
    const r = iterate(c(1e200, 0), c(0, 0), m2, 10, 1e300);
    expect(r.escaped).toBe(true);
  });
  it('rejects an unknown variant', () => {
    // @ts-expect-error testing a hostile value
    expect(() => stepFor('nope', 2)).toThrow();
  });
});

describe('smooth colouring', () => {
  it('stays within one of the whole count (plan case)', () => {
    const r = iterate(c(0, 0), c(0.3, 0.5), stepFor('mandelbrot', 2), 500, 256);
    expect(Math.abs(smoothIter(r, 2) - r.n)).toBeLessThan(1);
  });
  it('stays within one of the whole count for escaping points at any bailout', () => {
    for (const B of [2, 256, 1e6])
      for (const p of [2, 3]) {
        const r = iterate(c(0, 0), c(0.6, 0.6), stepFor('mandelbrot', p), 500, B);
        expect(r.escaped).toBe(true);
        const v = smoothIter(r, p, B);
        expect(v - r.n).toBeGreaterThanOrEqual(0);
        expect(v - r.n).toBeLessThan(1);
      }
  });
  it('returns n for points that never escape', () => {
    const r = iterate(c(0, 0), c(0, 0), stepFor('mandelbrot', 2), 50, 2);
    expect(smoothIter(r, 2)).toBe(50);
  });
  it('is continuous across a band boundary', () => {
    const f = (x: number) => smoothIter(iterate(c(0, 0), c(x, 0.9), stepFor('mandelbrot', 2), 500, 1e6), 2, 1e6);
    for (let x = 0.2; x < 0.4; x += 0.001) expect(Math.abs(f(x + 0.0001) - f(x))).toBeLessThan(0.2);
  });
});

describe('seeds', () => {
  it('Mandelbrot mode starts at 0 with c = pixel', () => {
    expect(seedFor('mandelbrot', c(0.1, 0.2), c(9, 9))).toEqual({ z0: c(0, 0), c: c(0.1, 0.2) });
  });
  it('Julia mode starts at the pixel with c = juliaC', () => {
    expect(seedFor('julia', c(0.1, 0.2), c(-0.8, 0.156))).toEqual({ z0: c(0.1, 0.2), c: c(-0.8, 0.156) });
  });
});

describe('distance estimate', () => {
  it('is positive outside the set', () => {
    expect(distanceEstimate(c(0.5, 0.5), 500, 1e6, 2)).toBeGreaterThan(0);
  });
  it('is zero inside', () => {
    expect(distanceEstimate(c(-0.5, 0), 500, 1e6, 2)).toBe(0);
  });
  it('approximates the true distance from c = 2 to the set (tip at 0.25 on the real axis)', () => {
    const d = distanceEstimate(c(2, 0), 500, 1e6, 2);
    // The estimate is within a factor of 4 of the true distance (Koebe 1/4 theorem): 0.25 ≤ d/1.75·4.
    expect(d).toBeGreaterThan(1.75 / 4);
    expect(d).toBeLessThan(1.75 * 2);
  });
  it('works for higher powers', () => {
    expect(distanceEstimate(c(1, 1), 500, 1e6, 3)).toBeGreaterThan(0);
  });
});

describe('orbit traps', () => {
  it('measures distance to the origin, the axes cross and the unit circle', () => {
    expect(trapDistance(c(3, 4), 'point')).toBe(5);
    expect(trapDistance(c(3, -0.5), 'cross')).toBe(0.5);
    expect(trapDistance(c(0, 0.25), 'circle')).toBe(0.75);
    expect(trapDistance(c(3, 4), 'none')).toBe(Infinity);
  });
});
