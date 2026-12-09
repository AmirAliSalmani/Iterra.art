import { describe, expect, it } from 'vitest';
import { t } from './t.ts';

describe('t', () => {
  it('returns the English string for a dotted key', () => {
    expect(t('nav.learn')).toBe('Learn');
  });
  it('fills {placeholders} from vars', () => {
    expect(t('test.greeting', { name: 'Ada', n: 3 })).toBe('Hello Ada, you have 3 dives.');
  });
  it('leaves unknown placeholders visible so they are caught in review', () => {
    expect(t('test.greeting', { name: 'Ada' })).toBe('Hello Ada, you have {n} dives.');
  });
  it('throws on a missing key so copy never silently disappears', () => {
    expect(() => t('nope.missing')).toThrow(/nope\.missing/);
  });
});
