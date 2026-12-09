/// <reference types="@webgpu/types" />
/**
 * WebGPU escape-time renderer (f32 tier). Each frame renders into an rgba8unorm
 * "present" texture (directly at resolution 1, otherwise via an internal frame
 * that is resampled), which is copied to the canvas and kept for readPixels.
 * `rows` limits every pass with a scissor so tiles leave other rows alone.
 * Resolves null when there is no adapter, device or valid pipeline.
 */
import type { EscapeSpec } from '@iterra/shared';
import { paletteLUT } from '../../core/palette.ts';
import type { Viewport } from '../../core/viewport.ts';
import { PALETTE_SIZE } from '../cpu/escape-kernel.ts';
import { internalFrame, resolutionOf, type EscapeRenderer, type RenderOptions, type RenderStats } from '../types.ts';
import { escapeUniforms } from '../uniforms.ts';
import { BLIT_WGSL, ESCAPE_WGSL } from './shaders.ts';
import { packEscapeUniforms, UNIFORM_BYTES } from './uniform-layout.ts';

export interface WebGPURendererOptions {
  /** Called once if the device is lost for any reason other than dispose(); Task 3.4 recreates the renderer. */
  onLost?: (reason: string) => void;
}

const FORMAT: GPUTextureFormat = 'rgba8unorm';
const abortError = () => new DOMException('The render was cancelled', 'AbortError');

export async function createWebGPURenderer(
  canvas: HTMLCanvasElement | OffscreenCanvas,
  opts: WebGPURendererOptions = {},
): Promise<EscapeRenderer | null> {
  const gpu = (globalThis.navigator as Navigator | undefined)?.gpu;
  if (!gpu) return null;
  let device: GPUDevice;
  try {
    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) return null;
    device = await adapter.requestDevice();
  } catch {
    return null;
  }
  const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
  if (!context) {
    device.destroy();
    return null;
  }
  context.configure({
    device,
    format: FORMAT,
    alphaMode: 'opaque',
    usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_DST,
  });

  device.pushErrorScope('validation');
  const escapeModule = device.createShaderModule({ code: ESCAPE_WGSL, label: 'iterra escape' });
  const blitModule = device.createShaderModule({ code: BLIT_WGSL, label: 'iterra blit' });
  const pipeline = (module: GPUShaderModule) =>
    device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint: 'fs', targets: [{ format: FORMAT }] },
      primitive: { topology: 'triangle-list' },
    });
  const escapePipe = pipeline(escapeModule);
  const blitPipe = pipeline(blitModule);
  const compileError = await device.popErrorScope();
  if (compileError) {
    console.warn('[iterra] WebGPU pipeline failed:', compileError.message);
    device.destroy();
    return null;
  }

  let disposed = false;
  let lost = false;
  void device.lost.then((info) => {
    lost = true;
    if (!disposed) opts.onLost?.(info.message || info.reason || 'unknown');
  });

  const uniformBuf = device.createBuffer({
    size: UNIFORM_BYTES,
    usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
  });
  const uniformData = new ArrayBuffer(UNIFORM_BYTES);
  const paletteTex = device.createTexture({
    size: [PALETTE_SIZE, 1],
    format: FORMAT,
    usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST,
  });
  let paletteKey = '';
  let present: GPUTexture | null = null;
  let frame: GPUTexture | null = null;
  const ratioBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  let escapeGroup: GPUBindGroup | null = null;

  const target = (old: GPUTexture | null, w: number, h: number, extra: number): GPUTexture => {
    if (old && old.width === w && old.height === h) return old;
    old?.destroy();
    return device.createTexture({ size: [w, h], format: FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | extra });
  };

  /** Draws rows [a, b) of `view`; other rows keep their contents. */
  function pass(
    encoder: GPUCommandEncoder,
    view: GPUTexture,
    pipe: GPURenderPipeline,
    group: GPUBindGroup,
    a: number,
    b: number,
  ): void {
    const p = encoder.beginRenderPass({
      colorAttachments: [{ view: view.createView(), loadOp: 'load', storeOp: 'store' }],
    });
    p.setScissorRect(0, a, view.width, b - a);
    p.setPipeline(pipe);
    p.setBindGroup(0, group);
    p.draw(3);
    p.end();
  }

  return {
    backend: 'webgpu',

    async render(spec: EscapeSpec, vp: Viewport, o: RenderOptions): Promise<RenderStats> {
      if (o.signal?.aborted) throw abortError();
      if (lost || disposed) throw new Error('WebGPU device lost');
      const t0 = performance.now();
      if (canvas.width !== vp.widthPx || canvas.height !== vp.heightPx) {
        canvas.width = vp.widthPx;
        canvas.height = vp.heightPx;
      }
      const key = JSON.stringify(spec.color.stops);
      if (key !== paletteKey) {
        device.queue.writeTexture(
          { texture: paletteTex },
          paletteLUT(spec.color.stops, PALETTE_SIZE),
          { bytesPerRow: PALETTE_SIZE * 4 },
          [PALETTE_SIZE, 1],
        );
        paletteKey = key;
      }
      const res = resolutionOf(o);
      const w = vp.widthPx;
      const h = vp.heightPx;
      const a = Math.max(0, Math.min(h, o.rows?.[0] ?? 0));
      const b = Math.max(a, Math.min(h, o.rows?.[1] ?? h));
      const { iw, ih, ivp, ia, ib } = internalFrame(vp, res, [a, b]);
      device.queue.writeBuffer(uniformBuf, 0, packEscapeUniforms(escapeUniforms(spec, ivp), uniformData));

      present = target(present, w, h, GPUTextureUsage.COPY_SRC | GPUTextureUsage.TEXTURE_BINDING);
      escapeGroup ??= device.createBindGroup({
        layout: escapePipe.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: { buffer: uniformBuf } },
          { binding: 1, resource: paletteTex.createView() },
        ],
      });
      const encoder = device.createCommandEncoder();
      if (res === 1) {
        pass(encoder, present, escapePipe, escapeGroup, a, b);
      } else {
        frame = target(frame, iw, ih, GPUTextureUsage.TEXTURE_BINDING);
        pass(encoder, frame, escapePipe, escapeGroup, ia, ib);
        device.queue.writeBuffer(ratioBuf, 0, new Float32Array([res, 0, 0, 0]));
        const blitGroup = device.createBindGroup({
          layout: blitPipe.getBindGroupLayout(0),
          entries: [
            { binding: 0, resource: frame.createView() },
            { binding: 1, resource: { buffer: ratioBuf } },
          ],
        });
        pass(encoder, present, blitPipe, blitGroup, a, b);
      }
      encoder.copyTextureToTexture({ texture: present }, { texture: context.getCurrentTexture() }, [w, h]);
      device.queue.submit([encoder.finish()]);

      let onAbort: (() => void) | undefined;
      const aborted = new Promise<never>((_, reject) => {
        onAbort = () => reject(abortError());
        o.signal?.addEventListener('abort', onAbort, { once: true });
      });
      try {
        await Promise.race([device.queue.onSubmittedWorkDone(), aborted]);
      } finally {
        if (onAbort) o.signal?.removeEventListener('abort', onAbort);
      }
      if (lost) throw new Error('WebGPU device lost');
      return { backend: 'webgpu', precision: 'f32', ms: performance.now() - t0, pixels: iw * (ib - ia) };
    },

    resize(widthPx: number, heightPx: number): void {
      canvas.width = widthPx;
      canvas.height = heightPx;
    },

    async readPixels(): Promise<Uint8ClampedArray<ArrayBuffer>> {
      if (!present || lost) return new Uint8ClampedArray(0);
      const w = present.width;
      const h = present.height;
      const stride = Math.ceil((w * 4) / 256) * 256;
      const buf = device.createBuffer({ size: stride * h, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
      const encoder = device.createCommandEncoder();
      encoder.copyTextureToBuffer({ texture: present }, { buffer: buf, bytesPerRow: stride }, [w, h]);
      device.queue.submit([encoder.finish()]);
      await buf.mapAsync(GPUMapMode.READ);
      const src = new Uint8Array(buf.getMappedRange());
      const out = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++) out.set(src.subarray(y * stride, y * stride + w * 4), y * w * 4);
      buf.unmap();
      buf.destroy();
      return out;
    },

    dispose(): void {
      if (disposed) return;
      disposed = true;
      present?.destroy();
      frame?.destroy();
      ratioBuf.destroy();
      paletteTex.destroy();
      uniformBuf.destroy();
      context.unconfigure();
      device.destroy();
    },
  };
}
