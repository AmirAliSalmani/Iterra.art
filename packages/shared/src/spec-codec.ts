/**
 * Share codec: FractalSpec ⇄ `1.<base64url(deflate-raw(JSON of the fields that differ from the defaults))>`.
 * Lives in the URL hash so links work without the API. Decoding is hostile-input
 * safe: it never throws, caps both the encoded length and the inflated size, and
 * repairs out-of-range values through parseSpec instead of rejecting them.
 */
import { defaultSpec, parseSpec, type FractalSpec } from './spec';

export const MAX_ENCODED = 8192;
export const MAX_INFLATED = 256 * 1024;
const PREFIX = '1.';
const B64URL = /^[A-Za-z0-9_-]*$/;

export type DecodeFailure = 'empty' | 'too-long' | 'bad-encoding' | 'bad-json' | 'invalid';
export type DecodeResult = { ok: true; spec: FractalSpec; repaired: boolean } | { ok: false; reason: DecodeFailure };

function toBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(s: string): Uint8Array | null {
  if (!B64URL.test(s) || s.length % 4 === 1) return null;
  try {
    const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/'));
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  } catch {
    return null;
  }
}

async function deflate(text: string): Promise<Uint8Array> {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** Inflates at most MAX_INFLATED bytes; returns 'too-long' past that and null on corrupt data. */
async function inflate(bytes: Uint8Array): Promise<string | 'too-long' | null> {
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(bytes as Uint8Array<ArrayBuffer>).catch(() => {});
  writer.close().catch(() => {});
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_INFLATED) {
        reader.cancel().catch(() => {});
        return 'too-long';
      }
      chunks.push(value);
    }
  } catch {
    return null;
  }
  const all = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    all.set(c, at);
    at += c.byteLength;
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(all);
  } catch {
    return null;
  }
}

type Json = string | number | boolean | null | Json[] | { [k: string]: Json };
const isObj = (x: unknown): x is Record<string, Json> => typeof x === 'object' && x !== null && !Array.isArray(x);
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

/** The defaults a spec is diffed against: its family's (and kind's) defaultSpec. */
function baseFor(spec: { family?: unknown; kind?: unknown }): Record<string, Json> | null {
  if (spec.family === 'escape') return defaultSpec('escape') as unknown as Record<string, Json>;
  if (spec.family === 'geometric')
    try {
      return defaultSpec('geometric', spec.kind as never) as unknown as Record<string, Json>;
    } catch {
      return null;
    }
  return null;
}

/** Keeps only what differs from the defaults, one object level deep; v, family and kind always stay. */
function diff(spec: Record<string, Json>, base: Record<string, Json>): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const [k, v] of Object.entries(spec)) {
    if (k === 'v' || k === 'family' || k === 'kind') out[k] = v;
    else if (isObj(v) && isObj(base[k])) {
      const inner = Object.fromEntries(
        Object.entries(v).filter(([ik, iv]) => !same(iv, (base[k] as Record<string, Json>)[ik])),
      );
      if (Object.keys(inner).length) out[k] = inner;
    } else if (!same(v, base[k])) out[k] = v;
  }
  return out;
}

function merge(delta: Record<string, unknown>, base: Record<string, Json>): Record<string, unknown> {
  const out: Record<string, unknown> = { ...base };
  for (const [k, v] of Object.entries(delta)) out[k] = isObj(v) && isObj(base[k]) ? { ...base[k], ...v } : v;
  return out;
}

export async function encodeSpec(spec: FractalSpec): Promise<string> {
  const plain = JSON.parse(JSON.stringify(spec)) as Record<string, Json>;
  const base = baseFor(plain);
  return PREFIX + toBase64Url(await deflate(JSON.stringify(base ? diff(plain, base) : plain)));
}

export async function decodeSpec(input: string): Promise<DecodeResult> {
  const fail = (reason: DecodeFailure): DecodeResult => ({ ok: false, reason });
  try {
    if (typeof input !== 'string' || input === '' || input === PREFIX) return fail('empty');
    if (input.length > MAX_ENCODED) return fail('too-long');
    if (!input.startsWith(PREFIX)) return fail('bad-encoding');
    const bytes = fromBase64Url(input.slice(PREFIX.length));
    if (!bytes || bytes.length === 0) return fail('bad-encoding');
    const text = await inflate(bytes);
    if (text === 'too-long') return fail('too-long');
    if (text === null) return fail('bad-encoding');
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch {
      return fail('bad-json');
    }
    const base = isObj(data) ? baseFor(data) : null;
    const parsed = parseSpec(base ? merge(data as Record<string, unknown>, base) : data);
    return parsed.ok ? { ok: true, spec: parsed.spec, repaired: parsed.repaired } : fail('invalid');
  } catch {
    return fail('bad-encoding');
  }
}
