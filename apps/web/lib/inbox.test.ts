import { describe, expect, it } from 'vitest';
import { inboxCaption } from './inbox';
import type { NoticeView } from './notice-view';

// F23: the Inbox caption names what the big figure is (the engine's recomputed duty and fees) and counts unreadable
// notices on their own, never as haunted.
const view = (over: Partial<NoticeView>): NoticeView => ({
  id: 'n',
  status: 'ready',
  kind: 'cbp_form_29',
  source: 'upload',
  createdAt: '2026-11-30T10:00:00Z',
  title: 'CBP Form 29 · Notice of Action',
  summary: '',
  ...over,
});
const assessed = (kind: 'haunted' | 'unverified' | 'at_peace') =>
  view({ assessment: { status: kind === 'haunted' ? { kind, count: 1 } : { kind }, lines: [], atStake: null, fog: 0, flags: [], totals: {} as never } });

describe('inboxCaption', () => {
  it('says the figure is recomputed, across how many notices, and how they stand', () => {
    expect(inboxCaption([assessed('haunted'), assessed('haunted'), assessed('at_peace')])).toBe('recomputed across 3 notices: 2 haunted · 1 at peace');
  });

  it('an unreadable notice is counted on its own, never as haunted', () => {
    const caption = inboxCaption([assessed('haunted'), view({ status: 'failed' })]);
    expect(caption).toBe('recomputed across 2 notices: 1 haunted · 1 couldn’t read');
    expect(inboxCaption([view({ status: 'failed' })])).toBe('recomputed across 1 notice: 1 couldn’t read');
  });

  it('counts notices still being read and unverified ones', () => {
    expect(inboxCaption([assessed('unverified'), view({ status: 'reading' })])).toBe('recomputed across 2 notices: 1 unverified · 1 reading');
  });

  it('is plain when empty', () => expect(inboxCaption([])).toBe('No notices yet'));
});
