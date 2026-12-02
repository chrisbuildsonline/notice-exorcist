import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { form29Stake } from '../lib/form29-stake';
import { specimenStake } from '../lib/inbox';
import { EmptyInbox } from './EmptyInbox';
import { Figure } from './Figure';
import { StakeHero } from './StakeHero';
import { BorderBeam } from './ui/border-beam';
import { NumberTicker } from './ui/number-ticker';

const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

// item 4, the first 10 seconds: the landing's stake, built from the specimen's real reading and the engine
describe('StakeHero', () => {
  it("says the notice's printed total, the engine's, the gap and the reply date, each figure with its tag", async () => {
    const html = renderToStaticMarkup(<StakeHero stake={(await form29Stake(Date.parse('2026-12-02T10:00:00Z')))!} />);
    const t = text(html);
    expect(t).toMatch(/The notice bills \$17,519\.09 .*stated/);
    expect(t).toMatch(/Recomputed: \$17,151\.72 .*computed/);
    expect(t).toContain('The notice overcharges you $367.37.');
    expect(t).toContain('dispute it and ask for the difference back');
    expect(t).toContain('reply due 19 Dec 2026');
  });

  it('has no button, so Tab goes from the header straight to Try a specimen', async () => {
    const html = renderToStaticMarkup(<StakeHero stake={(await specimenStake())!} />);
    expect(html).not.toContain('<button');
    expect(html).not.toContain('popover');
  });

  it('sits before the one call to action in the empty inbox', async () => {
    const html = renderToStaticMarkup(<EmptyInbox preview={null} stake={await specimenStake()} />);
    expect(html.indexOf('data-testid="stake"')).toBeLessThan(html.indexOf('data-testid="cta-card"'));
    expect(html.match(/>Try a specimen</g)).toHaveLength(1);
  });
});

describe('Figure, plain and ticking', () => {
  it('plain: the provenance is text with its source for screen readers, not a button', () => {
    const html = renderToStaticMarkup(<Figure value="648.36" prov="stated" source="page 1, box 1,2,3,4" plain />);
    expect(html).not.toContain('<button');
    expect(text(html)).toContain('$648.36 stated : page 1, box 1,2,3,4');
  });

  it('tick: the server renders the final amount, read once by screen readers; the counting digits are hidden', () => {
    const html = renderToStaticMarkup(<Figure value="706.32" prov="computed" source="duty-engine total.sum" tick />);
    expect(html).toContain('<span class="sr-only">$706.32</span>');
    // the visible digits are drawn by CSS from data-v, so the amount is in the text once
    expect(html).toMatch(/<span aria-hidden="true"><span data-v="\$706\.32" class="[^"]*ticker[^"]*"><\/span><\/span>/);
    expect(text(html).match(/706\.32/g)).toHaveLength(1);
  });

  it('tick on a negative amount draws it as usual, without the ticker', () => {
    const html = renderToStaticMarkup(<Figure value="-57.96" prov="computed" source="duty-engine" tick />);
    expect(text(html)).toContain('−$57.96');
    expect(html).not.toContain('sr-only">');
  });
});

describe('Magic UI parts are still on the server (reduced motion until the client knows)', () => {
  it('the border beam draws nothing', () => {
    expect(renderToStaticMarkup(<BorderBeam />)).toBe('');
  });

  it('the number ticker renders its final value with grouping', () => {
    expect(renderToStaticMarkup(<NumberTicker value="2252.46" decimalPlaces={2} />)).toContain('data-v="2,252.46"');
  });
});
