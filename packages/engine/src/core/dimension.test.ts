import { describe, expect, it } from 'vitest';
import { boxCountingDimension, samplePath, samplePolygons, similarityDimension } from './dimension';
import { kochSnowflake, sierpinskiCarpet, sierpinskiTriangles } from './subdivide';

/** Carpet squares (x, y, side, rotation) as two triangles each. */
function squaresToTriangles(sq: Float32Array): Float32Array {
  const out = new Float32Array((sq.length / 4) * 12);
  for (let i = 0, o = 0; i < sq.length; i += 4) {
    const x = sq[i]!,
      y = sq[i + 1]!,
      h = sq[i + 2]! / 2;
    out.set([x - h, y - h, x + h, y - h, x + h, y + h, x - h, y - h, x + h, y + h, x - h, y + h], o);
    o += 12;
  }
  return out;
}

describe('similarityDimension', () => {
  it('is log copies / log (1 / ratio)', () => {
    expect(similarityDimension(8, 1 / 3)).toBe(Math.log(8) / Math.log(3));
    expect(similarityDimension(3, 1 / 2)).toBe(Math.log(3) / Math.log(2));
  });
  it('rejects ratios outside (0, 1) and fewer than one copy', () => {
    expect(() => similarityDimension(2, 1)).toThrow(RangeError);
    expect(() => similarityDimension(0, 0.5)).toThrow(RangeError);
  });
});

describe('samplePath', () => {
  it('places points along each segment at the given spacing, endpoints included', () => {
    const p = samplePath(new Float32Array([0, 0, 1, 0]), 0.25);
    expect([...p]).toEqual([0, 0, 0.25, 0, 0.5, 0, 0.75, 0, 1, 0]);
  });
});

describe('samplePolygons', () => {
  it('scatters about perArea points per unit area, all inside the triangles', () => {
    const tri = new Float32Array([0, 0, 1, 0, 0, 1]);
    const p = samplePolygons(tri, 1000);
    expect(p.length / 2).toBeGreaterThan(450);
    expect(p.length / 2).toBeLessThan(550);
    for (let i = 0; i < p.length; i += 2) expect(p[i]! + p[i + 1]!).toBeLessThanOrEqual(1 + 1e-6);
  });
});

describe('boxCountingDimension', () => {
  it('recovers the Sierpinski triangle, log 3 / log 2', () => {
    const r = boxCountingDimension(samplePolygons(sierpinskiTriangles(7, 0.5, 0), 2e6));
    expect(r.dimension).toBeCloseTo(Math.log(3) / Math.log(2), 1);
    expect(Math.abs(r.dimension - Math.log(3) / Math.log(2))).toBeLessThan(0.05);
    expect(r.r2).toBeGreaterThan(0.99);
    expect(r.samples.length).toBeGreaterThanOrEqual(4);
  });
  it('recovers the Koch curve, log 4 / log 3', () => {
    const r = boxCountingDimension(samplePath(kochSnowflake(6, 60, 1 / 3), 1 / 3000));
    expect(Math.abs(r.dimension - Math.log(4) / Math.log(3))).toBeLessThan(0.05);
    expect(r.r2).toBeGreaterThan(0.99);
  });
  it('recovers the Sierpinski carpet, log 8 / log 3', () => {
    const r = boxCountingDimension(samplePolygons(squaresToTriangles(sierpinskiCarpet(4, 1 / 3, 0)), 3e5));
    expect(Math.abs(r.dimension - Math.log(8) / Math.log(3))).toBeLessThan(0.05);
    expect(r.r2).toBeGreaterThan(0.99);
  });
  it('gives 2 for a filled square and 1 for a line', () => {
    expect(
      boxCountingDimension(samplePolygons(squaresToTriangles(new Float32Array([0, 0, 1, 0])), 2e5)).dimension,
    ).toBeCloseTo(2, 1);
    expect(boxCountingDimension(samplePath(new Float32Array([0, 0, 1, 1]), 1e-4)).dimension).toBeCloseTo(1, 1);
  });
  it('rejects fewer than two points', () => {
    expect(() => boxCountingDimension(new Float32Array([0, 0]))).toThrow(RangeError);
  });
});
