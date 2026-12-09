import { describe, expect, it } from 'vitest';
import { FractalSpecSchema, defaultSpec, parseSpec, type EscapeSpec, type GeometricSpec } from './spec';
import { PRESETS } from './presets';

const esc = () => defaultSpec('escape') as EscapeSpec;
const geo = () => defaultSpec('geometric') as GeometricSpec;
const ok = (input: unknown) => {
  const r = parseSpec(input);
  if (!r.ok) throw new Error(r.error);
  return r;
};

describe('defaultSpec', () => {
  it('is the Mandelbrot set at the plan defaults and parses unrepaired', () => {
    const d = esc();
    expect(d).toMatchObject({
      v: 1,
      family: 'escape',
      variant: 'mandelbrot',
      mode: 'mandelbrot',
      power: 2,
      maxIter: 500,
      bailout: 256,
    });
    expect(d.view).toEqual({ cx: '-0.75', cy: '0', zoom: '1', rotationDeg: 0 });
    expect(d.color).toMatchObject({ paletteId: 'jewel', shading: 'smooth' });
    expect(ok(d)).toEqual({ ok: true, spec: d, repaired: false });
    expect(FractalSpecSchema.safeParse(d).success).toBe(true);
  });
  it('has a geometric default from the parameter table', () => {
    expect(geo()).toMatchObject({ family: 'geometric', kind: 'sierpinskiTriangle', depth: 7, angleDeg: 0, scale: 0.5 });
    expect(ok(geo()).repaired).toBe(false);
  });
  it('returns a fresh object each time', () => {
    const a = esc();
    a.view.cx = '1';
    expect(esc().view.cx).toBe('-0.75');
  });
});

describe('repair', () => {
  it('clamps maxIter to 1 000 000', () => {
    const r = ok({ ...esc(), maxIter: 9e9 });
    expect(r.repaired).toBe(true);
    expect((r.spec as EscapeSpec).maxIter).toBe(1_000_000);
  });
  it('clamps power 9 to 8 and rounds fractional powers', () => {
    expect(ok({ ...esc(), power: 9 })).toMatchObject({ repaired: true, spec: { power: 8 } });
    expect(ok({ ...esc(), power: 2.6 })).toMatchObject({ repaired: true, spec: { power: 3 } });
  });
  it('clamps bailout, density and wraps offset', () => {
    const d = esc();
    const r = ok({ ...d, bailout: 1, color: { ...d.color, density: 0, offset: 1.25 } });
    expect(r.spec).toMatchObject({ bailout: 2, color: { density: 1, offset: 0.25 } });
    expect(r.repaired).toBe(true);
  });
  it('clamps geometric depth, angle and scale to the table', () => {
    const r = ok({ ...geo(), kind: 'dragon', depth: 40, angleDeg: 500, scale: 3 });
    expect(r.spec).toMatchObject({ depth: 18, angleDeg: 135, scale: 1 });
    expect(ok({ ...geo(), kind: 'sierpinskiCarpet', depth: -2, scale: 0.9 }).spec).toMatchObject({
      depth: 0,
      scale: 0.45,
    });
  });
  it('keeps at most 32 colour stops', () => {
    const d = esc();
    const stops = Array.from({ length: 40 }, (_, i) => ({ pos: i / 39, color: '#112233' }));
    const r = ok({ ...d, color: { ...d.color, stops } });
    expect((r.spec as EscapeSpec).color.stops).toHaveLength(32);
    expect(r.repaired).toBe(true);
  });
  it('raises a tiny zoom to 0.001', () => {
    const d = esc();
    expect(ok({ ...d, view: { ...d.view, zoom: '0.00001' } })).toMatchObject({
      repaired: true,
      spec: { view: { zoom: '0.001' } },
    });
  });
  it('migrates a spec with no version', () => {
    const { v: _v, ...old } = esc();
    const r = ok(old);
    expect(r.spec.v).toBe(1);
    expect(r.repaired).toBe(true);
  });
});

describe('rejection', () => {
  it('rejects an unknown family', () => {
    expect(parseSpec({ ...esc(), family: 'plasma' })).toMatchObject({ ok: false });
  });
  it('rejects non-decimal centres', () => {
    const d = esc();
    expect(parseSpec({ ...d, view: { ...d.view, cx: 'NaN' } })).toMatchObject({ ok: false });
    expect(parseSpec({ ...d, view: { ...d.view, cy: '1e5x' } })).toMatchObject({ ok: false });
    expect(parseSpec({ ...d, view: { ...d.view, cx: '1'.repeat(401) } })).toMatchObject({ ok: false });
  });
  it('rejects bad colours, a single stop, and things that are not objects', () => {
    const d = esc();
    expect(parseSpec({ ...d, color: { ...d.color, interior: 'red' } })).toMatchObject({ ok: false });
    expect(parseSpec({ ...d, color: { ...d.color, stops: [{ pos: 0, color: '#000000' }] } })).toMatchObject({
      ok: false,
    });
    expect(parseSpec(null)).toMatchObject({ ok: false });
    expect(parseSpec('mandelbrot')).toMatchObject({ ok: false });
    expect(parseSpec({ ...d, maxIter: Number.NaN })).toMatchObject({ ok: false });
  });
  it('rejects a newer version it cannot read', () => {
    expect(parseSpec({ ...esc(), v: 2 })).toMatchObject({ ok: false, error: expect.stringMatching(/version/) });
  });
});

describe('deep zoom strings', () => {
  it("accepts zoom '1e500' unchanged", () => {
    const d = esc();
    expect(ok({ ...d, view: { ...d.view, zoom: '1e500' } })).toMatchObject({
      repaired: false,
      spec: { view: { zoom: '1e500' } },
    });
  });
  it('accepts 400-character centres', () => {
    const d = esc();
    const cx = '-0.' + '7'.repeat(397);
    expect(ok({ ...d, view: { ...d.view, cx } }).spec.view.cx).toBe(cx);
  });
});

describe('PRESETS', () => {
  it('all parse unrepaired and have unique ids', () => {
    for (const p of PRESETS) expect(parseSpec(p.spec), p.id).toEqual({ ok: true, spec: p.spec, repaired: false });
    expect(new Set(PRESETS.map((p) => p.id)).size).toBe(PRESETS.length);
  });
  it('have at least three free presets per v1 fractal and twenty Pro presets', () => {
    const key = (s: (typeof PRESETS)[number]['spec']) =>
      s.family === 'geometric' ? s.kind : s.mode === 'julia' ? 'julia' : s.variant;
    const free = new Map<string, number>();
    for (const p of PRESETS) if (p.tier === 'free') free.set(key(p.spec), (free.get(key(p.spec)) ?? 0) + 1);
    for (const k of [
      'mandelbrot',
      'julia',
      'burningShip',
      'tricorn',
      'sierpinskiTriangle',
      'sierpinskiCarpet',
      'koch',
      'dragon',
      'barnsleyFern',
    ])
      expect(free.get(k) ?? 0, k).toBeGreaterThanOrEqual(3);
    expect(PRESETS.filter((p) => p.tier === 'pro').length).toBeGreaterThanOrEqual(20);
  });
});
