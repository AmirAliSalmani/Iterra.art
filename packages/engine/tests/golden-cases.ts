import { defaultSpec, type EscapeSpec } from '@iterra/shared';

const base = defaultSpec('escape');
/** 128² reference renders; PNGs in fixtures/golden are made by scripts/make-golden.ts. */
export const GOLDEN_SIZE = 128;
export const GOLDEN_CASES: Record<string, EscapeSpec> = {
  'mandelbrot-p2': base,
  'mandelbrot-p5': { ...base, power: 5, view: { ...base.view, cx: '0', zoom: '1.2' } },
  'burning-ship': { ...base, variant: 'burningShip', view: { cx: '-0.4', cy: '-0.5', zoom: '0.9', rotationDeg: 0 } },
  tricorn: { ...base, variant: 'tricorn', view: { cx: '-0.3', cy: '0', zoom: '1', rotationDeg: 0 } },
  'julia-dragon': {
    ...base,
    mode: 'julia',
    juliaC: { re: -0.8, im: 0.156 },
    view: { cx: '0', cy: '0', zoom: '1.3', rotationDeg: 0 },
  },
};
