import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { StakeHero } from '../components/StakeHero';
import { form29Stake } from './form29-stake';

// F30 (.kiro/specs/fee-cap-dispute): the hero's error is the MPF charged with no cap; the landing says exactly what
// (the Form 29 now; the default specimen is the courier invoice) was recomputed, from the engine and the reading, and what was not.
const text = (html: string) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const NOW = Date.parse('2026-12-02T10:00:00Z');

describe('the landing stake on the fee-cap hero', () => {
  it('is the MPF line: stated 1038.23 against the FY 2027 maximum 670.86, and the totals 367.37 apart', async () => {
    const s = (await form29Stake(NOW))!;
    expect(s.line.label).toBe('Merchandise Processing Fee');
    expect(s.line).toMatchObject({ stated: { value: '1038.23', prov: 'stated' }, computed: { value: '670.86', prov: 'computed' }, direction: 'over' });
    expect(s.line.fee).toMatchObject({ fee: 'MPF', rateText: '0.3464%', fiscalYear: 'FY 2027', decision: 'CBP Dec. 26-14', maximum: { value: '670.86', prov: 'tariff' } });
    expect(s.totals).toMatchObject({ name: 'Total amount due', statedTotal: { value: '17519.09' }, computedTotal: { value: '17151.72' }, difference: { value: '367.37' }, direction: 'over' });
  });

  it('names what was recomputed and what was not, the overcharge and the cap with its CBP decision', async () => {
    const t = text(renderToStaticMarkup(<StakeHero stake={(await form29Stake(NOW))!} />));
    expect(t).toMatch(/The notice bills \$17,519\.09 .*stated/);
    expect(t).toMatch(/Recomputed: \$17,151\.72 .*computed/);
    expect(t).toContain('Recomputed from the line duties at the rates printed on the notice and the MPF from the FY 2027 fee table.');
    expect(t).toContain('Section 301 is checked where a line prints its origin or a 9903.88 heading. 301 exclusions, the 2024 increases (9903.91), AD/CVD and other Chapter 99 duties are not checked.');
    expect(t).toContain('The notice overcharges you $367.37.');
    expect(t).toContain('It charges a Merchandise Processing Fee of $1,038.23, 0.3464% of the entered value with no cap; the FY 2027 fee table caps it at $670.86 (CBP Dec. 26-14).');
    expect(t).not.toContain('The tariff says');
  });
});
