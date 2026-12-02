import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { SpecimenCard } from '../components/SpecimenCard';
import { StakeHero } from '../components/StakeHero';
import { confirmationsFor, confirmFields } from './confirm';
import { SPECIMENS } from './db';
import { buildDraft } from './draft-builder';
import { specimenPreview, specimenStake } from './inbox';
import { fileSpecimen, getNotice } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir } from './test-env';

// F32 (.kiro/specs/courier-hero): the courier duty invoice is the hero. It charges the formal-entry MPF minimum
// (34.58) on an informal entry; the FY 2027 informal-entry MPF is 2.77, so the invoice is 31.81 over.
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const NOW = Date.parse('2026-12-02T10:00:00Z');

async function courierView() {
  const { id, settled } = fileSpecimen('specimen-3-courier')!;
  await settled;
  const a = noticeView(getNotice(id)!).assessment!;
  // confirmed as read; the courier recording reads its notice type as nothing, so it is typed as printed
  const values = [...a.flags, ...a.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: f.read ?? 'Duty and Tax Invoice' }));
  if (values.length) expect(confirmFields(id, values)).toEqual({ ok: true });
  return noticeView(getNotice(id)!, confirmationsFor(id));
}

describe('R3: specimen order', () => {
  it('lists the courier invoice first, then the Form 29, then the Form 28', () => {
    expect(SPECIMENS.map((s) => s.id)).toEqual(['specimen-3-courier', 'specimen-2-form29', 'specimen-1-form28']);
  });
});

describe('R2: the courier assessment uses the informal-entry MPF', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('checks the informal MPF row at 2.77 and totals 170.51, 31.81 over', async () => {
    const a = (await courierView()).assessment!;
    const mpf = a.lines.find((l) => /informal/i.test(l.label))!;
    expect(mpf).toMatchObject({ stated: { value: '34.58', prov: 'stated' }, computed: { value: '2.77', prov: 'computed' }, direction: 'over' });
    expect(mpf.calc).toMatchObject({ formulaId: 'fee.mpf_informal' });
    expect(a.totals).toMatchObject({ statedTotal: { value: '202.32' }, computedTotal: { value: '170.51' }, difference: { value: '31.81' }, direction: 'over' });
  });
});

describe('R4: the stake names the courier invoice', () => {
  it('the stake line is the informal MPF: stated 34.58 against 2.77, the totals 31.81 apart', async () => {
    const s = (await specimenStake(NOW))!;
    expect(s.line.label).toBe('Merchandise Processing Fee (informal entry)');
    expect(s.line).toMatchObject({ stated: { value: '34.58', prov: 'stated' }, computed: { value: '2.77', prov: 'computed' }, direction: 'over' });
    expect(s.line.fee).toMatchObject({ fiscalYear: 'FY 2027', decision: 'CBP Dec. 26-14' });
    expect(s.totals).toMatchObject({ statedTotal: { value: '202.32' }, computedTotal: { value: '170.51' }, difference: { value: '31.81' }, direction: 'over' });
  });

  it('StakeHero says what the invoice bills, what was recomputed, what was not, and why', async () => {
    const t = text(renderToStaticMarkup(<StakeHero stake={(await specimenStake(NOW))!} />));
    expect(t).toMatch(/Specimen courier duty invoice/i);
    expect(t).not.toContain('CBP Form 29');
    expect(t).toMatch(/The invoice bills \$202\.32 .*stated/);
    expect(t).toMatch(/Recomputed: \$170\.51 .*computed/);
    expect(t).toMatch(/line duties at the rates printed/);
    expect(t).toMatch(/MPF for an informal entry from the FY 2027 fee table/);
    expect(t).toMatch(/courier’?'?s own fees are taken as printed/);
    expect(t).toContain('Section 301, Chapter 99, AD/CVD and other additional duties are not checked.');
    expect(t).toContain('$31.81');
    expect(t).toContain(
      'It charges a Merchandise Processing Fee of $34.58, the formal-entry minimum, on an informal entry; the FY 2027 fee table sets the informal-entry MPF at $2.77 (CBP Dec. 26-14).',
    );
  });

  it('SpecimenCard names the courier invoice by its kind, not CBP Form 29', async () => {
    const t = text(renderToStaticMarkup(<SpecimenCard a={(await specimenPreview())!} />));
    expect(t).toMatch(/Specimen courier duty invoice/i);
    expect(t).not.toContain('CBP Form 29');
  });
});

describe('R5: the reply draft states the fixed fee and cites the fee table', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('the fee paragraph states $2.77 against $34.58 and cites CBP Dec. 26-14 as a fee', async () => {
    const d = buildDraft(await courierView(), []);
    const all = d.paragraphs.join('\n');
    // a draft holds figures as {{fig:id}} tokens, never digits (draft.ts); fixed by Claude Code after run 39
    const values = d.figures.map((f) => f.value);
    expect(values).toContain('2.77');
    expect(values).toContain('34.58');
    expect(all).toContain('This is a billing dispute with the courier that issued it.');
    const fee = d.citations.find((c) => c.kind === 'fee')!;
    expect(fee).toBeDefined();
    expect(fee.label).toContain('CBP Dec. 26-14');
  });
});
