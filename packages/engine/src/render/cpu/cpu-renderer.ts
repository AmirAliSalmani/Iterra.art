/**
 * CPU fallback and reference renderer: bands of rows are handed out to a pool of
 * min(hardwareConcurrency, 8) module workers as each finishes, so slow rows near
 * the set do not hold the frame hostage. A newer render, or an aborted signal,
 * rejects the running one with AbortError and nothing is drawn for it.
 */
import type { EscapeSpec } from '@iterra/shared';
import type { Viewport } from '../../core/viewport.ts';
import {
  internalFrame,
  resolutionOf,
  type EscapeRenderer,
  type RenderOptions,
  type RenderStats,
  type Resolution,
} from '../types.ts';
import type { BandReply, BandRequest } from './escape.worker.ts';

export interface WorkerLike {
  onmessage: ((e: MessageEvent) => void) | null;
  postMessage(msg: unknown, transfer?: Transferable[]): void;
  terminate(): void;
}
export interface CpuRendererOptions {
  workerFactory?: () => WorkerLike;
  hardwareConcurrency?: number;
  /** Rows per work item. */
  bandRows?: number;
}

type Canvas2D = { width: number; height: number; getContext(id: '2d'): unknown };
type Ctx2D = Pick<CanvasRenderingContext2D, 'createImageData' | 'putImageData'>;

const abortError = () => new DOMException('The render was superseded or cancelled', 'AbortError');
const defaultFactory = (): WorkerLike => new Worker(new URL('./escape.worker.ts', import.meta.url), { type: 'module' });

interface Run {
  id: number;
  spec: EscapeSpec;
  vp: Viewport;
  frame: Uint8ClampedArray<ArrayBuffer>;
  /** Internal row stored at frame offset 0. */
  rowOffset: number;
  queue: [number, number][];
  pending: number;
  resolve: () => void;
  reject: (e: unknown) => void;
}

export function createCpuRenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  opts: CpuRendererOptions = {},
): EscapeRenderer {
  const target = canvas as unknown as Canvas2D;
  const factory = opts.workerFactory ?? defaultFactory;
  const cores = opts.hardwareConcurrency ?? globalThis.navigator?.hardwareConcurrency ?? 4;
  const poolSize = Math.max(1, Math.min(Math.floor(cores) || 1, 8));
  const bandRows = Math.max(1, opts.bandRows ?? 8);
  const workers: WorkerLike[] = [];
  const idle: WorkerLike[] = [];
  let ctx: Ctx2D | null = null;
  let run: Run | null = null;
  let nextId = 1;
  let last: Uint8ClampedArray<ArrayBuffer> = new Uint8ClampedArray(0);

  function pool(): void {
    while (workers.length < poolSize) {
      const w = factory();
      w.onmessage = (e: MessageEvent<BandReply>) => onReply(w, e.data);
      workers.push(w);
      idle.push(w);
    }
  }

  function dispatch(): void {
    while (run && run.queue.length && idle.length) {
      const [rowStart, rowEnd] = run.queue.shift()!;
      const req: BandRequest = { id: run.id, spec: run.spec, vp: run.vp, rowStart, rowEnd };
      run.pending++;
      idle.pop()!.postMessage(req);
    }
  }

  function onReply(w: WorkerLike, reply: BandReply): void {
    idle.push(w);
    if (run && reply.id === run.id) {
      run.frame.set(reply.pixels, (reply.rowStart - run.rowOffset) * run.vp.widthPx * 4);
      run.pending--;
      if (run.pending === 0 && run.queue.length === 0) {
        const done = run;
        run = null;
        done.resolve();
      }
    }
    dispatch();
  }

  function cancel(): void {
    if (!run) return;
    const r = run;
    run = null;
    r.reject(abortError());
  }

  let img: ImageData | null = null;
  function draw(w: number, h: number, a: number, b: number): void {
    ctx ??= target.getContext('2d') as Ctx2D | null;
    if (!ctx) return;
    if (!img || img.width !== w || img.height !== h) img = ctx.createImageData(w, h);
    img.data.set(last);
    ctx.putImageData(img, 0, 0, 0, a, w, b - a);
  }

  return {
    backend: 'cpu',

    async render(spec: EscapeSpec, vp: Viewport, o: RenderOptions): Promise<RenderStats> {
      cancel();
      if (o.signal?.aborted) throw abortError();
      const t0 = performance.now();
      const res = resolutionOf(o);
      const a = Math.max(0, Math.min(vp.heightPx, o.rows?.[0] ?? 0));
      const b = Math.max(a, Math.min(vp.heightPx, o.rows?.[1] ?? vp.heightPx));
      const { iw, ih, ivp, ia, ib } = internalFrame(vp, res, [a, b]);
      pool();
      const queue: [number, number][] = [];
      for (let r = ia; r < ib; r += bandRows) queue.push([r, Math.min(ib, r + bandRows)]);
      const frame = new Uint8ClampedArray(iw * (ib - ia) * 4);
      const id = nextId++;
      const onAbort = () => {
        if (run?.id === id) cancel();
      };
      const finished = new Promise<void>((resolve, reject) => {
        run = { id, spec, vp: ivp, frame, rowOffset: ia, queue, pending: 0, resolve, reject };
      });
      o.signal?.addEventListener('abort', onAbort, { once: true });
      dispatch();
      try {
        await finished;
      } finally {
        o.signal?.removeEventListener('abort', onAbort);
      }
      if (last.length !== vp.widthPx * vp.heightPx * 4) last = new Uint8ClampedArray(vp.widthPx * vp.heightPx * 4);
      resample(frame, iw, ih, ia, res, last, vp.widthPx, a, b);
      draw(vp.widthPx, vp.heightPx, a, b);
      return {
        backend: 'cpu',
        precision: o.precision === 'perturbation' ? 'df64' : o.precision,
        ms: performance.now() - t0,
        pixels: iw * (ib - ia),
      };
    },

    resize(widthPx: number, heightPx: number): void {
      cancel();
      target.width = widthPx;
      target.height = heightPx;
      last = new Uint8ClampedArray(0);
    },

    async readPixels(): Promise<Uint8ClampedArray<ArrayBuffer>> {
      return last.slice();
    },

    dispose(): void {
      cancel();
      for (const w of workers) w.terminate();
      workers.length = 0;
      idle.length = 0;
    },
  };
}

/**
 * Writes viewport rows [a, b) of `dst` (width w) from an internal frame holding internal
 * rows from `ia` (width iw, full height ih) at resolution r: blocks for r < 1, a copy
 * for r = 1, and a rounded 2×2 average for r = 2.
 */
export function resample(
  src: Uint8ClampedArray,
  iw: number,
  ih: number,
  ia: number,
  r: Resolution,
  dst: Uint8ClampedArray,
  w: number,
  a: number,
  b: number,
): void {
  if (r === 2) {
    for (let y = a; y < b; y++) {
      const r0 = (2 * y - ia) * iw * 4;
      const r1 = r0 + iw * 4;
      for (let x = 0; x < w; x++) {
        const s = 8 * x;
        const d = (y * w + x) * 4;
        for (let ch = 0; ch < 4; ch++)
          dst[d + ch] =
            (src[r0 + s + ch]! + src[r0 + s + 4 + ch]! + src[r1 + s + ch]! + src[r1 + s + 4 + ch]! + 2) >> 2;
      }
    }
    return;
  }
  const sv = new Uint32Array(src.buffer, src.byteOffset, src.length >> 2);
  const dv = new Uint32Array(dst.buffer, dst.byteOffset, dst.length >> 2);
  for (let y = a; y < b; y++) {
    const sy = (Math.min(ih - 1, Math.floor(y * r)) - ia) * iw;
    for (let x = 0; x < w; x++) dv[y * w + x] = sv[sy + Math.min(iw - 1, Math.floor(x * r))]!;
  }
}
