import { describe, expect, it } from 'vitest';
import { addDecimal, compareDecimal, decimalToNumber, fracDigits, subDecimal } from './decimal.ts';

describe('decimal strings', () => {
  it('adds a double to a long decimal without losing its digits', () => {
    const a = '-0.743643887037158704752191506114774418905271063695102917';
    expect(addDecimal(a, 0, 60)).toBe(a);
    expect(addDecimal('1', 0.5, 10)).toBe('1.5');
    expect(addDecimal('-0.75', 0.25, 10)).toBe('-0.5');
  });
  it('rounds to the requested fractional digits', () => {
    expect(addDecimal('0.123456', 0, 3)).toBe('0.123');
    expect(addDecimal('0.1235', 0, 3)).toBe('0.124');
    expect(addDecimal('-0.1235', 0, 3)).toBe('-0.124');
  });
  it('adds offsets far below the range of a double', () => {
    expect(addDecimal('0', 2.5, 402, -400)).toBe('0.' + '0'.repeat(399) + '25');
  });
  it('accepts exponent notation and returns plain decimals', () => {
    expect(addDecimal('1e-3', 0, 10)).toBe('0.001');
    expect(addDecimal('2.5e2', 1, 10)).toBe('251');
  });
  it('subtracts exactly and compares', () => {
    expect(subDecimal('0.3', '0.1')).toBe('0.2');
    expect(subDecimal('1', '1.000000000000000000000000000001')).toBe('-0.000000000000000000000000000001');
    expect(compareDecimal('0.10', '0.1')).toBe(0);
    expect(compareDecimal('-2', '1')).toBe(-1);
  });
  it('counts fractional digits and converts to a number', () => {
    expect(fracDigits('-0.75')).toBe(2);
    expect(fracDigits('12')).toBe(0);
    expect(fracDigits('1.5e-3')).toBe(4);
    expect(decimalToNumber('-0.75')).toBe(-0.75);
  });
});
