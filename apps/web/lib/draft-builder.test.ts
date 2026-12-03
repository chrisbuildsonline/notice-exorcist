import { beforeEach, describe, expect, it } from 'vitest';
import type { Assessment } from './assess';
import { buildDraft, canDraft, PhrasingRejected, skippedLines, type LineTariff } from './draft-builder';
import { segments } from './draft';
import { confirmationsFor, confirmFields } from './confirm';
import { canonicalDraft } from './hash';
import { fileNotice, getNotice } from './intake';
import { type NoticeView, noticeView, uncheckedCaption } from './notice-view';
import { freshDataDir, specimenBytes, UNSUPPORTED_RATE, withUnsupportedRate } from './test-env';

/** Files a specimen; with `confirm`, the user confirms every flagged value as read, as the notice page asks first. */
async function view(file: string, opts: { confirm?: boolean } = {}): Promise<NoticeView> {
  const { id, settled } = fileNotice({ bytes: specimenBytes(file), filename: file, source: 'upload' });
  await settled;
  const v = noticeView(getNotice(id)!, confirmationsFor(id));
  const a = v.assessment!;
  const flags = [...a.flags, ...a.lines.flatMap((l) => l.confirm)];
  if (!opts.confirm || !flags.length) return v;
  expect(confirmFields(id, flags.map((f) => ({ path: f.path, value: f.read ?? '' })))).toEqual({ ok: true });
  return noticeView(getNotice(id)!, confirmationsFor(id));
}

const towels: LineTariff = {
  candidates: [{ code: '6302.91.00', description: 'Toilet and kitchen linen, of cotton', rate: '9.1%', source: 'https://hts.usitc.gov', edition: '2026 Basic Edition', printed: true }],
  rulings: [{ number: 'N312345', date: '2020-05-01', title: 'The tariff classification of cotton towels', url: 'https://rulings.cbp.gov/ruling/N312345' }],
};

/**
 * The bundled Form 29 only disagrees on its fee line, so a duty line with a rate (and a ruling to cite) is made by hand:
 * a copy of the view in which line 1 states a duty above what the engine computed.
 */
function withLine1Disagreeing(v: NoticeView): NoticeView {
  const c = structuredClone(v);
  const l = c.assessment!.lines[0]!;
  l.state = 'disagrees';
  l.direction = 'over';
  l.stated = { value: '11000', prov: 'stated', source: 'page 1' };
  l.difference = { value: '663.8', prov: 'computed', source: 'duty-engine compare.difference' };
  return c;
}

const figIds = (p: string) => segments(p).flatMap((s) => (s.t === 'fig' ? [s.id] : []));
const citeIds = (p: string) => segments(p).flatMap((s) => (s.t === 'cite' ? [s.id] : []));
const textOf = (p: string) => segments(p).flatMap((s) => (s.t === 'text' ? [s.s] : [])).join('');

describe('a line whose rate text the engine rejects (R5)', () => {
  beforeEach(() => {
    freshDataDir();
    delete process.env.EXTRACT_MODE;
  });

  it('is unsupported with the stated figure kept, left out of the claims and listed as skipped', async () => {
    const id = await withUnsupportedRate();
    const v = noticeView(getNotice(id)!, confirmationsFor(id));
    const a = v.assessment!;
    const l = a.lines[2]!;
    expect(l.state).toBe('unsupported');
    expect(l.rateText).toBe(UNSUPPORTED_RATE);
    expect(l.stated?.prov).toBe('stated');
    expect([l.computed, l.difference, l.calc]).toEqual([null, null, null]);
    expect(a.flags).toEqual([]);
    expect(a.lines.flatMap((x) => x.confirm)).toEqual([]);
    // the checked lines still give an amount at stake, and the notice says once that one line counts as stated
    expect(a.lines[4]!.state).toBe('disagrees');
    expect(a.atStake).not.toBeNull();
    expect(uncheckedCaption(a)).toBe('1 line is not checked and counts as stated.');

    const d = buildDraft(v, []);
    expect(d.paragraphs.some((p) => p.startsWith('Line 3 '))).toBe(false);
    expect(d.figures.some((f) => f.id.startsWith('line3.'))).toBe(false);
    expect(skippedLines(v)).toEqual([{ label: l.label, reason: 'duty-engine cannot check its rate' }]);
    // skipped lines are not part of the hashed draft, so they cannot affect approval
    expect(Object.keys(d).sort()).toEqual(['citations', 'figures', 'paragraphs']);
    expect(canonicalDraft(d)).not.toMatch(/skipped/);
    // the unchecked line is named only in the total sentence, taken as printed, never as a claim of its own
    const named = d.paragraphs.filter((p) => /Line 3/.test(p));
    expect(named).toHaveLength(1);
    expect(named[0]).toMatch(/taken as printed/);
  });

  it('the caption counts every unchecked line, and is absent when there is none', () => {
    const a = (states: string[]) => ({ lines: states.map((state) => ({ state })) }) as unknown as Assessment;
    expect(uncheckedCaption(a(['verified', 'disagrees']))).toBeNull();
    expect(uncheckedCaption(a(['unsupported', 'unsupported', 'verified']))).toBe('2 lines are not checked and count as stated.');
  });
});

describe('buildDraft', () => {
  let form29: NoticeView;
  let feeOnly: NoticeView;
  beforeEach(async () => {
    freshDataDir();
    delete process.env.EXTRACT_MODE;
    feeOnly = await view('specimen-2-form29.pdf', { confirm: true });
    form29 = withLine1Disagreeing(feeOnly);
  });

  it('drafts the bundled Form 29 from its one disagreeing line, the Merchandise Processing Fee, citing the fee table', () => {
    const d = buildDraft(feeOnly, [null, null, null, null, null]);
    const fee = d.paragraphs.filter((p) => p.startsWith('Merchandise Processing Fee'));
    expect(fee).toHaveLength(1);
    expect(d.paragraphs.some((p) => /^Line \d /.test(p))).toBe(false);
    const byId = new Map(d.figures.map((f) => [f.id, f]));
    expect(byId.get('line5.stated')).toMatchObject({ value: '1038.23', prov: 'stated' });
    expect(byId.get('line5.computed')).toMatchObject({ value: '670.86', prov: 'computed' });
    expect(byId.get('line5.difference')).toMatchObject({ value: '367.37', prov: 'computed' });
    expect(byId.get('total.stated')).toMatchObject({ value: '17519.09', prov: 'stated' });
    expect(byId.get('total.computed')).toMatchObject({ value: '17151.72', prov: 'computed' });
    const sources = citeIds(fee[0]!).map((id) => d.citations.find((c) => c.id === id)!);
    expect(sources.find((c) => c.kind === 'fee')).toMatchObject({ href: expect.stringContaining('govinfo.gov'), label: expect.stringContaining('Federal Register') });
    expect(sources.find((c) => c.kind === 'notice')?.label).toMatch(/^Notice, page \d/);
  });

  it('drafts a reply for the disagreeing lines only, with every claim cited', () => {
    const d = buildDraft(form29, [towels]);
    expect(d.paragraphs.length).toBeGreaterThanOrEqual(4);
    // the disagreeing line 1 gets a paragraph; the verified lines do not
    expect(d.paragraphs.filter((p) => p.startsWith('Line 1 '))).toHaveLength(1);
    expect(d.paragraphs.some((p) => /^Line [2-5] /.test(p))).toBe(false);
    // a claim is any paragraph stating a fact: a figure or a number from the notice. Each one cites a source.
    // (the To:, From: and Re: header paragraphs before the greeting are not claims)
    // (nor is the sign-off after 'Sincerely,': placeholders, the importer, the date and the enclosures, F36 R3)
    const body = d.paragraphs.slice(0, d.paragraphs.indexOf('Sincerely,'));
    const claims = body.filter((p) => !/^(To|From|Re): /.test(textOf(p)) && (figIds(p).length > 0 || /\d/.test(textOf(p))));
    expect(claims.length).toBeGreaterThanOrEqual(3);
    for (const p of claims) expect(citeIds(p).length, p).toBeGreaterThan(0);
    // every cited id is in the sources list, and every source is cited, numbered in order of first use
    const cited = [...new Set(d.paragraphs.flatMap(citeIds))];
    expect(cited).toEqual(d.citations.map((c) => c.id));
    expect(d.citations.map((c) => c.kind).sort()).toEqual(expect.arrayContaining(['hts', 'notice', 'ruling']));
    const line1 = d.paragraphs.find((p) => p.startsWith('Line 1 '))!;
    const sources = citeIds(line1).map((id) => d.citations.find((c) => c.id === id)!);
    expect(sources.find((c) => c.kind === 'hts')).toMatchObject({ label: expect.stringContaining('6302.91.00'), href: expect.stringContaining('hts.usitc.gov') });
    expect(sources.find((c) => c.kind === 'ruling')).toMatchObject({ label: expect.stringContaining('N312345'), href: 'https://rulings.cbp.gov/ruling/N312345' });
    expect(sources.find((c) => c.kind === 'notice')?.label).toMatch(/^Notice, page \d/);
  });

  it('takes every figure from a provenance record and writes none as digits', () => {
    const d = buildDraft(form29, [towels]);
    const a = form29.assessment!;
    const line = a.lines[0]!;
    const byId = new Map(d.figures.map((f) => [f.id, f]));
    expect(byId.get('line1.stated')).toEqual({ id: 'line1.stated', ...line.stated });
    expect(byId.get('line1.computed')).toEqual({ id: 'line1.computed', ...line.computed });
    expect(byId.get('line1.difference')).toEqual({ id: 'line1.difference', ...line.difference });
    expect(byId.get('total.computed')).toEqual({ id: 'total.computed', ...a.totals.computedTotal });
    for (const f of d.figures) expect(['stated', 'computed', 'tariff']).toContain(f.prov);
    // every token names a figure in the list, and every listed figure is used
    const used = new Set(d.paragraphs.flatMap(figIds));
    expect([...used].sort()).toEqual(d.figures.map((f) => f.id).sort());
    // no money in the prose itself: no figure value, no currency sign, no two-decimal amount
    for (const p of d.paragraphs) {
      const t = textOf(p);
      expect(t).not.toMatch(/[$€£]|(?<![\d.])\d+\.\d\d(?![\d.])/);
      for (const f of d.figures) expect(t).not.toContain(f.value);
    }
  });

  it('quotes the rate text and HTS code verbatim from their records', () => {
    const line1 = buildDraft(form29, [towels]).paragraphs.find((p) => p.startsWith('Line 1 '))!;
    expect(line1).toContain('9.2%');
    expect(line1).toContain('6302.91.00');
    expect(line1).toContain('9.1%');
  });

  it('drafts without the tariff index, citing the notice alone', () => {
    const d = buildDraft(form29, [null]);
    // no ruling and no HTS search link without the index; the fee's own table citation is not from the index
    expect(d.citations.some((c) => c.kind === 'ruling' || c.href?.includes('hts.usitc.gov'))).toBe(false);
    expect(d.citations.some((c) => c.kind === 'notice')).toBe(true);
  });

  it('accepts model phrasing for the connective slots', () => {
    const d = buildDraft(form29, [towels], { opening: 'We have checked the notice line by line.', closing: 'Please review the lines above and reply in writing.' });
    expect(d.paragraphs.some((p) => p.includes('We have checked the notice line by line.'))).toBe(true);
    // the closing comes last before the sign-off (F36 R3)
    expect(d.paragraphs[d.paragraphs.indexOf('Sincerely,') - 1]).toBe('Please review the lines above and reply in writing.');
  });

  it.each([
    ['a bare amount', { closing: 'Please refund 57.96 to us.' }],
    ['a currency figure', { opening: 'You overcharged us $57.96.' }],
    ['a bare whole number', { closing: 'Reply within 30 days.' }],
    ['a hand-made token', { closing: 'The difference is {{fig:999.00}}.' }],
    ['an unknown figure token', { closing: 'The difference is {{fig:line9.difference}}.' }],
    ['an unknown slot', { total: 'All good' }],
    ['a non-string slot', { opening: 42 }],
  ])('rejects model output with %s', (_why, phrasing) => {
    expect(() => buildDraft(form29, [towels], phrasing)).toThrow(PhrasingRejected);
  });

  it('lets a slot quote a known figure as a token, not as digits', () => {
    const d = buildDraft(form29, [towels], { closing: 'We ask you to correct the duty of {{fig:line1.stated}}.' });
    expect(d.paragraphs[d.paragraphs.indexOf('Sincerely,') - 1]).toBe('We ask you to correct the duty of {{fig:line1.stated}}.');
  });

  it('only drafts a notice with a disagreeing line and nothing left to confirm', async () => {
    expect(canDraft(form29)).toBe(true);
    process.env.CONFIRM_BELOW = '0.96';
    try {
      const unconfirmed = await view('specimen-2-form29.pdf');
      const a = unconfirmed.assessment!;
      expect(a.flags.length + a.lines.flatMap((l) => l.confirm).length).toBeGreaterThan(0);
      expect(canDraft(unconfirmed)).toBe(false);
    } finally {
      delete process.env.CONFIRM_BELOW;
    }
    const atPeace = await view('specimen-1-form28.pdf');
    expect(canDraft(atPeace)).toBe(false);
    expect(() => buildDraft(atPeace, [])).toThrow(/nothing to dispute/);
  });
});
