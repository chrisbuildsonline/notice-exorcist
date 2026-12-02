import { makeFig } from '@notice-exorcist/duty-engine';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import { figJson } from '../lib/assess';
import type { DraftView } from '../lib/draft';
import { confirmationsFor } from '../lib/confirm';
import { fileSpecimen, getNotice } from '../lib/intake';
import { type NoticeView, noticeView } from '../lib/notice-view';
import { freshDataDir } from '../lib/test-env';
import { ApprovalCard } from './ApprovalCard';
import { InboxHeading } from './EmptyInbox';
import { InboxRow } from './InboxRow';
import { LinePanel, SourceChip } from './LinePanel';

// F31 R2 to R5: the inbox heading, row wrapping, the approval card sentence and the source chip.

const fig = (value: string, formulaId: string) => figJson(makeFig(value, { kind: 'computed', formulaId, inputs: {}, rounding: 'none' }));

/** The text of the markup, tags removed. */
const textOf = (html: string) => html.replace(/<[^>]+>/g, '');
const count = (s: string, part: string) => s.split(part).length - 1;

/** The class tokens of the element with this test id. */
function classesOf(html: string, testId: string): string[] {
  const tag = html.match(new RegExp(`<[^>]*data-testid="${testId}"[^>]*>`))?.[0];
  expect(tag).toBeDefined();
  return (tag!.match(/class="([^"]*)"/)?.[1] ?? '').split(/\s+/).filter(Boolean);
}

describe('InboxHeading', () => {
  it('with a disputed figure: Overcharge found and that figure, not Recomputed duty and fees', () => {
    const html = renderToStaticMarkup(<InboxHeading total={fig('17151.72', 'notice.atStake')} disputed={fig('367.37', 'notice.disputed')} caption="recomputed across 1 notice: 1 haunted" />);
    expect(html).toContain('Overcharge found');
    expect(html).toContain('367.37');
    expect(html).not.toContain('Recomputed duty and fees');
  });

  it('with no disputed figure: Recomputed duty and fees and its figure, not Overcharge found', () => {
    const html = renderToStaticMarkup(<InboxHeading total={fig('17151.72', 'notice.atStake')} disputed={null} caption="recomputed across 1 notice: 1 at peace" />);
    expect(html).toContain('Recomputed duty and fees');
    expect(html).toContain('17,151.72');
    expect(html).not.toContain('Overcharge found');
  });
});

describe('InboxRow', () => {
  const v = {
    id: 'n1',
    createdAt: new Date().toISOString(),
    title: 'Notice of Action · a long title that would be cut short at 1440px',
    summary: 'Rate advance on 4 lines · 1 figure disagrees · Entry 000-0000000-0',
    kind: 'cbp_form_29',
    status: 'ready',
    assessment: null,
    reading: null,
  } as unknown as NoticeView;

  it('the title and the summary wrap: no truncate, no md:truncate', () => {
    const html = renderToStaticMarkup(<InboxRow v={v} />);
    for (const id of ['row-title', 'row-summary']) {
      const c = classesOf(html, id);
      expect(c).not.toContain('truncate');
      expect(c).not.toContain('md:truncate');
    }
  });

  it('on a phone the title keeps line-clamp-2', () => {
    expect(classesOf(renderToStaticMarkup(<InboxRow v={v} />), 'row-title')).toContain('line-clamp-2');
  });
});

describe('ApprovalCard', () => {
  const draft = { hash: 'a'.repeat(64), paragraphs: ['One paragraph.'], figures: [], citations: [] } as unknown as DraftView;
  const html = renderToStaticMarkup(<ApprovalCard draft={draft} check={{ checked: false, busy: false, onChange: () => {} }} />);

  it('names every kind of source', () => {
    expect(html).toContain('Every claim cites its source: a box on the notice, an HTS line, a CROSS ruling, a Federal Register fee table or a rule in 19 CFR.');
  });

  it('the old sentence is gone', () => {
    expect(html).not.toContain('Every claim cites an HTS line, a CROSS ruling or a box on the notice');
  });
});

describe('SourceChip', () => {
  for (const [via, label] of [
    ['tariff-mcp', 'via tariff-mcp'],
    ['in-process', 'in-process'],
  ] as const) {
    it(`${via}: the label once, not aria-hidden, no sr-only copy`, () => {
      const html = renderToStaticMarkup(<SourceChip via={via} />);
      expect(textOf(html)).toBe(label);
      expect(html).not.toContain('aria-hidden');
      expect(html).not.toContain('sr-only');
    });
  }
});

describe('LinePanel', () => {
  beforeEach(() => {
    freshDataDir();
  });

  it('one chip, beside Candidate HTS codes only, and via tariff-mcp said once', async () => {
    const { id, settled } = fileSpecimen()!;
    await settled;
    const a = noticeView(getNotice(id)!, confirmationsFor(id)).assessment!;
    // a duty line with an HTS code and nothing to confirm
    const line = a.lines.find((l) => l.hts && l.confirm.length === 0)!;
    expect(line).toBeDefined();
    const html = renderToStaticMarkup(<LinePanel noticeId={id} line={line} backHref="/" tariff={{ candidates: [], rulings: [] }} via="tariff-mcp" className="" />);
    expect(count(html, 'data-testid="source-chip"')).toBe(1);
    const chip = html.indexOf('data-testid="source-chip"');
    expect(html.indexOf('>Candidate HTS codes<')).toBeGreaterThan(-1);
    expect(html.indexOf('>Candidate HTS codes<')).toBeLessThan(chip);
    expect(chip).toBeLessThan(html.indexOf('>CROSS rulings<'));
    expect(count(textOf(html), 'via tariff-mcp')).toBe(1);
  });
});
