import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Parses the design tokens and checks every text/background pair the design
// system names against WCAG 2.2 AA (4.5:1 for text, 3:1 for UI boundaries).
const css = readFileSync(new URL('./tokens.css', import.meta.url), 'utf8');

function block(selector: string): Record<string, string> {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`no block ${selector}`);
  const body = css.slice(start, css.indexOf('}', start));
  const out: Record<string, string> = {};
  for (const m of body.matchAll(/--([\w-]+):\s*([^;]+);/g)) out[m[1]!] = m[2]!.trim();
  return out;
}

function oklchToLinear(l: number, c: number, hDeg: number): [number, number, number] {
  const h = (hDeg * Math.PI) / 180;
  const a = c * Math.cos(h);
  const b = c * Math.sin(h);
  const l_ = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const clamp = (x: number) => Math.min(1, Math.max(0, x));
  return [
    clamp(4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_),
    clamp(-1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_),
    clamp(-0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_),
  ];
}

function luminance(value: string): number {
  const m = value.match(/^oklch\(\s*([\d.]+)\s+([\d.]+)\s+([\d.]+)\s*\)$/);
  if (!m) throw new Error(`token is not a plain oklch(): ${value}`);
  const [r, g, b] = oklchToLinear(Number(m[1]), Number(m[2]), Number(m[3]));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(fg: string, bg: string): number {
  const [hi, lo] = [luminance(fg), luminance(bg)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

const TEXT_PAIRS: [string, string][] = [
  ['ink', 'paper'],
  ['ink-soft', 'paper'],
  ['ink', 'surface-solid'],
  ['ink-soft', 'surface-solid'],
  ['accent', 'paper'],
  ['accent', 'surface-solid'],
  ['on-accent', 'accent'],
  ['on-gold', 'gold'],
  ['teal-text', 'paper'],
  ['danger', 'paper'],
];
const UI_PAIRS: [string, string][] = [
  ['line-strong', 'paper'],
  ['focus', 'paper'],
  ['focus', 'surface-solid'],
];

for (const theme of [':root', ':root.dark']) {
  describe(`tokens ${theme}`, () => {
    const t = block(theme);
    it.each(TEXT_PAIRS)('%s on %s is at least 4.5:1', (fg, bg) => {
      expect(t[fg], fg).toBeDefined();
      expect(t[bg], bg).toBeDefined();
      expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(4.5);
    });
    it.each(UI_PAIRS)('%s on %s is at least 3:1', (fg, bg) => {
      expect(contrast(t[fg]!, t[bg]!)).toBeGreaterThanOrEqual(3);
    });
  });
}

describe('motion tokens', () => {
  it('match the design brief', () => {
    const t = block(':root');
    expect(t['dur-slow']).toBe('1.2s');
    expect(t['dur-base']).toBe('0.35s');
    expect(t['ease']).toBe('cubic-bezier(0.22, 1, 0.36, 1)');
  });
});

describe('type tokens', () => {
  it('use Bricolage Grotesque for display and body (owner pick, round 2)', () => {
    const t = block(':root');
    expect(t['font-display']).toMatch(/^'Bricolage Grotesque'/);
    expect(t['font-body']).toMatch(/^'Bricolage Grotesque'/);
    expect(css).toMatch(/@font-face\s*{[^}]*font-family: 'Bricolage Grotesque'[^}]*bricolage-grotesque[^}]*\.woff2/);
    expect(css).not.toMatch(/Fraunces|'Inter'/);
  });
});
