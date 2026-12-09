import { describe, expect, it } from 'vitest';
import { decodeSpec, encodeSpec, MAX_ENCODED, MAX_INFLATED } from './spec-codec';
import { PRESETS } from './presets';
import { defaultSpec } from './spec';

/** Raw deflate + base64url, so fixtures can wrap payloads the encoder would never produce. */
async function pack(text: string): Promise<string> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return '1.' + btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

describe('encodeSpec / decodeSpec', () => {
  it.each(PRESETS.map((p) => [p.id, p.spec] as const))('round-trips preset %s exactly', async (_id, spec) => {
    const out = await decodeSpec(await encodeSpec(spec));
    expect(out).toEqual({ ok: true, spec, repaired: false });
  });

  it('keeps the default spec short enough for a chat message', async () => {
    const s = await encodeSpec(defaultSpec('escape'));
    expect(s.startsWith('1.')).toBe(true);
    expect(s).toMatch(/^1\.[A-Za-z0-9_-]+$/);
    expect(s.length).toBeLessThan(300);
  });

  it('reports a repaired spec instead of rejecting it', async () => {
    const spec = { ...defaultSpec('escape'), maxIter: 9e9 };
    const out = await decodeSpec(await pack(JSON.stringify(spec)));
    expect(out).toMatchObject({ ok: true, repaired: true, spec: { maxIter: 1_000_000 } });
  });
});

describe('decodeSpec on hostile input never throws', () => {
  const cases: [string, () => Promise<string> | string, string][] = [
    ['empty string', () => '', 'empty'],
    ['only the prefix', () => '1.', 'empty'],
    ['9 000 characters', () => '1.' + 'A'.repeat(9000), 'too-long'],
    ['characters outside base64url', () => '1.@@@', 'bad-encoding'],
    ['an unknown prefix', () => '7.AAAA', 'bad-encoding'],
    ['no prefix', () => 'AAAA', 'bad-encoding'],
    ['a truncated link', async () => (await encodeSpec(PRESETS[1]!.spec)).slice(0, 20), 'bad-encoding'],
    ['a zip bomb', () => pack(' '.repeat(4 * 1024 * 1024)), 'too-long'],
    ['text that is not JSON', () => pack('not json at all'), 'bad-json'],
    ['a bare JSON number', () => pack('42'), 'invalid'],
    ['JSON null', () => pack('null'), 'invalid'],
    ['an object of the wrong shape', () => pack('{"family":"plasma"}'), 'invalid'],
    ['a future schema version', () => pack(JSON.stringify({ ...defaultSpec('escape'), v: 2 })), 'invalid'],
  ];

  it.each(cases)('%s → %s', async (_name, make, reason) => {
    const input = await make();
    await expect(decodeSpec(input)).resolves.toEqual({ ok: false, reason });
  });

  it('caps the inputs at the documented sizes', () => {
    expect(MAX_ENCODED).toBe(8192);
    expect(MAX_INFLATED).toBe(256 * 1024);
  });

  it('the zip bomb fixture is small enough to pass the length check', async () => {
    expect((await pack(' '.repeat(4 * 1024 * 1024))).length).toBeLessThan(MAX_ENCODED);
  });
});
