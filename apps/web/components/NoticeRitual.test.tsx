import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { FigureJson } from '../lib/assess';
import type { Ritual, RitualLine } from '../lib/ritual';
import { NoticeRitual, type RitualPhase } from './NoticeRitual';

// F22 (.kiro/specs/exorcism-moment): the ritual card on the Exorcise screen.

const fig = (value: string, prov: FigureJson['prov'] = 'computed'): FigureJson => ({ value, prov, source: prov === 'stated' ? 'page 1' : 'duty-engine' });
const line = (over: Partial<RitualLine>): RitualLine => ({
  label: 'Line 2 · Card wallets',
  state: 'verified',
  stated: fig('136.59', 'stated'),
  computed: fig('136.59'),
  difference: null,
  direction: null,
  seal: false,
  check: true,
  index: 0,
  ...over,
});
const ritual: Ritual = {
  status: { kind: 'haunted', count: 2 },
  lines: [
    line({ label: 'Line 1 · Cotton waffle-weave kitchen towels', state: 'disagrees', stated: fig('385.02', 'stated'), computed: fig('442.98'), difference: fig('57.96'), direction: 'under', seal: true, check: false, index: 0 }),
    line({ index: 1 }),
    line({ label: 'Line 3 · Tables', state: 'unsupported', computed: null, check: false, index: 2 }),
    line({ label: 'Line 4 · Plates', state: 'disagrees', stated: fig('20.00', 'stated'), computed: fig('12.00'), difference: fig('8.00'), direction: 'over', seal: true, check: false, index: 3 }),
  ],
  count: 4,
  sealed: 2,
  total: fig('49.96'),
  totalDirection: 'under',
};
const render = (phase: RitualPhase, r: Ritual = ritual) => renderToStaticMarkup(<NoticeRitual ritual={r} title="CBP Form 29 · Notice of Action" phase={phase} />);
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const count = (html: string, re: RegExp) => (html.match(re) ?? []).length;

describe('NoticeRitual', () => {
  it('is a region named "The notice", with --n lines and --i per line, and the phase on it', () => {
    const html = render('haunted');
    expect(html).toMatch(/<section[^>]*aria-label="The notice"/);
    expect(html).toMatch(/data-ritual="haunted"/);
    expect(html).toMatch(/--n:4/);
    expect(count(html, /--i:\d/g)).toBe(4);
  });

  it('draws one seal per disagreeing line once it plays, none while haunted', () => {
    expect(count(render('haunted'), /data-testid="seal"/g)).toBe(0);
    for (const phase of ['playing', 'leaving', 'settled'] as const) expect(count(render(phase), /data-testid="seal"/g)).toBe(2);
  });

  it('each seal shows the difference and which way the notice is off, and is decoration', () => {
    const html = render('settled');
    const seals = [...html.matchAll(/<svg[^>]*data-testid="seal"[^>]*>(.*?)<\/svg>/g)];
    expect(seals.map((m) => text(m[1]!))).toEqual(['under $57.96', 'over $8.00']);
    for (const m of html.matchAll(/<svg[^>]*data-testid="seal"[^>]*>/g)) expect(m[0]).toMatch(/aria-hidden="true"/);
  });

  it('each line says its state in words for screen readers', () => {
    const t = text(render('haunted'));
    expect(t).toContain('Mismatch: the notice states $57.96 less than the engine computes');
    expect(t).toContain('Mismatch: the notice states $8.00 more than the engine computes');
    expect(t).toContain('Figure matches');
    expect(t).toContain('Not checked');
  });

  it('every figure on a line is a tagged <Figure>', () => {
    const html = render('settled');
    expect(count(html, /aria-label="stated: page 1"/g)).toBe(4);
    expect(count(html, /aria-label="computed: duty-engine"/g)).toBeGreaterThanOrEqual(2);
  });

  it('the ghost carries the total while it plays, and is gone when settled', () => {
    for (const phase of ['playing', 'leaving'] as const) {
      const ghost = /<svg[^>]*data-testid="ghost"[^>]*>(.*?)<\/svg>/.exec(render(phase));
      expect(ghost?.[0]).toMatch(/aria-hidden="true"/);
      expect(text(ghost![1]!)).toBe('$49.96 exorcised');
    }
    expect(render('haunted')).not.toContain('data-testid="ghost"');
    expect(render('settled')).not.toContain('data-testid="ghost"');
  });

  it('no ghost when nothing is sealed', () => {
    const calm = { ...ritual, lines: [line({})], count: 1, sealed: 0, total: null, totalDirection: null };
    expect(render('playing', calm)).not.toContain('data-testid="ghost"');
  });

  it('settles with a status line naming what was sealed and the total, and the notice at peace', () => {
    const html = render('settled');
    const status = /<div[^>]*role="status"[^>]*>(.*?)<\/div><\/div>$|<div[^>]*role="status"[^>]*>([\s\S]*)<\/div>/.exec(html);
    const said = text(status![0]!);
    expect(said).toMatch(/^✓ 2 lines sealed into your reply\. The notice states less than the engine computes\. Total off by \$49\.96 computed/);
    expect(text(html)).toContain('Reply approved');
    expect(render('playing')).not.toMatch(/role="status"/);
    expect(text(render('haunted'))).toContain('Haunted · 2');
  });

  it('never calls it a refund, a credit or money recovered', () => {
    for (const phase of ['haunted', 'playing', 'leaving', 'settled'] as const) expect(text(render(phase))).not.toMatch(/refund|credit|recovered/i);
  });

  // item 4 (pixel pass): a cut-off label hid the goods at 390 and 1440, so a long label wraps and is shown in full
  it('a long label wraps and is shown in full, with its text in a title too', () => {
    const html = render('haunted');
    const p = /<p class="([^"]*)" title="Line 1 · Cotton waffle-weave kitchen towels">Line 1 · Cotton waffle-weave kitchen towels<\/p>/.exec(html);
    expect(p).not.toBeNull();
    expect(p![1]).not.toMatch(/truncate|line-clamp/);
  });
});
