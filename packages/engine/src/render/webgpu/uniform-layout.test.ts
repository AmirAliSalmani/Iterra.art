import { describe, expect, it } from 'vitest';
import { defaultSpec } from '@iterra/shared';
import { escapeUniforms } from '../uniforms.ts';
import { packEscapeUniforms, UNIFORM_BYTES } from './uniform-layout.ts';

describe('packEscapeUniforms', () => {
  const spec = {
    ...defaultSpec('escape'),
    mode: 'julia' as const,
    juliaC: { re: -0.8, im: 0.156 },
    variant: 'tricorn' as const,
    power: 5 as const,
    maxIter: 1234,
    bailout: 8,
    color: {
      ...defaultSpec('escape').color,
      trap: 'circle' as const,
      shading: 'banded' as const,
      distanceEstimate: true,
      density: 2.5,
      offset: 0.75,
      interior: '#ff0000',
    },
  };
  const u = escapeUniforms(spec, { cx: -0.5, cy: 0.25, scale: 0.01, rotation: 0.5, widthPx: 320, heightPx: 200 });
  const buf = packEscapeUniforms(u);
  const f = new Float32Array(buf);
  const i = new Uint32Array(buf);

  it('is 96 bytes, a multiple of 16', () => {
    expect(UNIFORM_BYTES).toBe(96);
    expect(buf.byteLength).toBe(96);
  });

  it('puts every field at the offset documented in shaders.ts', () => {
    expect([f[0], f[1]]).toEqual([-0.5, 0.25]); // center @0
    expect([f[2], f[3]]).toEqual([320, 200]); // res @8
    expect([f[4], f[5]]).toEqual([Math.fround(-0.8), Math.fround(0.156)]); // juliaC @16
    expect(f[6]).toBe(Math.fround(0.01)); // scale @24
    expect(f[7]).toBe(0.5); // rot @28
    expect(f[8]).toBe(64); // bailout2 @32
    expect([f[9], f[10]]).toEqual([2.5, 0.75]); // density @36, offset @40
    expect([i[11], i[12], i[13], i[14], i[15], i[16], i[17]]).toEqual([1234, 1, 2, 5, 1, 3, 1]); // maxIter..de @44–68
    expect([f[20], f[21], f[22]]).toEqual([1, 0, 0]); // interior @80
  });
});
