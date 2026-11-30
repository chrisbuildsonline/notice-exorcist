import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { repoRoot } from './db';

/**
 * Read-only queries over the tariff-data index (packages/tariff-data/.cache/tariff.sqlite).
 * tariff-data itself runs on bun:sqlite; the web app runs under Node, so it reads the same tables with node:sqlite.
 * Rate text is returned exactly as stored. These are candidates with citations, never a classification.
 */

export type HtsCandidate = { code: string; description: string; rate: string; source: string; edition: string; printed: boolean };
export type RulingRef = { number: string; date: string; title: string; url: string };
type Query = { hts: string | null; description: string | null };

export const tariffIndexPath = () => process.env.TARIFF_INDEX_PATH || join(repoRoot(), 'packages', 'tariff-data', '.cache', 'tariff.sqlite');

/** The index, or null when it has not been built (`bun run data:build` in packages/tariff-data). */
export function openTariff(path = tariffIndexPath()): DatabaseSync | null {
  // a runtime path: Turbopack must not try to trace the index into the build
  if (!existsSync(/* turbopackIgnore: true */ path)) return null;
  return new DatabaseSync(path, { readOnly: true });
}

/** '6302910000' or '6302.91.00' -> '6302.91.00'; null unless 4, 6, 8 or 10 digits (same rule as tariff-data). */
function normalize(input: string | null): string | null {
  const s = input?.trim() ?? '';
  if (!/^[\d.\s]+$/.test(s)) return null;
  const d = s.replace(/\D/g, '');
  if (![4, 6, 8, 10].includes(d.length) || d.startsWith('00')) return null;
  return [d.slice(0, 4), d.slice(4, 6), d.slice(6, 8), d.slice(8, 10)].filter(Boolean).join('.');
}

/** Free text -> quoted FTS5 tokens, so user text never reaches FTS5 syntax. */
function fts(q: string | null, mode: 'AND' | 'OR'): string | null {
  const tokens = (q ?? '').split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  return tokens.length ? tokens.map((t) => `"${t}"`).join(` ${mode} `) : null;
}

function andThenOr<T>(q: string | null, run: (expr: string) => T[]): T[] {
  for (const mode of ['AND', 'OR'] as const) {
    const expr = fts(q, mode);
    if (expr === null) return [];
    const rows = run(expr);
    if (rows.length) return rows;
  }
  return [];
}

type Line = { seq: number; chapter: string; indent: number; code: string; description: string; general: string; source: string };
const COLS = 'h.seq, h.chapter, h.indent, h.code, h.description, h.general, h.source';

const edition = (db: DatabaseSync) => (db.prepare("SELECT value FROM meta WHERE key = 'edition'").get() as { value: string } | undefined)?.value ?? '';

/** "Of cotton" alone says little: a short description is shown under its nearest parent line. */
function described(db: DatabaseSync, l: Line): string {
  if (l.description.length >= 40) return l.description;
  const parent = db
    .prepare('SELECT description FROM hts_lines WHERE chapter = ? AND seq < ? AND indent < ? ORDER BY seq DESC LIMIT 1')
    .get(l.chapter, l.seq, l.indent) as { description: string } | undefined;
  return parent ? `${parent.description} › ${l.description}` : l.description;
}

/**
 * The printed code's HTS line, then lines whose description matches the goods (in the printed code's chapter
 * when there is one). Only lines with rate text.
 */
export function htsCandidates(db: DatabaseSync, q: Query, limit = 3): HtsCandidate[] {
  const ed = edition(db);
  const out: HtsCandidate[] = [];
  const code = normalize(q.hts);
  if (code) {
    const byCode = db.prepare(`SELECT ${COLS} FROM hts_lines h WHERE h.code = ?`);
    const own = byCode.get(code) as Line | undefined;
    // A 10-digit statistical suffix has no rate of its own: the rate is on its 8-digit line, cited as that line.
    const rated = own?.general ? own : code.length === 13 ? (byCode.get(code.slice(0, 10)) as Line | undefined) : undefined;
    if (own && rated?.general) out.push({ code, description: described(db, own), rate: rated.general, source: rated.source, edition: ed, printed: true });
  }
  const search = db.prepare(`
    SELECT ${COLS} FROM hts_fts JOIN hts_lines h ON h.seq = hts_fts.rowid
    WHERE hts_fts MATCH ? AND h.code <> '' AND h.general <> '' AND (? IS NULL OR h.chapter = ?) ORDER BY bm25(hts_fts) LIMIT ?`);
  const chapter = code?.slice(0, 2) ?? null;
  const hits = andThenOr(q.description, (expr) => search.all(expr, chapter, chapter, limit + 1) as Line[]);
  for (const h of hits) {
    if (out.length >= limit) break;
    if (out.some((c) => c.code === h.code)) continue;
    out.push({ code: h.code, description: described(db, h), rate: h.general, source: h.source, edition: ed, printed: false });
  }
  return out;
}

/** Words that say nothing about the goods: function words, and the words every ruling title carries. */
const NOT_GOODS = new Set(
  'a an and or of the for from with without to in on by at as its other others set sets kind kinds type types part parts made re ny hq tariff classification classifications ruling rulings country countries origin marking determination eligibility revocation modification affirmation'.split(' '),
);

/** "towels" -> "towel", "accessories" -> "accessory"; "glass" stays. A plain fold, enough to compare two short texts. */
const fold = (w: string) => (w.endsWith('ies') && w.length > 4 ? `${w.slice(0, -3)}y` : w.endsWith('s') && !w.endsWith('ss') && w.length > 3 ? w.slice(0, -1) : w);

/** The words that name goods in a text: lower-cased, at least 3 letters, folded, without the words in NOT_GOODS. */
export function goodsWords(text: string | null): Set<string> {
  const words = (text ?? '').toLowerCase().split(/[^\p{L}]+/u);
  return new Set(words.filter((w) => w.length >= 3 && !NOT_GOODS.has(w)).map(fold));
}

/**
 * A ruling is about the line's goods when its title names one of them. The title is the subject CBP gave it
 * ("The tariff classification of an exfoliating cloth from China"); the part before " from <country>" is the goods.
 * Code, not a model, decides: a shared word, after dropping NOT_GOODS and folding plurals.
 */
export function aboutTheGoods(title: string, description: string | null): boolean {
  const goods = goodsWords(title.split(/ from /i)[0]!);
  return [...goodsWords(description)].some((w) => goods.has(w));
}

/**
 * CROSS rulings citing the printed subheading, then its heading, then a text match on the goods (within the printed
 * code's chapter when there is one). Newest first. Only rulings about the line's goods are kept (aboutTheGoods): a
 * shared subheading alone is not enough, so towels never cite an exfoliating cloth.
 */
export function rulingsFor(db: DatabaseSync, q: Query, limit = 3): RulingRef[] {
  const out: RulingRef[] = [];
  const add = (rows: RulingRef[]) => {
    for (const r of rows) if (out.length < limit && !out.some((x) => x.number === r.number) && aboutTheGoods(r.title, q.description)) out.push(r);
  };
  const code = normalize(q.hts);
  const byPrefix = db.prepare(`
    SELECT r.number, r.date, r.title, r.url FROM rulings r
    WHERE EXISTS (SELECT 1 FROM ruling_codes c WHERE c.number = r.number AND substr(c.code, 1, length(?1)) = ?1)
    ORDER BY r.date DESC, r.number DESC`);
  if (code) for (const p of [code.slice(0, 7), code.slice(0, 4)]) add(byPrefix.all(p) as RulingRef[]);
  if (out.length < limit) {
    const chapter = code?.slice(0, 2) ?? null;
    const search = db.prepare(`
      SELECT r.number, r.date, r.title, r.url FROM rulings_fts JOIN rulings r ON r.rowid = rulings_fts.rowid
      WHERE rulings_fts MATCH ?1
        AND (?2 IS NULL OR EXISTS (SELECT 1 FROM ruling_codes c WHERE c.number = r.number AND substr(c.code, 1, 2) = ?2))
      ORDER BY bm25(rulings_fts, 5.0, 1.0)`);
    add(andThenOr(q.description, (expr) => (search.all(expr, chapter) as RulingRef[]).filter((r) => aboutTheGoods(r.title, q.description))));
  }
  return out.map(({ number, date, title, url }) => ({ number, date, title, url }));
}
