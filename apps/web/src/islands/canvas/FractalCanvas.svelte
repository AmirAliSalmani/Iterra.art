<script lang="ts">
  /**
   * The live fractal on a page. Escape-time sets render through the progressive
   * scheduler on the best backend available (WebGPU, then WebGL2, then the CPU);
   * geometric fractals draw on a 2D canvas. Wheel, drag, pinch and the keyboard
   * move the view; a polite live region says what is on screen once it settles.
   *
   * `background` is for decorative canvases: input is ignored, the view drifts
   * slowly at the device tier's frame cap, and nothing is drawn while the tab is
   * hidden or the canvas is off-screen.
   */
  import { onMount, untrack } from 'svelte';
  import { SvelteMap } from 'svelte/reactivity';
  import type { FractalSpec, ViewState } from '@iterra/shared';
  import { createEscapeRenderer, type ManagedRenderer } from '@iterra/engine/render/factory';
  import { createScheduler, type Scheduler } from '@iterra/engine/render/scheduler';
  import { renderGeometric } from '@iterra/engine/render/geometric/render';
  import { TIER_KEY, TIER_SETTINGS, type DeviceTier } from '@iterra/engine/render/device-tier';
  import { applyGesture, type Gesture } from './gestures.ts';
  import { describeSpec } from './describe.ts';
  import { createFrameLoop } from './frame-loop.ts';

  interface Props {
    spec: FractalSpec;
    interactive?: boolean;
    background?: boolean;
    onviewchange?: (v: ViewState) => void;
    label?: string;
  }
  let { spec, interactive = true, background = false, onviewchange, label }: Props = $props();

  const DESCRIBE_DEBOUNCE_MS = 1000;
  const DRIFT_DEG_PER_S = 1.5;

  let wrap: HTMLDivElement;
  let view = $state<ViewState>(spec.view);
  let description = $state('');
  let frames = $state(0);
  const uid = $props.id();
  let size = { w: 1, h: 1 };
  let css = { w: 1, h: 1 };
  let scheduler: Scheduler | null = null;
  let renderer: ManagedRenderer | null = null;
  let geoAbort: AbortController | null = null;
  const takesInput = $derived(interactive && !background);

  // A new spec from outside (a preset, undo, a shared link) replaces the local view.
  let lastExternal = spec.view;
  $effect(() => {
    if (spec.view !== lastExternal) {
      lastExternal = spec.view;
      view = spec.view;
    }
  });

  const canvas = () => wrap?.querySelector('canvas') ?? null;

  function tier(): DeviceTier {
    try {
      const t = (JSON.parse(localStorage.getItem(TIER_KEY) ?? 'null') as { tier?: DeviceTier } | null)?.tier;
      return t && t in TIER_SETTINGS ? t : 'mid';
    } catch {
      return 'mid';
    }
  }

  function draw(interacting: boolean) {
    const s = { ...spec, view };
    frames++;
    if (s.family === 'escape') scheduler?.request(s, view, interacting);
    else {
      const c = canvas();
      if (!c) return;
      geoAbort?.abort();
      geoAbort = new AbortController();
      c.width = size.w;
      c.height = size.h;
      renderGeometric(c, s, view, { signal: geoAbort.signal }).catch(() => {});
    }
  }

  // Redraw whenever the spec changes; gestures draw for themselves (as previews).
  $effect(() => {
    void spec;
    untrack(() => !background && draw(false));
  });

  // The description follows the view, but only once it has been still for a second.
  $effect(() => {
    const text = describeSpec({ ...spec, view });
    const t = setTimeout(() => (description = text), description ? DESCRIBE_DEBOUNCE_MS : 0);
    return () => clearTimeout(t);
  });

  function move(g: Gesture) {
    if (!takesInput) return;
    view = applyGesture(view, g, css.w, css.h, spec.view);
    onviewchange?.(view);
    draw(g.type !== 'key');
  }

  // ---------- Input ----------
  const pointers = new SvelteMap<number, { x: number; y: number }>();
  let pinchDist = 0;
  const local = (e: { clientX: number; clientY: number }) => {
    const r = wrap.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  function onwheel(e: WheelEvent) {
    if (!takesInput) return;
    e.preventDefault();
    const p = local(e);
    const deltaY = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    move({ type: 'wheel', deltaY, ...p });
  }
  function onpointerdown(e: PointerEvent) {
    if (!takesInput) return;
    wrap.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, local(e));
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    }
  }
  function onpointermove(e: PointerEvent) {
    const prev = pointers.get(e.pointerId);
    if (!prev) return;
    const p = local(e);
    if (pointers.size === 1) {
      pointers.set(e.pointerId, p);
      move({ type: 'drag', dx: p.x - prev.x, dy: p.y - prev.y });
      return;
    }
    const before = [...pointers.values()];
    pointers.set(e.pointerId, p);
    const [a, b] = [...pointers.values()];
    const dist = Math.hypot(a!.x - b!.x, a!.y - b!.y);
    const mid = { x: (a!.x + b!.x) / 2, y: (a!.y + b!.y) / 2 };
    const old = { x: (before[0]!.x + before[1]!.x) / 2, y: (before[0]!.y + before[1]!.y) / 2 };
    if (pinchDist > 0)
      move({ type: 'pinch', scale: dist / pinchDist, x: old.x, y: old.y, dx: mid.x - old.x, dy: mid.y - old.y });
    pinchDist = dist;
  }
  function onpointerup(e: PointerEvent) {
    pointers.delete(e.pointerId);
    pinchDist = 0;
    if (!pointers.size && spec.family === 'escape') draw(false);
  }
  const KEYS = new Set(['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', '+', '=', '-', '_', '0', 'r', 'R']);
  function onkeydown(e: KeyboardEvent) {
    if (!takesInput || e.altKey || e.ctrlKey || e.metaKey || !KEYS.has(e.key)) return;
    e.preventDefault();
    move({ type: 'key', key: e.key });
  }

  onMount(() => {
    let disposed = false;
    const dpr = () => Math.min(devicePixelRatio || 1, 2) * TIER_SETTINGS[tier()].resolutionScale;
    const resize = () => {
      const r = wrap.getBoundingClientRect();
      css = { w: Math.max(1, r.width), h: Math.max(1, r.height) };
      size = { w: Math.max(1, Math.round(r.width * dpr())), h: Math.max(1, Math.round(r.height * dpr())) };
      scheduler?.setSize(size.w, size.h);
      if (!background) draw(false);
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);

    if (spec.family === 'escape') {
      const c = canvas();
      if (c)
        void createEscapeRenderer(c).then((r) => {
          if (disposed) return r.dispose();
          renderer = r;
          scheduler = createScheduler(r);
          resize();
        });
    } else resize();

    // Background drift: a slow turn, capped to the tier's frame rate.
    let cleanupBg = () => {};
    if (background) {
      const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
      const loop = createFrameLoop({
        fps: TIER_SETTINGS[tier()].backgroundFps,
        draw: (dt) => {
          if (!reduced) view = { ...view, rotationDeg: (view.rotationDeg + DRIFT_DEG_PER_S * dt) % 360 };
          draw(true);
        },
      });
      const vis = () => loop.setPaused('hidden', document.hidden);
      const io = new IntersectionObserver(([en]) => loop.setPaused('offscreen', !en?.isIntersecting));
      document.addEventListener('visibilitychange', vis);
      io.observe(wrap);
      vis();
      loop.start();
      cleanupBg = () => {
        loop.stop();
        io.disconnect();
        document.removeEventListener('visibilitychange', vis);
      };
    }

    return () => {
      disposed = true;
      ro.disconnect();
      cleanupBg();
      geoAbort?.abort();
      scheduler?.dispose();
      renderer?.dispose();
    };
  });
</script>

<div
  class="fractal-canvas"
  bind:this={wrap}
  data-frames={frames}
  data-zoom={view.zoom}
  data-cx={view.cx}
  data-cy={view.cy}
  data-rotation={view.rotationDeg}
  {onwheel}
  {onpointerdown}
  {onpointermove}
  {onpointerup}
  onpointercancel={onpointerup}
  {onkeydown}
>
  <canvas
    role="img"
    tabindex={takesInput ? 0 : -1}
    aria-label={label ?? description}
    aria-describedby={takesInput ? `${uid}-keys` : undefined}
  ></canvas>
  <p class="sr-only" aria-live="polite" data-testid="canvas-description">{description}</p>
  {#if takesInput}
    <p class="sr-only" id="{uid}-keys">Arrow keys move, plus and minus zoom, R turns, 0 goes back to the start.</p>
  {/if}
</div>

<style>
  .fractal-canvas {
    position: relative;
    width: 100%;
    height: 100%;
    touch-action: none;
    overscroll-behavior: contain;
  }
  .fractal-canvas :global(canvas) {
    display: block;
    width: 100%;
    height: 100%;
    border-radius: inherit;
  }
  .fractal-canvas :global(canvas:focus-visible) {
    outline: 3px solid var(--color-focus, currentColor);
    outline-offset: -3px;
  }
  .sr-only {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
  }
</style>
