import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { DraftEditor } from '../components/DraftEditor';
import { LinePanel, checkedSentence } from '../components/LinePanel';
import { confirmationsFor, confirmFields } from './confirm';
import type { DraftView } from './draft';
import { buildDraft } from './draft-builder';
import { explainLine } from './explain';
import { fileSpecimen, getNotice } from './intake';
import { noticeView } from './notice-view';
import { pdfHtml, trailOf } from './pdf';
import { freshDataDir } from './test-env';

// F36: origin unknown, what the line panel says it checked, the letter asks for the basis of an origin finding,
// letter figures show the amount only, and duty-free and no-301 lines say so in the trail.

async function view(id: string) {
  const { id: noticeId, settled } = fileSpecimen(id)!;
  await settled;
  const a = noticeView(getNotice(noticeId)!).assessment!;
  // confirmed as read; the courier recording reads its notice type as nothing, so it is typed as printed
  const values = [...a.flags, ...a.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: f.read ?? 'Duty and Tax Invoice' }));
  if (values.length) expect(confirmFields(noticeId, values)).toEqual({ ok: true });
  return noticeView(getNotice(noticeId)!, confirmationsFor(noticeId));
}

async function assessment(id: string) {
  return (await view(id)).assessment!;
}

type Line = Awaited<ReturnType<typeof assessment>>['lines'][number];

function lineByHts(lines: Line[], hts: string): Line {
  const l = lines.find((x) => x.hts === hts);
  expect(l, `a line with hts ${hts}`).toBeTruthy();
  return l!;
}

const textOf = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/\s+/g, ' ');

const EXCLUSIONS = /exclusion/gi;

const ORIGIN_UNKNOWN_4A =
  'Origin unknown: Section 301 List 4A (9903.88.15) lists this code at 7.5% for products of China, and the notice prints no origin, so Section 301 may apply.';

const ORIGIN_EVIDENCE =
  "Enclosures: the calculation trail; for line 2, evidence of origin: the supplier's certificate of origin; production records from the factory (bills of materials, purchase records for the materials, work orders); the commercial invoice and packing list; the bill of lading or air waybill showing the port of loading.";

const BASIS =
  'If CBP has found that these goods are of Chinese origin, for example after a review of where they were last substantially transformed or whether they were transshipped, we ask for the basis of that finding. We enclose evidence of their Vietnam origin, listed below.';

describe('origin-dispute', () => {
  beforeEach(() => {
    freshDataDir();
  });

  // Task 1, R1.1 to R1.4
  it('a listed courier line with no printed origin is origin unknown, and its duty and state do not change', async () => {
    const a = await assessment('specimen-3-courier');
    for (const hts of ['7117.19.90.00', '6307.10.20']) {
      const l = lineByHts(a.lines, hts);
      expect(l.section301).toMatchObject({ state: 'origin_unknown', origin: null, covered: hts });
      expect(String(l.section301!.list)).toContain('4A');
      expect(l.section301!.heading).toBeTruthy();
      expect(l.section301!.rate).toBeTruthy();
      expect(l.section301!.note).toBeTruthy();
      expect(l.section301!.edition).toBeTruthy();
      // the courier's line duties are right; only its MPF is over
      expect(l.state).toBe('verified');
      expect(l.calc?.result.value).toBe(l.stated?.value);
      const missing = { ...l, section301: { ...l.section301!, state: 'missing' } } as unknown as Line;
      expect(explainLine(l)).toEqual(explainLine(missing));
    }
  });

  // Task 2, R2.1 to R2.3, R2.5
  it('the line panel: nothing checked on the MPF, and may apply on a listed line with no origin', async () => {
    const a = await assessment('specimen-3-courier');
    const mpf = a.lines.find((l) => !l.hts);
    expect(mpf, 'a fee line with no hts').toBeTruthy();
    expect(checkedSentence(mpf!)).toBe('');

    const rests: string[] = [];
    for (const hts of ['7117.19.90.00', '6307.10.20']) {
      const s = checkedSentence(lineByHts(a.lines, hts));
      // R2.3: the rate-check sentence (rate-check R3), then the origin-unknown sentence, then the exclusions sentence once
      const at = s.indexOf(` ${ORIGIN_UNKNOWN_4A} `);
      expect(at, 'a rate-check sentence before the origin-unknown sentence').toBeGreaterThan(0);
      const rest = s.slice(at + ORIGIN_UNKNOWN_4A.length + 2);
      expect(rest.match(EXCLUSIONS)?.length).toBe(1);
      rests.push(rest);
    }
    expect(rests[0]).toBe(rests[1]);
  });

  // Task 2, R2.4 to R2.6
  it('the line panel on a 9903.88 line: only what it was checked against, and no candidates or rulings', async () => {
    const courier = await assessment('specimen-3-courier');
    const courierSentence = checkedSentence(lineByHts(courier.lines, '6307.10.20'));
    const exclusions = courierSentence.slice(courierSentence.indexOf(` ${ORIGIN_UNKNOWN_4A} `) + ORIGIN_UNKNOWN_4A.length + 2);
    freshDataDir();
    const a = await assessment('specimen-5-form29-301');
    const l = lineByHts(a.lines, '9903.88.03');
    const s301 = l.section301!;
    expect(s301.state).toBe('not_china');
    const first = `Checked against Section 301 List 3 (9903.88.03, HTS ${s301.edition} ${s301.note}).`;
    const s = checkedSentence(l);
    expect(s.startsWith(`${first} `)).toBe(true);
    const rest = s.slice(first.length + 1);
    expect(rest.match(EXCLUSIONS)?.length).toBe(1);
    expect(rest).toBe(exclusions);

    const html = renderToStaticMarkup(createElement(LinePanel, { line: l, noticeId: 'origin-dispute-notice', backHref: '/', tariff: null, className: '' }));
    const text = textOf(html);
    expect(text).toContain(
      'No HTS candidates or CROSS rulings: 9903.88.03 is a chapter 99 heading for an additional duty, not a classification of goods.',
    );
    expect(text).not.toContain('Candidate HTS codes');
    expect(text.match(/CROSS rulings/g)?.length).toBe(1);
  });

  // Task 3, R3.1
  it('the letter asks for the basis of an origin finding and encloses origin evidence', async () => {
    const d = buildDraft(await view('specimen-5-form29-301'), []);
    const withBasis = d.paragraphs.filter((p) => p.includes(BASIS));
    expect(withBasis).toHaveLength(1);
    // the not_china sentence comes first in the same paragraph
    const p = withBasis[0]!;
    expect(p.indexOf(BASIS)).toBeGreaterThan(0);
    expect(p.slice(0, p.indexOf(BASIS))).toContain('Vietnam');
  });

  // Task 3, R3.2 to R3.4
  it('the letter ends like a letter: sign-off, importer, date, enclosures', async () => {
    const v = await view('specimen-5-form29-301');
    const importer = v.assessment!.parties!.importerName;
    expect(importer).toBeTruthy();
    const d = buildDraft(v, []);
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    expect(d.paragraphs.slice(-6)).toEqual(['Sincerely,', '[Your name]', '[Your title]', importer!, date, ORIGIN_EVIDENCE]);
  });

  // Task 4, R4.1, R4.2
  it('the editor shows a letter figure as its amount, with provenance in its title and description only', async () => {
    const d = buildDraft(await view('specimen-5-form29-301'), []);
    const draft = { ...d, id: 'origin-dispute-draft', state: 'draft', hash: '' } as unknown as DraftView;
    const html = renderToStaticMarkup(createElement(DraftEditor, { draft }));
    // visible text: drop screen-reader-only text, tooltips and popovers, which are not shown in the letter body
    const shown = html
      .replace(/<span[^>]*class="[^"]*sr-only[^"]*"[^>]*>[^<]*<\/span>/g, '')
      .replace(/<span[^>]*role="tooltip"[^>]*>[^<]*<\/span>/g, '')
      .replace(/<span[^>]*popover="[^"]*"[^>]*>(?:(?!<\/span><\/span>).)*<\/span>/g, '');
    const visible = textOf(shown);
    expect(visible).toContain('$24,100.00');
    expect(visible).not.toMatch(/\b(stated|computed)\b/);

    // the token of the stated line 2 duty, $24,100.00; its provenance may sit on the token or on the figure inside it
    const at = html.indexOf('data-token="fig:line2.stated"');
    expect(at, 'the figure token fig:line2.stated').toBeGreaterThan(0);
    const next = html.indexOf('data-token=', at + 1);
    const tag = html.slice(at, next > 0 ? next : undefined);
    expect(tag).toMatch(/title="[^"]*(stated|computed)/);
    expect(tag).toMatch(/aria-description="[^"]*(stated|computed)|aria-describedby="[^"]+"/);
  });

  // Task 4, R4.1, R4.3
  it('the PDF prints letter figures with no tag and keeps the tags in the calculation trail', async () => {
    const v = await view('specimen-5-form29-301');
    const d = buildDraft(v, []);
    const html = pdfHtml({
      title: 'Reply',
      subtitle: 'Entry',
      content: d,
      hash: '0'.repeat(64),
      trail: trailOf(v.assessment!),
    });
    const body = html.slice(html.indexOf('</style>'));
    const cut = body.indexOf('class="trail"');
    expect(cut).toBeGreaterThan(0);
    const letter = textOf(body.slice(0, cut));
    const trail = textOf(body.slice(cut));
    expect(letter).toContain('$24,100.00');
    expect(letter).not.toContain('(stated)');
    expect(letter).not.toContain('(computed)');
    expect(trail).toMatch(/\(stated\)/);
    expect(trail).toMatch(/\(computed\)/);
  });

  // Task 5, R5.1 to R5.3
  it('a duty-free line says so in the trail, with no × rate (Free) or × 0', async () => {
    const a = await assessment('specimen-4-form29-rate');
    const free = lineByHts(a.lines, '9403.60.80');
    expect(free.calc?.formula).toBe('This line is duty-free under HTS 9403.60.80');
    const sub = free.calc!.substitution.map((x) => (x.t === 'text' ? x.s : '')).join('');
    expect(sub).toBe('no duty');
    for (const t of trailOf(a)) {
      const all = [t.calc.formula, ...t.calc.substitution.map((x) => (x.t === 'text' ? x.s : x.key))].join(' ');
      expect(all).not.toContain('× rate (Free)');
      expect(all).not.toMatch(/× 0(?![.,\d])/);
    }
  });

  // Task 5, R5.4
  it('a 9903.88 line on goods not of China says no Section 301 duty is due in the trail', async () => {
    const a = await assessment('specimen-5-form29-301');
    const l = lineByHts(a.lines, '9903.88.03');
    expect(l.calc?.formula).toBe(
      'No Section 301 duty is due: heading 9903.88.03 applies only to products of China, and these goods are printed as from Vietnam',
    );
  });

  // Task 7, R6.1 to R6.6: line 1 is covered by line 2 (9903.88.03), line 3 by line 4 (9903.88.15)
  const CHARGED = [
    { heading: '9903.88.03', list: 'List 3', chargedOn: 2 },
    { heading: '9903.88.15', list: 'List 4A', chargedOn: 4 },
  ];

  it('a product line whose 301 duty is on a 9903.88 line is charged, and its duty and state do not change', async () => {
    const a = await assessment('specimen-5-form29-301');
    for (const c of CHARGED) {
      const covering = lineByHts(a.lines, c.heading);
      const covered = covering.section301?.covered;
      expect(covered, `the hts that ${c.heading} covers`).toBeTruthy();
      const l = lineByHts(a.lines, covered!);
      expect(l.section301).toMatchObject({ state: 'charged', heading: c.heading, covered });
      expect(String(l.section301!.list)).toContain(c.list.replace('List ', ''));
      expect(String((l.section301 as { chargedOn?: unknown }).chargedOn)).toBe(String(c.chargedOn));
      expect(l.section301!.rate).toBe(covering.section301!.rate);
      expect(l.section301!.note).toBe(covering.section301!.note);
      expect(l.section301!.edition).toBe(covering.section301!.edition);
      // only line 2 of this notice disagrees; lines 1 and 3 are right as printed
      expect(l.state).toBe('verified');
      expect(l.calc?.result.value).toBe(l.stated?.value);
      // the covering 9903.88 line keeps its own finding
      expect(covering.section301!.state).not.toBe('charged');
      const missing = { ...l, section301: { ...l.section301!, state: 'missing' } } as unknown as Line;
      expect(explainLine(l)).toEqual(explainLine(missing));
    }
  });

  it('the line panel on a charged line names the line and heading the 301 duty is charged on', async () => {
    const a = await assessment('specimen-5-form29-301');
    for (const c of CHARGED) {
      const covered = lineByHts(a.lines, c.heading).section301!.covered!;
      const s = checkedSentence(lineByHts(a.lines, covered));
      const sentence = `Its Section 301 duty is charged on line ${c.chargedOn} (${c.heading}).`;
      // R6.5: the rate-check sentence, then this sentence once, then the exclusions sentence once
      const at = s.indexOf(` ${sentence} `);
      expect(at, `a rate-check sentence before "${sentence}"`).toBeGreaterThan(0);
      expect(s.split(sentence)).toHaveLength(2);
      expect(s.slice(0, at).match(EXCLUSIONS)).toBeNull();
      expect(s.slice(at + sentence.length + 2).match(EXCLUSIONS)?.length).toBe(1);
      // R6.6
      expect(s).not.toContain('this line has no 301 duty');
    }
  });
});
