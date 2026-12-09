import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { defaultSpec } from '@iterra/shared';
import type { Viewport } from '../core/viewport.ts';
import { backendsFromQuery, createEscapeRenderer, type Creator } from './factory.ts';
import type { Backend, EscapeRenderer, RenderOptions } from './types.ts';

class FakeCanvas extends EventTarget {
  width = 64;
  height = 48;
  constructor(readonly id: number) {
    super();
  }
}
type Canvas = HTMLCanvasElement;

interface Made {
  backend: Backend;
  canvas: FakeCanvas;
  lose: () => void;
  renders: { spec: unknown; opts: RenderOptions }[];
  disposed: boolean;
}

function harness(available: Partial<Record<Backend, boolean | (() => boolean)>>) {
  const made: Made[] = [];
  let nextId = 1;
  const canvases: FakeCanvas[] = [new FakeCanvas(0)];
  const creator =
    (backend: Backend): Creator =>
    (canvas, onLost) => {
      const ok = available[backend];
      if (!(typeof ok === 'function' ? ok() : ok)) return null;
      const m: Made = {
        backend,
        canvas: canvas as unknown as FakeCanvas,
        lose: () => onLost(),
        renders: [],
        disposed: false,
      };
      made.push(m);
      const r: EscapeRenderer = {
        backend,
        render: async (spec, _vp, opts) => {
          m.renders.push({ spec, opts });
          return { backend, precision: opts.precision, ms: 1, pixels: 1 };
        },
        resize() {},
        readPixels: async () => new Uint8ClampedArray(0),
        dispose: () => void (m.disposed = true),
      };
      return r;
    };
  const creators = { webgpu: creator('webgpu'), webgl2: creator('webgl2'), cpu: creator('cpu') };
  const freshCanvas = () => {
    const c = new FakeCanvas(nextId++);
    canvases.push(c);
    return c as unknown as Canvas;
  };
  return { made, canvases, creators, freshCanvas, first: canvases[0]! as unknown as Canvas };
}

const spec = defaultSpec('escape');
const vp: Viewport = { cx: -0.75, cy: 0, scale: 0.05, rotation: 0, widthPx: 64, heightPx: 48 };
const full = { quality: 'full', precision: 'f32' } as const;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createEscapeRenderer', () => {
  it('prefers WebGPU on the given canvas', async () => {
    const h = harness({ webgpu: true, webgl2: true, cpu: true });
    const r = await createEscapeRenderer(h.first, undefined, h);
    expect(r.backend).toBe('webgpu');
    expect(r.canvas).toBe(h.first);
  });

  it('falls back to WebGL2, then the CPU, each on a fresh canvas', async () => {
    const h = harness({ webgpu: false, webgl2: false, cpu: true });
    const onBackend = vi.fn();
    const r = await createEscapeRenderer(h.first, undefined, { ...h, onBackend });
    expect(r.backend).toBe('cpu');
    expect(h.canvases).toHaveLength(3);
    expect(r.canvas).toBe(h.canvases[2]);
    expect(onBackend).toHaveBeenCalledWith('cpu', h.canvases[2]);
  });

  it('honours a preference list', async () => {
    const h = harness({ webgpu: true, webgl2: true, cpu: true });
    const r = await createEscapeRenderer(h.first, ['webgl2', 'cpu'], h);
    expect(r.backend).toBe('webgl2');
  });

  it('throws when nothing can render', async () => {
    const h = harness({});
    await expect(createEscapeRenderer(h.first, ['webgl2'], h)).rejects.toThrow(/no renderer/i);
  });

  it('recovers a lost WebGL2 context when the browser restores it, then repaints', async () => {
    const h = harness({ webgl2: true, cpu: true });
    const onRecovered = vi.fn();
    const r = await createEscapeRenderer(h.first, ['webgl2', 'cpu'], { ...h, onRecovered });
    await r.render(spec, vp, { ...full, rows: [0, 10], resolution: 0.5 });
    h.made[0]!.lose();
    await vi.advanceTimersByTimeAsync(100);
    h.first.dispatchEvent(new Event('webglcontextrestored'));
    await vi.advanceTimersByTimeAsync(0);
    expect(h.made).toHaveLength(2);
    expect(h.made[0]!.disposed).toBe(true);
    expect(h.made[1]).toMatchObject({ backend: 'webgl2', canvas: h.first });
    expect(h.made[1]!.renders[0]!.opts).toMatchObject({ quality: 'full', resolution: 1 });
    expect(h.made[1]!.renders[0]!.opts.rows).toBeUndefined();
    expect(onRecovered).toHaveBeenCalledWith('webgl2');
  });

  it('falls back to the next backend when a lost context never comes back', async () => {
    const h = harness({ webgl2: true, cpu: true });
    const r = await createEscapeRenderer(h.first, ['webgl2', 'cpu'], { ...h, restoreTimeoutMs: 3000 });
    await r.render(spec, vp, full);
    h.made[0]!.lose();
    await vi.advanceTimersByTimeAsync(3000);
    expect(r.backend).toBe('cpu');
    expect(r.canvas).not.toBe(h.first);
    expect(h.made.at(-1)!.renders).toHaveLength(1);
  });

  it('recreates a lost WebGPU device on the same canvas', async () => {
    const h = harness({ webgpu: true, cpu: true });
    const r = await createEscapeRenderer(h.first, undefined, h);
    await r.render(spec, vp, full);
    h.made[0]!.lose();
    await vi.advanceTimersByTimeAsync(0);
    expect(r.backend).toBe('webgpu');
    expect(h.made[1]!.canvas).toBe(h.made[0]!.canvas);
    expect(h.made[1]!.renders).toHaveLength(1);
  });

  it('a render asked for during recovery waits and lands on the new renderer', async () => {
    let gpu = true;
    const h = harness({ webgpu: () => gpu, webgl2: true, cpu: true });
    const r = await createEscapeRenderer(h.first, undefined, h);
    gpu = false;
    h.made[0]!.lose();
    const p = r.render(spec, vp, full);
    await vi.advanceTimersByTimeAsync(0);
    expect((await p).backend).toBe('webgl2');
  });
});

describe('backendsFromQuery', () => {
  it.each([
    [null, ['webgpu', 'webgl2', 'cpu']],
    ['', ['webgpu', 'webgl2', 'cpu']],
    ['no-webgpu', ['webgl2', 'cpu']],
    ['no-webgpu,no-webgl2', ['cpu']],
    ['cpu', ['cpu']],
    ['webgl2', ['webgl2', 'cpu']],
    ['nonsense', ['webgpu', 'webgl2', 'cpu']],
  ] as const)('%s → %j', (q, expected) => {
    expect(backendsFromQuery(q)).toEqual(expected);
  });
});
