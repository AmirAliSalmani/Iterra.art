import { describe, expect, it, vi } from 'vitest';
import { defaultSpec } from '@iterra/shared';
import type { Viewport } from '../../core/viewport.ts';
import { createCpuRenderer, type WorkerLike } from './cpu-renderer.ts';
import { handleRequest, type BandRequest } from './escape.worker.ts';
import { renderEscapeRGBA } from './escape-kernel.ts';

/** Runs the real worker handler on a later tick, like a real Worker would. */
function inlineWorker(delay = 0): WorkerLike & { terminated: boolean } {
  const w: WorkerLike & { terminated: boolean } = {
    terminated: false,
    onmessage: null,
    postMessage(msg) {
      setTimeout(() => {
        if (!w.terminated) w.onmessage?.({ data: handleRequest(msg as BandRequest) } as MessageEvent);
      }, delay);
    },
    terminate() {
      w.terminated = true;
    },
  };
  return w;
}
function fakeCanvas(width = 64, height = 48) {
  const drawn: ImageData[] = [];
  const ctx = {
    createImageData: (w: number, h: number) =>
      ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }) as ImageData,
    putImageData: (img: ImageData) => void drawn.push(img),
  };
  return { canvas: { width, height, getContext: () => ctx } as unknown as HTMLCanvasElement, drawn };
}
const spec = defaultSpec('escape');
const vp = (w = 64, h = 48): Viewport => ({ cx: -0.75, cy: 0, scale: 4 / h, rotation: 0, widthPx: w, heightPx: h });
const full = { quality: 'full', precision: 'f32' } as const;

describe('createCpuRenderer', () => {
  it('renders the same pixels as the kernel and draws them', async () => {
    const { canvas, drawn } = fakeCanvas();
    const r = createCpuRenderer(canvas, { workerFactory: () => inlineWorker(), hardwareConcurrency: 4 });
    const stats = await r.render(spec, vp(), full);
    const expected = new Uint8ClampedArray(64 * 48 * 4);
    renderEscapeRGBA(spec, vp(), 0, 48, expected);
    expect([...(await r.readPixels())]).toEqual([...expected]);
    expect(drawn).toHaveLength(1);
    expect(stats).toMatchObject({ backend: 'cpu', precision: 'f32', pixels: 64 * 48 });
    expect(r.backend).toBe('cpu');
  });

  it('uses min(hardwareConcurrency, 8) workers', async () => {
    for (const [cores, expected] of [
      [16, 8],
      [2, 2],
      [0, 1],
    ] as const) {
      const factory = vi.fn(() => inlineWorker());
      const r = createCpuRenderer(fakeCanvas().canvas, { workerFactory: factory, hardwareConcurrency: cores });
      await r.render(spec, vp(), full);
      expect(factory).toHaveBeenCalledTimes(expected);
      r.dispose();
    }
  });

  it('rejects with AbortError and draws nothing when aborted mid-render', async () => {
    const { canvas, drawn } = fakeCanvas();
    const r = createCpuRenderer(canvas, { workerFactory: () => inlineWorker(5), hardwareConcurrency: 2 });
    const ac = new AbortController();
    const p = r.render(spec, vp(), { ...full, signal: ac.signal });
    ac.abort();
    await expect(p).rejects.toMatchObject({ name: 'AbortError' });
    expect(drawn).toHaveLength(0);
  });

  it('rejects at once for a signal that is already aborted', async () => {
    const r = createCpuRenderer(fakeCanvas().canvas, { workerFactory: () => inlineWorker(), hardwareConcurrency: 2 });
    await expect(r.render(spec, vp(), { ...full, signal: AbortSignal.abort() })).rejects.toMatchObject({
      name: 'AbortError',
    });
  });

  it('a newer render supersedes one still running', async () => {
    const { canvas, drawn } = fakeCanvas();
    const r = createCpuRenderer(canvas, { workerFactory: () => inlineWorker(2), hardwareConcurrency: 2 });
    const first = r.render(spec, vp(), full);
    const second = r.render({ ...spec, maxIter: 50 }, vp(), full);
    await expect(first).rejects.toMatchObject({ name: 'AbortError' });
    await second;
    expect(drawn).toHaveLength(1);
  });

  it('preview renders at half resolution and fills 2×2 blocks', async () => {
    const r = createCpuRenderer(fakeCanvas().canvas, { workerFactory: () => inlineWorker(), hardwareConcurrency: 2 });
    const stats = await r.render(spec, vp(), { quality: 'preview', precision: 'f32' });
    const px = await r.readPixels();
    expect(stats.pixels).toBe(32 * 24);
    for (const [x, y] of [
      [0, 0],
      [10, 20],
      [62, 46],
    ] as const) {
      const a = (y * 64 + x) * 4;
      const b = ((y + 1) * 64 + x + 1) * 4;
      expect([...px.subarray(b, b + 4)]).toEqual([...px.subarray(a, a + 4)]);
    }
  });

  it('resize changes the frame size and dispose terminates the workers', async () => {
    const workers: ReturnType<typeof inlineWorker>[] = [];
    const { canvas } = fakeCanvas();
    const r = createCpuRenderer(canvas, {
      workerFactory: () => (workers.push(inlineWorker()), workers.at(-1)!),
      hardwareConcurrency: 2,
    });
    r.resize(20, 10);
    expect([canvas.width, canvas.height]).toEqual([20, 10]);
    await r.render(spec, vp(20, 10), full);
    expect(await r.readPixels()).toHaveLength(20 * 10 * 4);
    r.dispose();
    expect(workers.every((w) => w.terminated)).toBe(true);
  });

  it('a perturbation-depth request renders in float64 and says so', async () => {
    const r = createCpuRenderer(fakeCanvas().canvas, { workerFactory: () => inlineWorker(), hardwareConcurrency: 1 });
    const stats = await r.render(spec, vp(), { quality: 'full', precision: 'perturbation' });
    expect(stats.precision).toBe('df64');
  });
});

describe('resolution and row tiles', () => {
  const opts = (o: Partial<import('../types.ts').RenderOptions>) => ({ ...full, ...o });
  const make = () => {
    const fc = fakeCanvas();
    return { ...fc, r: createCpuRenderer(fc.canvas, { workerFactory: () => inlineWorker(), hardwareConcurrency: 3 }) };
  };

  it('0.25 renders a quarter of the samples and fills 4×4 blocks', async () => {
    const { r } = make();
    const stats = await r.render(spec, vp(), opts({ resolution: 0.25 }));
    const px = await r.readPixels();
    expect(stats.pixels).toBe(16 * 12);
    for (const [x, y] of [
      [0, 0],
      [8, 4],
      [60, 44],
    ] as const) {
      const a = (y * 64 + x) * 4;
      const b = ((y + 3) * 64 + x + 3) * 4;
      expect([...px.subarray(b, b + 4)]).toEqual([...px.subarray(a, a + 4)]);
    }
  });

  it('2 averages a 2×2 grid of kernel samples per pixel', async () => {
    const { r } = make();
    await r.render(spec, vp(), opts({ resolution: 2 }));
    const px = await r.readPixels();
    const big = new Uint8ClampedArray(128 * 96 * 4);
    renderEscapeRGBA(spec, { ...vp(), widthPx: 128, heightPx: 96, scale: vp().scale / 2 }, 0, 96, big);
    const expected = new Uint8ClampedArray(64 * 48 * 4);
    for (let y = 0; y < 48; y++)
      for (let x = 0; x < 64; x++)
        for (let ch = 0; ch < 4; ch++) {
          const s = (xx: number, yy: number) => big[(yy * 128 + xx) * 4 + ch]!;
          expected[(y * 64 + x) * 4 + ch] =
            (s(2 * x, 2 * y) + s(2 * x + 1, 2 * y) + s(2 * x, 2 * y + 1) + s(2 * x + 1, 2 * y + 1) + 2) >> 2;
        }
    const native = new Uint8ClampedArray(64 * 48 * 4);
    renderEscapeRGBA(spec, vp(), 0, 48, native);
    expect([...expected]).not.toEqual([...native]); // the fixture really has edges to smooth
    expect([...px]).toEqual([...expected]);
  });

  it('a row tile repaints only its rows', async () => {
    const { r, drawn } = make();
    await r.render(spec, vp(), full);
    const before = await r.readPixels();
    const other = { ...spec, color: { ...spec.color, interior: '#ff0000' } };
    await r.render(other, vp(), opts({ rows: [20, 30] }));
    const after = await r.readPixels();
    const expected = new Uint8ClampedArray(64 * 48 * 4);
    renderEscapeRGBA(other, vp(), 0, 48, expected);
    const row = (buf: Uint8ClampedArray, y: number) => [...buf.subarray(y * 256, (y + 1) * 256)];
    expect(row(after, 19)).toEqual(row(before, 19));
    expect(row(after, 30)).toEqual(row(before, 30));
    for (let y = 20; y < 30; y++) expect(row(after, y)).toEqual(row(expected, y));
    expect(drawn).toHaveLength(2);
  });

  it('three row tiles stitch into the same frame as one render', async () => {
    const a = make();
    const b = make();
    await a.r.render(spec, vp(), full);
    for (const rows of [
      [0, 13],
      [13, 31],
      [31, 48],
    ] as [number, number][])
      await b.r.render(spec, vp(), opts({ rows }));
    expect([...(await b.r.readPixels())]).toEqual([...(await a.r.readPixels())]);
  });
});
