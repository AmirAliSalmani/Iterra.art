/**
 * Minimal L-system: parallel rewriting and a turtle that turns the result into line segments.
 * Internal to the engine in v1 (backs Koch and Dragon); not exposed to users.
 */
export type Rules = Readonly<Record<string, string>>;

/** Apply every rule to every symbol at once, `depth` times. Symbols without a rule are copied. */
export function expand(axiom: string, rules: Rules, depth: number): string {
  let s = axiom;
  for (let d = 0; d < depth; d++) {
    let next = '';
    for (const ch of s) next += rules[ch] ?? ch;
    s = next;
  }
  return s;
}

export interface TurtleOptions {
  step?: number;
  x?: number;
  y?: number;
  headingDeg?: number;
  /** Extra turn symbols, in degrees (positive turns left). */
  turns?: Readonly<Record<string, number>>;
}

/**
 * Walk `program`: F draws a segment of length `step`, + turns left and - turns right by `angleDeg`.
 * Returns segments as x1, y1, x2, y2.
 */
export function turtle(program: string, angleDeg: number, opts: TurtleOptions = {}): Float32Array {
  const { step = 1, turns = {} } = opts;
  let x = opts.x ?? 0;
  let y = opts.y ?? 0;
  let h = ((opts.headingDeg ?? 0) * Math.PI) / 180;
  const a = (angleDeg * Math.PI) / 180;
  let n = 0;
  for (const ch of program) if (ch === 'F') n++;
  const out = new Float32Array(n * 4);
  let i = 0;
  for (const ch of program) {
    if (ch === 'F') {
      const nx = x + step * Math.cos(h);
      const ny = y + step * Math.sin(h);
      out[i++] = x;
      out[i++] = y;
      out[i++] = nx;
      out[i++] = ny;
      x = nx;
      y = ny;
    } else if (ch === '+') h += a;
    else if (ch === '-') h -= a;
    else if (turns[ch] !== undefined) h += (turns[ch] * Math.PI) / 180;
  }
  return out;
}
