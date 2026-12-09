/** Point-density rendering for IFS attractors (the Barnsley fern). */
import { hexToRgb } from '../../core/palette.ts';
import { PALETTE_SIZE } from '../cpu/escape-kernel.ts';
import type { Affine } from './transform.ts';

/** Counts points per canvas pixel; points that land off the canvas are ignored. */
export function histogram(points: Float32Array, xf: Affine, w: number, h: number, into?: Uint32Array): Uint32Array {
  const out = into ?? new Uint32Array(w * h);
  const [a, b, c, d, e, f] = xf;
  for (let i = 0; i < points.length; i += 2) {
    const x = points[i]!;
    const y = points[i + 1]!;
    const px = Math.floor(a * x + c * y + e);
    const py = Math.floor(b * x + d * y + f);
    if (px >= 0 && px < w && py >= 0 && py < h) out[py * w + px]!++;
  }
  return out;
}

/** t = log(1 + n) / log(1 + max) through the palette; empty pixels take the background colour. */
export function densityToRGBA(hist: Uint32Array, lut: Uint8Array, background: string): Uint8ClampedArray<ArrayBuffer> {
  let max = 0;
  for (const n of hist) if (n > max) max = n;
  const [br, bg, bb] = hexToRgb(background);
  const out = new Uint8ClampedArray(hist.length * 4);
  const top = Math.log1p(max);
  for (let i = 0; i < hist.length; i++) {
    const n = hist[i]!;
    const o = i * 4;
    if (n === 0) {
      out[o] = br;
      out[o + 1] = bg;
      out[o + 2] = bb;
    } else {
      const li = Math.min(PALETTE_SIZE - 1, Math.floor((Math.log1p(n) / top) * PALETTE_SIZE)) * 4;
      out[o] = lut[li]!;
      out[o + 1] = lut[li + 1]!;
      out[o + 2] = lut[li + 2]!;
    }
    out[o + 3] = 255;
  }
  return out;
}
