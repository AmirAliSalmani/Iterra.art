import { describe, expect, it } from 'vitest';
import { defaultSpec, type EscapeSpec } from '@iterra/shared';
import { describeSpec } from './describe.ts';

describe('describeSpec', () => {
  it('reads the default view the way the plan writes it', () => {
    expect(describeSpec(defaultSpec('escape'))).toBe(
      'Mandelbrot set, power 2, centred at −0.75 + 0i, zoom ×1, 500 iterations, Jewel palette',
    );
  });
  it('names Julia sets by their seed and the other variants by name', () => {
    const j: EscapeSpec = {
      ...defaultSpec('escape'),
      mode: 'julia',
      view: { cx: '0', cy: '0', zoom: '1.3', rotationDeg: 0 },
    };
    expect(describeSpec(j)).toBe(
      'Julia set for c = −0.8 + 0.156i, power 2, centred at 0 + 0i, zoom ×1.3, 500 iterations, Jewel palette',
    );
    expect(describeSpec({ ...defaultSpec('escape'), variant: 'burningShip', power: 3 })).toMatch(
      /^Burning Ship fractal, power 3,/,
    );
    expect(describeSpec({ ...defaultSpec('escape'), variant: 'tricorn' })).toMatch(/^Tricorn, power 2,/);
  });
  it('rounds the centre to what the zoom can show and groups large zooms', () => {
    const s: EscapeSpec = {
      ...defaultSpec('escape'),
      maxIter: 2400,
      view: { cx: '-0.743643887037158704752', cy: '-0.131825904205311970493', zoom: '3000', rotationDeg: 0 },
    };
    expect(describeSpec(s)).toBe(
      'Mandelbrot set, power 2, centred at −0.743644 − 0.131826i, zoom ×3,000, 2,400 iterations, Jewel palette',
    );
    const deep = { ...s, view: { ...s.view, zoom: '2.5e40' } };
    expect(describeSpec(deep)).toContain('zoom ×2.5 × 10⁴⁰');
    expect(describeSpec(deep)).toContain('centred at −0.74364388703715870475');
  });
  it('mentions rotation only when the view is turned, and unknown palettes as custom', () => {
    const s = { ...defaultSpec('escape'), view: { cx: '-0.75', cy: '0', zoom: '1', rotationDeg: 30 } };
    expect(describeSpec(s)).toContain('zoom ×1, turned 30°,');
    const c = { ...defaultSpec('escape'), color: { ...defaultSpec('escape').color, paletteId: 'mine' } };
    expect(describeSpec(c)).toMatch(/custom palette$/);
  });
  it('describes geometric fractals by kind and depth', () => {
    expect(describeSpec(defaultSpec('geometric', 'koch'))).toMatch(
      /^Koch snowflake, depth \d+, zoom ×1, Jewel palette$/,
    );
    expect(describeSpec(defaultSpec('geometric', 'barnsleyFern'))).toMatch(/^Barnsley fern, /);
  });
});
