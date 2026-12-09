import { describe, expect, it } from 'vitest';
import type { ViewState } from '@iterra/shared';
import { requiredPrecision } from './precision.ts';

const view = (zoom: string, cx = '-0.75', cy = '0'): ViewState => ({ cx, cy, zoom, rotationDeg: 0 });

describe('requiredPrecision at 1000 px', () => {
  it.each([
    ['1', 'f32'],
    ['1e4', 'f32'],
    ['1e5', 'df64'],
    ['1e7', 'df64'],
    ['1e12', 'df64'],
    ['1e14', 'perturbation'],
    ['1e300', 'perturbation'],
    ['1e5000', 'perturbation'],
  ] as const)('zoom %s → %s', (zoom, expected) => {
    expect(requiredPrecision(view(zoom), 1000)).toBe(expected);
  });

  it('needs more precision far from the origin, where float spacing is coarser', () => {
    expect(requiredPrecision(view('1e4', '-0.75'), 1000)).toBe('f32');
    expect(requiredPrecision(view('1e4', '-1.9999'), 1000)).toBe('df64');
  });

  it('accepts long decimal centres and taller canvases', () => {
    const c = '-0.743643887037158704752191506114774';
    expect(requiredPrecision(view('3e3', c), 1000)).toBe('f32');
    expect(requiredPrecision(view('3e3', c), 8000)).toBe('df64');
  });
});
