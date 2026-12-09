import type { EscapeSpec } from '@iterra/shared';
import type { Viewport } from '../core/viewport.ts';

export type Backend = 'webgpu' | 'webgl2' | 'cpu';
export type Precision = 'f32' | 'df64' | 'perturbation';
export interface RenderOptions {
  quality: 'preview' | 'full';
  precision: Precision;
  signal?: AbortSignal;
  /**
   * Samples per viewport pixel along each axis: 0.25 and 0.5 render fewer pixels and
   * upscale (each sample fills a block), 1 is native, 2 is 2×2 supersampling averaged
   * down. Defaults to 0.5 for 'preview' and 1 for 'full'.
   */
  resolution?: Resolution;
  /** Only these viewport rows [start, end) are drawn; the rest of the canvas keeps its pixels. */
  rows?: [number, number];
}
export type Resolution = 0.25 | 0.5 | 1 | 2;

/** The resolution an options object asks for. */
export const resolutionOf = (o: Pick<RenderOptions, 'quality' | 'resolution'>): Resolution =>
  o.resolution ?? (o.quality === 'preview' ? 0.5 : 1);

/**
 * The internal frame for a resolution: its size and viewport (same centre, scale / r),
 * and the internal rows that cover viewport rows [a, b).
 */
export function internalFrame(vp: Viewport, r: Resolution, rows: [number, number] = [0, vp.heightPx]) {
  const iw = Math.max(1, Math.ceil(vp.widthPx * r));
  const ih = Math.max(1, Math.ceil(vp.heightPx * r));
  const ivp: Viewport = { ...vp, widthPx: iw, heightPx: ih, scale: vp.scale / r };
  const ia = Math.max(0, Math.floor(rows[0] * r));
  const ib = Math.min(ih, Math.max(ia + 1, Math.ceil(rows[1] * r)));
  return { iw, ih, ivp, ia, ib };
}
export interface RenderStats {
  backend: Backend;
  precision: Precision;
  ms: number;
  pixels: number;
}
export interface EscapeRenderer {
  readonly backend: Backend;
  render(spec: EscapeSpec, vp: Viewport, opts: RenderOptions): Promise<RenderStats>;
  resize(widthPx: number, heightPx: number): void;
  /** RGBA of the last frame, row 0 = top. */
  readPixels(): Promise<Uint8ClampedArray>;
  dispose(): void;
}
