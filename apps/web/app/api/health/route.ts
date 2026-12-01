export const dynamic = 'force-dynamic';

/** Liveness for Render's health check and the Docker HEALTHCHECK: the server answers. It touches no store and no model. */
export function GET() {
  return Response.json({ ok: true });
}
