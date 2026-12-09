/**
 * CPU fallback and reference renderer: bands of rows are handed out to a pool of
 * min(hardwareConcurrency, 8) module workers as each finishes, so slow rows near
 * the set do not hold the frame hostage. A newer render, or an aborted signal,
 * rejects the running one with AbortError and nothing is drawn for it.
 */
import type { EscapeSpec } from '@iterra/shared';
import type { Viewport } from '../../core/viewport.ts';
import type { EscapeRenderer, RenderOptions, RenderStats } from '../types.ts';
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
      run.frame.set(reply.pixels, reply.rowStart * run.vp.widthPx * 4);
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

  function draw(frame: Uint8ClampedArray<ArrayBuffer>, w: number, h: number): void {
    ctx ??= target.getContext('2d') as Ctx2D | null;
    if (!ctx) return;
    const img = ctx.createImageData(w, h);
    img.data.set(frame);
    ctx.putImageData(img, 0, 0);
  }

  return {
    backend: 'cpu',

    async render(spec: EscapeSpec, vp: Viewport, o: RenderOptions): Promise<RenderStats> {
      cancel();
      if (o.signal?.aborted) throw abortError();
      const t0 = performance.now();
      const preview = o.quality === 'preview';
      const rvp: Viewport = preview
        ? { ...vp, widthPx: Math.ceil(vp.widthPx / 2), heightPx: Math.ceil(vp.heightPx / 2), scale: vp.scale * 2 }
        : vp;
      pool();
      const queue: [number, number][] = [];
      for (let r = 0; r < rvp.heightPx; r += bandRows) queue.push([r, Math.min(rvp.heightPx, r + bandRows)]);
      const frame = new Uint8ClampedArray(rvp.widthPx * rvp.heightPx * 4);
      const onAbort = () => {
        if (run?.id === id) cancel();
      };
      const id = nextId++;
      const finished = new Promise<void>((resolve, reject) => {
        run = { id, spec, vp: rvp, frame, queue, pending: 0, resolve, reject };
      });
      o.signal?.addEventListener('abort', onAbort, { once: true });
      dispatch();
      try {
        await finished;
      } finally {
        o.signal?.removeEventListener('abort', onAbort);
      }
      last = preview ? upscale2x(frame, rvp.widthPx, rvp.heightPx, vp.widthPx, vp.heightPx) : frame;
      draw(last, vp.widthPx, vp.heightPx);
      return {
        backend: 'cpu',
        precision: o.precision === 'perturbation' ? 'df64' : o.precision,
        ms: performance.now() - t0,
        pixels: rvp.widthPx * rvp.heightPx,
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

/** Nearest-neighbour upscale of a (sw×sh) frame to (dw×dh), each source pixel filling a 2×2 block. */
export function upscale2x(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  dw: number,
  dh: number,
): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(dw * dh * 4);
  const view = new Uint32Array(out.buffer);
  const sv = new Uint32Array(src.buffer, src.byteOffset, sw * sh);
  for (let y = 0; y < dh; y++) {
    const sy = Math.min(sh - 1, y >> 1) * sw;
    for (let x = 0; x < dw; x++) view[y * dw + x] = sv[sy + Math.min(sw - 1, x >> 1)]!;
  }
  return out;
}
