import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { type Config, extractNotice, type ExtractResult, readConfig } from '@notice-exorcist/notice-extract';
import { dataDir, type Db, getDb, repoRoot, SPECIMENS } from './db';
import { MAX_BYTES } from './limits';
import { modelReachable } from './reading';
import { checkUpload } from './upload-check';

export type Source = 'upload' | 'email' | 'specimen';

/** Recorded model replies, keyed by the sha256 of the input file. */
export const fixturesDir = () => join(repoRoot(), 'packages', 'notice-extract', 'fixtures');

/**
 * Buffers the request body, stopping as soon as it passes the cap for `files` files (plus room for base64 and
 * the envelope), whatever Content-Length claims. Returns a copy of the request to parse, or null when too big.
 */
export async function cappedRequest(req: Request, files = 1): Promise<Request | null> {
  const limit = files * MAX_BYTES * 1.4 + 256 * 1024;
  if (Number(req.headers.get('content-length') ?? 0) > limit) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (req.body) {
    const reader = req.body.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      size += r.value.byteLength;
      // Stop reading; the rest is never buffered.
      if (size > limit) return null;
      chunks.push(r.value);
    }
  }
  return new Request(req.url, { method: req.method, headers: req.headers, body: Buffer.concat(chunks) });
}

/**
 * Reading config: the EXTRACT_* env, but recorded fixtures unless EXTRACT_MODE says otherwise,
 * so the app runs with no model and no key. Specimens always replay their recording.
 */
export function extractConfig(source: Source): Config {
  const c = readConfig();
  return { ...c, mode: source === 'specimen' || !process.env.EXTRACT_MODE ? 'fixture' : c.mode };
}

/** CONFIRM_BELOW: fields read with less confidence than this must be confirmed (default: notice-extract's 0.8). */
export function confirmBelow(): number | undefined {
  const v = Number(process.env.CONFIRM_BELOW);
  return process.env.CONFIRM_BELOW && v > 0 && v <= 1 ? v : undefined;
}

/**
 * F27: the reading path. A specimen replays its recording. With EXTRACT_MODE set, that mode is used as is. With it
 * unset: replay a recording if there is one, else read live (Bedrock with no probe; the local model only when the probe
 * finds it), else fail as model_unreachable. A failed replay other than no_fixture is kept as it is.
 */
async function extractFor(bytes: Uint8Array, source: Source): Promise<ExtractResult> {
  const c = readConfig();
  const deps = { fixturesDir: fixturesDir(), threshold: confirmBelow() };
  const run = (mode: Config['mode']) => extractNotice({ bytes }, { ...deps, config: { ...c, mode } });
  if (source === 'specimen') return run('fixture');
  if (process.env.EXTRACT_MODE) return run(c.mode);
  const replay = await run('fixture');
  if (replay.ok || replay.reason !== 'no_fixture') return replay;
  if (c.provider === 'bedrock') return run('live');
  // An unreachable local model never switches the reading to Bedrock.
  if (!(await modelReachable(c))) return { ok: false, reason: 'model_unreachable', hash: replay.hash };
  return run('live');
}

async function read(db: Db, id: string, bytes: Uint8Array, source: Source): Promise<void> {
  let result: ExtractResult;
  try {
    result = await extractFor(bytes, source);
  } catch {
    result = { ok: false, reason: 'model_unreachable', hash: '' };
  }
  // The raw model reply is never stored.
  const stored = result.ok ? result : { ok: false, reason: result.reason, hash: result.hash };
  db.prepare('UPDATE notices SET status = ?, kind = ?, extracted_json = ? WHERE id = ?')
    .run(result.ok ? 'ready' : 'failed', result.ok ? result.notice.kind : null, JSON.stringify(stored), id);
}

/**
 * Stores a checked file and starts reading it. `settled` resolves when the reading is stored. `visitor` (F29) marks
 * the browser that filed it; with none or null the notice is an owner notice, listed in every inbox.
 */
export function fileNotice(input: { bytes: Uint8Array; filename: string; source: Source; visitor?: string | null }): { id: string; settled: Promise<void> } {
  const checked = checkUpload(input.bytes);
  if (!checked.ok) throw new Error(checked.error);
  const id = randomUUID();
  const dir = join(dataDir(), 'files');
  mkdirSync(dir, { recursive: true });
  const filePath = join(dir, id);
  writeFileSync(filePath, input.bytes);
  const db = getDb();
  db.prepare('INSERT INTO notices (id, status, created_at, source, filename, mime, file_path, visitor) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .run(id, 'reading', new Date().toISOString(), input.source, input.filename.slice(0, 200), checked.mime, filePath, input.visitor ?? null);
  return { id, settled: read(db, id, input.bytes, input.source) };
}

/**
 * F29: the filter on notices for a visitor. undefined: no filter. null: owner rows only. An id: that visitor's rows,
 * and with `owner` the owner rows too. The id is always a bound parameter.
 */
function scope(visitor: string | null | undefined, owner: boolean): { sql: string; args: string[] } {
  if (visitor === undefined) return { sql: '1 = 1', args: [] };
  if (visitor === null) return { sql: 'visitor IS NULL', args: [] };
  return owner ? { sql: '(visitor = ? OR visitor IS NULL)', args: [visitor] } : { sql: 'visitor = ?', args: [visitor] };
}

/**
 * Reads a failed notice again from its stored original (never changed). Null for an unknown id, 'not_failed' when
 * the notice is reading or read already.
 */
export function rereadNotice(id: string): { settled: Promise<void> } | 'not_failed' | null {
  const db = getDb();
  const row = db.prepare('SELECT status, source, file_path FROM notices WHERE id = ?').get(id) as { status: string; source: Source; file_path: string } | undefined;
  if (!row) return null;
  if (row.status !== 'failed') return 'not_failed';
  db.prepare("UPDATE notices SET status = 'reading', extracted_json = NULL WHERE id = ?").run(id);
  return { settled: read(db, id, new Uint8Array(readFileSync(row.file_path)), row.source) };
}

/** Files one bundled specimen (the haunted Form 29 unless another id is named), for `visitor` if given. */
export function fileSpecimen(id = SPECIMENS[0]!.id, visitor?: string | null) {
  const s = SPECIMENS.find((x) => x.id === id);
  if (!s) return null;
  return fileNotice({ bytes: new Uint8Array(readFileSync(s.path)), filename: s.filename, source: 'specimen', visitor });
}

/**
 * The newest notice filed from this bundled specimen (not an upload of the same file) that did not fail and has no
 * confirmed value yet, or null. A copy whose values were confirmed is the user's work at a later step: reopening it
 * would skip the confirm step, so the caller files a fresh copy instead. With a visitor (F29) only that visitor's
 * copies count; with null only owner copies; with none, every copy.
 */
export function filedSpecimen(id = SPECIMENS[0]!.id, visitor?: string | null): string | null {
  const s = SPECIMENS.find((x) => x.id === id);
  if (!s) return null;
  const where = scope(visitor, false);
  const row = getDb()
    .prepare(
      `SELECT id FROM notices n WHERE source = 'specimen' AND filename = ? AND status != 'failed' AND ${where.sql}
       AND NOT EXISTS (SELECT 1 FROM confirmations c WHERE c.notice_id = n.id)
       AND NOT EXISTS (SELECT 1 FROM approvals a JOIN drafts d ON d.id = a.draft_id WHERE d.notice_id = n.id)
       ORDER BY created_at DESC, rowid DESC LIMIT 1`,
    )
    .get(s.filename, ...where.args) as { id: string } | undefined;
  return row?.id ?? null;
}

/**
 * F23: the newest copy of this bundled specimen whose values were confirmed, reset to the confirm step (its
 * confirmations, reply draft, approval and export removed), or null when there is none. Specimens are sample data, so
 * pressing Try a specimen again restarts the walk on that copy instead of filing another: copies never pile up.
 * Uploaded and forwarded notices are never touched. The visitor scopes the copies as in filedSpecimen (F29), so one
 * visitor never resets another's copy.
 */
export function restartSpecimen(id = SPECIMENS[0]!.id, visitor?: string | null): string | null {
  const s = SPECIMENS.find((x) => x.id === id);
  if (!s) return null;
  const db = getDb();
  const where = scope(visitor, false);
  const row = db
    .prepare(
      `SELECT id FROM notices n WHERE source = 'specimen' AND filename = ? AND status != 'failed' AND ${where.sql}
       AND NOT EXISTS (SELECT 1 FROM approvals a JOIN drafts d ON d.id = a.draft_id WHERE d.notice_id = n.id)
       ORDER BY created_at DESC, rowid DESC LIMIT 1`,
    )
    .get(s.filename, ...where.args) as { id: string } | undefined;
  // A copy whose reply was approved is the user's finished work: it is never reset, so the caller files a fresh copy.
  if (!row) return null;
  db.exec('BEGIN IMMEDIATE');
  try {
    const drafts = 'SELECT id FROM drafts WHERE notice_id = ?';
    db.prepare(`DELETE FROM exports WHERE draft_id IN (${drafts})`).run(row.id);
    db.prepare(`DELETE FROM approvals WHERE draft_id IN (${drafts})`).run(row.id);
    db.prepare('DELETE FROM drafts WHERE notice_id = ?').run(row.id);
    db.prepare('DELETE FROM confirmations WHERE notice_id = ?').run(row.id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return row.id;
}

/** Seed: files every bundled specimen. */
export function seedSpecimens() {
  return SPECIMENS.map((s) => fileSpecimen(s.id)!);
}

export type NoticeRow = {
  id: string;
  kind: string | null;
  status: 'reading' | 'ready' | 'failed';
  created_at: string;
  source: Source;
  filename: string;
  extracted_json: string | null;
};

const COLS = 'id, kind, status, created_at, source, filename, extracted_json';

/** Newest first. A visitor id lists its own notices and the owner notices; null only owner notices; none, all (F29). */
export const listNotices = (visitor?: string | null) => {
  const where = scope(visitor, true);
  return getDb().prepare(`SELECT ${COLS} FROM notices WHERE ${where.sql} ORDER BY created_at DESC, rowid DESC`).all(...where.args) as NoticeRow[];
};

export const getNotice = (id: string) => (getDb().prepare(`SELECT ${COLS} FROM notices WHERE id = ?`).get(id) as NoticeRow | undefined) ?? null;
