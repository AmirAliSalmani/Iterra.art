import { describe, expect, it } from 'vitest';
import type { ColorSpec } from '@iterra/shared';
import {
  colorT,
  hexToRgb,
  isMonotonicUnderCvd,
  oklabToSrgb,
  paletteLUT,
  rgbToHex,
  samplePalette,
  simulateCvd,
  srgbToOklab,
} from './palette.ts';
import { DEFAULT_PALETTE_ID, PALETTES } from './palettes.ts';

const BW = [
  { pos: 0, color: '#000000' },
  { pos: 1, color: '#ffffff' },
];

describe('colour conversions', () => {
  it('parses and prints hex', () => {
    expect(hexToRgb('#5b2a86')).toEqual([91, 42, 134]);
    expect(rgbToHex([91, 42, 134])).toBe('#5b2a86');
    expect(() => hexToRgb('red')).toThrow();
  });
  it('round-trips hex through OKLab', () => {
    for (const h of ['#000000', '#ffffff', '#5b2a86', '#d9a93a', '#0b4f58', '#123456']) {
      expect(rgbToHex(oklabToSrgb(srgbToOklab(hexToRgb(h))))).toBe(h);
    }
  });
  it('white has OKLab lightness 1 and black 0', () => {
    expect(srgbToOklab([255, 255, 255])[0]).toBeCloseTo(1, 3);
    expect(srgbToOklab([0, 0, 0])[0]).toBeCloseTo(0, 6);
  });
});

describe('samplePalette', () => {
  it('interpolates in OKLab: black→white midpoint is about (99, 99, 99)', () => {
    const [r, g, b] = samplePalette(BW, 0.5);
    for (const v of [r, g, b]) expect(Math.abs(v - 99)).toBeLessThanOrEqual(1);
  });
  it('wraps t modulo 1 in both directions', () => {
    const s = PALETTES['jewel']!.stops;
    expect(samplePalette(s, 1.25)).toEqual(samplePalette(s, 0.25));
    expect(samplePalette(s, -0.75)).toEqual(samplePalette(s, 0.25));
  });
  it('hits stop colours exactly', () => {
    const s = PALETTES['jewel']!.stops;
    for (const stop of s) expect(rgbToHex(samplePalette(s, stop.pos))).toBe(stop.color);
  });
  it('blends across the seam between the last and first stop so cycling has no jump', () => {
    const s = [
      { pos: 0.2, color: '#000000' },
      { pos: 0.8, color: '#ffffff' },
    ];
    const at0 = samplePalette(s, 0);
    const at1 = samplePalette(s, 0.999999);
    for (let i = 0; i < 3; i++) expect(Math.abs(at0[i]! - at1[i]!)).toBeLessThanOrEqual(1);
    expect(samplePalette(s, 0.5)[0]).toBeGreaterThan(0);
  });
  it('accepts unsorted stops and a single stop', () => {
    expect(samplePalette([BW[1]!, BW[0]!], 0.5)).toEqual(samplePalette(BW, 0.5));
    expect(samplePalette([{ pos: 0.3, color: '#5b2a86' }], 0.9)).toEqual([91, 42, 134]);
  });
});

describe('paletteLUT', () => {
  it('has 4 bytes per entry and opaque alpha', () => {
    const lut = paletteLUT(BW, 256);
    expect(lut.length).toBe(4 * 256);
    expect(lut[3]).toBe(255);
    expect(paletteLUT(BW).length).toBe(4 * 1024);
  });
  it('entry i is the palette at i / size', () => {
    const lut = paletteLUT(BW, 4);
    expect([lut[8], lut[9], lut[10]]).toEqual(samplePalette(BW, 0.5));
  });
});

describe('colorT', () => {
  const color = { density: 50, offset: 0.25 } as ColorSpec;
  it('scales by density / 100, adds offset, wraps to [0, 1)', () => {
    expect(colorT(1, color)).toBeCloseTo(0.75, 12);
    expect(colorT(3, color)).toBeCloseTo(0.75, 12);
    expect(colorT(-1, color)).toBeCloseTo(0.75, 12);
  });
});

describe('colour-blind safety', () => {
  it('simulation leaves greys alone', () => {
    const g = simulateCvd([128, 128, 128], 'deuteranopia');
    for (const v of g) expect(Math.abs(v - 128)).toBeLessThanOrEqual(1);
  });
  it('a red→green ramp is not monotonic for deuteranopes when its lightness dips', () => {
    expect(
      isMonotonicUnderCvd([
        { pos: 0, color: '#ff0000' },
        { pos: 0.5, color: '#404040' },
        { pos: 1, color: '#00ff00' },
      ]),
    ).toBe(false);
  });
  it('every palette marked cbSafe keeps monotonic lightness under deuteranopia and protanopia', () => {
    const safe = Object.entries(PALETTES).filter(([, p]) => p.cbSafe);
    expect(safe.length).toBeGreaterThanOrEqual(2);
    for (const [id, p] of safe) expect(isMonotonicUnderCvd(p.stops), id).toBe(true);
  });
  it('at least two free palettes are colour-blind safe', () => {
    expect(Object.values(PALETTES).filter((p) => p.cbSafe && p.tier === 'free').length).toBeGreaterThanOrEqual(2);
  });
});

describe('palette library', () => {
  it('the default palette is jewel and it is free', () => {
    expect(DEFAULT_PALETTE_ID).toBe('jewel');
    expect(PALETTES['jewel']?.tier).toBe('free');
  });
  it('has the v1 free and pro sets', () => {
    const free = ['jewel', 'violetGold', 'teal', 'mono', 'cividis'];
    const pro = ['ember', 'ocean', 'aurora', 'magma', 'viridis', 'opal', 'forest', 'ink'];
    for (const id of free) expect(PALETTES[id]?.tier, id).toBe('free');
    for (const id of pro) expect(PALETTES[id]?.tier, id).toBe('pro');
  });
  it('every palette has 2–32 valid stops in [0, 1]', () => {
    for (const [id, p] of Object.entries(PALETTES)) {
      expect(p.stops.length, id).toBeGreaterThanOrEqual(2);
      expect(p.stops.length, id).toBeLessThanOrEqual(32);
      for (const s of p.stops) {
        expect(s.pos).toBeGreaterThanOrEqual(0);
        expect(s.pos).toBeLessThanOrEqual(1);
        expect(s.color).toMatch(/^#[0-9a-f]{6}$/);
      }
    }
  });
});
