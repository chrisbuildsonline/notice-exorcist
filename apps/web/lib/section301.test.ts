import { readFileSync } from 'node:fs';
import { extractNotice } from '@notice-exorcist/notice-extract';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { checkedSentence } from '../components/LinePanel';
import { assess } from './assess';
import { confirmationsFor, confirmFields } from './confirm';
import { SPECIMENS } from './db';
import { buildDraft } from './draft-builder';
import { explainLine } from './explain';
import { extractConfig, fileSpecimen, fixturesDir, getNotice } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir } from './test-env';
import * as s301 from './section301';
import { listByHeading, listOf, originOf } from './section301';
import { openTariff } from './tariff';

// F35 section-301: Section 301 Lists 1, 2, 3 and 4A are checked from a snapshot of HTS chapter 99.
// Prerequisite: bun run --cwd packages/tariff-data data:build

const FORM29 = 'specimen-2-form29';
const OLD_TAIL = 'Section 301 and other Chapter 99 duties are not in the snapshot and are not checked.';
const EXCLUSIONS = 'Exclusions and the 2024 increases (9903.91) are not checked.';
const UNLISTED = '3924.10.40.00'; // on no Section 301 list

/** The snapshot's edition, as the module exports it. */
const EDITION: string = (s301 as any).edition ?? (s301 as any).EDITION;

/** The Form 29's recorded reading, as the store replays it (as in rate-check.test.ts). */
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

const clone = <T>(x: T): T => structuredClone(x);

/** Adds `(origin: X)` to every line's description. */
function withOrigin(r: any, origin: (i: number) => string) {
  noticeLines(r.notice).forEach((l, i) => {
    const k = keyOf(l, /desc/i);
    setText(l, k, `${text(l[k]) ?? ''} (origin: ${origin(i)})`);
  });
}

/** Appends a Section 301 line covering line `n` (1-based), with the covered line's value. */
function add301(r: any, n: number, rate: string, duty: string, heading = '9903.88.03'): number {
  const lines = noticeLines(r.notice);
  const l = clone(lines[n - 1]!);
  setText(l, keyOf(l, /hts/i), heading);
  setText(l, keyOf(l, /rate/i), rate);
  setText(l, keyOf(l, /duty/i), duty);
  setText(l, keyOf(l, /desc/i), `Section 301 duty on line ${n}`);
  lines.push(l);
  return lines.length - 1;
}

/** The Section 301 sentence and the exclusions sentence, as R3 has them. */
function expectEnding(line: any, sentence: string) {
  const s = checkedSentence(line);
  expect(s.endsWith(`${sentence} ${EXCLUSIONS}`)).toBe(true);
  expect(s.split(EXCLUSIONS).length - 1).toBe(1);
  expect(s).not.toContain(OLD_TAIL);
}

/** F36 R2.4, R2.5: a 9903.88 line says only what it was checked against, then the exclusions sentence. */
function expectOnlyChecked(line: any) {
  const { list, heading, edition, note } = line.section301;
  expect(checkedSentence(line)).toBe(`Checked against Section 301 ${list} (${heading}, HTS ${edition} ${note}). ${EXCLUSIONS}`);
}

beforeAll(() => {
  expect(openTariff(), 'the tariff index is built').not.toBeNull();
});

describe('Section 301 lookups (R1)', () => {
  it('listOf gives List 3 at 25% for 4202.32.10.00', () => {
    const e = listOf('4202.32.10.00');
    expect(e).not.toBeNull();
    expect(e!.list).toBe('List 3');
    expect(e!.rate).toBe('25%');
    expect(e!.heading).toBe('9903.88.03');
    expect(e!.codes).toContain('4202.32.10');
    expect(typeof e!.note).toBe('string');
  });

  it('listOf gives List 4A at 7.5% for 6302.91.00', () => {
    const e = listOf('6302.91.00');
    expect(e).not.toBeNull();
    expect(e!.list).toBe('List 4A');
    expect(e!.rate).toBe('7.5%');
    expect(e!.heading).toBe('9903.88.15');
  });

  it('listOf gives null for a code on no list', () => {
    expect(listOf('3924.10.40')).toBeNull();
  });

  it('listByHeading gives List 3 for 9903.88.03 and null for an unknown heading', () => {
    expect(listByHeading('9903.88.03')?.list).toBe('List 3');
    expect(listByHeading('9903.88.99')).toBeNull();
  });

  it('originOf reads the origin from a description', () => {
    expect(originOf('Card wallets (origin: Vietnam)')).toBe('Vietnam');
    expect(originOf('Card wallets')).toBeNull();
  });

  it('exports the edition', () => {
    expect(typeof EDITION).toBe('string');
    expect(EDITION.length).toBeGreaterThan(0);
  });

  it('is synchronous', () => {
    expect((listOf('4202.32.10.00') as unknown) instanceof Promise).toBe(false);
  });
});

describe('Section 301 lines are checked (R2, R3)', () => {
  let base: any;
  let code2: string;
  let vietnam: any;
  let vietnamAt: number;
  let china: any;
  let chinaAt: number;
  let rate: any;
  let rateAt: number;
  let unlisted: any;
  let unlistedAt: number;
  let missing: any;

  beforeAll(async () => {
    const r = await heroReading();
    base = assess(clone(r) as any);
    const l2 = noticeLines(r.notice)[1]!;
    code2 = text(l2[keyOf(l2, /hts/i)])!;

    const v = clone(r);
    withOrigin(v, () => 'Vietnam');
    vietnamAt = add301(v, 2, '25%', '14467.5');
    vietnam = assess(v as any);

    const c = clone(r);
    withOrigin(c, () => 'China');
    chinaAt = add301(c, 2, '25%', '14467.5');
    china = assess(c as any);

    const t = clone(r);
    withOrigin(t, () => 'China');
    rateAt = add301(t, 2, '7.5%', '4340.25');
    rate = assess(t as any);

    const u = clone(r);
    withOrigin(u, () => 'China');
    const l1 = noticeLines(u.notice)[0]!;
    setText(l1, keyOf(l1, /hts/i), UNLISTED);
    unlistedAt = add301(u, 1, '25%', '100');
    unlisted = assess(u as any);

    const m = clone(r);
    withOrigin(m, () => 'China');
    missing = assess(m as any);
  });

  it('a Section 301 line for a line from Vietnam is not_china, 0.00 computed, and disagrees', () => {
    const l = vietnam.lines[vietnamAt];
    expect(l.section301).toMatchObject({ state: 'not_china', list: 'List 3', heading: '9903.88.03', rate: '25%', origin: 'Vietnam' });
    expect(Number(l.computed?.value)).toBe(0);
    const json = JSON.stringify(l.computed);
    expect(json).toContain('"prov":"computed"');
    expect(json).toContain('List 3');
    expect(json).toContain('9903.88.03');
    expect(Number(l.stated?.value)).toBe(14467.5);
    expect(l.state).toBe('disagrees');
  });

  it('a Section 301 line for a line from China at the list rate is ok', () => {
    const l = china.lines[chinaAt];
    expect(l.section301).toMatchObject({ state: 'ok', list: 'List 3', heading: '9903.88.03', rate: '25%', origin: 'China' });
    expect(Number(l.computed?.value)).toBe(14467.5);
    expect(l.state).not.toBe('disagrees');
  });

  it('a Section 301 line at 7.5% for a List 3 line is rate, recomputed at 25%, and disagrees', () => {
    const l = rate.lines[rateAt];
    expect(l.section301).toMatchObject({ state: 'rate', list: 'List 3', heading: '9903.88.03', rate: '25%', origin: 'China' });
    expect(Number(l.computed?.value)).toBe(14467.5);
    expect(Number(l.stated?.value)).toBe(4340.25);
    expect(l.state).toBe('disagrees');
  });

  it('a Section 301 line covering a code on no list is not_listed, 0.00', () => {
    const l = unlisted.lines[unlistedAt];
    expect(l.section301).toMatchObject({ state: 'not_listed', list: 'List 3', heading: '9903.88.03' });
    expect(String(l.section301.covered)).toContain('3924.10.40');
    expect(Number(l.computed?.value)).toBe(0);
    expect(JSON.stringify(l.computed)).toContain('"prov":"computed"');
    expect(l.state).toBe('disagrees');
  });

  it('a China line on a list that no Section 301 line covers is missing, its duty unchanged', () => {
    const l = missing.lines[1];
    expect(l.section301).toMatchObject({ state: 'missing', list: 'List 3', heading: '9903.88.03', rate: '25%', origin: 'China' });
    expect(l.computed?.value).toBe(base.lines[1].computed?.value);
    expect(l.state).toBe(base.lines[1].state);
  });

  it('lines with no origin and no Section 301 line are origin_unknown when listed, else have no section301 (F36 R1.2)', () => {
    let listed = 0;
    for (const l of base.lines) {
      const entry = l.hts ? listOf(l.hts) : null;
      if (!entry) {
        expect(l.section301).toBeUndefined();
        continue;
      }
      listed++;
      expect(l.section301).toMatchObject({ state: 'origin_unknown', list: entry.list, heading: entry.heading, rate: entry.rate, origin: null, covered: l.hts });
    }
    expect(listed).toBeGreaterThan(0);
  });

  it('a covered line from Vietnam has no section301', () => {
    // F36 R6.2: the covered product line now says where its 301 duty is charged.
    expect(vietnam.lines[1].section301).toMatchObject({ state: 'charged' });
    // The 301 line is a copy of line 2 (add301), so its printed number is 2.
    expect(String(vietnam.lines[1].section301.chargedOn)).toBe('2');
  });

  it('checkedSentence for not_china', () => {
    expect(vietnam.lines[vietnamAt].section301.state).toBe('not_china');
    expectOnlyChecked(vietnam.lines[vietnamAt]);
  });

  it('checkedSentence for not_listed', () => {
    expect(unlisted.lines[unlistedAt].section301.state).toBe('not_listed');
    expectOnlyChecked(unlisted.lines[unlistedAt]);
  });

  it('checkedSentence for rate', () => {
    expect(rate.lines[rateAt].section301.state).toBe('rate');
    expectOnlyChecked(rate.lines[rateAt]);
  });

  it('checkedSentence for ok', () => {
    expect(china.lines[chinaAt].section301.state).toBe('ok');
    expectOnlyChecked(china.lines[chinaAt]);
  });

  it('checkedSentence for missing', () => {
    expectEnding(missing.lines[1], 'Section 301 List 3 (9903.88.03) lists this code at 25% for products of China, but the notice charges none.');
  });

  it('checkedSentence for a listed line with no printed origin (F36 R2.3)', () => {
    expect(code2).toBeTruthy();
    const { state, list, heading, rate } = base.lines[0].section301;
    expect(state).toBe('origin_unknown');
    expectEnding(
      base.lines[0],
      `Origin unknown: Section 301 ${list} (${heading}) lists this code at ${rate} for products of China, and the notice prints no origin, so Section 301 may apply.`,
    );
  });

  it('explainLine for not_china (R5.2)', () => {
    expect(explainLine(vietnam.lines[vietnamAt])).toBe(
      'Section 301 List 3 (heading 9903.88.03) applies only to products of China, and the goods this line covers are printed as from Vietnam. Duty-engine recomputed it as nothing due. The notice figure stays as printed, with the recomputed one beside it.',
    );
  });

  it('explainLine for not_listed (R5.3)', () => {
    expect(explainLine(unlisted.lines[unlistedAt])).toBe(
      'The goods this line covers are under a code that is not on Section 301 List 3 (heading 9903.88.03). Duty-engine recomputed it as nothing due. The notice figure stays as printed, with the recomputed one beside it.',
    );
  });

  it('explainLine for rate (R5.4)', () => {
    expect(explainLine(rate.lines[rateAt])).toBe(
      'The 7.5% rate printed on the notice is not the rate of Section 301 List 3 (heading 9903.88.03). Duty-engine recomputed it at the list rate. The notice figure stays as printed, with the recomputed one beside it.',
    );
  });

  it('explainLine for ok (R5.5)', () => {
    expect(explainLine(china.lines[chinaAt])).toBe(
      "The notice's figure for this line matches the 25% rate of Section 301 List 3 (heading 9903.88.03). Nothing to dispute here.",
    );
  });

  it('explainLine for an origin_unknown line keeps today\'s text (R5.6, F36 R1.4)', () => {
    const l = base.lines[1];
    expect(l.section301?.state).toBe('origin_unknown');
    expect(l.rateText).toBeTruthy();
    const today: Record<string, string> = {
      disagrees: `The notice's figure for this line does not match the ${l.rateText} rate printed on the notice. Duty-engine recomputed it from the values on the notice. The notice figure stays as printed, with the recomputed one beside it.`,
      verified: `The notice's figure for this line matches the ${l.rateText} rate printed on the notice. Nothing to dispute here.`,
    };
    expect(Object.keys(today)).toContain(l.state);
    expect(explainLine(l)).toBe(today[l.state]);
  });
});

describe('the reply letter states the Section 301 finding (R4)', () => {
  const SPECIMEN_301 = 'specimen-5-form29-301';

  /** Files the specimen and confirms its flagged fields as read, as dispute-route.test.ts does. */
  async function view301() {
    const filed = fileSpecimen(SPECIMEN_301);
    expect(filed, `the bundled specimen ${SPECIMEN_301}`).toBeDefined();
    const { id: noticeId, settled } = filed!;
    await settled;
    const a = noticeView(getNotice(noticeId)!).assessment!;
    const values = [...a.flags, ...a.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: f.read ?? '' }));
    if (values.length) expect(confirmFields(noticeId, values)).toEqual({ ok: true });
    return noticeView(getNotice(noticeId)!, confirmationsFor(noticeId));
  }

  /** Tariff results for line 2 with a printed candidate and a ruling, which R4.2 leaves out. */
  const tariff: any = [
    { candidates: [], rulings: [] },
    {
      candidates: [{ printed: true, code: '9903.88.03', rate: '25%', edition: 'PRINTED-EDITION-MARK' }],
      rulings: [{ number: 'N999999', title: 'RULING-MARK', url: 'https://rulings.cbp.gov/ruling/N999999' }],
    },
  ];

  let d: any;
  let line2: any;

  beforeEach(async () => {
    freshDataDir();
    const v = await view301();
    line2 = v.assessment!.lines[1] as any;
    d = buildDraft(v, tariff);
  });

  it('line 2 is the not_china Section 301 line covering line 1 from Vietnam', () => {
    expect(line2.section301).toMatchObject({ state: 'not_china', list: 'List 3', heading: '9903.88.03', note: 'U.S. note 20(f)', origin: 'Vietnam' });
    expect(line2.state).toBe('disagrees');
    expect(Number(line2.stated?.value)).toBe(24100);
    expect(Number(line2.computed?.value)).toBe(0);
  });

  it('the paragraphs hold the not_china sentence with Vietnam (R4.3)', () => {
    const p = d.paragraphs.find((x: string) => x.includes('Heading 9903.88.03 (Section 301 List 3'));
    expect(p, 'a paragraph with the R4.3 sentence').toBeDefined();
    const head = `Heading 9903.88.03 (Section 301 List 3, HTS ${EDITION} chapter 99 U.S. note 20(f)) applies only to products of China, and the notice prints the origin of the goods it covers as Vietnam, so no Section 301 duty is due: `;
    expect(p).toContain(head);
    const rest = p.slice(p.indexOf(head) + head.length);
    expect(rest).toContain(', an overcharge of ');
    // the figures are placed with fig(...), from the line's own records
    const computed2 = d.figures.find((f: any) => f.id === 'line2.computed');
    expect(computed2).toMatchObject({ prov: 'computed' });
    expect(Number(computed2?.value)).toBe(0);
    expect(d.figures.find((f: any) => f.id === 'line2.difference')).toBeDefined();
    expect(Number(d.figures.find((f: any) => f.id === 'line2.stated')?.value)).toBe(24100);
  });

  it('cites the Section 301 heading once (R4.7)', () => {
    const label = `Section 301 List 3 · 9903.88.03 · U.S. note 20(f) · HTS ${EDITION}`;
    const hits = d.citations.filter((c: any) => c.label === label);
    expect(hits).toHaveLength(1);
    expect(hits[0]).toMatchObject({ kind: 'hts', href: 'https://hts.usitc.gov/search?query=9903.88.03' });
  });

  it('line 2 has no Applying, printed-rate or CROSS ruling sentence (R4.1, R4.2)', () => {
    const p = d.paragraphs.find((x: string) => x.includes('Heading 9903.88.03 (Section 301 List 3'))!;
    expect(p).not.toContain('Applying');
    expect(p).not.toContain('lists a general rate of');
    expect(p).not.toContain('CROSS ruling');
    const all = d.paragraphs.join('\n');
    expect(all).not.toContain('PRINTED-EDITION-MARK');
    expect(all).not.toContain('N999999');
    expect(d.citations.some((c: any) => c.kind === 'ruling')).toBe(false);
  });
});
