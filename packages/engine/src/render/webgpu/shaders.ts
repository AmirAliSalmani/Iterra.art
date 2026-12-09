/**
 * WGSL for the WebGPU escape renderer. Same rules as the CPU reference kernel and
 * the WebGL2 shader; render-parity.spec.ts holds all three together.
 *
 * Uniform buffer (96 bytes, packed by uniform-layout.ts):
 *   offset  0 center   vec2f      offset 44 maxIter u32
 *   offset  8 res      vec2f      offset 48 mode    u32 (0 Mandelbrot, 1 Julia)
 *   offset 16 juliaC   vec2f      offset 52 variant u32 (0 mandelbrot, 1 burningShip, 2 tricorn)
 *   offset 24 scale    f32        offset 56 power   u32 (2..8)
 *   offset 28 rot      f32        offset 60 shading u32 (0 smooth, 1 banded)
 *   offset 32 bailout2 f32        offset 64 trap    u32 (0 none, 1 point, 2 cross, 3 circle)
 *   offset 36 density  f32        offset 68 de      u32
 *   offset 40 offset   f32        offset 72 padding, 80 interior vec3f, 92 padding
 */

const STRUCT = /* wgsl */ `
struct U {
  center: vec2f, res: vec2f, juliaC: vec2f,
  scale: f32, rot: f32, bailout2: f32, density: f32, offset: f32,
  maxIter: u32, mode: u32, variant: u32, power: u32, shading: u32, trap: u32, de: u32,
  pad0: u32, pad1: u32,
  interior: vec3f,
};`;

const FULLSCREEN = /* wgsl */ `
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const ESCAPE_WGSL = /* wgsl */ `
${STRUCT}
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var palette: texture_2d<f32>;
${FULLSCREEN}

fn cmul(a: vec2f, b: vec2f) -> vec2f { return vec2f(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }

fn cpow(w: vec2f) -> vec2f {
  var r = w;
  for (var k = 1u; k < u.power; k++) { r = cmul(r, w); }
  return r;
}

fn finite(x: f32) -> bool { return x == x && abs(x) <= 3.4e38; }

fn lut(t: f32) -> vec3f {
  let i = clamp(i32(floor(t * 1024.0)), 0, 1023);
  return textureLoad(palette, vec2i(i, 0), 0).rgb;
}

@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  // pos is the pixel centre with row 0 at the top, like the CPU kernel.
  let d = vec2f((pos.x - 0.5 * u.res.x) * u.scale, -(pos.y - 0.5 * u.res.y) * u.scale);
  let cs = cos(u.rot);
  let sn = sin(u.rot);
  let p = u.center + vec2f(d.x * cs - d.y * sn, d.x * sn + d.y * cs);

  let julia = u.mode == 1u;
  var z = select(vec2f(0.0), p, julia);
  let c = select(p, u.juliaC, julia);
  var dz = select(vec2f(0.0), vec2f(1.0, 0.0), julia);
  var minD = 1e30;
  var n = 0u;
  var escaped = false;
  let pw = f32(u.power);

  if (u.variant == 0u && u.power == 2u && !julia) {
    let xq = p.x - 0.25;
    let q = xq * xq + p.y * p.y;
    if (q * (q + xq) <= 0.25 * p.y * p.y || (p.x + 1.0) * (p.x + 1.0) + p.y * p.y <= 0.0625) { n = u.maxIter; }
  }

  loop {
    if (n >= u.maxIter) { break; }
    var w = z;
    if (u.variant == 1u) { w = abs(w); } else if (u.variant == 2u) { w.y = -w.y; }
    if (u.de == 1u) {
      var q = vec2f(1.0, 0.0);
      for (var k = 1u; k < u.power; k++) { q = cmul(q, w); }
      dz = pw * cmul(q, dz) + select(vec2f(1.0, 0.0), vec2f(0.0), julia);
    }
    if (u.power == 2u) { z = vec2f(w.x * w.x - w.y * w.y, 2.0 * w.x * w.y) + c; } else { z = cpow(w) + c; }
    n++;
    let m = dot(z, z);
    if (u.trap != 0u) {
      let r = sqrt(m);
      var dist = abs(r - 1.0);
      if (u.trap == 1u) { dist = r; } else if (u.trap == 2u) { dist = min(abs(z.x), abs(z.y)); }
      minD = min(minD, dist);
    }
    if (!(m <= u.bailout2)) { escaped = true; break; }
  }

  if (!escaped) { return vec4f(u.interior, 1.0); }

  var t: f32;
  if (u.trap != 0u) {
    t = fract(sqrt(minD) * u.density + u.offset);
  } else {
    var s = f32(n);
    if (u.shading == 0u) {
      let lz = log(length(z));
      if (lz > 0.0 && finite(lz)) {
        let v = s + 1.0 - log(lz / log(max(sqrt(u.bailout2), 1.000001))) / log(pw);
        s = clamp(v, s, s + 1.0 - 1.1920929e-7 * s);
      }
    }
    t = fract(s * u.density / 100.0 + u.offset);
  }
  var col = lut(t);
  if (u.de == 1u) {
    let r = length(z);
    let de = 0.5 * r * log(r) / length(dz);
    if (finite(de)) { col *= 0.25 + 0.75 * sqrt(clamp(de / (2.0 * u.scale), 0.0, 1.0)); }
  }
  return vec4f(col, 1.0);
}`;

/**
 * Resamples the internal frame onto the present texture, mirroring the CPU's
 * resample(): ratio < 1 repeats each sample over a block, ratio 2 averages 2×2.
 */
export const BLIT_WGSL = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<uniform> ratio: vec4f; // x = samples per pixel
${FULLSCREEN}
fn at(p: vec2i) -> vec4f {
  return textureLoad(src, clamp(p, vec2i(0), vec2i(textureDimensions(src)) - 1), 0);
}
@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let px = vec2i(floor(pos.xy));
  if (ratio.x > 1.5) {
    let b = px * 2;
    return (at(b) + at(b + vec2i(1, 0)) + at(b + vec2i(0, 1)) + at(b + vec2i(1, 1))) * 0.25;
  }
  return at(vec2i(floor(vec2f(px) * ratio.x)));
}`;
