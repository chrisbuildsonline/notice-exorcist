import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Notice } from '@notice-exorcist/notice-extract';
import { getDb } from '../../../../../lib/db';
import { buildManualNotice, checkManualEntry } from '../../../../../lib/manual-entry';

export const dynamic = 'force-dynamic';

const MAX_BODY = 64 * 1024;

/** The body as text, or null once it passes MAX_BODY (the rest is never buffered). */
async function cappedText(req: Request): Promise<string | null> {
  if (Number(req.headers.get('content-length') ?? 0) > MAX_BODY) return null;
  const chunks: Uint8Array[] = [];
  let size = 0;
  if (req.body) {
    const reader = req.body.getReader();
    for (let r = await reader.read(); !r.done; r = await reader.read()) {
      size += r.value.byteLength;
      if (size > MAX_BODY) {
        await reader.cancel().catch(() => {});
        return null;
      }
      chunks.push(r.value);
    }
  }
  return Buffer.concat(chunks).toString('utf8');
}

/** A Zod issue path as a form field name: ['lines', 0, 'hts'] becomes lines[0].hts. */
const fieldOf = (path: readonly PropertyKey[]) =>
  path.reduce<string>((s, p) => (typeof p === 'number' ? `${s}[${p}]` : s ? `${s}.${String(p)}` : String(p)), '') || 'body';

const invalid = (field: string) => Response.json({ error: 'invalid', field }, { status: 400 });

/**
 * F27: POST the values of a notice the user typed in. Only for a notice whose reading failed. The typed values are
 * stored as stated fields with provider `manual`; duty-engine recomputes from them as from any reading. Logs nothing.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const id = (await ctx.params).id;
  const db = getDb();
  const row = db.prepare('SELECT status, extracted_json, file_path FROM notices WHERE id = ?').get(id) as
    | { status: string; extracted_json: string | null; file_path: string }
    | undefined;
  if (!row) return Response.json({ error: 'not_found' }, { status: 404 });
  if (row.status !== 'failed') return Response.json({ error: 'not_failed' }, { status: 409 });

  const raw = await cappedText(req);
  if (raw === null) return Response.json({ error: 'too_large' }, { status: 413 });
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return invalid('body');
  }

  const c = checkManualEntry(body);
  if (!c.ok) return invalid(c.field);
  const parsed = Notice.safeParse(buildManualNotice(c.entry));
  if (!parsed.success) return invalid(fieldOf(parsed.error.issues[0]?.path ?? []));

  // The hash stored with the failure, or the sha256 of the stored original when that is empty.
  let hash = '';
  try {
    hash = String((JSON.parse(row.extracted_json ?? '{}') as { hash?: unknown }).hash ?? '');
  } catch {
    hash = '';
  }
  if (!hash) hash = createHash('sha256').update(readFileSync(row.file_path)).digest('hex');

  const stored = { ok: true, notice: parsed.data, needsConfirmation: [], honesty: [], meta: { kind: c.entry.kind, hash, provider: 'manual', model: 'none' } };
  // The status check and the write are one statement: a notice that left failed in between is not touched.
  const r = db
    .prepare("UPDATE notices SET status = 'ready', kind = ?, extracted_json = ? WHERE id = ? AND status = 'failed'")
    .run(c.entry.kind, JSON.stringify(stored), id);
  if (Number(r.changes) === 0) return Response.json({ error: 'not_failed' }, { status: 409 });
  return Response.json({ id });
}
