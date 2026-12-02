import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { getDb, repoRoot } from '../../../../../lib/db';

export const dynamic = 'force-dynamic';

/**
 * Page 1 of a notice as an image, so the confirm step can show the paper beside the fields: the stored file when it
 * is a PNG or JPEG, the bundled PNG of page 1 for a specimen PDF, else 404. The notice id is a random UUID, as for
 * the notice page itself.
 */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const row = getDb().prepare('SELECT source, filename, mime, file_path FROM notices WHERE id = ?').get((await ctx.params).id) as
    | { source: string; filename: string; mime: string; file_path: string }
    | undefined;
  if (!row) return new Response(null, { status: 404 });
  if (row.mime === 'image/png' || row.mime === 'image/jpeg') return new Response(readFileSync(row.file_path), { headers: { 'content-type': row.mime } });
  const png = join(repoRoot(), 'fixtures', 'specimens', row.filename.replace(/\.pdf$/, '.png'));
  if (row.source === 'specimen' && existsSync(png)) return new Response(readFileSync(png), { headers: { 'content-type': 'image/png' } });
  return new Response(null, { status: 404 });
}
