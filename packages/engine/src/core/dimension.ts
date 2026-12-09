/**
 * Fractal dimension, for the "Go deeper" layers: the exact similarity dimension of a
 * self-similar shape, and a box-counting estimate from sampled points.
 */
import { mulberry32 } from './rng';

/** Dimension of a shape made of `copies` copies of itself, each scaled by `ratio`: log N / log(1/r). */
export function similarityDimension(copies: number, ratio: number): number {
  if (!(copies >= 1)) throw new RangeError(`copies must be at least 1, got ${copies}`);
  if (!(ratio > 0 && ratio < 1)) throw new RangeError(`ratio must be between 0 and 1, got ${ratio}`);
  return Math.log(copies) / Math.log(1 / ratio);
}

/** Points every `spacing` along segments (x1, y1, x2, y2), both endpoints included. */
export function samplePath(segments: Float32Array, spacing: number): Float32Array {
  if (!(spacing > 0)) throw new RangeError(`spacing must be positive, got ${spacing}`);
  const out: number[] = [];
  for (let i = 0; i + 3 < segments.length; i += 4) {
    const x1 = segments[i]!,
      y1 = segments[i + 1]!,
      x2 = segments[i + 2]!,
      y2 = segments[i + 3]!;
    const n = Math.max(1, Math.round(Math.hypot(x2 - x1, y2 - y1) / spacing));
    for (let k = 0; k <= n; k++) out.push(x1 + ((x2 - x1) * k) / n, y1 + ((y2 - y1) * k) / n);
  }
  return Float32Array.from(out);
}

/**
 * Uniform random points inside triangles (x1, y1, x2, y2, x3, y3), about `perArea` per unit area.
 * Seeded, so the same shape always gives the same estimate.
 */
export function samplePolygons(tris: Float32Array, perArea: number, seed = 1): Float32Array {
  const rng = mulberry32(seed);
  const out: number[] = [];
  for (let i = 0; i + 5 < tris.length; i += 6) {
    const ax = tris[i]!,
      ay = tris[i + 1]!,
      bx = tris[i + 2]!,
      by = tris[i + 3]!,
      cx = tris[i + 4]!,
      cy = tris[i + 5]!;
    const area = Math.abs((bx - ax) * (cy - ay) - (cx - ax) * (by - ay)) / 2;
    const want = area * perArea;
    // stochastic rounding keeps tiny triangles represented on average
    const n = Math.floor(want) + (rng() < want - Math.floor(want) ? 1 : 0);
    for (let k = 0; k < n; k++) {
      let u = rng(),
        v = rng();
      if (u + v > 1) {
        u = 1 - u;
        v = 1 - v;
      }
      out.push(ax + u * (bx - ax) + v * (cx - ax), ay + u * (by - ay) + v * (cy - ay));
    }
  }
  return Float32Array.from(out);
}

export interface DimensionEstimate {
  dimension: number;
  r2: number;
  samples: { size: number; count: number }[];
}

/**
 * Box-counting estimate: count the grid boxes of each size that hold a point, then fit
 * log count against log(1 / size). Sizes default to 1/4 … 1/128 of the shape's extent
 * (the coarsest boxes only see the outline, so they are left out).
 */
export function boxCountingDimension(points: Float32Array, sizes?: number[]): DimensionEstimate {
  if (points.length < 4) throw new RangeError('need at least two points');
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (let i = 0; i + 1 < points.length; i += 2) {
    const x = points[i]!,
      y = points[i + 1]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const extent = Math.max(maxX - minX, maxY - minY) || 1;
  const grid = sizes ?? [4, 8, 16, 32, 64, 128].map((k) => extent / k);
  const samples = grid.map((size) => {
    const seen = new Set<number>();
    // points on the far edge belong to the last box, not to a new column
    const cols = Math.max(1, Math.ceil(extent / size - 1e-9));
    for (let i = 0; i + 1 < points.length; i += 2) {
      const ix = Math.min(cols - 1, Math.floor((points[i]! - minX) / size));
      const iy = Math.min(cols - 1, Math.floor((points[i + 1]! - minY) / size));
      seen.add(iy * cols + ix);
    }
    return { size, count: seen.size };
  });
  // least-squares line through (log 1/size, log count)
  const xs = samples.map((s) => Math.log(1 / s.size));
  const ys = samples.map((s) => Math.log(s.count));
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let sxy = 0,
    sxx = 0,
    syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (xs[i]! - mx) * (ys[i]! - my);
    sxx += (xs[i]! - mx) ** 2;
    syy += (ys[i]! - my) ** 2;
  }
  const dimension = sxx === 0 ? 0 : sxy / sxx;
  const r2 = sxx === 0 || syy === 0 ? 1 : (sxy * sxy) / (sxx * syy);
  return { dimension, r2, samples };
}
