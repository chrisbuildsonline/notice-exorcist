import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { POST as inbound } from '../app/api/inbound/route';
import { POST as upload } from '../app/api/notices/route';
import { POST as specimens } from '../app/api/specimens/route';
import { recordApproval } from './approval';
import { confirmationsFor, confirmFields } from './confirm';
import { getDb, migrate, openDb } from './db';
import { ensureDraft } from './drafts';
import { filedSpecimen, fileNotice, fileSpecimen, getNotice, listNotices, restartSpecimen, seedSpecimens } from './intake';
import { noticeView } from './notice-view';
import { freshDataDir, noticeCount, specimenBytes } from './test-env';

// F29 (visitor-inbox) tasks 3 to 5: the visitor column and its migration, the scoped intake functions, and the
// routes that store the visitor of the request.

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const B = 'bbbbbbbb-bbbb-4bbb-9bbb-bbbbbbbbbbbb';
const SECRET = 'test-inbound-secret';
const FORM29 = 'specimen-2-form29.pdf';
const COURIER = 'specimen-3-courier.pdf';

beforeEach(() => {
  freshDataDir();
  process.env.INBOX_TOKEN = 'demo';
  process.env.EXTRACT_MODE = 'fixture';
  // strict, so the hero Form 29 still has fields to confirm (on the normal server it has none, F31)
  process.env.CONFIRM_BELOW = '0.96';
});
afterEach(() => {
  delete process.env.EXTRACT_MODE;
  delete process.env.CONFIRM_BELOW;
  delete process.env.INBOUND_SECRET;
});

const visitorOfRow = (id: string) => (getDb().prepare('SELECT visitor FROM notices WHERE id = ?').get(id) as { visitor: string | null } | undefined)?.visitor;
const ids = (rows: { id: string }[]) => rows.map((r) => r.id);

/** Confirms every flagged value of a notice as it was read, as test-env.ts haunted() does. */
function confirmAll(id: string) {
  const a = noticeView(getNotice(id)!, confirmationsFor(id)).assessment!;
  const flags = [...a.flags, ...a.lines.flatMap((l) => l.confirm)];
  expect(flags.length).toBeGreaterThan(0);
  const r = confirmFields(id, flags.map((f) => ({ path: f.path, value: f.read ?? (f.path === 'noticeType' ? 'Duty and Tax Invoice' : '') })));
  expect(r).toEqual({ ok: true });
}

const confirmationRows = (id: string) => getDb().prepare('SELECT path, value, confirmed_at FROM confirmations WHERE notice_id = ? ORDER BY path').all(id);

async function emailNotice() {
  const { id, settled } = fileNotice({ bytes: specimenBytes(FORM29), filename: 'forwarded.pdf', source: 'email' });
  await settled;
  return id;
}

const RATE = 'specimen-4-form29-rate';

async function specimenFor(visitor: string | null, name?: string) {
  const filed = fileSpecimen(name, visitor)!;
  await filed.settled;
  return filed.id;
}

// ---------------------------------------------------------------------------------------------------------------
// Task 3: the store and its migration.

/** The notices table as it was before F29, copied as a literal. */
const OLD_NOTICES = `CREATE TABLE notices (
  id TEXT PRIMARY KEY,
  kind TEXT,
  status TEXT NOT NULL,
  created_at TEXT NOT NULL,
  source TEXT NOT NULL,
  filename TEXT NOT NULL,
  mime TEXT NOT NULL,
  file_path TEXT NOT NULL,
  extracted_json TEXT
);`;
const OLD_CONFIRMATIONS = `CREATE TABLE confirmations (
  notice_id TEXT NOT NULL REFERENCES notices(id),
  path TEXT NOT NULL,
  value TEXT NOT NULL,
  confirmed_at TEXT NOT NULL,
  PRIMARY KEY (notice_id, path)
);`;

const OLD_ROWS = [
  {
    id: '11111111-1111-4111-8111-111111111111',
    kind: 'cbp_form_29',
    status: 'ready',
    created_at: '2026-11-01T10:00:00.000Z',
    source: 'upload',
    filename: 'old-upload.pdf',
    mime: 'application/pdf',
    file_path: '/nowhere/old-upload',
    extracted_json: '{"ok":true}',
  },
  {
    id: '22222222-2222-4222-8222-222222222222',
    kind: null,
    status: 'failed',
    created_at: '2026-11-02T10:00:00.000Z',
    source: 'email',
    filename: 'old-email.pdf',
    mime: 'application/pdf',
    file_path: '/nowhere/old-email',
    extracted_json: null,
  },
];
const OLD_CONFIRMATION = { notice_id: OLD_ROWS[0]!.id, path: 'statedTotals[2].stated', value: '44.50', confirmed_at: '2026-11-01T10:05:00.000Z' };

function writeOldStore(dir: string) {
  const db = new DatabaseSync(join(dir, 'notices.db'));
  try {
    db.exec(OLD_NOTICES);
    db.exec(OLD_CONFIRMATIONS);
    const ins = db.prepare('INSERT INTO notices (id, kind, status, created_at, source, filename, mime, file_path, extracted_json) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    for (const r of OLD_ROWS) ins.run(r.id, r.kind, r.status, r.created_at, r.source, r.filename, r.mime, r.file_path, r.extracted_json);
    db.prepare('INSERT INTO confirmations (notice_id, path, value, confirmed_at) VALUES (?, ?, ?, ?)').run(
      OLD_CONFIRMATION.notice_id,
      OLD_CONFIRMATION.path,
      OLD_CONFIRMATION.value,
      OLD_CONFIRMATION.confirmed_at,
    );
  } finally {
    db.close();
  }
}

const columns = (db: DatabaseSync) => (db.prepare('PRAGMA table_info(notices)').all() as { name: string }[]).map((c) => c.name);
const indexes = (db: DatabaseSync) => (db.prepare('PRAGMA index_list(notices)').all() as { name: string }[]).map((i) => i.name);

describe('the store (task 3: R3.1 to R3.6, R8.1)', () => {
  it('a new store has a visitor column and the notices_visitor index', () => {
    const db = getDb();
    expect(columns(db)).toContain('visitor');
    expect(indexes(db)).toContain('notices_visitor');
  });

  it('a store made before F29 gets the column and keeps every row and value; old rows are owner notices', () => {
    const dir = freshDataDir();
    writeOldStore(dir);
    const db = openDb(join(dir, 'notices.db'));
    try {
      expect(columns(db).filter((c) => c === 'visitor')).toHaveLength(1);
      expect(indexes(db)).toContain('notices_visitor');
      const rows = db.prepare('SELECT id, kind, status, created_at, source, filename, mime, file_path, extracted_json, visitor FROM notices ORDER BY id').all();
      expect(rows.map((r) => ({ ...r }))).toEqual(OLD_ROWS.map((r) => ({ ...r, visitor: null })));
      const conf = db.prepare('SELECT notice_id, path, value, confirmed_at FROM confirmations').all();
      expect(conf.map((r) => ({ ...r }))).toEqual([OLD_CONFIRMATION]);

      // run again: nothing thrown, nothing changed
      const before = [db.prepare('SELECT * FROM notices ORDER BY id').all(), db.prepare('SELECT * FROM confirmations').all(), columns(db)];
      expect(() => migrate(db)).not.toThrow();
      const after = [db.prepare('SELECT * FROM notices ORDER BY id').all(), db.prepare('SELECT * FROM confirmations').all(), columns(db)];
      expect(after).toEqual(before);
    } finally {
      db.close();
    }
  });

  it('listNotices on a migrated store lists the old rows with no visitor argument, and for a visitor', () => {
    const dir = freshDataDir();
    writeOldStore(dir);
    process.env.NOTICE_DATA_DIR = dir;
    const newestFirst = [OLD_ROWS[1]!.id, OLD_ROWS[0]!.id];
    expect(ids(listNotices())).toEqual(newestFirst);
    expect(ids(listNotices(A))).toEqual(newestFirst);
    expect(visitorOfRow(OLD_ROWS[0]!.id)).toBeNull();
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Task 4: scoped intake.

describe('fileNotice stores the visitor (task 4: R4.1, R4.2, R8.1)', () => {
  const file = (visitor?: string | null) =>
    fileNotice({ bytes: specimenBytes(FORM29), filename: FORM29, source: 'upload', ...(visitor === undefined ? {} : { visitor }) });

  it('stores A for visitor A, and NULL with no visitor or a null visitor', async () => {
    const a = file(A);
    const none = file();
    const nil = file(null);
    await Promise.all([a.settled, none.settled, nil.settled]);
    expect(visitorOfRow(a.id)).toBe(A);
    expect(visitorOfRow(none.id)).toBeNull();
    expect(visitorOfRow(nil.id)).toBeNull();
  });

  it('fileSpecimen passes the visitor on', async () => {
    const a = await specimenFor(A);
    expect(visitorOfRow(a)).toBe(A);
    expect(getNotice(a)).toMatchObject({ source: 'specimen', filename: 'specimen-5-form29-301.pdf' });
  });
});

describe('listNotices, filedSpecimen and restartSpecimen are scoped (task 4: R5.1 to R5.3, R6.1, R6.4, R6.5)', () => {
  it('each visitor lists its own copy and the owner notices, newest first; null lists the owner notices; none lists all', async () => {
    const a = await specimenFor(A);
    const b = await specimenFor(B);
    const email = await emailNotice();
    expect(ids(listNotices(A))).toEqual([email, a]);
    expect(ids(listNotices(B))).toEqual([email, b]);
    expect(ids(listNotices(null))).toEqual([email]);
    expect(ids(listNotices())).toEqual([email, b, a]);
    expect(filedSpecimen(undefined, B)).toBe(b);
    expect(filedSpecimen(undefined, A)).toBe(a);
  });

  it("with only A's copy filed, B and null find nothing to reopen or restart", async () => {
    await specimenFor(A);
    expect(filedSpecimen(undefined, B)).toBeNull();
    expect(restartSpecimen(undefined, B)).toBeNull();
    expect(filedSpecimen(undefined, null)).toBeNull();
    expect(restartSpecimen(undefined, null)).toBeNull();
  });

  it('an owner copy of a specimen is never reopened or restarted for a visitor', async () => {
    const owner = await specimenFor(null);
    expect(filedSpecimen(undefined, A)).toBeNull();
    expect(restartSpecimen(undefined, A)).toBeNull();
    expect(filedSpecimen(undefined, null)).toBe(owner);
  });

  it("restartSpecimen for B leaves A's confirmations, draft and approval as they were", async () => {
    const a = await specimenFor(A, RATE);
    confirmAll(a);
    const draft = await ensureDraft(a);
    expect(draft).not.toBeNull();
    expect(await recordApproval(draft!, draft!.hash)).toEqual({ ok: true });
    const db = getDb();
    const before = {
      confirmations: confirmationRows(a),
      drafts: db.prepare('SELECT * FROM drafts WHERE notice_id = ?').all(a),
      approvals: db.prepare('SELECT * FROM approvals WHERE draft_id = ?').all(draft!.id),
      notice: db.prepare('SELECT * FROM notices WHERE id = ?').get(a),
    };
    expect(before.confirmations.length).toBeGreaterThan(0);
    expect(before.approvals).toHaveLength(1);

    expect(restartSpecimen(undefined, B)).toBeNull();
    expect(filedSpecimen(undefined, B)).toBeNull();
    expect({
      confirmations: confirmationRows(a),
      drafts: db.prepare('SELECT * FROM drafts WHERE notice_id = ?').all(a),
      approvals: db.prepare('SELECT * FROM approvals WHERE draft_id = ?').all(draft!.id),
      notice: db.prepare('SELECT * FROM notices WHERE id = ?').get(a),
    }).toEqual(before);
  });

  it('seedSpecimens files five owner notices', async () => {
    const seeded = seedSpecimens();
    await Promise.all(seeded.map((s) => s.settled));
    expect(seeded).toHaveLength(5);
    for (const s of seeded) expect(visitorOfRow(s.id)).toBeNull();
  });

  it("with no visitor argument, filedSpecimen and restartSpecimen still find A's copy, as today", async () => {
    const a = await specimenFor(A, RATE);
    expect(filedSpecimen(RATE)).toBe(a);
    confirmAll(a);
    expect(restartSpecimen(RATE)).toBe(a);
    expect(confirmationRows(a)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------------------------
// Task 5: the routes.

const cookieFor = (id: string) => ({ cookie: `nx_visitor=${id}` });

function postSpecimen(fields: Record<string, string>, headers: Record<string, string> = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) form.append(k, v);
  return specimens(new Request('http://x/api/specimens', { method: 'POST', body: form, headers }));
}

const where = (res: Response) => [res.status, res.headers.get('location')] as const;
/** The notice id in a 303 to /notices/{id}. */
const noticeIn = (res: Response) => {
  expect(res.status).toBe(303);
  const m = /^\/notices\/([\w-]+)$/.exec(res.headers.get('location') ?? '');
  expect(m, `location ${res.headers.get('location')}`).not.toBeNull();
  return m![1]!;
};

/** A and B each press Try a specimen on the empty inbox (reuse=1, open=1). */
async function bothOpened(specimen?: string) {
  const extra: Record<string, string> = specimen ? { specimen } : {};
  const a = noticeIn(await postSpecimen({ reuse: '1', open: '1', ...extra }, cookieFor(A)));
  const b = noticeIn(await postSpecimen({ reuse: '1', open: '1', ...extra }, cookieFor(B)));
  return { a, b };
}

describe('POST /api/specimens stores and reuses by visitor (task 5: R4.4, R6.2 to R6.4, R6.6)', () => {
  it("A and B each get their own copy, and B's second press reopens B's copy", async () => {
    const { a, b } = await bothOpened();
    expect(visitorOfRow(a)).toBe(A);
    expect(b).not.toBe(a);
    expect(visitorOfRow(b)).toBe(B);
    expect(where(await postSpecimen({ reuse: '1', open: '1' }, cookieFor(B)))).toEqual([303, `/notices/${b}`]);
    expect(noticeCount()).toBe(2);
  });

  it("B's restart resets B's copy and leaves A's confirmations", async () => {
    const { a, b } = await bothOpened(RATE);
    confirmAll(a);
    confirmAll(b);
    const aBefore = confirmationRows(a);
    expect(aBefore.length).toBeGreaterThan(0);
    expect(where(await postSpecimen({ reuse: '1', specimen: RATE }, cookieFor(B)))).toEqual([303, `/notices/${b}`]);
    expect(confirmationRows(b)).toEqual([]);
    expect(confirmationRows(a)).toEqual(aBefore);
    expect(noticeCount()).toBe(2);
  });

  it("another specimen for B is a new row with B's visitor", async () => {
    await bothOpened();
    const res = await postSpecimen({ reuse: '1', specimen: 'specimen-3-courier' }, cookieFor(B));
    expect(res.status).toBe(303);
    const courier = listNotices().filter((n) => n.filename === COURIER);
    expect(courier).toHaveLength(1);
    expect(visitorOfRow(courier[0]!.id)).toBe(B);
  });

  it('a cookie that is not a valid id counts as no visitor: a new NULL row, never A or B', async () => {
    const { a, b } = await bothOpened();
    const res = await postSpecimen({ reuse: '1' }, { cookie: 'nx_visitor=bad' });
    expect(res.status).toBe(303);
    expect([`/notices/${a}`, `/notices/${b}`]).not.toContain(res.headers.get('location'));
    expect(noticeCount()).toBe(3);
    const fresh = listNotices().find((n) => n.id !== a && n.id !== b)!;
    expect(visitorOfRow(fresh.id)).toBeNull();
  });
});

describe('POST /api/notices and /api/inbound (task 5: R4.3, R4.5, R8.2, R10.3)', () => {
  it("an upload stores the request's visitor; a forwarded email stores NULL whatever the cookie", async () => {
    const { a, b } = await bothOpened();

    const form = new FormData();
    form.append('file', new File([specimenBytes(FORM29) as Uint8Array<ArrayBuffer>], FORM29));
    const up = await upload(new Request('http://x/api/notices', { method: 'POST', body: form, headers: cookieFor(A) }));
    expect(up.status).toBe(201);
    const uploaded = ((await up.json()) as { id: string }).id;
    expect(visitorOfRow(uploaded)).toBe(A);

    process.env.INBOUND_SECRET = SECRET;
    const mail = new FormData();
    mail.append('to', 'notices+demo@in.noticeexorcist.app');
    mail.append('attachment-1', new File([specimenBytes(FORM29) as Uint8Array<ArrayBuffer>], 'forwarded.pdf'));
    const res = await inbound(new Request('http://x/api/inbound', { method: 'POST', body: mail, headers: { ...cookieFor(B), 'x-inbound-secret': SECRET } }));
    expect(res.status).toBe(202);
    const [email] = ((await res.json()) as { ids: string[] }).ids;
    expect(visitorOfRow(email!)).toBeNull();

    const listedA = ids(listNotices(A));
    expect(listedA).toEqual(expect.arrayContaining([a, uploaded, email]));
    expect(listedA).not.toContain(b);
    const listedB = ids(listNotices(B));
    expect(listedB).toEqual(expect.arrayContaining([b, email]));
    expect(listedB).not.toContain(a);
    expect(listedB).not.toContain(uploaded);
  });
});
