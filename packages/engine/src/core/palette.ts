import type { ColorSpec, PaletteStop } from '@iterra/shared';

export type RGB = [number, number, number];
export type Lab = [number, number, number];
export type { PaletteStop };

export function hexToRgb(hex: string): RGB {
  const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex);
  if (!m) throw new Error(`Not a #rrggbb colour: ${hex}`);
  return [parseInt(m[1]!, 16), parseInt(m[2]!, 16), parseInt(m[3]!, 16)];
}

export function rgbToHex([r, g, b]: RGB): string {
  const h = (v: number) =>
    Math.round(Math.min(255, Math.max(0, v)))
      .toString(16)
      .padStart(2, '0');
  return `#${h(r)}${h(g)}${h(b)}`;
}

const toLinear = (v: number) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};
const fromLinear = (v: number) => {
  const s = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, s)) * 255);
};

function linearToOklab(r: number, g: number, b: number): Lab {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([L, a, b]: Lab): [number, number, number] {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

export function srgbToOklab([r, g, b]: RGB): Lab {
  return linearToOklab(toLinear(r), toLinear(g), toLinear(b));
}

export function oklabToSrgb(lab: Lab): RGB {
  const [r, g, b] = oklabToLinear(lab);
  return [fromLinear(r), fromLinear(g), fromLinear(b)];
}

interface Prepared {
  pos: number;
  lab: Lab;
}
const cache = new WeakMap<readonly PaletteStop[], Prepared[]>();
function prepare(stops: readonly PaletteStop[]): Prepared[] {
  let p = cache.get(stops);
  if (!p) {
    if (stops.length === 0) throw new Error('A palette needs at least one stop');
    p = stops.map((s) => ({ pos: s.pos, lab: srgbToOklab(hexToRgb(s.color)) })).sort((a, b) => a.pos - b.pos);
    cache.set(stops, p);
  }
  return p;
}

const wrap01 = (t: number) => {
  const f = t - Math.floor(t);
  return f >= 1 ? 0 : f;
};

/**
 * Samples a gradient at t (wrapped modulo 1), interpolating in OKLab so mixes
 * stay vivid. Between the last stop and the first it blends across the seam,
 * so cycling the offset never jumps.
 */
export function samplePalette(stops: readonly PaletteStop[], t: number): RGB {
  const p = prepare(stops);
  const x = wrap01(t);
  if (p.length === 1) return oklabToSrgb(p[0]!.lab);
  let a = p[p.length - 1]!;
  let b = p[0]!;
  let span = 1 - a.pos + b.pos;
  let u = x >= a.pos ? x - a.pos : x + 1 - a.pos;
  for (let i = 0; i < p.length - 1; i++) {
    const s0 = p[i]!;
    const s1 = p[i + 1]!;
    if (x >= s0.pos && x <= s1.pos) {
      a = s0;
      b = s1;
      span = s1.pos - s0.pos;
      u = x - s0.pos;
      break;
    }
  }
  const f = span > 0 ? u / span : 0;
  return oklabToSrgb([
    a.lab[0] + (b.lab[0] - a.lab[0]) * f,
    a.lab[1] + (b.lab[1] - a.lab[1]) * f,
    a.lab[2] + (b.lab[2] - a.lab[2]) * f,
  ]);
}

/** RGBA lookup table for GPU textures: entry i is the palette at i / size. */
export function paletteLUT(stops: readonly PaletteStop[], size = 1024): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(size * 4);
  for (let i = 0; i < size; i++) {
    const [r, g, b] = samplePalette(stops, i / size);
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
    out[i * 4 + 3] = 255;
  }
  return out;
}

/** Palette position for a smooth iteration count: (smooth·density/100 + offset) mod 1. */
export function colorT(smooth: number, color: Pick<ColorSpec, 'density' | 'offset'>): number {
  return wrap01((smooth * color.density) / 100 + color.offset);
}

/* Colour-vision deficiency simulation, Machado, Oliveira & Fernandes (2009), severity 1.0, linear RGB. */
const CVD = {
  protanopia: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  deuteranopia: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.01182, 0.04294, 0.968881],
} as const;
export type Cvd = keyof typeof CVD;

export function simulateCvd(rgb: RGB, kind: Cvd): RGB {
  const m = CVD[kind];
  const [r, g, b] = [toLinear(rgb[0]), toLinear(rgb[1]), toLinear(rgb[2])];
  const c = (x: number) => fromLinear(Math.min(1, Math.max(0, x)));
  return [c(m[0] * r + m[1] * g + m[2] * b), c(m[3] * r + m[4] * g + m[5] * b), c(m[6] * r + m[7] * g + m[8] * b)];
}

/**
 * True when OKLab lightness changes in one direction across the gradient
 * (first stop to last) for deuteranopes and protanopes: the order of values
 * stays readable without hue.
 */
export function isMonotonicUnderCvd(stops: readonly PaletteStop[], samples = 64, tolerance = 0.004): boolean {
  const p = prepare(stops);
  const start = p[0]!.pos;
  const end = p[p.length - 1]!.pos;
  for (const kind of Object.keys(CVD) as Cvd[]) {
    const L: number[] = [];
    for (let i = 0; i <= samples; i++) {
      const t = start + ((end - start) * i) / samples;
      L.push(srgbToOklab(simulateCvd(samplePalette(stops, Math.min(t, end - 1e-9)), kind))[0]);
    }
    const dir = Math.sign(L[L.length - 1]! - L[0]!);
    if (dir === 0) return false;
    for (let i = 1; i < L.length; i++) if ((L[i]! - L[i - 1]!) * dir < -tolerance) return false;
  }
  return true;
}
