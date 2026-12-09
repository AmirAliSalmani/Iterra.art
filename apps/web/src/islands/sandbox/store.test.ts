import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { decodeSpec, defaultSpec, PRESETS, type FractalSpec } from '@iterra/shared';
import { PALETTES } from '@iterra/engine/core/palettes';
import { HISTORY_CAP, SandboxStore } from './store.svelte';

function memoryStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}
const make = (opts: Partial<ConstructorParameters<typeof SandboxStore>[0]> = {}) =>
  new SandboxStore({ storage: memoryStorage(), writeHash: () => {}, ...opts });
const maxIter = (s: SandboxStore) => (s.spec as Extract<FractalSpec, { family: 'escape' }>).maxIter;

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('SandboxStore history', () => {
  it('starts on the default Mandelbrot with nothing to undo', () => {
    const s = make();
    expect(s.spec).toEqual(defaultSpec('escape'));
    expect([s.canUndo, s.canRedo]).toEqual([false, false]);
  });

  it('undoes and redoes a change', () => {
    const s = make();
    s.set({ maxIter: 900 });
    expect([maxIter(s), s.canUndo]).toEqual([900, true]);
    s.undo();
    expect([maxIter(s), s.canRedo]).toEqual([500, true]);
    s.redo();
    expect([maxIter(s), s.canRedo]).toEqual([900, false]);
  });

  it('merges nested view and colour patches instead of replacing them', () => {
    const s = make();
    s.set({ view: { zoom: '40' }, color: { density: 2 } });
    expect(s.spec.view).toEqual({ ...defaultSpec('escape').view, zoom: '40' });
    expect(s.spec.color.density).toBe(2);
    expect(s.spec.color.paletteId).toBe('jewel');
  });

  it('repairs out-of-range patches so the spec stays valid', () => {
    const s = make();
    s.set({ maxIter: 9e9 });
    expect(maxIter(s)).toBe(1_000_000);
  });

  it('ignores a patch that cannot be repaired and records no step', () => {
    const s = make();
    s.set({ color: { interior: 'red' } });
    expect(s.spec).toEqual(defaultSpec('escape'));
    expect(s.canUndo).toBe(false);
  });

  it(`keeps only the last ${100} steps after 120 changes`, () => {
    const s = make();
    for (let i = 1; i <= 120; i++) s.set({ maxIter: 100 + i });
    let undos = 0;
    while (s.canUndo) {
      s.undo();
      undos++;
    }
    expect(HISTORY_CAP).toBe(100);
    expect(undos).toBe(100);
    expect(maxIter(s)).toBe(120);
  });

  it('a new change clears redo', () => {
    const s = make();
    s.set({ maxIter: 600 });
    s.undo();
    s.set({ maxIter: 700 });
    expect(s.canRedo).toBe(false);
  });

  it('replace() is one undoable step and clears redo', () => {
    const s = make();
    s.set({ maxIter: 600 });
    s.undo();
    const fern = PRESETS.find((p) => p.id === 'fern-classic')!.spec;
    s.replace(fern);
    expect(s.spec).toEqual(fern);
    expect(s.canRedo).toBe(false);
    s.undo();
    expect(s.spec).toEqual(defaultSpec('escape'));
  });
});

describe('slider coalescing', () => {
  it('folds changes with the same key within 500 ms into one step', () => {
    const s = make();
    for (let i = 0; i < 10; i++) {
      s.set({ maxIter: 510 + i }, { coalesceKey: 'maxIter' });
      vi.advanceTimersByTime(100);
    }
    s.undo();
    expect(maxIter(s)).toBe(500);
    expect(s.canUndo).toBe(false);
  });

  it('starts a new step after a 500 ms pause', () => {
    const s = make();
    s.set({ maxIter: 600 }, { coalesceKey: 'maxIter' });
    vi.advanceTimersByTime(600);
    s.set({ maxIter: 700 }, { coalesceKey: 'maxIter' });
    s.undo();
    expect(maxIter(s)).toBe(600);
  });

  it('starts a new step when the key changes', () => {
    const s = make();
    s.set({ maxIter: 600 }, { coalesceKey: 'maxIter' });
    s.set({ color: { density: 3 } }, { coalesceKey: 'density' });
    s.undo();
    expect([maxIter(s), s.spec.color.density]).toEqual([600, 1]);
  });
});

describe('surpriseMe', () => {
  const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

  it('is deterministic for a seeded rng', () => {
    const a = make();
    const b = make();
    a.surpriseMe(seeded(7));
    b.surpriseMe(seeded(7));
    expect(a.spec).toEqual(b.spec);
    expect(a.spec).not.toEqual(defaultSpec('escape'));
  });

  it('only ever lands on free spots with a free palette', () => {
    const s = make();
    const rng = seeded(42);
    const freeSpecs = PRESETS.filter((p) => p.tier === 'free').map((p) => ({ ...p.spec, color: undefined }));
    for (let i = 0; i < 40; i++) {
      s.surpriseMe(rng);
      expect(PALETTES[s.spec.color.paletteId]?.tier).toBe('free');
      expect(freeSpecs).toContainEqual({ ...s.spec, color: undefined });
    }
  });

  it('is one undoable step', () => {
    const s = make();
    s.surpriseMe(seeded(3));
    s.undo();
    expect(s.spec).toEqual(defaultSpec('escape'));
  });
});

describe('mode', () => {
  it('defaults to beginner and persists a change', () => {
    const storage = memoryStorage();
    const s = make({ storage });
    expect(s.mode).toBe('beginner');
    s.mode = 'advanced';
    expect(storage.m.get('iterra.sandboxMode')).toBe('advanced');
    expect(make({ storage }).mode).toBe('advanced');
  });

  it('ignores a stored value it does not know', () => {
    expect(make({ storage: memoryStorage({ 'iterra.sandboxMode': 'expert' }) }).mode).toBe('beginner');
  });
});

describe('URL sync', () => {
  it('writes #s= once, 400 ms after the last change', async () => {
    const writeHash = vi.fn();
    const s = make({ writeHash });
    s.set({ maxIter: 600 });
    vi.advanceTimersByTime(200);
    s.set({ maxIter: 700 });
    vi.advanceTimersByTime(399);
    expect(writeHash).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await vi.waitFor(() => expect(writeHash).toHaveBeenCalledTimes(1));
    const hash = writeHash.mock.calls[0]![0] as string;
    expect(hash.startsWith('#s=1.')).toBe(true);
    expect(await decodeSpec(hash.slice(3))).toMatchObject({ ok: true, spec: { maxIter: 700 } });
  });
});
