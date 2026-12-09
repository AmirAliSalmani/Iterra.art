import { describe, expect, it } from 'vitest';
import { mulberry32 } from './rng';
import { bounds, chaosGame, fernMaps } from './ifs';

const BARNSLEY = [
  { a: 0, b: 0, c: 0, d: 0.16, e: 0, f: 0, p: 0.01 },
  { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0, f: 1.6, p: 0.85 },
  { a: 0.2, b: -0.26, c: 0.23, d: 0.22, e: 0, f: 1.6, p: 0.07 },
  { a: -0.15, b: 0.28, c: 0.26, d: 0.24, e: 0, f: 0.44, p: 0.07 },
];

describe('mulberry32', () => {
  it('gives the same sequence for the same seed', () => {
    const a = mulberry32(42);
    const b = mulberry32(42);
    for (let i = 0; i < 100; i++) expect(a()).toBe(b());
  });
  it('gives a different sequence for a different seed, all in [0, 1)', () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    let same = 0;
    for (let i = 0; i < 100; i++) {
      const x = a();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      if (x === b()) same++;
    }
    expect(same).toBe(0);
  });
});

describe('fernMaps', () => {
  it('equals the published Barnsley coefficients at lean 0, size 0.85', () => {
    const maps = fernMaps(0, 0.85);
    expect(maps).toHaveLength(4);
    maps.forEach((m, i) => {
      const want = BARNSLEY[i]!;
      for (const k of ['a', 'b', 'c', 'd', 'e', 'f', 'p'] as const) expect(m[k]).toBeCloseTo(want[k], 12);
    });
  });
  it('lean and size change only the two leaflet maps', () => {
    const base = fernMaps(0, 0.85);
    const bent = fernMaps(10, 0.6);
    expect(bent[0]).toEqual(base[0]);
    expect(bent[1]).toEqual(base[1]);
    expect(bent[2]).not.toEqual(base[2]);
    expect(bent[3]).not.toEqual(base[3]);
    const det = (m: (typeof base)[number]) => Math.abs(m.a * m.d - m.b * m.c);
    expect(det(bent[2]!)).toBeCloseTo(det(base[2]!) * (0.6 / 0.85) ** 2, 12);
  });
});

describe('chaosGame', () => {
  it('keeps the classic fern inside its known bounds', () => {
    const pts = chaosGame(fernMaps(0, 0.85), 200_000, mulberry32(7));
    expect(pts).toHaveLength(400_000);
    const b = bounds(pts);
    expect(b.minX).toBeGreaterThan(-2.2);
    expect(b.maxX).toBeLessThan(2.7);
    expect(b.minY).toBeGreaterThanOrEqual(0);
    expect(b.maxY).toBeLessThan(10);
  });
  it('is deterministic for a seed', () => {
    const a = chaosGame(fernMaps(0, 0.85), 5000, mulberry32(3));
    const b = chaosGame(fernMaps(0, 0.85), 5000, mulberry32(3));
    expect(a).toEqual(b);
  });
  it('clamps the count to 1 000 and 5 000 000', () => {
    expect(chaosGame(fernMaps(0, 0.85), 10, mulberry32(1))).toHaveLength(2000);
    expect(chaosGame(fernMaps(0, 0.85), 9e9, mulberry32(1))).toHaveLength(10_000_000);
  });
});

describe('bounds', () => {
  it('reads interleaved x, y pairs', () => {
    expect(bounds(new Float32Array([1, 2, -3, 5, 0, -1]))).toEqual({ minX: -3, maxX: 1, minY: -1, maxY: 5 });
  });
});
