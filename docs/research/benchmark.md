# Competitive benchmark (Task 0.0)

_Desk benchmark, 2026-12-09. Browser tools were assessed from their public pages and source; desktop tools (Kalles Fraktaler, Ultra Fractal) from their docs and feature pages. Frame rates on a 2021 laptop were **not** measured hands-on in this pass (the build container has no GPU); the "speed" scores are from each tool's published architecture (GPU vs CPU, precision tier). Re-run Step 1 hands-on before launch and update the numbers._

Scores are 1–5 (5 = best in class).

| Tool                                                | Kind                      | First minute | Speed | Beauty | Teaching | Export / video | Notes                                                                                                                          |
| --------------------------------------------------- | ------------------------- | ------------ | ----- | ------ | -------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| Zooming Fractal (zoomingfractal / saascity listing) | Web, WebGL                | 4            | 4     | 3      | 1        | 2              | Instant zoom, few controls; f32 only so it goes blocky near 1e5; no lessons; screenshot only                                   |
| Mandelbrot.site (rosslh)                            | Web, Rust→WASM tiles      | 3            | 3     | 3      | 1        | 3              | Deep zoom via arbitrary precision on CPU, tile map UI (Leaflet); slow at depth; image export; no video                         |
| Shadertoy fractal shaders                           | Web, WebGL demos          | 3            | 5     | 5      | 1        | 1              | Gorgeous but code-first; no controls for non-coders; float precision only                                                      |
| Kalles Fraktaler 2+                                 | Windows desktop           | 1            | 5     | 3      | 1        | 5              | Perturbation + series approximation to 1e100000+; zoom movies via KF frames + external tools; install, Windows only, expert UI |
| Ultra Fractal 6                                     | Desktop (paid, ~$69–$159) | 2            | 4     | 5      | 3        | 5              | Layers, formula library, animation/keyframes, built-in tutorials; paid, desktop-only, steep learning curve                     |

Supporting evidence: [Ultra Fractal features](https://ultrafractal.com/features.html), [Ultra Fractal animation rendering](https://www.ultrafractal.com/help/exporting/renderinganimations.html), [kf-extras](https://en.wikibooks.org/wiki/Fractals/kf-extras), [Mandelbrot.site source](https://github.com/rosslh/Mandelbrot.site), [WebGL deep zoom write-up](https://dev.to/pavkode/webgl-mandelbrot-explorer-efficient-deep-zooming-1014-in-browser-with-optimized-rendering-1ja).

## Gaps Iterra exploits

1. **Nobody teaches and lets you play in the same place.** Web tools have zero lessons; Ultra Fractal's tutorials teach the software, not the maths. → Three-layer lessons with live widgets (Tasks 6.1, 6.2, 6.5).
2. **Deep zoom in the browser is either fast-but-shallow (GPU f32) or deep-but-slow (CPU bignum).** → GPU tiers f32 → df64 → perturbation with WASM reference orbits (Tasks 3.4, 7.1, 7.2).
3. **Zoom videos need a desktop app plus external encoders.** → One-click in-browser auto-zoom video with WebCodecs (Tasks 8.1, 8.2), the Pro headline.
4. **Beautiful results need expertise.** Shadertoy is stunning but code-only. → Curated jewel-tone palettes, presets and "Surprise me" (Tasks 1.3, 2.1, 2.3, 5.4).
5. **Sharing a view is clumsy** (coordinates pasted by hand or tool-specific files). → Every view is a link with a social preview image (Tasks 2.2, 5.6).
6. **Classic geometric fractals and escape-time fractals live in different tools.** → One sandbox for both families (Tasks 1.5, 3.5, 5.3).
7. **Accessibility is ignored** (no keyboard control, no text alternatives). → Keyboard-first canvas with live description (Task 3.6, 10.3).

## Proposals for owner (no scope change made)

- _Proposal:_ a "zoom to known location" gallery (Seahorse Valley, Elephant Valley…) is the first-minute hook of the best tools; Daily Dive (Task 4.2) partly covers this, guided tours stay in v2.
- _Proposal:_ series approximation (what makes Kalles Fraktaler fast at 1e100+) is out of v1; perturbation alone is fine to ~1e300 at modest iteration counts.
