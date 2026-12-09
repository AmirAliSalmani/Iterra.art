// A requestAnimationFrame loop for background animation that draws at most
// `fps` frames a second (whatever the display rate) and draws nothing while
// any pause reason is set, such as a hidden tab or a canvas scrolled off-screen.

export interface FrameLoopOptions {
  fps: number;
  draw: (dtSeconds: number) => void;
  raf?: (cb: (now: number) => void) => number;
  caf?: (id: number) => void;
  now?: () => number;
}
export interface FrameLoop {
  start(): void;
  stop(): void;
  setPaused(reason: string, paused: boolean): void;
}

export function createFrameLoop(o: FrameLoopOptions): FrameLoop {
  const raf = o.raf ?? ((cb) => requestAnimationFrame(cb));
  const caf = o.caf ?? ((id) => cancelAnimationFrame(id));
  const now = o.now ?? (() => performance.now());
  const interval = 1000 / o.fps;
  // a little slack so a 60 Hz display reliably hits every second frame at 30 fps
  const slack = 1.5;
  const paused = new Set<string>();
  let id = 0;
  let running = false;
  let next = 0;
  let last = 0;

  const tick = (t: number) => {
    id = 0;
    if (!running || paused.size) return;
    if (t >= next - slack) {
      const dt = last ? (t - last) / 1000 : 0;
      if (!last) next = t;
      last = t;
      // stay on the grid so the average rate is exact, but after a long stall
      // start afresh rather than bursting to catch up
      next += interval;
      if (next < t - interval) next = t + interval;
      o.draw(dt);
    }
    id = raf(tick);
  };
  const schedule = () => {
    if (running && !paused.size && !id) {
      last = 0;
      next = now();
      id = raf(tick);
    }
  };

  return {
    start() {
      running = true;
      schedule();
    },
    stop() {
      running = false;
      if (id) caf(id);
      id = 0;
    },
    setPaused(reason, p) {
      if (p) {
        paused.add(reason);
        if (id) caf(id);
        id = 0;
      } else {
        paused.delete(reason);
        schedule();
      }
    },
  };
}
