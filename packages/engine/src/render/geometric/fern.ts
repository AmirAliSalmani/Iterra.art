/** The fern's density histogram, built in chunks so progress can be reported and memory stays small. */
import { chaosGame, fernMaps, MAX_POINTS } from '../../core/ifs.ts';
import { mulberry32 } from '../../core/rng.ts';
import { histogram } from './density.ts';
import type { Affine } from './transform.ts';

export interface FernJob {
  leanDeg: number;
  size: number;
  /** 5 000 × 2^depth, at most MAX_POINTS. */
  points: number;
  xf: Affine;
  w: number;
  h: number;
}

export const fernPoints = (depth: number) => Math.min(MAX_POINTS, 5000 * 2 ** depth);
const CHUNK = 250_000;

/** Runs the chaos game in chunks (each seeded, so the picture never changes between renders). */
export function* fernHistogram(job: FernJob): Generator<number, Uint32Array> {
  const maps = fernMaps(job.leanDeg, job.size);
  const hist = new Uint32Array(job.w * job.h);
  const chunks = Math.max(1, Math.ceil(job.points / CHUNK));
  for (let k = 0; k < chunks; k++) {
    const count = Math.min(CHUNK, job.points - k * CHUNK);
    histogram(chaosGame(maps, Math.max(1000, count), mulberry32(k + 1)), job.xf, job.w, job.h, hist);
    yield (k + 1) / chunks;
  }
  return hist;
}
