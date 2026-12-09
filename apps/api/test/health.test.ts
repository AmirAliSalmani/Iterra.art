import { SELF } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';

describe('api', () => {
  it('answers GET /api/health with ok', async () => {
    const res = await SELF.fetch('https://iterra.art/api/health');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });
});
