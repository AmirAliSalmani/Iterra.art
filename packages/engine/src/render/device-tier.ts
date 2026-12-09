/**
 * A rough device class, measured once and cached, that sets sensible defaults:
 * render resolution, the frame cap for background animation, and maxIter.
 * The benchmark runs ~300 ms of Mandelbrot iterations in short slices with
 * yields between them, so the page stays responsive while it runs.
 */
export type DeviceTier = 'low' | 'mid' | 'high';
export interface TierSettings {
  resolutionScale: 0.5 | 0.75 | 1;
  backgroundFps: 24 | 30;
  maxIter: number;
}
export const TIER_SETTINGS: Record<DeviceTier, TierSettings> = {
  low: { resolutionScale: 0.5, backgroundFps: 24, maxIter: 300 },
  mid: { resolutionScale: 0.75, backgroundFps: 30, maxIter: 500 },
  high: { resolutionScale: 1, backgroundFps: 30, maxIter: 1000 },
};
export const TIER_KEY = 'iterra.tier';

type Store = Pick<Storage, 'getItem' | 'setItem'> | null | undefined;
const TIERS: readonly DeviceTier[] = ['low', 'mid', 'high'];

/** Iteration steps per millisecond and logical cores → tier. */
export function classifyTier(stepsPerMs: number, cores: number): DeviceTier {
  if (stepsPerMs < 150_000 || cores <= 2) return 'low';
  if (stepsPerMs >= 500_000 && cores >= 6) return 'high';
  return 'mid';
}

const defaultYield = () => new Promise<void>((r) => setTimeout(r, 0));

/** Iterates z² + c over a fixed grid for `budgetMs`, in ~16 ms slices. */
export async function benchmarkStepsPerMs(
  opts: { budgetMs?: number; now?: () => number; yieldFn?: () => Promise<void> } = {},
): Promise<number> {
  const budget = opts.budgetMs ?? 300;
  const now = opts.now ?? (() => performance.now());
  const yieldFn = opts.yieldFn ?? defaultYield;
  const start = now();
  let steps = 0;
  let sink = 0;
  let cell = 0;
  while (now() - start < budget) {
    const sliceEnd = now() + 16;
    const sliceCap = steps + 2_000_000; // also end a slice by work, in case the clock is coarse
    do {
      const cr = -2 + (cell % 64) * (2.5 / 64);
      const ci = -1.25 + (Math.floor(cell / 64) % 64) * (2.5 / 64);
      let x = 0;
      let y = 0;
      let n = 0;
      for (; n < 256 && x * x + y * y <= 4; n++) {
        const t = x * x - y * y + cr;
        y = 2 * x * y + ci;
        x = t;
      }
      steps += n;
      sink += n;
      cell++;
    } while (cell % 32 !== 0 || (now() < sliceEnd && steps < sliceCap));
    await yieldFn();
  }
  const elapsed = Math.max(1, now() - start);
  return sink >= 0 ? steps / elapsed : 0;
}

/** Stores a tier; `chosen` marks one the user picked in settings. */
export function saveTier(tier: DeviceTier, storage: Store = globalThis.localStorage, chosen = false): void {
  try {
    storage?.setItem(TIER_KEY, JSON.stringify({ v: 1, tier, chosen, at: Date.now() }));
  } catch {
    /* storage blocked: the tier still applies for this visit */
  }
}

function readTier(storage: Store): DeviceTier | null {
  try {
    const raw = storage?.getItem(TIER_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as { v?: unknown; tier?: unknown };
    return data.v === 1 && TIERS.includes(data.tier as DeviceTier) ? (data.tier as DeviceTier) : null;
  } catch {
    return null;
  }
}

export async function measureDeviceTier(
  opts: { storage?: Store; bench?: () => Promise<number>; cores?: number } = {},
): Promise<DeviceTier> {
  const storage = 'storage' in opts ? opts.storage : globalThis.localStorage;
  const cached = readTier(storage);
  if (cached) return cached;
  const speed = await (opts.bench ?? benchmarkStepsPerMs)();
  const tier = classifyTier(speed, opts.cores ?? globalThis.navigator?.hardwareConcurrency ?? 4);
  saveTier(tier, storage);
  return tier;
}
