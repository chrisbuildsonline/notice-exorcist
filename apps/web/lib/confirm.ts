import { type ExtractResult, Notice } from '@notice-exorcist/notice-extract';
import { checkConfirmValue, fieldKind } from './confirm-value';
import { getDb } from './db';
import { getNotice } from './intake';

/** A value the user confirmed (or corrected) for a flagged field, by its notice-extract path. */
export type Confirmation = { path: string; value: string };

type Leaf = { value: unknown; prov: { kind: 'stated'; source: string }; needs_confirmation?: boolean };

/** The stated field at `lines[0].rateText`, walking own properties only, or null. */
function leafAt(root: unknown, path: string): Leaf | null {
  let v: unknown = root;
  for (const seg of path.split(/\.|(?=\[)/)) {
    const key = /^\[(\d+)\]$/.exec(seg)?.[1] ?? seg;
    if (!v || typeof v !== 'object' || !/^\w+$/.test(key) || !Object.hasOwn(v, key)) return null;
    v = (v as Record<string, unknown>)[key];
  }
  return v && typeof v === 'object' && 'value' in v && 'prov' in v ? (v as Leaf) : null;
}

/** A copy of the notice with each confirmed value in place, no longer flagged, and its source saying who confirmed it. */
export function applyConfirmations(notice: Notice, cs: Confirmation[]): Notice {
  const out = structuredClone(notice);
  for (const c of cs) {
    const leaf = leafAt(out, c.path);
    if (!leaf) continue;
    leaf.value = /(^|\.)n$/.test(c.path) ? Number(c.value) : c.value;
    leaf.needs_confirmation = false;
    leaf.prov = { ...leaf.prov, source: `${leaf.prov.source} · confirmed by you` };
  }
  return out;
}

export const confirmationsFor = (noticeId: string) =>
  getDb().prepare('SELECT path, value FROM confirmations WHERE notice_id = ? ORDER BY confirmed_at, rowid').all(noticeId) as Confirmation[];

/** A value confirmed earlier (another tab, another window), as stored, with the field's source. */
export type ConfirmedValue = { value: string; prov: 'stated'; source: string };

export type ConfirmResult =
  | { ok: true }
  | { ok: false; status: 400 | 404 | 409; error: string; path?: string; confirmed?: ConfirmedValue };

/**
 * Records the user's values for flagged fields, all or none. Only a field that is still flagged can be confirmed,
 * and the patched notice must still validate (a duty must look like 12.34, a date like 2026-10-08). A value already
 * confirmed as the same is skipped (a double submit); confirmed as something else, it is a 409 `already_confirmed`
 * with the stored value, and nothing is saved.
 */
export function confirmFields(noticeId: string, values: Confirmation[]): ConfirmResult {
  const row = getNotice(noticeId);
  const r = row?.extracted_json ? (JSON.parse(row.extracted_json) as ExtractResult) : null;
  if (!r?.ok) return { ok: false, status: 404, error: 'not_found' };
  const confirmations = confirmationsFor(noticeId);
  const stored = new Map(confirmations.map((c) => [c.path, c.value]));
  const current = applyConfirmations(r.notice, confirmations);
  const clean: Confirmation[] = [];
  for (const c of values) {
    const prior = stored.get(c.path);
    if (prior !== undefined) {
      // Compared as strings in the stored form ("44.5" and "$44.50" are "44.50"). No arithmetic.
      const same = checkConfirmValue(fieldKind(c.path), c.value);
      if (same.ok && same.value === prior) continue;
      const source = leafAt(current, c.path)?.prov.source ?? 'confirmed by you';
      return { ok: false, status: 409, error: 'already_confirmed', path: c.path, confirmed: { value: prior, prov: 'stated', source } };
    }
    if (leafAt(current, c.path)?.needs_confirmation !== true) return { ok: false, status: 409, error: 'not_flagged', path: c.path };
    const checked = checkConfirmValue(fieldKind(c.path), c.value);
    if (!checked.ok) return { ok: false, status: 400, error: checked.error, path: c.path };
    const next = { path: c.path, value: checked.value };
    if (!Notice.safeParse(applyConfirmations(current, [next])).success) {
      return { ok: false, status: 400, error: 'That does not look right for this field. Check the format on the notice.', path: c.path };
    }
    clean.push(next);
  }
  // A repeated total is asked once, as its amount (lib/assess mergeTotalNames): its flagged name is confirmed as read.
  for (const c of [...clean]) {
    const total = /^(statedTotals\[\d+\])\.stated$/.exec(c.path);
    if (!total) continue;
    const name = leafAt(current, `${total[1]}.name`);
    if (name?.needs_confirmation === true && typeof name.value === 'string' && !clean.some((x) => x.path === `${total[1]}.name`)) {
      clean.push({ path: `${total[1]}.name`, value: name.value });
    }
  }
  // Every value was confirmed already, as the same: nothing to write.
  if (!clean.length) return { ok: true };
  const db = getDb();
  const insert = db.prepare('INSERT OR REPLACE INTO confirmations (notice_id, path, value, confirmed_at) VALUES (?, ?, ?, ?)');
  const now = new Date().toISOString();
  db.exec('BEGIN');
  try {
    for (const c of clean) insert.run(noticeId, c.path, c.value, now);
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return { ok: true };
}

export const confirmField = (noticeId: string, path: string, value: string) => confirmFields(noticeId, [{ path, value }]);
