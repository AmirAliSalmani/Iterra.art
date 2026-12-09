import { describe, expect, it } from 'vitest';
import { subDecimal, type ViewState } from '@iterra/shared';
import { applyGesture, worldAt } from './gestures.ts';

const W = 800,
  H = 600;
const home: ViewState = { cx: '-0.75', cy: '0', zoom: '1', rotationDeg: 0 };
/** Distance in pixels between two plane points at a view's scale. */
const pxApart = (a: [string, string], b: [string, string], v: ViewState) => {
  const perUnit = (Number(v.zoom.split('e')[0]) * Math.min(W, H)) / 4;
  const exp = Number(v.zoom.split('e')[1] ?? 0);
  const dx = Number(subDecimal(a[0], b[0])) * 10 ** exp * perUnit;
  const dy = Number(subDecimal(a[1], b[1])) * 10 ** exp * perUnit;
  return Math.hypot(dx, dy);
};
const sig = (s: string) => s.replace(/[-.]/g, '').replace(/^0+/, '').length;

describe('applyGesture', () => {
  it('wheel zooms by exp(−deltaY·0.0015) and keeps the point under the cursor fixed', () => {
    const v = applyGesture(home, { type: 'wheel', deltaY: -200, x: 600, y: 150 }, W, H);
    expect(Number(v.zoom)).toBeCloseTo(Math.exp(0.3), 12);
    expect(pxApart(worldAt(home, 600, 150, W, H), worldAt(v, 600, 150, W, H), v)).toBeLessThan(1e-6);
  });
  it('keeps the cursor point fixed when the view is rotated', () => {
    const r = { ...home, rotationDeg: 33 };
    const v = applyGesture(r, { type: 'wheel', deltaY: 300, x: 120, y: 480 }, W, H);
    expect(pxApart(worldAt(r, 120, 480, W, H), worldAt(v, 120, 480, W, H), v)).toBeLessThan(1e-6);
  });
  it('drag moves the plane with the pointer', () => {
    const v = applyGesture(home, { type: 'drag', dx: 60, dy: -30 }, W, H);
    expect(pxApart(worldAt(home, 100, 100, W, H), worldAt(v, 160, 70, W, H), v)).toBeLessThan(1e-6);
  });
  it('pinch scales about its midpoint and pans with it', () => {
    const v = applyGesture(home, { type: 'pinch', scale: 2, x: 300, y: 200, dx: 10, dy: 5 }, W, H);
    expect(Number(v.zoom)).toBeCloseTo(2, 12);
    expect(pxApart(worldAt(home, 300, 200, W, H), worldAt(v, 310, 205, W, H), v)).toBeLessThan(1e-6);
  });
  it('keys pan 10 %, zoom 1.25× / 0.8×, reset and rotate ±15°', () => {
    const right = applyGesture(home, { type: 'key', key: 'ArrowRight' }, W, H);
    expect(pxApart(worldAt(home, 480, 300, W, H), worldAt(right, 400, 300, W, H), right)).toBeLessThan(1e-6);
    const up = applyGesture(home, { type: 'key', key: 'ArrowUp' }, W, H);
    expect(pxApart(worldAt(home, 400, 240, W, H), worldAt(up, 400, 300, W, H), up)).toBeLessThan(1e-6);
    expect(Number(applyGesture(home, { type: 'key', key: '+' }, W, H).zoom)).toBeCloseTo(1.25, 12);
    expect(Number(applyGesture(home, { type: 'key', key: '=' }, W, H).zoom)).toBeCloseTo(1.25, 12);
    expect(Number(applyGesture(home, { type: 'key', key: '-' }, W, H).zoom)).toBeCloseTo(0.8, 12);
    const far = { cx: '0.3', cy: '0.1', zoom: '1e9', rotationDeg: 40 };
    expect(applyGesture(far, { type: 'key', key: '0' }, W, H, home)).toEqual(home);
    expect(applyGesture(home, { type: 'key', key: 'r' }, W, H).rotationDeg).toBe(15);
    expect(applyGesture(home, { type: 'key', key: 'R' }, W, H).rotationDeg).toBe(-15);
    expect(applyGesture({ ...home, rotationDeg: 175 }, { type: 'key', key: 'r' }, W, H).rotationDeg).toBe(-170);
    expect(applyGesture(home, { type: 'key', key: 'x' }, W, H)).toBe(home);
  });
  it('never zooms out past ×0.001', () => {
    let v = home;
    for (let i = 0; i < 50; i++) v = applyGesture(v, { type: 'key', key: '-' }, W, H);
    expect(v.zoom).toBe('0.001');
  });
  it('deep zoom keeps 60 significant digits after 200 zoom steps and the cursor point exact', () => {
    let v: ViewState = {
      cx: '-0.743643887037158704752191506114774418905271063695102917000',
      cy: '0.131825904205311970493132056385139863370',
      zoom: '1',
      rotationDeg: 0,
    };
    let before = worldAt(v, 523, 211, W, H);
    for (let i = 0; i < 200; i++) {
      const next = applyGesture(v, { type: 'wheel', deltaY: -1000, x: 523, y: 211 }, W, H);
      const after = worldAt(next, 523, 211, W, H);
      expect(pxApart(before, after, next)).toBeLessThan(1e-6);
      v = next;
      before = after;
    }
    expect(v.zoom).toMatch(/e1[23]\d$/);
    expect(sig(v.cx)).toBeGreaterThanOrEqual(60);
    expect(sig(v.cy)).toBeGreaterThanOrEqual(60);
  });
});
