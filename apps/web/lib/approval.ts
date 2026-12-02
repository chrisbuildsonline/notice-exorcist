import { getDb } from './db';
import type { DraftContent } from './draft';
import { draftHash } from './hash';

/** The stored draft fields approval reads. Its hash column is never trusted: the hash is recomputed from body_json. */
type Stored = { id: string; body_json: string };

const storedHash = (row: Stored) => draftHash(JSON.parse(row.body_json) as DraftContent);

export type ApprovalResult = { ok: true } | { ok: false; status: 400 | 409; error: 'hash_required' | 'stale_hash' };

/**
 * Records the user's approval of the exact draft they saw. `hash` is the full sha256 the client showed; it is
 * recorded only when it equals the hash recomputed from the stored draft. One approval row per draft.
 */
export async function recordApproval(row: Stored, hash: unknown): Promise<ApprovalResult> {
  if (typeof hash !== 'string' || !/^[0-9a-f]{64}$/.test(hash)) return { ok: false, status: 400, error: 'hash_required' };
  if (hash !== (await storedHash(row))) return { ok: false, status: 409, error: 'stale_hash' };
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('INSERT OR REPLACE INTO approvals (draft_id, hash, approved_at) VALUES (?, ?, ?)').run(row.id, hash, new Date().toISOString());
    db.prepare("UPDATE drafts SET state = 'approved' WHERE id = ?").run(row.id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return { ok: true };
}

/** Withdraws the approval (the user unticked the box). Nothing else ever removes one, except an edit. */
export function revokeApproval(id: string): void {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    db.prepare('DELETE FROM approvals WHERE draft_id = ?').run(id);
    db.prepare("UPDATE drafts SET state = 'draft' WHERE id = ?").run(id);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

/** True only when an approval row exists and its hash equals the hash of the draft as stored now. */
export async function isApproved(row: Stored): Promise<boolean> {
  const a = getDb().prepare('SELECT hash FROM approvals WHERE draft_id = ?').get(row.id) as { hash: string } | undefined;
  return !!a && a.hash === (await storedHash(row));
}

export type Exported = { file: string; at: string };

/** Remembers that the approved text with this hash was exported as `file`, now. One record per draft: the last one. */
export function recordExport(draftId: string, hash: string, file: string): string {
  const at = new Date().toISOString();
  getDb().prepare('INSERT OR REPLACE INTO exports (draft_id, hash, file, exported_at) VALUES (?, ?, ?, ?)').run(draftId, hash, file, at);
  return at;
}

/**
 * The last export of this draft while it is approved for exactly the text that was exported, else null. An edit
 * makes a new hash and an untick removes the approval, so either one forgets it.
 */
export async function exportOf(row: Stored): Promise<Exported | null> {
  if (!(await isApproved(row))) return null;
  const e = getDb().prepare('SELECT hash, file, exported_at FROM exports WHERE draft_id = ?').get(row.id) as { hash: string; file: string; exported_at: string } | undefined;
  return e && e.hash === (await storedHash(row)) ? { file: e.file, at: e.exported_at } : null;
}

/**
 * The notices among `noticeIds` whose reply is approved for exactly the text stored now. The inbox shows them as
 * exorcised instead of haunted; the notice's own figures do not change.
 */
export async function approvedNotices(noticeIds: string[]): Promise<Set<string>> {
  const out = new Set<string>();
  const get = getDb().prepare('SELECT id, body_json FROM drafts WHERE notice_id = ?');
  for (const id of noticeIds) {
    const row = get.get(id) as Stored | undefined;
    if (row && (await isApproved(row))) out.add(id);
  }
  return out;
}
