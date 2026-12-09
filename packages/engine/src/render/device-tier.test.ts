import { describe, expect, it, vi } from 'vitest';
import {
  benchmarkStepsPerMs,
  classifyTier,
  measureDeviceTier,
  saveTier,
  TIER_KEY,
  TIER_SETTINGS,
} from './device-tier.ts';

function memoryStorage(init: Record<string, string> = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), m };
}

describe('classifyTier', () => {
  it.each([
    [50_000, 8, 'low'],
    [300_000, 2, 'low'],
    [300_000, 4, 'mid'],
    [800_000, 4, 'mid'],
    [800_000, 8, 'high'],
  ] as const)('%i steps/ms on %i cores → %s', (speed, cores, tier) => {
    expect(classifyTier(speed, cores)).toBe(tier);
  });
});

describe('TIER_SETTINGS', () => {
  it('scales resolution, background fps and default iterations with the tier', () => {
    expect(TIER_SETTINGS.low).toEqual({ resolutionScale: 0.5, backgroundFps: 24, maxIter: 300 });
    expect(TIER_SETTINGS.mid).toEqual({ resolutionScale: 0.75, backgroundFps: 30, maxIter: 500 });
    expect(TIER_SETTINGS.high).toEqual({ resolutionScale: 1, backgroundFps: 30, maxIter: 1000 });
  });
});

describe('benchmarkStepsPerMs', () => {
  it('runs in slices for the whole budget, yielding between them', async () => {
    let t = 0;
    const now = () => t;
    const yields = vi.fn(async () => {
      t += 20; // each slice "takes" 20 ms
    });
    const speed = await benchmarkStepsPerMs({ budgetMs: 300, now, yieldFn: yields });
    expect(yields.mock.calls.length).toBeGreaterThanOrEqual(14);
    expect(speed).toBeGreaterThan(0);
  });
});

describe('measureDeviceTier', () => {
  it('measures once and caches the result', async () => {
    const storage = memoryStorage();
    const bench = vi.fn(async () => 900_000);
    expect(await measureDeviceTier({ storage, bench, cores: 8 })).toBe('high');
    expect(await measureDeviceTier({ storage, bench, cores: 8 })).toBe('high');
    expect(bench).toHaveBeenCalledTimes(1);
    expect(JSON.parse(storage.m.get(TIER_KEY)!)).toMatchObject({ v: 1, tier: 'high' });
  });

  it('honours a tier the user chose in settings', async () => {
    const storage = memoryStorage();
    saveTier('low', storage, true);
    const bench = vi.fn(async () => 900_000);
    expect(await measureDeviceTier({ storage, bench, cores: 8 })).toBe('low');
    expect(bench).not.toHaveBeenCalled();
  });

  it('re-measures when the cache is unreadable', async () => {
    const storage = memoryStorage({ [TIER_KEY]: '{not json' });
    expect(await measureDeviceTier({ storage, bench: async () => 50_000, cores: 8 })).toBe('low');
  });

  it('still answers when storage is blocked', async () => {
    const storage = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(await measureDeviceTier({ storage, bench: async () => 300_000, cores: 4 })).toBe('mid');
  });
});
