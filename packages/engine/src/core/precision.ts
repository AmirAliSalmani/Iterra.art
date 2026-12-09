/**
 * Which arithmetic a view needs. rel is a pixel's size relative to the centre's
 * magnitude: rel = 4 / (zoom · heightPx) / max(|cx|, |cy|, 1).
 * f32 (24-bit mantissa) is enough while rel ≥ 2⁻²², df64 (~48 bits) while
 * rel ≥ 2⁻⁴⁸, and deeper views need perturbation. Computed in log10 from the
 * decimal strings so zooms like 1e5000 never overflow a double.
 */
import { zoomLog10, type ViewState } from '@iterra/shared';
import type { Precision } from '../render/types.ts';

const F32 = -22 * Math.log10(2);
const DF64 = -48 * Math.log10(2);

/** log10 |x| for a decimal string; values that are not finite count as 0 (|x| ≤ 1). */
function magLog10(x: string): number {
  const v = Math.abs(Number(x));
  return Number.isFinite(v) && v > 0 ? Math.log10(v) : 0;
}

export function requiredPrecision(view: ViewState, heightPx: number): Precision {
  const rel =
    Math.log10(4) -
    zoomLog10(view.zoom) -
    Math.log10(Math.max(1, heightPx)) -
    Math.max(magLog10(view.cx), magLog10(view.cy), 0);
  if (rel >= F32) return 'f32';
  if (rel >= DF64) return 'df64';
  return 'perturbation';
}
