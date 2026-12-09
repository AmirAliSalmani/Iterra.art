/**
 * WebGL2 escape-time renderer (f32 tier). One draw of a full-screen triangle per
 * frame; 'preview' draws at half resolution into a texture and upscales it.
 * Returns null when WebGL2 or the shaders are unavailable, so callers fall back.
 */
import type { EscapeSpec } from '@iterra/shared';
import { paletteLUT } from '../../core/palette.ts';
import type { Viewport } from '../../core/viewport.ts';
import { PALETTE_SIZE } from '../cpu/escape-kernel.ts';
import type { EscapeRenderer, RenderOptions, RenderStats } from '../types.ts';
import { escapeUniforms } from '../uniforms.ts';
import { BLIT_FS, ESCAPE_FS, FULLSCREEN_VS } from './shaders.ts';

export interface WebGL2RendererOptions {
  /** Called once when the browser drops the context; Task 3.4 recreates the renderer. */
  onLost?: () => void;
}

const abortError = () => new DOMException('The render was cancelled', 'AbortError');

function program(gl: WebGL2RenderingContext, fs: string): WebGLProgram | null {
  const vs = gl.createShader(gl.VERTEX_SHADER);
  const f = gl.createShader(gl.FRAGMENT_SHADER);
  const p = gl.createProgram();
  if (!vs || !f || !p) return null;
  gl.shaderSource(vs, FULLSCREEN_VS);
  gl.shaderSource(f, fs);
  gl.compileShader(vs);
  gl.compileShader(f);
  gl.attachShader(p, vs);
  gl.attachShader(p, f);
  gl.linkProgram(p);
  gl.deleteShader(vs);
  gl.deleteShader(f);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    console.warn('[iterra] WebGL2 shader failed:', gl.getProgramInfoLog(p) ?? '', gl.getShaderInfoLog(f) ?? '');
    gl.deleteProgram(p);
    return null;
  }
  return p;
}

/** Resolves once the GPU has finished the commands issued so far (polls a fence without blocking). */
function gpuDone(gl: WebGL2RenderingContext, signal?: AbortSignal): Promise<void> {
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  return new Promise((resolve, reject) => {
    const poll = () => {
      if (signal?.aborted) {
        if (sync) gl.deleteSync(sync);
        reject(abortError());
        return;
      }
      const s = sync ? gl.clientWaitSync(sync, 0, 0) : gl.ALREADY_SIGNALED;
      if (s === gl.WAIT_FAILED || s === gl.ALREADY_SIGNALED || s === gl.CONDITION_SATISFIED || gl.isContextLost()) {
        if (sync) gl.deleteSync(sync);
        resolve();
      } else setTimeout(poll, 1);
    };
    poll();
  });
}

export function createWebGL2Renderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  opts: WebGL2RendererOptions = {},
): EscapeRenderer | null {
  const ctx = canvas.getContext('webgl2', {
    alpha: false,
    antialias: false,
    depth: false,
    stencil: false,
    preserveDrawingBuffer: true,
    powerPreference: 'high-performance',
  }) as WebGL2RenderingContext | null;
  if (!ctx) return null;
  const gl: WebGL2RenderingContext = ctx;
  const escape = program(gl, ESCAPE_FS);
  const blit = program(gl, BLIT_FS);
  if (!escape || !blit) return null;

  const loc = (name: string) => gl.getUniformLocation(escape, name);
  const U = {
    center: loc('u_center'),
    scale: loc('u_scale'),
    rot: loc('u_rot'),
    res: loc('u_res'),
    maxIter: loc('u_maxIter'),
    bailout2: loc('u_bailout2'),
    juliaC: loc('u_juliaC'),
    mode: loc('u_mode'),
    variant: loc('u_variant'),
    power: loc('u_power'),
    density: loc('u_density'),
    offset: loc('u_offset'),
    shading: loc('u_shading'),
    trap: loc('u_trap'),
    de: loc('u_de'),
    interior: loc('u_interior'),
    palette: loc('u_palette'),
  };
  const vao = gl.createVertexArray();
  const paletteTex = gl.createTexture();
  let paletteKey = '';
  let previewTex: WebGLTexture | null = null;
  let previewFbo: WebGLFramebuffer | null = null;
  let previewSize = [0, 0];
  let lost = false;

  const onLost = (e: Event) => {
    e.preventDefault();
    if (lost) return;
    lost = true;
    opts.onLost?.();
  };
  canvas.addEventListener('webglcontextlost', onLost as EventListener);

  function texParams(): void {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  function uploadPalette(stops: EscapeSpec['color']['stops']): void {
    const key = JSON.stringify(stops);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, paletteTex);
    if (key === paletteKey) return;
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.RGBA8,
      PALETTE_SIZE,
      1,
      0,
      gl.RGBA,
      gl.UNSIGNED_BYTE,
      paletteLUT(stops, PALETTE_SIZE),
    );
    texParams();
    paletteKey = key;
  }

  function previewTarget(w: number, h: number): WebGLFramebuffer | null {
    if (previewSize[0] !== w || previewSize[1] !== h || !previewFbo) {
      gl.deleteTexture(previewTex);
      gl.deleteFramebuffer(previewFbo);
      previewTex = gl.createTexture();
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, previewTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      texParams();
      previewFbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, previewFbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, previewTex, 0);
      previewSize = [w, h];
    }
    return previewFbo;
  }

  function drawEscape(spec: EscapeSpec, vp: Viewport): void {
    const u = escapeUniforms(spec, vp);
    gl.useProgram(escape);
    uploadPalette(spec.color.stops);
    gl.uniform1i(U.palette, 0);
    gl.uniform2f(U.center, u.center[0], u.center[1]);
    gl.uniform1f(U.scale, u.scale);
    gl.uniform1f(U.rot, u.rot);
    gl.uniform2f(U.res, u.res[0], u.res[1]);
    gl.uniform1i(U.maxIter, u.maxIter);
    gl.uniform1f(U.bailout2, u.bailout2);
    gl.uniform2f(U.juliaC, u.juliaC[0], u.juliaC[1]);
    gl.uniform1i(U.mode, u.mode);
    gl.uniform1i(U.variant, u.variant);
    gl.uniform1i(U.power, u.power);
    gl.uniform1f(U.density, u.density);
    gl.uniform1f(U.offset, u.offset);
    gl.uniform1i(U.shading, u.shading);
    gl.uniform1i(U.trap, u.trap);
    gl.uniform1i(U.de, u.de);
    gl.uniform3f(U.interior, u.interior[0], u.interior[1], u.interior[2]);
    gl.viewport(0, 0, vp.widthPx, vp.heightPx);
    gl.bindVertexArray(vao);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  return {
    backend: 'webgl2',

    async render(spec: EscapeSpec, vp: Viewport, o: RenderOptions): Promise<RenderStats> {
      if (o.signal?.aborted) throw abortError();
      if (lost || gl.isContextLost()) throw new Error('WebGL2 context lost');
      const t0 = performance.now();
      if (canvas.width !== vp.widthPx || canvas.height !== vp.heightPx) {
        canvas.width = vp.widthPx;
        canvas.height = vp.heightPx;
      }
      let pixels = vp.widthPx * vp.heightPx;
      if (o.quality === 'preview') {
        const hvp: Viewport = {
          ...vp,
          widthPx: Math.ceil(vp.widthPx / 2),
          heightPx: Math.ceil(vp.heightPx / 2),
          scale: vp.scale * 2,
        };
        pixels = hvp.widthPx * hvp.heightPx;
        gl.bindFramebuffer(gl.FRAMEBUFFER, previewTarget(hvp.widthPx, hvp.heightPx));
        drawEscape(spec, hvp);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.useProgram(blit);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, previewTex);
        gl.uniform1i(gl.getUniformLocation(blit, 'u_src'), 1);
        gl.uniform2f(gl.getUniformLocation(blit, 'u_res'), vp.widthPx, vp.heightPx);
        gl.viewport(0, 0, vp.widthPx, vp.heightPx);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        drawEscape(spec, vp);
      }
      await gpuDone(gl, o.signal);
      return { backend: 'webgl2', precision: 'f32', ms: performance.now() - t0, pixels };
    },

    resize(widthPx: number, heightPx: number): void {
      canvas.width = widthPx;
      canvas.height = heightPx;
    },

    async readPixels(): Promise<Uint8ClampedArray<ArrayBuffer>> {
      const w = gl.drawingBufferWidth;
      const h = gl.drawingBufferHeight;
      const raw = new Uint8Array(w * h * 4);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, raw);
      // GL rows start at the bottom; flip so row 0 is the top.
      const out = new Uint8ClampedArray(w * h * 4);
      const row = w * 4;
      for (let y = 0; y < h; y++) out.set(raw.subarray((h - 1 - y) * row, (h - y) * row), y * row);
      return out;
    },

    dispose(): void {
      canvas.removeEventListener('webglcontextlost', onLost as EventListener);
      gl.deleteProgram(escape);
      gl.deleteProgram(blit);
      gl.deleteTexture(paletteTex);
      gl.deleteTexture(previewTex);
      gl.deleteFramebuffer(previewFbo);
      gl.deleteVertexArray(vao);
    },
  };
}
