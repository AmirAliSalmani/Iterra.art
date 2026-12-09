/**
 * Picks the best renderer the device has (WebGPU → WebGL2 → CPU) and keeps it
 * alive: when the GPU context or device is lost, the renderer is rebuilt (WebGL2
 * waits for the browser to restore the context; WebGPU asks for a new device)
 * or the next backend takes over on a fresh canvas, and the last frame is
 * repainted. Renders requested meanwhile wait for the new renderer.
 *
 * A backend that fails leaves its canvas bound to the wrong context type, so
 * every new attempt gets a fresh canvas that replaces the old one in the DOM:
 * attach pointer handlers to a wrapper element, and use `onBackend` to learn
 * which canvas is live.
 */
import type { EscapeSpec } from '@iterra/shared';
import type { Viewport } from '../core/viewport.ts';
import { createCpuRenderer } from './cpu/cpu-renderer.ts';
import type { Backend, EscapeRenderer, Precision, RenderOptions } from './types.ts';
import { createWebGL2Renderer } from './webgl2/escape-renderer.ts';
import { createWebGPURenderer } from './webgpu/escape-renderer.ts';

type AnyCanvas = HTMLCanvasElement | OffscreenCanvas;
export type Creator = (canvas: AnyCanvas, onLost: () => void) => EscapeRenderer | null | Promise<EscapeRenderer | null>;
export interface FactoryOptions {
  creators?: Partial<Record<Backend, Creator>>;
  freshCanvas?: (old: AnyCanvas) => AnyCanvas;
  /** How long to wait for a lost WebGL2 context to come back before falling back. */
  restoreTimeoutMs?: number;
  onBackend?: (backend: Backend, canvas: AnyCanvas) => void;
  onRecovered?: (backend: Backend) => void;
}
export interface ManagedRenderer extends EscapeRenderer {
  readonly canvas: AnyCanvas;
}

export const DEFAULT_BACKENDS: readonly Backend[] = ['webgpu', 'webgl2', 'cpu'];
const BACKENDS = new Set<string>(DEFAULT_BACKENDS);

const DEFAULT_CREATORS: Record<Backend, Creator> = {
  webgpu: (c, onLost) => createWebGPURenderer(c, { onLost: () => onLost() }),
  webgl2: (c, onLost) => createWebGL2Renderer(c, { onLost }),
  cpu: (c) => createCpuRenderer(c),
};

/**
 * `?forceBackend=` for testing and support: `no-webgpu`, `no-webgpu,no-webgl2`, or one
 * backend name to use first (the CPU stays as the last resort).
 */
export function backendsFromQuery(param: string | null): Backend[] {
  const tokens = (param ?? '')
    .split(',')
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);
  const only = tokens.find((t) => BACKENDS.has(t)) as Backend | undefined;
  if (only) return only === 'cpu' ? ['cpu'] : [only, 'cpu'];
  const out = DEFAULT_BACKENDS.filter((b) => b === 'cpu' || !tokens.includes(`no-${b}`));
  return out.length ? out : ['cpu'];
}

function defaultFreshCanvas(old: AnyCanvas): AnyCanvas {
  if (typeof HTMLCanvasElement !== 'undefined' && old instanceof HTMLCanvasElement) {
    const c = old.cloneNode(false) as HTMLCanvasElement;
    old.replaceWith(c);
    return c;
  }
  if (typeof OffscreenCanvas !== 'undefined' && old instanceof OffscreenCanvas)
    return new OffscreenCanvas(old.width, old.height);
  return old;
}

function waitForEvent(target: AnyCanvas, name: string, ms: number): Promise<boolean> {
  return new Promise((resolve) => {
    const done = (ok: boolean) => {
      clearTimeout(timer);
      target.removeEventListener(name, onEvent);
      resolve(ok);
    };
    const onEvent = () => done(true);
    const timer = setTimeout(() => done(false), ms);
    target.addEventListener(name, onEvent, { once: true });
  });
}

interface Live {
  r: EscapeRenderer;
  backend: Backend;
  canvas: AnyCanvas;
}

export async function createEscapeRenderer(
  canvas: AnyCanvas,
  prefer: readonly Backend[] = DEFAULT_BACKENDS,
  opts: FactoryOptions = {},
): Promise<ManagedRenderer> {
  const creators = { ...DEFAULT_CREATORS, ...opts.creators };
  const fresh = opts.freshCanvas ?? defaultFreshCanvas;
  const restoreMs = opts.restoreTimeoutMs ?? 3000;
  let current: Live;
  let recovering: Promise<void> | null = null;
  let last: { spec: EscapeSpec; vp: Viewport; precision: Precision } | null = null;
  let disposed = false;

  async function attempt(backend: Backend, c: AnyCanvas): Promise<Live | null> {
    const live: { value: Live | null } = { value: null };
    try {
      const r = await creators[backend](c, () => {
        if (live.value) lost(live.value);
      });
      if (r) live.value = { r, backend, canvas: c };
    } catch {
      /* a backend that throws while starting counts as unavailable */
    }
    return live.value;
  }

  /** Tries `list` in order: the first on `c`, each later one on a fresh canvas. */
  async function start(list: readonly Backend[], c: AnyCanvas): Promise<Live | null> {
    let target = c;
    for (const [i, backend] of list.entries()) {
      if (i > 0) target = fresh(target);
      const live = await attempt(backend, target);
      if (live) return live;
    }
    return null;
  }

  function lost(which: Live): void {
    if (disposed || which !== current) return;
    which.r.dispose();
    recovering = (async () => {
      let next: Live | null = null;
      if (which.backend === 'webgl2') {
        if (await waitForEvent(which.canvas, 'webglcontextrestored', restoreMs))
          next = await attempt('webgl2', which.canvas);
      } else if (which.backend === 'webgpu') {
        next = await attempt('webgpu', which.canvas);
      }
      if (!next) {
        const rest = prefer.slice(prefer.indexOf(which.backend) + 1);
        next = rest.length ? await start(rest, fresh(which.canvas)) : null;
      }
      if (!next || disposed) return;
      current = next;
      if (next.canvas !== which.canvas || next.backend !== which.backend) opts.onBackend?.(next.backend, next.canvas);
      opts.onRecovered?.(next.backend);
      if (last)
        await next.r
          .render(last.spec, last.vp, { quality: 'full', precision: last.precision, resolution: 1 })
          .catch(() => {});
    })().finally(() => {
      recovering = null;
    });
  }

  const first = await start(prefer, canvas);
  if (!first) throw new Error(`No renderer is available (tried ${prefer.join(', ')})`);
  current = first;
  opts.onBackend?.(current.backend, current.canvas);

  return {
    get backend() {
      return current.backend;
    },
    get canvas() {
      return current.canvas;
    },

    async render(spec: EscapeSpec, vp: Viewport, o: RenderOptions) {
      if (recovering) await recovering;
      last = { spec, vp, precision: o.precision };
      try {
        return await current.r.render(spec, vp, o);
      } catch (e) {
        // A loss surfaced as a render error: wait for recovery and try once more.
        if (recovering && !(e instanceof DOMException && e.name === 'AbortError')) {
          await recovering;
          return current.r.render(spec, vp, o);
        }
        throw e;
      }
    },
    resize(widthPx: number, heightPx: number) {
      current.r.resize(widthPx, heightPx);
    },
    readPixels() {
      return current.r.readPixels();
    },
    dispose() {
      disposed = true;
      current.r.dispose();
    },
  };
}
