import { filedSpecimen, fileSpecimen, restartSpecimen } from '../../../lib/intake';

export const dynamic = 'force-dynamic';

/**
 * "Try a specimen": files a bundled synthetic notice, read from its recording (no key, no model), then back to the
 * inbox. The button sends `reuse=1`: if a copy of that specimen is filed with nothing confirmed yet, it opens that
 * notice instead of adding a copy; if every copy was confirmed, it restarts the newest one at its confirm step (F23).
 * Either way each walk starts at the confirm step and the copies never pile up.
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const id = form?.get('specimen');
  const specimen = typeof id === 'string' && id ? id : undefined;
  if (form?.get('reuse') === '1') {
    const existing = filedSpecimen(specimen) ?? restartSpecimen(specimen);
    if (existing) return new Response(null, { status: 303, headers: { location: `/notices/${existing}` } });
  }
  const filed = fileSpecimen(specimen);
  if (!filed) return Response.json({ error: 'unknown_specimen' }, { status: 404 });
  await filed.settled;
  return new Response(null, { status: 303, headers: { location: '/' } });
}
