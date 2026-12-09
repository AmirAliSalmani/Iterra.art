import { describe, expect, it } from 'vitest';
import { createFrameLoop } from './frame-loop.ts';

/** A fake 60 Hz display: rAF callbacks fire every 16.67 ms of fake time. */
function display() {
  let t = 0;
  let queue: ((now: number) => void)[] = [];
  return {
    now: () => t,
    raf: (cb: (now: number) => void) => (queue.push(cb), queue.length),
    caf: () => (queue = []),
    run(ms: number) {
      const end = t + ms;
      while (t < end) {
        t += 1000 / 60;
        const q = queue;
        queue = [];
        q.forEach((cb) => cb(t));
      }
    },
  };
}

describe('createFrameLoop', () => {
  it('caps drawn frames at the requested rate on a 60 Hz display', () => {
    const d = display();
    let drawn = 0;
    const loop = createFrameLoop({ fps: 30, draw: () => drawn++, raf: d.raf, caf: d.caf, now: d.now });
    loop.start();
    d.run(1000);
    expect(drawn).toBeGreaterThanOrEqual(28);
    expect(drawn).toBeLessThanOrEqual(31);
  });
  it('honours a 24 fps cap', () => {
    const d = display();
    let drawn = 0;
    createFrameLoop({ fps: 24, draw: () => drawn++, raf: d.raf, caf: d.caf, now: d.now }).start();
    d.run(2000);
    expect(drawn).toBeLessThanOrEqual(49);
    expect(drawn).toBeGreaterThanOrEqual(44);
  });
  it('draws nothing while paused (hidden tab or off-screen) and resumes after', () => {
    const d = display();
    let drawn = 0;
    const loop = createFrameLoop({ fps: 30, draw: () => drawn++, raf: d.raf, caf: d.caf, now: d.now });
    loop.start();
    loop.setPaused('hidden', true);
    d.run(1000);
    expect(drawn).toBe(0);
    loop.setPaused('offscreen', true);
    loop.setPaused('hidden', false);
    d.run(500);
    expect(drawn).toBe(0);
    loop.setPaused('offscreen', false);
    d.run(500);
    expect(drawn).toBeGreaterThan(10);
  });
  it('passes elapsed seconds to draw and stops cleanly', () => {
    const d = display();
    const dts: number[] = [];
    const loop = createFrameLoop({ fps: 30, draw: (dt) => dts.push(dt), raf: d.raf, caf: d.caf, now: d.now });
    loop.start();
    d.run(200);
    loop.stop();
    const n = dts.length;
    d.run(500);
    expect(dts.length).toBe(n);
    expect(dts.slice(1).every((x) => x > 0.03 && x < 0.04)).toBe(true);
  });
});
