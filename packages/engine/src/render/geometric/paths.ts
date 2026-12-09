/** Koch and Dragon as strokes coloured along their arc length through the palette. */
import { rgbToHex } from '../../core/palette.ts';
import { PALETTE_SIZE } from '../cpu/escape-kernel.ts';
import type { Affine } from './transform.ts';

/** Palette entry for segment i of n: t = wrap(i/n · density + offset). */
export function pathColorIndex(i: number, n: number, density: number, offset: number): number {
  const t = (i / n) * density + offset;
  return Math.min(PALETTE_SIZE - 1, Math.floor((t - Math.floor(t)) * PALETTE_SIZE));
}

type Ctx = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'lineTo' | 'stroke' | 'setTransform' | 'lineWidth' | 'strokeStyle' | 'lineJoin' | 'lineCap'
>;

/**
 * Strokes segments (x1, y1, x2, y2) in runs that share a colour: consecutive segments
 * join into one path, so the line stays continuous and there are at most a few
 * hundred stroke calls even for 262 144 segments.
 */
export function drawPaths(
  ctx: Ctx,
  segs: Float32Array,
  xf: Affine,
  lut: Uint8Array,
  color: { density: number; offset: number },
  lineWidthPx: number,
  buckets = 256,
): void {
  const n = segs.length / 4;
  const [a, b, c, d, e, f] = xf;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineWidth = lineWidthPx;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  const step = PALETTE_SIZE / buckets;
  let i = 0;
  while (i < n) {
    const bucket = Math.floor(pathColorIndex(i, n, color.density, color.offset) / step);
    const li = Math.floor(bucket * step + step / 2) * 4;
    ctx.strokeStyle = rgbToHex([lut[li]!, lut[li + 1]!, lut[li + 2]!]);
    ctx.beginPath();
    let px = NaN;
    let py = NaN;
    do {
      const o = i * 4;
      const x1 = a * segs[o]! + c * segs[o + 1]! + e;
      const y1 = b * segs[o]! + d * segs[o + 1]! + f;
      if (x1 !== px || y1 !== py) ctx.moveTo(x1, y1);
      px = a * segs[o + 2]! + c * segs[o + 3]! + e;
      py = b * segs[o + 2]! + d * segs[o + 3]! + f;
      ctx.lineTo(px, py);
      i++;
    } while (i < n && Math.floor(pathColorIndex(i, n, color.density, color.offset) / step) === bucket);
    ctx.stroke();
  }
}

/**
 * Rotates a path about its start so the start→end chord points along +x. The dragon
 * turns 45° with every level; aligned, it keeps the same framing at any depth or fold.
 */
export function alignPath(segs: Float32Array): Float32Array {
  const n = segs.length;
  if (n < 4) return segs;
  const sx = segs[0]!;
  const sy = segs[1]!;
  const phi = Math.atan2(segs[n - 1]! - sy, segs[n - 2]! - sx);
  const cs = Math.cos(-phi);
  const sn = Math.sin(-phi);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i += 2) {
    const x = segs[i]! - sx;
    const y = segs[i + 1]! - sy;
    out[i] = x * cs - y * sn;
    out[i + 1] = x * sn + y * cs;
  }
  return out;
}
