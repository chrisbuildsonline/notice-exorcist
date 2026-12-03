import {
  computeInformalMpf,
  computeLineDuty,
  computeMpf,
  D,
  type DutyResult,
  FEE_TABLE,
  type FeeResult,
  type Fig,
  makeFig,
  parseRateText,
} from '@notice-exorcist/duty-engine';
import { describe, expect, it } from 'vitest';
import { SPECIMENS } from './data';
import type { Specimen, SpecimenLine } from './schema';

// The engine is the oracle here: data.ts holds hand-typed stated figures, and this test checks them.
const byId = (id: string): Specimen => {
  const s = SPECIMENS.find((x) => x.specimenId === id);
  if (!s) throw new Error(`no specimen ${id}`);
  return s;
};

const stated = (s: Specimen, value: string): Fig => makeFig(value, { kind: 'stated', source: s.specimenId });

function lineDuty(s: Specimen, l: SpecimenLine): string {
  const r: DutyResult = computeLineDuty({
    rate: parseRateText(l.rateText),
    rateProv: { kind: 'tariff', source: 'scripts/specimens/data.ts', hts: l.hts, edition: 'specimen' },
    enteredValue: stated(s, l.value),
    quantity: l.quantity !== null && l.unit !== null ? { value: stated(s, l.quantity), unit: l.unit } : undefined,
  });
  if (r.status !== 'ok') throw new Error(`${s.specimenId} line ${l.n}: engine says ${r.status} ${r.reason ?? ''}`);
  return r.duty.value.toFixed(2);
}

/** The printed total entered value, checked against the line values, then handed to computeMpf. A Section 301 line
 * (9903.88) repeats the value of the line it covers, so it is not counted twice. */
function totalEnteredValue(s: Specimen): string {
  const printed = s.statedTotals.find((t) => t.name === 'Total entered value');
  if (!printed) throw new Error(`${s.specimenId}: no printed total entered value`);
  const sum = s.lines.filter((l) => !l.hts.startsWith('9903.')).reduce((acc, l) => acc.plus(l.value), new D(0));
  expect(sum.toFixed(2)).toBe(printed.stated);
  return printed.stated;
}

function mpf(s: Specimen): string {
  const r: FeeResult = computeMpf({ enteredValue: stated(s, totalEnteredValue(s)), entryDate: s.dates.entry, table: FEE_TABLE, applies: true });
  if (r.status !== 'ok') throw new Error(`${s.specimenId}: mpf ${r.status}`);
  return r.fee.value.toFixed(2);
}

const atLeastOneDollar = (a: string, b: string) => new D(a).minus(b).abs().gte(1);

describe('specimen 2 (Form 29 rate advance)', () => {
  const s = byId('specimen-2-form29');

  it('is a rate advance with at least four lines, each stating a duty', () => {
    expect(s.kind).toBe('cbp_form_29');
    expect(s.actionType).toBe('rate_advance');
    expect(s.port).not.toBeNull();
    expect(s.dates.responseDeadline).not.toBeNull();
    expect(s.lines.length).toBeGreaterThanOrEqual(4);
    for (const l of s.lines) {
      expect(l.dutyStated).not.toBeNull();
      expect(l.quantity).not.toBeNull();
      expect(l.unit).not.toBeNull();
    }
  });

  it('has a Free line and a compound or specific line', () => {
    const kinds = s.lines.map((l) => parseRateText(l.rateText).kind);
    expect(kinds).toContain('free');
    expect(kinds.some((k) => k === 'compound' || k === 'specific')).toBe(true);
  });

  it('has exactly one planted error, on the MPF: an overcharge with no cap', () => {
    expect(s.lines.filter((l) => l.plantedError).length).toBe(0);
    const fees = s.fees.filter((f) => f.plantedError);
    expect(fees.map((f) => f.kind)).toEqual(['mpf']);
  });

  it('every line duty equals the engine to the cent', () => {
    for (const l of s.lines) {
      expect(l.expectedDuty).toBeUndefined();
      expect(l.dutyStated, `line ${l.n}`).toBe(lineDuty(s, l));
    }
  });

  it('the stated MPF is above the engine, which is the fee-table maximum, and expectedFee is the engine figure', () => {
    const fee = s.fees.find((f) => f.kind === 'mpf')!;
    const engine = mpf(s);
    expect(fee.expectedFee).toBe(engine);
    expect(Number(fee.stated)).toBeGreaterThan(Number(engine) + 1);
    const r = computeMpf({ enteredValue: stated(s, totalEnteredValue(s)), entryDate: s.dates.entry, table: FEE_TABLE, applies: true });
    if (r.status !== 'ok') throw new Error(r.status);
    const { maximum } = r.fee.prov.kind === 'computed' ? r.fee.prov.inputs : {};
    expect(maximum?.value.toFixed(2)).toBe(engine);
  });
});

describe('specimen 3 (courier duty invoice)', () => {
  const s = byId('specimen-3-courier');
  const mpfFee = s.fees.find((f) => f.kind === 'mpf')!;

  it('is a courier invoice with courier details and at least three ad valorem lines', () => {
    expect(s.kind).toBe('courier_duty_invoice');
    expect(s.actionType).toBeNull();
    expect(s.courier).not.toBeNull();
    expect(s.port).toBeNull();
    expect(s.lines.length).toBeGreaterThanOrEqual(3);
    for (const l of s.lines) {
      expect(parseRateText(l.rateText).kind).toBe('ad_valorem');
      expect(l.dutyStated).not.toBeNull();
      expect(l.quantity).not.toBeNull();
      expect(l.unit).not.toBeNull();
    }
  });

  it('states an MPF, a courier fee and a total payable', () => {
    expect(s.fees.map((f) => f.kind).sort()).toEqual(['courier_fee', 'mpf']);
    expect(s.statedTotals.some((t) => t.name === 'Total payable')).toBe(true);
  });

  it('has exactly one planted error, on the MPF', () => {
    expect(s.lines.filter((l) => l.plantedError).length).toBe(0);
    expect(s.fees.filter((f) => f.plantedError)).toEqual([mpfFee]);
  });

  it('every line duty equals the engine to the cent', () => {
    for (const l of s.lines) expect(l.dutyStated, `line ${l.n}`).toBe(lineDuty(s, l));
  });

  it('the MPF is printed as an informal entry, on a shipment of 2,500 or less (19 CFR 143.21(a))', () => {
    expect(mpfFee.name).toMatch(/informal/i);
    expect(Number(totalEnteredValue(s))).toBeLessThanOrEqual(2500);
  });

  it('the planted MPF is the formal-entry minimum; expectedFee is the FY 2027 informal-entry MPF from the engine', () => {
    const informal = computeInformalMpf({ entryDate: s.dates.entry, table: FEE_TABLE });
    if (informal.status !== 'ok') throw new Error(informal.status);
    expect(mpfFee.expectedFee).toBe(informal.fee.value.toFixed(2));
    expect(atLeastOneDollar(mpfFee.stated, mpfFee.expectedFee!)).toBe(true);
    // what the courier charged is the formal-entry clamp: the minimum, for this value
    expect(mpfFee.stated).toBe(mpf(s));
  });

  it('never hands the courier fee to the engine and claims no engine figure for it', () => {
    const courierFee = s.fees.find((f) => f.kind === 'courier_fee')!;
    expect(courierFee.plantedError).toBeUndefined();
    expect(courierFee.expectedFee).toBeUndefined();
    // The only fee this test checks with the engine is the MPF; the courier fee has no engine formula.
    const checked = s.fees.filter((f) => f.kind === 'mpf' || f.kind === 'hmf');
    expect(checked).not.toContain(courierFee);
  });

  it('notes that the total payable is the arithmetic sum of the stated figures', () => {
    expect(s.notes.some((n) => n.includes('Total payable'))).toBe(true);
  });
});

describe('specimen 4 (form 29 at the wrong rate)', () => {
  const s = byId('specimen-4-form29-rate');
  const l2 = s.lines.find((l) => l.n === 2)!;

  it('every line is right at its printed rate: the error is the rate, not the arithmetic', () => {
    for (const l of s.lines) expect(l.dutyStated, `line ${l.n}`).toBe(lineDuty(s, l));
  });

  it('line 2 prints 20% under 4202.32.10.00; at that code\'s general rate the duty is expectedDuty', () => {
    expect([l2.hts, l2.rateText, l2.plantedError]).toEqual(['4202.32.10.00', '20%', true]);
    expect(lineDuty(s, { ...l2, rateText: '12.1¢/kg + 4.6%' })).toBe(l2.expectedDuty);
  });

  it('the MPF is right: the FY 2027 maximum', () => {
    expect(s.fees.find((f) => f.kind === 'mpf')!.stated).toBe(mpf(s));
  });
});

describe('specimen 5 (form 29 with Section 301 on a product of Vietnam)', () => {
  const s = byId('specimen-5-form29-301');
  const sum = (xs: string[]) => xs.reduce((a, x) => a.plus(x), new D(0)).toFixed(2);

  it('every line is right at its printed rate: the error is the 301 line itself', () => {
    for (const l of s.lines) expect(l.dutyStated, `line ${l.n}`).toBe(lineDuty(s, l));
  });

  it('line 2 is List 3 (9903.88.03, 25%) on line 1, whose origin is Vietnam; line 4 is List 4A on a China line', () => {
    const [l1, l2, l3, l4] = s.lines;
    expect([l1!.description, l2!.hts, l2!.rateText, l2!.plantedError, l2!.expectedDuty]).toEqual(['Polyester backpacks (origin: Vietnam)', '9903.88.03', '25%', true, '0.00']);
    expect([l3!.description, l4!.hts, l4!.rateText, l4!.description]).toEqual(['Cotton waffle-weave kitchen towels (origin: China)', '9903.88.15', '7.5%', 'Section 301 duty on line 3']);
  });

  it('the MPF is right, and the totals are the sums of the printed figures', () => {
    const mpfStated = s.fees.find((f) => f.kind === 'mpf')!.stated;
    expect(mpfStated).toBe(mpf(s));
    const duty = sum(s.lines.map((l) => l.dutyStated!));
    expect(s.statedTotals.find((t) => t.name === 'Total duty')!.stated).toBe(duty);
    expect(s.statedTotals.find((t) => t.name === 'Total amount due')!.stated).toBe(sum([duty, mpfStated]));
  });
});
