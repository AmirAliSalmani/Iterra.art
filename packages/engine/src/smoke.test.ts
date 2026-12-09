import { describe, expect, it } from 'vitest';
import { ENGINE_VERSION } from './index.ts';

describe('engine', () => {
  it('exposes a semantic version', () => {
    expect(ENGINE_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
  });
});
