import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { DraftView } from '../lib/draft';
import type { Ritual } from '../lib/ritual';
import { DraftWorkspace } from './DraftWorkspace';

// F22 (.kiro/specs/exorcism-moment): the Exorcise screen as the server draws it. The timers that move the ritual
// through its phases are tested on runRitual (lib/ritual.test.ts) and in e2e/exorcism-moment.spec.ts.
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => {} }) }));

const draft = (state: DraftView['state']): DraftView => ({
  id: 'd1',
  noticeId: 'n1',
  hash: 'a'.repeat(64),
  state,
  exported: null,
  paragraphs: ['Dear Officer,'],
  figures: [],
  citations: [],
});
const ritual: Ritual = {
  status: { kind: 'haunted', count: 1 },
  lines: [
    {
      label: 'Line 1 · Towels',
      state: 'disagrees',
      stated: { value: '385.02', prov: 'stated', source: 'page 1' },
      computed: { value: '442.98', prov: 'computed', source: 'duty-engine' },
      difference: { value: '57.96', prov: 'computed', source: 'duty-engine' },
      direction: 'under',
      seal: true,
      check: false,
      index: 0,
    },
  ],
  count: 1,
  sealed: 1,
  total: { value: '57.96', prov: 'computed', source: 'duty-engine' },
  totalDirection: 'under',
};
const render = (state: DraftView['state']) =>
  renderToStaticMarkup(<DraftWorkspace initial={draft(state)} subtitle="Reply to CBP Form 29" notice={{ ritual, title: 'CBP Form 29 · Notice of Action' }} />);

describe('DraftWorkspace with the ritual card', () => {
  it('a draft is haunted: the card waits under fog, the room is the séance (no data-exorcised)', () => {
    const html = render('draft');
    expect(html).toMatch(/data-ritual="haunted"/);
    expect(/<div[^>]*data-testid="haunt-fog"[^>]*>/.exec(html)?.[0]).not.toMatch(/data-exorcised/);
  });

  it('an approved draft opened later is settled at once, with the room lit and no ghost', () => {
    const html = render('approved');
    expect(html).toMatch(/data-ritual="settled"/);
    expect(/<div[^>]*data-testid="haunt-fog"[^>]*>/.exec(html)?.[0]).toMatch(/data-exorcised/);
    expect(html).not.toContain('data-testid="ghost"');
    expect(html).toContain('data-testid="seal"');
  });

  it('the card opens the main column, before the reply draft and the approval card', () => {
    const html = render('draft');
    const at = (s: string) => html.indexOf(s);
    expect(at('aria-label="The notice"')).toBeGreaterThan(-1);
    expect(at('aria-label="The notice"')).toBeLessThan(at('aria-label="Reply draft"'));
    expect(at('aria-label="The notice"')).toBeLessThan(at('aria-label="Approve"'));
  });

  it('without a notice it draws no card', () => {
    const html = renderToStaticMarkup(<DraftWorkspace initial={draft('draft')} subtitle="x" />);
    expect(html).not.toContain('data-ritual');
  });
});
