import type { ViewState } from '@iterra/shared';
import type { Complex } from './complex.ts';

/** scale = plane units per device pixel; rotation in radians; centre in plane units. */
export interface Viewport {
  cx: number;
  cy: number;
  scale: number;
  rotation: number;
  widthPx: number;
  heightPx: number;
}

/** Rounds away float noise so views survive a round trip as the same strings. */
const tidy = (x: number): number => Number(x.toPrecision(15));
const num = (x: number): string => String(tidy(x) === 0 ? 0 : tidy(x));

function rotate(x: number, y: number, rad: number): [number, number] {
  if (rad === 0) return [x, y];
  const cs = Math.cos(rad);
  const sn = Math.sin(rad);
  return [x * cs - y * sn, x * sn + y * cs];
}

/** The plane point at the centre of pixel (px, py); row 0 is the top, the plane's y axis points up. */
export function pixelToComplex(vp: Viewport, px: number, py: number): Complex {
  const dx = (px + 0.5 - vp.widthPx / 2) * vp.scale;
  const dy = -(py + 0.5 - vp.heightPx / 2) * vp.scale;
  const [rx, ry] = rotate(dx, dy, vp.rotation);
  return { re: vp.cx + rx, im: vp.cy + ry };
}

/** Inverse of pixelToComplex: the pixel coordinates (centre-based) where z lands. */
export function complexToPixel(vp: Viewport, z: Complex): { x: number; y: number } {
  const [dx, dy] = rotate(z.re - vp.cx, z.im - vp.cy, -vp.rotation);
  return { x: dx / vp.scale + vp.widthPx / 2 - 0.5, y: -dy / vp.scale + vp.heightPx / 2 - 0.5 };
}

/** Zooms by `factor` (> 1 zooms in) keeping the point under pixel (px, py) fixed. */
export function zoomAt(vp: Viewport, px: number, py: number, factor: number): Viewport {
  const z = pixelToComplex(vp, px, py);
  const scale = vp.scale / factor;
  const dx = (px + 0.5 - vp.widthPx / 2) * scale;
  const dy = -(py + 0.5 - vp.heightPx / 2) * scale;
  const [rx, ry] = rotate(dx, dy, vp.rotation);
  return { ...vp, scale, cx: z.re - rx, cy: z.im - ry };
}

/** Moves the view so content follows a drag of (dxPx, dyPx) screen pixels. */
export function panBy(vp: Viewport, dxPx: number, dyPx: number): Viewport {
  const [rx, ry] = rotate(-dxPx * vp.scale, dyPx * vp.scale, vp.rotation);
  return { ...vp, cx: vp.cx + rx, cy: vp.cy + ry };
}

/** Turns the view about its centre. */
export function rotateBy(vp: Viewport, rad: number): Viewport {
  return { ...vp, rotation: vp.rotation + rad };
}

/**
 * ViewState (decimal strings) → Viewport (doubles). Throws RangeError when the
 * numbers do not fit a double; views that deep render through the perturbation tier.
 */
export function viewToViewport(view: ViewState, widthPx: number, heightPx: number): Viewport {
  const zoom = Number(view.zoom);
  const cx = Number(view.cx);
  const cy = Number(view.cy);
  if (!Number.isFinite(zoom) || zoom <= 0) throw new RangeError(`zoom ${view.zoom} does not fit a double`);
  if (!Number.isFinite(cx) || !Number.isFinite(cy))
    throw new RangeError(`centre ${view.cx}, ${view.cy} is not a finite number`);
  const scale = 4 / (zoom * Math.min(widthPx, heightPx));
  if (!(scale > 0) || !Number.isFinite(scale)) throw new RangeError(`zoom ${view.zoom} is too deep for doubles`);
  return { cx, cy, scale, rotation: (view.rotationDeg * Math.PI) / 180, widthPx, heightPx };
}

export function viewportToView(vp: Viewport): ViewState {
  return {
    cx: num(vp.cx),
    cy: num(vp.cy),
    zoom: num(4 / (vp.scale * Math.min(vp.widthPx, vp.heightPx))),
    rotationDeg: tidy((vp.rotation * 180) / Math.PI),
  };
}
