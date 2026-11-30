import { filedSpecimen, fileSpecimen } from '../../../lib/intake';

export const dynamic = 'force-dynamic';

/**
 * "Try a specimen": files a bundled synthetic notice, read from its recording (no key, no model), then back to the
 * inbox. The button sends `reuse=1`: if that specimen is filed already, it opens that notice instead of adding a copy.
 */
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const id = form?.get('specimen');
  const specimen = typeof id === 'string' && id ? id : undefined;
  if (form?.get('reuse') === '1') {
    const existing = filedSpecimen(specimen);
    if (existing) return new Response(null, { status: 303, headers: { location: `/notices/${existing}` } });
  }
  const filed = fileSpecimen(specimen);
  if (!filed) return Response.json({ error: 'unknown_specimen' }, { status: 404 });
  await filed.settled;
  return new Response(null, { status: 303, headers: { location: '/' } });
}
