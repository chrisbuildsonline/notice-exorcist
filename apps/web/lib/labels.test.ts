import type { ExtractOk } from '@notice-exorcist/notice-extract';
import { describe, expect, it } from 'vitest';
import { labelOf } from './assess';

// F20 R1: a flagged field says what the value is on the paper, in sentence case (DESIGN.md 4, Confirm form).
const leaf = (value: string | null) => ({ value, prov: { kind: 'stated', source: 'page 1' } });
const form29 = {
  ok: true,
  notice: {
    kind: 'cbp_form_29',
    statedTotals: [
      { name: leaf('Total entered value'), stated: leaf('12845.00') },
      { name: leaf('Total duty'), stated: leaf('648.36') },
      // the demo reading: a total line that repeats the fee (form29_total_repeats_fee)
      { name: leaf('Merchandise Processing Fee'), stated: leaf('44.50') },
      { name: leaf('TOTAL PAYABLE'), stated: leaf('700.00') },
    ],
    fees: [
      { name: leaf('Merchandise Processing Fee'), kind: leaf('mpf'), stated: leaf('44.50') },
      { name: leaf('Harbor Maintenance Fee'), kind: leaf('hmf'), stated: leaf('12.00') },
      { name: leaf('Courier disbursement fee'), kind: leaf('courier_fee'), stated: leaf('15.00') },
    ],
  },
} as unknown as ExtractOk;

const label = (path: string) => labelOf(path, form29);

describe('confirm-form labels in plain words (F20 R1)', () => {
  it('the demo Form 29: a total line name is a name, never "Printed total" (F21), and its figure the "MPF amount"', () => {
    expect(label('statedTotals[2].name')).toBe('Total line name');
    expect(label('statedTotals[2].stated')).toBe('MPF amount');
  });

  it('a fee figure is "<short fee name> amount"', () => {
    expect(label('fees[0].stated')).toBe('MPF amount');
    expect(label('fees[1].stated')).toBe('HMF amount');
    expect(label('fees[2].stated')).toBe('Courier disbursement fee amount');
    expect(label('fees[0].kind')).toBe('Fee type');
  });

  it('a printed total figure is "<total name> amount", in sentence case', () => {
    expect(label('statedTotals[1].stated')).toBe('Total duty amount');
    expect(label('statedTotals[3].stated')).toBe('Total payable amount');
    // a name that already says what it is gets no extra word
    expect(label('statedTotals[0].stated')).toBe('Total entered value');
  });

  it('line fields say what they are', () => {
    expect(['rateText', 'dutyStated', 'value', 'hts', 'quantity', 'unit', 'description'].map((k) => label(`lines[0].${k}`))).toEqual([
      'Duty rate',
      'Duty amount',
      'Value of the goods',
      'Tariff code (HTS)',
      'Quantity',
      'Unit of quantity',
      'Description of the goods',
    ]);
  });

  it('header and party fields read as words', () => {
    expect(label('dates.entry')).toBe('Entry date');
    expect(label('dates.responseDeadline')).toBe('Reply due by');
    expect(label('importer.name')).toBe('Importer name');
    expect(label('courier.address')).toBe('Courier address');
    expect(label('informationRequested[0]')).toBe('Information requested');
  });

  it('no label is a schema name, an all-caps micro label or a bare abbreviation', () => {
    const paths = [
      ...['n', 'description', 'hts', 'quantity', 'unit', 'value', 'rateText', 'dutyStated'].map((k) => `lines[0].${k}`),
      ...[0, 1, 2].flatMap((i) => [`fees[${i}].name`, `fees[${i}].kind`, `fees[${i}].stated`]),
      ...[0, 1, 2, 3].flatMap((i) => [`statedTotals[${i}].name`, `statedTotals[${i}].stated`]),
      'noticeType', 'entryNumber', 'port', 'dates.entry', 'dates.notice', 'dates.responseDeadline', 'invoiceNumber', 'waybill', 'actionType',
      'importer.name', 'importer.address', 'courier.name', 'courier.address',
    ];
    for (const p of paths) {
      const l = label(p);
      // sentence case: a capital first letter, no camelCase, and a short form (MPF, HTS) never stands alone
      expect(l, p).toMatch(/^[A-Z]/);
      expect(l, p).not.toMatch(/[a-z][A-Z]/);
      expect(l, p).not.toBe(l.toUpperCase());
      const words = l.split(/\s+/);
      const short = words.filter((w) => /^[A-Z]{2,}$/.test(w.replace(/[()]/g, '')));
      expect(words.length > short.length, p).toBe(true);
    }
  });
});
