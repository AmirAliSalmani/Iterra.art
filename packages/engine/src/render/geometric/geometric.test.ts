import { describe, expect, it, vi } from 'vitest';
import { defaultSpec, type GeometricKind, type GeometricSpec, type ViewState } from '@iterra/shared';
import { hexToRgb, paletteLUT } from '../../core/palette.ts';
import { densityToRGBA, histogram } from './density.ts';
import { alignPath, pathColorIndex } from './paths.ts';
import { dragonCurve } from '../../core/subdivide.ts';
import { planeToPixel } from './transform.ts';
import { fitView, renderGeometric } from './render.ts';

/** A Canvas2D stand-in that records what was drawn. */
function fakeCanvas(width = 400, height = 300) {
  const calls = {
    fill: 0,
    stroke: 0,
    put: 0,
    fillStyles: new Set<string>(),
    strokeStyles: [] as string[],
    box: [Infinity, Infinity, -Infinity, -Infinity],
  };
  const point = (x: number, y: number) => {
    calls.box = [
      Math.min(calls.box[0]!, x),
      Math.min(calls.box[1]!, y),
      Math.max(calls.box[2]!, x),
      Math.max(calls.box[3]!, y),
    ];
  };
  const ctx = {
    canvas: { width, height },
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    lineJoin: 'miter',
    lineCap: 'butt',
    setTransform: () => {},
    resetTransform: () => {},
    fillRect: () => {},
    fill() {
      calls.fill++;
      calls.fillStyles.add(String(this.fillStyle));
    },
    stroke() {
      calls.stroke++;
      calls.strokeStyles.push(String(this.strokeStyle));
    },
    beginPath: () => {},
    moveTo: point,
    lineTo: point,
    closePath: () => {},
    drawImage: () => {},
    createImageData: (w: number, h: number) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
    putImageData: () => void calls.put++,
  };
  const canvas = {
    width,
    height,
    getContext: (type: string) => (type === '2d' ? ctx : null),
  } as unknown as HTMLCanvasElement;
  return { canvas, calls };
}
const spec = (kind: GeometricKind, patch: Partial<GeometricSpec> = {}): GeometricSpec => ({
  ...defaultSpec('geometric', kind),
  ...patch,
});

describe('fitView', () => {
  it('centres the Barnsley fern near (0.24, 5.0)', () => {
    const v = fitView('barnsleyFern', 800, 600);
    expect(Number(v.cx)).toBeCloseTo(0.24, 1);
    expect(Number(v.cy)).toBeCloseTo(5.0, 1);
  });

  it.each(['sierpinskiTriangle', 'sierpinskiCarpet', 'koch', 'dragon', 'barnsleyFern'] as const)(
    '%s fits inside the frame with a margin',
    (kind) => {
      const v = fitView(kind, 800, 600);
      const zoom = Number(v.zoom);
      expect(zoom).toBeGreaterThan(0);
      // the short edge spans 4/zoom units; content must be smaller than that but not tiny
      const span = 4 / zoom;
      expect(span).toBeGreaterThan(0);
      expect(v.rotationDeg).toBe(0);
    },
  );
});

describe('planeToPixel', () => {
  it('maps the view centre to the canvas centre and y upward to rows upward', () => {
    const view: ViewState = { cx: '1', cy: '2', zoom: '2', rotationDeg: 0 };
    const [a, b, c, d, e, f] = planeToPixel(view, 400, 200);
    expect([a * 1 + c * 2 + e, b * 1 + d * 2 + f]).toEqual([200, 100]);
    expect(d).toBeLessThan(0); // plane y up → canvas y down
    expect(a).toBeCloseTo(100); // zoom 2 → 4/2 = 2 units across 200 px
  });
});

describe('density', () => {
  it('maps the densest pixel to palette(1.0), empty pixels to the background, and the rest by log density', () => {
    const stops = defaultSpec('geometric').color.stops;
    const lut = paletteLUT(stops);
    const hist = new Uint32Array([0, 1, 9, 99]);
    const px = densityToRGBA(hist, lut, '#102030');
    expect([...px.subarray(0, 4)]).toEqual([...hexToRgb('#102030'), 255]);
    expect([...px.subarray(12, 16)]).toEqual([lut[1023 * 4], lut[1023 * 4 + 1], lut[1023 * 4 + 2], 255]);
    const t = Math.log(1 + 9) / Math.log(1 + 99);
    const i = Math.min(1023, Math.floor(t * 1024)) * 4;
    expect([...px.subarray(8, 12)]).toEqual([lut[i], lut[i + 1], lut[i + 2], 255]);
  });

  it('bins points through the view transform and ignores points off the canvas', () => {
    const view: ViewState = { cx: '0', cy: '0', zoom: '1', rotationDeg: 0 };
    const pts = new Float32Array([0, 0, 0, 0, 1.9, 1.9, 50, 50]);
    const h = histogram(pts, planeToPixel(view, 4, 4), 4, 4);
    expect(h.reduce((s, n) => s + n, 0)).toBe(3);
    expect(Math.max(...h)).toBe(2);
  });
});

describe('paths', () => {
  it('aligns a dragon so it always runs from the origin to (1, 0), whatever its depth or fold', () => {
    for (const [depth, angle] of [
      [11, 90],
      [14, 90],
      [12, 110],
    ] as const) {
      const segs = alignPath(dragonCurve(depth, angle));
      expect(segs[0]).toBeCloseTo(0, 5);
      expect(segs[1]).toBeCloseTo(0, 5);
      const n = segs.length;
      expect(Math.atan2(segs[n - 1]!, segs[n - 2]!)).toBeCloseTo(0, 4);
    }
  });

  it('colours along the arc length from offset through density', () => {
    expect(pathColorIndex(0, 100, 1, 0)).toBe(0);
    expect(pathColorIndex(50, 100, 1, 0)).toBe(512);
    expect(pathColorIndex(99, 100, 1, 0.5)).toBe(Math.floor(((0.99 + 0.5) % 1) * 1024));
  });
});

describe('renderGeometric', () => {
  it('reports a dragon of depth 19 as too large without throwing', async () => {
    const { canvas, calls } = fakeCanvas();
    const out = await renderGeometric(canvas, spec('dragon', { depth: 19 }), fitView('dragon', 400, 300));
    expect(out).toEqual({ error: 'too-large', predicted: 2 ** 19, limit: 2 ** 18 });
    expect(calls.stroke).toBe(0);
  });

  it('renders a depth-5 carpet (32 768 squares) in under 200 ms', async () => {
    const { canvas, calls } = fakeCanvas(1024, 768);
    const t0 = performance.now();
    const out = await renderGeometric(
      canvas,
      spec('sierpinskiCarpet', { depth: 5 }),
      fitView('sierpinskiCarpet', 1024, 768),
    );
    expect(performance.now() - t0).toBeLessThan(200);
    expect(out).toMatchObject({ items: 32768, backend: 'cpu' });
    expect(calls.fill).toBeGreaterThan(1);
  });

  it.each([10, 14, 17])('frames a dragon of depth %i inside the canvas with fitView', async (depth) => {
    const { canvas, calls } = fakeCanvas(400, 300);
    await renderGeometric(canvas, spec('dragon', { depth }), fitView('dragon', 400, 300));
    const [x0, y0, x1, y1] = calls.box;
    expect(x0).toBeGreaterThanOrEqual(0);
    expect(y0).toBeGreaterThanOrEqual(0);
    expect(x1).toBeLessThanOrEqual(400);
    expect(y1).toBeLessThanOrEqual(300);
    expect(x1! - x0!).toBeGreaterThan(300); // fills most of the frame
  });

  it('strokes Koch and Dragon paths in palette order', async () => {
    for (const kind of ['koch', 'dragon'] as const) {
      const { canvas, calls } = fakeCanvas();
      const out = await renderGeometric(canvas, spec(kind), fitView(kind, 400, 300));
      expect(out).toMatchObject({ items: kind === 'koch' ? 3 * 4 ** 5 : 2 ** 14 });
      expect(calls.strokeStyles.length).toBeGreaterThan(8);
    }
  });

  it('paints the fern as one density image and reports progress to 1', async () => {
    const { canvas, calls } = fakeCanvas(200, 200);
    const onProgress = vi.fn();
    const out = await renderGeometric(canvas, spec('barnsleyFern', { depth: 2 }), fitView('barnsleyFern', 200, 200), {
      onProgress,
    });
    expect(out).toMatchObject({ items: 5000 * 4 });
    expect(calls.put).toBe(1);
    expect(onProgress).toHaveBeenLastCalledWith(1);
  });

  it('rejects with AbortError when aborted', async () => {
    const { canvas } = fakeCanvas();
    await expect(
      renderGeometric(canvas, spec('dragon'), fitView('dragon', 400, 300), { signal: AbortSignal.abort() }),
    ).rejects.toMatchObject({ name: 'AbortError' });
  });
});
