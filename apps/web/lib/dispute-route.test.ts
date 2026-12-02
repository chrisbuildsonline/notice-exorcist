import { beforeEach, describe, expect, it } from 'vitest';
import { confirmationsFor, confirmFields } from './confirm';
import { buildDraft } from './draft-builder';
import { fileSpecimen, getNotice } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir } from './test-env';

// F30: the reply says where it goes, cites the fee table as a fee table, and the inbox row counts what disagrees.
async function view(id = 'specimen-2-form29') {
  const { id: noticeId, settled } = fileSpecimen(id)!;
  await settled;
  const a = noticeView(getNotice(noticeId)!).assessment!;
  // confirmed as read; the courier recording reads its notice type as nothing, so it is typed as printed
  const values = [...a.flags, ...a.lines.flatMap((l) => l.confirm)].map((f) => ({ path: f.path, value: f.read ?? 'Duty and Tax Invoice' }));
  if (values.length) expect(confirmFields(noticeId, values)).toEqual({ ok: true });
  return noticeView(getNotice(noticeId)!, confirmationsFor(noticeId));
}

describe('where the reply goes', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('a Form 29 overcharge: the written response by the response date, then a Form 19 protest under 19 CFR Part 174', async () => {
    const d = buildDraft(await view(), []);
    const all = d.paragraphs.join('\n');
    expect(all).toContain('This is our written response to the Notice of Action, sent by the response date it gives.');
    expect(all).toContain('we will protest the liquidation on CBP Form 19 under 19 CFR Part 174, within 180 days of liquidation');
    expect(d.citations.find((c) => c.kind === 'regulation')).toMatchObject({ label: '19 CFR 174.12 · Time for filing protests' });
    const fee = d.citations.find((c) => c.kind === 'fee')!;
    expect(fee.label).toContain('CBP Dec. 26-14');
    expect(d.citations.some((c) => c.kind === 'hts' && c.label.includes('Federal Register'))).toBe(false);
    expect(d.figures.find((f) => f.id === 'line5.maximum')).toMatchObject({ value: '670.86', prov: 'tariff' });
  });

  it('a courier invoice: a billing dispute with the courier, and no Form 19', async () => {
    const all = buildDraft(await view('specimen-3-courier'), []).paragraphs.join('\n');
    expect(all).toContain('This is a billing dispute with the courier that issued it.');
    expect(all).not.toContain('Form 19');
  });

  it('the inbox row counts the figures that disagree', async () => {
    expect((await view()).summary).toMatch(/^Rate advance on 4 lines · 1 figure disagrees · Entry /);
  });
});
