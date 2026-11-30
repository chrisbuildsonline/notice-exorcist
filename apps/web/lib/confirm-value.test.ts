import { describe, expect, it } from 'vitest';
import { checkConfirmValue, fieldKind } from './confirm-value';

describe('fieldKind: what a confirm field holds, from its path', () => {
  it.each([
    ['lines[0].value', 'money'],
    ['lines[3].dutyStated', 'money'],
    ['fees[0].stated', 'money'],
    ['statedTotals[2].stated', 'money'],
    ['lines[1].quantity', 'decimal'],
    ['lines[0].rateText', 'text'],
    ['statedTotals[2].name', 'text'],
    ['entryNumber', 'text'],
    ['dates.entry', 'text'],
  ] as const)('%s is %s', (path, kind) => expect(fieldKind(path)).toBe(kind));
});

describe('checkConfirmValue (F21: the confirm step tells the truth)', () => {
  it('an amount is a decimal of 0 or more, written with two decimals', () => {
    expect(checkConfirmValue('money', '44.50')).toEqual({ ok: true, value: '44.50' });
    expect(checkConfirmValue('money', ' 44.5 ')).toEqual({ ok: true, value: '44.50' });
    expect(checkConfirmValue('money', '$1,284.6')).toEqual({ ok: true, value: '1284.60' });
    expect(checkConfirmValue('money', '0')).toEqual({ ok: true, value: '0.00' });
  });

  it.each(['Merchandise Processing Fee', 'abc', '', '   ', '-3.00', '12.345', '1.2.3', '12,34', 'NaN', 'Infinity', '1e3', '$'])(
    'refuses %j as an amount, saying what to type',
    (raw) => {
      const r = checkConfirmValue('money', raw);
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/amount like 44\.50/);
    },
  );

  it('a quantity is a decimal of 0 or more, kept as typed', () => {
    expect(checkConfirmValue('decimal', '320')).toEqual({ ok: true, value: '320' });
    expect(checkConfirmValue('decimal', '2.5')).toEqual({ ok: true, value: '2.5' });
    for (const bad of ['-1', 'ten', '', '3 kg']) expect(checkConfirmValue('decimal', bad).ok).toBe(false);
  });

  it('text needs something, at most 200 characters', () => {
    expect(checkConfirmValue('text', ' 9.2% ')).toEqual({ ok: true, value: '9.2%' });
    expect(checkConfirmValue('text', '').ok).toBe(false);
    expect(checkConfirmValue('text', 'x'.repeat(201)).ok).toBe(false);
  });
});
