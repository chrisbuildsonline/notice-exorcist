import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Notice } from '@notice-exorcist/notice-extract';
import { describe, expect, it } from 'vitest';
import { HtsCode } from '../../../packages/notice-extract/src/schema/common';
import { checkConfirmValue } from './confirm-value';
import { buildManualNotice, checkManualEntry, HTS_PATTERN, MAX_LINES, type ManualEntry, manualErrors } from './manual-entry';

// F27 (honest-reading) task 4: the check shared by the form and the server, and the notice built from typed values.

const PROV = { kind: 'stated', source: 'typed in by you' };
const typed = (value: unknown) => ({ value, confidence: 1, page: 1, prov: PROV });
const blank = { value: null, confidence: 0, page: 1, prov: PROV };

type Line = { description: string; hts: string; value: string; rateText: string; duty: string };
const line = (o: Partial<Line> = {}): Line => ({ description: 'Cotton T-shirts', hts: '6109.10.00.12', value: '1000.00', rateText: '16.5%', duty: '150.00', ...o });
const input = (o: Record<string, unknown> = {}) => ({ kind: 'cbp_form_29', entryNumber: 'ABC-1234567-8', lines: [line()], mpf: null, hmf: null, ...o });

function entry(o: Record<string, unknown> = {}): ManualEntry {
  const c = checkManualEntry(input(o));
  if (!c.ok) throw new Error(`check failed on ${c.field}: ${c.error}`);
  return c.entry;
}

/** Every stated leaf ({ value, confidence, page, prov }) with its path. */
function leaves(v: unknown, path = '', out: Array<[string, Record<string, unknown>]> = []) {
  if (Array.isArray(v)) v.forEach((x, i) => leaves(x, `${path}[${i}]`, out));
  else if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    if ('value' in o && 'prov' in o) out.push([path, o]);
    else for (const [k, x] of Object.entries(o)) leaves(x, path ? `${path}.${k}` : k, out);
  }
  return out;
}

describe('buildManualNotice (R8)', () => {
  it.each([
    ['Form 29, no fees', { kind: 'cbp_form_29' }],
    ['Form 29, MPF and HMF', { kind: 'cbp_form_29', mpf: '34.58', hmf: '5.00' }],
    ['courier invoice, no fees', { kind: 'courier_duty_invoice' }],
    ['courier invoice, MPF only', { kind: 'courier_duty_invoice', mpf: '34.58' }],
  ])('%s passes Notice.safeParse', (_name, o) => {
    const r = Notice.safeParse(buildManualNotice(entry(o)));
    expect(r.success, r.success ? '' : JSON.stringify(r.error.issues)).toBe(true);
  });

  it('builds the Form 29 exactly: typed values stated at confidence 1, the rest blank at confidence 0', () => {
    expect(buildManualNotice(entry({ mpf: '34.58' }))).toEqual({
      kind: 'cbp_form_29',
      noticeType: typed('CBP Form 29'),
      entryNumber: typed('ABC-1234567-8'),
      importer: { name: blank, address: blank },
      port: blank,
      actionType: blank,
      dates: { entry: blank, notice: blank, responseDeadline: blank },
      courier: null,
      informationRequested: [],
      lines: [
        {
          n: typed(1),
          description: typed('Cotton T-shirts'),
          hts: typed('6109.10.00.12'),
          value: typed('1000.00'),
          quantity: blank,
          unit: blank,
          rateText: typed('16.5%'),
          dutyStated: typed('150.00'),
        },
      ],
      fees: [{ name: typed('Merchandise Processing Fee'), kind: typed('mpf'), stated: typed('34.58') }],
      statedTotals: [],
    });
  });

  it('a courier invoice has its notice type and a courier block of three blanks', () => {
    const n = buildManualNotice(entry({ kind: 'courier_duty_invoice' })) as Record<string, unknown>;
    expect(n.kind).toBe('courier_duty_invoice');
    expect(n.noticeType).toEqual(typed('Courier duty invoice'));
    expect(n.courier).toEqual({ name: blank, invoiceNumber: blank, waybill: blank });
    expect(n.actionType).toEqual(blank);
    expect(n.informationRequested).toEqual([]);
    expect(n.statedTotals).toEqual([]);
  });

  it('keeps text as typed with spaces trimmed, and amounts in the two-decimal form of the money check', () => {
    const e = entry({
      entryNumber: '  ABC-1234567-8 ',
      lines: [line({ description: '  Cotton T-shirts, knitted  ', rateText: ' 16.5% ', value: '1,000', duty: '$150' })],
      mpf: '34.5',
      hmf: '$1,250',
    });
    const n = buildManualNotice(e) as { entryNumber: unknown; lines: Record<string, unknown>[]; fees: { stated: unknown }[] };
    expect(n.entryNumber).toEqual(typed('ABC-1234567-8'));
    expect(n.lines[0]!.description).toEqual(typed('Cotton T-shirts, knitted'));
    expect(n.lines[0]!.rateText).toEqual(typed('16.5%'));
    expect(n.lines[0]!.value).toEqual(typed('1000.00'));
    expect(n.lines[0]!.dutyStated).toEqual(typed('150.00'));
    expect(n.fees.map((f) => f.stated)).toEqual([typed('34.50'), typed('1250.00')]);
  });

  it('numbers the lines 1, 2, 3 in the order typed', () => {
    const n = buildManualNotice(entry({ lines: [line({ description: 'a' }), line({ description: 'b' }), line({ description: 'c' })] })) as {
      lines: { n: unknown; description: { value: unknown } }[];
    };
    expect(n.lines.map((l) => l.n)).toEqual([typed(1), typed(2), typed(3)]);
    expect(n.lines.map((l) => l.description.value)).toEqual(['a', 'b', 'c']);
  });

  it('adds a fee only when typed, MPF before HMF', () => {
    const fees = (o: Record<string, unknown>) => (buildManualNotice(entry(o)) as { fees: { name: unknown; kind: unknown }[] }).fees.map((f) => [f.name, f.kind]);
    const MPF = [typed('Merchandise Processing Fee'), typed('mpf')];
    const HMF = [typed('Harbor Maintenance Fee'), typed('hmf')];
    expect(fees({})).toEqual([]);
    expect(fees({ mpf: '', hmf: '' })).toEqual([]);
    expect(fees({ mpf: '34.58' })).toEqual([MPF]);
    expect(fees({ hmf: '5.00' })).toEqual([HMF]);
    expect(fees({ hmf: '5.00', mpf: '34.58' })).toEqual([MPF, HMF]);
  });

  it('every leaf carries the typed-in source, and none needs confirmation', () => {
    for (const kind of ['cbp_form_29', 'courier_duty_invoice']) {
      const all = leaves(buildManualNotice(entry({ kind, mpf: '34.58', hmf: '5.00' })));
      expect(all.length).toBeGreaterThan(10);
      for (const [path, leaf] of all) {
        expect(leaf.prov, path).toEqual(PROV);
        expect(leaf.page, path).toBe(1);
        expect('needs_confirmation' in leaf, path).toBe(false);
        expect('box' in leaf, path).toBe(false);
        expect(leaf.confidence, path).toBe(leaf.value === null ? 0 : 1);
      }
    }
  });
});

describe('checkManualEntry (R6.7, R7.4, R7.5)', () => {
  const field = (o: Record<string, unknown>) => {
    const c = checkManualEntry(input(o));
    return c.ok ? null : c.field;
  };

  it('accepts a valid entry and returns it normalized', () => {
    const c = checkManualEntry(input({ entryNumber: ' E-1 ', lines: [line({ value: '1,000', duty: '150' })], mpf: '', hmf: '5' }));
    expect(c).toEqual({
      ok: true,
      entry: { kind: 'cbp_form_29', entryNumber: 'E-1', lines: [line({ value: '1000.00', duty: '150.00' })], mpf: null, hmf: '5.00' },
    });
  });

  it('accepts from 1 to 10 lines', () => {
    expect(MAX_LINES).toBe(10);
    expect(field({ lines: [line()] })).toBeNull();
    expect(field({ lines: Array.from({ length: 10 }, () => line()) })).toBeNull();
  });

  it.each([
    ['a missing kind', { kind: null }, 'kind'],
    ['a Form 28 (not offered)', { kind: 'cbp_form_28' }, 'kind'],
    ['an empty entry number', { entryNumber: '' }, 'entryNumber'],
    ['an entry number of spaces', { entryNumber: '   ' }, 'entryNumber'],
    ['an entry number over 200 characters', { entryNumber: 'E'.repeat(201) }, 'entryNumber'],
    ['an entry number that is not a string', { entryNumber: 12345 }, 'entryNumber'],
    ['0 lines', { lines: [] }, 'lines'],
    ['11 lines', { lines: Array.from({ length: 11 }, () => line()) }, 'lines'],
    ['lines that are not a list', { lines: 'one' }, 'lines'],
    ['an empty description', { lines: [line({ description: '' })] }, 'lines[0].description'],
    ['an HTS code of 6 digits', { lines: [line({ hts: '6109.10' })] }, 'lines[0].hts'],
    ['an HTS code with a one-digit suffix', { lines: [line({ hts: '6109.10.00.1' })] }, 'lines[0].hts'],
    ['an HTS code with no dots', { lines: [line({ hts: '6109100012' })] }, 'lines[0].hts'],
    ['a value with three decimals on line 2', { lines: [line(), line({ value: '1.234' })] }, 'lines[1].value'],
    ['a negative value on line 2', { lines: [line(), line({ value: '-5' })] }, 'lines[1].value'],
    ['an empty rate', { lines: [line({ rateText: ' ' })] }, 'lines[0].rateText'],
    ['a duty in words', { lines: [line({ duty: 'one fifty' })] }, 'lines[0].duty'],
    ['a bad MPF', { mpf: 'MPF' }, 'mpf'],
    ['a negative HMF', { hmf: '-1.00' }, 'hmf'],
    ['an unknown key', { extra: 'x' }, 'extra'],
  ])('rejects %s, naming the field', (_why, o, name) => {
    expect(field(o)).toBe(name);
  });

  it('an unknown key on a line is bad input', () => {
    expect(checkManualEntry(input({ lines: [{ ...line(), quantity: '3' }] })).ok).toBe(false);
  });

  it('input that is not an object is bad input', () => {
    for (const bad of [null, undefined, 'x', 42, []]) expect(checkManualEntry(bad).ok, JSON.stringify(bad)).toBe(false);
  });

  it('uses the confirm-value messages for amounts and text', () => {
    expect(checkManualEntry(input({ lines: [line({ value: '1.234' })] }))).toEqual({
      ok: false,
      field: 'lines[0].value',
      error: (checkConfirmValue('money', '1.234') as { error: string }).error,
    });
    expect(checkManualEntry(input({ lines: [line({ description: '' })] }))).toEqual({
      ok: false,
      field: 'lines[0].description',
      error: (checkConfirmValue('text', '') as { error: string }).error,
    });
  });

  it('every rejection carries a message to show under the field', () => {
    const c = checkManualEntry(input({ lines: [line({ hts: '6109.10' })] }));
    expect(c.ok).toBe(false);
    expect(!c.ok && c.error.length).toBeGreaterThan(0);
  });
});

describe('manualErrors (R6.8, R7.4)', () => {
  it('a valid entry has no errors', () => {
    expect(manualErrors(input())).toEqual([]);
  });

  it('an empty form names every required field, in page order', () => {
    const empty = { kind: null, entryNumber: '', lines: [line({ description: '', hts: '', value: '', rateText: '', duty: '' })], mpf: null, hmf: null };
    expect(manualErrors(empty).map((e) => e.field)).toEqual([
      'kind',
      'entryNumber',
      'lines[0].description',
      'lines[0].hts',
      'lines[0].value',
      'lines[0].rateText',
      'lines[0].duty',
    ]);
  });

  it('lists bad fields line by line, then the fees, and checkManualEntry reports the first', () => {
    const bad = input({ kind: null, lines: [line({ hts: '6109.10', duty: 'x' }), line({ value: '-5' })], mpf: 'MPF', hmf: '-1' });
    const errors = manualErrors(bad);
    expect(errors.map((e) => e.field)).toEqual(['kind', 'lines[0].hts', 'lines[0].duty', 'lines[1].value', 'mpf', 'hmf']);
    for (const e of errors) expect(e.error.length, e.field).toBeGreaterThan(0);
    expect(checkManualEntry(bad)).toEqual({ ok: false, ...errors[0] });
  });
});

describe('the HTS check matches the notice schema (design 5)', () => {
  it.each(['6109.10.00', '6109.10.00.12', '0101.21.00.10', '9903.88.15', '6109.10', '6109.10.00.1', '6109.10.00.123', '61091000', '6109-10-00', 'abcd.10.00', ' 6109.10.00', '6109.10.00.12.34', ''])(
    '%j',
    (code) => {
      expect(HTS_PATTERN.test(code)).toBe(HtsCode.safeParse(code).success);
    },
  );

  it('is the pattern of R6.7', () => {
    expect(HTS_PATTERN.source).toBe('^\\d{4}\\.\\d{2}\\.\\d{2}(\\.\\d{2})?$');
  });
});

describe('manual-entry.ts computes nothing and runs in the browser (R8.10, R8.11)', () => {
  const src = readFileSync(fileURLToPath(new URL('./manual-entry.ts', import.meta.url)), 'utf8');
  // comments may name what is not done; only code counts
  const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');

  it('imports no node: module and no decimal.js', () => {
    expect(code).not.toMatch(/from\s+['"]node:|require\(\s*['"]node:|import\(\s*['"]node:/);
    expect(code).not.toMatch(/decimal\.js/);
  });

  it('imports at run time only the confirm-value check; anything else is a type import', () => {
    const runtime = [...code.matchAll(/^\s*import\s+(?!type\b)[^'"]*?from\s+['"]([^'"]+)['"]/gm)].map((m) => m[1]);
    expect(runtime.every((s) => s === './confirm-value')).toBe(true);
  });

  it('has no Number(, parseFloat or parseInt', () => {
    expect(code).not.toMatch(/\bNumber\s*\(/);
    expect(code).not.toMatch(/\bparseFloat\b/);
    expect(code).not.toMatch(/\bparseInt\b/);
  });
});
