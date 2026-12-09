/**
 * Iterated function systems drawn with the chaos game.
 * A map sends (x, y) to (a·x + b·y + e, c·x + d·y + f) and is chosen with probability p.
 */
export type AffineMap = { a: number; b: number; c: number; d: number; e: number; f: number; p: number };

export const MIN_POINTS = 1_000;
export const MAX_POINTS = 5_000_000;

/** Classic size of the leaflet maps, at which fernMaps returns Barnsley's published fern. */
const CLASSIC_SIZE = 0.85;

const STEM: AffineMap = { a: 0, b: 0, c: 0, d: 0.16, e: 0, f: 0, p: 0.01 };
const FROND: AffineMap = { a: 0.85, b: 0.04, c: -0.04, d: 0.85, e: 0, f: 1.6, p: 0.85 };
const LEFT: AffineMap = { a: 0.2, b: -0.26, c: 0.23, d: 0.22, e: 0, f: 1.6, p: 0.07 };
const RIGHT: AffineMap = { a: -0.15, b: 0.28, c: 0.26, d: 0.24, e: 0, f: 0.44, p: 0.07 };

/** Rotate the linear part of a map by `deg` and scale it by `k`, keeping its offset. */
function rotateScale(m: AffineMap, deg: number, k: number): AffineMap {
  if (deg === 0 && k === 1) return { ...m };
  const t = (deg * Math.PI) / 180;
  const cos = Math.cos(t) * k;
  const sin = Math.sin(t) * k;
  return {
    a: cos * m.a - sin * m.c,
    b: cos * m.b - sin * m.d,
    c: sin * m.a + cos * m.c,
    d: sin * m.b + cos * m.d,
    e: m.e,
    f: m.f,
    p: m.p,
  };
}

/**
 * Barnsley fern maps. `leanDeg` rotates and `size` scales the two leaflet maps;
 * lean 0 and size 0.85 give the published coefficients.
 */
export function fernMaps(leanDeg: number, size: number): AffineMap[] {
  const k = size / CLASSIC_SIZE;
  return [{ ...STEM }, { ...FROND }, rotateScale(LEFT, leanDeg, k), rotateScale(RIGHT, leanDeg, k)];
}

/**
 * Play the chaos game: `count` points (clamped to 1 000–5 000 000) as interleaved x, y pairs.
 * The first `burnIn` iterations are discarded so the orbit has settled on the attractor.
 */
export function chaosGame(maps: readonly AffineMap[], count: number, rng: () => number, burnIn = 20): Float32Array {
  const n = Math.min(MAX_POINTS, Math.max(MIN_POINTS, Math.floor(Number.isFinite(count) ? count : MIN_POINTS)));
  const total = maps.reduce((s, m) => s + m.p, 0);
  const cumulative = new Float64Array(maps.length);
  let acc = 0;
  maps.forEach((m, i) => {
    acc += m.p / total;
    cumulative[i] = acc;
  });
  const out = new Float32Array(n * 2);
  let x = 0;
  let y = 0;
  for (let i = -burnIn; i < n; i++) {
    const r = rng();
    let j = 0;
    while (j < maps.length - 1 && r >= cumulative[j]!) j++;
    const m = maps[j]!;
    const nx = m.a * x + m.b * y + m.e;
    y = m.c * x + m.d * y + m.f;
    x = nx;
    if (i >= 0) {
      out[2 * i] = x;
      out[2 * i + 1] = y;
    }
  }
  return out;
}

/** Bounding box of interleaved x, y pairs. */
export function bounds(points: Float32Array): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (let i = 0; i + 1 < points.length; i += 2) {
    const x = points[i]!;
    const y = points[i + 1]!;
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}
