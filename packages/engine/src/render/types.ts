import type { EscapeSpec } from '@iterra/shared';
import type { Viewport } from '../core/viewport.ts';

export type Backend = 'webgpu' | 'webgl2' | 'cpu';
export type Precision = 'f32' | 'df64' | 'perturbation';
export interface RenderOptions {
  quality: 'preview' | 'full';
  precision: Precision;
  signal?: AbortSignal;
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
