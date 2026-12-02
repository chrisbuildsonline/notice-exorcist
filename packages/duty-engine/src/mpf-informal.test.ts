import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fees from '../data/fees.json';
import { loadFeeTable } from './fee-table';
import * as fns from './fees';
import * as engine from './index';

// F32 (.kiro/specs/courier-hero) R1: the FY 2027 informal-entry MPF, automated and not prepared by CBP personnel, is a
// fixed 2.77 (CBP Dec. 26-14, 91 FR 48398, Table 2, row (a)(10)(C)(i), 19 CFR 24.23(b)(2)(i)).
const QUOTES = [
  'set forth in this notice for Fiscal Year 2027 are required as of October 1, 2026.',
  '(a)(10)(C)(i)......................... (b)(2)(i)................ Fee: Informal Entry or 2.77 Release; Automated and Not Prepared by CBP Personnel.',
];
// localCopy is relative to data/, as for every other entry (fee-table.ts); fixed by Claude Code after run 36.
const SOURCE = 'sources/fy2027-user-fees-notice.txt';

type Entry = { fee: string; amount?: string; rate?: string; localCopy?: string; quotes: string[]; effectiveFrom: string; effectiveTo: string };
type Result =
  | { status: 'ok'; formulaId: string; fee: { value: { toFixed(n: number): string }; prov: { kind: string; feeTable?: unknown } } }
  | { status: 'unsupported'; reason: string }
  | { status: 'not_applicable' };
type InformalMpf = (input: { entryDate: string; table: unknown }) => Result;

const informalMpf = (entryDate: string) => {
  const fn = (fns as unknown as { computeInformalMpf?: InformalMpf }).computeInformalMpf;
  expect(typeof fn).toBe('function');
  return fn!({ entryDate, table: loadFeeTable(fees) });
};

describe('the mpf_informal fee table entry', () => {
  it('is one entry with a fixed amount of 2.77 and no rate, and it loads', () => {
    const table = loadFeeTable(fees);
    const rows = (table.entries as unknown as Entry[]).filter((e) => e.fee === 'mpf_informal');
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ amount: '2.77', effectiveFrom: '2026-10-01', effectiveTo: '2027-09-30', localCopy: SOURCE });
    expect(rows[0]!.rate).toBeUndefined();
  });

  it('quotes the saved source verbatim', () => {
    const row = (fees.entries as unknown as Entry[]).find((e) => e.fee === 'mpf_informal');
    expect(row?.quotes).toEqual(expect.arrayContaining(QUOTES));
    // the saved table wraps a row over three lines, so whitespace is normalized, as fee-table.test.ts does
    const text = readFileSync(new URL(`../data/${SOURCE}`, import.meta.url), 'utf8').replace(/\s+/g, ' ');
    for (const q of QUOTES) expect(text).toContain(q);
  });
});

describe('computeInformalMpf', () => {
  it('returns 2.77 with tariff provenance and formula id fee.mpf_informal for an entry on 2026-10-14', () => {
    const r = informalMpf('2026-10-14');
    if (r.status !== 'ok') throw new Error(`expected ok, got ${JSON.stringify(r)}`);
    expect(r.fee.value.toFixed(2)).toBe('2.77');
    expect(r.formulaId).toBe('fee.mpf_informal');
    expect(r.fee.prov.kind).toBe('tariff');
    expect(r.fee.prov.feeTable).toMatchObject({ fee: 'mpf_informal', effectiveFrom: '2026-10-01', effectiveTo: '2027-09-30' });
  });

  it('returns no_fee_table_for_date outside the table', () => {
    expect(informalMpf('2026-09-30')).toEqual({ status: 'unsupported', reason: 'no_fee_table_for_date' });
    expect(informalMpf('2027-10-01')).toEqual({ status: 'unsupported', reason: 'no_fee_table_for_date' });
  });

  it('is exported from src/index.ts', () => {
    expect(typeof (engine as Record<string, unknown>).computeInformalMpf).toBe('function');
  });
});
