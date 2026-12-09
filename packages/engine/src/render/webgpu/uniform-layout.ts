/** Packs EscapeUniforms into the 96-byte WGSL uniform struct documented at the top of shaders.ts. */
import type { EscapeUniforms } from '../uniforms.ts';

export const UNIFORM_BYTES = 96;

export function packEscapeUniforms(u: EscapeUniforms, out: ArrayBuffer = new ArrayBuffer(UNIFORM_BYTES)): ArrayBuffer {
  const f = new Float32Array(out);
  const i = new Uint32Array(out);
  f[0] = u.center[0];
  f[1] = u.center[1];
  f[2] = u.res[0];
  f[3] = u.res[1];
  f[4] = u.juliaC[0];
  f[5] = u.juliaC[1];
  f[6] = u.scale;
  f[7] = u.rot;
  f[8] = u.bailout2;
  f[9] = u.density;
  f[10] = u.offset;
  i[11] = u.maxIter;
  i[12] = u.mode;
  i[13] = u.variant;
  i[14] = u.power;
  i[15] = u.shading;
  i[16] = u.trap;
  i[17] = u.de;
  i[18] = 0;
  i[19] = 0;
  f[20] = u.interior[0];
  f[21] = u.interior[1];
  f[22] = u.interior[2];
  f[23] = 0;
  return out;
}
