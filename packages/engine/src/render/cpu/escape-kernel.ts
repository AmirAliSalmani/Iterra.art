/**
 * Reference escape-time kernel. Pure and allocation-free per step; the GPU
 * shaders (Tasks 3.2, 3.3) match these semantics and are checked against it.
 *
 * Colour rules (t is a palette position in [0, 1), looked up in a 1024-entry LUT):
 * - smooth:  t = colorT(ν), ν the normalised continuous iteration count
 * - banded:  t = colorT(n), n the whole iteration count
 * - trap:    t = wrap(√d·density + offset), d the orbit's closest approach to the trap
 *            (overrides smooth/banded for escaping points)
 * - distance estimate: escaping colours × (0.25 + 0.75·√f), f = clamp(DE / 2px, 0, 1),
 *   so filaments thinner than a pixel get a crisp dark outline
 * - points that never escape use the interior colour.
 */
import type { EscapeSpec } from '@iterra/shared';
import { smoothIter } from '../../core/escape.ts';
import { colorT, hexToRgb, paletteLUT } from '../../core/palette.ts';
import type { Viewport } from '../../core/viewport.ts';

export const PALETTE_SIZE = 1024;

export const lutIndex = (t: number): number => Math.min(PALETTE_SIZE - 1, Math.max(0, Math.floor(t * PALETTE_SIZE)));
const wrap01 = (x: number): number => x - Math.floor(x);

const lutCache = new Map<string, Uint8Array>();
function lutFor(stops: EscapeSpec['color']['stops']): Uint8Array {
  const key = JSON.stringify(stops);
  let lut = lutCache.get(key);
  if (!lut) {
    lut = paletteLUT(stops, PALETTE_SIZE);
    if (lutCache.size >= 16) lutCache.delete(lutCache.keys().next().value!);
    lutCache.set(key, lut);
  }
  return lut;
}

/**
 * Renders rows [rowStart, rowEnd) of the frame described by `vp` into `out`, whose
 * first byte is the first pixel of row `rowStart` (RGBA, row 0 = top).
 */
export function renderEscapeRGBA(
  spec: EscapeSpec,
  vp: Viewport,
  rowStart: number,
  rowEnd: number,
  out: Uint8ClampedArray,
): void {
  const w = vp.widthPx;
  if (out.length !== w * (rowEnd - rowStart) * 4)
    throw new RangeError(
      `out holds ${out.length} bytes; rows ${rowStart}–${rowEnd} of width ${w} need ${w * (rowEnd - rowStart) * 4}`,
    );

  const { maxIter, bailout, power: p, color } = spec;
  const julia = spec.mode === 'julia';
  const fold = spec.variant === 'burningShip' ? 1 : spec.variant === 'tricorn' ? 2 : 0;
  const b2 = bailout * bailout;
  const trap = color.trap;
  const useTrap = trap !== 'none';
  const useDE = color.distanceEstimate;
  const banded = color.shading === 'banded';
  const lut = lutFor(color.stops);
  const [ir, ig, ib] = hexToRgb(color.interior);
  const cos = Math.cos(vp.rotation);
  const sin = Math.sin(vp.rotation);
  const jr = spec.juliaC.re;
  const ji = spec.juliaC.im;
  const twoPx = 2 * vp.scale;
  // Exact shortcut: the classic set's main cardioid and period-2 bulb never escape.
  const bulbs = fold === 0 && p === 2 && !julia;

  let o = 0;
  for (let py = rowStart; py < rowEnd; py++) {
    const dy = -(py + 0.5 - vp.heightPx / 2) * vp.scale;
    for (let px = 0; px < w; px++) {
      const dx = (px + 0.5 - w / 2) * vp.scale;
      const re = vp.cx + dx * cos - dy * sin;
      const im = vp.cy + dx * sin + dy * cos;
      let zx = julia ? re : 0;
      let zy = julia ? im : 0;
      const cr = julia ? jr : re;
      const ci = julia ? ji : im;
      let ddx = julia ? 1 : 0;
      let ddy = 0;
      let minD = Infinity;
      let n = 0;
      let escaped = false;
      if (bulbs) {
        const xq = re - 0.25;
        const q = xq * xq + im * im;
        if (q * (q + xq) <= 0.25 * im * im || (re + 1) * (re + 1) + im * im <= 0.0625) n = maxIter;
      }
      while (n < maxIter) {
        let wx = zx;
        let wy = zy;
        if (fold === 1) {
          wx = Math.abs(wx);
          wy = Math.abs(wy);
        } else if (fold === 2) wy = -wy;
        if (useDE) {
          // dz' = p·w^(p−1)·dz (+1 in Mandelbrot mode); exact for Mandelbrot, the usual approximation for folds
          let qx = 1;
          let qy = 0;
          for (let k = 1; k < p; k++) {
            const t = qx * wx - qy * wy;
            qy = qx * wy + qy * wx;
            qx = t;
          }
          const kx = p * qx;
          const ky = p * qy;
          const ndx = kx * ddx - ky * ddy + (julia ? 0 : 1);
          ddy = kx * ddy + ky * ddx;
          ddx = ndx;
        }
        if (p === 2) {
          zx = wx * wx - wy * wy + cr;
          zy = 2 * wx * wy + ci;
        } else {
          let rx = wx;
          let ry = wy;
          for (let k = 1; k < p; k++) {
            const t = rx * wx - ry * wy;
            ry = rx * wy + ry * wx;
            rx = t;
          }
          zx = rx + cr;
          zy = ry + ci;
        }
        n++;
        const m = zx * zx + zy * zy;
        if (useTrap) {
          const d =
            trap === 'point'
              ? Math.sqrt(m)
              : trap === 'cross'
                ? Math.min(Math.abs(zx), Math.abs(zy))
                : Math.abs(Math.sqrt(m) - 1);
          if (d < minD) minD = d;
        }
        if (!(m <= b2)) {
          escaped = true;
          break;
        }
      }

      if (!escaped) {
        out[o] = ir;
        out[o + 1] = ig;
        out[o + 2] = ib;
      } else {
        const t = useTrap
          ? wrap01(Math.sqrt(minD) * color.density + color.offset)
          : colorT(banded ? n : smoothIter({ n, z: { re: zx, im: zy }, escaped }, p, bailout), color);
        const li = lutIndex(t) * 4;
        let shade = 1;
        if (useDE) {
          const r = Math.sqrt(zx * zx + zy * zy);
          const de = (0.5 * r * Math.log(r)) / Math.hypot(ddx, ddy);
          if (Number.isFinite(de)) shade = 0.25 + 0.75 * Math.sqrt(Math.min(1, Math.max(0, de / twoPx)));
        }
        out[o] = lut[li]! * shade;
        out[o + 1] = lut[li + 1]! * shade;
        out[o + 2] = lut[li + 2]! * shade;
      }
      out[o + 3] = 255;
      o += 4;
    }
  }
}
