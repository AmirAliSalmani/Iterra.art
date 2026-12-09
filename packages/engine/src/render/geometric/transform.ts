import type { ViewState } from '@iterra/shared';

/** Canvas 2D affine [a, b, c, d, e, f] taking plane (x, y) to canvas pixels: px = a·x + c·y + e, py = b·x + d·y + f. */
export type Affine = [number, number, number, number, number, number];

/** Plane → canvas pixels for a view (zoom 1 = 4 units across the short edge, y up, rotation about the centre). */
export function planeToPixel(view: ViewState, w: number, h: number): Affine {
  const cx = Number(view.cx);
  const cy = Number(view.cy);
  const k = (Number(view.zoom) * Math.min(w, h)) / 4; // pixels per unit
  const r = (view.rotationDeg * Math.PI) / 180;
  const cs = Math.cos(r) * k;
  const sn = Math.sin(r) * k;
  // rotate by −r, scale by k, flip y, move the centre to the middle of the canvas
  const a = cs;
  const c = sn;
  const b = sn;
  const d = -cs;
  return [a, b, c, d, w / 2 - a * cx - c * cy, h / 2 - b * cx - d * cy];
}
