import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { ConfirmFields } from '../components/ConfirmForm';
import { assess } from './assess';
import { confirmationsFor, confirmFields } from './confirm';
import { citeToken, figToken } from './draft';
import { buildDraft } from './draft-builder';
import { contentOf, ensureDraft } from './drafts';
import { draftHash } from './hash';
import { fileSpecimen, getNotice } from './intake';
import { noticeView } from './notice-view';
import { renderPdf, trailOf } from './pdf';
import { freshDataDir } from './test-env';

// F33 (.kiro/specs/judge-ready): the confirm step needs no guessing, one recomputed total, a usable letter.
const COURIER_NOTE = 'The reader read the courier here. Type the importer printed on the invoice, not the courier.';
const TITLE_NOTE = 'The title printed at the top of the paper.';
// What the courier invoice prints, typed in at the confirm step.
const COURIER_TYPED: Record<string, string> = {
  'importer.name': 'Marigold Thimble Studio',
  'importer.address': '9 Wrenfield Court, Portland, OR 97214',
  noticeType: 'Duty and Tax Invoice',
};

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

/** Files a specimen and reads it before anything is confirmed. */
async function filed(specimen: 'specimen-3-courier' | 'specimen-2-form29') {
  const { id, settled } = fileSpecimen(specimen)!;
  await settled;
  return id;
}

/** Files a specimen and confirms every flag: the typed value where given, else the value as read. */
async function confirmed(specimen: 'specimen-3-courier' | 'specimen-2-form29', typed: Record<string, string> = {}) {
  const id = await filed(specimen);
  const a = noticeView(getNotice(id)!).assessment!;
  const values = [...a.flags, ...a.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: typed[f.path] ?? f.read ?? '' }));
  if (values.length) expect(confirmFields(id, values)).toEqual({ ok: true });
  return { id, view: noticeView(getNotice(id)!, confirmationsFor(id)) };
}

/** The draft's paragraphs with each figure token replaced by its value and each citation token removed. */
function plain(d: ReturnType<typeof buildDraft>) {
  return d.paragraphs.map((p) => {
    let out = p;
    for (const f of d.figures) out = out.split(figToken(f.id)).join(f.value);
    for (const c of d.citations) out = out.split(citeToken(c.id)).join('');
    return out;
  });
}

describe('R1: the confirm step needs no guessing', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('the importer flags carry the courier note; the notice type flag carries the title note and a suggestion', async () => {
    const id = await filed('specimen-3-courier');
    const flags = noticeView(getNotice(id)!, confirmationsFor(id)).assessment!.flags;
    // a specimen's printed importer is known, so its courier note says the field is filled in (courier-prefill.test.ts)
    const SPECIMEN_NOTE = 'The reader read the courier here. Filled in with the importer this specimen prints; check it on the scan.';
    expect(flags.find((f) => f.path === 'importer.name')).toMatchObject({ note: SPECIMEN_NOTE });
    expect(flags.find((f) => f.path === 'importer.address')).toMatchObject({ note: SPECIMEN_NOTE });
    // the assessment itself, as for an uploaded invoice, keeps the note that asks for the importer
    expect(assess(JSON.parse(getNotice(id)!.extracted_json!)).flags.find((f) => f.path === 'importer.name')).toMatchObject({ note: COURIER_NOTE });
    const type = flags.find((f) => f.path === 'noticeType')!;
    expect(type).toBeDefined();
    expect(type.read ?? '').toBe('');
    expect(type).toMatchObject({ note: TITLE_NOTE, suggestion: 'Duty and Tax Invoice' });
  });

  it('ConfirmForm pre-fills the suggested title in an editable input and shows the notes under the fields', async () => {
    const id = await filed('specimen-3-courier');
    const flags = noticeView(getNotice(id)!, confirmationsFor(id)).assessment!.flags;
    const html = renderToStaticMarkup(
      <ConfirmFields id="cf" flags={flags} typed={{}} error={null} fieldErrors={{}} title="Confirm fields" busy={false} />,
    );
    const input = html.match(/<input[^>]*name="noticeType"[^>]*>/)?.[0];
    expect(input).toBeDefined();
    expect(input).toContain('value="Duty and Tax Invoice"');
    expect(input).not.toMatch(/\b(readonly|disabled)\b/i);
    // the specimen's printed importer is in the importer inputs, so one press confirms the courier example
    expect(html.match(/<input[^>]*name="importer.name"[^>]*>/)?.[0]).toContain('value="Marigold Thimble Studio"');
    const t = text(html);
    expect(t).toContain('Filled in with the importer this specimen prints; check it on the scan.');
    expect(t).toContain(TITLE_NOTE);
  });
});

describe('R2: one recomputed total everywhere', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('the courier total formula says the lines the engine cannot check are taken as printed', async () => {
    const totals = JSON.stringify((await confirmed('specimen-3-courier', COURIER_TYPED)).view.assessment!.totals);
    expect(totals).toContain('total = the recomputed lines, plus lines the engine cannot check taken as printed');
    expect(totals).not.toContain('total = the sum of the checked lines');
  });

  it('the Form 29 total formula stays the sum of the checked lines', async () => {
    const totals = JSON.stringify((await confirmed('specimen-2-form29')).view.assessment!.totals);
    expect(totals).toContain('total = the sum of the checked lines');
  });

  it('the courier letter names the fee taken as printed and the recomputed total 170.51', async () => {
    const all = plain(buildDraft((await confirmed('specimen-3-courier', COURIER_TYPED)).view, [])).join('\n');
    // figure values are plain decimals ('18'), fixed by Claude Code after run 44
    expect(all).toMatch(/while the recomputed total, including the .+ of 18(\.00)? taken as printed, is 170\.51/);
    expect(all).not.toContain('while the checked lines add up to');
    expect(all).not.toContain('152.51');
  });

  it('the Form 29 letter keeps the checked lines sentence', async () => {
    const all = plain(buildDraft((await confirmed('specimen-2-form29')).view, [])).join('\n');
    expect(all).toMatch(/while the checked lines add up to \d/);
    expect(all).not.toContain('while the recomputed total, including');
  });
});

describe('R3: a usable letter', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('the courier draft starts with To, From and Re before the greeting', async () => {
    const p = plain(buildDraft((await confirmed('specimen-3-courier', COURIER_TYPED)).view, []));
    expect(p[0]).toBe('To: Tumbleweed Air Parcel');
    expect(p[1]).toMatch(/^From: Marigold Thimble Studio, /);
    expect(p[1]).toContain('9 Wrenfield Court');
    expect(p[2]).toMatch(/^Re: /);
    for (const ref of ['TAP-448120', '7731 0492 5586', 'ZZ9-0431962-4']) expect(p[2]).toContain(ref);
    // a courier draft greets 'Hello,' (fixed by Claude Code after run 44)
    const greeting = p.findIndex((x) => x === 'Hello,');
    expect(greeting).toBeGreaterThan(2);
  });

  it('the Form 29 draft is addressed to CBP at its port and cites its entry number', async () => {
    const { view } = await confirmed('specimen-2-form29');
    // the entry number from the notice header; the summary shows only its last digits (fixed by Claude Code after run 44)
    const entry = view.header?.entryNumber;
    expect(entry).toBeTruthy();
    const p = plain(buildDraft(view, []));
    expect(p[0]).toMatch(/^To: U\.S\. Customs and Border Protection, port of \S/);
    expect(p[1]).toMatch(/^From: \S/);
    expect(p[2]).toMatch(/^Re: /);
    expect(p[2]).toContain(entry!);
    expect(p.findIndex((x) => x === 'Dear Officer,')).toBeGreaterThan(2);
  });

  it('the fixed informal-entry MPF has the fixed-amount rounding in the trail', async () => {
    const trail = trailOf((await confirmed('specimen-3-courier', COURIER_TYPED)).view.assessment!);
    const step = trail.find((t) => t.calc.formulaId === 'fee.mpf_informal');
    expect(step).toBeDefined();
    const s = JSON.stringify(step);
    expect(s).toContain('none, a fixed amount from the fee table');
    expect(s).not.toContain('none, a sum of figures already rounded');
  });

  it('the exported PDF prints the Not legal advice footer once per page', async () => {
    const { id, view } = await confirmed('specimen-3-courier', COURIER_TYPED);
    const content = contentOf((await ensureDraft(id))!);
    const pdf = await renderPdf({
      title: 'Billing dispute · Courier duty invoice',
      subtitle: 'Invoice TAP-448120',
      content,
      hash: await draftHash(content),
      trail: trailOf(view.assessment!),
    });
    const task = getDocument({ data: pdf.slice(), useSystemFonts: true });
    const doc = await task.promise;
    const counts: number[] = [];
    for (let i = 1; i <= doc.numPages; i++) {
      const items = (await (await doc.getPage(i)).getTextContent()).items as { str?: string; hasEOL?: boolean }[];
      const t = items.map((x) => `${x.str ?? ''}${x.hasEOL ? ' ' : ''}`).join('').replace(/\s+/g, ' ');
      counts.push(t.split('Not legal advice').length - 1);
    }
    await task.destroy();
    expect(counts.length).toBeGreaterThanOrEqual(1);
    expect(counts).toEqual(counts.map(() => 1));
  }, 60_000);
});
