import { describe, expect, it } from 'vitest';
import { defaultSpec, type EscapeSpec } from '@iterra/shared';
import type { Viewport } from '../core/viewport.ts';
import { escapeUniforms } from './uniforms.ts';

const vp: Viewport = { cx: -0.75, cy: 0.1, scale: 0.01, rotation: 0.5, widthPx: 320, heightPx: 200 };
const spec = (patch: Partial<EscapeSpec> = {}, color: Partial<EscapeSpec['color']> = {}): EscapeSpec => {
  const d = defaultSpec('escape');
  return { ...d, ...patch, color: { ...d.color, ...color } };
};

describe('escapeUniforms', () => {
  it('maps the view and iteration settings', () => {
    const u = escapeUniforms(spec({ maxIter: 900, bailout: 16 }), vp);
    expect(u).toMatchObject({
      center: [-0.75, 0.1],
      scale: 0.01,
      rot: 0.5,
      res: [320, 200],
      maxIter: 900,
      bailout2: 256,
    });
  });

  it.each([
    ['mandelbrot', 0],
    ['burningShip', 1],
    ['tricorn', 2],
  ] as const)('variant %s → %i', (variant, code) => {
    expect(escapeUniforms(spec({ variant }), vp).variant).toBe(code);
  });

  it.each([
    ['none', 0],
    ['point', 1],
    ['cross', 2],
    ['circle', 3],
  ] as const)('trap %s → %i', (trap, code) => {
    expect(escapeUniforms(spec({}, { trap }), vp).trap).toBe(code);
  });

  it('maps mode, Julia seed, power and colour switches', () => {
    const u = escapeUniforms(
      spec(
        { mode: 'julia', juliaC: { re: -0.8, im: 0.156 }, power: 5 },
        { shading: 'banded', distanceEstimate: true, density: 3, offset: 0.25, interior: '#ff8000' },
      ),
      vp,
    );
    expect(u).toMatchObject({ mode: 1, juliaC: [-0.8, 0.156], power: 5, shading: 1, de: 1, density: 3, offset: 0.25 });
    expect(u.interior).toEqual([1, 128 / 255, 0]);
  });

  it('defaults to Mandelbrot mode, smooth shading and no distance estimate', () => {
    expect(escapeUniforms(spec(), vp)).toMatchObject({ mode: 0, shading: 0, de: 0, trap: 0, power: 2 });
  });
});
