/**
 * GLSL ES 3.00 for the WebGL2 escape renderer. Every rule mirrors the CPU
 * reference kernel (render/cpu/escape-kernel.ts); render-parity.spec.ts holds
 * them to ≤ 2 % differing pixels.
 */

/** A full-screen triangle from gl_VertexID; no vertex buffers. */
export const FULLSCREEN_VS = `#version 300 es
void main() {
  vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2));
  gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
}`;

export const ESCAPE_FS = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 u_center;
uniform float u_scale;
uniform float u_rot;
uniform vec2 u_res;
uniform int u_maxIter;
uniform float u_bailout2;
uniform vec2 u_juliaC;
uniform int u_mode;     // 0 Mandelbrot, 1 Julia
uniform int u_variant;  // 0 mandelbrot, 1 burningShip, 2 tricorn
uniform int u_power;    // 2..8
uniform float u_density;
uniform float u_offset;
uniform int u_shading;  // 0 smooth, 1 banded
uniform int u_trap;     // 0 none, 1 point, 2 cross, 3 circle
uniform int u_de;
uniform vec3 u_interior;
uniform sampler2D u_palette; // 1024×1 RGBA8

out vec4 outColor;

vec2 cmul(vec2 a, vec2 b) { return vec2(a.x * b.x - a.y * b.y, a.x * b.y + a.y * b.x); }

vec2 cpow(vec2 w) {
  vec2 r = w;
  for (int k = 1; k < 8; k++) {
    if (k >= u_power) break;
    r = cmul(r, w);
  }
  return r;
}

vec3 lut(float t) {
  int i = clamp(int(floor(t * 1024.0)), 0, 1023);
  return texelFetch(u_palette, ivec2(i, 0), 0).rgb;
}

void main() {
  // Row 0 is the top, like the CPU kernel: pixel centre offsets from the frame centre.
  vec2 d = vec2((gl_FragCoord.x - 0.5 * u_res.x) * u_scale, (gl_FragCoord.y - 0.5 * u_res.y) * u_scale);
  float cs = cos(u_rot);
  float sn = sin(u_rot);
  vec2 p = u_center + vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs);

  bool julia = u_mode == 1;
  vec2 z = julia ? p : vec2(0.0);
  vec2 c = julia ? u_juliaC : p;
  vec2 dz = julia ? vec2(1.0, 0.0) : vec2(0.0);
  float minD = 1e30;
  int n = 0;
  bool escaped = false;
  float pw = float(u_power);

  if (u_variant == 0 && u_power == 2 && !julia) {
    float xq = p.x - 0.25;
    float q = xq * xq + p.y * p.y;
    if (q * (q + xq) <= 0.25 * p.y * p.y || (p.x + 1.0) * (p.x + 1.0) + p.y * p.y <= 0.0625) n = u_maxIter;
  }

  for (int i = 0; i < 1000000; i++) {
    if (n >= u_maxIter) break;
    vec2 w = z;
    if (u_variant == 1) w = abs(w);
    else if (u_variant == 2) w.y = -w.y;
    if (u_de == 1) {
      vec2 q = vec2(1.0, 0.0);
      for (int k = 1; k < 8; k++) {
        if (k >= u_power) break;
        q = cmul(q, w);
      }
      dz = pw * cmul(q, dz) + (julia ? vec2(0.0) : vec2(1.0, 0.0));
    }
    z = (u_power == 2 ? vec2(w.x * w.x - w.y * w.y, 2.0 * w.x * w.y) : cpow(w)) + c;
    n++;
    float m = dot(z, z);
    if (u_trap != 0) {
      float r = sqrt(m);
      float dist = u_trap == 1 ? r : u_trap == 2 ? min(abs(z.x), abs(z.y)) : abs(r - 1.0);
      minD = min(minD, dist);
    }
    if (!(m <= u_bailout2)) { escaped = true; break; }
  }

  if (!escaped) {
    outColor = vec4(u_interior, 1.0);
    return;
  }

  float t;
  if (u_trap != 0) {
    t = fract(sqrt(minD) * u_density + u_offset);
  } else {
    float s = float(n);
    if (u_shading == 0) {
      float lz = log(length(z));
      if (lz > 0.0 && !isinf(lz) && !isnan(lz)) {
        float v = s + 1.0 - log(lz / log(max(sqrt(u_bailout2), 1.000001))) / log(pw);
        s = clamp(v, s, s + 1.0 - 1.1920929e-7 * s);
      }
    }
    t = fract(s * u_density / 100.0 + u_offset);
  }
  vec3 col = lut(t);
  if (u_de == 1) {
    float r = length(z);
    float de = 0.5 * r * log(r) / length(dz);
    if (!isinf(de) && !isnan(de)) col *= 0.25 + 0.75 * sqrt(clamp(de / (2.0 * u_scale), 0.0, 1.0));
  }
  outColor = vec4(col, 1.0);
}`;

/**
 * Resamples the internal frame onto the canvas, mirroring the CPU's resample():
 * ratio < 1 repeats each sample over a block, ratio 2 averages a 2×2 group.
 * Rows are counted from the top in both textures.
 */
export const BLIT_FS = `#version 300 es
precision highp float;
uniform sampler2D u_src;
uniform vec2 u_res;     // canvas size
uniform vec2 u_srcRes;  // internal frame size
uniform float u_ratio;
out vec4 outColor;
vec4 at(ivec2 topLeft) {
  ivec2 s = ivec2(u_srcRes);
  ivec2 p = clamp(topLeft, ivec2(0), s - 1);
  return texelFetch(u_src, ivec2(p.x, s.y - 1 - p.y), 0);
}
void main() {
  ivec2 px = ivec2(int(gl_FragCoord.x), int(u_res.y - gl_FragCoord.y));
  if (u_ratio > 1.5) {
    ivec2 b = px * 2;
    outColor = (at(b) + at(b + ivec2(1, 0)) + at(b + ivec2(0, 1)) + at(b + ivec2(1, 1))) * 0.25;
  } else {
    outColor = at(ivec2(floor(vec2(px) * u_ratio)));
  }
}`;
