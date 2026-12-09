/**
 * Sierpinski triangles and carpets as filled polygons. Every shape becomes one or
 * two triangle instances (x1, y1, x2, y2, x3, y3, t), t its palette position by
 * construction order: wrap(i/n · density + offset).
 */
import { rgbToHex } from '../../core/palette.ts';
import { PALETTE_SIZE } from '../cpu/escape-kernel.ts';
import type { Affine } from './transform.ts';

export const FLOATS_PER_INSTANCE = 7;
const wrap = (x: number) => x - Math.floor(x);

export function trianglesToInstances(tris: Float32Array, density: number, offset: number): Float32Array {
  const n = tris.length / 6;
  const out = new Float32Array(n * FLOATS_PER_INSTANCE);
  for (let i = 0; i < n; i++) {
    out.set(tris.subarray(i * 6, i * 6 + 6), i * 7);
    out[i * 7 + 6] = wrap((i / n) * density + offset);
  }
  return out;
}

/** Squares (cx, cy, side, rotation) → two triangle instances each. */
export function squaresToInstances(squares: Float32Array, density: number, offset: number): Float32Array {
  const n = squares.length / 4;
  const out = new Float32Array(n * 2 * FLOATS_PER_INSTANCE);
  for (let i = 0; i < n; i++) {
    const x = squares[i * 4]!;
    const y = squares[i * 4 + 1]!;
    const h = squares[i * 4 + 2]! / 2;
    const r = squares[i * 4 + 3]!;
    const cs = Math.cos(r) * h;
    const sn = Math.sin(r) * h;
    // corners: (±h, ±h) rotated
    const p0x = x - cs + sn,
      p0y = y - sn - cs; // (−h, −h)
    const p1x = x + cs + sn,
      p1y = y + sn - cs; // (+h, −h)
    const p2x = x + cs - sn,
      p2y = y + sn + cs; // (+h, +h)
    const p3x = x - cs - sn,
      p3y = y - sn + cs; // (−h, +h)
    const t = wrap((i / n) * density + offset);
    out.set([p0x, p0y, p1x, p1y, p2x, p2y, t, p0x, p0y, p2x, p2y, p3x, p3y, t], i * 14);
  }
  return out;
}

type Ctx = Pick<
  CanvasRenderingContext2D,
  'beginPath' | 'moveTo' | 'lineTo' | 'closePath' | 'fill' | 'setTransform' | 'fillStyle'
>;

/** Canvas 2D fallback: one path per palette bucket, so at most `buckets` fill calls. */
export function drawPolygons2D(ctx: Ctx, inst: Float32Array, xf: Affine, lut: Uint8Array, buckets = 256): void {
  const n = inst.length / FLOATS_PER_INSTANCE;
  const order = new Uint32Array(n);
  const bucketOf = new Uint16Array(n);
  const counts = new Uint32Array(buckets + 1);
  for (let i = 0; i < n; i++) {
    const b = Math.min(buckets - 1, Math.floor(inst[i * 7 + 6]! * buckets));
    bucketOf[i] = b;
    counts[b + 1]!++;
  }
  for (let b = 0; b < buckets; b++) counts[b + 1]! += counts[b]!;
  const cursor = counts.slice(0, buckets);
  for (let i = 0; i < n; i++) order[cursor[bucketOf[i]!]!++] = i;

  const [a, b, c, d, e, f] = xf;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let k = 0; k < buckets; k++) {
    if (counts[k] === counts[k + 1]) continue;
    const li = Math.floor((k + 0.5) * (PALETTE_SIZE / buckets)) * 4;
    ctx.fillStyle = rgbToHex([lut[li]!, lut[li + 1]!, lut[li + 2]!]);
    ctx.beginPath();
    for (let j = counts[k]!; j < counts[k + 1]!; j++) {
      const o = order[j]! * 7;
      ctx.moveTo(a * inst[o]! + c * inst[o + 1]! + e, b * inst[o]! + d * inst[o + 1]! + f);
      ctx.lineTo(a * inst[o + 2]! + c * inst[o + 3]! + e, b * inst[o + 2]! + d * inst[o + 3]! + f);
      ctx.lineTo(a * inst[o + 4]! + c * inst[o + 5]! + e, b * inst[o + 4]! + d * inst[o + 5]! + f);
      ctx.closePath();
    }
    ctx.fill();
  }
}

const VS = `#version 300 es
layout(location = 0) in vec2 a_p0;
layout(location = 1) in vec2 a_p1;
layout(location = 2) in vec2 a_p2;
layout(location = 3) in float a_t;
uniform mat3 u_xf;   // plane → canvas pixels
uniform vec2 u_res;
out float v_t;
void main() {
  vec2 p = gl_VertexID == 0 ? a_p0 : gl_VertexID == 1 ? a_p1 : a_p2;
  vec2 px = (u_xf * vec3(p, 1.0)).xy;
  gl_Position = vec4(px.x / u_res.x * 2.0 - 1.0, 1.0 - px.y / u_res.y * 2.0, 0.0, 1.0);
  v_t = a_t;
}`;
const FS = `#version 300 es
precision highp float;
uniform sampler2D u_palette;
in float v_t;
out vec4 outColor;
void main() {
  int i = clamp(int(floor(v_t * 1024.0)), 0, 1023);
  outColor = vec4(texelFetch(u_palette, ivec2(i, 0), 0).rgb, 1.0);
}`;

export interface PolygonGL {
  /** Draws instances onto the GL canvas (cleared to transparent) and returns it for compositing. */
  draw(inst: Float32Array, xf: Affine, lut: Uint8Array, w: number, h: number): HTMLCanvasElement | OffscreenCanvas;
}

/** WebGL2 instanced triangles on a private canvas; null when WebGL2 is unavailable. */
export function createPolygonGL(): PolygonGL | null {
  const canvas: HTMLCanvasElement | OffscreenCanvas | null =
    typeof OffscreenCanvas !== 'undefined'
      ? new OffscreenCanvas(1, 1)
      : typeof document !== 'undefined'
        ? document.createElement('canvas')
        : null;
  const gl = canvas?.getContext('webgl2', {
    antialias: true,
    premultipliedAlpha: true,
    alpha: true,
  }) as WebGL2RenderingContext | null;
  if (!canvas || !gl) return null;
  const sh = (type: number, src: string) => {
    const s = gl.createShader(type)!;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram()!;
  gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS));
  gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return null;
  const vao = gl.createVertexArray();
  const buf = gl.createBuffer();
  const tex = gl.createTexture();
  const uXf = gl.getUniformLocation(prog, 'u_xf');
  const uRes = gl.getUniformLocation(prog, 'u_res');
  const uPal = gl.getUniformLocation(prog, 'u_palette');
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  const stride = FLOATS_PER_INSTANCE * 4;
  for (const [loc, size, off] of [
    [0, 2, 0],
    [1, 2, 8],
    [2, 2, 16],
    [3, 1, 24],
  ] as const) {
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, off);
    gl.vertexAttribDivisor(loc, 1);
  }
  let lastInst: Float32Array | null = null;
  let lastLut: Uint8Array | null = null;

  return {
    draw(inst, xf, lut, w, h) {
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      gl.viewport(0, 0, w, h);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(prog);
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      if (inst !== lastInst) {
        gl.bufferData(gl.ARRAY_BUFFER, inst, gl.STATIC_DRAW);
        lastInst = inst;
      }
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tex);
      if (lut !== lastLut) {
        gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, PALETTE_SIZE, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, lut);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        lastLut = lut;
      }
      gl.uniform1i(uPal, 0);
      const [a, b, c, d, e, f] = xf;
      gl.uniformMatrix3fv(uXf, false, [a, b, 0, c, d, 0, e, f, 1]);
      gl.uniform2f(uRes, w, h);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 3, inst.length / FLOATS_PER_INSTANCE);
      return canvas;
    },
  };
}
