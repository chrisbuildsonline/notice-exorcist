import { afterAll, describe, expect, test } from 'bun:test';
import { Database } from 'bun:sqlite';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildIndex } from '../build/build';
import { normalizeHts } from '../codes';
import { DATA_DIR, PKG_DIR } from '../config';
import { aboutTheGoods, goodsWords, htsCandidates, type LineDb, rulingsFor } from './line';

// F26 (.kiro/specs/mcp-stitch R1): the selection logic the web app shows, moved here so tariff-mcp (bun:sqlite) and
// the web app's in-process path (node:sqlite) run the same code. Expected values are hand-worked or come from the
// committed raw snapshot.

const path = join(mkdtempSync(join(tmpdir(), 'tariff-line-')), 'tariff.sqlite');
buildIndex(DATA_DIR, path);
const real = new Database(path, { readonly: true });
const edition: string = JSON.parse(readFileSync(join(DATA_DIR, 'manifest.json'), 'utf8')).edition;
const raw = (ch: string, htsno: string) =>
  (JSON.parse(readFileSync(join(DATA_DIR, 'hts', `ch${ch}.json`), 'utf8')) as { htsno: string; general: string }[]).find((r) => r.htsno === htsno)!;

/** The small index of apps/web/lib/tariff.test.ts, on bun:sqlite. */
function tiny(): Database {
  const db = new Database(':memory:');
  db.exec(readFileSync(join(PKG_DIR, 'src', 'build', 'schema.sql'), 'utf8'));
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?)').run('edition', '2026 Revision 3');
  const hts = db.prepare('INSERT INTO hts_lines (seq, chapter, code, indent, description, general, special, other, units, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
  const src = (ch: string) => `data/hts/ch${ch}.json; 2026 Revision 3`;
  hts.run(1, '63', '6302', 0, 'Bed linen, table linen, toilet linen and kitchen linen', '', '', '', '[]', src('63'));
  hts.run(2, '63', '6302.91.00', 2, 'Toilet linen and kitchen linen, of terry towelling, of cotton', '9.1%', 'Free (AU)', '40%', '["doz.","kg"]', src('63'));
  hts.run(3, '63', '6302.93.20', 2, 'Kitchen towels of man-made fibers', '10.8%', '', '40%', '["doz."]', src('63'));
  hts.run(4, '42', '4202.32.10', 2, 'Wallets with outer surface of reinforced or laminated plastics', '12.1¢/kg + 4.6%', '', '', '[]', src('42'));
  hts.run(5, '42', '4202.32.10.00', 3, 'Card wallets', '', '', '', '["No."]', src('42'));
  db.exec("INSERT INTO hts_fts(hts_fts) VALUES('rebuild')");
  const ruling = db.prepare('INSERT INTO rulings (number, date, title, hts_codes, text, url, source) VALUES (?, ?, ?, ?, ?, ?, ?)');
  const code = db.prepare('INSERT INTO ruling_codes (number, code, heading) VALUES (?, ?, ?)');
  ruling.run('N362388', '2026-03-02', 'The tariff classification of kitchen towels from China', '6302.91.00', 'cotton terry kitchen towels', 'https://rulings.cbp.gov/ruling/N362388', 'x');
  code.run('N362388', '6302.91.00', '6302');
  ruling.run('N362359', '2026-07-07', 'The tariff classification of an exfoliating cloth from China', '6302.91.00.60', 'facial exfoliating cloth', 'https://rulings.cbp.gov/ruling/N362359', 'x');
  code.run('N362359', '6302.91.00.60', '6302');
  db.exec("INSERT INTO rulings_fts(rulings_fts) VALUES('rebuild')");
  return db;
}

afterAll(() => real.close());

describe('the shared line module on bun:sqlite', () => {
  test('the printed code comes first, with its rate text verbatim, source and edition', () => {
    const [first, ...rest] = htsCandidates(tiny(), { hts: '6302.91.00', description: 'Kitchen towels' });
    expect(first).toEqual({
      code: '6302.91.00',
      description: 'Toilet linen and kitchen linen, of terry towelling, of cotton',
      rate: '9.1%',
      source: 'data/hts/ch63.json; 2026 Revision 3',
      edition: '2026 Revision 3',
      heading: '6302 Bed linen, table linen, toilet linen and kitchen linen',
      printed: true,
    });
    expect(rest.map((c) => c.code)).toEqual(['6302.93.20']);
  });

  test('a 10-digit code takes the rate of its 8-digit line, under its parent description', () => {
    const [first] = htsCandidates(tiny(), { hts: '4202.32.10.00', description: null });
    expect(first).toMatchObject({ code: '4202.32.10.00', rate: '12.1¢/kg + 4.6%', printed: true });
    expect(first!.description).toBe('Wallets with outer surface of reinforced or laminated plastics › Card wallets');
  });

  test('towels never cite the exfoliating cloth of the same subheading', () => {
    expect(rulingsFor(tiny(), { hts: '6302.91.00', description: 'Cotton waffle-weave kitchen towels' }).map((r) => r.number)).toEqual(['N362388']);
    expect(aboutTheGoods('The tariff classification of an exfoliating cloth from China', 'kitchen towels')).toBe(false);
    expect([...goodsWords('Kitchen towels, accessories')].sort()).toEqual(['accessory', 'kitchen', 'towel']);
  });

  test('on the built index: the demo towels line lists a towel ruling and its printed rate from the snapshot', () => {
    const q = { hts: '6302.91.00', description: 'Cotton waffle-weave kitchen towels' };
    expect(htsCandidates(real, q)[0]).toMatchObject({ code: '6302.91.00', rate: raw('63', '6302.91.00').general, edition, printed: true });
    const numbers = rulingsFor(real, q).map((r) => r.number);
    expect(numbers).toContain('N352117');
    expect(numbers).not.toContain('N362359');
  });

  test('a missing row read as null (bun:sqlite) or undefined (node:sqlite) gives the same result', () => {
    const asUndefined: LineDb = {
      prepare: (sql) => {
        const s = real.prepare(sql);
        return { get: (...p: never[]) => s.get(...p) ?? undefined, all: (...p: never[]) => s.all(...p) };
      },
    };
    for (const q of [
      { hts: '6302.91.00', description: 'Cotton waffle-weave kitchen towels' },
      { hts: '4202.32.10.00', description: 'Card wallets' },
      { hts: '9999.99.99', description: 'kitchen towels' },
      { hts: null, description: 'acacia wood side tables' },
      { hts: null, description: null },
    ]) {
      expect({ c: htsCandidates(asUndefined, q), r: rulingsFor(asUndefined, q) }).toEqual({ c: htsCandidates(real, q), r: rulingsFor(real, q) });
    }
  });

  test('its private code rule agrees with normalizeHts', () => {
    // a 4, 6, 8 or 10 digit code gives the printed candidate; anything normalizeHts refuses gives none
    for (const input of ['6302.91.00', '6302910000', '6302.91', '6302', ' 6302.91.00 ', '630291000', '0063.02', '63a2', '']) {
      const printed = htsCandidates(real, { hts: input, description: null }).filter((c) => c.printed).map((c) => c.code);
      const code = normalizeHts(input);
      const own = code ? (real.query('SELECT code FROM hts_lines WHERE code = ? AND general <> ?').get(code, '') as { code: string } | null) : null;
      expect({ input, printed }).toEqual({ input, printed: own ? [own.code] : [] });
    }
  });

  test('imports no sqlite driver and reads no runtime: it runs under bun and under Node', () => {
    // code only: the comments may name the drivers
    const code = readFileSync(join(PKG_DIR, 'src', 'query', 'line.ts'), 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '');
    expect(code.match(/bun:sqlite|node:sqlite|better-sqlite3|from\s+['"]node:|\bBun\.|\bprocess\.|import\.meta|from\s+['"]\.\.?\//)?.[0] ?? null).toBeNull();
    expect(code).toContain('export function htsCandidates');
  });
});
