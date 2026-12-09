import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  GeometryTooLargeError,
  countFor,
  dragonCurve,
  kochSnowflake,
  sierpinskiCarpet,
  sierpinskiTriangles,
} from './subdivide';
import { expand, turtle } from './lsystem';

const dist = (s: Float32Array, i: number) => Math.hypot(s[i + 2]! - s[i]!, s[i + 3]! - s[i + 1]!);

afterEach(() => vi.restoreAllMocks());

describe('counts', () => {
  it('matches the closed forms', () => {
    expect(countFor('sierpinskiTriangle', 4)).toBe(81);
    expect(countFor('sierpinskiCarpet', 3)).toBe(512);
    expect(countFor('koch', 4)).toBe(768);
    expect(countFor('dragon', 10)).toBe(1024);
  });
});

describe('sierpinskiTriangles', () => {
  it('has 3^depth triangles of six numbers each', () => {
    expect(sierpinskiTriangles(4, 0.5, 0)).toHaveLength(81 * 6);
  });
  it('depth 0 is one unit equilateral triangle centred on the origin', () => {
    const t = sierpinskiTriangles(0, 0.5, 0);
    const sides = [0, 2, 4].map((i) => Math.hypot(t[(i + 2) % 6]! - t[i]!, t[(i + 3) % 6]! - t[i + 1]!));
    sides.forEach((s) => expect(s).toBeCloseTo(1, 5));
    expect((t[0]! + t[2]! + t[4]!) / 3).toBeCloseTo(0, 5);
    expect((t[1]! + t[3]! + t[5]!) / 3).toBeCloseTo(0, 5);
  });
  it('scale is the sub-triangle ratio: depth 1 at 0.4 gives sides of 0.4', () => {
    const t = sierpinskiTriangles(1, 0.4, 0);
    expect(Math.hypot(t[2]! - t[0]!, t[3]! - t[1]!)).toBeCloseTo(0.4, 5);
  });
  it('angle turns each sub-triangle about its own centre, keeping its size', () => {
    const a = sierpinskiTriangles(1, 0.5, 0);
    const b = sierpinskiTriangles(1, 0.5, 30);
    const centre = (t: Float32Array) => [(t[0]! + t[2]! + t[4]!) / 3, (t[1]! + t[3]! + t[5]!) / 3];
    expect(centre(b)[0]).toBeCloseTo(centre(a)[0]!, 5);
    expect(centre(b)[1]).toBeCloseTo(centre(a)[1]!, 5);
    expect(b[0]).not.toBeCloseTo(a[0]!, 3);
    expect(Math.hypot(b[2]! - b[0]!, b[3]! - b[1]!)).toBeCloseTo(0.5, 5);
  });
});

describe('sierpinskiCarpet', () => {
  it('has 8^depth squares of x, y, size, rotation; scale is the sub-square ratio', () => {
    const c = sierpinskiCarpet(3, 1 / 3, 15);
    expect(c).toHaveLength(512 * 4);
    expect(c[2]).toBeCloseTo(1 / 27, 6);
    expect(c[3]).toBeCloseTo((3 * 15 * Math.PI) / 180, 6);
  });
  it('leaves the centre square empty and keeps corners inside the parent', () => {
    const c = sierpinskiCarpet(1, 1 / 3, 0);
    for (let i = 0; i < c.length; i += 4) {
      expect(Math.hypot(c[i]!, c[i + 1]!)).toBeGreaterThan(0.3);
      expect(Math.abs(c[i]!) + c[i + 2]! / 2).toBeLessThanOrEqual(0.5 + 1e-6);
    }
    const d = sierpinskiCarpet(1, 0.25, 0);
    expect(d[2]).toBeCloseTo(0.25, 6);
    expect(Math.abs(d[0]!) + d[2]! / 2).toBeCloseTo(0.5, 6);
  });
});

describe('kochSnowflake', () => {
  it('depth 0 is three equal segments forming a closed equilateral triangle', () => {
    const s = kochSnowflake(0, 60, 1 / 3);
    expect(s).toHaveLength(12);
    [0, 4, 8].forEach((i) => expect(dist(s, i)).toBeCloseTo(1, 5));
    expect(s[10]).toBeCloseTo(s[0]!, 5);
    expect(s[11]).toBeCloseTo(s[1]!, 5);
  });
  it('depth 4 has 768 segments, each a third smaller per level', () => {
    const s = kochSnowflake(4, 60, 1 / 3);
    expect(s).toHaveLength(768 * 4);
    expect(dist(s, 0)).toBeCloseTo(1 / 81, 5);
  });
  it('scale is the spike length ratio and angle its steepness', () => {
    // one side, depth 1: outer pieces (1 - r) / 2, spike legs (r / 2) / cos θ
    const s = kochSnowflake(1, 45, 0.4);
    expect(dist(s, 0)).toBeCloseTo(0.3, 5);
    expect(dist(s, 4)).toBeCloseTo(0.2 / Math.cos(Math.PI / 4), 5);
    expect(dist(s, 12)).toBeCloseTo(0.3, 5);
  });
  it('bumps point outward, so the classic snowflake encloses the triangle', () => {
    const s = kochSnowflake(1, 60, 1 / 3);
    // the top side lies at y = h/3; an outward bump on it rises a further √3/6 above it
    const h = Math.sqrt(3) / 2;
    let maxY = -Infinity;
    for (let i = 1; i < s.length; i += 2) maxY = Math.max(maxY, s[i]!);
    expect(maxY).toBeCloseTo(h / 3 + Math.sqrt(3) / 6, 5);
  });
});

describe('dragonCurve', () => {
  it('has 2^depth segments', () => {
    expect(dragonCurve(10, 90)).toHaveLength(1024 * 4);
  });
  it('ends at (1+i)^n, normalised to unit distance from the start', () => {
    for (const n of [1, 5, 10]) {
      const s = dragonCurve(n, 90);
      const ex = s[s.length - 2]! - s[0]!;
      const ey = s[s.length - 1]! - s[1]!;
      expect(ex).toBeCloseTo(Math.cos((n * Math.PI) / 4), 4);
      expect(ey).toBeCloseTo(Math.sin((n * Math.PI) / 4), 4);
    }
  });
});

describe('size guards', () => {
  it('throws GeometryTooLargeError before allocating anything', () => {
    expect(countFor('dragon', 19)).toBe(2 ** 19);
    const spy = vi.spyOn(globalThis, 'Float32Array');
    let err: unknown;
    try {
      dragonCurve(19, 90);
    } catch (e) {
      err = e;
    }
    expect(err).toBeInstanceOf(GeometryTooLargeError);
    expect(err).toMatchObject({ predicted: 2 ** 19, limit: 2 ** 18 });
    expect(spy).not.toHaveBeenCalled();
  });
  it('guards every construction at its own limit', () => {
    expect(() => sierpinskiTriangles(11, 0.5, 0)).toThrow(GeometryTooLargeError);
    expect(() => sierpinskiCarpet(7, 1 / 3, 0)).toThrow(GeometryTooLargeError);
    expect(() => kochSnowflake(9, 60, 1 / 3)).toThrow(GeometryTooLargeError);
    expect(() => sierpinskiTriangles(10, 0.5, 0)).not.toThrow();
  });
  it('rejects negative or fractional depth', () => {
    expect(() => dragonCurve(-1, 90)).toThrow(RangeError);
    expect(() => kochSnowflake(1.5, 60, 1 / 3)).toThrow(RangeError);
  });
});

describe('lsystem', () => {
  it('expands rules in parallel', () => {
    expect(expand('A', { A: 'AB', B: 'A' }, 3)).toBe('ABAAB');
  });
  it('walks the turtle: F draws, + turns left', () => {
    expect([...turtle('F+F', 90)]).toEqual([0, 0, 1, 0, 1, 0, 1, 1].map((v) => expect.closeTo(v, 9)));
  });
});
