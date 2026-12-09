/// <reference types="node" />
import { readFileSync } from 'node:fs';
import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import { describe, expect, it } from 'vitest';
import { GOLDEN_CASES, GOLDEN_SIZE } from '../../../tests/golden-cases.ts';
import { viewToViewport } from '../../core/viewport.ts';
import { renderEscapeRGBA } from './escape-kernel.ts';

const dir = new URL('../../../tests/fixtures/golden/', import.meta.url);

describe('golden images (128², ≤ 0.5 % mismatch)', () => {
  it.each(Object.entries(GOLDEN_CASES))('%s', (name, spec) => {
    const vp = viewToViewport(spec.view, GOLDEN_SIZE, GOLDEN_SIZE);
    const out = new Uint8ClampedArray(GOLDEN_SIZE * GOLDEN_SIZE * 4);
    renderEscapeRGBA(spec, vp, 0, GOLDEN_SIZE, out);
    const golden = PNG.sync.read(readFileSync(new URL(`${name}.png`, dir)));
    expect([golden.width, golden.height]).toEqual([GOLDEN_SIZE, GOLDEN_SIZE]);
    const diff = pixelmatch(out, golden.data, undefined, GOLDEN_SIZE, GOLDEN_SIZE, { threshold: 0.1 });
    expect(diff / (GOLDEN_SIZE * GOLDEN_SIZE)).toBeLessThanOrEqual(0.005);
  });
});
