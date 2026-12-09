// Mock-up renderer: a single WebGL2 fragment shader for Mandelbrot and Julia
// sets with the Iterra jewel palette. The production engine (packages/engine)
// replaces this; the look and motion rules are the same.
//   createFractal(canvas, opts) -> { set(patch), destroy() }
// Rules from the brief: <= 30 fps, pause when hidden or off-screen, a still
// frame under prefers-reduced-motion, no colour cycling.
(function () {
  const VS = `#version 300 es
in vec2 p; void main(){ gl_Position = vec4(p,0.,1.); }`;
  const FS = `#version 300 es
precision highp float;
uniform vec2 u_res, u_center, u_c; uniform float u_scale, u_rot, u_relief, u_light, u_shift, u_glow, u_crisp; uniform int u_mode, u_iter, u_dark, u_var, u_custom, u_aa;
uniform vec3 u_pal[4]; uniform vec3 u_inside; uniform float u_bail; uniform int u_pow;
// Material (sandbox): a lit surface you could touch. u_mat 0 keeps the soft look.
uniform vec2 u_band;
// Perturbation deep zoom: a reference orbit computed in double precision on
// the CPU; each pixel iterates only its tiny offset from it, so float32 holds
// up far past the ×10,000 where direct iteration turns blocky and jumpy.
uniform sampler2D u_ref; uniform int u_pert, u_reflen;
// Classic: the original observatory look (palette wraps, dark inside).
// Grade: brightness/contrast/saturation for any look.
uniform int u_classic, u_grade;
uniform float u_mat, u_height, u_gloss, u_metal, u_elev, u_bright, u_contrast, u_sat, u_spread;
vec2 cm(vec2 a, vec2 b){ return vec2(a.x*b.x - a.y*b.y, a.x*b.y + a.y*b.x); }
out vec4 o;
vec3 pal(float t, bool dark){
  // jewel: paper -> deep teal -> violet -> gold -> paper (OKLab-ish stops, linear here)
  vec3 a = dark ? vec3(.09,.075,.12) : vec3(.933,.914,.878);
  vec3 b = u_custom == 1 ? u_pal[0] : vec3(.03,.36,.40);
  vec3 c = u_custom == 1 ? u_pal[1] : vec3(.33,.13,.55);
  vec3 d = u_custom == 1 ? u_pal[2] : vec3(.89,.67,.24);
  vec3 e = u_custom == 1 ? u_pal[3] : (dark ? vec3(.98,.95,.88) : vec3(.99,.97,.92));
  // One pass from the page colour into the structure, then the ramp swings
  // back and forth between the deep and bright stops. Deep basins keep their
  // colour instead of wrapping round to the page and reading as black holes.
  if (u_classic == 1) t = fract(t + u_shift); else t += u_shift;
  if (t > 1.) t = .25 + .75 * abs(mod((t - 1.) / .75, 2.) - 1.);
  else if (t < 0.) t = fract(t);
  if (t < .25) return mix(a,b,smoothstep(0.,.25,t));
  if (t < .5) return mix(b,c,smoothstep(.25,.5,t));
  if (t < .75) return mix(c,d,smoothstep(.5,.75,t));
  return mix(d,e,smoothstep(.75,1.,t));
}
// Sculpt: the set as solid metal standing on a dark field. Every filament is
// a rounded tube a few pixels wide (radius from Depth), shaded with a real
// normal across its width, so branches read as 3D wire even where they are
// thinner than a pixel. The field takes slow cool bands from the escape speed,
// with contact shadow and a shadow cast away from the light beside each tube.
vec3 sculpt(bool inside, float n, float m2, vec2 z, vec2 dz, bool dark){
  vec3 L = normalize(vec3(cos(u_light), sin(u_light), u_elev));
  vec3 H = normalize(L + vec3(0., 0., 1.));
  vec3 metal = pal(.80, dark), hi = pal(.97, dark);
  float gl = u_gloss;
  if (inside) {
    // the body of the set: a solid plateau with a gentle dome toward its rim
    // log|dz| climbs smoothly toward the rim; its slope bevels the edge and
    // the core sinks slightly, like a cast medallion
    float hgt = u_mode == 0 ? log(1. + length(dz)) : 0.;
    vec2 g = vec2(dFdx(hgt), dFdy(hgt));
    vec3 N = normalize(vec3(g * 1.4, 1.));
    float df = max(dot(N, L), 0.);
    float sp = pow(max(dot(N, H), 0.), gl) * (gl + 8.) / 30.;
    // relative to the zoom, so the bowl reads the same at every depth
    float core = u_mode == 0 ? smoothstep(.5, 4., hgt - log(1. + .5 / max(u_scale * min(u_res.x, u_res.y), 1e-30)) + 2.) : 1.;
    vec3 body = mix(metal * .64 + pal(.32, dark) * .12, metal, core);
    return body * (.25 + .8 * df) + sp * mix(vec3(1.,.97,.9), hi, u_metal);
  }
  float s = n + 1. - log(log2(m2) * .5) / log(float(u_pow));
  float de = .5 * sqrt(m2) * log(m2) / max(length(dz), 1e-30);
  float d = de / u_scale;
  float r = 1.25 / max(u_height, .2);
  vec2 zz = vec2(z.x*dz.x + z.y*dz.y, z.y*dz.x - z.x*dz.y);
  vec2 dir = length(zz) > 0. ? normalize(zz) : vec2(0., 1.);
  // tube
  float x = clamp(d / r, 0., .995);
  vec3 Nt = normalize(vec3(dir * x, sqrt(1. - x * x)));
  float dt = max(dot(Nt, L), 0.);
  float st = pow(max(dot(Nt, H), 0.), gl) * (gl + 8.) / 22.;
  // a metal mirrors its surroundings: the side turned to the sky picks up the
  // bright stop, the side turned away the deep field colour
  float sky = .5 + .5 * dot(Nt.xy, normalize(L.xy)) * (1. - Nt.z) + .3 * Nt.z;
  vec3 env = mix(pal(.32, dark) * .6, hi, smoothstep(.2, 1., sky));
  vec3 tube = mix(metal * (.12 + 1.05 * dt), env * metal * 1.6, .35 * u_metal)
            + st * mix(vec3(1.,.97,.9), hi * 1.3, u_metal);
  // field
  float sp = u_spread > 0. ? u_spread : 1.;
  float band = abs(fract(sqrt(max(s, 0.)) * .16 * sp + u_shift) - .5) * 2.;
  vec3 field = mix(pal(.27, dark) * .8, pal(.47, dark) * 1.1, smoothstep(0., 1., band));
  vec3 Nf = normalize(vec3(dir * .22, 1.));
  field *= .55 + .55 * max(dot(Nf, L), 0.);
  float ao = smoothstep(r, r + 4. + 3. * r, d);
  float shd = (1. - smoothstep(r, r + 2.5 * r / max(u_elev, .3), d)) * smoothstep(-.1, .6, dot(-dir, normalize(L.xy)));
  field *= mix(.18, 1., ao) * (1. - .55 * shd);
  field += metal * .10 * exp(-d / 40.);
  return mix(tube, field, smoothstep(r - .7, r + .7, d));
}
vec3 shade(vec2 px){
  vec2 off = (px - .5*u_res) * u_scale;
  float cs = cos(u_rot), sn = sin(u_rot);
  off = vec2(cs*off.x - sn*off.y, sn*off.x + cs*off.y);
  vec2 q = off + u_center;
  vec2 z = u_mode == 1 ? q : vec2(0.);
  vec2 c = u_mode == 1 ? u_c : q;
  vec2 dz = u_mode == 1 ? vec2(1.,0.) : vec2(0.);
  float n = 0.; float m2 = 0.; float trap = 0.;
  if (u_pert == 1) {
    // z = Z_m + d, where Z is the reference orbit. When the pixel's own orbit
    // gets closer to 0 than its offset (or the reference runs out), rebase onto
    // the start of the reference so the offset stays small and exact.
    vec2 Z0 = texelFetch(u_ref, ivec2(0, 0), 0).xy;
    vec2 d = u_mode == 1 ? off : vec2(0.);
    vec2 dc = u_mode == 1 ? vec2(0.) : off;
    int m = 0;
    z = Z0 + d;
    for (int i = 0; i < 4000; i++) {
      if (i >= u_iter) break;
      vec2 Z = texelFetch(u_ref, ivec2(m, 0), 0).xy;
      dz = 2. * cm(z, dz) + (u_mode == 1 ? vec2(0.) : vec2(1.,0.));
      d = 2. * cm(Z, d) + cm(d, d) + dc;
      m++;
      z = texelFetch(u_ref, ivec2(m, 0), 0).xy + d;
      m2 = dot(z,z);
      trap += sqrt(m2);
      if (m2 > u_bail) break;
      n += 1.;
      if (m2 < dot(d, d) || m >= u_reflen - 1) { d = z - Z0; m = 0; }
    }
  } else {
  for (int i = 0; i < 4000; i++) {
    if (i >= u_iter) break;
    if (u_var == 1) z = abs(z); else if (u_var == 2) z.y = -z.y;
    // derivative for relief lighting: dz' = 2·z·dz (+1 for the Mandelbrot parameter)
    vec2 zq = z; // z^(p-1)
    for (int k = 2; k < 8; k++) { if (k >= u_pow) break; zq = cm(zq, z); }
    dz = float(u_pow) * cm(zq, dz) + (u_mode == 1 ? vec2(0.) : vec2(1.,0.));
    z = cm(zq, z) + c;
    m2 = dot(z,z);
    trap += sqrt(m2);
    if (m2 > u_bail) break;
    n += 1.;
  }
  }
  bool dark = u_dark == 1;
  vec3 bg = dark ? vec3(.09,.075,.12) : vec3(.933,.914,.878);
  if (u_mat > 2.5) return sculpt(n >= float(u_iter), n, m2, z, dz, dark);
  if (n >= float(u_iter)) {
    if (u_inside.x >= 0.) return u_inside;
    if (u_classic == 1) return dark ? vec3(.06,.05,.09) : vec3(.16,.09,.26);
    // The inside is a body, not a hole: shade it from the orbit's average
    // radius. Inside the set that average settles smoothly (no creases), so
    // the fill gets soft rounded form, lit like the outside and drawn from the
    // palette's deep stops, settling into shadow toward the core.
    float tr = sqrt(trap / max(n, 1.));
    float ti = smoothstep(0., 1.05, tr);
    vec3 deep = pal(.26 + .22 * ti, dark);
    // a smooth glow from the core outward; no screen-space lighting here,
    // because the orbit average is too fine-grained to differentiate cleanly
    vec3 inner = mix(deep * .62, deep * 1.08, smoothstep(.05, 1., ti));
    if (u_mode == 0) {
      // Mandelbrot: the derivative settles to a smooth value inside the set
      // and climbs toward its edge, so log|dz| is a clean dome to light: a
      // dark polished core rising to a bright rim, like a cut cabochon.
      float hgt = log(1. + length(dz));
      float rim = smoothstep(.5, 5.5, hgt);
      inner = mix(deep * .66, mix(deep * 1.3, pal(.75, dark), .3), rim);
      vec3 Nd = normalize(vec3(-dFdx(hgt), -dFdy(hgt), 6. * length(vec2(dFdx(hgt), dFdy(hgt))) + .02));
      vec3 Ld = normalize(vec3(cos(u_light), sin(u_light), 1.1));
      inner *= .75 + .4 * max(dot(Nd, Ld), 0.);
      if (u_mat > 0.) inner += .22 * pow(max(dot(Nd, normalize(Ld + vec3(0., 0., 1.))), 0.), 24.) * vec3(1., .95, .88);
    }
    return inner;
  }
  float s = n + 1. - log(log2(m2) * .5) / log(float(u_pow));
  // log ramp, then mirror back down instead of saturating on the last stop:
  // deep in, the boundary keeps full contrast rather than washing out pale.
  float t = log(1. + max(s, 0.)) * .34 * (u_spread > 0. ? u_spread : 1.) + .02;
  // A touchable surface is coloured by how close it is to the set, not by the
  // step count: the filaments themselves take the last stop and the space
  // around them a smooth halo, so structures read as solid objects.
  // Glaze: the whole field is one continuous glossy body, coloured by the
  // escape potential so open water takes the palette's middle, never the page.
  bool glaze = u_mat > 1.5;
  // Glaze colours by where this point sits within the range of escape speeds
  // actually on screen (sampled per frame), so every view, from the whole set
  // to a deep valley, spreads the full palette across what you are looking at.
  if (glaze) {
    float u = (log(1. + max(s, 0.)) - u_band.x) / max(u_band.y - u_band.x, .05);
    t = .25 + .75 * clamp(u, -.3, 4.) * 1.7 * (u_spread > 0. ? u_spread : 1.);
    t = max(t, .02);
  }
  float de0 = .5 * sqrt(m2) * log(m2) / max(length(dz), 1e-30);
  // the crust itself (within a pixel of the set) glows in the palette's warm
  // end, like embers, while the open field keeps its banded colour
  float crustW = glaze ? 1. - smoothstep(.25, 1.3, de0 / u_scale) : 0.;
  if (!glaze && u_mat > 0.) t = .26 + .74 * (1. - clamp(log2(1. + de0 / (u_scale * 1.5)) / (9. * (u_spread > 0. ? u_spread : 1.)), 0., 1.));
  vec3 col = pal(t, dark);
  if (u_mat > 0.) {
    // Treat the escape potential as a height field and light it like a real
    // surface: a 3D normal, a key light with elevation, Blinn-Phong highlights
    // whose colour turns to the surface colour as the material gets more metallic.
    vec2 zz = vec2(z.x*dz.x + z.y*dz.y, z.y*dz.x - z.x*dz.y) / max(dot(dz,dz), 1e-30);
    // a tube profile: steep beside the filaments, flattening into the halo,
    // so arms and spirals read as rounded forms with a highlight along them
    float dpx = de0 / u_scale;
    float slope = .3 + 2.4 * smoothstep(0., 4., dpx) * (1. - smoothstep(4., 40., dpx));
    // glaze: a gentle swell over the open field, and raised rounded crust
    // right beside the filaments, so structure stands up off the surface
    if (glaze) slope = .9 + 2.6 * smoothstep(0., 3., dpx) * (1. - smoothstep(3., 26., dpx));
    vec3 N = normalize(vec3(normalize(zz) * slope, u_height));
    vec3 L = normalize(vec3(cos(u_light), sin(u_light), u_elev));
    vec3 H = normalize(L + vec3(0., 0., 1.));
    float diff = max(dot(N, L), 0.);
    float spec = pow(max(dot(N, H), 0.), u_gloss) * (u_gloss + 8.) / 40.;
    // the far halo is a matte backdrop; highlights belong to the structures
    if (!glaze) spec *= mix(.3, 1., 1. - smoothstep(10., 90., dpx));
    vec3 base = col;
    if (glaze) {
      // shade toward the palette's own deep colour, the way a glossy coloured
      // surface does, instead of darkening it grey (gold would turn olive)
      vec3 shadow = pal(.42, dark) * .45;
      col = mix(shadow, base * 1.05, smoothstep(0., 1., .2 + .9 * diff));
    } else col = base * (.28 + .95 * diff * (1. - .45 * u_metal));
    col += spec * mix(vec3(1.,.97,.92) * .55, base * 1.7, u_metal);
    // crevices between filaments catch less light (a cheap ambient occlusion)
    col *= mix(1. - .35 * u_crisp, 1., smoothstep(0., 1.2, de0 / u_scale));
    // deep crevices where the crust meets the surface
    if (glaze) {
      // the crust itself glows in the palette's warm stop, like embers, lit
      // only gently (its normals are too fine to shade without going muddy)
      vec3 ember = pal(.79 + .06 * sin(s * .9), dark) * (.75 + .5 * diff) + spec * .3;
      // cracks: the closer to the set itself, the deeper the shadow
      ember *= mix(.5, 1.12, smoothstep(.0, .3, dpx));
      col = mix(col, ember, crustW);
      col *= mix(.45, 1., smoothstep(.0, 1.3, abs(dpx - .9)));
    }
  } else if (u_relief > 0.) {
    // normal of the potential field, lit from u_light (embossed, 3D look)
    vec2 zz = vec2(z.x*dz.x + z.y*dz.y, z.y*dz.x - z.x*dz.y) / max(dot(dz,dz), 1e-30);
    vec2 nrm = normalize(zz);
    vec2 L = vec2(cos(u_light), sin(u_light));
    float h = 1.5;
    float lam = clamp((dot(nrm, L) + h) / (1. + h), 0., 1.);
    col *= mix(1., .25 + 1.05 * lam * lam, u_relief);
    col += u_relief * .25 * pow(lam, 24.) * vec3(1.,.95,.85);
  }
  // a glazed body still floats on the page: only the outermost band melts away
  if (glaze) return mix(bg, col, smoothstep(0., 7. * (1. - u_glow * .8), s));
  if (u_mat > 0.) return col;
  // crisp rim: the distance estimate draws a fine dark line one pixel wide
  // along every filament, so edges read sharp at any zoom instead of soft.
  if (u_crisp > 0.) {
    float de = .5 * sqrt(m2) * log(m2) / max(length(dz), 1e-30);
    col *= mix(1. - .62 * u_crisp, 1., smoothstep(0., 1.6, de / u_scale));
    // only the outermost band melts into the page (zoomed out, never deep in)
    float edge = smoothstep(0., 2.5 * (1. - u_glow * .8), s);
    return mix(bg, col, mix(1., edge, clamp(.6 - log(1. / u_scale) * .05, 0., .6)));
  }
  // fade the far exterior into the page so the set floats on paper
  float edge = smoothstep(0., 9. * (1. - u_glow * .8), s);
  return mix(bg, col, edge);
}
void main(){
  vec2 f = gl_FragCoord.xy;
  vec3 col = shade(f + vec2(-.25,-.25)) + shade(f + vec2(.25,.25));
  if (u_aa > 2) col += shade(f + vec2(.25,-.25)) + shade(f + vec2(-.25,.25));
  col /= u_aa > 2 ? 4. : 2.;
  if (u_mat > 0. || u_grade == 1) {
    // grade: brightness, contrast about mid-grey, saturation about luma
    col = (col - .5) * u_contrast + .5 + u_bright;
    float y = dot(col, vec3(.2126,.7152,.0722));
    col = mix(vec3(y), col, u_sat);
  }
  o = vec4(clamp(col, 0., 1.), 1.);
}`;

  // Mock palettes (four stops after the page colour). Production uses packages/engine palettes.
  const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const PALETTES = {
    jewel: null,
    // gilt: a cool deep-water field under polished gold (sandbox default)
    gilt: ['#0b2230', '#1d5468', '#d9a03c', '#fff0c8'].map(hex),
    gilded: ['#3a1650', '#9b5fa3', '#f2c1b5', '#d9a431'].map(hex),
    wine: ['#3a0b2e', '#b3261e', '#f28c28', '#fff1c1'].map(hex),
    ocean: ['#04293a', '#0f6e8c', '#5cc8d6', '#e9fbff'].map(hex),
    aurora: ['#10243e', '#1f8a70', '#a2e05d', '#f6f3b5'].map(hex),
    opal: ['#3b2c64', '#c86fc9', '#8fd3f4', '#fff7f0'].map(hex),
    magma: ['#2b0b3f', '#8c2981', '#fe9f6d', '#fcfdbf'].map(hex),
    ink: ['#20263a', '#56607a', '#b8bfd0', '#ffffff'].map(hex),
  };
  window.ITERRA_PALETTES = PALETTES;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const isDark = () => document.documentElement.classList.contains('dark');

  // Still images share one hidden WebGL context and are copied into 2D canvases,
  // so a page full of thumbnails never runs out of GPU contexts (browsers cap them near 16).
  let shared = null;

  // Sample the view on a coarse grid on the CPU and return the 4th and 96th
  // percentiles of log(1 + smooth escape count), so the shader can spread the
  // palette across the range actually visible. Cached per view.
  let bandKey = '';
  let bandVal = [0, 1];
  function band(st, zoom, rot, w, h) {
    const key = [st.mode, st.variant, st.power, st.iter, st.c[0].toFixed(5), st.c[1].toFixed(5), st.center[0], st.center[1], zoom.toPrecision(5), rot.toFixed(3), (w / h).toFixed(2)].join();
    if (key === bandKey) return bandVal;
    const scale = 4 / (zoom * Math.min(w, h));
    const cs = Math.cos(rot), sn = Math.sin(rot);
    const pw = st.power || 2, jul = st.mode === 'julia', vr = st.variant;
    const iter = Math.min(st.iter, 3000), bail = 256 * 256;
    const out = [];
    const NX = 28, NY = 18;
    for (let j = 0; j < NY; j++)
      for (let i = 0; i < NX; i++) {
        const px = ((i + 0.5) / NX - 0.5) * w * scale, py = ((j + 0.5) / NY - 0.5) * h * scale;
        const qx = cs * px - sn * py + st.center[0], qy = sn * px + cs * py + st.center[1];
        let zx = jul ? qx : 0, zy = jul ? qy : 0;
        const cx = jul ? st.c[0] : qx, cy = jul ? st.c[1] : qy;
        let n = 0, m2 = 0;
        for (; n < iter; n++) {
          if (vr === 'burningShip') { zx = Math.abs(zx); zy = Math.abs(zy); } else if (vr === 'tricorn') zy = -zy;
          let ax = zx, ay = zy;
          for (let k = 1; k < pw; k++) { const t = ax * zx - ay * zy; ay = ax * zy + ay * zx; ax = t; }
          zx = ax + cx; zy = ay + cy;
          m2 = zx * zx + zy * zy;
          if (m2 > bail) break;
        }
        if (n < iter) out.push(Math.log(1 + Math.max(0, n + 1 - Math.log(Math.log2(m2) * 0.5) / Math.log(pw))));
      }
    if (out.length < 8) bandVal = [0, 1];
    else {
      out.sort((a, b) => a - b);
      const lo = out[Math.floor(out.length * 0.04)], hi = out[Math.floor(out.length * 0.96)];
      bandVal = [lo, Math.max(hi, lo + 0.05)];
    }
    bandKey = key;
    return bandVal;
  }
  function createFractal(canvas, opts) {
    if ((!opts.animate || opts.animate === 'none') && !opts.live) return createStill(canvas, opts);
    return createLive(canvas, canvas, opts);
  }
  function createStill(target, opts) {
    if (!shared) {
      const c = document.createElement('canvas');
      shared = createLive(c, null, { animate: 'none' });
    }
    const st = Object.assign({ mode: 'julia', c: [-0.79, 0.15], center: [0, 0], zoom: 1, rot: 0, iter: 300, variant: 'mandelbrot', relief: 0, shift: 0, glow: 0, palette: null, light: 0.8, inside: null, bailout: 256, power: 2 }, opts);
    const ctx = target.getContext('2d');
    const paint = () => {
      const dpr = Math.min(devicePixelRatio || 1, 2);
      const w = Math.max(1, Math.round(target.clientWidth * dpr));
      const h = Math.max(1, Math.round(target.clientHeight * dpr));
      if (target.width !== w || target.height !== h) {
        target.width = w;
        target.height = h;
      }
      shared.renderTo(st, w, h);
      ctx.drawImage(shared.canvas, 0, 0);
    };
    const ro = new ResizeObserver(paint);
    ro.observe(target);
    new MutationObserver(paint).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    paint();
    return {
      set(patch) {
        Object.assign(st, patch);
        paint();
      },
      follow() {},
      draw: paint,
      destroy() {
        ro.disconnect();
      },
    };
  }
  function createLive(canvas, observed, opts) {
    const gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'low-power', preserveDrawingBuffer: !observed });
    const st = Object.assign(
      { mode: 'julia', c: [-0.79, 0.15], center: [0, 0], zoom: 1, rot: 0, iter: 300, animate: 'none', fps: 30, resolution: 1 },
      opts,
    );
    if (!gl) {
      canvas.replaceWith(Object.assign(document.createElement('div'), { className: canvas.className, textContent: '' }));
      return { set() {}, destroy() {} };
    }
    const sh = (t, s) => {
      const x = gl.createShader(t);
      gl.shaderSource(x, s);
      gl.compileShader(x);
      if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(x));
      return x;
    };
    const pr = gl.createProgram();
    gl.attachShader(pr, sh(gl.VERTEX_SHADER, VS));
    gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(pr);
    gl.useProgram(pr);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const U = {};
    for (const n of ['u_res', 'u_center', 'u_c', 'u_scale', 'u_rot', 'u_mode', 'u_iter', 'u_dark', 'u_var', 'u_relief', 'u_light', 'u_shift', 'u_glow', 'u_crisp', 'u_aa', 'u_mat', 'u_height', 'u_gloss', 'u_metal', 'u_elev', 'u_bright', 'u_contrast', 'u_sat', 'u_spread', 'u_custom', 'u_pal', 'u_inside', 'u_bail', 'u_pow', 'u_band', 'u_ref', 'u_pert', 'u_reflen', 'u_classic', 'u_grade']) U[n] = gl.getUniformLocation(pr, n);

    // Reference orbit in double precision at the view centre (z0 = 0, c = centre
    // for Mandelbrot; z0 = centre, c = seed for Julia), uploaded as an RG32F row.
    const refTex = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, refTex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    const refBuf = new Float32Array(4096 * 2);
    let refKey = '', refLen = 1;
    function refOrbit(st) {
      const jul = st.mode === 'julia';
      const key = [jul, st.center[0], st.center[1], st.c[0], st.c[1], st.iter].join();
      if (key === refKey) return refLen;
      let zx = jul ? st.center[0] : 0, zy = jul ? st.center[1] : 0;
      const cx = jul ? st.c[0] : st.center[0], cy = jul ? st.c[1] : st.center[1];
      const max = Math.min(st.iter, 4094);
      refBuf[0] = zx; refBuf[1] = zy;
      let i = 1;
      for (; i <= max; i++) {
        const t = zx * zx - zy * zy + cx;
        zy = 2 * zx * zy + cy;
        zx = t;
        refBuf[2 * i] = zx; refBuf[2 * i + 1] = zy;
        if (zx * zx + zy * zy > 1e6) { i++; break; }
      }
      refLen = i;
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, refTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, 4096, 1, 0, gl.RG, gl.FLOAT, refBuf);
      refKey = key;
      return refLen;
    }
    let target = st.c.slice();
    let vel = [0, 0];
    let visible = true;
    let raf = 0;
    let fly = 0;
    let last = 0;
    let t0 = performance.now();

    function size() {
      if (st.resolution === 0) return;
      const dpr = Math.min(devicePixelRatio || 1, 2) * st.resolution;
      const w = Math.max(1, Math.round(canvas.clientWidth * dpr));
      const h = Math.max(1, Math.round(canvas.clientHeight * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    }
    function draw(time) {
      size();
      const w = canvas.width;
      const h = canvas.height;
      let zoom = st.zoom;
      let rot = st.rot;
      if (st.animate === 'drift' && !reduced()) {
        const k = (time - t0) / 1000;
        // a slow breath, not a ride: under 8% zoom and 2° of turn, over minutes
        zoom = st.zoom * Math.exp(0.08 * Math.sin(k * 0.025));
        rot = st.rot + Math.sin(k * 0.015) * 0.035;
      }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(U.u_res, w, h);
      gl.uniform2f(U.u_center, st.center[0], st.center[1]);
      gl.uniform2f(U.u_c, st.c[0], st.c[1]);
      gl.uniform1f(U.u_scale, 4 / (zoom * Math.min(w, h)));
      gl.uniform1f(U.u_rot, rot);
      gl.uniform1i(U.u_mode, st.mode === 'julia' ? 1 : 0);
      gl.uniform1i(U.u_iter, st.iter);
      gl.uniform1i(U.u_dark, isDark() ? 1 : 0);
      gl.uniform1i(U.u_var, st.variant === 'burningShip' ? 1 : st.variant === 'tricorn' ? 2 : 0);
      gl.uniform1f(U.u_relief, st.relief || 0);
      gl.uniform1f(U.u_light, st.light ?? 0.8);
      gl.uniform1f(U.u_shift, st.shift || 0);
      gl.uniform1f(U.u_glow, st.glow || 0);
      gl.uniform1f(U.u_crisp, st.crisp || 0);
      gl.uniform1i(U.u_aa, st.aa || 2);
      const m = st.material;
      gl.uniform1f(U.u_mat, m ? (m.sculpt ? 3 : m.glaze ? 2 : 1) : 0);
      if (m) {
        gl.uniform1f(U.u_height, m.height ?? 0.7);
        gl.uniform1f(U.u_gloss, m.gloss ?? 30);
        gl.uniform1f(U.u_metal, m.metal ?? 0.5);
        gl.uniform1f(U.u_elev, m.elevation ?? 1.1);
        gl.uniform1f(U.u_bright, m.brightness ?? 0);
        gl.uniform1f(U.u_contrast, m.contrast ?? 1);
        gl.uniform1f(U.u_sat, m.saturation ?? 1);
      }
      gl.uniform1i(U.u_classic, st.classic ? 1 : 0);
      const pic = !m && st.picture;
      gl.uniform1i(U.u_grade, pic ? 1 : 0);
      if (pic) {
        gl.uniform1f(U.u_bright, pic.brightness ?? 0);
        gl.uniform1f(U.u_contrast, pic.contrast ?? 1);
        gl.uniform1f(U.u_sat, pic.saturation ?? 1);
      }
      gl.uniform1f(U.u_spread, st.spread || 1);
      const pl = typeof st.palette === 'string' ? PALETTES[st.palette] : st.palette;
      gl.uniform1i(U.u_custom, pl ? 1 : 0);
      const ins = st.inside || [-1, -1, -1];
      gl.uniform3f(U.u_inside, ins[0], ins[1], ins[2]);
      gl.uniform1f(U.u_bail, (st.bailout || 256) ** 2);
      gl.uniform1i(U.u_pow, st.power || 2);
      if (pl) gl.uniform3fv(U.u_pal, pl.flat());
      // perturbation for the plain quadratic sets; variants and powers iterate directly
      const pert = (st.power || 2) === 2 && (!st.variant || st.variant === 'mandelbrot');
      gl.uniform1i(U.u_pert, pert ? 1 : 0);
      if (pert) {
        gl.uniform1i(U.u_reflen, refOrbit(st));
        gl.uniform1i(U.u_ref, 0);
      }
      const bd = m && m.glaze ? band(st, zoom, rot, w, h) : [0, 1];
      gl.uniform2f(U.u_band, bd[0], bd[1]);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    function loop(time) {
      raf = 0;
      if (!visible || document.hidden) return;
      if (time - last >= 1000 / st.fps - 1) {
        // critically damped spring toward the pointer target (about 1.5 s)
        const dt = Math.min(0.05, (time - last) / 1000 || 0.016);
        const w = 1.6; // slow, soft follow
        for (let i = 0; i < 2; i++) {
          const a = w * w * (target[i] - st.c[i]) - 2 * w * vel[i];
          vel[i] += a * dt;
          st.c[i] += vel[i] * dt;
        }
        last = time;
        draw(time);
      }
      if (st.animate !== 'none' && !reduced()) raf = requestAnimationFrame(loop);
    }
    function kick() {
      if (!raf) raf = requestAnimationFrame(loop);
    }
    const io = new IntersectionObserver((e) => {
      visible = e[0].isIntersecting;
      if (visible) kick();
    });
    if (observed) io.observe(canvas);
    const onVis = () => kick();
    document.addEventListener('visibilitychange', onVis);
    const ro = new ResizeObserver(() => {
      size();
      draw(performance.now());
    });
    if (observed) {
      ro.observe(canvas);
      new MutationObserver(() => draw(performance.now())).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
      draw(performance.now());
      kick();
    }
    return {
      canvas,
      renderTo(s, w, h) {
        // the still renderer is shared: clear look options a previous still set
        for (const k of ['material', 'spread', 'crisp', 'aa', 'relief', 'glow', 'shift', 'inside', 'palette']) st[k] = undefined;
        Object.assign(st, s);
        canvas.width = w;
        canvas.height = h;
        st.resolution = 0;
        draw(performance.now());
      },
      set(patch) {
        if (patch.target) {
          target = patch.target;
          delete patch.target;
          if (reduced()) st.c = target.slice();
        }
        Object.assign(st, patch);
        draw(performance.now());
        kick();
      },
      follow(tx, ty) {
        // pointer -> c on the circle 0.7885·e^{iθ}, radius 0.75–0.8 by height
        const th = tx * Math.PI * 2;
        const r = 0.75 + 0.05 * ty;
        target = [r * Math.cos(th), r * Math.sin(th)];
        if (reduced()) {
          st.c = target.slice();
          draw(performance.now());
        }
        kick();
      },
      draw: () => draw(performance.now()),
      get state() {
        return st;
      },
      // Fly the camera: zoom out, pan, zoom in, eased in log-zoom space (van Wijk & Nuij style arc).
      flyTo(center, zoom, ms = 2400, done) {
        cancelAnimationFrame(fly);
        const c0 = st.center.slice();
        const z0 = Math.log(st.zoom);
        const z1 = Math.log(zoom);
        const dist = Math.hypot(center[0] - c0[0], center[1] - c0[1]);
        const lift = Math.max(0, Math.log(1 + dist * Math.max(st.zoom, zoom)) * 0.9);
        if (reduced()) ms = 1;
        const t0f = performance.now();
        const step = (now) => {
          const k = Math.min(1, (now - t0f) / ms);
          const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
          // pan in screen-relative terms so the move feels even at every depth
          const pz = z0 + (z1 - z0) * e - lift * Math.sin(Math.PI * e);
          st.zoom = Math.exp(pz);
          st.center = [c0[0] + (center[0] - c0[0]) * e, c0[1] + (center[1] - c0[1]) * e];
          draw(now);
          if (k < 1) fly = requestAnimationFrame(step);
          else if (done) done();
        };
        fly = requestAnimationFrame(step);
      },
      destroy() {
        cancelAnimationFrame(fly);
        cancelAnimationFrame(raf);
        io.disconnect();
        ro.disconnect();
        document.removeEventListener('visibilitychange', onVis);
      },
    };
  }

  // Theme: stored choice or the device.
  const stored = (() => {
    try {
      return localStorage.getItem('iterra.theme');
    } catch {
      return null;
    }
  })();
  document.documentElement.classList.toggle('dark', stored ? stored === 'dark' : true); // dark by default
  window.iterraToggleTheme = () => {
    const d = !document.documentElement.classList.contains('dark');
    document.documentElement.classList.toggle('dark', d);
    try {
      localStorage.setItem('iterra.theme', d ? 'dark' : 'light');
    } catch {}
  };
  window.createFractal = createFractal;
})();
