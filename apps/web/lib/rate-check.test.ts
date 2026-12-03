import { readFileSync } from 'node:fs';
import { extractNotice } from '@notice-exorcist/notice-extract';
import { beforeAll, describe, expect, it } from 'vitest';
import { checkedSentence } from '../components/LinePanel';
import { assess } from './assess';
import { SPECIMENS } from './db';
import { extractConfig, fixturesDir } from './intake';
import { generalRate, openTariff } from './tariff';

// F34 rate-check: the printed rate is checked against the general rate of the printed HTS code in the bundled snapshot.
// Prerequisite: bun run --cwd packages/tariff-data data:build

const FORM29 = 'specimen-2-form29';
const EXCLUSIONS = 'Exclusions and the 2024 increases (9903.91) are not checked.';
/** F36 R2.3: a listed line with no printed origin ends with the origin-unknown sentence, then the exclusions sentence. */
function tail(line: any): string {
  const s = line.section301;
  expect(s?.state).toBe('origin_unknown');
  return `Origin unknown: Section 301 ${s.list} (${s.heading}) lists this code at ${s.rate} for products of China, and the notice prints no origin, so Section 301 may apply. ${EXCLUSIONS}`;
}
const OUTSIDE = '0101.21.00.10'; // chapter 01 is not in the snapshot

/** The Form 29's recorded reading, as the store replays it (as in repeat-fee-total.test.ts). */
async function heroReading(): Promise<any> {
  const bytes = new Uint8Array(readFileSync(SPECIMENS.find((x) => x.id === FORM29)!.path));
  const r = await extractNotice({ bytes }, { config: extractConfig('specimen'), fixturesDir: fixturesDir() });
  expect(r.ok).toBe(true);
  return r;
}

/** A field read as text, or as `{ value }`. */
const text = (f: unknown): string | null => (typeof f === 'string' ? f : f && typeof f === 'object' && 'value' in f ? String((f as { value: unknown }).value) : null);

/** Sets a field to a new text, keeping its shape (plain text or `{ value }`). */
function setText(o: Record<string, any>, key: string, v: string) {
  if (o[key] && typeof o[key] === 'object' && 'value' in o[key]) o[key] = { ...o[key], value: v };
  else o[key] = v;
}

/** The line items of a notice: the array whose items carry an HTS code. */
function noticeLines(notice: Record<string, any>): Record<string, any>[] {
  const arr = Object.values(notice).find((v) => Array.isArray(v) && v.some((x) => x && typeof x === 'object' && Object.keys(x).some((k) => /hts/i.test(k))));
  expect(arr).toBeDefined();
  return arr as Record<string, any>[];
}

const keyOf = (o: Record<string, any>, re: RegExp) => {
  const k = Object.keys(o).find((x) => re.test(x));
  expect(k, `a key matching ${re}`).toBeDefined();
  return k!;
};

/** Every object in x with the given provenance and value. */
function records(x: unknown, prov: string, value: string): unknown[] {
  const out: unknown[] = [];
  const walk = (y: unknown) => {
    if (Array.isArray(y)) return y.forEach(walk);
    if (y && typeof y === 'object') {
      const o = y as Record<string, unknown>;
      if (o.prov === prov && String(o.value) === value) out.push(o);
      Object.values(o).forEach(walk);
    }
  };
  walk(x);
  return out;
}

const clone = <T>(x: T): T => structuredClone(x);

beforeAll(() => {
  expect(openTariff(), 'the tariff index is built').not.toBeNull();
});

describe('generalRate (R1)', () => {
  it('gives the general column verbatim for a printed 8-digit code, with the edition', () => {
    const r = generalRate('6302.91.00');
    expect(r).not.toBeNull();
    expect(r!.code).toBe('6302.91.00');
    expect(r!.text).toBe('9.2%');
    expect(typeof r!.edition).toBe('string');
    expect(r!.edition.length).toBeGreaterThan(0);
  });

  it('gives the 8-digit parent rate for a 10-digit code with an empty general column', () => {
    const r = generalRate('4202.32.10.00');
    expect(r).not.toBeNull();
    expect(r!.code).toBe('4202.32.10.00');
    expect(r!.text).toBe('12.1¢/kg + 4.6%');
    expect(r!.edition.length).toBeGreaterThan(0);
  });

  it('gives null for a code not in the snapshot', () => {
    expect(generalRate(OUTSIDE)).toBeNull();
  });

  it('gives null when the index is missing', () => {
    const saved = process.env.TARIFF_INDEX_PATH;
    process.env.TARIFF_INDEX_PATH = '/nonexistent/tariff.sqlite';
    try {
      expect(generalRate('6302.91.00')).toBeNull();
    } finally {
      if (saved === undefined) delete process.env.TARIFF_INDEX_PATH;
      else process.env.TARIFF_INDEX_PATH = saved;
    }
  });

  it('is synchronous', () => {
    const r = generalRate('6302.91.00') as unknown;
    expect(r instanceof Promise).toBe(false);
  });
});

describe('the rate check on each duty line (R2, R3)', () => {
  let base: any;
  let changed: any;
  let outside: any;
  let code2: string;

  beforeAll(async () => {
    const r = await heroReading();
    const lines = noticeLines(r.notice);
    expect(lines.length).toBeGreaterThanOrEqual(2);
    base = assess(clone(r) as any);

    const c = clone(r);
    const l2 = noticeLines(c.notice)[1]!;
    code2 = text(l2[keyOf(l2, /hts/i)])!;
    setText(l2, keyOf(l2, /rate/i), '20%');
    setText(l2, keyOf(l2, /duty/i), '11574.00');
    changed = assess(c as any);

    const o = clone(r);
    const l1 = noticeLines(o.notice)[0]!;
    setText(l1, keyOf(l1, /hts/i), OUTSIDE);
    outside = assess(o as any);
  });

  it('line 2 at 20% differs from the snapshot rate and is recomputed at it, with tariff provenance', () => {
    const l = changed.lines[1];
    const tariff = generalRate(code2)!;
    expect(tariff).not.toBeNull();
    expect(l.rateCheck).toEqual({ state: 'differs', printed: '20%', tariff: tariff.text, code: code2, edition: tariff.edition });
    expect(l.computed?.value).toBe('3187.16');
    const json = JSON.stringify(l.computed);
    expect(json).toContain('"prov":"tariff"');
    expect(json).toContain(JSON.stringify(`HTS ${code2} general rate, ${tariff.edition}`));
    expect(l.state).toBe('disagrees');
    expect(l.stated?.value).toBe('11574');
  });

  it('line 2 keeps its printed rate, 20%, as stated', () => {
    expect(records(changed.lines[1], 'stated', '20%').length).toBeGreaterThan(0);
  });

  it('the totals follow the recomputed duty', () => {
    // the hero's line 2 is right at the snapshot rate, so recomputing it there leaves the computed total as it was
    expect(base.lines[1].computed?.value).toBe('3187.16');
    expect(changed.totals.computedTotal?.value).toBe(base.totals.computedTotal?.value);
    expect(changed.totals.statedTotal?.value).toBe(base.totals.statedTotal?.value);
  });

  it('the unchanged duty lines match the snapshot and compute as before', () => {
    const duty = changed.lines.map((l: any, i: number) => ({ l, i })).filter(({ l, i }: any) => i !== 1 && l.rateCheck);
    expect(duty.length).toBeGreaterThan(0);
    for (const { l, i } of duty) {
      expect(l.rateCheck.state).toBe('matches');
      expect(l.rateCheck.printed).toBe(l.rateCheck.tariff);
      expect(l.computed?.value).toBe(base.lines[i].computed?.value);
      expect(JSON.stringify(l.computed)).not.toContain('"prov":"tariff"');
    }
  });

  it('a line whose code is not in the snapshot is not_in_snapshot and computes at the printed rate', () => {
    const l = outside.lines[0];
    expect(l.rateCheck.state).toBe('not_in_snapshot');
    expect(l.rateCheck.code).toBe(OUTSIDE);
    expect(l.computed?.value).toBe(base.lines[0].computed?.value);
    expect(JSON.stringify(l.computed)).not.toContain('"prov":"tariff"');
  });

  it('checkedSentence for matches', () => {
    const l = changed.lines.find((x: any, i: number) => i !== 1 && x.rateCheck?.state === 'matches');
    expect(l).toBeDefined();
    const { printed, code, edition } = l.rateCheck;
    expect(checkedSentence(l)).toBe(
      `Checked: the duty is the printed rate applied to the printed value, and ${printed} is the general rate of HTS ${code} in the ${edition}. ${tail(l)}`,
    );
  });

  it('checkedSentence for differs', () => {
    const l = changed.lines[1];
    const t = generalRate(code2)!;
    expect(checkedSentence(l)).toBe(
      `The notice applies 20%, but HTS ${code2} has a general rate of ${t.text} in the ${t.edition}; the duty is recomputed at ${t.text}. ${tail(l)}`,
    );
  });

  it('checkedSentence for not_in_snapshot', () => {
    expect(checkedSentence(outside.lines[0])).toBe(
      `Checked: the arithmetic at the printed rate. HTS ${OUTSIDE} is not in the bundled snapshot, so its rate is not checked. ${tail(outside.lines[0])}`,
    );
  });
});
