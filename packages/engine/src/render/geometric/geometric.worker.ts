/** Module worker: builds the fern histogram off the main thread, posting progress as it goes. */
import { fernHistogram, type FernJob } from './fern.ts';

export type FernRequest = FernJob & { id: number };
export type FernMessage = { id: number; progress: number } | { id: number; hist: Uint32Array<ArrayBuffer> };

const scope = globalThis as unknown as { WorkerGlobalScope?: unknown; postMessage?: unknown };
if (typeof scope.WorkerGlobalScope !== 'undefined' && typeof scope.postMessage === 'function') {
  const worker = globalThis as unknown as {
    onmessage: ((e: MessageEvent<FernRequest>) => void) | null;
    postMessage(msg: FernMessage, transfer?: Transferable[]): void;
  };
  worker.onmessage = (e) => {
    const gen = fernHistogram(e.data);
    for (;;) {
      const step = gen.next();
      if (step.done) {
        const hist = step.value as Uint32Array<ArrayBuffer>;
        worker.postMessage({ id: e.data.id, hist }, [hist.buffer]);
        return;
      }
      worker.postMessage({ id: e.data.id, progress: step.value });
    }
  };
}
