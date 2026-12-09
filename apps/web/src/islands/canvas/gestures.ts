import { addDecimal, fracDigits, LIMITS, zoomLog10, type ViewState } from '@iterra/shared';

// Pan, zoom, pinch and keyboard on a view whose centre is a decimal string.
// Offsets are worked out as doubles at the current scale (always a few hundred
// pixels' worth) and then added to the centre exactly, so a view ×1e300 deep
// keeps every digit it needs. Zoom is carried in log10 for the same reason.

export type Gesture =
  | { type: 'wheel'; deltaY: number; x: number; y: number }
  | { type: 'drag'; dx: number; dy: number }
  | { type: 'pinch'; scale: number; x: number; y: number; dx?: number; dy?: number }
  | { type: 'key'; key: string };

export const HOME_VIEW: ViewState = { cx: '-0.75', cy: '0', zoom: '1', rotationDeg: 0 };
export const WHEEL_RATE = 0.0015;
const PAN_STEP = 0.1;
const KEY_ZOOM = 1.25;
const ROTATE_STEP = 15;
const GUARD_DIGITS = 12;

/** A zoom string from its log10: plain below 1e15, mantissa-and-exponent above. */
export function zoomFromLog10(l: number): string {
  const L = Math.max(LIMITS.minZoomLog10, l);
  const trim = (s: string) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
  if (L < 15) return trim((10 ** L).toPrecision(15));
  let e = Math.floor(L);
  let m = 10 ** (L - e);
  if (Number(m.toPrecision(15)) >= 10) {
    m /= 10;
    e += 1;
  }
  return `${trim(m.toPrecision(15))}e${e}`;
}

/** log10 of pixels per plane unit. */
const perUnitLog = (zoomL: number, w: number, h: number) => zoomL + Math.log10(Math.min(w, h) / 4);

/** Digits after the point a centre needs at this depth (never fewer than it already has). */
const digitsFor = (s: string, pxLog: number) => Math.max(fracDigits(s), Math.ceil(pxLog) + GUARD_DIGITS);

/** Rotate a screen offset (px, y down) into plane directions (y up). */
function toPlane(view: ViewState, ox: number, oy: number): [number, number] {
  const r = (view.rotationDeg * Math.PI) / 180;
  const x = ox,
    y = -oy;
  return [x * Math.cos(r) - y * Math.sin(r), x * Math.sin(r) + y * Math.cos(r)];
}

/** Move the centre by a plane offset given in pixels at scale 10^pxLog px/unit. */
function shift(view: ViewState, px: [number, number], pxLog: number): Pick<ViewState, 'cx' | 'cy'> {
  const n = Math.floor(pxLog);
  const k = 10 ** -(pxLog - n);
  return {
    cx: addDecimal(view.cx, px[0] * k, digitsFor(view.cx, pxLog), -n),
    cy: addDecimal(view.cy, px[1] * k, digitsFor(view.cy, pxLog), -n),
  };
}

/** The plane point under canvas pixel (x, y), as exact decimal strings. */
export function worldAt(view: ViewState, x: number, y: number, w: number, h: number): [string, string] {
  const pxLog = perUnitLog(zoomLog10(view.zoom), w, h);
  const n = Math.floor(pxLog);
  const k = 10 ** -(pxLog - n);
  const [px, py] = toPlane(view, x - w / 2, y - h / 2);
  // eight digits finer than the view needs, so the answer is exact well below a pixel
  const d = (s: string) => digitsFor(s, pxLog) + 8;
  return [addDecimal(view.cx, px * k, d(view.cx), -n), addDecimal(view.cy, py * k, d(view.cy), -n)];
}

/** Zoom by `f` about canvas point (x, y). */
function zoomAbout(view: ViewState, f: number, x: number, y: number, w: number, h: number): ViewState {
  const L = zoomLog10(view.zoom);
  const L2 = Math.max(LIMITS.minZoomLog10, L + Math.log10(f));
  const realF = 10 ** (L2 - L);
  const [ox, oy] = toPlane(view, x - w / 2, y - h / 2);
  const t = 1 - 1 / realF;
  const c = shift(view, [ox * t, oy * t], perUnitLog(L, w, h));
  // round to the depth of the new view so digits keep pace with the zoom
  const pxLog2 = perUnitLog(L2, w, h);
  return {
    cx: addDecimal(c.cx, 0, digitsFor(c.cx, pxLog2)),
    cy: addDecimal(c.cy, 0, digitsFor(c.cy, pxLog2)),
    zoom: zoomFromLog10(L2),
    rotationDeg: view.rotationDeg,
  };
}

function pan(view: ViewState, dx: number, dy: number, w: number, h: number): ViewState {
  const [px, py] = toPlane(view, -dx, -dy);
  return { ...view, ...shift(view, [px, py], perUnitLog(zoomLog10(view.zoom), w, h)) };
}

const wrapDeg = (d: number) => {
  const r = ((((d + 180) % 360) + 360) % 360) - 180;
  return r === -180 ? 180 : r;
};

export function applyGesture(
  view: ViewState,
  g: Gesture,
  w: number,
  h: number,
  home: ViewState = HOME_VIEW,
): ViewState {
  switch (g.type) {
    case 'wheel':
      return zoomAbout(view, Math.exp(-g.deltaY * WHEEL_RATE), g.x, g.y, w, h);
    case 'drag':
      return pan(view, g.dx, g.dy, w, h);
    case 'pinch': {
      const z = zoomAbout(view, g.scale, g.x, g.y, w, h);
      return g.dx || g.dy ? pan(z, g.dx ?? 0, g.dy ?? 0, w, h) : z;
    }
    case 'key':
      switch (g.key) {
        case 'ArrowLeft':
          return pan(view, PAN_STEP * w, 0, w, h);
        case 'ArrowRight':
          return pan(view, -PAN_STEP * w, 0, w, h);
        case 'ArrowUp':
          return pan(view, 0, PAN_STEP * h, w, h);
        case 'ArrowDown':
          return pan(view, 0, -PAN_STEP * h, w, h);
        case '+':
        case '=':
          return zoomAbout(view, KEY_ZOOM, w / 2, h / 2, w, h);
        case '-':
        case '_':
          return zoomAbout(view, 1 / KEY_ZOOM, w / 2, h / 2, w, h);
        case '0':
          return { ...home };
        case 'r':
          return { ...view, rotationDeg: wrapDeg(view.rotationDeg + ROTATE_STEP) };
        case 'R':
          return { ...view, rotationDeg: wrapDeg(view.rotationDeg - ROTATE_STEP) };
        default:
          return view;
      }
  }
}
