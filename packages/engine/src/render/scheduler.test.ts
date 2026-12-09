import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSpec, type EscapeSpec, type ViewState } from '@iterra/shared';
import type { Viewport } from '../core/viewport.ts';
import { createScheduler, planTiles, type FrameInfo } from './scheduler.ts';
import type { EscapeRenderer, RenderOptions, RenderStats } from './types.ts';

interface Call {
  opts: RenderOptions;
  vp: Viewport;
  spec: EscapeSpec;
  done: boolean;
  aborted: boolean;
}

/** Each render takes `ms(opts)` of fake time and rejects with AbortError if its signal fires first. */
function fakeRenderer(ms: (o: RenderOptions) => number = () => 10) {
  const calls: Call[] = [];
  const r: EscapeRenderer = {
    backend: 'webgl2',
    render(spec, vp, opts) {
      const call: Call = { opts, vp, spec, done: false, aborted: false };
      calls.push(call);
      const t = ms(opts);
      return new Promise<RenderStats>((resolve, reject) => {
        const timer = setTimeout(() => {
          call.done = true;
          resolve({ backend: 'webgl2', precision: opts.precision, ms: t, pixels: 1 });
        }, t);
        opts.signal?.addEventListener('abort', () => {
          clearTimeout(timer);
          call.aborted = true;
          reject(new DOMException('aborted', 'AbortError'));
        });
      });
    },
    resize() {},
    readPixels: async () => new Uint8ClampedArray(0),
    dispose() {},
  };
  return { r, calls };
}

const spec = defaultSpec('escape');
const view: ViewState = spec.view;
const yieldFn = () => Promise.resolve();

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

function setup(ms?: (o: RenderOptions) => number, extra: Parameters<typeof createScheduler>[1] = {}) {
  const fake = fakeRenderer(ms);
  const frames: FrameInfo[] = [];
  const s = createScheduler(fake.r, { yieldFn, onFrame: (f) => frames.push(f), ...extra });
  s.setSize(800, 600);
  return { ...fake, frames, s };
}
/** The sequence of passes, with the row tiles of one pass collapsed. */
const resolutions = (calls: Call[]) =>
  calls
    .map((c) => c.opts.resolution)
    .filter((r, i, all) => i === 0 || r !== all[i - 1] || calls[i]!.opts.rows?.[0] === 0);

describe('scheduler during interaction', () => {
  it('only the last preview completes', async () => {
    const { s, calls, frames } = setup();
    s.request(spec, view, true);
    await vi.advanceTimersByTimeAsync(5);
    s.request(spec, { ...view, zoom: '1.1' }, true);
    await vi.advanceTimersByTimeAsync(5);
    s.request(spec, { ...view, zoom: '1.2' }, true);
    await vi.advanceTimersByTimeAsync(10);
    expect(calls.map((c) => [c.aborted, c.done])).toEqual([
      [true, false],
      [true, false],
      [false, true],
    ]);
    expect(frames).toHaveLength(1);
    expect(frames[0]).toMatchObject({ resolution: 0.5, final: false });
  });

  it('renders full detail 150 ms after the last request, not before', async () => {
    const { s, calls } = setup();
    s.request(spec, view, true);
    await vi.advanceTimersByTimeAsync(149);
    expect(resolutions(calls)).toEqual([0.5]);
    await vi.advanceTimersByTimeAsync(1);
    expect(resolutions(calls)).toEqual([0.5, 1]);
    await vi.runAllTimersAsync();
    expect(resolutions(calls)).toEqual([0.5, 1, 2]);
  });

  it('drops to a quarter of the resolution after a slow preview', async () => {
    const { s, calls } = setup((o) => (o.resolution === 0.5 ? 30 : 5));
    s.request(spec, view, true);
    await vi.advanceTimersByTimeAsync(30);
    s.request(spec, view, true);
    await vi.advanceTimersByTimeAsync(5);
    expect(resolutions(calls)).toEqual([0.5, 0.25]);
  });
});

describe('progressive passes', () => {
  it('a settled request refines 1/4 → 1/2 → full → 2×2 supersampled, ending final', async () => {
    const { s, calls, frames } = setup();
    s.request(spec, view, false);
    await vi.runAllTimersAsync();
    expect(resolutions(calls)).toEqual([0.25, 0.5, 1, 2]);
    expect(calls.every((c) => c.opts.quality === 'full' && c.opts.precision === 'f32')).toBe(true);
    expect(frames.at(-1)).toMatchObject({ resolution: 2, final: true });
    expect(frames.filter((f) => f.final)).toHaveLength(1);
  });

  it('skips supersampling on very large canvases', async () => {
    const { s, calls } = setup();
    s.setSize(3840, 2160);
    s.request(spec, view, false);
    await vi.runAllTimersAsync();
    expect(resolutions(calls)).toEqual([0.25, 0.5, 1]);
  });

  it('a new request aborts the refinement in progress', async () => {
    const { s, calls } = setup();
    s.request(spec, view, false);
    await vi.advanceTimersByTimeAsync(15); // 1/4 done, 1/2 running
    s.request(spec, { ...view, zoom: '2' }, false);
    await vi.runAllTimersAsync();
    expect(calls[1]).toMatchObject({ aborted: true, done: false });
    const rest = calls.slice(2);
    expect(resolutions(rest)).toEqual([0.25, 0.5, 1, 2]);
    expect(new Set(rest.map((c) => c.vp.scale)).size).toBe(1);
  });

  it('splits a heavy pass into row tiles that each stay within the budget', async () => {
    const { s, calls } = setup(undefined, { budget: 4e8 });
    s.setSize(3840, 2160);
    s.request({ ...spec, maxIter: 100_000 }, view, false);
    await vi.runAllTimersAsync();
    const full = calls.filter((c) => c.opts.resolution === 1);
    expect(full.length).toBeGreaterThanOrEqual(4);
    expect(full[0]!.opts.rows![0]).toBe(0);
    expect(full.at(-1)!.opts.rows![1]).toBe(2160);
  });

  it('passes the precision a deep view needs', async () => {
    const { s, calls } = setup();
    s.request(spec, { ...view, zoom: '1e8' }, false);
    await vi.runAllTimersAsync();
    expect(calls[0]!.opts.precision).toBe('df64');
  });

  it('reports a view too deep for doubles instead of rendering it', async () => {
    const onError = vi.fn();
    const { s, calls } = setup(undefined, { onError });
    s.request(spec, { ...view, zoom: '1e400' }, false);
    await vi.runAllTimersAsync();
    expect(calls).toHaveLength(0);
    expect(onError).toHaveBeenCalledWith(expect.any(RangeError));
  });

  it('dispose stops everything', async () => {
    const { s, calls } = setup();
    s.request(spec, view, true);
    s.dispose();
    await vi.runAllTimersAsync();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.aborted).toBe(true);
  });
});

describe('planTiles', () => {
  it('maxIter 100 000 at 4K splits into at least 4 contiguous tiles', () => {
    const tiles = planTiles(3840, 2160, 1, 100_000, 4e8);
    expect(tiles.length).toBeGreaterThanOrEqual(4);
    expect(tiles[0]![0]).toBe(0);
    expect(tiles.at(-1)![1]).toBe(2160);
    for (let i = 1; i < tiles.length; i++) expect(tiles[i]![0]).toBe(tiles[i - 1]![1]);
  });

  it('keeps a light frame whole', () => {
    expect(planTiles(1920, 1080, 0.5, 500, 4e8)).toEqual([[0, 1080]]);
  });

  it('aligns tiles to whole blocks at quarter resolution', () => {
    for (const [a, b] of planTiles(1000, 1000, 0.25, 1e6, 4e8)) {
      expect(a % 4).toBe(0);
      expect(b === 1000 || b % 4 === 0).toBe(true);
    }
  });

  it('never goes below one row', () => {
    const tiles = planTiles(100, 3, 2, 1e9, 1);
    expect(tiles).toEqual([
      [0, 1],
      [1, 2],
      [2, 3],
    ]);
  });
});
