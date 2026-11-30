import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import type { AssessedLine } from '../lib/assess';
import { LinePanel } from './LinePanel';

// F26 (.kiro/specs/mcp-stitch, DESIGN.md 4 Source chip): the line panel says where its HTS candidates and CROSS
// rulings came from, and never names tariff-mcp when the server did not answer.

const line = {
  label: 'Line 1 · Cotton waffle-weave kitchen towels',
  state: 'verified',
  stated: null,
  computed: null,
  difference: null,
  direction: null,
  description: 'Cotton waffle-weave kitchen towels',
  hts: '6302.91.00',
  rateText: '9.1%',
  confirm: [],
  calc: null,
} as unknown as AssessedLine;

const tariff = {
  candidates: [{ code: '6302.91.00', description: 'Toilet linen and kitchen linen', rate: '9.1%', source: 'data/hts/ch63.json; 2026 Revision 3', edition: '2026 Revision 3', printed: true }],
  rulings: [{ number: 'N352117', date: '2024-05-01', title: 'The tariff classification of kitchen towels from China', url: 'https://rulings.cbp.gov/ruling/N352117' }],
};

type Props = Parameters<typeof LinePanel>[0];
const render = (props: Partial<Props>) => renderToStaticMarkup(<LinePanel noticeId="n1" line={line} backHref="/" className="" tariff={tariff} {...props} />);

/** Every source chip: its opening tag, the screen-reader sentence and the visible label. */
function chips(html: string) {
  return [...html.matchAll(/<span([^>]*data-testid="source-chip"[^>]*)><span class="sr-only">([^<]*)<\/span><span aria-hidden="true">([^<]*)<\/span><\/span>/g)].map((m) => ({ attrs: m[1]!, sr: m[2]!, label: m[3]! }));
}

describe('the source chips on the line panel', () => {
  it('via tariff-mcp: an accent-violet tinted pill beside each list, and screen readers hear what was looked up', () => {
    const c = chips(render({ via: 'tariff-mcp' }));
    expect(c.map((x) => x.sr)).toEqual(['HTS candidates looked up via tariff-mcp', 'CROSS rulings looked up via tariff-mcp']);
    for (const x of c) {
      expect(x.label).toBe('via tariff-mcp');
      expect(x.attrs).toContain('data-via="tariff-mcp"');
      for (const cls of ['rounded-full', 'bg-accent-50', 'text-accent']) expect(x.attrs).toContain(cls);
    }
  });

  it('in-process: a neutral chip that never names tariff-mcp', () => {
    const html = render({ via: 'in-process' });
    const c = chips(html);
    expect(c.map((x) => x.sr)).toEqual(['HTS candidates looked up in-process', 'CROSS rulings looked up in-process']);
    for (const x of c) {
      expect(x.label).toBe('in-process');
      for (const cls of ['rounded-full', 'bg-surface-muted', 'text-text-secondary']) expect(x.attrs).toContain(cls);
      expect(x.attrs).not.toContain('accent');
    }
    expect(html).not.toContain('tariff-mcp');
  });

  it('sits in each list heading row, before the list', () => {
    const html = render({ via: 'tariff-mcp' });
    const [hts, cross] = [...html.matchAll(/data-testid="source-chip"/g)].map((m) => m.index!);
    expect(hts).toBeGreaterThan(html.indexOf('Candidate HTS codes'));
    expect(hts).toBeLessThan(html.indexOf('data-testid="hts-candidate"'));
    expect(cross).toBeGreaterThan(html.indexOf('CROSS rulings'));
    expect(cross).toBeLessThan(html.indexOf('data-testid="ruling"'));
  });

  it('still shows after a lookup that found nothing, and has no digit', () => {
    const c = chips(render({ via: 'tariff-mcp', tariff: { candidates: [], rulings: [] } }));
    expect(c).toHaveLength(2);
    for (const x of c) expect(x.sr + x.label).not.toMatch(/\d/);
  });

  it('no chip when the index is not built, or when nothing says where the lists came from', () => {
    expect(chips(render({ tariff: null, via: 'in-process' }))).toEqual([]);
    expect(chips(render({ tariff: null, via: 'tariff-mcp' }))).toEqual([]);
    expect(chips(render({}))).toEqual([]);
  });
});
