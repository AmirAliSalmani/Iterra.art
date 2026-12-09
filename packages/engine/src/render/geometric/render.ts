/**
 * Geometric fractals on a 2D canvas: Sierpinski shapes as filled polygons (WebGL2
 * instanced on a private canvas and composited, or Canvas 2D), Koch and Dragon as
 * strokes coloured along their length, and the Barnsley fern as a point-density
 * image built in a worker. The background is the spec's interior colour.
 * Sizes are checked before anything is built: a depth past the limit resolves to
 * { error: 'too-large' } and nothing is drawn.
 */
import type { GeometricKind, GeometricSpec, ViewState } from '@iterra/shared';
import { bounds, chaosGame, fernMaps } from '../../core/ifs.ts';
import { paletteLUT } from '../../core/palette.ts';
import { mulberry32 } from '../../core/rng.ts';
import {
  countFor,
  dragonCurve,
  GEOMETRY_LIMITS,
  GeometryTooLargeError,
  kochSnowflake,
  sierpinskiCarpet,
  sierpinskiTriangles,
} from '../../core/subdivide.ts';
import { PALETTE_SIZE } from '../cpu/escape-kernel.ts';
import type { RenderStats } from '../types.ts';
import { densityToRGBA } from './density.ts';
import { fernHistogram, fernPoints, type FernJob } from './fern.ts';
import type { FernMessage, FernRequest } from './geometric.worker.ts';
import { alignPath, drawPaths } from './paths.ts';
import {
  createPolygonGL,
  drawPolygons2D,
  squaresToInstances,
  trianglesToInstances,
  type PolygonGL,
} from './polygons.ts';
import { planeToPixel } from './transform.ts';

export type GeometricStats = RenderStats & { items: number };
export type TooLarge = { error: 'too-large'; predicted: number; limit: number };
export interface GeometricOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number) => void;
  /** Use a worker for the fern (default: when Worker exists). */
  worker?: boolean;
}

type Ctx2D = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
const abortError = () => new DOMException('The render was cancelled', 'AbortError');

/** Built geometry is cached by its shape parameters, so panning and recolouring never rebuild it. */
const shapeCache = new Map<string, Float32Array>();
function cached(key: string, build: () => Float32Array): Float32Array {
  let v = shapeCache.get(key);
  if (!v) {
    v = build();
    if (shapeCache.size >= 4) shapeCache.delete(shapeCache.keys().next().value!);
    shapeCache.set(key, v);
  }
  return v;
}

const boundsCache = new Map<GeometricKind, { minX: number; maxX: number; minY: number; maxY: number }>();
function kindBounds(kind: GeometricKind) {
  let b = boundsCache.get(kind);
  if (!b) {
    const pts =
      kind === 'barnsleyFern'
        ? chaosGame(fernMaps(0, 0.85), 50_000, mulberry32(1))
        : kind === 'sierpinskiTriangle'
          ? sierpinskiTriangles(0, 0.5, 0)
          : kind === 'sierpinskiCarpet'
            ? new Float32Array([-0.5, -0.5, 0.5, 0.5])
            : kind === 'koch'
              ? kochSnowflake(4, 60, 1 / 3)
              : alignPath(dragonCurve(14, 90));
    b = bounds(pts);
    // The fern's stem starts at the origin, which a random sample rarely reaches exactly.
    if (kind === 'barnsleyFern') b = { ...b, minY: Math.min(b.minY, 0) };
    boundsCache.set(kind, b);
  }
  return b;
}

const short = (x: number) => String(Number(x.toPrecision(6)));

/** A view that frames the kind's default shape with a margin (90 % of the limiting edge). */
export function fitView(kind: GeometricKind, w: number, h: number): ViewState {
  const b = kindBounds(kind);
  const bw = Math.max(1e-9, b.maxX - b.minX);
  const bh = Math.max(1e-9, b.maxY - b.minY);
  const unitsPerPx = Math.max(bw / (0.9 * w), bh / (0.9 * h));
  return {
    cx: short((b.minX + b.maxX) / 2),
    cy: short((b.minY + b.maxY) / 2),
    zoom: short(4 / (unitsPerPx * Math.min(w, h))),
    rotationDeg: 0,
  };
}

function tooLarge(spec: GeometricSpec): TooLarge | null {
  if (spec.kind === 'barnsleyFern') return null;
  const predicted = countFor(spec.kind, spec.depth);
  const limit = GEOMETRY_LIMITS[spec.kind];
  return predicted > limit ? { error: 'too-large', predicted, limit } : null;
}

let polygonGL: PolygonGL | null | undefined;

function fernInWorker(job: FernJob, opts: GeometricOptions): Promise<Uint32Array> {
  return new Promise((resolve, reject) => {
    const w = new Worker(new URL('./geometric.worker.ts', import.meta.url), { type: 'module' });
    const stop = () => {
      w.terminate();
      reject(abortError());
    };
    opts.signal?.addEventListener('abort', stop, { once: true });
    w.onmessage = (e: MessageEvent<FernMessage>) => {
      if ('progress' in e.data) opts.onProgress?.(e.data.progress);
      else {
        opts.signal?.removeEventListener('abort', stop);
        w.terminate();
        resolve(e.data.hist);
      }
    };
    w.onerror = (e) => {
      opts.signal?.removeEventListener('abort', stop);
      w.terminate();
      reject(e.error ?? new Error('fern worker failed'));
    };
    w.postMessage({ ...job, id: 1 } satisfies FernRequest);
  });
}

async function fernInline(job: FernJob, opts: GeometricOptions): Promise<Uint32Array> {
  const gen = fernHistogram(job);
  for (;;) {
    if (opts.signal?.aborted) throw abortError();
    const step = gen.next();
    if (step.done) return step.value;
    opts.onProgress?.(step.value);
    await new Promise((r) => setTimeout(r, 0));
  }
}

export async function renderGeometric(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  spec: GeometricSpec,
  view: ViewState,
  opts: GeometricOptions = {},
): Promise<GeometricStats | TooLarge> {
  if (opts.signal?.aborted) throw abortError();
  const big = tooLarge(spec);
  if (big) return big;
  const t0 = performance.now();
  const ctx = canvas.getContext('2d') as Ctx2D | null;
  if (!ctx) throw new Error('renderGeometric needs a canvas that can give a 2d context');
  const w = canvas.width;
  const h = canvas.height;
  const xf = planeToPixel(view, w, h);
  const lut = paletteLUT(spec.color.stops, PALETTE_SIZE);
  const { density, offset } = spec.color;
  let items: number;
  let backend: RenderStats['backend'] = 'cpu';

  const paintBackground = () => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = spec.color.interior;
    ctx.fillRect(0, 0, w, h);
  };

  try {
    if (spec.kind === 'sierpinskiTriangle' || spec.kind === 'sierpinskiCarpet') {
      const key = `${spec.kind}:${spec.depth}:${spec.angleDeg}:${spec.scale}`;
      const shapes = cached(key, () =>
        spec.kind === 'sierpinskiTriangle'
          ? sierpinskiTriangles(spec.depth, spec.scale, spec.angleDeg)
          : sierpinskiCarpet(spec.depth, spec.scale, spec.angleDeg),
      );
      const inst =
        spec.kind === 'sierpinskiTriangle'
          ? trianglesToInstances(shapes, density, offset)
          : squaresToInstances(shapes, density, offset);
      items = spec.kind === 'sierpinskiTriangle' ? shapes.length / 6 : shapes.length / 4;
      if (opts.signal?.aborted) throw abortError();
      paintBackground();
      polygonGL ??= createPolygonGL();
      if (polygonGL) {
        ctx.drawImage(polygonGL.draw(inst, xf, lut, w, h), 0, 0);
        backend = 'webgl2';
      } else drawPolygons2D(ctx, inst, xf, lut);
    } else if (spec.kind === 'koch' || spec.kind === 'dragon') {
      const key = `${spec.kind}:${spec.depth}:${spec.angleDeg}:${spec.scale}`;
      const segs = cached(key, () =>
        spec.kind === 'koch'
          ? kochSnowflake(spec.depth, spec.angleDeg, spec.scale)
          : alignPath(dragonCurve(spec.depth, spec.angleDeg)),
      );
      items = segs.length / 4;
      if (opts.signal?.aborted) throw abortError();
      paintBackground();
      const lineWidth = Math.max(1, Math.min(w, h) / (spec.kind === 'koch' ? 450 : 700));
      drawPaths(ctx, segs, xf, lut, { density, offset }, lineWidth);
    } else {
      const job: FernJob = { leanDeg: spec.angleDeg, size: spec.scale, points: fernPoints(spec.depth), xf, w, h };
      items = job.points;
      const useWorker = opts.worker ?? typeof Worker !== 'undefined';
      const hist = useWorker ? await fernInWorker(job, opts) : await fernInline(job, opts);
      if (opts.signal?.aborted) throw abortError();
      const img = ctx.createImageData(w, h);
      img.data.set(densityToRGBA(hist, lut, spec.color.interior));
      ctx.putImageData(img, 0, 0);
    }
  } catch (e) {
    if (e instanceof GeometryTooLargeError) return { error: 'too-large', predicted: e.predicted, limit: e.limit };
    throw e;
  }
  opts.onProgress?.(1);
  return { backend, precision: 'f32', ms: performance.now() - t0, pixels: w * h, items };
}
