import { describe, expect, it } from 'vitest';
import { defaultSpec, type EscapeSpec } from '@iterra/shared';
import { hexToRgb, paletteLUT } from '../../core/palette.ts';
import type { Viewport } from '../../core/viewport.ts';
import { lutIndex, renderEscapeRGBA } from './escape-kernel.ts';

const spec = (patch: Partial<EscapeSpec> = {}, color: Partial<EscapeSpec['color']> = {}): EscapeSpec => {
  const d = defaultSpec('escape');
  return { ...d, ...patch, color: { ...d.color, ...color } };
};
/** A 1×1 viewport whose single pixel centre is exactly (re, im). */
const at = (re: number, im: number, scale = 1e-6): Viewport => ({
  cx: re,
  cy: im,
  scale,
  rotation: 0,
  widthPx: 1,
  heightPx: 1,
});
function pixel(s: EscapeSpec, vp: Viewport): number[] {
  const out = new Uint8ClampedArray(4);
  renderEscapeRGBA(s, vp, 0, 1, out);
  return [...out];
}
function lutColor(s: EscapeSpec, t: number): number[] {
  const lut = paletteLUT(s.color.stops);
  const i = lutIndex(t) * 4;
  return [lut[i]!, lut[i + 1]!, lut[i + 2]!, 255];
}

describe('renderEscapeRGBA', () => {
  it('paints a point inside the set with the interior colour', () => {
    const s = spec({}, { interior: '#123456' });
    expect(pixel(s, at(-0.5, 0))).toEqual([...hexToRgb('#123456'), 255]);
  });

  it('paints an escaping point from the palette', () => {
    const s = spec({}, { interior: '#000000' });
    expect(pixel(s, at(1, 1))).not.toEqual([0, 0, 0, 255]);
  });

  it('banded shading uses the whole iteration count', () => {
    // c = 1: z = 1, 2, 5, 26, 677 → leaves radius 256 on step 5
    const s = spec({}, { shading: 'banded', density: 7, offset: 0.1 });
    expect(pixel(s, at(1, 0))).toEqual(lutColor(s, (5 * 7) / 100 + 0.1));
  });

  it('a point trap colours by the closest approach to the origin', () => {
    // c = 1 orbit: 1, 2, 5, 26, 677 → closest distance 1 → t = √1·density + offset
    const s = spec({}, { trap: 'point', density: 0.3, offset: 0.05 });
    expect(pixel(s, at(1, 0))).toEqual(lutColor(s, 0.3 + 0.05));
  });

  it('distance-estimate shading darkens pixels near the boundary only', () => {
    const plain = spec();
    const de = spec({}, { distanceEstimate: true });
    const near = at(0.2501, 0, 1e-3);
    const far = at(1.5, 1.5, 1e-3);
    expect(pixel(de, far)).toEqual(pixel(plain, far));
    const [r0, g0, b0] = pixel(plain, near);
    const [r1, g1, b1] = pixel(de, near);
    expect(r1! + g1! + b1!).toBeLessThan(r0! + g0! + b0!);
  });

  it('Julia mode iterates from the pixel with c = juliaC', () => {
    const s = spec({ mode: 'julia', juliaC: { re: -1, im: 0 } }, { interior: '#010203' });
    // z0 = 0 under z² − 1 cycles 0 → −1 → 0 forever
    expect(pixel(s, at(0, 0))).toEqual([1, 2, 3, 255]);
    expect(pixel(s, at(1.9, 0))).not.toEqual([1, 2, 3, 255]);
  });

  it('a band rendered in pieces equals the whole frame', () => {
    const vp: Viewport = { cx: -0.75, cy: 0.1, scale: 3 / 48, rotation: 0.3, widthPx: 64, heightPx: 48 };
    const s = spec({ variant: 'burningShip', power: 3 }, { trap: 'cross', distanceEstimate: true });
    const whole = new Uint8ClampedArray(64 * 48 * 4);
    renderEscapeRGBA(s, vp, 0, 48, whole);
    const cuts = [0, 7, 30, 48];
    const parts: number[] = [];
    for (let i = 0; i < 3; i++) {
      const band = new Uint8ClampedArray(64 * (cuts[i + 1]! - cuts[i]!) * 4);
      renderEscapeRGBA(s, vp, cuts[i]!, cuts[i + 1]!, band);
      parts.push(...band);
    }
    expect(parts).toEqual([...whole]);
  });

  it('rejects an output buffer of the wrong size', () => {
    const vp: Viewport = { cx: 0, cy: 0, scale: 0.1, rotation: 0, widthPx: 4, heightPx: 4 };
    expect(() => renderEscapeRGBA(spec(), vp, 0, 2, new Uint8ClampedArray(4 * 4 * 4))).toThrow(RangeError);
  });

  it('maps palette positions onto 1024 entries', () => {
    expect([lutIndex(0), lutIndex(0.5), lutIndex(0.99999), lutIndex(1)]).toEqual([0, 512, 1023, 1023]);
  });
});
