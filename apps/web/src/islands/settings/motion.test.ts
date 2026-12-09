import { afterEach, describe, expect, it, vi } from 'vitest';
import { MOTION_KEY, motionLevel, setMotion } from './motion.ts';

function env(opts: { reduced?: boolean; coarse?: boolean; width?: number; stored?: string | null }) {
  const store = new Map<string, string>();
  if (opts.stored != null) store.set(MOTION_KEY, opts.stored);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
  });
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches:
      (q.includes('prefers-reduced-motion') && !!opts.reduced) || (q.includes('pointer: coarse') && !!opts.coarse),
  }));
  vi.stubGlobal('innerWidth', opts.width ?? 1440);
  return store;
}

afterEach(() => vi.unstubAllGlobals());

describe('motionLevel', () => {
  it('is none when the device asks for reduced motion, whatever is stored', () => {
    env({ reduced: true, stored: 'full' });
    expect(motionLevel()).toBe('none');
  });
  it('uses the stored choice', () => {
    env({ stored: 'calm' });
    expect(motionLevel()).toBe('calm');
  });
  it('defaults to calm on coarse pointers and narrow screens', () => {
    env({ coarse: true });
    expect(motionLevel()).toBe('calm');
    env({ width: 600 });
    expect(motionLevel()).toBe('calm');
  });
  it('defaults to full on desktop', () => {
    env({});
    expect(motionLevel()).toBe('full');
  });
  it('ignores garbage in storage', () => {
    env({ stored: 'wild' });
    expect(motionLevel()).toBe('full');
  });
  it('survives storage that throws', () => {
    env({});
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('denied');
      },
    });
    expect(motionLevel()).toBe('full');
    expect(() => setMotion('calm')).not.toThrow();
  });
  it('setMotion stores the choice', () => {
    const store = env({});
    setMotion('none');
    expect(store.get(MOTION_KEY)).toBe('none');
  });
});
