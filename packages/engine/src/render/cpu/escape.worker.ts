/** Module worker: renders one band of rows with the reference kernel and transfers it back. */
import type { EscapeSpec } from '@iterra/shared';
import type { Viewport } from '../../core/viewport.ts';
import { renderEscapeRGBA } from './escape-kernel.ts';

export interface BandRequest {
  id: number;
  spec: EscapeSpec;
  vp: Viewport;
  rowStart: number;
  rowEnd: number;
}
export interface BandReply {
  id: number;
  rowStart: number;
  rowEnd: number;
  pixels: Uint8ClampedArray<ArrayBuffer>;
}

export function handleRequest(req: BandRequest): BandReply {
  const pixels = new Uint8ClampedArray(req.vp.widthPx * (req.rowEnd - req.rowStart) * 4);
  renderEscapeRGBA(req.spec, req.vp, req.rowStart, req.rowEnd, pixels);
  return { id: req.id, rowStart: req.rowStart, rowEnd: req.rowEnd, pixels };
}

const scope = globalThis as unknown as { WorkerGlobalScope?: unknown; postMessage?: unknown; onmessage?: unknown };
if (typeof scope.WorkerGlobalScope !== 'undefined' && typeof scope.postMessage === 'function') {
  const worker = globalThis as unknown as {
    onmessage: ((e: MessageEvent<BandRequest>) => void) | null;
    postMessage(msg: BandReply, transfer: Transferable[]): void;
  };
  worker.onmessage = (e) => {
    const reply = handleRequest(e.data);
    worker.postMessage(reply, [reply.pixels.buffer]);
  };
}
