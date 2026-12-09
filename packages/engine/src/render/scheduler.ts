/**
 * Decides what to render and when, so the canvas feels instant while you move
 * and sharpens once you stop:
 * - while interacting: one preview at 1/2 resolution (1/4 if the last took > 24 ms);
 *   a newer request aborts the one in flight, so only the latest preview lands;
 * - 150 ms after the last interactive request, or at once for a settled request:
 *   progressive passes 1/4 → 1/2 → full → 2×2 supersampled (skipping passes already
 *   shown, and supersampling on very large canvases);
 * - every pass is split into row tiles of at most `budget` estimated iteration steps,
 *   yielding to the event loop between tiles (no GPU watchdog resets, no frozen page).
 */
import type { EscapeSpec, ViewState } from '@iterra/shared';
import { requiredPrecision } from '../core/precision.ts';
import { viewToViewport } from '../core/viewport.ts';
import type { EscapeRenderer, RenderStats, Resolution } from './types.ts';

export interface FrameInfo {
  resolution: Resolution;
  /** True for the last pass of a settled view. */
  final: boolean;
  stats: RenderStats;
}
export interface SchedulerOptions {
  settleMs?: number;
  /** Estimated iteration steps (pixels × maxIter) per submitted tile. */
  budget?: number;
  slowPreviewMs?: number;
  /** Supersampling is skipped above this many canvas pixels. */
  maxSupersamplePixels?: number;
  yieldFn?: () => Promise<void>;
  onFrame?: (f: FrameInfo) => void;
  onError?: (e: unknown) => void;
}
export interface Scheduler {
  setSize(widthPx: number, heightPx: number): void;
  request(spec: EscapeSpec, view: ViewState, interacting: boolean): void;
  dispose(): void;
}

const PASSES: readonly Resolution[] = [0.25, 0.5, 1, 2];
const isAbort = (e: unknown) => e instanceof DOMException && e.name === 'AbortError';
const defaultYield = () => new Promise<void>((r) => setTimeout(r, 0));

/** Row ranges for one pass: each within the budget, at least one row, aligned to whole sample blocks. */
export function planTiles(w: number, h: number, r: Resolution, maxIter: number, budget: number): [number, number][] {
  const perRow = w * r * r * maxIter;
  const block = r < 1 ? Math.round(1 / r) : 1;
  let rows = Math.max(1, Math.floor(budget / perRow));
  rows = Math.max(block, Math.floor(rows / block) * block);
  if (rows >= h) return [[0, h]];
  const tiles: [number, number][] = [];
  for (let a = 0; a < h; a += rows) tiles.push([a, Math.min(h, a + rows)]);
  return tiles;
}

export function createScheduler(renderer: EscapeRenderer, opts: SchedulerOptions = {}): Scheduler {
  const settleMs = opts.settleMs ?? 150;
  const budget = opts.budget ?? 4e8;
  const slowMs = opts.slowPreviewMs ?? 24;
  const maxSS = opts.maxSupersamplePixels ?? 4_200_000;
  const yieldFn = opts.yieldFn ?? defaultYield;
  let size: [number, number] | null = null;
  let controller: AbortController | null = null;
  let settle: ReturnType<typeof setTimeout> | undefined;
  let lastPreviewMs = 0;

  const fail = (e: unknown) => {
    if (!isAbort(e)) opts.onError?.(e);
  };

  async function progressive(
    spec: EscapeSpec,
    view: ViewState,
    after: Resolution | null,
    signal: AbortSignal,
  ): Promise<void> {
    const [w, h] = size!;
    const vp = viewToViewport(view, w, h);
    const precision = requiredPrecision(view, h);
    const passes = PASSES.filter((r) => (after === null || r > after) && (r < 2 || w * h <= maxSS));
    for (const [i, r] of passes.entries()) {
      const tiles = planTiles(w, h, r, spec.maxIter, budget);
      let stats: RenderStats | null = null;
      for (const rows of tiles) {
        const s = await renderer.render(spec, vp, {
          quality: 'full',
          precision,
          resolution: r,
          signal,
          ...(tiles.length > 1 ? { rows } : {}),
        });
        stats = stats ? { ...s, ms: stats.ms + s.ms, pixels: stats.pixels + s.pixels } : s;
        if (signal.aborted) return;
        if (tiles.length > 1) await yieldFn();
      }
      if (signal.aborted) return;
      opts.onFrame?.({ resolution: r, final: i === passes.length - 1, stats: stats! });
      await yieldFn();
    }
  }

  return {
    setSize(widthPx, heightPx) {
      size = [Math.max(1, Math.round(widthPx)), Math.max(1, Math.round(heightPx))];
    },

    request(spec, view, interacting) {
      controller?.abort();
      clearTimeout(settle);
      const ac = new AbortController();
      controller = ac;
      if (!size) return fail(new Error('scheduler.setSize must be called before request'));
      const [w, h] = size;
      let vp;
      try {
        vp = viewToViewport(view, w, h);
      } catch (e) {
        return fail(e);
      }
      if (!interacting) {
        void progressive(spec, view, null, ac.signal).catch(fail);
        return;
      }
      const r: Resolution = lastPreviewMs > slowMs ? 0.25 : 0.5;
      renderer
        .render(spec, vp, {
          quality: 'preview',
          precision: requiredPrecision(view, h),
          resolution: r,
          signal: ac.signal,
        })
        .then((stats) => {
          lastPreviewMs = stats.ms;
          if (!ac.signal.aborted) opts.onFrame?.({ resolution: r, final: false, stats });
        }, fail);
      settle = setTimeout(() => {
        if (!ac.signal.aborted) void progressive(spec, view, r, ac.signal).catch(fail);
      }, settleMs);
    },

    dispose() {
      controller?.abort();
      clearTimeout(settle);
    },
  };
}
