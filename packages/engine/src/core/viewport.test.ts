import { describe, expect, it } from 'vitest';
import type { ViewState } from '@iterra/shared';
import { c, type Complex } from './complex.ts';
import { complexToPixel, panBy, pixelToComplex, rotateBy, viewportToView, viewToViewport, zoomAt } from './viewport.ts';

function expectClose(a: Complex, b: Complex, eps: number) {
  expect(Math.abs(a.re - b.re)).toBeLessThan(eps);
  expect(Math.abs(a.im - b.im)).toBeLessThan(eps);
}
const view: ViewState = { cx: '-0.75', cy: '0.1', zoom: '2.5', rotationDeg: 30 };

describe('viewport', () => {
  it('maps pixel centres with y up; zoom 1 spans 4 units across the short edge', () => {
    const vp = viewToViewport({ cx: '0', cy: '0', zoom: '1', rotationDeg: 0 }, 400, 200);
    expect(vp.scale).toBeCloseTo(4 / 200, 15);
    expectClose(pixelToComplex(vp, 200, 100), c(0.01, -0.01), 1e-12);
    expectClose(pixelToComplex(vp, 0, 0), c(-4 + 0.01, 2 - 0.01), 1e-12);
  });
  it('complexToPixel inverts pixelToComplex, rotation included', () => {
    const vp = viewToViewport(view, 640, 480);
    const z = pixelToComplex(vp, 123, 321);
    const p = complexToPixel(vp, z);
    expect(p.x).toBeCloseTo(123, 9);
    expect(p.y).toBeCloseTo(321, 9);
  });
  it('zoomAt keeps the point under the cursor fixed', () => {
    const vp = viewToViewport({ cx: '0', cy: '0', zoom: '1', rotationDeg: 0 }, 400, 200);
    const z = pixelToComplex(vp, 37, 81);
    expectClose(pixelToComplex(zoomAt(vp, 37, 81, 2.5), 37, 81), z, 1e-12);
    const rv = viewToViewport(view, 400, 300);
    const zr = pixelToComplex(rv, 10, 250);
    expectClose(pixelToComplex(zoomAt(rv, 10, 250, 0.3), 10, 250), zr, 1e-12);
  });
  it('zoomAt with factor > 1 zooms in', () => {
    const vp = viewToViewport(view, 400, 300);
    expect(zoomAt(vp, 0, 0, 2).scale).toBeCloseTo(vp.scale / 2, 15);
  });
  it('panBy moves content with the drag', () => {
    const vp = viewToViewport(view, 400, 300);
    const before = pixelToComplex(vp, 100, 100);
    const moved = panBy(vp, 30, -20);
    expectClose(pixelToComplex(moved, 130, 80), before, 1e-12);
  });
  it('rotateBy turns the view about its centre', () => {
    const vp = viewToViewport({ cx: '1', cy: '2', zoom: '1', rotationDeg: 0 }, 200, 200);
    const r = rotateBy(vp, Math.PI / 2);
    expect(r.cx).toBe(1);
    expect(r.cy).toBe(2);
    expect(r.rotation).toBeCloseTo(Math.PI / 2, 15);
  });
  it('round-trips view → viewport → view', () => {
    expect(viewportToView(viewToViewport(view, 800, 600))).toEqual(view);
  });
  it('throws RangeError when zoom is too deep for doubles (deep views use perturbation)', () => {
    expect(() => viewToViewport({ ...view, zoom: '1e400' }, 10, 10)).toThrow(RangeError);
    expect(() => viewToViewport({ ...view, zoom: 'abc' }, 10, 10)).toThrow(RangeError);
  });
});
