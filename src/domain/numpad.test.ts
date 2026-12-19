import { describe, expect, it } from 'vitest';
import { applyPadKey, padKeyFromKeyboard } from './numpad';

describe('number pad', () => {
  it('types digits and deletes', () => {
    expect(applyPadKey('3', '5', false)).toBe('35');
    expect(applyPadKey('35', 'back', false)).toBe('3');
    expect(applyPadKey('0', '7', false)).toBe('7');
  });

  it('replaces a prefilled value on the first key', () => {
    expect(applyPadKey('7', '6', true)).toBe('6');
    expect(applyPadKey('7.5', 'back', true)).toBe('');
    expect(applyPadKey('80', '.', true, { decimal: true })).toBe('0.');
  });

  it('allows one point only where decimals are allowed, with a limit', () => {
    expect(applyPadKey('5', '.', false)).toBe('5');
    expect(applyPadKey('5', '.', false, { decimal: true })).toBe('5.');
    expect(applyPadKey('5.2', '.', false, { decimal: true })).toBe('5.2');
    expect(applyPadKey('5.25', '1', false, { decimal: true })).toBe('5.25');
    expect(applyPadKey('78.4', '1', false, { decimal: true, maxDecimals: 1 })).toBe('78.4');
  });

  it('limits the number of digits', () => {
    expect(applyPadKey('59', '1', false, { maxDigits: 2 })).toBe('59');
  });

  it('reads the computer keyboard', () => {
    expect([padKeyFromKeyboard('4'), padKeyFromKeyboard(','), padKeyFromKeyboard('Backspace'), padKeyFromKeyboard('a')]).toEqual(['4', '.', 'back', null]);
  });
});
