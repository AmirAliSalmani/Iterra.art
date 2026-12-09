/**
 * The sandbox's single source of truth: the current FractalSpec, a capped undo
 * history in which slider drags coalesce into one step, "Surprise me", the
 * beginner/advanced mode, and a debounced `#s=` share hash.
 */
import { PALETTES } from '@iterra/engine/core/palettes';
import {
  defaultSpec,
  encodeSpec,
  parseSpec,
  PRESETS,
  type ColorSpec,
  type Complex,
  type EscapeSpec,
  type FractalSpec,
  type GeometricSpec,
  type ViewState,
} from '@iterra/shared';

export const HISTORY_CAP = 100;
export const COALESCE_MS = 500;
export const HASH_DEBOUNCE_MS = 400;
const MODE_KEY = 'iterra.sandboxMode';

export type SandboxMode = 'beginner' | 'advanced';
type Nested = 'view' | 'color' | 'juliaC' | 'family' | 'v';
export type SpecPatch = Partial<Omit<EscapeSpec, Nested> & Omit<GeometricSpec, Nested>> & {
  view?: Partial<ViewState>;
  color?: Partial<ColorSpec>;
  juliaC?: Partial<Complex>;
};

export interface StoreOptions {
  initial?: FractalSpec;
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
  /** Receives `#s=…`; defaults to history.replaceState in a browser. */
  writeHash?: (hash: string) => void;
}

function browserStorage(): StoreOptions['storage'] {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null; // storage blocked (privacy mode, sandboxed iframe)
  }
}

function browserWriteHash(hash: string): void {
  if (typeof history === 'undefined' || typeof location === 'undefined') return;
  history.replaceState(history.state, '', location.pathname + location.search + hash);
}

const FREE_SPOTS = PRESETS.filter((p) => p.tier === 'free').map((p) => p.spec);
const FREE_PALETTES = Object.entries(PALETTES)
  .filter(([, p]) => p.tier === 'free')
  .map(([id]) => id);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

export class SandboxStore {
  spec = $state.raw<FractalSpec>(defaultSpec('escape'));
  #past = $state.raw<FractalSpec[]>([]);
  #future = $state.raw<FractalSpec[]>([]);
  #mode = $state<SandboxMode>('beginner');
  canUndo = $derived(this.#past.length > 0);
  canRedo = $derived(this.#future.length > 0);

  #storage: StoreOptions['storage'];
  #writeHash: (hash: string) => void;
  #coalesce: { key: string; at: number } | null = null;
  #hashTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(opts: StoreOptions = {}) {
    this.#storage = opts.storage === undefined ? browserStorage() : opts.storage;
    this.#writeHash = opts.writeHash ?? browserWriteHash;
    if (opts.initial) this.spec = opts.initial;
    const stored = this.#read();
    if (stored === 'beginner' || stored === 'advanced') this.#mode = stored;
  }

  get mode(): SandboxMode {
    return this.#mode;
  }
  set mode(value: SandboxMode) {
    this.#mode = value;
    try {
      this.#storage?.setItem(MODE_KEY, value);
    } catch {
      /* quota or blocked storage: the mode still applies for this visit */
    }
  }

  /** Applies a patch (nested view, colour and juliaC merge one level), repaired to valid ranges. Unrepairable patches are ignored. */
  set(patch: SpecPatch, opts: { coalesceKey?: string } = {}): void {
    const cur = this.spec as unknown as Record<string, unknown>;
    const next: Record<string, unknown> = { ...cur };
    for (const [k, v] of Object.entries(patch)) {
      const base = cur[k];
      next[k] = v && typeof v === 'object' && base && typeof base === 'object' ? { ...base, ...v } : v;
    }
    const parsed = parseSpec(next);
    if (!parsed.ok) return;
    this.#commit(parsed.spec, opts.coalesceKey);
  }

  replace(spec: FractalSpec): void {
    const parsed = parseSpec(spec);
    if (parsed.ok) this.#commit(parsed.spec);
  }

  undo(): void {
    const prev = this.#past.at(-1);
    if (!prev) return;
    this.#past = this.#past.slice(0, -1);
    this.#future = [...this.#future, this.spec];
    this.#coalesce = null;
    this.#show(prev);
  }

  redo(): void {
    const next = this.#future.at(-1);
    if (!next) return;
    this.#future = this.#future.slice(0, -1);
    this.#past = [...this.#past, this.spec];
    this.#coalesce = null;
    this.#show(next);
  }

  /** A random free spot with a random free palette, as one undoable step. Never repeats the current view. */
  surpriseMe(rng: () => number = Math.random): void {
    const pick = <T>(xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(rng() * xs.length))]!;
    let spec = this.spec;
    for (let tries = 0; tries < 8 && same(spec, this.spec); tries++) {
      const spot = pick(FREE_SPOTS);
      const paletteId = pick(FREE_PALETTES);
      spec = { ...spot, color: { ...spot.color, paletteId, stops: PALETTES[paletteId]!.stops.map((s) => ({ ...s })) } };
    }
    this.replace(spec);
  }

  #commit(spec: FractalSpec, coalesceKey?: string): void {
    if (same(spec, this.spec)) return;
    const now = Date.now();
    const folds =
      coalesceKey !== undefined && this.#coalesce?.key === coalesceKey && now - this.#coalesce.at < COALESCE_MS;
    if (!folds) this.#past = [...this.#past, this.spec].slice(-HISTORY_CAP);
    this.#future = [];
    this.#coalesce = coalesceKey === undefined ? null : { key: coalesceKey, at: now };
    this.#show(spec);
  }

  #show(spec: FractalSpec): void {
    this.spec = spec;
    clearTimeout(this.#hashTimer);
    this.#hashTimer = setTimeout(() => {
      const snapshot = this.spec;
      encodeSpec(snapshot).then(
        (s) => {
          if (snapshot === this.spec) this.#writeHash('#s=' + s);
        },
        () => {},
      );
    }, HASH_DEBOUNCE_MS);
  }

  #read(): string | null {
    try {
      return this.#storage?.getItem(MODE_KEY) ?? null;
    } catch {
      return null;
    }
  }
}
