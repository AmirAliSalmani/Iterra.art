// Exact decimal-string arithmetic for view centres. Deep zooms need more digits
// than a double holds, so centres stay strings and only the small per-gesture
// offsets (which are doubles at the current scale) are added to them exactly.

interface Dec {
  m: bigint; // value = m · 10^e
  e: number;
}

function parse(s: string): Dec {
  const [num = '0', expPart = '0'] = s.trim().toLowerCase().split('e');
  const neg = num.startsWith('-');
  const body = num.replace(/^[-+]/, '');
  const [int = '0', frac = ''] = body.split('.');
  const m = BigInt((int || '0') + frac);
  return { m: neg ? -m : m, e: Number(expPart) - frac.length };
}

const TEN = 10n;
const pow10 = (n: number): bigint => TEN ** BigInt(n);

function align(a: Dec, b: Dec): [bigint, bigint, number] {
  const e = Math.min(a.e, b.e);
  return [a.m * pow10(a.e - e), b.m * pow10(b.e - e), e];
}

function format({ m, e }: Dec): string {
  const neg = m < 0n;
  let digits = (neg ? -m : m).toString();
  let out: string;
  if (e >= 0) out = digits + '0'.repeat(e);
  else {
    const k = -e;
    digits = digits.padStart(k + 1, '0');
    const int = digits.slice(0, digits.length - k);
    const frac = digits.slice(digits.length - k).replace(/0+$/, '');
    out = frac ? `${int}.${frac}` : int;
  }
  return neg && /[1-9]/.test(out) ? '-' + out : out;
}

/** Round half away from zero to at most `digits` fractional digits. */
function round(d: Dec, digits: number): Dec {
  if (-d.e <= digits) return d;
  const drop = pow10(-d.e - digits);
  const neg = d.m < 0n;
  const a = neg ? -d.m : d.m;
  let q = a / drop;
  if ((a % drop) * 2n >= drop) q += 1n;
  return { m: neg ? -q : q, e: -digits };
}

/**
 * a + delta·10^shift, exact, rounded to `digits` fractional digits; returns a plain
 * decimal string. `shift` lets a caller add offsets far below a double's range (1e-400).
 */
export function addDecimal(a: string, delta: number, digits: number, shift = 0): string {
  const x = parse(a);
  if (delta === 0 || !Number.isFinite(delta)) return format(round(x, digits));
  const d = parse(delta.toExponential(16));
  d.e += shift;
  const [p, q, e] = align(x, d);
  return format(round({ m: p + q, e }, digits));
}

/** a − b, exact. */
export function subDecimal(a: string, b: string): string {
  const [p, q, e] = align(parse(a), parse(b));
  return format({ m: p - q, e });
}

export function compareDecimal(a: string, b: string): -1 | 0 | 1 {
  const [p, q] = align(parse(a), parse(b));
  return p < q ? -1 : p > q ? 1 : 0;
}

/** Number of digits after the point once any exponent is applied. */
export function fracDigits(a: string): number {
  return Math.max(0, -parse(a).e);
}

export const decimalToNumber = (a: string): number => Number(a);
