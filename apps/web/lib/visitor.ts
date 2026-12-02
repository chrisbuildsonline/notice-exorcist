// F29: the visitor id that scopes the inbox list and the specimen reuse. It is a random v4 UUID in an httpOnly
// cookie, set by proxy.ts. It carries no data about the visitor and is not authentication. Never log it.

export const VISITOR_COOKIE = 'nx_visitor';
/** One year, in seconds. */
export const VISITOR_MAX_AGE = 60 * 60 * 24 * 365;

// Anchored, no quantified group, so a long value fails fast. No trim: a value with spaces around it is not valid.
const V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/** The lower-cased id for a valid v4 UUID, else null. */
export function parseVisitor(value: string | null | undefined): string | null {
  return typeof value === 'string' && V4.test(value) ? value.toLowerCase() : null;
}

/** The visitor in a Cookie header: the first nx_visitor value, parsed. Null with no header or no such cookie. */
export function visitorFromCookieHeader(header: string | null | undefined): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const pair = part.trim();
    const eq = pair.indexOf('=');
    if (eq < 0 || pair.slice(0, eq) !== VISITOR_COOKIE) continue;
    // No decodeURIComponent: a valid id has no encoded characters.
    return parseVisitor(pair.slice(eq + 1));
  }
  return null;
}

/** The visitor of a route request, from its Cookie header. */
export const visitorOf = (req: Request) => visitorFromCookieHeader(req.headers.get('cookie'));

/** The visitor of the current request in a server component or route handler, or null. */
export async function currentVisitor(): Promise<string | null> {
  // Imported here, not at module load, so the proxy and Vitest can import this module.
  const { cookies } = await import('next/headers');
  return parseVisitor((await cookies()).get(VISITOR_COOKIE)?.value);
}
