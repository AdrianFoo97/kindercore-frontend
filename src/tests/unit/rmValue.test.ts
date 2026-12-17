import { describe, it, expect } from 'vitest';
import { RM_VALUE_MAX, rmValueProblem, rmValueUnfinished } from '../../api/points.js';
import { formatMoney } from '../../utils/money.js';

// A reward's RM value in Settings (points-rewards.md BR-PTS-26): the form says what's wrong with what HR typed and keeps
// Save off, rather than failing on save — and never changes the text. rmValueUnfinished tells "still being typed" (grey,
// not an error) from a real mistake (red). The server's own copy of the rule is backend points.logic isRmValue; the two
// are checked against each other by the backend's rmValue.parity test.

describe('A reward’s RM value — what’s wrong with what was typed', () => {
  it('takes RM 0 or more, whole or with 1 or 2 decimals — spaces around it are fine', () => {
    for (const text of ['0', '0.00', '15', '15.5', '15.50', '1200', '99999999.99', ' 42.10 ']) expect(rmValueProblem(text), text).toBeNull();
  });

  it('asks for the value when nothing (or only spaces) is typed', () => {
    expect(rmValueProblem('')).toBe('Enter the RM value.');
    expect(rmValueProblem('   ')).toBe('Enter the RM value.');
  });

  it('says it can’t be below 0 for anything with a minus sign', () => {
    for (const text of ['-1', '-0', '-15.50']) expect(rmValueProblem(text), text).toBe('The RM value can’t be below 0.');
  });

  it('asks for the cents when the value ends in a point, like “15.”', () => {
    expect(rmValueProblem('15.')).toBe('Add the cents, e.g. 15.50.');
    expect(rmValueProblem('0.')).toBe('Add the cents, e.g. 15.50.');
  });

  it('allows at most 2 decimal places', () => {
    for (const text of ['1.234', '0.001', '15.505']) expect(rmValueProblem(text), text).toBe('Use at most 2 decimal places.');
  });

  it('asks for numbers only when the value has a comma, “RM”, letters, an exponent or a second point', () => {
    for (const text of ['1,200', '1,200.00', 'RM15', 'RM 15', 'abc', '1e3', '15.5.5', '.5', '+15']) {
      expect(rmValueProblem(text), text).toBe('Use numbers only, e.g. 15.00.');
    }
  });

  it('takes up to RM 99,999,999.99 — the most the server keeps — and refuses a cent more with that figure', () => {
    expect(RM_VALUE_MAX).toBe(99_999_999.99);
    expect(rmValueProblem('99999999.99')).toBeNull();
    expect(rmValueProblem('100000000')).toBe('Use RM 99,999,999.99 or less.');
    expect(rmValueProblem('100000000.00')).toBe('Use RM 99,999,999.99 or less.');
  });

  it('counts only nothing typed or a value ending in a point as still being typed — never a real mistake', () => {
    for (const text of ['', '  ', '15.', '0.']) expect(rmValueUnfinished(text), JSON.stringify(text)).toBe(true);
    for (const text of ['15', '15.5', '-1', '1.234', 'RM15', '1,200', '.', '-1.']) expect(rmValueUnfinished(text), text).toBe(false);
  });
});

describe('Money shown in ringgit', () => {
  it('shows “RM”, thousands commas and always two decimals', () => {
    expect(formatMoney(1200)).toBe('RM 1,200.00');
    expect(formatMoney(15.5)).toBe('RM 15.50');
    expect(formatMoney(0)).toBe('RM 0.00');
    expect(formatMoney(99_999_999.99)).toBe('RM 99,999,999.99');
  });
});
