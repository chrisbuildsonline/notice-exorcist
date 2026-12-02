import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { beforeEach, describe, expect, it } from 'vitest';
import { confirmationsFor } from './confirm';
import { repoRoot } from './db';
import { buildDraft } from './draft-builder';
import { contentOf, ensureDraft } from './drafts';
import { getNotice } from './intake';
import { noticeView } from './notice-view';
import { htsCandidates, openTariff, rulingsFor } from './tariff';
import { freshDataDir, haunted } from './test-env';

/** A tiny index built from the real tariff-data schema, so the queries run against the same tables. */
function index(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec(readFileSync(join(repoRoot(), 'packages', 'tariff-data', 'src', 'build', 'schema.sql'), 'utf8'));
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run('edition', '2026 Revision 3');
  const hts = db.prepare('INSERT INTO hts_lines (seq, chapter, code, indent, description, general, special, other, units, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const src = (ch: string) => `data/hts/ch${ch}.json; 2026 Revision 3`;
  hts.run(1, '63', '6302', 0, 'Bed linen, table linen, toilet linen and kitchen linen', '', '', '', '[]', src('63'));
  hts.run(2, '63', '6302.91.00', 2, 'Toilet linen and kitchen linen, of terry towelling, of cotton', '9.1%', 'Free (AU)', '40%', '["doz.","kg"]', src('63'));
  hts.run(3, '63', '6302.93.20', 2, 'Kitchen towels of man-made fibers', '10.8%', '', '40%', '["doz."]', src('63'));
  hts.run(4, '42', '4202.32.10', 2, 'Wallets with outer surface of reinforced or laminated plastics', '12.1¢/kg + 4.6%', '', '', '[]', src('42'));
  hts.run(5, '42', '4202.32.10.00', 3, 'Card wallets', '', '', '', '["No."]', src('42'));
  hts.run(6, '85', '8509.80.20.00', 2, 'Kitchen waste disposers (disposals)', 'Free', '', '', '[]', src('85'));
  db.exec("INSERT INTO hts_fts(hts_fts) VALUES('rebuild')");
  const ruling = db.prepare('INSERT INTO rulings (number, date, title, hts_codes, text, url, source) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const code = db.prepare('INSERT INTO ruling_codes (number, code, heading) VALUES (?, ?, ?)');
  ruling.run('N362388', '2026-03-02', 'The tariff classification of kitchen towels from China', '6302.91.00', 'cotton terry kitchen towels', 'https://rulings.cbp.gov/ruling/N362388', 'x');
  code.run('N362388', '6302.91.00', '6302');
  // F20: titles as CBP writes them, since the goods words come from the title
  ruling.run('N351110', '2025-07-15', 'Classification, country of origin and marking determination for a children’s hooded bath towel', '6302.60.00', 'bath towels of cotton', 'https://rulings.cbp.gov/ruling/N351110', 'x');
  code.run('N351110', '6302.60.00', '6302');
  // the real ruling the demo cited for kitchen towels: same subheading, other goods, and the newest
  ruling.run('N362359', '2026-07-07', 'The tariff classification of an exfoliating cloth from China', '6302.91.00.60', 'facial exfoliating cloth of cotton cheesecloth; toilet linen and kitchen linen', 'https://rulings.cbp.gov/ruling/N362359', 'x');
  code.run('N362359', '6302.91.00.60', '6302');
  ruling.run('N282153', '2017-01-10', 'The tariff classification of a card wallet', '4202.32.10', 'card wallet laminated plastic', 'https://rulings.cbp.gov/ruling/N282153', 'x');
  code.run('N282153', '4202.32.10', '4202');
  db.exec("INSERT INTO rulings_fts(rulings_fts) VALUES('rebuild')");
  return db;
}

describe('tariff index under Node (node:sqlite over the tariff-data index)', () => {
  it('lists the printed code first with its rate text verbatim and a tariff citation, then description matches', () => {
    const c = htsCandidates(index(), { hts: '6302.91.00', description: 'Kitchen towels' });
    expect(c[0]).toEqual({
      code: '6302.91.00',
      description: 'Toilet linen and kitchen linen, of terry towelling, of cotton',
      rate: '9.1%',
      source: 'data/hts/ch63.json; 2026 Revision 3',
      edition: '2026 Revision 3',
      printed: true,
      heading: '6302 Bed linen, table linen, toilet linen and kitchen linen',
    });
    expect(c.map((x) => x.code)).toEqual(['6302.91.00', '6302.93.20']);
    expect(c.every((x) => x.rate !== '')).toBe(true);
  });

  it('a statistical suffix with no rate of its own takes the rate line above it, cited to that line', () => {
    const [first] = htsCandidates(index(), { hts: '4202.32.10.00', description: null });
    expect(first).toMatchObject({ code: '4202.32.10.00', rate: '12.1¢/kg + 4.6%', printed: true });
  });

  it('a short description gets its parent line for context', () => {
    const [first] = htsCandidates(index(), { hts: '4202.32.10.00', description: null });
    expect(first!.description).toBe('Wallets with outer surface of reinforced or laminated plastics › Card wallets');
  });

  it('with a printed code, description matches stay in its chapter', () => {
    const c = htsCandidates(index(), { hts: '6302.91.00', description: 'kitchen waste towels' });
    expect(c.map((x) => x.code)).not.toContain('8509.80.20.00');
    expect(htsCandidates(index(), { hts: null, description: 'kitchen waste towels' }).map((x) => x.code)).toContain('8509.80.20.00');
  });

  it('CROSS rulings: same subheading first, then the heading, each with number, date, title and url', () => {
    const r = rulingsFor(index(), { hts: '6302.91.00', description: 'kitchen towels' });
    expect(r.map((x) => x.number)).toEqual(['N362388', 'N351110']);
    expect(r[0]).toEqual({
      number: 'N362388',
      date: '2026-03-02',
      title: 'The tariff classification of kitchen towels from China',
      url: 'https://rulings.cbp.gov/ruling/N362388',
    });
  });

  it('falls back to a text search when no ruling cites the heading, and never throws on FTS syntax', () => {
    const db = index();
    // F20 R3.2: no printed code, so the text search may look in any chapter
    expect(rulingsFor(db, { hts: null, description: 'card "wallet" NEAR(' }).map((x) => x.number)).toEqual(['N282153']);
    expect(htsCandidates(db, { hts: 'nonsense', description: '*"' })).toEqual([]);
  });
});

describe('only rulings about the goods on the line (F20 R3)', () => {
  const numbers = (q: { hts: string | null; description: string | null }) => rulingsFor(index(), q).map((x) => x.number);

  it('kitchen towels never cite the exfoliating cloth ruling of the same subheading; towel rulings stay', () => {
    const r = numbers({ hts: '6302.91.00', description: 'Cotton waffle-weave kitchen towels' });
    expect(r).not.toContain('N362359');
    expect(r).toEqual(['N362388', 'N351110']);
  });

  it('a goods word must be shared: plurals fold, and stop words and generic ruling words do not count', () => {
    expect(numbers({ hts: '4202.32.10.00', description: 'Card wallets, outer surface of laminated plastic sheeting' })).toEqual(['N282153']);
    expect(numbers({ hts: '6302.91.00', description: 'The tariff classification of goods from China' })).toEqual([]);
    expect(numbers({ hts: '6302.91.00', description: null })).toEqual([]);
  });

  it('with a printed code, a text match stays in that code’s chapter', () => {
    expect(numbers({ hts: '9403.60.80', description: 'card wallet' })).toEqual([]);
  });

  it('the line panel says so when no ruling matches the goods', async () => {
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { createElement } = await import('react');
    const { LinePanel } = await import('../components/LinePanel');
    const line = { label: 'Line 1 · Acacia wood side tables', state: 'verified', stated: null, computed: null, difference: null, direction: null, description: 'Acacia wood side tables', hts: '9403.60.80', rateText: 'Free', confirm: [], calc: null } as const;
    const html = renderToStaticMarkup(createElement(LinePanel, { noticeId: 'n1', line: { ...line, confirm: [] }, backHref: '/', tariff: { candidates: [], rulings: [] }, className: '' }));
    expect(html).toContain('No ruling in the index matches these goods.');
  });
});

describe('the built index and the demo draft (F20 R3.4, R3.6)', () => {
  beforeEach(() => {
    freshDataDir();
    delete process.env.EXTRACT_MODE;
  });

  const specimen = JSON.parse(readFileSync(join(repoRoot(), 'fixtures', 'specimens', 'specimen-2-form29.fields.json'), 'utf8')) as {
    lines: { hts: string; description: string }[];
  };
  /** The goods words of a description, plurals folded: a check written apart from the one under test. */
  const words = (s: string) => s.toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 2 && !['the', 'and', 'for', 'with'].includes(w)).map((w) => w.replace(/s$/, ''));

  it('every ruling listed for a specimen line names its goods, and line 1 never lists N362359', () => {
    const db = openTariff();
    expect(db, 'build the index first: bun run --cwd packages/tariff-data data:build').not.toBeNull();
    try {
      for (const l of specimen.lines) {
        for (const r of rulingsFor(db!, l)) {
          const goods = words(r.title.split(/ from /)[0]!);
          expect(words(l.description).some((w) => goods.includes(w)), `${l.description} → ${r.number} ${r.title}`).toBe(true);
        }
      }
      const line1 = rulingsFor(db!, specimen.lines[0]!).map((r) => r.number);
      expect(line1).not.toContain('N362359');
      expect(line1).toContain('N352117');
    } finally {
      db?.close();
    }
  });

  it('the demo draft, whose only disagreeing line is the fee, cites no ruling', async () => {
    const id = await haunted();
    const draft = contentOf((await ensureDraft(id))!);
    expect(draft.citations.filter((c) => c.kind === 'ruling')).toEqual([]);
  });

  it('a disagreeing duty line cites the panel’s first ruling for line 1, a towel ruling, never the exfoliating cloth', async () => {
    const id = await haunted();
    // the bundled Form 29 is wrong only on its fee, so line 1 is made to disagree in a copy of the view
    const v = structuredClone(noticeView(getNotice(id)!, confirmationsFor(id)));
    const l = v.assessment!.lines[0]!;
    l.state = 'disagrees';
    l.direction = 'over';
    l.stated = { value: '11000', prov: 'stated', source: 'page 1' };
    l.difference = { value: '663.8', prov: 'computed', source: 'duty-engine compare.difference' };
    const db = openTariff()!;
    const rulings = rulingsFor(db, specimen.lines[0]!);
    db.close();
    const draft = buildDraft(v, [{ candidates: [], rulings }, ...v.assessment!.lines.slice(1).map(() => ({ candidates: [], rulings: [] }))]);
    const cited = draft.citations.filter((c) => c.kind === 'ruling').map((c) => c.label);
    expect(cited).toEqual([`CROSS ${rulings[0]!.number} · ${rulings[0]!.title}`]);
    expect(cited.join(' ')).not.toMatch(/N362359|exfoliating/);
  });

  it('a line with no matching ruling gets no ruling citation in the draft', async () => {
    const id = await haunted();
    const v = noticeView(getNotice(id)!, confirmationsFor(id));
    const draft = buildDraft(v, v.assessment!.lines.map(() => ({ candidates: [], rulings: [] })));
    expect(draft.citations.filter((c) => c.kind === 'ruling')).toEqual([]);
  });

  it('openTariff returns null when the index is not built', () => {
    expect(openTariff('/nonexistent/tariff.sqlite')).toBeNull();
  });
});
