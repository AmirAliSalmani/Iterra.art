/** Spec + viewport → the uniform values every GPU escape shader takes (WebGL2 and WebGPU share them). */
import type { EscapeSpec } from '@iterra/shared';
import { hexToRgb } from '../core/palette.ts';
import type { Viewport } from '../core/viewport.ts';

export interface EscapeUniforms {
  center: [number, number];
  /** Plane units per device pixel. */
  scale: number;
  rot: number;
  res: [number, number];
  maxIter: number;
  bailout2: number;
  juliaC: [number, number];
  /** 0 Mandelbrot, 1 Julia. */
  mode: 0 | 1;
  /** 0 mandelbrot, 1 burningShip, 2 tricorn. */
  variant: 0 | 1 | 2;
  power: number;
  density: number;
  offset: number;
  /** 0 smooth, 1 banded. */
  shading: 0 | 1;
  /** 0 none, 1 point, 2 cross, 3 circle. */
  trap: 0 | 1 | 2 | 3;
  de: 0 | 1;
  /** Linear 0..1 sRGB components (the shader writes them back unchanged). */
  interior: [number, number, number];
}

const VARIANT = { mandelbrot: 0, burningShip: 1, tricorn: 2 } as const;
const TRAP = { none: 0, point: 1, cross: 2, circle: 3 } as const;

export function escapeUniforms(spec: EscapeSpec, vp: Viewport): EscapeUniforms {
  const [r, g, b] = hexToRgb(spec.color.interior);
  return {
    center: [vp.cx, vp.cy],
    scale: vp.scale,
    rot: vp.rotation,
    res: [vp.widthPx, vp.heightPx],
    maxIter: spec.maxIter,
    bailout2: spec.bailout * spec.bailout,
    juliaC: [spec.juliaC.re, spec.juliaC.im],
    mode: spec.mode === 'julia' ? 1 : 0,
    variant: VARIANT[spec.variant],
    power: spec.power,
    density: spec.color.density,
    offset: spec.color.offset,
    shading: spec.color.shading === 'banded' ? 1 : 0,
    trap: TRAP[spec.color.trap],
    de: spec.color.distanceEstimate ? 1 : 0,
    interior: [r / 255, g / 255, b / 255],
  };
}
